import { sun, moon, midnight, riseSet } from "./astro.js";

// Colour by height of the sun in degrees: top of sky, middle, horizon, far sea, near sea, disc.
const PALETTE = [
  [-18, "#05070f", "#0a1022", "#1a2542", "#0d1428", "#04060d", "#ff5a36"],
  [-10, "#0a1128", "#1b2750", "#4f4c7c", "#20264a", "#070b1a", "#ff5a36"],
  [ -5, "#18234f", "#4d4c8a", "#dd8c86", "#5a4c78", "#121633", "#ff5a36"],
  [ -1, "#39508f", "#a384ad", "#ff9b6a", "#9a6c86", "#232a52", "#ff5233"],
  [  3, "#6b8fc0", "#d9b3b4", "#ffc07a", "#c08f85", "#35466e", "#ff7038"],
  [ 12, "#8db6d8", "#c5d6da", "#ffe6c0", "#9db4bb", "#3d6682", "#ffe2a0"],
  [ 35, "#8fbfe0", "#bcdbe8", "#eef3ec", "#8fb6c2", "#2f6c85", "#fffbe8"],
  [ 80, "#7db4dd", "#aed5e8", "#e6f1ef", "#82b4c2", "#256a84", "#ffffff"],
];
const HORIZON = 0.43;

const $ = id => document.getElementById(id);
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
const rgb = hex => [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255));

// Blending in OKLab keeps dusk from going grey.
function lab([r, g, b]) {
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s,
          1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
          .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function unlab([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (L - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
          -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
          -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.min(1, Math.max(0, v)));
}
const STOPS = PALETTE.map(([alt, ...hex]) => [alt, hex.map(h => lab(rgb(h)))]);

function colours(alt) {
  let i = STOPS.findIndex(s => s[0] >= alt);
  if (i < 0) return STOPS.at(-1)[1];
  if (i === 0) return STOPS[0][1];
  const [a0, p] = STOPS[i - 1], [a1, q] = STOPS[i], t = (alt - a0) / (a1 - a0);
  return p.map((col, k) => col.map((v, j) => v + (q[k][j] - v) * t));
}
const css = c => "#" + unlab(c).map(v => Math.round(gam(v) * 255).toString(16).padStart(2, "0")).join("");
const luminance = c => { const [r, g, b] = unlab(c); return .2126 * r + .7152 * g + .0722 * b; };

// The discs are drawn far larger than life, so near the horizon they are lowered
// by their own radius: the last edge goes under at the real time of setting.
function place(b, radius) {
  const t = Math.min(1, Math.max(0, (b.alt + .83) / 9)), ease = t * t * (3 - 2 * t);
  return [.5 + (b.az - 180) / 250, HORIZON + .5 * Math.sin(b.alt * Math.PI / 180) - radius * (1 - ease)];
}

const FRAG = `
precision highp float;
uniform vec2 size; uniform float clock, horizon, radius;
uniform vec3 zenith, middle, low, far, near, disc;
uniform vec2 sun, moon; uniform float sunAlt, lit, tilt, night;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 rgb(vec3 c){
  float l=c.x+.3963377774*c.y+.2158037573*c.z, m=c.x-.1055613458*c.y-.0638541728*c.z, s=c.x-.0894841775*c.y-1.291485548*c.z;
  l=l*l*l; m=m*m*m; s=s*s*s;
  vec3 v=clamp(vec3(4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s),0.,1.);
  return mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(.0031308,v)); }
const vec3 MOON=vec3(.955,-.004,.018);
void main(){
  vec2 px=gl_FragCoord.xy, uv=px/size;
  float aspect=size.x/size.y, aa=1.5/size.y;
  vec2 p=vec2(uv.x*aspect,uv.y), S=vec2(sun.x*aspect,sun.y), M=vec2(moon.x*aspect,moon.y);
  float t=clamp((uv.y-horizon)/(1.-horizon),0.,1.);
  vec3 sky=mix(low,middle,smoothstep(0.,.42,t));
  sky=mix(sky,zenith,smoothstep(.22,1.,t));
  float warm=smoothstep(-9.,0.,sunAlt)*(1.-smoothstep(4.,40.,sunAlt)*.75);
  vec2 g=(p-vec2(S.x,max(S.y,horizon-.02)))*vec2(.75,1.25);
  sky=mix(sky,mix(low,disc,.35),.6*warm*exp(-dot(g,g)*11.));
  float sunIn=1.-smoothstep(radius-aa,radius+aa,distance(p,S));
  sky=mix(sky,disc,sunIn);
  float mr=radius*.82; vec2 q=p-M; float md=length(q);
  float ca=cos(tilt), sa=sin(tilt);
  vec2 r=vec2(dot(q,vec2(ca,-sa)),dot(q,vec2(sa,ca)))/mr;
  float edge=sqrt(max(0.,1.-r.x*r.x))*(1.-2.*lit);
  float whole=1.-smoothstep(mr-aa,mr+aa,md);
  float face=whole*mix(.13,1.,smoothstep(-.10,.10,r.y-edge));
  float moonUp=step(-.2,moon.y);
  sky=mix(sky,MOON,face*mix(.5,1.,night)*moonUp);
  sky.x+=.10*night*lit*exp(-md*md*16.)*moonUp;

  float d=clamp((horizon-uv.y)/horizon,0.,1.);
  vec3 sea=mix(far,near,smoothstep(0.,.58,d));
  float depth=1./(d+.035);
  float w=noise(vec2(p.x*depth*2.2,depth*9.+clock*.22))*.6+noise(vec2(p.x*depth*5.+7.,depth*21.-clock*.31))*.4;
  sea.x+=(w-.5)*.035*smoothstep(0.,.1,d)*(1.-.5*night);
  float fade=(1.-smoothstep(.12,.62,d));
  float spread=.035+d*.22;
  float sg=exp(-pow((p.x-S.x)/spread,2.))*fade*smoothstep(-2.,3.,sunAlt);
  sea=mix(sea,mix(disc,low,.4),sg*smoothstep(.38,.72,w)*.8);
  float mg=exp(-pow((p.x-M.x)/spread,2.))*fade*smoothstep(horizon-.01,horizon+.05,moon.y);
  sea=mix(sea,MOON,mg*smoothstep(.42,.8,w)*.5*lit*night);

  vec3 col=mix(sea,sky,smoothstep(horizon-.0012,horizon+.0012,uv.y));
  gl_FragColor=vec4(rgb(col)+(hash(px+fract(clock)*61.)-.5)*(3./255.),1.);
}`;

const canvas = $("sky");
const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
let uni = null;
if (gl) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}"], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "a");
    gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0);
    uni = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(prog, k) });
  }
}
if (!uni) canvas.hidden = true;

