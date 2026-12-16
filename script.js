(() => {
  'use strict';
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const TAU = Math.PI * 2;
  const random = (a,b) => a + Math.random()*(b-a);
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const angleDiff = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let w=1,h=1,dpr=1,fish=[],ripples=[],last=0,raf=0;
  const pointer={x:0,y:0,active:false,last:0,rx:0,ry:0};
  const palettes=[['#87501b','#d89b38','#ffe6a0'],['#a96b25','#efb742','#fff0b4'],['#694020','#b87c37','#eac17a'],['#a99464','#e6d4a1','#fff8db']];
  function resize(){
    const oldW=w,oldH=h;
    w=window.innerWidth;h=window.innerHeight;dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    fish.forEach(f=>{f.x*=w/oldW;f.y*=h/oldH;});
    if(motion.matches) render(0,0);
  }
  function emit(x,y,strength=1){if(ripples.length<35)ripples.push({x,y,age:0,strength});}
  window.addEventListener('pointermove',e=>{
    if(motion.matches)return;
    const now=performance.now();pointer.x=e.clientX;pointer.y=e.clientY;pointer.active=true;pointer.last=now;
    if(Math.hypot(pointer.x-pointer.rx,pointer.y-pointer.ry)>25 && now-(pointer.lastRipple||0)>85){emit(pointer.x,pointer.y,.65);pointer.rx=pointer.x;pointer.ry=pointer.y;pointer.lastRipple=now;}
  },{passive:true});
  window.addEventListener('pointerdown',e=>{if(!motion.matches)emit(e.clientX,e.clientY,1);},{passive:true});
  document.addEventListener('pointerleave',()=>pointer.active=false);
  window.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')pointer.active=false;});
  window.addEventListener('pointercancel',()=>pointer.active=false);
  window.addEventListener('blur',()=>pointer.active=false);
  class Koi {
    constructor(depth,baseLength,follow){
      this.depth=depth;this.length=baseLength;this.follow=follow;
      this.x=random(0,w);this.y=random(0,h);this.a=random(0,TAU);
      this.speed=random(24,43)*(1-depth*.36)*Math.pow(100/baseLength,.35);
      this.phase=random(0,TAU);this.frequency=random(3.3,5.4);this.wander=random(0,TAU);
      this.palette=palettes[Math.floor(random(0,palettes.length))];
    }
    update(dt,t){
      this.phase+=dt*this.frequency;
      this.wander+=dt*.43;
      let turn=Math.sin(this.wander)*.32+Math.sin(this.wander*.47)*.19;
      const dx=pointer.x-this.x,dy=pointer.y-this.y,d=Math.hypot(dx,dy);
      if(pointer.active&&this.follow&&d<Math.max(w,h)*.72){
        let target=Math.atan2(dy,dx);
        if(d<this.length*.85+45)target+=Math.PI*.48;
        turn=clamp(angleDiff(target,this.a)*1.3,-1.05,1.05);
      }
      const margin=Math.min(100,w*.16,h*.16);
      if(this.x<margin||this.x>w-margin||this.y<margin||this.y>h-margin){
        turn=clamp(angleDiff(Math.atan2(h*.5-this.y,w*.5-this.x),this.a)*1.1,-1.1,1.1);
      }
      this.a+=turn*dt;
      const speed=this.speed*(1+.13*Math.sin(this.phase));
      this.x+=Math.cos(this.a)*speed*dt;this.y+=Math.sin(this.a)*speed*dt;
      // Recover gracefully if a resize or long turn takes a fish outside the viewport.
      const pad=this.length;
      if(this.x < -pad)this.x=w+pad;if(this.x>w+pad)this.x=-pad;
      if(this.y < -pad)this.y=h+pad;if(this.y>h+pad)this.y=-pad;
    }
    draw(){
      const L=this.length*Math.min(1,w/600), p=this.phase;
      const center=t=>({x:(.40-t)*L,y:Math.sin(p-t*7.5)*L*.105*t*t});
      const tangent=t=>{const a=center(Math.max(0,t-.008)),b=center(Math.min(1,t+.008));return Math.atan2(b.y-a.y,b.x-a.x);};
      const edge=(t,side)=>{const c=center(t),a=tangent(t);const radius=L*(.022+.125*Math.pow(Math.sin(Math.PI*Math.pow(t,.65)),.85))*(1-.67*t);return {x:c.x+side*Math.sin(a)*radius,y:c.y-side*Math.cos(a)*radius};};
      const trace=pts=>{ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length-1;i++)ctx.quadraticCurveTo(pts[i].x,pts[i].y,(pts[i].x+pts[i+1].x)/2,(pts[i].y+pts[i+1].y)/2);ctx.lineTo(pts.at(-1).x,pts.at(-1).y);};
      ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.a);
      ctx.globalAlpha=1-this.depth*.55;
      // Pectoral fins: curved translucent membranes with fine rays.
      for(const s of [-1,1]){
        const c=center(.25),flap=Math.sin(p*.8+s*.7)*.13;
        ctx.save();ctx.translate(c.x,c.y);ctx.rotate(s*(.18+flap));
        const g=ctx.createLinearGradient(0,0,-L*.25,s*L*.24);g.addColorStop(0,this.palette[1]);g.addColorStop(1,'rgba(245,210,143,0.05)');ctx.fillStyle=g;
        ctx.beginPath();ctx.moveTo(L*.045,s*L*.035);ctx.bezierCurveTo(-L*.005,s*L*.19,-L*.21,s*L*.27,-L*.28,s*L*.18);ctx.bezierCurveTo(-L*.19,s*L*.09,-L*.07,s*L*.045,L*.045,s*L*.035);ctx.fill();
        ctx.strokeStyle='rgba(255,232,178,.23)';ctx.lineWidth=Math.max(.4,L*.004);
        for(let j=1;j<=4;j++){ctx.beginPath();ctx.moveTo(0,s*L*.045);ctx.quadraticCurveTo(-L*.10,s*L*.10,-L*(.13+j*.031),s*L*(.12+j*.016));ctx.stroke();}ctx.restore();
      }
      // Tail is attached to the moving spine and rotates with its tangent.
      const tail=center(1);ctx.save();ctx.translate(tail.x,tail.y);ctx.rotate(tangent(1)-Math.PI+Math.sin(p-7.5)*.24);
      const fin=ctx.createLinearGradient(0,0,-L*.35,0);fin.addColorStop(0,this.palette[1]);fin.addColorStop(1,'rgba(255,216,135,0.12)');ctx.fillStyle=fin;
      ctx.beginPath();ctx.moveTo(L*.035,-L*.025);ctx.bezierCurveTo(-L*.10,-L*.05,-L*.22,-L*.19,-L*.36,-L*.15);ctx.bezierCurveTo(-L*.28,-L*.065,-L*.22,-L*.022,-L*.19,0);ctx.bezierCurveTo(-L*.22,L*.022,-L*.28,L*.065,-L*.36,L*.15);ctx.bezierCurveTo(-L*.22,L*.19,-L*.10,L*.05,L*.035,L*.025);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(255,235,188,.25)';ctx.lineWidth=Math.max(.4,L*.004);
      for(const s of [-1,1])for(let j=1;j<=4;j++){ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-L*.15,s*L*.03*j/2,-L*(.19+.038*j),s*L*.035*j);ctx.stroke();}ctx.restore();
      // One continuous skin outline, not overlapping circles.
      const top=[],bottom=[];for(let i=0;i<=32;i++){top.push(edge(i/32,1));bottom.unshift(edge(i/32,-1));}
      const body=ctx.createLinearGradient(0,-L*.15,0,L*.15);body.addColorStop(0,this.palette[0]);body.addColorStop(.32,this.palette[1]);body.addColorStop(.48,this.palette[2]);body.addColorStop(.67,this.palette[1]);body.addColorStop(1,this.palette[0]);
      ctx.beginPath();trace(top.concat(bottom));ctx.closePath();ctx.fillStyle=body;ctx.fill();
      ctx.save();ctx.clip();ctx.strokeStyle='rgba(110,67,20,.20)';ctx.lineWidth=Math.max(.35,L*.0035);
      // Scale rows follow the same curved spine as the skin.
      for(let i=4;i<23;i++){const t=i/27,c=center(t),a=tangent(t)-Math.PI;ctx.save();ctx.translate(c.x,c.y);ctx.rotate(a);for(let j=-1;j<=1;j++){const y=j*L*.037;ctx.beginPath();ctx.moveTo(-L*.018,y-L*.025);ctx.quadraticCurveTo(L*.035,y,-L*.018,y+L*.025);ctx.stroke();}ctx.restore();}
      ctx.strokeStyle='rgba(255,250,210,.35)';ctx.lineWidth=L*.014;ctx.beginPath();trace(Array.from({length:25},(_,i)=>center(.12+i/24*.72)));ctx.stroke();ctx.restore();
      // Eyes and short barbels, seen from above.
      for(const s of [-1,1]){ctx.fillStyle='#302315';ctx.beginPath();ctx.arc(L*.31,s*L*.055,Math.max(.9,L*.013),0,TAU);ctx.fill();ctx.strokeStyle=this.palette[2];ctx.lineWidth=L*.005;ctx.beginPath();ctx.moveTo(L*.39,s*L*.022);ctx.quadraticCurveTo(L*.45,s*L*.04,L*.43,s*L*.07);ctx.stroke();}
      ctx.restore();
    }
  }
  function init(){
    const count=w<700?8:14;
    fish=Array.from({length:count},(_,i)=>{const depth=i/(count-1);return new Koi(depth,random(95,180)*(1-depth*.57),i%3!==0);}).sort((a,b)=>b.depth-a.depth);
  }
  function water(t){
    const g=ctx.createRadialGradient(w*.4,h*.28,0,w*.5,h*.5,Math.max(w,h)*.8);g.addColorStop(0,'#17343a');g.addColorStop(.48,'#0b2029');g.addColorStop(1,'#050c16');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.lineWidth=1;for(let j=0;j<12;j++){ctx.strokeStyle='rgba(150,210,205,.055)';ctx.beginPath();for(let x=0;x<=w+24;x+=24){const y=h*j/11+Math.sin(x*.009+j*1.8+t*.35)*13+Math.sin(x*.018-t*.2+j)*5;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}
  }
  function render(t,dt){
    water(t);if(pointer.active&&performance.now()-pointer.last>2000)pointer.active=false;
    fish.forEach(f=>{if(dt)f.update(dt,t);f.draw();});
    ripples=ripples.filter(r=>r.age<1.5);for(const r of ripples){r.age+=dt;const opacity=(1-r.age/1.5)*.23*r.strength;ctx.strokeStyle=`rgba(196,228,216,${Math.max(0,opacity)})`;ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(r.x,r.y,8+r.age*66,5+r.age*48,0,0,TAU);ctx.stroke();}
  }
  function frame(now){const dt=last?Math.min((now-last)/1000,.04):0;last=now;render(now/1000,dt);raf=requestAnimationFrame(frame);}
  function restart(){cancelAnimationFrame(raf);last=0;if(motion.matches){ripples=[];render(0,0);}else if(!document.hidden)raf=requestAnimationFrame(frame);}
  resize();init();restart();window.addEventListener('resize',resize);motion.addEventListener('change',restart);document.addEventListener('visibilitychange',restart);
})();
