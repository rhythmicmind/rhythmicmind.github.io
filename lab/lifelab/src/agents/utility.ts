import type {Decision,Needs,Action} from '../engine/types.ts';

export const actionReasons:Record<Action,string>={
  explore:'Curiosity encourages visits to less familiar parts of the habitat.',
  eat:'Hunger makes the food bowl a priority.',
  drink:'Thirst makes water a priority.',
  sleep:'Low energy makes the charging mat attractive.',
  play:'Playfulness and social stimulation make the toy attractive.'
};
/** Scores are transparent and reproducible, not a learned policy. */
export function utility(n:Needs,food:number,water:number,invitation:number):Decision[]{
  return [
    {action:'eat',score:n.hunger*.92+Math.max(0,n.hunger-65)*.6,eligible:food>.5},
    {action:'drink',score:n.thirst*1.04+Math.max(0,n.thirst-65)*.6,eligible:water>.5},
    {action:'sleep',score:(100-n.energy)*1.12,eligible:true},
    {action:'play',score:(100-n.joy)*.72+invitation*27+Math.min(n.energy,75)*.12,eligible:n.energy>15},
    {action:'explore',score:n.curiosity*.78+12,eligible:n.energy>8}
  ].map(d=>({...d,action:d.action as Action,score:Math.min(100,Math.max(0,d.score))}))
   .sort((a,b)=>(b.eligible?b.score:-1)-(a.eligible?a.score:-1));
}
