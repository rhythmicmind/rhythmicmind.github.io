/** A deterministic PRNG. The state is part of the saved simulation. */
export class Random {
  state:number;
  constructor(seed:number){this.state=seed>>>0||1;}
  next(){this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;return this.state/4294967296;}
  range(min:number,max:number){return min+(max-min)*this.next();}
}