function resize() {
  const k = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
}

const still = matchMedia("(prefers-reduced-motion: reduce)");
const label = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
const tell = ms => label.format(ms).replace(/\s?([AP])M/, (_, x) => ` ${x.toLowerCase()}m`);
const slider = $("time");

// `?t=17:05` opens the page at that time of day.
const asked = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get("t") || "");
let held = asked ? +asked[1] * 60 + +asked[2] : null;  // minutes the visitor has picked
if (held !== null) slider.value = held;
let shown = null, idle = 0, dayStart = 0, lastCaption = "";

function marks() {
  const { rise, set } = riseSet(dayStart);
  for (const [id, m, word] of [["rise", rise, "Sunrise"], ["set", set, "Sunset"]]) {
    $(id).style.left = m / 1439 * 100 + "%";
    $(id).dataset.label = `${word} ${tell(dayStart + m * 60000).replace(/ [ap]m/, "")}`;
  }
}

function frame() {
  const now = Date.now(), start = midnight(now);
  if (Math.abs(start - dayStart) > 1000) { dayStart = start; marks(); }
  const live = (now - dayStart) / 60000, goal = held ?? live;
  shown = shown === null || still.matches ? goal : shown + (goal - shown) * .12;
  if (Math.abs(goal - shown) < .02) shown = goal;
  const ms = dayStart + shown * 60000, S = sun(ms), M = moon(ms), pal = colours(S.alt);

  if (held === null) slider.value = shown;
  const text = `The California sky at ${tell(held === null ? now : dayStart + held * 60000)}`;
  if (text !== lastCaption) {
    $("caption").textContent = lastCaption = text;
    slider.setAttribute("aria-valuetext", tell(dayStart + goal * 60000));
  }
  const L = luminance(pal[4]);
  document.documentElement.style.setProperty("--ink", 1.05 / (L + .05) >= (L + .05) / .053 ? "#fff" : "#07090f");
  document.querySelector("meta[name=theme-color]").content = css(pal[0]);

  if (!uni) {
    const h = (1 - HORIZON) * 100;
    document.body.style.background = `linear-gradient(${css(pal[0])}, ${css(pal[1])} ${h * .6}%, ${css(pal[2])} ${h}%, ${css(pal[3])} ${h}%, ${css(pal[4])})`;
    return;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(uni.size, canvas.width, canvas.height);
  gl.uniform1f(uni.clock, still.matches ? 0 : performance.now() / 1000 % 3600);
  gl.uniform1f(uni.horizon, HORIZON);
  const radius = Math.min(.062, .085 * innerWidth / innerHeight);
  gl.uniform1f(uni.radius, radius);
  ["zenith", "middle", "low", "far", "near", "disc"].forEach((n, i) => gl.uniform3fv(uni[n], pal[i]));
  gl.uniform2fv(uni.sun, place(S, radius)); gl.uniform2fv(uni.moon, place(M, radius * .82));
  gl.uniform1f(uni.sunAlt, S.alt); gl.uniform1f(uni.lit, M.lit); gl.uniform1f(uni.tilt, M.tilt);
  gl.uniform1f(uni.night, Math.min(1, Math.max(0, (-S.alt + 1) / 9)));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// A picked time holds for a few seconds, then the sky drifts back to now.
slider.addEventListener("input", () => {
  held = +slider.value;
  clearTimeout(idle);
  idle = setTimeout(() => { held = null; if (still.matches) frame(); }, 6000);
  if (still.matches) frame();
});
addEventListener("resize", () => { resize(); frame(); });

let last = 0;
function loop(t) {
  if (!still.matches && t - last > 30) { last = t; frame(); }
  requestAnimationFrame(loop);
}
resize(); frame();
setInterval(() => still.matches && frame(), 20000);
requestAnimationFrame(loop);
