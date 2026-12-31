(() => {
'use strict';
// Hands the note to a small mail script on Google. Plain text and no
// cookies, so the browser sends it in one step. Google answers from a second
// address, which the browser follows by itself.
const endpoint="https://script.google.com/macros/s/AKfycbyHd7AQ5AXthbgA7Wu4Qmdh0FTjolpcF8rrRHe7PeROJvQ6mqcOKsUxsO-YzqeKxW4lKQ/exec";
async function deliver(words) {
  const stop=new AbortController(), late=setTimeout(()=>stop.abort(),30000);
  try {
    const reply=await fetch(endpoint,{method:'POST',body:JSON.stringify(words),credentials:'omit',
      referrerPolicy:'no-referrer',signal:stop.signal});
    return (await reply.json()).ok===true?'sent':'failed';
  } catch { return 'unsure'; }
  finally { clearTimeout(late); }
}
// The card that opens over the view. deliver(words) comes from live.js on the
// real page and mock.js on the mock-up. It answers sent, failed, or unsure when
// no answer came back.
const home=document.getElementById('daylight');
const note=home.querySelector('.note'), card=note.querySelector('.card'), mark=home.querySelector('.write');
const {message,name:who,reach}=card.elements;
const status=card.querySelector('.status'), send=card.querySelector('.send'), news=home.querySelector('.news');
const about='This comes to my inbox through Google. The site keeps no copy.';
const longest=4000, pace=3100;
let opened=0, last='', id='', unseen=false;

// An unsent note survives a reload in this tab, with its number, so trying it
// again still can't make a copy. It never leaves the browser.
const draft={
  save(){ try { sessionStorage.setItem('postcard',JSON.stringify([message.value,who.value,reach.value,last,id])); } catch {} },
  drop(){ try { sessionStorage.removeItem('postcard'); } catch {} },
  load(){ try { [message.value,who.value,reach.value,last,id]=JSON.parse(sessionStorage.getItem('postcard'))||['','','','','']; } catch {} }
};
function show(state,words=about) {
  card.dataset.state=state;
  status.textContent=words;
  send.textContent={sending:'Sending…',failed:'Try again'}[state]||'Send';
  send.setAttribute('aria-disabled',String(state==='sending'));
  message.readOnly=who.readOnly=reach.readOnly=state==='sending';
}
// Words beside the envelope, for someone who put the card away too soon.
function tell(words) {
  mark.querySelector('.word').textContent=news.textContent=words;
  mark.setAttribute('aria-label',words?words+' Open the card':'Get ahold of Jordan');
}
function blank() { card.reset(); last=''; opened=performance.now(); show('ready'); }

mark.addEventListener('click',()=>{
  if(!opened) opened=performance.now();
  if(card.dataset.state==='sent' && !unseen) blank();
  unseen=false;
  tell('');
  // Fetched the first time the card opens.
  const stamp=card.querySelector('.stamp img');
  if(!stamp.src) stamp.src=stamp.dataset.src;
  note.showModal();
  // A phone shouldn't throw its keyboard over the card before it has been seen.
  (matchMedia('(pointer: coarse)').matches ? card.querySelector('h2') : message).focus();
});
// Closing never loses the note. One on its way still goes.
const close=()=>note.close();
card.querySelector('.close').addEventListener('click',close);
let outside=false;
note.addEventListener('pointerdown',e=>{ outside=e.target.matches('.note, .stand'); });
note.addEventListener('click',e=>{ if(outside && e.target.matches('.note, .stand')) close(); });

// Return in the name field moves on instead of sending half a card.
who.addEventListener('keydown',e=>{ if(e.key==='Enter' && !e.isComposing) { e.preventDefault(); reach.focus(); } });
const extra=()=>message.value.trim().length-longest;
const tooLong=()=>show('long',extra()===1?'That’s 1 character too long.':'That’s '+extra().toLocaleString('en-US')+' characters too long.');
card.addEventListener('input',()=>{
  draft.save();
  if(extra()>0) tooLong();
  else if(['empty','long'].includes(card.dataset.state)) show('ready');
});

card.addEventListener('submit',async e=>{
  e.preventDefault();
  if(['sending','sent'].includes(card.dataset.state)) return;
  if(!message.value.trim()) { show('empty','Write a line or two first.'); message.focus(); return; }
  if(extra()>0) { tooLong(); message.focus(); return; }
  const words=Object.fromEntries(new FormData(card));
  // Trying the same note again keeps its number, so it can't arrive twice.
  if(last!==JSON.stringify(words)) {
    last=JSON.stringify(words);
    id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  }
  draft.save();
  show('sending','Sending your note.');
  // The script turns away anything quicker than three seconds, so wait it out.
  const spent=performance.now()-opened;
  if(spent<pace) await new Promise(done=>setTimeout(done,pace-spent));
  const result=await deliver({...words,id,seconds:Math.floor((performance.now()-opened)/1000)});
  if(result!=='sent') {
    show('failed',result==='failed'?'That didn’t go through. Your note is still here.':'It may not have gone through. Your note is still here.');
    if(!note.open) tell(result==='failed'?'Your note didn’t go through.':'Your note may not have gone through.');
    return;
  }
  draft.drop();
  const stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const part=Object.fromEntries(stamp.formatToParts(Date.now()).map(p=>[p.type,p.value]));
  card.querySelector('.day').textContent=(part.month+' '+part.day).toUpperCase();
  card.querySelector('.hour').textContent=part.hour+':'+part.minute+' '+part.dayPeriod;
  show('sent');
  note.scrollTop=0;
  unseen=!note.open;
  if(unseen) tell('Your note was sent.');
  else card.querySelector('.thanks').focus({preventScroll:true});
});
draft.load();
show('ready');
if(extra()>0) tooLong();
// The envelope appears once it has something to open.
if(note.showModal) mark.dataset.ready='';
})();
