/* Moonlit pond — dependency-free Canvas 2D. All speeds use CSS pixels/second.
   Change SETTINGS and FISH_SPECS to tune the scene; website UI is independent. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const lerp = (a,b,t) => a+(b-a)*t;
  const rand = (a,b) => a+Math.random()*(b-a);
  const angleDiff = (a,b) => Math.atan2(Math.sin(b-a), Math.cos(b-a));
  const SETTINGS = { maxDPR: 2, idlePointerSeconds: 2.3, maxRipples: 24, singleClickDelayMs: 440, waveStrength: .95, waveCount: 14, reflectionWobble: 1.0, fishCount: 6, runSeconds: 3.2, runSpeed: 225, guideOrbitRadius: 54, guideApproachSpeed: .84, guideOrbitSpeed: .66, lotusBloomSeconds: 1.55, padWobbleSeconds: 1.45, gazeTurnSeconds: .38, gazeHoldSeconds: 1.2, gazeReleaseSeconds: .42, diveDoubleTapMs: 420, fireflyCount: 7, fireflyGlow: .83, fireflySize: 1.65, fireflyHitRadius: 27, fireflyTouchRadius: 35, fireflyBurstCount: 5 };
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
  // Six subdued palettes. Edit these hex values to customize the water, not the koi.
  // Roles: surface base/mid/end, moonlight, halo, side reflection, caustics,
  // highlights, ripples, underwater top/mid/deep/bottom, fog, floor and stone.
  const THEME_ROLES=['base','mid','end','moon','halo','side','caustic','reflection','ripple','diveTop','diveMid','diveDeep','diveBottom','fog','floor','rock'];
  const THEME_DATA=[
    ['midnight','Midnight Moon',['071820','102b33','071a22','658d90','36686c','285b53','9abfb8','b2cbc3','b3d6cf','27616a','123d4a','0a2631','071b25','0e3842','1b3d3d','314c4c']],
    ['emerald','Emerald Garden',['071a15','173d2d','081d18','779f77','527c55','3c6c50','a4c6a0','c3d6b0','b8d8b1','386b52','214836','102d24','081d17','194135','234b38','405e48']],
    ['sakura','Sakura Twilight',['201326','40283f','211524','bc8c9e','926579','663d56','c8a3b9','e0bdc9','e2b9ce','805369','4c3048','291d35','191425','493043','553849','6a4c5c']],
    ['golden','Golden Sunset',['211b15','59402c','241a14','d2ad72','b08b57','785433','d5b986','e7cda5','e9cca2','87613d','523c28','30271e','1e1914','4f3928','56422b','72563b']],
    ['ocean','Ocean Blue',['061527','123653','091b2b','719faf','40778b','28516e','90b9d0','abcde0','b7d7e7','326a91','1b4564','102b46','091b2c','173c5c','22465c','395773']],
    ['amethyst','Amethyst Night',['110e23','2b2348','16122a','9c8fbd','655580','4c3c6e','b5a6d7','d3c4e7','d9c8ee','6b5a8c','443561','271f43','151329','352954','403553','57496b']]
  ];
  const hexRGB=hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
  const rgb=(v,a=1)=>`rgba(${v.map(n=>Math.round(n)).join(',')},${a})`;
  const palettes=Object.fromEntries(THEME_DATA.map(([id,name,colors])=>[id,Object.fromEntries(THEME_ROLES.map((role,i)=>[role,hexRGB(colors[i])]))]));
  const themeKey='rhythmicmind-pond-theme';
  let themeId='ocean';
  try{const saved=localStorage.getItem(themeKey);if(Object.hasOwn(palettes,saved))themeId=saved;}catch(e){/* Private browsing can disable storage. */}
  let themeFrom=palettes[themeId],themeTo=themeFrom,themeStart=-Infinity,oldWater=null,oldCaustics=null;
  const themeDuration=950;
  function themeMix(){const t=clamp((performance.now()-themeStart)/themeDuration,0,1);return t*t*(3-2*t);}
  function currentPalette(){const t=themeMix();if(t>=1)return themeTo;return Object.fromEntries(THEME_ROLES.map(k=>[k,themeFrom[k].map((v,i)=>lerp(v,themeTo[k][i],t))]));}
  function settleTheme(){themeStart=-Infinity;oldWater=null;oldCaustics=null;}
  function setPondTheme(id){
    if(!Object.hasOwn(palettes,id)||id===themeId)return;
    const start=currentPalette();
    sceneryFrom=sceneryWeights();
    themeId=id;themeFrom=start;themeTo=palettes[id];
    try{localStorage.setItem(themeKey,id);}catch(e){}
    const instant=mq.matches||(dive.active?dive.frozen:paused);
    if(instant){settleTheme();}else{
      buildWater(themeFrom);oldWater=waterLayer;oldCaustics=causticsLayer;themeStart=performance.now();
    }
    buildWater(themeTo);
    syncThemeControls();
    if(dive.active)dive.refreshTheme();else render(0);
  }
  const pointer = {x:0,y:0,age:Infinity,inside:false};
  const activePointer = () => pointer.inside && pointer.age < SETTINGS.idlePointerSeconds;
  function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed/4294967296; }; }
  function layer(w,h) { const c=document.createElement('canvas'); c.width=w;c.height=h;return c; }
  function ellipse(c,x,y,rx,ry,rot=0) {c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);}
  function radial(c,x,y,r,stops) {const g=c.createRadialGradient(x,y,0,x,y,r);for(const [p,v] of stops)g.addColorStop(p,v);return g;}
  // Cached water gradients, fine film grain, and a subtle long-wave caustic field.
  function buildWater(palette=themeTo) {
    const w=Math.ceil(W),h=Math.ceil(H);waterLayer=layer(w,h);const c=waterLayer.getContext('2d');
    const base=c.createLinearGradient(0,0,W,H);base.addColorStop(0,rgb(palette.base));base.addColorStop(.45,rgb(palette.mid));base.addColorStop(1,rgb(palette.end));c.fillStyle=base;c.fillRect(0,0,W,H);
    c.fillStyle=radial(c,W*.77,H*.25,Math.max(W,H)*.67,[[0,rgb(palette.moon,.29)],[.36,rgb(palette.halo,.17)],[1,rgb(palette.base,0)]]);c.fillRect(0,0,W,H);
    c.fillStyle=radial(c,W*.92,H*.66,Math.max(W,H)*.55,[[0,rgb(palette.side,.22)],[1,rgb(palette.base,0)]]);c.fillRect(0,0,W,H);
    const r=rng(9387), noise=layer(160,160),nc=noise.getContext('2d'),im=nc.createImageData(160,160);
    for(let i=0;i<im.data.length;i+=4){const v=r()>.5?210:15;im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=Math.floor(r()*9);}
    nc.putImageData(im,0,0);c.fillStyle=c.createPattern(noise,'repeat');c.fillRect(0,0,W,H);
    causticsLayer=layer(w+100,h+100);const t=causticsLayer.getContext('2d');
    for(let i=0;i<42;i++){
      const y=r()*(h+100),x=r()*(w+100)-50,len=45+r()*220,amp=4+r()*18;
      t.beginPath();t.moveTo(x,y);t.bezierCurveTo(x+len*.22,y+amp,x+len*.44,y-amp,x+len*.67,y+amp*.12);t.quadraticCurveTo(x+len*.83,y+amp*.65,x+len,y-amp*.12);
      t.lineWidth=.5+r()*.85;t.strokeStyle=rgb(palette.caustic,.013+r()*.028);t.stroke();
    }
    // Fine horizontal moonlit reflections, concentrated on the right side.
    for(let i=0;i<85;i++){
      const y=r()*h,x=W*(.55+r()*.45),len=8+r()*70, fade=Math.exp(-Math.pow((y-H*.34)/(H*.42),2));
      const g=t.createLinearGradient(x-len/2,y,x+len/2,y);g.addColorStop(0,rgb(palette.reflection,0));g.addColorStop(.5,rgb(palette.reflection,(.025+r()*.075)*fade));g.addColorStop(1,rgb(palette.reflection,0));
      t.strokeStyle=g;t.lineWidth=.65;t.beginPath();t.moveTo(x-len/2,y);t.quadraticCurveTo(x,y+1.5,x+len/2,y);t.stroke();
    }
  }
  function water() {
    const mix=themeMix(),palette=currentPalette(),alpha=.8+.12*Math.sin(time*.19);
    const dx=-50+Math.sin(time*.11)*13,dy=-50+Math.cos(time*.09)*9;
    if(oldWater&&mix<1){
      ctx.drawImage(oldWater,0,0,W,H);ctx.globalAlpha=mix;
      ctx.drawImage(waterLayer,0,0,W,H);
      ctx.globalAlpha=alpha*(1-mix);ctx.drawImage(oldCaustics,dx,dy);
      ctx.globalAlpha=alpha*mix;ctx.drawImage(causticsLayer,dx,dy);
    }else{
      oldWater=null;oldCaustics=null;ctx.drawImage(waterLayer,0,0,W,H);
      ctx.globalAlpha=alpha;ctx.drawImage(causticsLayer,dx,dy);
    }
    ctx.globalAlpha=1;
  }
  // Wind waves: overlapping, open sine-wave crests with slowly travelling
  // phase, gentle secondary harmonics, and soft tapered highlights.
  // Positions and properties are seeded once on resize, not per animation frame.
  let waveField=[];
  function buildWaveField(){
    const R=rng(18391),mobile=W<620,n=Math.min(SETTINGS.waveCount,mobile?10:14);
    waveField=[];
    for(let i=0;i<n;i++){
      const right=i%3!==0;
      waveField.push({
        x:right?.55+R()*.39:.07+R()*.39,
        y:(i+.30+R()*.55)/Math.max(n,1),
        length:clamp(W*(.23+R()*.18),mobile?85:145,mobile?190:480),
        amplitude:(5.0+R()*5.8)*scale,
        wavelength:(90+R()*112)*scale,
        speed:.34+R()*.30,
        phase:R()*TAU,tilt:(R()-.5)*.16,
        spacing:(11+R()*7)*scale,
        strength:.66+R()*.34,crests:2+(R()>.60?1:0)
      });
    }
  }
  function waveOffset(w,x,phase){
    const theta=TAU*x/w.wavelength+phase;
    return w.amplitude*(Math.sin(theta)+.13*Math.sin(theta*1.73-phase*.30));
  }
  function waveCenter(w){
    return [W*w.x+Math.sin(time*.105+w.phase)*17*scale,
      H*w.y+Math.sin(time*.12+w.phase*.71)*12*scale];
  }
  function wavePath(w,cx,cy,phase,offset){
    const steps=32;
    ctx.beginPath();
    for(let i=0;i<=steps;i++){
      const u=i/steps,x=(u-.5)*w.length;
      const wave=waveOffset(w,x,phase);
      // Open polyline: no closed path and no concentric circles.
      const xx=cx+x,yy=cy+x*w.tilt+wave+offset;
      if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);
    }
  }
  function drawWindWaves(){
    const p=currentPalette();
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const w of waveField){
      const [cx,cy]=waveCenter(w);
      const breathe=.72+.28*Math.sin(time*.20+w.phase);
      const alpha=clamp(.23*w.strength*breathe*SETTINGS.waveStrength,0,.4);
      for(let j=0;j<w.crests;j++){
        const y=cy+j*w.spacing,phase=w.phase-time*w.speed+j*.43,weight=1-j*.21;
        const g=ctx.createLinearGradient(cx-w.length*.5,y,cx+w.length*.5,y);
        g.addColorStop(0,rgb(p.reflection,0));
        g.addColorStop(.18,rgb(p.ripple,alpha*.60*weight));
        g.addColorStop(.45,rgb(p.ripple,alpha*weight));
        g.addColorStop(.72,rgb(p.reflection,alpha*.72*weight));
        g.addColorStop(1,rgb(p.reflection,0));
        // A darker trough beside each crest suggests the changing surface normal.
        wavePath(w,cx,y,phase,1.5*scale);ctx.strokeStyle=rgb(p.base,alpha*.55*weight);ctx.lineWidth=Math.max(.9,1.9*scale);ctx.stroke();
        wavePath(w,cx,y,phase,0);ctx.strokeStyle=g;ctx.lineWidth=Math.max(.7,1.25*scale);ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Theme scenery. Only the decorative layer changes; all pond hit targets and
  // creatures keep their original positions. Trees and blossoms are cached.
  const sceneryIds=['midnight','emerald','sakura','golden','amethyst'];
  let sceneryFrom={[themeId]:1};
  const sceneryCache=new Map();
  function sceneryWeights(){
    const t=themeMix();
    if(t>=1)return {[themeId]:1};
    const weights={};
    for(const id of sceneryIds)weights[id]=(sceneryFrom[id]||0)*(1-t)+(id===themeId?t:0);
    return weights;
  }
  function sceneryScale(){return clamp(Math.min(W,H)/720,.65,1.25);}
  function celestialPose(){return {x:W*(W<620?.77:.725),y:H*(W<620?.24:.29),r:clamp(Math.min(W,H)*.061,23,61)};}
  // A reflected celestial disk, gently fragmented by the water, with a soft
  // vertical light path below. The sun is low, fading into layers of haze.
  function drawCelestial(sun,alpha,c=ctx){
    const {x,y,r}=celestialPose(),q=sun?r*1.24:r;
    const tint=sun?[229,159,78]:[218,228,221];
    c.save();c.globalAlpha=alpha;
    c.fillStyle=radial(c,x,y,q*3.8,[[0,rgb(tint,.17)],[.35,rgb(tint,.075)],[1,rgb(tint,0)]]);c.fillRect(x-q*3.8,y-q*3.8,q*7.6,q*7.6);
    // Thin light bands have changing widths and offsets, not flashing particles.
    for(let i=0;i<43;i++){
      const t=i/42,yy=y+q*.35+t*Math.min(H*.39,q*5.8),ww=(q*.20+q*t*.98)*(.45+.55*Math.sin(i*2.41)**2),xx=x+Math.sin(i*.88+time*.38)*q*(.06+t*.21);
      const fade=(1-t)**1.6*(.65+.35*Math.cos(i*.79+time*.28));
      const g=c.createLinearGradient(xx-ww,yy,xx+ww,yy);g.addColorStop(0,rgb(tint,0));g.addColorStop(.5,rgb(tint,(sun?.26:.16)*fade));g.addColorStop(1,rgb(tint,0));c.strokeStyle=g;c.lineWidth=.8+1.6*(1-t);c.beginPath();c.moveTo(xx-ww,yy);c.quadraticCurveTo(xx,yy+Math.sin(i+time*.43)*1.5,xx+ww,yy);c.stroke();
    }
    c.save();
    const ry=q*(sun?.90:.94);
    ellipse(c,x,y,q,ry);c.clip();
    const disk=c.createLinearGradient(x,y-ry,x,y+ry);
    if(sun){disk.addColorStop(0,'#f9d493');disk.addColorStop(.48,'#d69a58');disk.addColorStop(.80,'#ac6645');disk.addColorStop(1,'#81503600');}
    else{disk.addColorStop(0,'#dce4db');disk.addColorStop(.5,'#bdc9c4');disk.addColorStop(1,'#8ca3a3');}
    c.fillStyle=disk;c.fillRect(x-q,y-ry,q*2,ry*2);
    if(!sun){
      // Soft grey lunar maria: irregular curved patches, not decorative outlines.
      const R=rng(9123);
      for(let i=0;i<13;i++){const a=R()*TAU,d=Math.sqrt(R())*q*.81,xx=x+Math.cos(a)*d,yy=y+Math.sin(a)*d*.85,rr=q*(.06+R()*.23);c.fillStyle=radial(c,xx,yy,rr,[[0,'rgba(74,101,110,.19)'],[.62,'rgba(93,116,120,.12)'],[1,'rgba(93,116,120,0)']]);c.fillRect(xx-rr,yy-rr,rr*2,rr*2);}
    }
    for(let i=0;i<12;i++){
      const yy=y-ry+i*ry*.18+Math.sin(time*.40+i)*1.8;
      c.fillStyle=sun?'rgba(99,56,43,.12)':'rgba(24,62,70,.095)';c.fillRect(x-q,yy,q*2,sun?1.2:.9);
    }
    c.restore();
    if(sun){
      // Haze at the low horizon extends just beyond the reflected disk.
      for(let i=0;i<3;i++){const yy=y+q*(.16+i*.17),ww=q*(2.2-i*.22);const g=c.createLinearGradient(x-ww,yy,x+ww,yy);g.addColorStop(0,'#ac785700');g.addColorStop(.5,'#b9865750');g.addColorStop(1,'#ac785700');c.fillStyle=g;c.fillRect(x-ww,yy,ww*2,1.7);}
    }
    c.restore();
  }
  function cherryFlower(c,x,y,r,rotation,tone){
    c.save();c.translate(x,y);c.rotate(rotation);
    const colors=[['#925c70','#dc9dad','#f6c9ca'],['#986776','#e1adb8','#f4d6d2'],['#7d4d62','#bc8098','#e2b4c0']][tone];
    for(let i=0;i<5;i++){
      c.save();c.rotate(i*TAU/5);const grad=c.createLinearGradient(0,0,0,-r);grad.addColorStop(0,colors[0]);grad.addColorStop(.62,colors[1]);grad.addColorStop(1,colors[2]);
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-r*.54,-r*.26,-r*.52,-r*.85,-r*.15,-r);c.quadraticCurveTo(0,-r*.87,r*.15,-r);c.bezierCurveTo(r*.52,-r*.82,r*.54,-r*.26,0,0);c.fillStyle=grad;c.fill();c.restore();
    }
    c.fillStyle='#e2c297';ellipse(c,0,0,r*.14,r*.14);c.fill();
    for(let i=0;i<5;i++){const a=i*TAU/5;c.strokeStyle='#eac6b4a0';c.lineWidth=.45;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*r*.33,Math.sin(a)*r*.33);c.stroke();}
    c.restore();
  }
  // Branches rendered as tapering, irregular boughs with individual leaves or
  // five-petalled flowers. The two silhouettes lean in from the far bank.
  function buildTrees(blossom){
    const s=sceneryScale(),ww=Math.ceil(Math.min(W*.39,370*s)),hh=Math.ceil(H),dpi=Math.min(DPR,1.5),im=layer(Math.ceil(ww*dpi),Math.ceil(hh*dpi)),c=im.getContext('2d');c.setTransform(dpi,0,0,dpi,0,0);
    const R=rng(blossom?27193:13713),tips=[];
    function branch(x,y,a,len,width,depth){
      const bend=(R()-.5)*.48,ex=x+Math.cos(a+bend)*len,ey=y+Math.sin(a+bend)*len;
      const mx=x+Math.cos(a)*len*.5,my=y+Math.sin(a)*len*.5,nx=-Math.sin(a)*width*.48,ny=Math.cos(a)*width*.48;
      const g=c.createLinearGradient(x+nx,y+ny,x-nx,y-ny);g.addColorStop(0,blossom?'#634754':'#3e5949');g.addColorStop(.50,blossom?'#392a37':'#203b31');g.addColorStop(1,blossom?'#241e2c':'#132a25');
      c.beginPath();c.moveTo(x+nx,y+ny);c.quadraticCurveTo(mx+nx*.60,my+ny*.60,ex,ey);c.quadraticCurveTo(mx-nx*.54,my-ny*.54,x-nx,y-ny);c.closePath();c.fillStyle=g;c.fill();
      if(depth===0){tips.push({x:ex,y:ey,a});return;}
      const split=.45+R()*.32;
      branch(ex,ey,a+bend+(R()-.5)*.35,len*(.62+R()*.14),width*.55,depth-1);
      const bx=lerp(x,ex,split),by=lerp(y,ey,split);
      branch(bx,by,a+(R()<.5?-1:1)*(.50+R()*.53),len*(.60+R()*.19),width*.42,depth-1);
      if(depth>1&&R()>.48)branch(ex,ey,a-(.45+R()*.55),len*.53,width*.38,depth-1);
      if(depth<=2)tips.push({x:ex,y:ey,a});
    }
    const size=Math.min(ww*.68,140*s),span=W<620?1.03:1;
    branch(ww+14*s,H*.35,-2.80,size*span,12*s,4);
    branch(ww+9*s,H*.56,2.77,size*.88*span,10*s,4);
    if(W>=700)branch(ww+3*s,H*.07,2.65,size*.72,8*s,3);
    // Branches are visible underneath the foliage. Layering keeps the canopy airy.
    for(const p of tips){
      const count=blossom?5+Math.floor(R()*5):12+Math.floor(R()*8);
      for(let j=0;j<count;j++){
        const a=R()*TAU,d=Math.sqrt(R())*(blossom?20:25)*s,xx=p.x+Math.cos(a)*d,yy=p.y+Math.sin(a)*d*.82;
        if(blossom){
          c.globalAlpha=.44+R()*.45;cherryFlower(c,xx,yy,(3.5+R()*4.2)*s,R()*TAU,Math.floor(R()*3));
        }else{
          const l=(5+R()*9)*s,w=l*(.28+R()*.12),rot=p.a+(R()-.5)*2.5;
          c.save();c.translate(xx,yy);c.rotate(rot);c.globalAlpha=.42+R()*.39;
          const shades=['#1c4938','#2b6046','#3e7250','#64845e','#3a5842'];
          c.fillStyle=shades[Math.floor(R()*shades.length)];c.beginPath();c.moveTo(-l*.58,0);c.quadraticCurveTo(-l*.10,-w,l*.58,0);c.quadraticCurveTo(0,w,-l*.58,0);c.fill();
          if(j%4===0){c.strokeStyle='#a2b58a38';c.lineWidth=.55;c.beginPath();c.moveTo(-l*.5,0);c.lineTo(l*.42,0);c.stroke();}
          c.restore();
        }
      }
    }
    c.globalAlpha=1;
    return {image:im,width:ww,height:hh};
  }
  // Refraction uses the same positions, phases and crest heights as the drawn
  // sine waves. It is localized around a passing crest or expanding click ring.
  // Only reflected scenery is deformed; fish, foliage hit targets, and UI stay put.
  const reflectionBuffers=new Map();
  function sampleRefraction(x){
    const crests=[];
    for(const w of waveField){
      const [cx,cy]=waveCenter(w),u=x-cx;
      if(Math.abs(u)>w.length*.5)continue;
      const taper=Math.cos(Math.PI*u/w.length)**2;
      for(let j=0;j<w.crests;j++){
        const phase=w.phase-time*w.speed+j*.43,theta=TAU*u/w.wavelength+phase;
        const y=cy+j*w.spacing+u*w.tilt+waveOffset(w,u,phase);
        crests.push({y,theta,weight:taper*w.strength*(1-j*.21)});
      }
    }
    return {x,crests};
  }
  function reflectionShift(samples,y){
    let dx=0,dy=0,totalWeight=0;
    const S=Math.max(.6,scale);
    // Fine background shimmer remains small when a crest isn't near the image.
    for(const sample of samples){
      const x=sample.x,weight=sample.weight;
      let sx=.55*S*Math.sin(y/(19*S)+time*.64+x*.013);
      let sy=.19*S*Math.sin(y/(30*S)-time*.42+x*.01);
      for(const crest of sample.crests){
        const d=(y-crest.y)/(11*S+1.5);
        if(Math.abs(d)>3)continue;
        const e=Math.exp(-.5*d*d)*crest.weight*SETTINGS.waveStrength;
        sx+=S*2.4*e*(.76*Math.cos(crest.theta)+.24*Math.sin(d*1.65));
        sy+=S*.60*e*Math.sin(d*1.5);
      }
      // A tap sends a ring across the image as well. Match its drawn radius
      // and lifetime, then bend the image gently along the radial direction.
      for(const r of ripples){
        const rx=x-r.x,ry=(y-r.y)/r.stretch,dist=Math.hypot(rx,ry);
        if(dist<.001)continue;
        for(let j=0;j<3;j++){
          const a=r.age-j*.28;if(a<=0||a>=r.life)continue;
          const t=a/r.life,radius=(5+r.speed*a*(1-.10*t))*scale;
          const d=(dist-radius)/(8*S+1);
          if(Math.abs(d)>3)continue;
          const e=Math.exp(-.5*d*d)*Math.sin(Math.PI*t)*r.strength*(1-j*.22);
          const bend=Math.cos(d*1.4);
          sx+=S*4.9*e*bend*(rx/dist);
          sy+=S*.95*e*bend*(ry/dist);
        }
      }
      dx+=sx*weight;dy+=sy*weight;totalWeight+=weight;
    }
    const amount=SETTINGS.reflectionWobble;
    return {x:clamp(dx/Math.max(.001,totalWeight)*amount,-5.5*S,5.5*S),
      y:clamp(dy/Math.max(.001,totalWeight)*amount,-1.35*S,1.35*S)};
  }
  // Remap narrow horizontal strips with shared vertical boundaries. Transparent
  // edges are preserved, and no per-pixel reads, filters, or WebGL are required.
  // Work is bounded on large screens and reduced on smaller screens.
  function drawRefractedImage(image,rect,alpha,positions){
    if(SETTINGS.reflectionWobble<=0){
      ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(image,rect.x,rect.y,rect.w,rect.h);ctx.restore();return;
    }
    const samples=positions.map(([x,weight])=>({...sampleRefraction(x),weight}));
    const bands=Math.min(W<620?72:108,Math.max(1,Math.ceil(rect.h/5)));
    const ih=image.height,iw=image.width;
    ctx.save();ctx.globalAlpha=alpha;
    let sy=0,top=rect.y,prev=reflectionShift(samples,top);
    for(let i=1;i<=bands;i++){
      const end=Math.round(i*ih/bands);if(end<=sy)continue;
      const bottom=rect.y+rect.h*end/ih,shift=reflectionShift(samples,bottom);
      const height=Math.max(.1,bottom+shift.y-(top+prev.y));
      ctx.drawImage(image,0,sy,iw,end-sy,rect.x+(prev.x+shift.x)*.5,top+prev.y,rect.w,height);
      sy=end;top=bottom;prev=shift;
    }
    ctx.restore();
  }
  function drawReflectedCelestial(sun,alpha){
    const {x,y,r}=celestialPose(),q=sun?r*1.24:r;
    const left=Math.max(0,Math.floor(x-q*3.8-6)),top=Math.max(0,Math.floor(y-q*3.8-6));
    const right=Math.min(W,Math.ceil(x+q*3.8+6));
    const bottom=Math.min(H,Math.ceil(Math.max(y+q*3.8,y+q*.35+Math.min(H*.39,q*5.8))+6));
    const rect={x:left,y:top,w:Math.max(1,right-left),h:Math.max(1,bottom-top)};
    const key=sun?'sun':'moon',dpi=Math.min(DPR,1.25);
    if(!reflectionBuffers.has(key)){
      const im=layer(Math.ceil(rect.w*dpi),Math.ceil(rect.h*dpi));
      reflectionBuffers.set(key,im);
    }
    const im=reflectionBuffers.get(key),c=im.getContext('2d');
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,im.width,im.height);
    c.setTransform(im.width/rect.w,0,0,im.height/rect.h,-rect.x*im.width/rect.w,-rect.y*im.height/rect.h);
    drawCelestial(sun,1,c);
    drawRefractedImage(im,rect,alpha,[[x-q*.48,.25],[x,.50],[x+q*.48,.25]]);
  }
  function drawTrees(blossom,alpha){
    const key=blossom?'sakura':'emerald';
    if(!sceneryCache.has(key))sceneryCache.set(key,buildTrees(blossom));
    const {image,width,height}=sceneryCache.get(key);
    drawRefractedImage(image,{x:W-width,y:0,w:width,h:height},alpha*.84,
      [[W-width*.76,.28],[W-width*.43,.42],[W-width*.13,.30]]);
    // A few drifting cherry petals, independent of the lotus petal lifecycle.
    if(blossom){
      const s=sceneryScale();
      for(let i=0;i<7;i++){
        const loop=(time*(.021+i*.0019)+i*.167)%1,fade=Math.sin(Math.PI*loop),x=W-(.03+loop*.31)*W+Math.sin(loop*TAU+i)*16*s,y=H*(.21+loop*.60)+Math.cos(i*2.7+loop*5)*18*s;
        ctx.save();ctx.globalAlpha=alpha*.55*fade;ctx.translate(x,y);ctx.rotate(i*1.8+loop*TAU);ctx.scale(.7+.3*Math.sin(loop*11+i),1);
        ctx.beginPath();ctx.moveTo(0,3*s);ctx.bezierCurveTo(-4*s,1*s,-5*s,-4*s,-1*s,-5*s);ctx.quadraticCurveTo(0,-4*s,1*s,-5*s);ctx.bezierCurveTo(5*s,-4*s,4*s,1*s,0,3*s);ctx.fillStyle='#e5b1bf';ctx.fill();ctx.restore();
      }
    }
  }
  // Three tiny winged spirits rather than oversized cartoon characters. Each
  // glides on a different slow path; soft wingbeats and lilac dust at a distance.
  function drawFairies(alpha){
    const s=sceneryScale();
    for(let i=0;i<3;i++){
      const phase=i*2.42,timeShift=time*(.13+i*.024)+phase;
      const x=W*(.74+.12*Math.sin(timeShift)+.045*Math.sin(timeShift*.61+i))+(i-1)*9*s;
      const y=H*(.41+i*.13+.045*Math.sin(timeShift*.76+phase))+Math.sin(time*.55+phase)*5*s;
      const r=(i===1?7.4:6.2)*s,flutter=.56+.44*Math.sin(time*7+i*2.7)**2;
      ctx.save();ctx.globalAlpha=alpha*.82;
      ctx.fillStyle=radial(ctx,x,y,r*3.3,[[0,'rgba(223,202,248,.16)'],[.45,'rgba(182,151,230,.07)'],[1,'rgba(182,151,230,0)']]);ctx.fillRect(x-r*3.3,y-r*3.3,r*6.6,r*6.6);
      // A short trail of delicate fairy dust, fading continuously.
      for(let j=1;j<=5;j++){const a=timeShift-j*.07,xx=W*(.74+.12*Math.sin(a)+.045*Math.sin(a*.61+i))+(i-1)*9*s,yy=H*(.41+i*.13+.045*Math.sin(a*.76+phase))+Math.sin(time*.55+phase-j*.19)*5*s;ctx.fillStyle=rgb([210,188,243],.32*(1-j/6));ellipse(ctx,xx,yy,Math.max(.6,1.3*s-j*.09),Math.max(.6,1.3*s-j*.09));ctx.fill();}
      ctx.translate(x,y);ctx.rotate(.22*Math.cos(timeShift));
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side*flutter,1);
        const wing=ctx.createLinearGradient(0,0,r*2,-r*2);wing.addColorStop(0,'#e5ceefa0');wing.addColorStop(1,'#baa0e92b');ctx.fillStyle=wing;ctx.strokeStyle='#ecdaed66';ctx.lineWidth=.6*s;
        ctx.beginPath();ctx.moveTo(0,-r*.12);ctx.bezierCurveTo(r*.55,-r*1.8,r*2.2,-r*1.55,r*1.66,-r*.66);ctx.quadraticCurveTo(r*1.26,r*.18,0,-r*.12);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(r*.7,-r*.11,r*1.62,r*.48,r*1.22,r*1.03);ctx.quadraticCurveTo(r*.58,r*1.31,0,0);ctx.fill();ctx.stroke();ctx.restore();
      }
      // A slender luminous body, head and flowing taper (no face or large eyes).
      ctx.fillStyle='#e7d4f3';ellipse(ctx,0,-r*.64,r*.22,r*.23);ctx.fill();
      ctx.beginPath();ctx.moveTo(0,-r*.36);ctx.bezierCurveTo(-r*.35,0,-r*.18,r*.44,-r*.45,r*.93);ctx.quadraticCurveTo(0,r*.76,r*.42,r*.98);ctx.bezierCurveTo(r*.16,r*.42,r*.32,0,0,-r*.36);ctx.fillStyle='#e7d4f3ba';ctx.fill();ctx.restore();
    }
  }
  function drawThemeScenery(pass){
    const weights=sceneryWeights();
    if(pass==='water'){
      if(weights.midnight>.002)drawReflectedCelestial(false,weights.midnight);
      if(weights.golden>.002)drawReflectedCelestial(true,weights.golden);
      // The overhanging canopy appears in the water behind the interactive koi and flowers.
      if(weights.emerald>.002)drawTrees(false,weights.emerald);
      if(weights.sakura>.002)drawTrees(true,weights.sakura);
    }else{
      if(weights.amethyst>.002)drawFairies(weights.amethyst);
    }
  }
  // Organic placement anchored to screen edges. Shapes are drawn into small sprites.
  const plantLayout=[
    {x:.94,y:.09,r:46,type:'pad',angle:1.8},{x:.85,y:.10,r:31,type:'pad',angle:3.1},
    {x:.91,y:.19,r:49,type:'flower',color:'blush'}, {x:.98,y:.27,r:27,type:'pad',angle:.6},
    {x:.97,y:.78,r:42,type:'pad',angle:4.3},{x:.87,y:.88,r:51,type:'pad',angle:2.3},
    {x:.94,y:.87,r:51,type:'flower',color:'ivory'},{x:.82,y:.96,r:27,type:'pad',angle:5.4},
    {x:.05,y:.88,r:38,type:'pad',angle:.5},{x:.095,y:.89,r:43,type:'flower',color:'pink'},
    {x:.045,y:.19,r:34,type:'pad',angle:3.7},
    {x:.76,y:.14,r:24,type:'pad',angle:1.2}
  ];
  function drawPad(c,r,rot){
    c.save();c.rotate(rot);const g=c.createRadialGradient(-r*.2,-r*.22,1,0,0,r);g.addColorStop(0,'#36574d');g.addColorStop(.65,'#24483e');g.addColorStop(1,'#152f30');
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,.24,TAU-.23);c.closePath();c.fillStyle=g;c.fill();c.strokeStyle='rgba(121,157,127,.27)';c.lineWidth=.65;c.stroke();
    for(let i=0;i<11;i++){const a=.35+i*(TAU-.7)/10;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(Math.cos(a+.13)*r*.54,Math.sin(a+.13)*r*.54,Math.cos(a)*r*.90,Math.sin(a)*r*.90);c.strokeStyle='rgba(133,168,137,.12)';c.lineWidth=.7;c.stroke();}
    c.restore();
  }
  // Overlapping, individually shaded petals. Pale tips and darker folds give
  // the open flower a cupped appearance rather than a flat star silhouette.
  const ease = x => {x=clamp(x,0,1);return x*x*(3-2*x);};
  const BLOOM_FRAMES=64;
  const lotusTones={
    pink:{bud:['#8e425c','#cc789b','#edb4c9','#f4d3dc'],outer:['#724154','#ac7289','#d6a4b4','#eac9ce'],inner:['#6f243e','#a83d65','#d77da0','#f0b3c7']},
    blush:{bud:['#91566d','#d18fa9','#edbccc','#f6dce2'],outer:['#80566a','#b58b9b','#e1b7c4','#f2d6d8'],inner:['#853652','#b85e7c','#dd98ad','#f3c8d1']},
    ivory:{bud:['#8a8870','#c4baa0','#e9dfc6','#faf0da'],outer:['#74765e','#b2ae92','#e0d7bd','#f4ead6'],inner:['#9b8464','#c8b38e','#e8d8b6','#fff1d7']}
  };
  function lotusPetal(c,L,b,shade,bend,root){
    c.save();c.translate(0,-root);
    const g=c.createLinearGradient(0,0,bend,-L);
    g.addColorStop(0,shade[0]);g.addColorStop(.35,shade[1]);g.addColorStop(.77,shade[2]);g.addColorStop(1,shade[3]);
    c.beginPath();c.moveTo(0,1);c.bezierCurveTo(-b*.82,-L*.13,-b*1.13,-L*.58,bend,-L);
    c.bezierCurveTo(bend+b*.8,-L*.77,b*1.05,-L*.32,0,1);c.closePath();c.fillStyle=g;c.fill();
    c.lineWidth=.6;c.strokeStyle='rgba(255,237,224,.25)';c.stroke();
    // Soft highlight on one shoulder, with a fine central fold.
    c.save();c.clip();const h=c.createLinearGradient(-b,0,b,0);h.addColorStop(0,'rgba(0,0,0,.08)');h.addColorStop(.40,'rgba(255,240,227,.19)');h.addColorStop(.62,'rgba(255,240,227,.035)');h.addColorStop(1,'rgba(0,0,0,.14)');c.fillStyle=h;c.fillRect(-b*1.5,-L,b*3,L+2);c.restore();
    c.beginPath();c.moveTo(0,-L*.10);c.quadraticCurveTo(-b*.09,-L*.54,bend,-L*.91);c.strokeStyle='rgba(255,238,224,.20)';c.lineWidth=.5;c.stroke();c.restore();
  }
  // Two pointed green sepals remain underneath the bud as it opens.
  function sepal(c,r,angle,open){
    c.save();c.rotate(angle);const L=r*lerp(.66,.94,open),b=r*lerp(.19,.22,open);
    const g=c.createLinearGradient(-b,0,b,-L);g.addColorStop(0,'#153b32');g.addColorStop(.5,'#58734e');g.addColorStop(1,'#819267');
    c.beginPath();c.moveTo(0,r*.10);c.bezierCurveTo(-b*1.4,-L*.18,-b*.82,-L*.73,b*.16,-L);c.bezierCurveTo(b*.96,-L*.68,b*1.24,-L*.31,0,r*.10);c.closePath();c.fillStyle=g;c.fill();c.strokeStyle='rgba(161,185,133,.30)';c.lineWidth=.7;c.stroke();
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-b*.12,-L*.55,b*.16,-L*.94);c.strokeStyle='rgba(191,205,153,.25)';c.lineWidth=.7;c.stroke();c.restore();
  }
  // Closed top-view bud: a nearly round outline and broad, overlapping folds.
  // The folds are curved seams, never the pointed tips of a tiny open flower.
  function drawBud(c,q,tone){
    const [dark,mid,light,pale]=tone;
    c.save();c.scale(q,q);
    c.beginPath();c.moveTo(-.04,-1);c.bezierCurveTo(.48,-1.03,.97,-.65,.99,-.11);c.bezierCurveTo(1.04,.48,.65,.99,.04,1.02);c.bezierCurveTo(-.52,1.05,-1.02,.60,-1.01,.03);c.bezierCurveTo(-1.03,-.53,-.59,-.98,-.04,-1);c.closePath();
    const g=c.createRadialGradient(-.30,-.43,.04,.04,.07,1.15);g.addColorStop(0,pale);g.addColorStop(.55,light);g.addColorStop(.86,mid);g.addColorStop(1,dark);c.fillStyle=g;c.fill();c.save();c.clip();
    // Each closed petal wraps around the central fold and overlaps its neighbor.
    const fold=(make,from,to)=>{c.beginPath();make();c.closePath();const h=c.createLinearGradient(...from,...to);h.addColorStop(0,mid);h.addColorStop(.60,light);h.addColorStop(1,pale);c.fillStyle=h;c.fill();c.strokeStyle='rgba(255,238,227,.48)';c.lineWidth=.021;c.stroke();};
    fold(()=>{c.moveTo(-1.08,-.48);c.bezierCurveTo(-.61,-.52,-.22,-.52,.04,-.29);c.bezierCurveTo(.27,-.58,.66,-.67,1.10,-.52);c.lineTo(.9,-1.2);c.lineTo(-.9,-1.2);},[-.1,-.2],[.1,-1]);
    fold(()=>{c.moveTo(-1.04,-.54);c.bezierCurveTo(-.54,-.59,-.34,-.34,-.29,.06);c.bezierCurveTo(-.19,.46,.01,.77,.35,1.06);c.lineTo(-1.13,1.1);},[-.14,.24],[-.91,-.25]);
    fold(()=>{c.moveTo(.04,-.29);c.bezierCurveTo(.36,-.43,.66,-.57,1.04,-.54);c.lineTo(1.14,.93);c.lineTo(.24,1.13);c.bezierCurveTo(.35,.68,.23,.30,-.04,.10);c.bezierCurveTo(-.12,-.01,-.09,-.18,.04,-.29);},[.15,.2],[.96,-.36]);
    fold(()=>{c.moveTo(-.29,.06);c.bezierCurveTo(-.15,.19,-.03,.39,.19,.43);c.bezierCurveTo(.21,.66,.11,.85,-.02,.95);c.bezierCurveTo(-.27,.70,-.38,.39,-.29,.06);},[.16,.52],[-.34,.17]);
    c.restore();c.restore();
  }
  function drawFlower(c,r,color,seed,openness){
    const R=rng(seed),t=lotusTones[color],open=clamp(openness,0,1);
    const sepalAngle=seed*.019;
    sepal(c,r,sepalAngle,open);sepal(c,r,sepalAngle+2.55,open);
    const rings=[{n:8,l:.91,b:.34,root:.05,delay:0},{n:8,l:.72,b:.38,root:.09,delay:.12},{n:6,l:.51,b:.43,root:.11,delay:.26},{n:5,l:.32,b:.49,root:.13,delay:.37}];
    for(let j=0;j<rings.length;j++){
      const v=rings[j], unfold=ease((open-v.delay)/(1-v.delay));
      for(let i=0;i<v.n;i++){
        const jitter=(R()-.5)*.13, lengthNoise=.92+R()*.12, bend=(R()-.5)*r*.10;
        if(unfold<.001)continue;
        c.save();c.globalAlpha*=ease(unfold/.25);c.rotate(i*TAU/v.n+j*.39+jitter+(1-unfold)*.22);
        const L=r*v.l*lengthNoise*lerp(.28,1,unfold),root=r*lerp(.12,v.root,unfold);
        lotusPetal(c,L,L*lerp(.49,v.b,unfold),j<2?t.outer:t.inner,bend*unfold,root);c.restore();
      }
    }
    // The rounded folded cup recedes while the surrounding rings unfold.
    const cup=ease(open/.78),q=r*lerp(.47,.13,cup);
    if(cup<1){c.save();c.globalAlpha*=1-ease((open-.43)/.35);drawBud(c,q,t.bud);c.restore();}
    const reveal=ease((open-.50)/.50);
    if(reveal>0){c.save();c.globalAlpha*=reveal;
      const radius=r*.145;
      c.fillStyle=radial(c,-radius*.22,-radius*.28,radius*1.3,[[0,'#ebc474'],[.6,'#b78a42'],[1,'#77502a']]);ellipse(c,0,0,radius*.90,radius*.90);c.fill();
      for(let i=0;i<18;i++){const a=i*2.39996,rr=radius*(.37+.55*Math.sqrt(i/18));const x=Math.cos(a)*rr,y=Math.sin(a)*rr;ellipse(c,x,y,r*.020,r*.015,a);c.fillStyle=i%3===0?'#ffe3a0':'#d6a04f';c.fill();}
      c.restore();
    }
  }
  function plantSprite(p,frame=0){
    if(p.frames.has(frame))return p.frames.get(frame);
    const sprite=layer(p.spriteSize,p.spriteSize),c=sprite.getContext('2d');
    c.scale(DPR,DPR);c.translate(p.spriteSize/(2*DPR),p.spriteSize/(2*DPR));
    if(p.type==='pad')drawPad(c,p.r,p.angle);
    else drawFlower(c,p.r,p.color,p.seed,frame/BLOOM_FRAMES);
    p.frames.set(frame,sprite);return sprite;
  }
  function buildPlants(){
    const previous=new Map(plants.map(p=>[p.id,p]));
    plants=plantLayout.map((p,i)=>{
      const r=p.r*scale,old=previous.get(i);
      return {...p,id:i,r,spriteSize:Math.ceil((r+6)*2*DPR),frames:new Map(),seed:130+i*47,phase:i*2.37,
        bloom:old?.bloom??(p.type==='flower'&&p.color!=='ivory'?1:0),bloomTarget:old?.bloomTarget??(p.type==='flower'&&p.color!=='ivory'?1:0),wobbleAge:old?.wobbleAge??SETTINGS.padWobbleSeconds,wobbleSign:old?.wobbleSign??1};
    });
    // Pads sit beneath flowers, both visually and for hit testing.
    plants.sort((a,b)=>(a.type==='flower')-(b.type==='flower'));
  }
  function plantPose(p){
    const age=p.wobbleAge, active=p.type==='pad'&&age<SETTINGS.padWobbleSeconds;
    const envelope=active?Math.exp(-3.4*age)*(1-ease(age/SETTINGS.padWobbleSeconds)):0;
    const swing=envelope*Math.sin(age*16)*p.wobbleSign;
    const shift=envelope*Math.sin(age*11)*p.wobbleSign;
    // Keep flower centers out of the sticky navigation and away from the very edge.
    const top=W<=900?70:82;
    const baseX=p.type==='flower'?clamp(p.x*W,p.r*.85,W-p.r*.85):p.x*W;
    const baseY=p.type==='flower'?clamp(p.y*H,Math.min(H*.45,top+p.r*.75),Math.max(H*.55,H-p.r*.85)):p.y*H;
    return {x:baseX+Math.sin(time*.19+p.phase)*2*scale+shift*3*scale,
      y:baseY+Math.cos(time*.13+p.phase)*2*scale+shift*1.5*scale,
      angle:Math.sin(time*.095+p.phase)*.035+swing*.19};
  }
  function drawPlants(dt){
    for(const p of plants){
      if(p.type==='flower'){
        const step=dt/SETTINGS.lotusBloomSeconds;
        p.bloom+=clamp(p.bloomTarget-p.bloom,-step,step);
      }else p.wobbleAge=Math.min(SETTINGS.padWobbleSeconds,p.wobbleAge+dt);
      const {x,y,angle}=plantPose(p), open=ease(p.bloom), radius=p.r*(p.type==='flower'?lerp(.66,1,open):1);
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.fillStyle=radial(ctx,2,4,radius*1.15,[[0,'rgba(0,8,11,.36)'],[.72,'rgba(0,8,11,.18)'],[1,'rgba(0,8,11,0)']]);ellipse(ctx,2,4,radius*1.16,radius*1.12);ctx.fill();
      const sprite=plantSprite(p,p.type==='flower'?Math.round(p.bloom*BLOOM_FRAMES):0),d=sprite.width/DPR;
      ctx.globalAlpha=p.type==='pad'?.89:.92;ctx.drawImage(sprite,-d/2,-d/2,d,d);ctx.restore();
    }
  }
  // Canvas stays pointer-events:none. Hit testing uses the same floating pose as drawing.
  function plantAt(x,y){
    for(let i=plants.length-1;i>=0;i--){
      const p=plants[i],pose=plantPose(p),dx=x-pose.x,dy=y-pose.y;
      const distance=Math.hypot(dx,dy);
      const radius=p.type==='flower'?Math.max(19,p.r*lerp(.66,1,ease(p.bloom))):p.r;
      if(distance>radius+4)continue;
      if(p.type==='pad'){
        const angle=(Math.atan2(dy,dx)-pose.angle-p.angle+TAU*3)%TAU;
        if(distance>9&&(angle<.24||angle>TAU-.23))continue;
      }
      return p;
    }
    return null;
  }
  function touchPlant(p,x,y){
    if(p.type==='flower')p.bloomTarget=1-p.bloomTarget;
    else{p.wobbleAge=0;p.wobbleSign=x<plantPose(p).x?-1:1;}
    const pose=plantPose(p);addRipple(pose.x,pose.y,p.type==='flower'?.65:.45);
  }
  // Circular disturbances are reserved for direct interactions, plus the
  // existing gentle koi/lotus disturbances, rather than the ambient wind.
  function addRipple(x,y,strength=1){
    if(ripples.length>=SETTINGS.maxRipples)ripples.shift();
    ripples.push({x,y,age:0,strength,phase:rand(0,TAU),speed:rand(30,37),life:3.3,stretch:.88});
  }
  // A slightly asymmetric ring with a light-facing lip and a shallow dark
  // trough. Very small wind distortions disappear as the ring expands.
  function rippleOutline(r,radius,offset=0){
    ctx.beginPath();
    const segments=32,distortion=Math.min(1.8*scale,radius*.025);
    for(let k=0;k<=segments;k++){
      const a=k*TAU/segments;
      const d=radius+distortion*(.65*Math.sin(a*3+r.phase+r.age*.65)+.35*Math.sin(a*5-r.phase));
      const x=r.x+Math.cos(a)*d,y=r.y+Math.sin(a)*d*r.stretch+offset;
      if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.closePath();
  }
  function paintRipple(r,palette){
    const count=3,spacing=.28;
    for(let j=0;j<count;j++){
      const a=r.age-j*spacing;if(a<=0||a>=r.life)continue;
      const t=a/r.life,fade=Math.pow(Math.sin(Math.PI*t),.9);
      const radius=(5+r.speed*a*(1-.10*t))*scale;
      const alpha=clamp((.29)*fade*r.strength*(1-j*.22),0,.33);
      if(alpha<.005)continue;
      const stroke=ctx.createLinearGradient(r.x-radius*.7,r.y-radius,r.x+radius*.5,r.y+radius);
      stroke.addColorStop(0,rgb(palette.ripple,alpha*.36));
      stroke.addColorStop(.38,rgb(palette.ripple,alpha));
      stroke.addColorStop(.76,rgb(palette.reflection,alpha*.66));
      stroke.addColorStop(1,rgb(palette.reflection,alpha*.20));
      rippleOutline(r,radius,1.0*scale);
      ctx.strokeStyle=rgb(palette.base,alpha*.78);ctx.lineWidth=1.6*scale;ctx.stroke();
      rippleOutline(r,radius);
      ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(.75,1.35*scale*(1-.20*t));ctx.stroke();
    }
  }
  function updateRipples(dt){
    for(let i=ripples.length-1;i>=0;i--){
      const r=ripples[i];r.age+=dt;
      if(r.age>r.life+.56)ripples.splice(i,1);
    }
  }
  function drawRipples(){
    const palette=currentPalette();
    for(const r of ripples)paintRipple(r,palette);
  }
  // Floating food and shed petals. Food temporarily takes priority over curiosity.
  let pellets=[], driftingPetals=[], petalClock=8, nextFoodId=0;
  function dropFood(x,y){
    if(pellets.length>36)pellets.splice(0,pellets.length-36);
    for(let i=0;i<7;i++){
      const a=rand(0,TAU),r=rand(8,29)*scale;
      pellets.push({id:nextFoodId++,x:clamp(x+Math.cos(a)*r,14,W-14),y:clamp(y+Math.sin(a)*r,14,H-14),age:0,r:rand(1.8,3.1)*scale,phase:rand(0,TAU),owner:null});
    }
  }
  function foodFor(f){
    if((f.foodRest||0)>0)return null;
    const assigned=pellets.find(p=>p.owner===f.i);
    if(assigned)return assigned;
    if(pellets.filter(p=>p.owner!==null).length>=4)return null;
    let nearest=null,best=340*scale;
    for(const p of pellets){if(p.owner!==null)continue;const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<best){best=d;nearest=p;}}
    if(nearest)nearest.owner=f.i;
    return nearest;
  }
  function releaseFood(f){for(const p of pellets)if(p.owner===f.i)p.owner=null;}
  function eatFood(f,p){const i=pellets.indexOf(p);if(i<0)return;pellets.splice(i,1);addRipple(p.x,p.y,.55);f.foodRest=rand(2.5,5);f.departHeading=f.heading+f.orbitDirection*rand(.35,.8);f.setState('departing',rand(1.2,2.4));}
  function updateFloating(dt){
    for(const p of pellets){p.age+=dt;p.x=clamp(p.x+Math.sin(time*.45+p.phase)*.7*dt,8,W-8);p.y=clamp(p.y+Math.cos(time*.3+p.phase)*.5*dt,8,H-8);}
    pellets=pellets.filter(p=>p.age<28);
    petalClock-=dt;
    if(petalClock<=0){
      const open=plants.filter(p=>p.type==='flower'&&p.bloom>.95&&p.bloomTarget===1);
      if(open.length&&driftingPetals.length<7){const p=open[Math.floor(Math.random()*open.length)],pos=plantPose(p),a=rand(0,TAU);driftingPetals.push({x:pos.x+Math.cos(a)*p.r*.75,y:pos.y+Math.sin(a)*p.r*.75,age:0,life:rand(24,42),r:rand(8,13)*scale,angle:a,phase:rand(0,TAU),color:p.color});}
      petalClock=rand(10,20);
    }
    for(const p of driftingPetals){p.age+=dt;p.x+=dt*(7+3*Math.sin(time*.25+p.phase))*scale;p.y+=dt*(3+4*Math.cos(time*.19+p.phase))*scale;p.angle+=dt*.13*Math.sin(time*.24+p.phase);}
    driftingPetals=driftingPetals.filter(p=>p.age<p.life&&p.x<W+30&&p.y<H+30&&p.x>-30&&p.y>-30);
  }
  function drawFloating(){
    for(const p of pellets){ctx.save();ctx.globalAlpha=ease(p.age/.25)*(1-ease((p.age-24)/4));const r=p.r;ellipse(ctx,p.x,p.y+1,r*1.4,r*.95);ctx.fillStyle='#091d20';ctx.fill();ctx.fillStyle=radial(ctx,p.x-r*.3,p.y-r*.4,r*1.5,[[0,'#e9c78b'],[.6,'#b08a50'],[1,'#72512f']]);ellipse(ctx,p.x,p.y,r,r*.78,p.phase);ctx.fill();ctx.restore();}
    for(const p of driftingPetals){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.globalAlpha=.83*ease(p.age/.8)*(1-ease((p.age-p.life+5)/5));ctx.fillStyle='rgba(0,12,16,.20)';ellipse(ctx,1,3,p.r*.52,p.r*.36);ctx.fill();lotusPetal(ctx,p.r,p.r*.44,lotusTones[p.color].outer,p.r*.10,-p.r*.48);ctx.restore();}
  }
  // Surface fireflies: a small, independently drifting population, with
  // staggered lifetimes and bounded, softly fading click bursts.
  let fireflies=[], fireflySparks=[], flyClock=1.1, lastFlyTap=null;
  function spawnFirefly(initial=false){
    const flowers=plants.filter(p=>p.type==='flower');
    if(!flowers.length||fireflies.length>=SETTINGS.fireflyCount)return;
    // Prefer the open right side of the landing page; occasionally visit the left lotus.
    const p=flowers[Math.random()<.84?Math.floor(rand(0,2)):2];
    const a=rand(0,TAU), phase=rand(0,TAU);
    fireflies.push({plant:p.id,angle:a,phase,orbit:rand(1.3,2.5),rate:rand(.12,.23)*(Math.random()<.5?-1:1),age:initial?rand(1.5,4):0,life:rand(14,25),r:rand(1.3,2.1)});
  }
  function flyPose(f){
    const p=plants.find(p=>p.id===f.plant), pos=plantPose(p), a=f.angle+f.age*f.rate;
    const r=p.r*f.orbit;
    // A little space from the viewport edges keeps the glow within reach.
    const margin=Math.min(26,W*.15),top=Math.min(94,H*.3),bottom=Math.max(top,H-65);
    return {x:clamp(pos.x+Math.cos(a)*r+Math.sin(f.age*.61+f.phase)*12*scale,margin,Math.max(margin,W-margin)),
      y:clamp(pos.y+Math.sin(a)*r*.8+Math.cos(f.age*.47+f.phase)*9*scale,top,bottom)};
  }
  function flyLight(f){return ease(f.age/1.3)*(1-ease((f.age-f.life+2.8)/2.8))*(.56+.44*Math.pow(.5+.5*Math.sin(f.age*1.45+f.phase),2));}
  function updateFireflies(dt){
    flyClock-=dt;
    if(flyClock<=0){spawnFirefly();flyClock=rand(1.7,3.5);}
    for(const f of fireflies)f.age+=dt;
    fireflies=fireflies.filter(f=>f.age<f.life);
    for(const p of fireflySparks){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.exp(-dt*.55);p.vy*=Math.exp(-dt*.55);}
    fireflySparks=fireflySparks.filter(p=>p.age<p.life);
  }
  function lightDot(x,y,r,alpha){
    if(alpha<=0)return;
    ctx.save();ctx.globalAlpha=alpha*SETTINGS.fireflyGlow;
    const glow=r*5.6;
    ctx.fillStyle=radial(ctx,x,y,glow,[[0,'rgba(255,226,147,.65)'],[.23,'rgba(240,196,89,.24)'],[1,'rgba(216,175,72,0)']]);
    ellipse(ctx,x,y,glow,glow);ctx.fill();
    ctx.fillStyle='#fff0b6';ellipse(ctx,x,y,r,r*.86);ctx.fill();ctx.restore();
  }
  function drawFireflies(){
    for(const f of fireflies){const p=flyPose(f);lightDot(p.x,p.y,Math.max(2.5,f.r*scale*SETTINGS.fireflySize),flyLight(f));}
    for(const p of fireflySparks){const a=(1-ease(p.age/p.life))*.8;lightDot(p.x,p.y,p.r*scale,a);}
  }
  // A forgiving invisible hit area stays in CSS pixels, even on high-DPI
  // displays and small phones. The bright centre is much smaller.
  const coarsePointer=window.matchMedia('(pointer: coarse)');
  function fireflyTargetRadius(){return W<620||coarsePointer.matches?SETTINGS.fireflyTouchRadius:SETTINGS.fireflyHitRadius;}
  function fireflyAt(x,y,maxDistance=fireflyTargetRadius()){
    let best=null,distance=maxDistance;
    for(const f of fireflies){
      if(flyLight(f)<.10)continue;
      const p=flyPose(f),d=Math.hypot(x-p.x,y-p.y);
      if(d<distance){distance=d;best=f;}
    }
    return best;
  }
  function recentFireflyTap(x,y){return !!lastFlyTap&&time-lastFlyTap.time<.5&&Math.hypot(x-lastFlyTap.x,y-lastFlyTap.y)<44;}
  function burstFirefly(f,x,y){
    const p=flyPose(f);fireflies=fireflies.filter(v=>v!==f);
    lastFlyTap={x:x??p.x,y:y??p.y,time};
    for(let i=0;i<SETTINGS.fireflyBurstCount;i++){const a=i*TAU/SETTINGS.fireflyBurstCount+rand(-.25,.25),v=rand(8,23)*scale;fireflySparks.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-3*scale,age:0,life:rand(1.7,3),r:rand(.85,1.5)});}
    if(fireflySparks.length>35)fireflySparks.splice(0,fireflySparks.length-35);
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
      releaseFood(this);
      const dx=this.x-x,dy=this.y-y;
      this.runHeading=Math.hypot(dx,dy)>this.length*.12?Math.atan2(dy,dx):this.heading;
      this.runOrigin={x,y};this.legAmount=0;this.runPhase=0;this.stepClock=0;
      this.setState('running',SETTINGS.runSeconds);
      addRipple(this.x,this.y,1.5);
    }
    update(dt){
      // Keep the animals hovering while they make eye contact underwater.
      // Their existing state, heading and speed resume unchanged afterward.
      if(dive.gazing){this.phase=(this.phase+dt*.85)%TAU;return;}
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
      // Feeding temporarily overrides ordinary curiosity, but never the running Easter egg.
      this.foodRest=Math.max(0,(this.foodRest||0)-dt);
      const meal=running?null:foodFor(this);
      if(meal){
        const mx=meal.x-this.x,my=meal.y-this.y,md=Math.hypot(mx,my);
        this.setState('feeding');target=Math.atan2(my,mx);speed=this.speed*s*clamp(md/(L*.85),.30,1.28);
        if(Math.hypot(meal.x-(this.x+Math.cos(this.heading)*L*.40),meal.y-(this.y+Math.sin(this.heading)*L*.40))<Math.max(13*s,L*.21)||md<L*.22)eatFood(this,meal);
      }else if(this.state==='feeding'){this.setState('wandering');}
      // Steering combines intended heading, separation, boundary pressure and plant clearance.
      let vx=Math.cos(target),vy=Math.sin(target);
      for(const other of fish){if(other===this)continue;const ox=this.x-other.x,oy=this.y-other.y,dd=Math.hypot(ox,oy)||.01,limit=(L+other.length)*.68;if(dd<limit){const f=(meal?1.15:2.0)*Math.pow(1-dd/limit,1.15);vx+=ox/dd*f;vy+=oy/dd*f;}}
      const margin=Math.min(Math.min(W,H)*.23,L*1.12+25), wall=2.8;
      vx+=wall*(Math.pow(clamp((margin-this.x)/margin,0,1),1.5)-Math.pow(clamp((this.x-(W-margin))/margin,0,1),1.5));
      vy+=wall*(Math.pow(clamp((margin-this.y)/margin,0,1),1.5)-Math.pow(clamp((this.y-(H-margin))/margin,0,1),1.5));
      for(const p of plants){if(p.type!=='flower')continue;const ox=this.x-p.x*W,oy=this.y-p.y*H,dd=Math.hypot(ox,oy)||.01,lim=p.r+L*.60;if(dd<lim){const f=.9*(1-dd/lim);vx+=ox/dd*f;vy+=oy/dd*f;}}
      this.targetHeading=Math.atan2(vy,vx);const error=angleDiff(this.heading,this.targetHeading),rate=running?4.7:meal?1.8:(small?1.42:1.05);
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
    sceneryCache.clear();reflectionBuffers.clear();
    if(oldWater&&themeMix()<1){buildWater(themeFrom);oldWater=waterLayer;oldCaustics=causticsLayer;}else{oldWater=null;oldCaustics=null;}buildWater();buildPlants();if(!fish.length){fish=FISH_SPECS.slice(0,SETTINGS.fishCount).map((v,i)=>new Koi(v,i));}else{for(const f of fish){f.x=f.x/oldW*W;f.y=f.y/oldH*H;f.orbitRadius=(f.isGuide?SETTINGS.guideOrbitRadius:(64+f.i*11))*scale;}}
    for(const p of [...pellets,...driftingPetals]){p.x=p.x/oldW*W;p.y=p.y/oldH*H;}
    if(!fireflies.length&&oldW===1&&oldH===1)for(let i=0;i<4;i++)spawnFirefly(true);
    for(const p of fireflySparks){p.x=p.x/oldW*W;p.y=p.y/oldH*H;}
    ripples=[];buildWaveField();render(0);
  }
  let plantRippleClock=4;
  function render(dt){updateRipples(dt);water();drawThemeScenery('water');drawWindWaves();drawRipples();for(const f of [...fish].sort((a,b)=>b.depth-a.depth))f.draw();drawPlants(dt);drawFloating();drawFireflies();drawThemeScenery('air');}
  function tick(now){
    raf=0;if(paused||document.hidden)return;const dt=last?Math.min((now-last)/1000,.05):0;last=now;time+=dt;pointer.age+=dt;
    if(dive.frozen){raf=requestAnimationFrame(tick);return;}
    updateFloating(dt);for(const f of fish)f.update(dt);plantRippleClock-=dt;if(plantRippleClock<0){const flowers=plants.filter(p=>p.type==='flower'),p=flowers[Math.floor(Math.random()*flowers.length)];const pose=plantPose(p);addRipple(pose.x,pose.y,.38);plantRippleClock=rand(5,10);}
    if(!dive.active){updateFireflies(dt);render(dt);}raf=requestAnimationFrame(tick);
  }
  function updateMotion(){dive.syncEntry();motionButton.setAttribute('aria-pressed',String(paused));motionButton.setAttribute('aria-label',paused?'Resume pond animation':'Pause pond animation');motionLabel.textContent=paused?'Resume pond':'Pause pond';if(raf){cancelAnimationFrame(raf);raf=0;}last=0;if(!paused&&!document.hidden)raf=requestAnimationFrame(tick);else if(!document.hidden){if(!dive.active)settleTheme();render(0);}}
  // Theme controls are inserted in the existing motion-control area.
  // Their independent, opaque background retains contrast in every palette.
  let themeGroup,themePopup,themeButton;
  function syncThemeControls(){
    if(themeButton){
      const selected=THEME_DATA.find(row=>row[0]===themeId);
      themeButton.querySelector('.pond-theme-swatch').style.background=rgb(themeTo.halo);
      themeButton.setAttribute('aria-label','Pond theme: '+selected[1]);
      themePopup.querySelectorAll('button[data-pond-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pondTheme===themeId)));
    }
    document.querySelectorAll('select[data-pond-theme]').forEach(select=>{select.value=themeId;});
    dive.syncEntry();
  }
  function mountThemeControl(){
    const style=document.createElement('style');
    style.textContent=`
      .pond-control-group{position:fixed;right:18px;bottom:18px;z-index:7;display:flex;align-items:stretch;gap:8px;font:11px/1.4 system-ui,sans-serif}
      .pond-control-group .motion-control{position:static;align-self:stretch}
      .pond-theme-control{position:relative;display:flex}
      .pond-theme-toggle,.pond-theme-list button{display:flex;align-items:center;gap:9px;background:#091b23ee;border:1px solid #dcc39a47;border-radius:5px;padding:9px 12px;color:#ddc6a1;font:inherit;cursor:pointer}
      .pond-theme-toggle:hover,.pond-theme-list button:hover,.pond-theme-list button[aria-pressed="true"]{border-color:#dcc39ab0;background:#182a31}
      .pond-theme-toggle:focus-visible,.pond-theme-list button:focus-visible,.dive-tools select:focus-visible{outline:2px solid #e9c985;outline-offset:3px}
      .pond-theme-swatch{display:inline-block;width:15px;height:15px;border-radius:50%;border:1px solid #f0e2c36b;flex:none}
      .pond-theme-list{position:absolute;right:0;bottom:calc(100% + 10px);width:190px;max-width:calc(100vw - 24px);padding:7px;display:grid;gap:4px;background:#091820f5;border:1px solid #dcc39a47;border-radius:7px;box-shadow:0 9px 32px #0009}
      .pond-theme-list[hidden]{display:none}
      .pond-theme-list button{padding:9px 8px;text-align:left;width:100%;border-color:transparent;background:transparent;min-height:36px;color:#e6e4d8}
      .pond-theme-list button[aria-pressed="true"]::after{content:'✓';margin-left:auto;color:#e2c793}
      .dive-tools select{pointer-events:auto;padding:10px 12px;background:#102b36e8;border:1px solid #cdb78b66;border-radius:5px;color:#e8d9b8;font:12px system-ui,sans-serif;max-width:160px;cursor:pointer;color-scheme:dark}
      @media(max-width:600px){.pond-control-group{right:12px;bottom:max(12px,env(safe-area-inset-bottom))}.pond-theme-list{right:auto;left:0}.pond-theme-toggle{padding:9px 10px}}
      @media(max-height:420px){.pond-theme-list{max-height:calc(100vh - 80px);overflow:auto}}
    `;document.head.append(style);
    themeGroup=document.createElement('div');themeGroup.className='pond-control-group';
    const control=document.createElement('div');control.className='pond-theme-control';
    themeButton=document.createElement('button');themeButton.type='button';themeButton.className='pond-theme-toggle';themeButton.setAttribute('aria-expanded','false');themeButton.setAttribute('aria-controls','pond-theme-list');themeButton.innerHTML='<span class="pond-theme-swatch" aria-hidden="true"></span><span>Theme</span>';
    themePopup=document.createElement('div');themePopup.className='pond-theme-list';themePopup.id='pond-theme-list';themePopup.hidden=true;themePopup.setAttribute('role','group');themePopup.setAttribute('aria-label','Pond colour themes');
    for(const [id,name,colors] of THEME_DATA){
      const b=document.createElement('button');b.type='button';b.dataset.pondTheme=id;b.innerHTML=`<span class="pond-theme-swatch" style="background:#${colors[4]}" aria-hidden="true"></span><span>${name}</span>`;
      b.addEventListener('click',()=>{setPondTheme(id);close(true);});themePopup.append(b);
    }
    function close(focus=false){if(themePopup.hidden)return;themePopup.hidden=true;themeButton.setAttribute('aria-expanded','false');if(focus)themeButton.focus();}
    themeButton.addEventListener('click',()=>{const open=themePopup.hidden;themePopup.hidden=!open;themeButton.setAttribute('aria-expanded',String(open));});
    document.addEventListener('pointerdown',e=>{if(!control.contains(e.target))close();});
    control.addEventListener('keydown',e=>{if(e.key==='Escape'&&!themePopup.hidden){e.stopPropagation();close(true);}});
    control.append(themeButton,themePopup);motionButton.before(themeGroup);themeGroup.append(control,motionButton);syncThemeControls();
  }
  // Underwater scene: real 3D coordinates, perspective camera and shaded body
  // meshes projected into Canvas 2D. No CDN, WebGL dependency or extra files.
  const dive = (()=>{
    const style=document.createElement('style');
    style.textContent=`
      /* Real translucent bubbles rising from below, instead of a pebble.
         Keep the entire cluster and caption as one accessible dive button. */
      .pond-dive-entry{position:fixed;z-index:4;right:clamp(16px,7vw,120px);bottom:27%;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:112px;min-height:64px;padding:8px 12px;border:0;border-radius:8px;background:none;color:#d9cdb2;letter-spacing:.10em;font:10px/1.3 system-ui,sans-serif;text-transform:uppercase;cursor:pointer;text-shadow:0 2px 6px #000;--bubble-edge:#c7e3dc9c;--bubble-glint:#eef6e9cc;--bubble-mid:#96bdbb32;--bubble-dark:#31575b44;--bubble-inner:#c7e3dc35}
      .pond-dive-entry[hidden]{display:none!important}
      .pond-dive-entry:focus-visible{outline:1px solid #e0c798;outline-offset:4px;background:#091c2455}
      .pond-entry-label{transition:color .35s;white-space:nowrap}
      .pond-dive-entry:hover .pond-entry-label,.pond-dive-entry:focus-visible .pond-entry-label{color:#fff3d9}
      .pond-entry-bubbles{position:relative;display:block;width:80px;height:61px;filter:drop-shadow(0 2px 4px #03121b40);transition:filter .5s;pointer-events:none}
      .pond-dive-entry:hover .pond-entry-bubbles,.pond-dive-entry:focus-visible .pond-entry-bubbles{filter:drop-shadow(0 0 7px #d2f3ec38) brightness(1.24)}
      .pond-entry-bubble{position:absolute;display:block;width:var(--size);height:var(--size);left:var(--left);top:var(--top);border-radius:50%;box-sizing:border-box;border:1px solid var(--bubble-edge);background:radial-gradient(circle at 31% 25%,var(--bubble-glint) 0%,var(--bubble-mid) 12%,transparent 28%),radial-gradient(circle at 52% 45%,transparent 36%,var(--bubble-dark) 76%,var(--bubble-inner) 95%);box-shadow:inset 0 -1px 3px var(--bubble-inner),0 1px 3px #03141b22;transition:border-color .7s;pointer-events:none;animation:pond-entry-rise var(--duration) ease-in-out var(--delay) infinite}
      .pond-entry-bubble::after{content:'';position:absolute;left:19%;top:14%;width:36%;height:23%;border-top:1px solid var(--bubble-glint);border-radius:50%;transform:rotate(-40deg);opacity:.85}
      .pond-entry-bubble:nth-child(1){--size:29px;--left:23px;--top:29px;--duration:5.8s;--delay:-2.1s;animation-name:pond-entry-float}
      .pond-entry-bubble:nth-child(2){--size:19px;--left:48px;--top:16px;--duration:5.9s;--delay:-1.6s}
      .pond-entry-bubble:nth-child(3){--size:12px;--left:13px;--top:17px;--duration:6.4s;--delay:-3.9s}
      .pond-entry-bubble:nth-child(4){--size:8px;--left:37px;--top:7px;--duration:6.8s;--delay:-4.5s}
      .pond-entry-bubble:nth-child(5){--size:6px;--left:64px;--top:37px;--duration:7.1s;--delay:-2.3s}
      @keyframes pond-entry-rise{0%{transform:translate(0,7px) scale(.84);opacity:0}18%{opacity:.82}62%{opacity:.90}92%{opacity:.08}100%{transform:translate(3px,-12px) scale(1.05);opacity:0}}
      @keyframes pond-entry-float{0%,100%{transform:translate(-1px,2px) scale(.99);opacity:.84}50%{transform:translate(2px,-5px) scale(1.035);opacity:1}}
      .pond-dive-entry[data-paused="true"] .pond-entry-bubble{animation-play-state:paused}
      .pond-dive{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#071b25;color:#f0eee5;overflow:hidden;font-family:system-ui,sans-serif;z-index:100;}
      .pond-dive::backdrop{background:#071b25}.pond-dive canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}.pond-dive canvas:active{cursor:grabbing}
      .dive-header{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:clamp(16px,4vw,48px);pointer-events:none;background:linear-gradient(#05141dbb,transparent);}
      .dive-header small{color:#d9c299;letter-spacing:.17em;font-size:10px}.dive-header h2{font:normal clamp(26px,4vw,48px)/1.1 Georgia,serif;margin:8px 0;color:#eee9da}.dive-header button,.dive-tools button{pointer-events:auto;padding:10px 14px;background:#102b36e8;border:1px solid #cdb78b66;border-radius:5px;color:#e8d9b8;font-size:12px;cursor:pointer;}
      .dive-tools{position:absolute;bottom:max(18px,env(safe-area-inset-bottom));left:0;right:0;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:12px 20px;pointer-events:none}.dive-tools span{color:#b5cbc9;font-size:11px;text-shadow:0 1px 5px #000}.dive-tools button:focus-visible,.dive-header button:focus-visible{outline:2px solid #e9c985;outline-offset:4px}
      @media(max-width:600px){.pond-dive-entry{right:12px;bottom:78px;padding:6px;font-size:9px;min-width:96px}.pond-entry-bubbles{transform:scale(.82);transform-origin:center bottom;height:55px}.dive-tools span{width:100%;text-align:center}.dive-header button{padding:8px 10px}}
      @media(prefers-reduced-motion:reduce){.pond-dive-entry *{transition:none!important;animation:none!important;opacity:1}}
    `;document.head.append(style);
    const entry=document.createElement('button');entry.className='pond-dive-entry';entry.type='button';entry.setAttribute('aria-label','Dive beneath the pond');entry.setAttribute('aria-haspopup','dialog');entry.setAttribute('aria-controls','pond-dive-dialog');entry.innerHTML='<span class="pond-entry-bubbles" aria-hidden="true">'+Array.from({length:5},()=>'<span class="pond-entry-bubble"></span>').join('')+'</span><span class="pond-entry-label">Dive below</span>';document.body.append(entry);
    const modal=document.createElement('dialog');modal.className='pond-dive';modal.id='pond-dive-dialog';modal.setAttribute('aria-labelledby','dive-title');modal.innerHTML=`<canvas aria-hidden="true"></canvas><div class="dive-header"><div><small>MOONLIT POND / UNDERWATER</small><h2 id="dive-title">Beneath the surface.</h2></div><button type="button" data-surface>Return to surface</button></div><div class="dive-tools"><span>Drag to look around · Tap a koi to startle it · Double-tap to get their attention</span><button type="button" data-turn="-1" aria-label="Look left">←</button><button type="button" data-turn="1" aria-label="Look right">→</button><button type="button" data-dive-motion>Pause</button><select data-pond-theme aria-label="Pond colour theme">${THEME_DATA.map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></div>`;document.body.append(modal);
    const cv=modal.querySelector('canvas'),c=cv.getContext('2d',{alpha:false}),back=modal.querySelector('[data-surface]'),pauseBtn=modal.querySelector('[data-dive-motion]');
    let w=1,h=1,ratio=1,yaw=.24,pitch=.12,drag=null,clock=0,frame=0,previous=0,divePaused=false,active=false,focusBefore=null,bodyOverflow='';
    const points=[];const random=rng(92341);
    // The projected hit regions match the latest rendered camera frame.
    let fishHits=[], hitFaces=[], bubbles=[], breathClock=.25;
    const maxBubbles=78;
    let gazeStart=-Infinity,pendingTap=null;
    const gazeDuration=SETTINGS.gazeTurnSeconds+SETTINGS.gazeHoldSeconds+SETTINGS.gazeReleaseSeconds;
    function gazeWeight(){
      const age=clock-gazeStart,turn=SETTINGS.gazeTurnSeconds,hold=SETTINGS.gazeHoldSeconds;
      if(age<0||age>=gazeDuration)return 0;
      if(age<turn)return ease(age/turn);
      if(age<turn+hold)return 1;
      return 1-ease((age-turn-hold)/SETTINGS.gazeReleaseSeconds);
    }
    function clearTap(){if(pendingTap)clearTimeout(pendingTap.timer);pendingTap=null;}
    function attractGaze(){if(active&&!divePaused&&!document.hidden)gazeStart=clock;}
    function bubble(x,y,z,r=rand(.035,.09)){
      if(bubbles.length>=maxBubbles)bubbles.shift();
      bubbles.push({x,y,z,r,age:0,life:rand(4,8),speed:rand(.37,.85),phase:rand(0,TAU)});
    }
    function fishPosition(f){return [(f.x/W-.5)*11.5,.9-f.depth*3+.17*Math.sin(clock*.47+f.i*1.7),(f.y/H-.5)*8.8];}
    function updateBubbles(dt){
      breathClock-=dt;
      if(breathClock<=0){
        // A gentle exhalation from the near-camera area, rotated with the camera.
        const x=Math.sin(yaw)*4.7,z=Math.cos(yaw)*4.7;
        for(let i=0;i<3;i++)bubble(x+rand(-.18,.18),-2.15+rand(-.16,.16),z+rand(-.18,.18),rand(.045,.115));
        breathClock=rand(2.1,3.7);
      }
      for(const f of fish){
        f.diveBubbleClock=(f.diveBubbleClock||0)-dt;
        if(f.state==='running'&&gazeWeight()===0&&f.diveBubbleClock<=0){const [x,y,z]=fishPosition(f);bubble(x,y-.2,z,rand(.035,.075));f.diveBubbleClock=.11;}
      }
      for(const b of bubbles){b.age+=dt;b.y+=b.speed*dt;b.x+=Math.sin(b.phase+b.age*2)*dt*.07;b.z+=Math.cos(b.phase+b.age*1.4)*dt*.04;}
      bubbles=bubbles.filter(b=>b.age<b.life&&b.y<3.7);
    }
    function drawBubble(x,y,r,alpha){
      c.save();c.globalAlpha=alpha;
      const g=c.createRadialGradient(x-r*.3,y-r*.4,0,x,y,r);
      g.addColorStop(0,'rgba(211,246,239,.27)');g.addColorStop(.5,'rgba(129,205,211,.035)');g.addColorStop(.82,'rgba(90,166,179,.05)');g.addColorStop(1,'rgba(186,230,227,.33)');
      c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
      c.strokeStyle='rgba(185,231,225,.55)';c.lineWidth=Math.max(.55,r*.085);c.stroke();
      c.beginPath();c.arc(x,y,r*.78,3.65,4.8);c.strokeStyle='rgba(237,252,242,.78)';c.lineWidth=Math.max(.65,r*.13);c.lineCap='round';c.stroke();c.restore();
    }
    // First-person diving goggles: translucent glass and restrained rubber rims.
    // The mask is purely visual; it never intercepts input or covers the controls.
    function drawGoggles(){
      c.save();c.scale(w,h);
      const mask=new Path2D();
      mask.moveTo(.50,.15);mask.bezierCurveTo(.38,.065,.13,.065,.068,.17);mask.bezierCurveTo(.015,.26,.015,.67,.085,.79);mask.bezierCurveTo(.16,.91,.34,.91,.445,.79);mask.quadraticCurveTo(.50,.715,.555,.79);mask.bezierCurveTo(.66,.91,.84,.91,.915,.79);mask.bezierCurveTo(.985,.67,.985,.26,.932,.17);mask.bezierCurveTo(.87,.065,.62,.065,.50,.15);mask.closePath();
      const outside=new Path2D();outside.rect(0,0,1,1);outside.addPath(mask);
      c.fillStyle='rgba(3,13,19,.60)';c.fill(outside,'evenodd');
      c.restore();
      // Stroke at constant CSS-pixel widths regardless of screen aspect ratio.
      const rim=new Path2D();rim.addPath(mask,new DOMMatrix([w,0,0,h,0,0]));
      const thickness=clamp(Math.min(w,h)*.022,7,19);
      c.save();c.lineJoin='round';c.lineCap='round';
      c.strokeStyle='rgba(3,15,21,.76)';c.lineWidth=thickness*1.65;c.stroke(rim);
      c.strokeStyle='rgba(66,104,111,.66)';c.lineWidth=thickness*.68;c.stroke(rim);
      c.strokeStyle='rgba(165,204,198,.26)';c.lineWidth=1.3;c.stroke(rim);
      c.clip(rim);
      const glass=c.createLinearGradient(0,h*.10,w,h*.85);glass.addColorStop(0,'rgba(178,224,218,.055)');glass.addColorStop(.45,'rgba(137,194,201,0)');glass.addColorStop(1,'rgba(11,48,60,.10)');c.fillStyle=glass;c.fillRect(0,0,w,h);
      c.strokeStyle='rgba(200,235,224,.14)';c.lineWidth=2;c.beginPath();c.moveTo(w*.10,h*.21);c.bezierCurveTo(w*.17,h*.12,w*.30,h*.12,w*.39,h*.15);c.moveTo(w*.61,h*.15);c.bezierCurveTo(w*.70,h*.12,w*.83,h*.12,w*.90,h*.21);c.stroke();c.restore();
    }
    for(let i=0;i<68;i++)points.push({x:(random()-.5)*20,z:(random()-.5)*18,y:-2+random()*5,phase:random()*TAU,r:.015+random()*.025});
    const weeds=[];for(let i=0;i<26;i++)weeds.push({x:(random()-.5)*17,z:(random()-.5)*15,phase:random()*TAU,h:.5+random()*1.65});
    function fit(){w=Math.max(1,modal.clientWidth||innerWidth);h=Math.max(1,modal.clientHeight||innerHeight);ratio=Math.min(devicePixelRatio||1,1.7);cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio);c.setTransform(ratio,0,0,ratio,0,0);}
    const color=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
    // Underwater-only swimwear, in koi order. Slightly brighter fabrics and
    // ivory waistbands remain readable through the depth-dependent water tint.
    const SWIM_SHORTS=[
      {name:'yellow',base:'#f2c343',trim:'#fff0bb',seam:'#bf8b29'},
      {name:'blue',base:'#4f9ee8',trim:'#dbeeff',seam:'#2966a9'},
      {name:'coral pink',base:'#eb83a1',trim:'#ffe4e8',seam:'#b34c72'},
      {name:'sea green',base:'#65c7a0',trim:'#dcf6e5',seam:'#31846b'},
      {name:'lilac',base:'#ad92e2',trim:'#f2e5ff',seam:'#7458b5'},
      {name:'orange',base:'#f29254',trim:'#ffe8c4',seam:'#bb582d'}
    ].map(v=>({name:v.name,base:color(v.base),trim:color(v.trim),seam:color(v.seam)}));
    function render3D(){
      const palette=currentPalette(),fog=palette.fog;
      const tint=(color,light,z)=>{const f=clamp((z-4)/23,0,.78);return rgb(mix(color.map(v=>v*light),fog,f).map(v=>clamp(v,0,255)));};
      const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,rgb(palette.diveTop));bg.addColorStop(.33,rgb(palette.diveMid));bg.addColorStop(.78,rgb(palette.diveDeep));bg.addColorStop(1,rgb(palette.diveBottom));c.fillStyle=bg;c.fillRect(0,0,w,h);
      const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),distance=13.5, focal=Math.min(w*(w<650?1.22:.94),h*1.16);
      // Orbit camera looks inward toward the origin; positive depth is in front.
      function project(x,y,z){const xx=cy*x-sy*z, zz=sy*x+cy*z, yy=cp*y-sp*zz, depth=distance-(sp*y+cp*zz);if(depth<.45)return null;return {x:w*.5+xx*focal/depth,y:h*.50-yy*focal/depth,z:depth};}
      const faces=[];fishHits=[];let owner=null;
      function polygon(vertices,fill,light=1,alpha=1){const p=vertices.map(v=>project(...v));if(p.some(v=>!v))return;const depth=p.reduce((sum,v)=>sum+v.z,0)/p.length;faces.push({p,depth,fill:tint(fill,light,depth),alpha,owner});}
      // Soft moon shafts and a moving water ceiling, behind the mesh geometry.
      c.save();c.globalCompositeOperation='screen';for(let i=0;i<5;i++){const x=w*(.1+i*.2)+Math.sin(clock*.16+i)*w*.045;const g=c.createLinearGradient(x-16,0,x+w*.24,0);g.addColorStop(0,rgb(palette.ripple,0));g.addColorStop(.12,rgb(palette.ripple,.082));g.addColorStop(.5,rgb(palette.caustic,.043));g.addColorStop(1,rgb(palette.caustic,0));c.fillStyle=g;c.beginPath();c.moveTo(x-13,0);c.lineTo(x+19,0);c.lineTo(x+w*.24,h);c.lineTo(x+w*.06,h);c.closePath();c.fill();}c.restore();
      // The ceiling of the pond carries the same sinusoidal movement.
      for(let i=0;i<13;i++){
        const y=h*(.045+i*.016),phase=i*.43-clock*.48,len=w*(.52+.21*Math.sin(i*2.1)**2),cx=w*(.50+.12*Math.sin(i*1.7)),amp=2.5+1.1*Math.sin(i*.5);
        const g=c.createLinearGradient(cx-len*.5,y,cx+len*.5,y);
        g.addColorStop(0,rgb(palette.ripple,0));g.addColorStop(.45,rgb(palette.ripple,.13));g.addColorStop(1,rgb(palette.ripple,0));
        c.beginPath();
        for(let k=0;k<=28;k++){const u=k/28,x=cx+(u-.5)*len,yy=y+Math.sin(u*TAU*2.0+phase)*amp;if(k===0)c.moveTo(x,yy);else c.lineTo(x,yy);}
        c.strokeStyle=g;c.lineWidth=.85;c.stroke();
      }
      // Seabed tiles and swaying underwater reeds are spatial geometry as well.
      for(let x=-12;x<12;x+=2)for(let z=-12;z<12;z+=2){const shade=.78+.014*Math.sin(x*.66+z*.5);polygon([[x,-2.65,z],[x+2,-2.65,z],[x+2,-2.65,z+2],[x,-2.65,z+2]],palette.floor,shade);}
      for(const p of weeds){for(let j=0;j<3;j++){const a=p.phase+j*2.1,dx=Math.cos(a)*.23,dz=Math.sin(a)*.23,sway=Math.sin(clock*.45+a)*.18;polygon([[p.x-.055,-2.64,p.z],[p.x+.055,-2.64,p.z],[p.x+dx+sway,-2.64+p.h*(.7+j*.12),p.z+dz],[p.x+dx*.5,-2.64+p.h*.45,p.z+dz*.5]],[50,94,77],.74+j*.10,.9);}}
      // Rounded stones anchor the scene without a tiled or game-like floor.
      for(let i=0;i<9;i++){
        const a=i*2.39996,rr=3.3+(i%4)*1.65,x=Math.cos(a)*rr,z=Math.sin(a)*rr,s=.30+(i%3)*.17;
        const rv=(theta,phi)=>[x+s*Math.sin(theta)*Math.cos(phi),-2.63+s*.66*Math.cos(theta),z+s*.78*Math.sin(theta)*Math.sin(phi)];
        for(let k=0;k<5;k++)for(let j=0;j<12;j++){const t=k*Math.PI/10,t2=(k+1)*Math.PI/10,q=j*TAU/12,q2=(j+1)*TAU/12;polygon([rv(t,q),rv(t2,q),rv(t2,q2),rv(t,q2)],palette.rock,.66+.29*Math.cos((t+t2)/2)+.06*Math.sin(q+yaw));}
      }
      // Same six koi, using their surface positions and headings, as continuous
      // tapered 3D body meshes. Tail deflection increases smoothly toward rear.
      for(const f of fish){
        owner=f;
        const spec=FISH_SPECS[f.i],sz=1.55*spec.size,[fx,fy0,fz]=fishPosition(f);
        const attention=gazeWeight(),g=(f.legAmount||0)*(1-attention),fy=fy0+g*.045*Math.sin((f.runPhase||0)*2);
        const swimYaw=Math.atan2(Math.sin(f.heading)*8.8/H,Math.cos(f.heading)*11.5/W);
        // Invert the orbit camera's rotation to locate its actual world position.
        const lookX=distance*cp*sy-fx,lookY=distance*sp-fy,lookZ=distance*cp*cy-fz;
        const lookYaw=Math.atan2(lookZ,lookX),lookPitch=Math.atan2(lookY,Math.hypot(lookX,lookZ));
        const a=swimYaw+angleDiff(swimYaw,lookYaw)*attention,tilt=lookPitch*attention;
        const ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(tilt),st=Math.sin(tilt);
        const bend=x=>Math.pow(clamp((.16-x)/.9,0,1),2)*.095*Math.sin(f.phase-x*3)*(1-.85*attention);
        const world=(x,y,z)=>{const xx=(x*ct-y*st)*sz,yy=(x*st+y*ct)*sz,zz=(z+bend(x))*sz;return [fx+xx*ca-zz*sa,fy+yy,fz+xx*sa+zz*ca];};
        const base=color(spec.base),mark=color(spec.mark),light=color(spec.light),dark=color(spec.dark);
        const center=project(fx,fy,fz),head=project(...world(.44,0,0)),tail=project(...world(-.75,0,0));
        if(center&&head&&tail)fishHits.push({f,center,head,tail,r:clamp(focal*sz*.15/center.z+8,12,34)});
        // Articulated legs and the two loose fabric shorts legs share the same
        // hip, knee and stride. Even while swimming, the empty cuffs stay visible.
        const shorts=SWIM_SHORTS[f.i%SWIM_SHORTS.length];
        const showShorts = g > .05;
        function tube(p,q,r1,r2,mat,shadeBase=.78,sides=12){
          const delta=q.map((v,i)=>v-p[i]),len=Math.hypot(...delta)||1;
          const n=delta.map(v=>v/len),ref=Math.abs(n[1])>.9?[1,0,0]:[0,1,0];
          let u=[n[1]*ref[2]-n[2]*ref[1],n[2]*ref[0]-n[0]*ref[2],n[0]*ref[1]-n[1]*ref[0]];
          const ul=Math.hypot(...u)||1;u=u.map(v=>v/ul);
          const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
          const ring=(p,r,t)=>p.map((val,i)=>val+r*(u[i]*Math.cos(t)+v[i]*Math.sin(t)));
          for(let k=0;k<sides;k++){
            const t=k*TAU/sides,t2=(k+1)*TAU/sides;
            polygon([world(...ring(p,r1,t)),world(...ring(q,r2,t)),world(...ring(q,r2,t2)),world(...ring(p,r1,t2))],mat,shadeBase+.20*Math.max(0,Math.cos(t)));
          }
          return ring;
        }
        const legColor=mix(base,dark,.16);
        for(const side of [-1,1]){
          const phase=(f.runPhase||0)+(side===1?Math.PI:0),swing=Math.sin(phase),lift=Math.max(0,Math.cos(phase));
          const hip=[-.035,-.075,side*.068],knee=[-.04+.15*g*swing,-.08-.21*g,side*(.065+.045*g)],foot=[-.13+.28*g*swing,-.08-(.39-.10*lift)*g,side*(.065+.065*g)];
          if(g>.005){
            // Bare shins and feet keep the original running animation.
            tube(hip,knee,.043*g,.032*g,legColor,.78,8);
            tube(knee,foot,.032*g,.024*g,legColor,.78,8);
            tube(foot,[foot[0]+.14*g,foot[1]-.012*g,foot[2]],.033*g,.023*g,legColor,.78,8);
          }
          // Wide hems hang just under the body. When legs extend, the shorts
          // follow the upper thighs instead of sliding over the fish's skin.
          if (!showShorts) continue;
           const start=[hip[0],hip[1],hip[2]];
          const cuff=[lerp(hip[0],knee[0],.64),lerp(hip[1],knee[1],.64)-.084*(1-g),lerp(hip[2],knee[2],.64)+side*.028*(1-g)];
          const trimStart=start.map((v,i)=>lerp(v,cuff[i],.80));
          tube(start,trimStart,.068,.069,shorts.base,.76,12);
          const hemRing=tube(trimStart,cuff,.069,.071,shorts.trim,.83,12);
          // An annular inner rim gives each cuff a real opening rather than a
          // solid block, with a darker fabric lining while no legs are visible.
          for(let k=0;k<12;k++){
            const t=k*TAU/12,t2=(k+1)*TAU/12;
            polygon([world(...hemRing(cuff,.071,t)),world(...hemRing(cuff,.052,t)),world(...hemRing(cuff,.052,t2)),world(...hemRing(cuff,.071,t2))],shorts.seam,.73);
          }
        }
        // The shorts wrap a continuous section of the fish mesh, with a
        // slightly fuller fabric silhouette, a contrasting waistband, and seams.
        const rings=24,sides=20,mesh=[];
        for(let i=0;i<=rings;i++){
          const x=-.48+i*.96/rings,t=i/rings,r=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.62)*(.65+.48*t);
           const clothed=showShorts&&x>=-.321&&x<=.081;
           const puff=clothed?1.10+.045*Math.sin(Math.PI*clamp((x+.32)/.40,0,1)):1;
          const row=[];
          for(let j=0;j<sides;j++){
            const q=j*TAU/sides,belly=clothed?1+.065*Math.max(0,-Math.cos(q)):1;
            row.push(world(x,Math.cos(q)*r*.145*puff*belly,Math.sin(q)*r*.112*puff));
          }
          mesh.push(row);
        }
        for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
          const k=(j+1)%sides,x=-.48+(i+.5)*.96/rings,q=(j+.5)*TAU/sides;
          const shade=.64+.32*Math.max(0,Math.cos(q))+.08*Math.max(0,Math.sin(q+yaw));
          let fabric;
          if(showShorts&&x>=-.32&&x<=.08){
            // One pale waistband toward the head, a narrow darker rear seam,
            // and tiny folds along the sides of the shorts.
            if(x>.039)fabric=shorts.trim;
            else if(x<-.279)fabric=mix(shorts.base,shorts.seam,.55);
            else{
              const fold=.08+.09*(.5+.5*Math.cos(q*4+x*22));
              fabric=mix(shorts.base,shorts.seam,fold);
            }
          }else{
            const patch=spec.guide?0:Math.sin(x*17+f.i*2+Math.sin(q*2)*1.7)+.38*Math.sin(q*3+x*8);
            fabric=mix(mix(base,light,Math.max(0,Math.cos(q))*.32),mark,spec.guide?0:ease((patch-.48)/.46)*.82);
          }
          polygon([mesh[i][j],mesh[i+1][j],mesh[i+1][k],mesh[i][k]],fabric,shade);
        }
        // Two ivory drawstring ends sit on the sides of the waistband, small
        // enough to retain the refined appearance of the underwater scene.
        if(showShorts) for(const side of [-1,1]){
          const z=side*.126;
          polygon([world(.058,-.012,z),world(.058,-.022,z),world(.021,-.058,z),world(.013,-.052,z)],shorts.trim,.91);
          polygon([world(.058,-.012,z),world(.067,-.020,z),world(.038,-.070,z),world(.030,-.066,z)],shorts.trim,.91);
        }
        // Forked tail, dorsal fin and paired pectoral fins, oriented in 3D.
        polygon([world(-.42,0,0),world(-.77,.20,.025),world(-.65,0,0),world(-.77,-.20,-.025)],mix(base,light,.42),.82,.88);
        polygon([world(.12,.10,0),world(-.12,.24,0),world(-.31,.08,0)],mix(base,dark,.22),.94,.88);
        for(const side of [-1,1])polygon([world(.17,-.04,.07*side),world(-.10,-.105,.31*side),world(-.16,-.045,.10*side)],mix(base,light,.35),.9,.77);
        // Tiny dark eyes, rendered as small surface polygons rather than billboards.
        for(const side of [-1,1])polygon([world(.36,.035,.066*side),world(.39,.035,.059*side),world(.385,.006,.064*side),world(.355,.006,.071*side)],[21,32,34],.9);
      }
      owner=null;
      // Clear, rising bubbles with refractive rims, sorted at their actual depths.
      for(const b of bubbles){const pos=project(b.x,b.y,b.z);if(pos){const r=clamp(focal*b.r*(1+b.age*.08)/pos.z,1.5,20);faces.push({p:null,bubble:true,depth:pos.z,x:pos.x,y:pos.y,r,alpha:clamp(b.age*5,0,1)*clamp((b.life-b.age)*2,0,1)*.85});}}
      // Floating dust at different depths.
      for(const p of points){const y=((p.y+2+clock*.09)%5+5)%5-2;const pos=project(p.x+Math.sin(clock*.2+p.phase)*.12,y,p.z);if(pos)faces.push({p:null,depth:pos.z,x:pos.x,y:pos.y,r:clamp(focal*p.r/pos.z,.65,3.3),fill:'rgba(183,221,213,.30)',alpha:1});}
      faces.sort((a,b)=>b.depth-a.depth);
      hitFaces=faces.filter(face=>face.owner&&face.p);
      for(const face of faces){if(face.bubble){c.globalAlpha=1;drawBubble(face.x,face.y,face.r,face.alpha);continue;}c.globalAlpha=face.alpha;c.fillStyle=face.fill;c.beginPath();if(face.p){c.moveTo(face.p[0].x,face.p[0].y);for(let i=1;i<face.p.length;i++)c.lineTo(face.p[i].x,face.p[i].y);c.closePath();c.fill();if(face.alpha===1){c.strokeStyle=face.fill;c.lineWidth=.45;c.stroke();}}else{c.arc(face.x,face.y,face.r,0,TAU);c.fill();}}
      c.globalAlpha=1;const vignette=c.createRadialGradient(w*.5,h*.40,Math.min(w,h)*.2,w*.5,h*.5,Math.max(w,h)*.78);vignette.addColorStop(0,'#06182400');vignette.addColorStop(1,'#03101a99');c.fillStyle=vignette;c.fillRect(0,0,w,h);drawGoggles();
    }
    function animate(now){frame=0;if(!active||divePaused||document.hidden)return;const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;clock+=dt;if(paused){time+=dt;updateFloating(dt);for(const f of fish)f.update(dt);}updateBubbles(dt);render3D();frame=requestAnimationFrame(animate);}
    function sync(){if(divePaused)settleTheme();if(divePaused||document.hidden)clearTap();if(frame)cancelAnimationFrame(frame);frame=0;previous=0;pauseBtn.textContent=divePaused?'Resume':'Pause';pauseBtn.setAttribute('aria-pressed',String(divePaused));if(active&&!document.hidden){render3D();if(!divePaused)frame=requestAnimationFrame(animate);}}
    function open(){if(active||!c)return;focusBefore=document.activeElement;bodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';pointer.inside=false;active=true;divePaused=mq.matches||paused;syncEntry();modal.showModal();fit();bubbles=[];breathClock=.20;for(let i=0;i<12;i++)bubble(rand(-5,5),rand(-2,2),rand(-4,4),rand(.035,.085));back.focus();sync();}
    function cleanup(){if(!active)return;clearTap();gazeStart=-Infinity;active=false;syncEntry();if(frame)cancelAnimationFrame(frame);frame=0;drag=null;document.body.style.overflow=bodyOverflow;if(paused)settleTheme();if(!document.hidden)render(0);focusBefore?.focus({preventScroll:true});}
    const themeSelect=modal.querySelector('select[data-pond-theme]');themeSelect.value=themeId;themeSelect.addEventListener('change',()=>setPondTheme(themeSelect.value));
    entry.addEventListener('click',open);back.addEventListener('click',()=>modal.close());modal.addEventListener('close',cleanup);
    pauseBtn.addEventListener('click',()=>{divePaused=!divePaused;sync();});mq.addEventListener('change',e=>{if(active){divePaused=e.matches;sync();}});
    function turn(dx,dy=0){yaw+=dx;pitch=clamp(pitch+dy,-.42,.55);if(active)render3D();}
    modal.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>turn(Number(b.dataset.turn)*.24)));
    modal.addEventListener('keydown',e=>{if(e.target.closest('select'))return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();turn(e.key==='ArrowLeft'?-.13:e.key==='ArrowRight'?.13:0,e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0);}});
    function contains(p,x,y){let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
    function pickFish(x,y){
      // Check actual projected polygons from closest to farthest, then allow a
      // small touch-friendly radius around the projected body axis.
      for(let i=hitFaces.length-1;i>=0;i--){const f=hitFaces[i];if(contains(f.p,x,y))return f.owner;}
      const candidates=[];
      for(const hit of fishHits){const a=hit.head,b=hit.tail,dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1),d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);if(d<hit.r)candidates.push({...hit,d});}
      candidates.sort((a,b)=>a.d-b.d||a.center.z-b.center.z);return candidates[0]?.f;
    }
    function scareFish(f){
      if(!active||divePaused||document.hidden||!f||f.state==='running')return;
      gazeStart=-Infinity;
      f.startRun(f.x,f.y);
      // Prefer a direction away from the viewer, then let existing wall steering
      // and separation guide the koi naturally through the shared pond.
      const away=Math.atan2(-Math.cos(yaw)*H/8.8,-Math.sin(yaw)*W/11.5);
      f.runHeading=f.heading+clamp(angleDiff(f.heading,away),-1.25,1.25);
      const [x,y,z]=fishPosition(f);for(let i=0;i<9;i++)bubble(x+rand(-.22,.22),y+rand(-.18,.12),z+rand(-.22,.22),rand(.045,.11));
    }
    // Delay a single tap briefly: a double tap must not also startle a fish.
    // Capture the fish at the first tap, not at the delayed callback.
    function handleTap(e){
      if(divePaused||document.hidden)return;
      const now=performance.now(),x=e.clientX,y=e.clientY;
      if(pendingTap){
        const prev=pendingTap;
        if(now-prev.time<=SETTINGS.diveDoubleTapMs&&Math.hypot(x-prev.x,y-prev.y)<=44){clearTap();attractGaze();return;}
        clearTap();scareFish(prev.f);
      }
      const rect=cv.getBoundingClientRect(),f=pickFish((x-rect.left)*w/rect.width,(y-rect.top)*h/rect.height);
      const tap={x,y,time:now,f,timer:0};
      tap.timer=setTimeout(()=>{if(pendingTap===tap){pendingTap=null;scareFish(tap.f);}},SETTINGS.diveDoubleTapMs);
      pendingTap=tap;
    }
    cv.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};cv.setPointerCapture(e.pointerId);});
    cv.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>7)drag.moved=true;if(drag.moved)turn((drag.x-e.clientX)*.005,(e.clientY-drag.y)*.004);drag.x=e.clientX;drag.y=e.clientY;});
    cv.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const tapped=!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<=7;drag=null;if(tapped)handleTap(e);});
    for(const type of ['pointercancel','lostpointercapture'])cv.addEventListener(type,()=>{drag=null;});
    window.addEventListener('resize',()=>{if(active){fit();render3D();}});document.addEventListener('visibilitychange',sync);
    function syncEntry(){
      entry.dataset.paused=String(paused||document.hidden||active||entry.hidden||mq.matches);
      const p=themeTo;
      entry.style.setProperty('--bubble-edge',rgb(p.ripple,.68));
      entry.style.setProperty('--bubble-glint',rgb(p.reflection,.90));
      entry.style.setProperty('--bubble-mid',rgb(p.ripple,.21));
      entry.style.setProperty('--bubble-dark',rgb(p.mid,.40));
      entry.style.setProperty('--bubble-inner',rgb(p.reflection,.25));
    }
    function visibility(){const hero=document.getElementById('home');entry.hidden=!!hero&&hero.getBoundingClientRect().bottom<innerHeight*.55;syncEntry();}
    window.addEventListener('scroll',visibility,{passive:true});visibility();
    return {get active(){return active;},get frozen(){return active&&divePaused;},get gazing(){return active&&clock-gazeStart<gazeDuration;},syncEntry,refreshTheme(){if(active&&!document.hidden)render3D();}};
  })();
  if(ctx){
    mountThemeControl();resize();updateMotion();let resizeFrame=0;window.addEventListener('resize',()=>{if(resizeFrame)cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();});},{passive:true});
    motionButton.addEventListener('click',()=>{paused=!paused;updateMotion();});mq.addEventListener('change',e=>{paused=e.matches;updateMotion();});
    document.addEventListener('visibilitychange',()=>{pointer.inside=false;pointer.age=Infinity;updateMotion();});
    function input(e){
      if(paused||dive.active)return;
      if(e.target.closest('.pond-control-group')){pointer.inside=false;return;}
      if(e.target.closest('a,button,nav,input,textarea,select'))return;
      pointer.x=e.clientX;pointer.y=e.clientY;pointer.age=0;pointer.inside=true;
    }
    // Hold open-water clicks briefly to distinguish a single click from feeding.
    // Neither pointer movement nor the double-click action produces a click ring.
    const pendingRipples=new Set();
    let recentFeed=null;
    function cancelClickRipples(x,y){
      for(const pending of pendingRipples){
        if(x===undefined||Math.hypot(x-pending.x,y-pending.y)<44){
          clearTimeout(pending.timer);pendingRipples.delete(pending);
        }
      }
    }
    function queueClickRipple(x,y){
      if(recentFeed&&performance.now()-recentFeed.at<480&&Math.hypot(x-recentFeed.x,y-recentFeed.y)<44)return;
      const pending={x,y,timer:0};
      pending.timer=setTimeout(()=>{
        pendingRipples.delete(pending);
        if(!paused&&!dive.active&&!document.hidden)addRipple(x,y,1.0);
      },SETTINGS.singleClickDelayMs);
      pendingRipples.add(pending);
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelClickRipples();});
    motionButton.addEventListener('click',()=>{if(paused)cancelClickRipples();});
    // Use click (also emitted by a mobile tap) so scrolling does not trigger a plant.
    // Actual foreground links, buttons, text and content panels always take priority.
    const protectedTarget=e=>e.target.closest('a,button,nav,input,textarea,select,label,.panel,.site-header,.site-footer,h1,h2,h3,p,.eyebrow,.hero-meta,.section-heading,.pond-note,.pond-control-group');
    window.addEventListener('click',e=>{
      if(paused||dive.active||document.hidden||e.button!==0||protectedTarget(e))return;
      if(window.getSelection()?.toString())return;
      if(e.detail>1)cancelClickRipples(e.clientX,e.clientY);
      const x=e.clientX,y=e.clientY;
      const directFly=fireflyAt(x,y,12),nearbyFly=directFly||fireflyAt(x,y);
      // A direct firefly hit wins. The enlarged outer target never steals
      // a click on an actual lotus, lily pad, or koi.
      if(directFly){burstFirefly(directFly,x,y);return;}
      const plant=plantAt(x,y);
      if(plant){touchPlant(plant,x,y);return;}
      const onHeroCopy=e.target.closest('.hero-copy');
      const selected=onHeroCopy?null:[...fish].sort((a,b)=>a.depth-b.depth).find(f=>f.hitTest(x,y));
      if(selected){selected.startRun(x,y);return;}
      if(nearbyFly){burstFirefly(nearbyFly,x,y);return;}
      if(onHeroCopy||recentFireflyTap(x,y))return;
      if(e.detail<=1||e.detail===undefined)queueClickRipple(x,y);
    },{passive:true});
    // Double-click open water; double-tap support uses touch pointer events.
    const openWater=e=>!paused&&!dive.active&&!document.hidden&&!protectedTarget(e)&&!e.target.closest('.hero-copy')&&!plantAt(e.clientX,e.clientY)&&!fireflyAt(e.clientX,e.clientY)&&!recentFireflyTap(e.clientX,e.clientY)&&!fish.some(f=>f.hitTest(e.clientX,e.clientY))&&!window.getSelection()?.toString();
    let lastTouch=null,touchStart=null,lastFeed=-10;
    function feedAt(e){cancelClickRipples(e.clientX,e.clientY);if(!openWater(e)||time-lastFeed<.30)return false;dropFood(e.clientX,e.clientY);lastFeed=time;recentFeed={x:e.clientX,y:e.clientY,at:performance.now()};return true;}
    window.addEventListener('dblclick',e=>{if(e.button===0)feedAt(e);},{passive:true});
    window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touchStart={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()};},{passive:true});
    window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'||!touchStart||touchStart.id!==e.pointerId)return;const start=touchStart;touchStart=null;const now=performance.now();if(now-start.t>400||Math.hypot(e.clientX-start.x,e.clientY-start.y)>14||!openWater(e)){lastTouch=null;return;}if(lastTouch&&now-lastTouch.t<380&&Math.hypot(e.clientX-lastTouch.x,e.clientY-lastTouch.y)<32){feedAt(e);lastTouch=null;}else lastTouch={x:e.clientX,y:e.clientY,t:now};},{passive:true});
    window.addEventListener('pointercancel',()=>{touchStart=null;lastTouch=null;},{passive:true});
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
