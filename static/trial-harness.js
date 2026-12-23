(async () => {
const FROM=window.FROM,N=6;
const out=document.createElement('pre');out.id='running';document.body.innerHTML='';document.body.append(out);
const T0=performance.now();const log=(...a)=>(out.textContent+=((performance.now()-T0)/1000).toFixed(1)+'s '+a.join(' ')+'\n');
const sleep=(ms)=>new Promise((r)=>setTimeout(r,ms));
const until=async(f,ms=9000)=>{const e=Date.now()+ms;let v;while(!(v=f())&&Date.now()<e)await sleep(50);return v;};
const hex=(b)=>[...new Uint8Array(b)].map((x)=>x.toString(16).padStart(2,'0')).join('');
const key=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async(s)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
let report=()=>{};setTimeout(()=>{if(out.id!=='done'){log('STOPPED BY CLOCK');report();out.id='done';}},42000);
try{
const rows=(await(await fetch('https://datasets-server.huggingface.co/rows?dataset=hf-internal-testing%2Flibrispeech_asr_dummy&config=clean&split=validation&offset='+FROM+'&length=20',{referrerPolicy:'no-referrer'})).json()).rows.filter((r)=>r.row.text.length<75).slice(0,N);
const clips=await Promise.all(rows.map(async(r)=>({i:r.row_idx,ref:r.row.text,bytes:await(await fetch(r.row.audio[0].src,{referrerPolicy:'no-referrer'})).arrayBuffer()})));log('clips',clips.length);
const hostKey=key();const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hostKeyHash:await sha(hostKey)})});
const {code}=await r.json();log('room',r.status);
const socket=(hello)=>new Promise((ok,no)=>{const ws=new WebSocket('wss://'+location.host+'/api/room/'+code);ws.onopen=()=>{ws.send(JSON.stringify({type:'hello',protocol:2,...hello}));ok(ws);};ws.onerror=no;});
const host=await socket({role:'host',key:hostKey});const names=['Ann','Ben','Cal'];
host.send(JSON.stringify({type:'publish',gameId:'caption-trial',state:{seats:names.map((_,i)=>({seatId:'s'+(i+1),seatNumber:i+1,dead:false})),today:{nominations:[],executions:[]}}}));
await sleep(300);const P=[];
for(const name of names){const k=key();const p={name,k,id:(await sha(k)).slice(0,24)};p.ws=await socket({role:'player',key:k});await sleep(120);p.ws.send(JSON.stringify({type:'request',name}));P.push(p);}
await sleep(300);P.forEach((p,i)=>host.send(JSON.stringify({type:'seat',memberId:p.id,seatId:'s'+(i+1)})));await sleep(300);[host,...P.map((p)=>p.ws)].forEach((w)=>w.close());
const D={};for(const [n,k,v] of [['ST','grim-games-room-host',{code,key:hostKey}],...P.map((p)=>[p.name,'grim-games-room-player',{key:p.k}])]){
const f=document.createElement('iframe');f.name='grimbinder-phone-'+n;localStorage.setItem(f.name+':'+k,JSON.stringify(v));f.style.cssText='width:420px;height:700px';f.allow='microphone; autoplay';f.src='/spikes/voice';document.body.append(f);D[n]={n,f};}
await sleep(300);
const q=(d,s)=>[...(d.f.contentDocument?.querySelectorAll(s)??[])];const byText=(d,s,t)=>q(d,s).find((e)=>e.textContent.trim().startsWith(t));
const click=async(d,s,t)=>{const e=await until(()=>{const x=byText(d,s,t);return x&&!x.disabled&&!x.querySelector('input')?.disabled&&x;});if(!e)throw Error(d.n+': no '+t);e.click();};
const text=(d,id)=>q(d,'[data-testid='+id+']')[0]?.textContent.trim()??'';const all=Object.values(D);
const seen=[];report=()=>{log('SEEN '+JSON.stringify(seen));log('OWN '+text(D.Ben,'voice-own-sent'));log(all.map((d)=>d.n+' lines '+q(d,'[data-testid=voice-transcript] li[data-speaker]').length+' '+text(d,'voice-status')).join(' / '));};
for(const d of all){if(!(await until(()=>byText(d,'button','Connect'),15000)))throw Error(d.n+' page did not open');const w=d.f.contentWindow;
const mic=async()=>{const ac=new w.AudioContext({sampleRate:48000});await ac.resume();const dest=ac.createMediaStreamDestination();const o=ac.createOscillator(),g=ac.createGain();g.gain.value=0.002;o.connect(g).connect(dest);o.start();d.say=async(b)=>{const a=await ac.decodeAudioData(b.slice(0));const s=ac.createBufferSource();s.buffer=a;s.connect(dest);const c=a.getChannelData(0);let last=c.length;while(last>0&&Math.abs(c[last-1])<0.02)last--;s.start();return{full:a.duration,speech:last/a.sampleRate};};return dest.stream;};
if(w.navigator.mediaDevices)w.navigator.mediaDevices.getUserMedia=mic;else Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:mic}});
const l=byText(d,'label','Room code'),i=l.querySelector('input')??d.f.contentDocument.getElementById(l.htmlFor);Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(i,code);i.dispatchEvent(new w.Event('input',{bubbles:true}));await sleep(50);await click(d,'button','Connect');}
await until(()=>all.every((d)=>/ready/.test(text(d,'voice-status'))));
await click(D.ST,'label[data-scope=switch]','Voice and video on');await sleep(500);
for(const d of all){await click(d,'button','Join with microphone');await sleep(150);}
await until(()=>all.every((d)=>/ in\b/.test(text(d,'voice-status'))));log(all.map((d)=>d.n+'='+text(d,'voice-status')).join(' / '));
await click(D.Ben,'label[data-scope=switch]','My device sends');
await click(D.Cal,'label[data-scope=switch]','Show captions');
for(const n of ['Ann','Ben'])await click(D[n],'label[data-scope=switch]','Caption my voice');
await until(()=>/Ann/.test(text(D.Cal,'voice-transcribing'))&&/Ben/.test(text(D.Cal,'voice-transcribing')),6000);log(text(D.Cal,'voice-transcribing'));await sleep(1800);
const have=new Set();let now;
const watch=setInterval(()=>{for(const l of q(D.Cal,'[data-testid=voice-transcript] li[data-speaker]')){const k=l.querySelector('strong').textContent+'|'+l.dataset.started;if(have.has(k))continue;have.add(k);seen.push({who:l.querySelector('strong').textContent,at:Math.round(performance.now()),text:l.querySelector('p').textContent.trim()});}},25);
const said=[];for(const c of clips){if(performance.now()-T0>31000)break;const at=performance.now();const [a]=await Promise.all([D.Ann.say(c.bytes),D.Ben.say(c.bytes)]);said.push({i:c.i,end:Math.round(at+a.speech*1000)});await sleep(a.full*1000+1300);}
await until(()=>seen.length>=2*said.length,5000);clearInterval(watch);log('SAID '+JSON.stringify(said));report();
}catch(e){log('ERROR',e?.stack??e);report();}
out.id='done';
})();
