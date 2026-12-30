import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
const scene = new T.Scene(), camera = new T.OrthographicCamera(-4,4,2.5,-2.5,.1,40);
camera.position.set(0,2.1,14);
camera.lookAt(0,.16,0);
scene.add(new T.HemisphereLight(0xfffaff,0xffddc2,1.68));
function lamp(x,y,z,color,power) {
  const light = new T.DirectionalLight(color,power);
  light.position.set(x,y,z);
  scene.add(light);
}
lamp(-4,7,5,0xfff6e0,2.16);
lamp(4,2,-4,0xfff9dd,2.8);
lamp(4,0,4,0xd6eaff,.52);
const pi=Math.PI, ink='#302330', cream='#fff9e9', green='#2a6545';
function group(parent,x=0,y=0,z=0) {
  const g=new T.Group(); parent.add(g); g.position.set(x,y,z); return g;
}
function part(parent,geo,color,x=0,y=0,z=0,roughness=.58) {
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness}));
  parent.add(mesh); mesh.position.set(x,y,z); return mesh;
}
const sphere=new T.SphereGeometry(1,40,28);
function oval(parent,color,x,y,z,w,h,d,r) {
  const m=part(parent,sphere,color,x,y,z,r);m.scale.set(w,h,d);return m;
}
function stroke(parent,color,pts,r) {
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  part(parent,new T.TubeGeometry(path,20,r,10,false),color);
  for(const p of [pts[0],pts.at(-1)])oval(parent,color,...p,r,r,r);
}
function shadow(x) {
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),fill=ctx.createRadialGradient(64,64,0,64,64,64);
  fill.addColorStop(0,'rgba(79,48,24,.32)');fill.addColorStop(.55,'rgba(79,48,24,.14)');fill.addColorStop(1,'rgba(79,48,24,0)');
  ctx.fillStyle=fill;ctx.fillRect(0,0,128,128);
  const m=new T.Mesh(new T.PlaneGeometry(3.2,.65),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false}));
  m.position.set(x,-1.63,-.35);scene.add(m);return m;
}
// Round a triangular rice parcel by tapering only its upper half.
function shell(parent,avo,color,z,scale) {
  const geo=new T.SphereGeometry(1,80,56),p=geo.attributes.position;
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i), widen=avo ? 1-.285*y : 1-.34*y;
    const v=avo ? y : Math.sign(y)*Math.pow(Math.abs(y),.83);
    p.setXYZ(i,p.getX(i)*widen*(avo?1.03:1.22),v*(avo?1.41:1.16),p.getZ(i)*(avo?.79:.88)*widen);
  }
  geo.computeVertexNormals();
  const m=part(parent,geo,color,0,avo?0:-.18,z);
  m.scale.set(...scale);return m;
}
function buddy(avo,x) {
  const base=group(scene,x), pose=group(base), body=group(pose), shade=shadow(x);
  const feet=[],arms=[],shoulders=[],eyes=[],joy=[],rest=[],stars=[],accent=avo?'#44884a':'#f57a42';
  const crown=group(body);
  if(avo) {
    shell(body,true,green,0,[1,1,1]);
    shell(body,true,'#a4ce50',.14,[.945,.95,1]);
    shell(body,true,'#e2ed88',.245,[.88,.91,.98]);
    oval(body,'#b7cc59',0,-.53,1.017,.573,.546,.125);
    oval(body,'#9c482c',0,-.52,1.056,.506,.487,.35,.4);
    oval(body,'#e39356',-.15,-.36,1.365,.093,.042,.022).rotation.z=.44;
    crown.position.set(0,1.31,0);
    stroke(crown,'#774325',[[0,0,0],[.02,.18,0],[.09,.32,0]],.068);
    oval(crown,'#4d9f45',-.215,.28,0,.345,.15,.13).rotation.z=-.44;
    oval(crown,'#79bf44',.305,.407,-.04,.367,.174,.13).rotation.z=.54;
    stroke(crown,'#b3dc57',[[.09,.28,.08],[.265,.4,.096],[.46,.5,.05]],.014);
  } else {
    shell(body,false,cream,0,[1,1,1]);
    const wrap=part(body,new RoundedBoxGeometry(1.07,.85,.36,6,.155),'#1b4541',0,-.902,.769);
    wrap.rotation.x=.28;
    for(let i=-2;i<=2;i++)oval(body,'#2c5750',i*.177,-.89,.967,.014,.231,.016).rotation.x=.28;
    // A small fried egg with a scalloped white and a sunny yolk.
    crown.position.set(-.16,.93,0);crown.rotation.z=.21;
    const egg=new T.SphereGeometry(1,64,32),p=egg.attributes.position;
    for(let i=0;i<p.count;i++) {
      const a=Math.atan2(p.getZ(i),p.getX(i)),f=1+.065*Math.sin(5*a)+.03*Math.cos(7*a);
      p.setXYZ(i,p.getX(i)*.79*f,p.getY(i)*.142,p.getZ(i)*.68*f);
    }
    egg.computeVertexNormals();part(crown,egg,'#fffdf6');
    oval(crown,'#ffad14',-.07,.118,.07,.395,.299,.37,.31);
    oval(crown,'#ffed9b',-.218,.309,.287,.067,.028,.035).rotation.z=.35;
    for(const s of [-1,1])for(const [u,v,a] of [[.43,.56,.6],[.6,.4,-.4],[.71,.24,.85]]) {
      const y=(v+.18)/1.16, t=Math.pow(y,1/.83), w=1-.34*t;
      const z=.88*w*Math.sqrt(Math.max(0,1-t*t-(u/(1.22*w))**2));
      oval(body,'#c59358',s*u,v,z+.012,.026,.072,.026).rotation.z=s*a;
    }
  }
  for(const s of [-1,1]) {
    const foot=group(pose,s*.49,-1.43,.09);feet.push(foot);
    oval(foot,accent,0,0,0,.31,.229,.418);
    oval(foot,avo?'#295a3d':'#ca4e2a',0,-.108,.015,.313,.123,.419);
    shoulders.push(oval(body,avo?green:cream,0,0,0,.176,.174,.39));
    const arm=group(body,s*(avo?1:1.20),-.46,0);arms.push(arm);
    oval(arm,avo?green:cream,s*.18,-.157,.04,.20,.396,.234).rotation.z=s*.69;
    const ex=avo?.359:.421,ey=avo?.38:.045,ez=avo?.862:.773;
    const eye=group(body,s*ex,ey,ez);eyes.push(eye);
    oval(eye,ink,0,0,0,.12,.166,.091,.24);
    oval(eye,'#ffffff',-.034,.056,.079,.036,.039,.02);
    const happy=group(body,s*ex,ey,ez+.033);joy.push(happy);
    stroke(happy,ink,[[-.128,-.02,s*.041],[0,.069,.015],[.128,-.02,-s*.041]],.037);
    const lid=group(body,s*ex,ey,ez+.047);rest.push(lid);
    stroke(lid,ink,[[-.122,.032,s*.052],[0,-.045,.02],[.122,.032,-s*.052]],.032);
    const blush=oval(body,avo?'#ff9269':'#ff9987',s*(ex+.194),ey-.18,avo?.855:.763,.151,.076,.039);
    blush.rotation.y=s*.49;
  }
  const smile=group(body,0,avo?.249:-.083,avo?.977:.857);
  stroke(smile,ink,[[-.119,.02,0],[0,-.062,.026],[.119,.02,0]],.032);
  const laugh=group(body,0,avo?.22:-.117,avo?.994:.895);
  oval(laugh,ink,0,0,0,.141,.136,.064);
  oval(laugh,'#ff8078',0,-.061,.05,.087,.055,.029);
  const sigh=oval(body,ink,0,avo?.21:-.118,avo?1.01:.897,.071,.088,.049);
  const cloud=group(body);
  for(const [x,y,r] of [[0,0,.08],[.114,.043,.126],[.234,-.011,.094]]){
    oval(cloud,'#a3d9ff',avo?-x:x,y,0,r,r,r);
  }
  const halo=part(base,new T.TorusGeometry(1.28,.036,10,80),'#2984df',0,-1.657,0);
  halo.rotation.x=pi/2;
  for(let k=0;k<4;k++){
    const star=group(base);
    for(const a of [0,pi/2])oval(star,k%2?'#ffac21':accent,0,0,0,.04,.16,.04).rotation.z=a;
    stars.push(star);
  }
  return {base,pose,body,rest,stars,sigh,cloud,halo,feet,arms,shoulders,eyes,joy,shade,crown,smile,laugh,avo,angle:0,tilt:avo?-.115:.115};
}
const pair=[buddy(false,-1.845),buddy(true,1.845)];
function resize(){
  const {clientWidth:w,clientHeight:h}=canvas;
  renderer.setPixelRatio(Math.min(2,devicePixelRatio)); renderer.setSize(w,h,false);
  const k=Math.max(4.02,2.42*w/h);
  camera.left=-k;camera.right=k;camera.top=k*h/w;camera.bottom=-camera.top;camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);resize();
