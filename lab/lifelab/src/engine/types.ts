export type Vec2 = {x:number; z:number};
export type Action = 'explore' | 'eat' | 'drink' | 'sleep' | 'play';
export type Need = 'energy' | 'hunger' | 'thirst' | 'curiosity' | 'trust' | 'joy';
export type Needs = Record<Need,number>;
export type EventKind = 'life' | 'decision' | 'resource' | 'social';
export interface JournalEntry {time:number;kind:EventKind;message:string}
export interface Decision {action:Action;score:number;eligible:boolean}
export interface PetState {
  name:string; position:Vec2; heading:number; moving:boolean; action:Action;
  needs:Needs; phase:'travel'|'perform'; target:Vec2|null;
}
export interface Snapshot {
  version:1; seed:number; rngState:number; elapsed:number; pet:PetState;
  food:number;water:number;memory:Record<string,number>;journal:JournalEntry[];
  distance:number;decisions:number;actions:Record<Action,number>;
}
export const clamp=(n:number,a=0,b=100)=>Math.min(b,Math.max(a,n));
export const distance=(a:Vec2,b:Vec2)=>Math.hypot(a.x-b.x,a.z-b.z);
export const actionLabel:Record<Action,string>={explore:'Explore',eat:'Eat',drink:'Drink',sleep:'Rest',play:'Play'};
