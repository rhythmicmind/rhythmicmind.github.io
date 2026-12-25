import {Random} from './random.ts';
import {RESOURCES,cellKey,findPath,isWalkable,randomTarget} from './world.ts';
import {actionLabel,clamp,distance} from './types.ts';
import type {Action,Decision,EventKind,JournalEntry,PetState,Snapshot,Vec2} from './types.ts';
import {utility} from '../agents/utility.ts';

export const FIXED_STEP=.05;
export const DAY_SECONDS=480;
const actions=():Record<Action,number>=>({explore:0,eat:0,drink:0,sleep:0,play:0});
export function formatTime(elapsed:number){
  const mins=480+Math.floor(elapsed*1440/DAY_SECONDS);
  const day=Math.floor(mins/1440)+1,h=Math.floor(mins%1440/60),m=mins%60;
  return {day,h,m,label:'Day '+day+' · '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')};
}
export class Simulation {
  readonly seed:number;
  rng:Random;
  elapsed=0;
  pet:PetState={name:'Mochi',position:{x:.2,z:1.8},heading:.25,moving:false,action:'explore',phase:'travel',target:null,
    needs:{energy:82,hunger:32,thirst:26,curiosity:85,trust:20,joy:76}};
  food=100;water=100;memory:Record<string,number>={};journal:JournalEntry[]=[];
  distance=0;decisions=0;actions=actions();
  scores:Decision[]=[];
  private path:Vec2[]=[];
  private accumulator=0;
  private performed=0;
  private invitation=0;
  private lastCell='';
  private retry=0;
  private decisionAge=0;
  constructor(seed=20261225,snapshot?:Snapshot){
    this.seed=seed;this.rng=new Random(seed);
    if(snapshot){
      this.rng.state=snapshot.rngState;this.elapsed=snapshot.elapsed;this.pet=structuredClone(snapshot.pet);
      this.pet.moving=false;this.pet.target=null;this.food=snapshot.food;this.water=snapshot.water;
      this.memory={...snapshot.memory};this.journal=snapshot.journal.slice(-35);this.distance=snapshot.distance;
      this.decisions=snapshot.decisions;this.actions={...snapshot.actions};
      this.lastCell=cellKey(this.pet.position);this.select(true);
    }else{this.record('life','Mochi came online. A new habitat awaits.');this.remember();this.select();}
  }
  private record(kind:EventKind,message:string){
    this.journal.push({time:this.elapsed,kind,message});if(this.journal.length>40)this.journal.shift();
  }
  private remember(){
    const k=cellKey(this.pet.position);
    if(k!==this.lastCell){this.memory[k]=(this.memory[k]??0)+1;this.lastCell=k;}
  }
  rename(name:string){
    const cleaned=name.trim().replace(/\s+/g,' ').slice(0,24);
    if(cleaned){this.pet.name=cleaned;this.record('life','Companion named '+cleaned+'.');}
  }
  refill(resource:'food'|'water'){
    if(this[resource]>=99){this.record('resource','The '+resource+' bowl is already full.');return;}
    this[resource]=100;this.record('resource',resource==='food'?'Food bowl refilled.':'Water bowl refilled.');
    this.scores=utility(this.pet.needs,this.food,this.water,this.invitation);
  }
  invitePlay(){
    this.invitation=1;this.pet.needs.curiosity=clamp(this.pet.needs.curiosity+10);this.record('social','A play invitation was noticed.');
    this.scores=utility(this.pet.needs,this.food,this.water,this.invitation);
  }
  petCompanion(){
    this.pet.needs.trust=clamp(this.pet.needs.trust+4);this.pet.needs.joy=clamp(this.pet.needs.joy+8);
    this.record('social',this.pet.name+' enjoyed a gentle pat.');
    this.scores=utility(this.pet.needs,this.food,this.water,this.invitation);
  }
  /** Advance by virtual time in deterministic fixed ticks. No offline catch-up. */
  advance(virtualSeconds:number){
    this.accumulator+=Math.max(0,Math.min(virtualSeconds,10));
    while(this.accumulator+1e-9>=FIXED_STEP){this.tick(FIXED_STEP);this.accumulator-=FIXED_STEP;}
  }
  private select(resuming=false){
    this.scores=utility(this.pet.needs,this.food,this.water,this.invitation);
    const choices=this.scores.filter(s=>s.eligible);
    for(const decision of choices){
      const target=decision.action==='explore'?randomTarget(this.rng,this.pet.position,this.memory):RESOURCES[decision.action];
      const path=findPath(this.pet.position,target);
      if(!path.length&&distance(this.pet.position,target)>.1)continue;
      this.pet.action=decision.action;this.pet.target={...target};this.pet.phase='travel';this.path=path;
      this.performed=0;this.retry=0;this.decisionAge=0;this.pet.moving=false;
      if(!resuming){this.decisions++;this.actions[decision.action]++;this.record('decision',actionLabel[decision.action]+': utility '+Math.round(decision.score)+'.');}
      if(decision.action==='play')this.invitation=0;
      return;
    }
    // Valid worlds always have a rest location. This fallback handles edited habitats.
    this.pet.action='sleep';this.pet.phase='perform';this.pet.target={...this.pet.position};this.performed=0;this.pet.moving=false;
  }
  private tick(dt:number){
    this.elapsed+=dt;const p=this.pet,n=p.needs;this.invitation=Math.max(0,this.invitation-dt/45);
    n.hunger=clamp(n.hunger+.29*dt);n.thirst=clamp(n.thirst+.37*dt);
    n.curiosity=clamp(n.curiosity+.42*dt);n.joy=clamp(n.joy-.16*dt);
    if(p.phase==='travel'||p.action!=='sleep')n.energy=clamp(n.energy-(p.moving ? .52 : .18)*dt);
    this.scores=utility(n,this.food,this.water,this.invitation);
    this.decisionAge+=dt;
    // A pressing need may interrupt an ordinary journey, but avoid oscillation.
    const top=this.scores.find(d=>d.eligible);
    const current=this.scores.find(d=>d.action===p.action);
    if(p.phase==='travel'&&this.decisionAge>4&&top&&current&&top.action!==p.action&&top.score>current.score+32){
      this.select();return;
    }
    if(p.phase==='travel'){
      if(!this.path.length){p.phase='perform';p.moving=false;this.performed=0;
        // Face the resource prop when performing a stationary activity.
        if(p.action==='eat'||p.action==='drink')p.heading=Math.PI;
        if(p.action==='play')p.heading=Math.PI/4;
        if(p.action==='sleep')p.heading=0;
        return;}
      const dest=this.path[0],d=distance(p.position,dest),step=(1.45+.2*n.energy/100)*dt;
      if(d<=step){p.position={...dest};this.distance+=d;this.path.shift();p.moving=this.path.length>0;}
      else{
        const dx=(dest.x-p.position.x)/d,dz=(dest.z-p.position.z)/d;
        const next={x:p.position.x+dx*step,z:p.position.z+dz*step};
        if(!isWalkable(next)){this.retry++;if(this.retry>4)this.select();return;}
        p.position=next;this.distance+=step;p.heading=Math.atan2(dx,dz);p.moving=true;
      }
      this.remember();return;
    }
    p.moving=false;this.performed+=dt;
    switch(p.action){
      case 'eat': {const bite=Math.min(this.food,8*dt);this.food=clamp(this.food-bite);n.hunger=clamp(n.hunger-bite*1.65);n.joy=clamp(n.joy+1.5*dt);
        if(n.hunger<=12||this.food<=.5||this.performed>10){this.record('resource',p.name+' finished a meal.');this.select();}break;}
      case 'drink': {const sip=Math.min(this.water,9*dt);this.water=clamp(this.water-sip);n.thirst=clamp(n.thirst-sip*1.65);
        if(n.thirst<=10||this.water<=.5||this.performed>10){this.record('resource',p.name+' finished drinking.');this.select();}break;}
      case 'sleep':n.energy=clamp(n.energy+8.5*dt);if(n.energy>=95||this.performed>14){this.record('life',p.name+' finished resting.');this.select();}break;
      case 'play':n.joy=clamp(n.joy+9*dt);n.curiosity=clamp(n.curiosity-3.8*dt);n.energy=clamp(n.energy-.85*dt);
        if(this.performed>=5.8||n.energy<12){this.record('social',p.name+' played with the ball.');this.select();}break;
      case 'explore':n.curiosity=clamp(n.curiosity-12*dt);if(this.performed>=1.9){this.record('life','A patch of the habitat was explored.');this.select();}break;
    }
  }
  snapshot():Snapshot{return{version:1,seed:this.seed,rngState:this.rng.state,elapsed:this.elapsed,pet:structuredClone(this.pet),food:this.food,water:this.water,
    memory:{...this.memory},journal:this.journal.slice(-35),distance:this.distance,decisions:this.decisions,actions:{...this.actions}};}
}
export function validSnapshot(s:unknown):s is Snapshot{
  if(!s||typeof s!=='object')return false;
  const a=s as Snapshot;
  return a.version===1&&Number.isFinite(a.seed)&&Number.isFinite(a.rngState)&&Number.isFinite(a.elapsed)&&a.elapsed>=0&&
    typeof a.pet?.name==='string'&&a.pet.name.trim().length>0&&a.pet.name.length<=24&&
    !!a.pet.position&&Number.isFinite(a.pet.position.x)&&Number.isFinite(a.pet.position.z)&&isWalkable(a.pet.position)&&
    Number.isFinite(a.pet.heading)&&['explore','eat','drink','sleep','play'].includes(a.pet.action)&&
    !!a.pet.needs&&['energy','hunger','thirst','curiosity','trust','joy'].every(k=>Number.isFinite(a.pet.needs[k as keyof typeof a.pet.needs])&&a.pet.needs[k as keyof typeof a.pet.needs]>=0&&a.pet.needs[k as keyof typeof a.pet.needs]<=100)&&
    Number.isFinite(a.food)&&a.food>=0&&a.food<=100&&Number.isFinite(a.water)&&a.water>=0&&a.water<=100&&
    !!a.memory&&typeof a.memory==='object'&&Object.values(a.memory).every(v=>Number.isFinite(v)&&v>=0)&&
    Array.isArray(a.journal)&&a.journal.every(j=>typeof j.message==='string'&&Number.isFinite(j.time))&&
    Number.isFinite(a.distance)&&Number.isFinite(a.decisions)&&!!a.actions&&['explore','eat','drink','sleep','play'].every(k=>Number.isFinite(a.actions[k as Action]));
}
