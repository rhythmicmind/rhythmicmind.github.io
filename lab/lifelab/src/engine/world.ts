import type {Action,Vec2} from './types.ts';
import {distance} from './types.ts';
import {Random} from './random.ts';

export const RADIUS=6.15;
export const RESOURCES:Record<Exclude<Action,'explore'>,Vec2>={
  eat:{x:-2.2,z:-2.8},drink:{x:0.1,z:-3.5},sleep:{x:-3.45,z:2.55},play:{x:2.7,z:3.9}
};
export const OBSTACLES=[
  {name:'pond',x:3.25,z:-.3,r:1.52},
  {name:'tree',x:-3.6,z:-3.55,r:.69},
  {name:'stones',x:3.45,z:-3.45,r:.72},
  {name:'bush',x:-4.6,z:-.3,r:.53},
  {name:'shelter',x:-4.36,z:2.55,r:.45},
  {name:'lantern',x:1.15,z:-4.65,r:.35}
];
export const isWalkable=(p:Vec2)=>Math.hypot(p.x,p.z)<RADIUS-.45 &&
  OBSTACLES.every(o=>distance(p,o)>o.r+.34);

export const cellKey=(p:Vec2)=>Math.round(p.x)+','+Math.round(p.z);
export function randomTarget(rng:Random,origin:Vec2,memory:Record<string,number>):Vec2{
  let best=origin,score=-Infinity;
  for(let i=0;i<45;i++){
    const a=rng.range(0,Math.PI*2),r=Math.sqrt(rng.next())*(RADIUS-.65);
    const p={x:Math.cos(a)*r,z:Math.sin(a)*r};
    if(!isWalkable(p)||distance(p,origin)<1.15)continue;
    const s=1/(1+(memory[cellKey(p)]||0))+rng.next()*.4-distance(p,origin)*.025;
    if(s>score){score=s;best=p;}
  }
  return best;
}
export function clearSegment(a:Vec2,b:Vec2){
  const n=Math.max(1,Math.ceil(distance(a,b)/.16));
  for(let i=0;i<=n;i++){
    const t=i/n;
    if(!isWalkable({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}))return false;
  }
  return true;
}

/** A* over a walkable half-unit lattice. Paths are smoothed by line of sight. */
export function findPath(start:Vec2,goal:Vec2):Vec2[]{
  if(!isWalkable(start)||!isWalkable(goal))return [];
  if(clearSegment(start,goal))return [{...goal}];
  const STEP=.45;
  const key=(x:number,z:number)=>x+','+z;
  const parse=(k:string)=>{const[x,z]=k.split(',').map(Number);return{x:x*STEP,z:z*STEP};};
  function anchor(p:Vec2){
    let best:string|null=null,d=Infinity;
    const x=Math.round(p.x/STEP),z=Math.round(p.z/STEP);
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const k=key(x+i,z+j),q=parse(k),dd=distance(p,q);
      if(dd<d&&isWalkable(q)&&clearSegment(p,q)){best=k;d=dd;}
    }
    return best;
  }
  const s=anchor(start),g=anchor(goal);if(!s||!g)return [];
  const cost=new Map([[s,0]]),parent=new Map<string,string>(),open=new Set([s]);
  const closed=new Set<string>();
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(open.size){
    let cur='',best=Infinity;for(const k of open){const f=cost.get(k)!+distance(parse(k),parse(g));if(f<best){best=f;cur=k;}}
    if(cur===g){
      const path:Vec2[]=[{...goal},parse(g)];for(let k=g;k!==s;){k=parent.get(k)!;path.push(parse(k));}path.push({...start});path.reverse();
      const smooth:Vec2[]=[];let at=0;
      while(at<path.length-1){let next=path.length-1;while(next>at+1&&!clearSegment(path[at],path[next]))next--;smooth.push(path[next]);at=next;}
      return smooth;
    }
    open.delete(cur);closed.add(cur);const p=parse(cur);const [x,z]=cur.split(',').map(Number);
    for(const [i,j] of dirs){
      const n=key(x+i,z+j),q=parse(n);
      if(closed.has(n)||!isWalkable(q)||!clearSegment(p,q))continue;
      const tentative=cost.get(cur)!+distance(p,q);
      if(tentative<(cost.get(n)??Infinity)){cost.set(n,tentative);parent.set(n,cur);open.add(n);}
    }
  }
  return [];
}
