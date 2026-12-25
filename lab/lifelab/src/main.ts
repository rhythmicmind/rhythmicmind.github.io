import './style.css';
import {Simulation,formatTime} from './engine/simulation.ts';
import {actionLabel} from './engine/types.ts';
import type {Need,Action} from './engine/types.ts';
import {actionReasons} from './agents/utility.ts';
import {loadSave,save,resetSave} from './storage/save.ts';
import {SceneView} from './view/scene.ts';
import {MapView} from './view/fallback.ts';
import type {HabitatView} from './view/scene.ts';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const set=(id:string,s:string)=>{if(el(id).textContent!==s)el(id).textContent=s;};
const saved=await loadSave();
let sim=new Simulation(saved?.seed??20261225,saved??undefined);
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,speed=1,follow=false,resetting=false,dirty=true;
let view:HabitatView;
function feedback(s:string){set('feedback',s);}
function pat(){sim.petCompanion();dirty=true;feedback(sim.pet.name+' enjoyed a pat. Trust increased.');refresh();}
try{view=new SceneView(el('habitat'),pat);}catch(e){console.warn('3D view unavailable',e);view=new MapView(el('habitat'),pat);set('scene-help','2D view · WebGL unavailable');el<HTMLButtonElement>('follow').disabled=true;el<HTMLButtonElement>('camera-reset').disabled=true;}
const needLabels:Record<Need,string>={energy:'Energy',hunger:'Hunger',thirst:'Thirst',curiosity:'Curiosity',trust:'Trust',joy:'Joy'};
const needKeys=Object.keys(needLabels) as Need[];
function bar(label:string){const row=document.createElement('div');row.className='bar-row';const title=document.createElement('span'),value=document.createElement('span'),track=document.createElement('span'),fill=document.createElement('span');title.textContent=label;value.className='value';track.className='track';track.append(fill);row.append(title,value,track);return {row,title,value,fill};}
const needs=Object.fromEntries(needKeys.map(k=>{const b=bar(needLabels[k]);el('needs').append(b.row);return[k,b];})) as Record<Need,ReturnType<typeof bar>>;
const scoreRows=Object.fromEntries((Object.keys(actionLabel) as Action[]).map(k=>[k,bar(actionLabel[k])])) as Record<Action,ReturnType<typeof bar>>;
let lastJournal='';
function refresh(){
  const p=sim.pet,time=formatTime(sim.elapsed);set('day',time.label);set('daylight',time.h<6||time.h>=19?'Night':time.h<11?'Morning':time.h<16?'Afternoon':'Evening');
  const perform:Record<Action,string>={explore:'Exploring',eat:'Eating',drink:'Drinking',sleep:'Resting',play:'Playing'};const travel:Record<Action,string>={explore:'Exploring',eat:'Seeking food',drink:'Seeking water',sleep:'Heading to rest',play:'Heading to the toy'};
  set('action',(p.phase==='perform'?perform:travel)[p.action]);set('reason',actionReasons[p.action]);
  needKeys.forEach(k=>{needs[k].value.textContent=Math.round(p.needs[k])+'%';needs[k].fill.style.width=p.needs[k]+'%';});
  const scores=el('scores');sim.scores.forEach(d=>{const b=scoreRows[d.action];b.value.textContent=d.eligible?Math.round(d.score).toString():'Unavailable';b.row.className='bar-row'+(p.action===d.action?' chosen':'')+(!d.eligible?' ineligible':'');b.fill.style.width=d.score+'%';scores.append(b.row);});
  set('food',Math.round(sim.food)+'% available');set('water',Math.round(sim.water)+'% available');
  set('distance',sim.distance.toFixed(1)+' u');set('cells',Object.keys(sim.memory).length.toString());set('decisions',String(sim.decisions));set('elapsed',Math.floor(sim.elapsed)+' s');
  const entries=sim.journal.slice(-12).reverse();const key=JSON.stringify(entries);if(key!==lastJournal){lastJournal=key;const list=el('journal');list.replaceChildren();for(const j of entries){const li=document.createElement('li'),t=document.createElement('time'),m=document.createElement('span');t.textContent=formatTime(j.time).label;m.textContent=j.message;li.append(t,m);list.append(li);}}
  el('run-state').classList.toggle('paused',paused);el('run-state').lastChild!.textContent=paused?' Paused':' Running';set('pause',paused?'Resume':'Pause');el('pause').setAttribute('aria-pressed',String(paused));
}
el<HTMLInputElement>('name').value=sim.pet.name;
async function persist(){if(!dirty||resetting)return;dirty=false;const ok=await save(sim.snapshot());set('save-state',ok?'Saved on this device':'Storage unavailable');}
el('pause').addEventListener('click',()=>{paused=!paused;refresh();void persist();});
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(b=>b.addEventListener('click',()=>{speed=Number(b.dataset.speed);document.querySelectorAll('[data-speed]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));feedback('Time speed set to '+speed+'×.');}));
el('follow').addEventListener('click',()=>{follow=!follow;view.setFollow(follow);el('follow').setAttribute('aria-pressed',String(follow));});
el('camera-reset').addEventListener('click',()=>{follow=false;view.resetCamera();el('follow').setAttribute('aria-pressed','false');});
el('feed').addEventListener('click',()=>{sim.refill('food');feedback('The food bowl is full.');dirty=true;refresh();});
el('water-btn').addEventListener('click',()=>{sim.refill('water');feedback('The water bowl is full.');dirty=true;refresh();});
el('play').addEventListener('click',()=>{sim.invitePlay();feedback('Play invitation sent. '+sim.pet.name+' can choose when to play.');dirty=true;refresh();});
el('pet').addEventListener('click',pat);
el('rename-form').addEventListener('submit',e=>{e.preventDefault();sim.rename(el<HTMLInputElement>('name').value);el<HTMLInputElement>('name').value=sim.pet.name;dirty=true;feedback('Companion named '+sim.pet.name+'.');refresh();void persist();});
el('reset').addEventListener('click',async()=>{if(!confirm('Start over? This clears your companion’s saved progress on this device.'))return;resetting=true;el<HTMLButtonElement>('reset').disabled=true;paused=true;await resetSave();sim=new Simulation(crypto.getRandomValues(new Uint32Array(1))[0]);el<HTMLInputElement>('name').value=sim.pet.name;follow=false;view.resetCamera();el('follow').setAttribute('aria-pressed','false');dirty=true;resetting=false;el<HTMLButtonElement>('reset').disabled=false;feedback('A new simulation is ready. Resume when you are ready.');refresh();await persist();});
let last=performance.now(),lastUI=0;
function frame(now:number){const dt=Math.min(.08,Math.max(0,(now-last)/1000));last=now;if(!document.hidden){if(!paused&&!resetting){sim.advance(dt*speed);dirty=true;}view.render(sim,dt,paused);if(now-lastUI>160){refresh();lastUI=now;}}requestAnimationFrame(frame);}
document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)void persist();});window.addEventListener('pagehide',()=>{void persist();});
setInterval(()=>{void persist();},6000);set('save-state',saved?'Restored from this device':'Progress saves on this device');refresh();requestAnimationFrame(frame);
