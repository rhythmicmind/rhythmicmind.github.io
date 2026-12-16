/* Moonlit pond — dependency-free Canvas 2D. All speeds use CSS pixels/second.
   Changeable SETTINGS and FISH_SPECS for tuning the scene; website UI is independent. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const lerp = (a,b,t) => a+(b-a)*t;
  const rand = (a,b) => a+Math.random()*(b-a);
  const angleDiff = (a,b) => Math.atan2(Math.sin(b-a), Math.cos(b-a));
  const SETTINGS = { maxDPR: 2, idlePointerSeconds: 2.3, maxRipples: 24, rippleInterval: .14, fishCount: 6, runSeconds: 3.2, runSpeed: 225, guideOrbitRadius: 54, guideApproachSpeed: .84, guideOrbitSpeed: .66 };
  const FISH_SPECS = [
    {size:.72,speed:43,depth:.08,base:'#d8a72d',light:'#fae08a',dark:'#8b6414',mark:'#fff2c1',pattern:0,guide:true},
    {size:.88,speed:42,depth:.23,base:'#ddd9c6',light:'#f5edda',dark:'#929e98',mark:'#aa654d',pattern:2},
    {size:1.02,speed:35,depth:.05,base:'#c89a54',light:'#edcd86',dark:'#856136',mark:'#805038',pattern:0},
    {size:1.13,speed:32,depth:.36,base:'#b9b6a6',light:'#e1dbc2',dark:'#757e75',mark:'#a66543',pattern:3},
    {size:1.27,speed:26,depth:.12,base:'#d6b46f',light:'#f2d895',dark:'#897047',mark:'#b47649',pattern:1},
    {size:.71,speed:50,depth:.32,base:'#e0d8c1',light:'#f3e7cf',dark:'#929b90',mark:'#b66c4a',pattern:2}
  ];
  const canvas = document.getElementById('pond');
  const ctx = canvas.getContext('2d', {alpha:false});
  const motionButton = document.getElementById('motion-control');
  const motionLabel = document.getElementById('motion-label');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = mq.matches, raf = 0, last = 0, time = 0, W = 1, H = 1, DPR = 1, scale = 1;
  let fish = [], plants = [], ripples = [], waterLayer, causticsLayer;
  const pointer = {x:0,y:0,lastX:0,lastY:0,age:Infinity,inside:false,lastRipple:-10};
  const activePointer = () => pointer.inside && pointer.age < SETTINGS.idlePointerSeconds;
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed/4294967296; }; }
  function layer(w,h) { const c=document.createElement('canvas'); c.width=w;c.height=h;return c; }
  function ellipse(c,x,y,rx,ry,rot=0) {c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);}
  function radial(c,x,y,r,stops) {const g=c.createRadialGradient(x,y,0,x,y,r);for(const [p,v] of stops)g.addColorStop(p,v);return g;}
  // Cached water gradients, fine film grain, and a subtle long-wave caustic field.
  function buildWater() {
    const w=Math.ceil(W),h=Math.ceil(H);waterLayer=layer(w,h);const c=waterLayer.getContext('2d');
    const base=c.createLinearGradient(0,0,W,H);base.addColorStop(0,'#071820');base.addColorStop(.45,'#102b33');base.addColorStop(1,'#071a22');c.fillStyle=base;c.fillRect(0,0,W,H);
    c.fillStyle=radial(c,W*.77,H*.25,Math.max(W,H)*.67,[[0,'rgba(101,141,144,.29)'],[.36,'rgba(54,104,108,.17)'],[1,'rgba(9,28,35,0)']]);c.fillRect(0,0,W,H);
    c.fillStyle=radial(c,W*.92,H*.66,Math.max(W,H)*.55,[[0,'rgba(40,91,83,.22)'],[1,'rgba(8,32,36,0)']]);c.fillRect(0,0,W,H);
    const r=rng(9387), noise=layer(160,160),nc=noise.getContext('2d'),im=nc.createImageData(160,160);
    for(let i=0;i<im.data.length;i+=4){const v=r()>.5?210:15;im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=Math.floor(r()*9);}
    nc.putImageData(im,0,0);c.fillStyle=c.createPattern(noise,'repeat');c.fillRect(0,0,W,H);
    causticsLayer=layer(w+100,h+100);const t=causticsLayer.getContext('2d');
    for(let i=0;i<42;i++){
      const y=r()*(h+100),x=r()*(w+100)-50,len=45+r()*220,amp=4+r()*18;
      t.beginPath();t.moveTo(x,y);t.bezierCurveTo(x+len*.22,y+amp,x+len*.44,y-amp,x+len*.67,y+amp*.12);t.quadraticCurveTo(x+len*.83,y+amp*.65,x+len,y-amp*.12);
      t.lineWidth=.5+r()*.85;t.strokeStyle=`rgba(154,191,184,${.013+r()*.028})`;t.stroke();
    }
    // Fine horizontal moonlit reflections, concentrated on the right side.
    for(let i=0;i<85;i++){
      const y=r()*h,x=W*(.55+r()*.45),len=8+r()*70, fade=Math.exp(-Math.pow((y-H*.34)/(H*.42),2));
      const g=t.createLinearGradient(x-len/2,y,x+len/2,y);g.addColorStop(0,'rgba(178,203,195,0)');g.addColorStop(.5,`rgba(178,203,195,${(.025+r()*.075)*fade})`);g.addColorStop(1,'rgba(178,203,195,0)');
      t.strokeStyle=g;t.lineWidth=.65;t.beginPath();t.moveTo(x-len/2,y);t.quadraticCurveTo(x,y+1.5,x+len/2,y);t.stroke();
    }
  }
  function water() {
    ctx.drawImage(waterLayer,0,0,W,H);
    ctx.globalAlpha=.8+.12*Math.sin(time*.19);ctx.drawImage(causticsLayer,-50+Math.sin(time*.11)*13,-50+Math.cos(time*.09)*9);ctx.globalAlpha=1;
    // Sparse moving wavelets. No full-screen bloom or expensive frame filters.
    for(let i=0;i<12;i++){
      const x=W*(.52+((i*.173)% .48)),y=H*((i*.119+.18)%1)+Math.sin(time*.17+i)*5,len=18+(i%5)*11;
      ctx.beginPath();ctx.moveTo(x-len,y);ctx.quadraticCurveTo(x,y+Math.sin(time*.35+i)*2,x+len,y);
      ctx.strokeStyle=`rgba(184,210,200,${.012+.018*(.5+.5*Math.sin(time*.5+i))})`;ctx.lineWidth=.8;ctx.stroke();
    }
  }
  // Organic placement anchored to screen edges. Shapes are drawn into small sprites.
  const plantLayout=[
    {x:.94,y:.09,r:46,type:'pad',angle:1.8},{x:.85,y:.10,r:31,type:'pad',angle:3.1},
    {x:.91,y:.16,r:49,type:'flower',color:'blush'}, {x:.98,y:.27,r:27,type:'pad',angle:.6},
    {x:.97,y:.78,r:42,type:'pad',angle:4.3},{x:.87,y:.88,r:51,type:'pad',angle:2.3},
    {x:.94,y:.87,r:51,type:'flower',color:'ivory'},{x:.82,y:.96,r:27,type:'pad',angle:5.4},
    {x:.05,y:.88,r:38,type:'pad',angle:.5},{x:.095,y:.95,r:43,type:'flower',color:'pink'},
    {x:.025,y:.15,r:34,type:'pad',angle:3.7},{x:.065,y:.075,r:26,type:'flower',color:'ivory'},
    {x:.76,y:.04,r:24,type:'pad',angle:1.2}
  ];
  const petals={pink:['#63434e','#aa7384','#d4a0ac','#e5bbc0'],blush:['#6d5157','#b5808c','#dfb2b6','#f0d2cb'],ivory:['#625e55','#a9a38d','#d9d3b8','#eee5d2']};
  function drawPad(c,r,rot){
    c.save();c.rotate(rot);const g=c.createRadialGradient(-r*.2,-r*.22,1,0,0,r);g.addColorStop(0,'#36574d');g.addColorStop(.65,'#24483e');g.addColorStop(1,'#152f30');
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,.24,TAU-.23);c.closePath();c.fillStyle=g;c.fill();c.strokeStyle='rgba(121,157,127,.27)';c.lineWidth=.65;c.stroke();
    for(let i=0;i<11;i++){const a=.35+i*(TAU-.7)/10;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(Math.cos(a+.13)*r*.54,Math.sin(a+.13)*r*.54,Math.cos(a)*r*.90,Math.sin(a)*r*.90);c.strokeStyle='rgba(133,168,137,.12)';c.lineWidth=.7;c.stroke();}
    c.restore();
  }
  function petal(c,L,b,shade,bend){
    const g=c.createLinearGradient(0,2,0,-L);g.addColorStop(0,shade[0]);g.addColorStop(.35,shade[1]);g.addColorStop(.78,shade[2]);g.addColorStop(1,shade[3]);
    c.beginPath();c.moveTo(0,2);c.bezierCurveTo(-b*.72,-L*.15,-b*1.02,-L*.60,bend,-L);c.bezierCurveTo(b*.78+bend,-L*.74,b*1.03,-L*.31,0,2);c.fillStyle=g;c.fill();
    c.strokeStyle='rgba(247,229,209,.16)';c.lineWidth=.45;c.stroke();
    c.beginPath();c.moveTo(0,-L*.1);c.quadraticCurveTo(bend*.15,-L*.55,bend,-L*.88);c.strokeStyle='rgba(255,235,223,.16)';c.stroke();
  }
  function drawFlower(c,r,color,seed){
    const R=rng(seed),shade=petals[color];
    const rings=[{n:11,l:1,b:.29},{n:9,l:.77,b:.31},{n:7,l:.55,b:.31},{n:5,l:.35,b:.28}];
    for(let j=0;j<rings.length;j++){const v=rings[j];for(let i=0;i<v.n;i++){c.save();c.rotate(i*TAU/v.n+j*.34+(R()-.5)*.12);petal(c,r*v.l*(.88+R()*.16),r*v.l*v.b,shade,(R()-.5)*r*.13);c.restore();}}
    c.fillStyle=radial(c,0,0,r*.15,[[0,'#b7a375'],[.75,'#88734e'],[1,'#69573e']]);ellipse(c,0,0,r*.12,r*.12);c.fill();
    for(let i=0;i<12;i++){const a=i*2.39996,rr=r*.09*Math.sqrt(i/12);ellipse(c,Math.cos(a)*rr,Math.sin(a)*rr,r*.013,r*.013);c.fillStyle='#d6bf86';c.fill();}
  }
  function buildPlants(){
    plants=plantLayout.map((p,i)=>{const r=p.r*scale,s=Math.ceil((r+6)*2*DPR),sprite=layer(s,s),c=sprite.getContext('2d');c.scale(DPR,DPR);c.translate(s/(2*DPR),s/(2*DPR));if(p.type==='pad')drawPad(c,r,p.angle);else drawFlower(c,r,p.color,130+i*47);return {...p,r,sprite,phase:i*2.37};});
  }
  function drawPlants(){
    for(const p of plants){const x=p.x*W+Math.sin(time*.19+p.phase)*2*scale,y=p.y*H+Math.cos(time*.13+p.phase)*2*scale;
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(time*.095+p.phase)*.035);ctx.fillStyle=radial(ctx,2,4,p.r*1.15,[[0,'rgba(0,8,11,.36)'],[.72,'rgba(0,8,11,.18)'],[1,'rgba(0,8,11,0)']]);ellipse(ctx,2,4,p.r*1.16,p.r*1.12);ctx.fill();
      const d=p.sprite.width/DPR;ctx.globalAlpha=p.type==='pad'?.89:.92;ctx.drawImage(p.sprite,-d/2,-d/2,d,d);ctx.restore();
    }
  }
  // Ripple lifecycle: rings expand at constant speed and fade with a smooth envelope.
  function addRipple(x,y,strength=1){if(ripples.length>=SETTINGS.maxRipples)ripples.shift();ripples.push({x,y,age:0,strength});}
  function drawRipples(dt){
    for(let i=ripples.length-1;i>=0;i--){const r=ripples[i];r.age+=dt;if(r.age>2.8){ripples.splice(i,1);continue;}for(let j=0;j<2;j++){const a=r.age-j*.31;if(a<0)continue;const radius=(6+a*28)*scale,fade=Math.sin(Math.PI*clamp(a/2.8,0,1));ellipse(ctx,r.x,r.y,radius,radius*.84);ctx.lineWidth=.7;ctx.strokeStyle=`rgba(179,214,207,${.12*fade*r.strength*(1-j*.4)})`;ctx.stroke();}}
  }
  // Koi locomotion. The head is stable; rear-body deformation grows quadratically.
  class Koi {
    constructor(spec,i){
      Object.assign(this,spec);this.i=i;const starts=W>900?[[.64,.20],[.79,.40],[.60,.70],[.87,.56],[.37,.83],[.70,.84]]:[[.25,.21],[.73,.38],[.23,.47],[.81,.64],[.30,.76],[.67,.85]];this.x=W*starts[i][0];this.y=H*starts[i][1];this.heading=rand(-Math.PI,Math.PI);this.targetHeading=this.heading;this.v=spec.speed*scale*.82;this.phase=rand(0,TAU);this.wander=rand(-.3,.3);this.wanderTimer=rand(.5,3);this.state='wandering';this.timer=0;this.cooldown=rand(0,2);this.curiosity=rand(.63,1.16);this.interestClock=rand(.2,1.3);this.orbitDirection=i%2===0?1:-1;this.orbitRadius=(this.guide?SETTINGS.guideOrbitRadius:(64+i*11))*scale;this.departHeading=this.heading;this.side=rand(-.4,.4);this.trailTimer=rand(0,3);this.fins=rand(0,TAU);this.isGuide=!!this.guide;
    }
    get length(){return clamp(Math.min(W,H)*.123,62,111)*this.size;}
    setState(state,timer=0){this.state=state;this.timer=timer;}
    // A hidden Easter egg: only the selected koi grows legs and flees.
    hitTest(x,y){
      const dx=x-this.x,dy=y-this.y,L=this.length;
      const u=(dx*Math.cos(this.heading)+dy*Math.sin(this.heading))/L;
      const v=(-dx*Math.sin(this.heading)+dy*Math.cos(this.heading))/L;
      return ((u+.06)/.65)**2+(v/.21)**2<=1;
    }
    startRun(x,y){
      if(this.state==='running')return;
      const dx=this.x-x,dy=this.y-y;
      this.runHeading=Math.hypot(dx,dy)>this.length*.12?Math.atan2(dy,dx):this.heading;
      this.runOrigin={x,y};this.legAmount=0;this.runPhase=0;this.stepClock=0;
      this.setState('running',SETTINGS.runSeconds);
      addRipple(this.x,this.y,1.5);
    }
    update(dt){
      const s=scale, L=this.length;this.timer-=dt;this.cooldown=Math.max(0,this.cooldown-dt);this.interestClock-=dt;this.wanderTimer-=dt;
      const dx=pointer.x-this.x,dy=pointer.y-this.y,d=Math.hypot(dx,dy),curious=activePointer(), small=this.size<.96;
      const guideCurious=this.isGuide&&pointer.inside;
      let target=this.heading, speed=this.speed*s*.82;
      if(this.state==='running'&&this.timer<=0){this.cooldown=rand(4,8);this.setState('cooldown',this.cooldown);}
      const running=this.state==='running';
      const desiredLegs=running?Math.min(1,Math.max(0,this.timer/.4)):0;
      this.legAmount=lerp(this.legAmount||0,desiredLegs,1-Math.exp(-dt*13));
      if(running){
        target=this.runHeading;speed=SETTINGS.runSpeed*s*(.68+.32*Math.min(1,this.timer/.6));
        this.runPhase=(this.runPhase+dt*(14+this.v/(s*16)))%TAU;
        this.stepClock-=dt;if(this.stepClock<=0){addRipple(this.x,this.y,.48);this.stepClock=.19;}
      }
      if(this.isGuide&&!running){
        if(guideCurious){
          if(!['guide-follow','guide-orbit'].includes(this.state))this.setState('guide-follow');
        }else if(['guide-follow','guide-orbit'].includes(this.state)){
          this.setState('wandering');
        }
      }
      if(!guideCurious&&!this.isGuide&&!curious&&['approaching','orbiting','investigating'].includes(this.state)){this.setState('cooldown',rand(1,3));this.cooldown=rand(2,5);}
      if(this.state==='cooldown'&&this.timer<=0)this.setState('wandering');
      if(this.state==='wandering'&&this.isGuide&&guideCurious){this.setState('guide-follow');}
      if(this.state==='wandering'&&curious&&this.cooldown===0&&this.interestClock<=0&&!this.isGuide){this.interestClock=rand(.5,1.2);const reach=(small?260:200)*s*this.curiosity;if(d<reach&&Math.random()<.50*this.curiosity)this.setState('approaching',rand(6,11));}
      if(this.state==='guide-follow'){
        target=Math.atan2(dy,dx);speed=this.speed*s*SETTINGS.guideApproachSpeed;
        if(d<this.orbitRadius*1.18){this.setState('guide-orbit');}
      }
      if(this.state==='guide-orbit'){
        const radial=Math.atan2(this.y-pointer.y,this.x-pointer.x), radius=this.orbitRadius;
        target=radial+this.orbitDirection*(Math.PI/2+clamp((d-radius)/radius,-.55,.55));
        speed=this.speed*s*SETTINGS.guideOrbitSpeed;
        if(!guideCurious||d>radius*2.4)this.setState('guide-follow');
      }
      if(this.state==='approaching'){
        target=Math.atan2(dy,dx);speed=this.speed*s*1.12;
        if(d<this.orbitRadius*(small?1.15:.8)){
          if(small){this.setState('orbiting',rand(4,9));}
          else{this.setState('investigating',rand(.7,1.6));this.departHeading=this.heading+this.orbitDirection*rand(.9,1.5);}
        }else if(this.timer<=0){this.setState('cooldown',rand(3,6));}
      }
      if(this.state==='orbiting'){
        const radial=Math.atan2(this.y-pointer.y,this.x-pointer.x), radius=this.orbitRadius;
        target=radial+this.orbitDirection*(Math.PI/2+clamp((d-radius)/radius,-.85,.85));
        speed=this.speed*s*.91;
        if(this.timer<=0){this.departHeading=this.heading+this.orbitDirection*.55;this.setState('departing',rand(2.8,4.3));}
      }
      if(this.state==='investigating'){
        target=this.departHeading;speed=this.speed*s*.51;
        if(this.timer<=0){this.setState('departing',rand(3.8,6));}
      }
      if(this.state==='departing'){
        target=this.departHeading;speed=this.speed*s*.95;
        if(this.timer<=0){this.cooldown=rand(5,11);this.setState('cooldown',this.cooldown);}
      }
      if(this.state==='wandering'||this.state==='cooldown'){
        if(this.wanderTimer<=0){this.wander=rand(-.58,.58);this.wanderTimer=rand(1.3,3.8);}
        target=this.heading+this.wander*.65+Math.sin(time*.29+this.i*1.9)*.17;
        speed=this.speed*s*(.73+.16*Math.sin(time*.31+this.i));
        // A weak alignment force allows occasional parallel swimming, never a rigid school.
        for(const other of fish){if(other===this)continue;const nd=Math.hypot(other.x-this.x,other.y-this.y);if(nd>L*1.25&&nd<L*2.4&&Math.abs(angleDiff(this.heading,other.heading))<.75)target+=angleDiff(this.heading,other.heading)*.08;}
      }
      // Steering combines intended heading, separation, boundary pressure and plant clearance.
      let vx=Math.cos(target),vy=Math.sin(target);
      for(const other of fish){if(other===this)continue;const ox=this.x-other.x,oy=this.y-other.y,dd=Math.hypot(ox,oy)||.01,limit=(L+other.length)*.68;if(dd<limit){const f=2.0*Math.pow(1-dd/limit,1.15);vx+=ox/dd*f;vy+=oy/dd*f;}}
      const margin=Math.min(Math.min(W,H)*.23,L*1.12+25), wall=2.8;
      vx+=wall*(Math.pow(clamp((margin-this.x)/margin,0,1),1.5)-Math.pow(clamp((this.x-(W-margin))/margin,0,1),1.5));
      vy+=wall*(Math.pow(clamp((margin-this.y)/margin,0,1),1.5)-Math.pow(clamp((this.y-(H-margin))/margin,0,1),1.5));
      for(const p of plants){if(p.type!=='flower')continue;const ox=this.x-p.x*W,oy=this.y-p.y*H,dd=Math.hypot(ox,oy)||.01,lim=p.r+L*.60;if(dd<lim){const f=.9*(1-dd/lim);vx+=ox/dd*f;vy+=oy/dd*f;}}
      this.targetHeading=Math.atan2(vy,vx);const error=angleDiff(this.heading,this.targetHeading),rate=running?4.7:(small?1.42:1.05);
      this.heading+=clamp(error*(running?5:1.65),-rate,rate)*dt;this.heading=Math.atan2(Math.sin(this.heading),Math.cos(this.heading));
      this.v=lerp(this.v,speed*(1-.20*Math.min(1,Math.abs(error))),1-Math.exp(-dt*(running?6:1.65)));
      this.x+=Math.cos(this.heading)*this.v*dt;this.y+=Math.sin(this.heading)*this.v*dt;
      // Soft recovery is reserved for viewport resize / extreme corner cases.
      this.x=clamp(this.x,-L*.20,W+L*.20);this.y=clamp(this.y,-L*.20,H+L*.20);
      // Keep the runner inside the pond, then steer along the nearest wall.
      if(running){
        const edge=Math.min(L*.6,W*.18,H*.18);
        if(this.x<edge||this.x>W-edge||this.y<edge||this.y>H-edge){
          this.x=clamp(this.x,edge,W-edge);this.y=clamp(this.y,edge,H-edge);
          const inward=Math.atan2(H*.5-this.y,W*.5-this.x);
          this.runHeading=inward+this.orbitDirection*.55;
        }
      }
      this.phase=(this.phase+dt*(2.2+this.v/(s*22)))%TAU;
      this.turn=error;this.trailTimer-=dt;if(this.trailTimer<0){if(this.depth<.2&&this.v>20*s&&Math.random()<.45)addRipple(this.x,this.y,.24);this.trailTimer=rand(3,7);}
    }
    draw(){
      const L=this.length, depth=this.depth, amplitude=.021+.035*clamp(this.v/(this.speed*scale),0,1.35), phase=this.phase;
      const bend=x=>{const z=clamp((.25-x)/1.02,0,1);return Math.sin(phase-z*2.05)*amplitude*z*z+clamp(this.turn||0,-1,1)*.036*z*z;};
      const P=(x,y)=>[x*L,(y+bend(x))*L];const m=(x,y)=>ctx.moveTo(...P(x,y));const b=(x1,y1,x2,y2,x3,y3)=>ctx.bezierCurveTo(...P(x1,y1),...P(x2,y2),...P(x3,y3));const path=fn=>{ctx.beginPath();fn();ctx.closePath();};
      ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.heading);ctx.globalAlpha=.91-depth*.67;
      // Two springy legs with knees and little feet. Draw behind the body so
      // they emerge naturally, using opposite stride phases for a running gait.
      if((this.legAmount||0)>.005){
        const g=this.legAmount, stride=this.runPhase||0;
        ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
        for(const side of [-1,1]){
          const swing=Math.sin(stride+(side===1?Math.PI:0));
          const lift=Math.cos(stride+(side===1?Math.PI:0));
          const hip=[-.035*L,side*.067*L];
          const knee=[(.03+swing*.12*g)*L,side*(.067+.15*g)*L];
          const foot=[(-.08+swing*.22*g)*L,side*(.067+(.24+lift*.035)*g)*L];
          ctx.strokeStyle=this.dark;ctx.lineWidth=Math.max(1,L*.047*g);
          ctx.beginPath();ctx.moveTo(...hip);ctx.quadraticCurveTo(knee[0]+.035*L,knee[1],...knee);ctx.lineTo(...foot);ctx.stroke();
          ctx.strokeStyle=this.base;ctx.lineWidth=Math.max(.6,L*.029*g);
          ctx.beginPath();ctx.moveTo(...hip);ctx.lineTo(...knee);ctx.lineTo(...foot);ctx.stroke();
          ctx.strokeStyle=this.light;ctx.lineWidth=Math.max(.65,L*.029*g);
          ctx.beginPath();ctx.moveTo(foot[0]-.035*L*g,foot[1]);ctx.lineTo(foot[0]+.085*L*g,foot[1]+side*.018*L*g);ctx.stroke();
        }
        ctx.restore();
      }
      // Forked caudal fin and paired translucent fins, behind one continuous body silhouette.
      const finGrad=ctx.createLinearGradient(-.80*L,0,.14*L,0);finGrad.addColorStop(0,'rgba(180,192,176,.16)');finGrad.addColorStop(.31,this.light+'8c');finGrad.addColorStop(1,this.base+'9f');
      ctx.fillStyle=finGrad;path(()=>{m(-.36,-.027);b(-.49,-.04,-.60,-.13,-.75,-.16);b(-.73,-.08,-.65,-.021,-.60,0);b(-.67,.035,-.72,.10,-.75,.16);b(-.60,.13,-.49,.044,-.36,.027);});ctx.fill();
      for(const side of [-1,1]){const f=.018*Math.sin(phase*.71+side+this.fins);path(()=>{m(.16,side*.073);b(.08,side*(.14+f),-.09,side*(.22+f),-.15,side*.17);b(-.15,side*.125,-.04,side*.083,.02,side*.075);});ctx.fill();path(()=>{m(-.14,side*.06);b(-.21,side*.14,-.32,side*.15,-.35,side*.10);b(-.31,side*.072,-.24,side*.06,-.20,side*.04);});ctx.fill();}
      const body=()=>{path(()=>{m(.44,0);b(.44,-.043,.38,-.083,.26,-.10);b(.10,-.126,-.10,-.106,-.24,-.073);b(-.32,-.055,-.38,-.031,-.44,-.025);b(-.47,-.018,-.47,.018,-.44,.025);b(-.38,.031,-.32,.055,-.24,.073);b(-.10,.106,.10,.126,.26,.10);b(.38,.083,.44,.043,.44,0);});};
      const bodyGrad=ctx.createLinearGradient(0,-.12*L,0,.13*L);bodyGrad.addColorStop(0,this.dark);bodyGrad.addColorStop(.23,this.base);bodyGrad.addColorStop(.47,this.light);bodyGrad.addColorStop(.65,this.base);bodyGrad.addColorStop(1,this.dark);
      body();ctx.fillStyle=bodyGrad;ctx.fill();ctx.save();body();ctx.clip();
      // Irregular curved markings remain attached to the deforming silhouette.
      ctx.fillStyle=this.mark;ctx.globalAlpha*=.74;
      const patch=(x,w,side)=>{path(()=>{m(x-w,-.12*side);b(x-w*.62,-.055*side,x-w*.93,.015*side,x-w*.36,.032*side);b(x+w*.08,.082*side,x+w*.45,.016*side,x+w*.66,.045*side);b(x+w*.82,-.03*side,x+w*.53,-.08*side,x+w,-.13*side);b(x+w*.25,-.16*side,x-w*.33,-.15*side,x-w,-.12*side);});ctx.fill();};
      if(this.pattern===1){patch(.22,.13,1);patch(-.16,.14,-1);}else if(this.pattern===2){patch(.29,.105,-1);patch(.01,.13,1);patch(-.25,.085,-1);}else if(this.pattern===3){patch(.12,.17,1);patch(-.21,.10,-1);}else{patch(-.05,.13,-1);}
      ctx.restore();
      // Subdued metallic dorsal highlight; tiny eyes, no outlines or body segments.
      ctx.beginPath();m(.34,-.017);b(.17,-.045,-.05,-.045,-.27,-.025);ctx.strokeStyle=this.light+'75';ctx.lineWidth=Math.max(.55,L*.008);ctx.lineCap='round';ctx.stroke();
      for(const side of [-1,1]){const [ex,ey]=P(.324,side*.064);ellipse(ctx,ex,ey,L*.012,L*.010);ctx.fillStyle='#263435';ctx.fill();}
      ctx.restore();
      // Water veil makes deeper animals more subdued without costly blur passes.
      if(depth>.2){ctx.save();ctx.translate(this.x,this.y);ctx.rotate(this.heading);ctx.globalAlpha=depth*.12;body();ctx.fillStyle='#31535a';ctx.fill();ctx.restore();}
    }
  }
  function resize(){
    const oldW=W,oldH=H;W=Math.max(1,window.innerWidth);H=Math.max(1,window.innerHeight);DPR=Math.min(window.devicePixelRatio||1,SETTINGS.maxDPR);scale=clamp(Math.min(W,H)/770,.60,1.1);canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);
    buildWater();buildPlants();if(!fish.length){fish=FISH_SPECS.slice(0,SETTINGS.fishCount).map((v,i)=>new Koi(v,i));}else{for(const f of fish){f.x=f.x/oldW*W;f.y=f.y/oldH*H;f.orbitRadius=(f.isGuide?SETTINGS.guideOrbitRadius:(64+f.i*11))*scale;}}
    ripples=[];render(0);
  }
  let plantRippleClock=4;
  function render(dt){water();drawRipples(dt);for(const f of [...fish].sort((a,b)=>b.depth-a.depth))f.draw();drawPlants();}
  function tick(now){
    raf=0;if(paused||document.hidden)return;const dt=last?Math.min((now-last)/1000,.05):0;last=now;time+=dt;pointer.age+=dt;
    for(const f of fish)f.update(dt);plantRippleClock-=dt;if(plantRippleClock<0){const flowers=plants.filter(p=>p.type==='flower'),p=flowers[Math.floor(Math.random()*flowers.length)];addRipple(p.x*W,p.y*H,.38);plantRippleClock=rand(5,10);}
    render(dt);raf=requestAnimationFrame(tick);
  }
  function updateMotion(){motionButton.setAttribute('aria-pressed',String(paused));motionButton.setAttribute('aria-label',paused?'Resume pond animation':'Pause pond animation');motionLabel.textContent=paused?'Resume pond':'Pause pond';if(raf){cancelAnimationFrame(raf);raf=0;}last=0;if(!paused&&!document.hidden)raf=requestAnimationFrame(tick);else if(!document.hidden)render(0);}
  if(ctx){
    resize();updateMotion();let resizeFrame=0;window.addEventListener('resize',()=>{if(resizeFrame)cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});},{passive:true});
    motionButton.addEventListener('click',()=>{paused=!paused;updateMotion();});mq.addEventListener('change',e=>{paused=e.matches;updateMotion();});
    document.addEventListener('visibilitychange',()=>{pointer.inside=false;pointer.age=Infinity;updateMotion();});
    function input(e){if(paused||e.target.closest('a,button,nav,input,textarea,select'))return;const moved=Math.hypot(e.clientX-pointer.lastX,e.clientY-pointer.lastY);pointer.x=e.clientX;pointer.y=e.clientY;pointer.age=0;pointer.inside=true;if((moved>12||e.type==='pointerdown')&&time-pointer.lastRipple>SETTINGS.rippleInterval){addRipple(pointer.x,pointer.y,.74);pointer.lastX=pointer.x;pointer.lastY=pointer.y;pointer.lastRipple=time;}}
    // Use click (also emitted by a mobile tap), not pointerdown, so scrolling
    // and selecting text do not accidentally trigger the Easter egg.
    window.addEventListener('click',e=>{
      if(paused||document.hidden||e.button!==0||e.target.closest('a,button,nav,input,textarea,select,.panel,.site-header,.site-footer,.hero-copy,.section-heading,.pond-note'))return;
      if(window.getSelection()?.toString())return;
      const selected=[...fish].sort((a,b)=>a.depth-b.depth).find(f=>f.hitTest(e.clientX,e.clientY));
      if(selected)selected.startRun(e.clientX,e.clientY);
    },{passive:true});
    window.addEventListener('pointermove',input,{passive:true});window.addEventListener('pointerdown',input,{passive:true});document.documentElement.addEventListener('pointerleave',()=>{pointer.inside=false;},{passive:true});window.addEventListener('pointercancel',()=>{pointer.inside=false;},{passive:true});window.addEventListener('pointerup',e=>{if(e.pointerType==='touch')pointer.inside=false;},{passive:true});window.addEventListener('blur',()=>{pointer.inside=false;});
  }else{motionButton.hidden=true;canvas.hidden=true;}
  // Foreground navigation and project filtering are independent of the pond.
  const toggle=document.querySelector('.menu-toggle'),nav=document.getElementById('navigation');
  const closeMenu=()=>{nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');};
  toggle.addEventListener('click',()=>{const opened=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(opened));});nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();}});
  const links=[...nav.querySelectorAll('a')], sections=[...document.querySelectorAll('main section[id]')];
  if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){for(const a of links){if(a.hash==='#'+e.target.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}}}},{rootMargin:'-18% 0px -58% 0px'});sections.forEach(s=>observer.observe(s));}
  const filters=[...document.querySelectorAll('[data-filter]')], projects=[...document.querySelectorAll('.project')];
  filters.forEach(btn=>btn.addEventListener('click',()=>{const value=btn.dataset.filter;filters.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));let count=0;projects.forEach(p=>{p.hidden=value!=='all'&&!p.dataset.category.split(' ').includes(value);if(!p.hidden)count++;});document.getElementById('filter-status').textContent=`${count} projects shown.`;}));
  document.getElementById('year').textContent=String(new Date().getFullYear());
})();
