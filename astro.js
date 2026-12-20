// Low-precision sun and moon positions, good to a fraction of a degree.
// Coordinates are rounded to the Los Angeles area on purpose.
const LAT = 34, LON = -118.5, R = Math.PI / 180;
const { sin, cos, tan, asin, atan2 } = Math;
const s = d => sin(d * R), c = d => cos(d * R);

const days = ms => (ms - 946728000000) / 86400000;

function horizon(ra, dec, d) {
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + LON) * R;
  const H = lst - ra, p = LAT * R;
  return {
    alt: asin(sin(p) * sin(dec) + cos(p) * cos(dec) * cos(H)) / R,
    az: (atan2(sin(H), cos(H) * sin(p) - tan(dec) * cos(p)) / R + 540) % 360,
  };
}

const sunLon = d => {
  const g = 357.529 + 0.98560028 * d;
  return 280.459 + 0.98564736 * d + 1.915 * s(g) + 0.020 * s(2 * g);
};

export function sun(ms) {
  const d = days(ms), L = sunLon(d), e = 23.439 - 3.6e-7 * d;
  return horizon(atan2(c(e) * s(L), c(L)), asin(s(e) * s(L)), d);
}

export function moon(ms) {
  const d = days(ms), e = 23.439 - 3.6e-7 * d;
  const l = 218.316 + 13.176396 * d + 6.289 * s(134.963 + 13.064993 * d);
  const b = 5.128 * s(93.272 + 13.229350 * d);
  const ra = atan2(s(l) * c(e) - tan(b * R) * s(e), c(l));
  const dec = asin(s(b) * c(e) + c(b) * s(e) * s(l));
  const m = horizon(ra, dec, d), u = sun(ms), dz = u.az - m.az;
  m.lit = (1 - c(b) * c(l - sunLon(d))) / 2;
  // Direction of the lit edge, clockwise from straight up.
  m.tilt = atan2(s(dz) * c(u.alt), c(m.alt) * s(u.alt) - s(m.alt) * c(u.alt) * c(dz));
  return m;
}

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", hourCycle: "h23",
  hour: "numeric", minute: "numeric", second: "numeric",
});

export function midnight(ms) {
  const p = Object.fromEntries(clock.formatToParts(ms).map(x => [x.type, +x.value]));
  return Math.floor(ms / 1000) * 1000 - ((p.hour * 60 + p.minute) * 60 + p.second) * 1000;
}

export function riseSet(start) {
  const out = {};
  let was = sun(start).alt > -0.833;
  for (let m = 1; m < 1440; m++) {
    const up = sun(start + m * 60000).alt > -0.833;
    if (up !== was) out[up ? "rise" : "set"] = m;
    was = up;
  }
  return out;
}
