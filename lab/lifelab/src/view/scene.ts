import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Simulation,formatTime} from '../engine/simulation.ts';
import {RESOURCES} from '../engine/world.ts';
const mat=(color:number,roughness=.65,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const sphere=new T.SphereGeometry(1,24,16);
function oval(p:T.Object3D,m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number){const o=new T.Mesh(sphere,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function box(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.1){const o=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function cyl(p:T.Object3D,m:T.Material,x:number,y:number,z:number,rt:number,rb:number,h:number){const o=new T.Mesh(new T.CylinderGeometry(rt,rb,h,64),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
function group(p:T.Object3D,x=0,y=0,z=0){const o=new T.Group();o.position.set(x,y,z);p.add(o);return o;}
export interface HabitatView{is3D:boolean;render(sim:Simulation,dt:number,paused:boolean):void;resetCamera():void;setFollow(on:boolean):void}
export class SceneView implements HabitatView{
  is3D=true;private scene=new T.Scene();private camera=new T.PerspectiveCamera(36,1,.1,100);private renderer:T.WebGLRenderer;private controls:OrbitControls;
  private root:T.Group;private body:T.Group;private head:T.Group;private tail:T.Group;private legs:T.Group[]=[];private eyes:T.Mesh[]=[];private ears:T.Group[]=[];
  private food:T.Mesh[]=[];private water:T.Mesh;private light:T.DirectionalLight;private hemi:T.HemisphereLight;private marker:T.Mesh;private t=0;private gait=0;private started=false;private follow=false;
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private mount:HTMLElement,onPet:()=>void){
    this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.35;
    this.renderer.domElement.setAttribute('aria-label','Interactive 3D garden with robotic companion');this.renderer.domElement.setAttribute('role','img');this.mount.append(this.renderer.domElement);
    this.scene.background=new T.Color(0x0b2237);this.scene.fog=new T.FogExp2(0x0b2237,.018);
    this.hemi=new T.HemisphereLight(0xbadcf7,0x59694a,2.5);this.scene.add(this.hemi);
    this.light=new T.DirectionalLight(0xffe5be,3);this.light.position.set(-5,10,8);this.light.castShadow=true;this.light.shadow.mapSize.set(1024,1024);Object.assign(this.light.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:30});this.light.shadow.normalBias=.035;this.scene.add(this.light);
    const fill=new T.DirectionalLight(0x98cced,1.1);fill.position.set(6,6,-6);this.scene.add(fill);
    cyl(this.scene,mat(0x354f4f),0,-.48,0,6.43,5.85,.65);cyl(this.scene,mat(0x496b61),0,-.16,0,6.48,6.43,.25);cyl(this.scene,mat(0x577e69),0,-.035,0,6.35,6.48,.12);
    const pond=group(this.scene,3.25,0,-.3);
    cyl(pond,mat(0x8aa59a),0,.025,0,1.58,1.63,.10).scale.z=.95;
    cyl(pond,new T.MeshPhysicalMaterial({color:0x275c75,roughness:.18,metalness:.28,clearcoat:1}),0,.082,0,1.47,1.47,.035).scale.z=.95;
    const leaf=mat(0x315c4b),pink=mat(0xe5b9b8,.45);
    for(const [x,z,r] of [[-.6,.5,.35],[.58,-.32,.28],[.6,.59,.24]])cyl(pond,leaf,x,.112,z,r,r,.025).scale.z=.85;
    for(let i=0;i<9;i++){const a=i*Math.PI*2/9;oval(pond,pink,-.6+Math.cos(a)*.14,.18,.5+Math.sin(a)*.14,.095,.061,.19).rotation.y=-a+Math.PI/2;}oval(pond,mat(0xe6cf83),-.6,.2,.5,.08,.04,.08);
    const tree=group(this.scene,-3.6,0,-3.55),wood=mat(0x72594b),foliage=[mat(0x3e7662),mat(0x668d71),mat(0x83a185)];
    cyl(tree,wood,0,.83,0,.13,.28,1.7);
    for(const [i,x,y,z] of [[0,0,2.05,0],[1,-.55,1.7,.24],[2,.56,1.9,-.2],[0,.1,2.45,.12],[2,.18,1.66,.56]])oval(tree,foliage[i],x,y,z,.83,.65,.76);
    const rock=mat(0x617a7d);
    for(const [x,z,s] of [[3.45,-3.45,.55],[3.84,-3.14,.3],[3.0,-3.24,.28]])oval(this.scene,rock,x,s*.55,z,s,s*.55,s*.8).rotation.y=x;
    for(let i=0;i<6;i++)oval(this.scene,foliage[i%3],-4.6+Math.cos(i*1.05)*.28,.26,-.3+Math.sin(i*1.05)*.25,.35,.28,.34);
    const shelter=group(this.scene,-4.36,0,2.55);box(shelter,mat(0x294d5a),0,.28,0,.80,.55,.83);box(shelter,mat(0x90ab9f),0,.62,0,.94,.19,.96,.09);box(shelter,mat(0x223c45),.41,.28,0,.06,.35,.55,.02);
    const bed=RESOURCES.sleep;box(this.scene,mat(0xc6b38b),bed.x,.055,bed.z,1.25,.12,1.45,.09);box(this.scene,mat(0x839e90),bed.x,.13,bed.z,1.13,.12,1.33,.08);
    const lamp=group(this.scene,1.15,0,-4.65);cyl(lamp,rock,0,.06,0,.34,.34,.12);cyl(lamp,rock,0,.35,0,.10,.15,.6);box(lamp,mat(0xf0cc8d),0,.79,0,.28,.31,.28,.04);box(lamp,rock,0,1.02,0,.44,.13,.44,.04);
    const lampLight=new T.PointLight(0xffc478,1.9,3,2);lampLight.position.set(0,.84,0);lamp.add(lampLight);
    for(let i=0;i<36;i++){const a=i*2.399963,r=5.86+.24*Math.sin(i*13.1),x=Math.cos(a)*r,z=Math.sin(a)*r;for(let j=0;j<3;j++)oval(this.scene,foliage[(i+j)%3],x+j*.05,.12,z,.045,.13+.05*j,.035).rotation.z=.35*(j-1);if(i%5===0)oval(this.scene,pink,x,.25,z,.07,.065,.07);}
    const bowl=mat(0xd0bd91,.37,.3),inner=mat(0x284b5a);
    for(const key of ['eat','drink'] as const){const p=RESOURCES[key],g=group(this.scene,p.x,0,p.z-.42);cyl(g,bowl,0,.095,0,.36,.27,.18);cyl(g,inner,0,.19,0,.30,.30,.04);if(key==='eat')for(let i=0;i<11;i++){const a=i*2.4,rr=.23*Math.sqrt((i+.5)/11);this.food.push(oval(g,mat(0xb7895a),Math.cos(a)*rr,.24,Math.sin(a)*rr,.066,.044,.06));}}
    const wp=RESOURCES.drink;this.water=cyl(this.scene,mat(0x559cbd,.18,.22),wp.x,.22,wp.z-.42,.28,.28,.04);
    const toy=RESOURCES.play;oval(this.scene,mat(0xcbab69,.42),toy.x+.35,.23,toy.z+.35,.23,.23,.23);const stripe=new T.Mesh(new T.TorusGeometry(.228,.018,8,32),mat(0xede4ce));stripe.position.set(toy.x+.35,.23,toy.z+.35);stripe.rotation.x=Math.PI/2;this.scene.add(stripe);
    this.marker=new T.Mesh(new T.RingGeometry(.33,.365,48),new T.MeshBasicMaterial({color:0xe8c58a,transparent:true,opacity:.47,side:T.DoubleSide,depthWrite:false}));this.marker.rotation.x=-Math.PI/2;this.marker.position.y=.045;this.scene.add(this.marker);
    const shell=mat(0xe9e3d2,.37,.15),dark=mat(0x17334a,.48,.25),brass=mat(0xc8aa73,.36,.52),rubber=mat(0x293f4a,.85);
    const glass=new T.MeshPhysicalMaterial({color:0x102d45,metalness:.45,roughness:.17,clearcoat:1}),glow=new T.MeshStandardMaterial({color:0x9de5e2,emissive:0x54bdc2,emissiveIntensity:.65});
    this.root=group(this.scene);this.body=group(this.root,0,.58,0);
    oval(this.body,shell,0,0,0,.46,.36,.64);oval(this.body,dark,0,-.13,0,.36,.23,.53);box(this.body,brass,0,.3,-.1,.31,.08,.35,.045);box(this.body,dark,0,.32,-.1,.19,.032,.20,.025);
    this.head=group(this.body,0,.38,.43);oval(this.head,shell,0,0,0,.47,.42,.41);oval(this.head,brass,0,.033,.254,.411,.286,.203);oval(this.head,glass,0,.035,.279,.384,.259,.202);
    for(const x of [-.156,.156])this.eyes.push(oval(this.head,glow,x,.078,.452,.065,.085,.023));
    oval(this.head,shell,0,-.205,.338,.24,.15,.185);oval(this.head,dark,0,-.166,.499,.087,.058,.057);
    for(const side of [-1,1]){const ear=group(this.head,side*.415,.20,-.055);ear.rotation.z=-side*.22;this.ears.push(ear);oval(ear,brass,0,0,0,.115,.13,.14);oval(ear,dark,side*.035,-.138,0,.12,.24,.17);oval(ear,shell,side*.063,-.137,.025,.105,.206,.15);}
    this.tail=group(this.body,0,.05,-.55);oval(this.tail,dark,0,.12,-.19,.083,.11,.24).rotation.x=.55;oval(this.tail,brass,0,.24,-.34,.1,.105,.11);
    for(const z of [.34,-.36])for(const side of [-1,1]){const l=group(this.body,side*.34,-.12,z);oval(l,brass,0,0,0,.14,.14,.14);box(l,shell,0,-.17,0,.19,.32,.23,.085);box(l,rubber,0,-.37,.051,.26,.15,.33,.07);box(l,shell,0,-.33,.065,.25,.14,.25,.06);this.legs.push(l);}
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.08;this.controls.maxPolarAngle=Math.PI*.46;this.controls.minDistance=3.4;this.controls.maxDistance=26;this.resetCamera();new ResizeObserver(()=>this.resize()).observe(mount);this.resize();
    let start:{x:number;y:number}|null=null;const ray=new T.Raycaster(),pointer=new T.Vector2();
    this.renderer.domElement.addEventListener('pointerdown',e=>{start={x:e.clientX,y:e.clientY};});
    this.renderer.domElement.addEventListener('pointerup',e=>{if(!start||Math.hypot(e.clientX-start.x,e.clientY-start.y)>7)return;const r=this.renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(pointer,this.camera);if(ray.intersectObject(this.root,true).length)onPet();start=null;});
  }
  private resize(){const w=this.mount.clientWidth,h=this.mount.clientHeight;if(w&&h){this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}}
  resetCamera(){this.follow=false;this.controls.target.set(0,.15,0);this.camera.position.set(9.8,12.5,14);this.controls.update();}
  setFollow(on:boolean){this.follow=on;if(on){this.controls.target.copy(this.root.position).y=.6;this.camera.position.copy(this.root.position).add(new T.Vector3(4.2,3.6,5.3));this.controls.update();}}
  render(sim:Simulation,dt:number,paused:boolean){
    const p=sim.pet,a=1-Math.exp(-dt*13),motion=!paused&&!this.reduced;
    if(!this.started){this.root.position.set(p.position.x,0,p.position.z);this.root.rotation.y=p.heading;this.started=true;}else{this.root.position.lerp(new T.Vector3(p.position.x,0,p.position.z),paused?1:a);const d=Math.atan2(Math.sin(p.heading-this.root.rotation.y),Math.cos(p.heading-this.root.rotation.y));this.root.rotation.y+=d*a;}
    if(motion)this.t+=dt;if(p.moving&&motion)this.gait+=dt*9;
    const rest=p.action==='sleep'&&p.phase==='perform',eat=(p.action==='eat'||p.action==='drink')&&p.phase==='perform',wave=p.moving&&motion?Math.sin(this.gait):0;
    this.body.position.y=T.MathUtils.lerp(this.body.position.y,rest ? .31 : .58+(p.moving&&motion?Math.abs(wave)*.035:0),a);
    this.legs.forEach((l,i)=>l.rotation.x=T.MathUtils.lerp(l.rotation.x,rest?(i<2?-.75:.87):wave*(i===0||i===3?1:-1)*.43,a));
    this.head.rotation.x=T.MathUtils.lerp(this.head.rotation.x,eat ? .53 : rest ? .16 : 0,a);this.head.rotation.z=motion&&!p.moving&&!rest?Math.sin(this.t*1.4)*.045:0;
    this.tail.rotation.y=motion&&!rest?Math.sin(this.t*(p.action==='play'?8:4))*.4:0;this.ears.forEach((e,i)=>e.rotation.x=motion?wave*.1*(i===0?-1:1):0);
    this.eyes.forEach(e=>e.scale.y=.085*(rest ? .09 : (motion&&this.t%5.7>5.53 ? .12 : 1)));
    this.food.forEach((b,i)=>b.visible=sim.food>i/11*100);this.water.scale.y=Math.max(.02,sim.water/100);
    this.marker.visible=!!p.target;if(p.target){this.marker.position.x=p.target.x;this.marker.position.z=p.target.z;}
    const {h,m}=formatTime(sim.elapsed),sun=Math.max(0,Math.sin(((h+m/60)-6)/12*Math.PI));this.light.intensity=.35+sun*2.6;this.hemi.intensity=1.2+sun*1.25;
    if(this.follow){const shift=this.root.position.clone();shift.y=.6;shift.sub(this.controls.target).multiplyScalar(a*.55);this.controls.target.add(shift);this.camera.position.add(shift);}this.controls.update();this.renderer.render(this.scene,this.camera);
  }
}