let drag,prev,distance;
canvas.onpointerdown=e=>{drag=pair[Number(e.clientX>canvas.getBoundingClientRect().left+canvas.clientWidth/2)];distance=0;prev=e.clientX;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(drag){distance+=Math.abs(e.clientX-prev);drag.angle+=(e.clientX-prev)*.014;prev=e.clientX}};
canvas.onpointerup=()=>{if(drag&&distance<6)drag.wave=clock};
canvas.onlostpointercapture=()=>{drag=null};
const slider=document.querySelector('input'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const goal=2000, status=document.querySelector('#status');
let mode,clock=0,started=0,previous,full=0,cheer=0;
function update(){
  const kcal=Number(slider.value),delta=kcal-goal;
  const next=delta>0?'over':delta===0?'met':'active';
  if(mode!==next){mode=next;started=clock;pair.forEach(m=>m.wave=undefined)}
  document.body.dataset.mode=mode;
  document.querySelector('output').textContent=kcal.toLocaleString('en-US')+' / 2,000 kcal';
  status.textContent=delta===0?'Goal met!':Math.abs(delta).toLocaleString('en-US')+(delta>0?' kcal over goal':' kcal left');
  document.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
}
slider.oninput=update;
document.querySelectorAll('button').forEach(b=>b.onclick=()=>{slider.value=b.dataset.v;update()});update();

const {sin,cos,abs,max,min}=Math;
function windowed(time,duration){
  return T.MathUtils.smoothstep(time,0,.29)*(1-T.MathUtils.smoothstep(time,duration-.29,duration));
}
renderer.setAnimationLoop(ms=>{
  const dt=previous===undefined?0:min((ms-previous)/1000,.08);
  previous=ms;
  if(!reduce)clock+=dt;
  const t=clock-started,met=mode==='met',over=mode==='over';
  const ease=reduce?1:1-Math.exp(-dt*8);
  full+=(Number(over)-full)*ease;cheer+=(Number(met)-cheer)*ease;
  pair.forEach((m,i)=>{
    const dir=i?-1:1, local=reduce?0:t+i*.32, cycle=local%16;
    const active=1-full-cheer, breath=sin(local*2.45);
    const sprint=windowed(cycle-3.6,3.9);
    const skip=windowed(cycle-8,3.4), dance=windowed(cycle-12,3.4);
    const wave=max(windowed(cycle-.8,1.98),windowed(clock-(m.wave??-10),1.7))*active;
    const phase=local*pi+pi*(4*Math.floor(local/16)+max(0,min(4,cycle-3.6)));
    const stride=sin(phase)*active*(1-skip)*(1-dance);
    const twist=sin(local*5.7)*dance*active;
    // Use a parabolic flight and a short compression on landing.
    const hop=(period,duration)=>reduce?0:max(0,1-((local%period)/duration*2-1)**2);
    const jump=active*skip*hop(.72,.54)+cheer*hop(1.14,.72);
    const pulse=sin(local*6),spring=.057*jump-.046*abs(stride);
    m.pose.rotation.y=m.angle+m.tilt+.088*stride+.44*twist+.12*cheer*pulse;
    m.pose.position.y=.28*jump+.078*stride**2-.20*full;
    m.body.rotation.z=.075*stride+.17*twist+dir*(wave*.09+cheer*.12*pulse+full*.044*breath);
    m.body.rotation.x=full*(.077+.035*breath)+.07*sprint*active;
    m.body.scale.set(1+full*(.24+.022*breath)-spring*.4,1-.144*full+spring+.014*breath,1+.215*full);
    m.crown.rotation.z=(i?0:.21)+.089*stride+.16*twist+dir*(.12*jump+full*(.22+.067*breath));
    m.crown.position.y=(i?1.31:.93)+jump*(i?.035:.111);
    m.shade.material.opacity=1-.54*jump;
    m.eyes.forEach(e=>{
      e.visible=!met&&!over;
      e.scale.y=reduce?1:1-.96*max(0,cos(clock*1.72+i+1))**140;
    });
    m.joy.forEach(e=>e.visible=met);
    m.rest.forEach(e=>e.visible=over);
    m.laugh.visible=met;m.sigh.visible=over;m.smile.visible=!met&&!over;
    const exhale=local%2.56/2.56;
    m.cloud.visible=over&&!reduce&&exhale<.68;
    m.cloud.scale.setScalar(max(.001,sin(pi*exhale/.68)));
    m.cloud.position.set(dir*(.145+.99*exhale),(i?.183:-.138)+.074*exhale,1.09+.49*exhale);
    m.halo.visible=over;m.halo.scale.setScalar(1+.035*breath);
    m.stars.forEach((star,k)=>{
      star.visible=met;
      star.position.set((k%2?1:-1)*(k<2?1.51:1.16),k<2?.67:1.44+.116*pulse,.26);
      star.rotation.z=.32+.47*pulse;
      star.scale.setScalar(reduce?.8:.66+.32*sin(local*5+k*1.4));
    });
    m.arms.forEach((arm,j)=>{
      const s=j?1:-1, greeting=j===i?wave:0;
      const lift=.22+.45*s*stride+.34*twist+1.11*jump+greeting*(1.42+.37*sin(t*12));
      const angle=T.MathUtils.lerp(lift,1.83+.23*pulse,cheer);
      arm.rotation.z=s*T.MathUtils.lerp(angle,-1.55+.22*breath,full);
      arm.rotation.x=(.16+s*.53*stride)*(1-full);
      // Follow the curved front of the seaweed wrap and avocado pit.
      arm.position.set(s*T.MathUtils.lerp(i?1:1.2,(i?.69:.72)+.057*breath,full),
        -.46+full*((i?.16:-.06)+s*.073*breath),
        full*((i?1.24:.977)+.031*breath));
      const shoulder=m.shoulders[j];
      shoulder.visible=full>.015;
      shoulder.position.set(s*(i?.72:.81),arm.position.y-.063,i?.951:.718);
      shoulder.rotation.y=-s*.31;
      shoulder.scale.set(.173*full,.166*full,.394*full);
    });
    m.feet.forEach((foot,j)=>{
      const s=j?1:-1,kick=s*stride;
      foot.position.set(s*(.49+.21*full+.135*jump),-1.43+.2*full+max(0,kick)*(.18+.12*sprint),.09+kick*.248+.38*full);
      foot.rotation.x=.28*kick-.26*full;
      foot.rotation.z=s*(.23*jump+.125*full);
    });
  });
  renderer.render(scene,camera);
});
