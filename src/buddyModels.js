import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function lamp(scene,x,y,z,color,power) {
  const light = new T.DirectionalLight(color,power);
  light.position.set(x,y,z);
  scene.add(light);
}
const pi=Math.PI, ink='#302330', cream='#fff9e9', green='#2a6545';
function group(parent,x=0,y=0,z=0) {
  const g=new T.Group(); parent.add(g); g.position.set(x,y,z); return g;
}
function part(parent,geo,color,x=0,y=0,z=0,roughness=.58) {
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness}));
  parent.add(mesh); mesh.position.set(x,y,z); return mesh;
}
const sphere=new T.SphereGeometry(1,32,22);
function oval(parent,color,x,y,z,w,h,d,r) {
  const m=part(parent,sphere,color,x,y,z,r);m.scale.set(w,h,d);return m;
}
function stroke(parent,color,pts,r) {
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  part(parent,new T.TubeGeometry(path,20,r,10,false),color);
  for(const p of [pts[0],pts.at(-1)])oval(parent,color,...p,r,r,r);
}
function shadow(scene,x) {
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),fill=ctx.createRadialGradient(64,64,0,64,64,64);
  fill.addColorStop(0,'rgba(79,48,24,.32)');fill.addColorStop(.55,'rgba(79,48,24,.14)');fill.addColorStop(1,'rgba(79,48,24,0)');
  ctx.fillStyle=fill;ctx.fillRect(0,0,128,128);
  const m=new T.Mesh(new T.PlaneGeometry(3.2,.65),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false}));
  m.position.set(x,-1.63,-.35);scene.add(m);return m;
}

function box(parent,color,x,y,z,w,h,d,r) {
  return part(parent,new RoundedBoxGeometry(w,h,d,5,r),color,x,y,z);
}
function ring(parent,color,x,y,z,r,t) {
  return part(parent,new T.TorusGeometry(r,t,12,48),color,x,y,z);
}
function athlete(scene,girl,accent) {
  const skin=girl?'#d99065':'#bc7452',hair=girl?'#352135':'#281e27';
  const main=accent || (girl?'#8863eb':'#fd6233'), trim=girl?'#ffbf36':'#ffce4d', navy='#26314b';
  const pose=group(scene), body=group(pose), jacket=group(body), head=group(body,0,.907,0);
  const arms=[],legs=[],eyes=[],joy=[],rest=[],shade=shadow(scene,0);
  // Soft cheeks and a slightly flattened chin.
  const faceGeo=new T.SphereGeometry(1,64,44),p=faceGeo.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    p.setXYZ(i,p.getX(i)*.77*(1-.07*y),.716*y,p.getZ(i)*.687);
  }
  faceGeo.computeVertexNormals();
  part(head,faceGeo,skin);
  const surface=(x,y)=>.687*Math.sqrt(Math.max(0,1-(x/(.77*(1-.07*y)))**2-(y/.716)**2));
  function line(parent,color,coords,r,lift=.017){
    stroke(parent,color,coords.map(([x,y])=>[x,y,surface(x,y)+lift]),r);
  }
  oval(head,hair,0,.148,-.191,.823,.704,.665);
  for(const s of [-1,1]){
    oval(head,skin,s*.758,-.106,0,.132,.167,.129);
    oval(head,'#b05a48',s*.789,-.111,.098,.062,.088,.031);
    if(girl) {
      ring(head,trim,s*.806,-.241,.091,.073,.022);
      oval(head,hair,s*.672,.055,.205,.123,.422,.255).rotation.z=s*.12;
      const bun=group(head,s*.627,.611,-.18);
      oval(bun,main,0,-.035,0,.316,.251,.306);
      for(let k=0;k<5;k++) {
        const a=k*2*pi/5;
        oval(bun,hair,.125*Math.sin(a),.105+.123*Math.cos(a),0,.228,.222,.296);
      }
      oval(head,hair,s*.339,.48,.399,.435,.228,.256).rotation.z=-s*.51;
    } else {
      oval(head,hair,s*.671,.12,.138,.132,.358,.297).rotation.z=s*.13;
      const phones=group(head,s*.811,-.033,0);
      oval(phones,navy,0,0,0,.145,.266,.25);
      oval(phones,trim,s*.073,0,0,.133,.218,.216);
      oval(phones,main,s*.152,0,0,.067,.159,.158);
      ring(phones,cream,s*.215,0,0,.067,.012).rotation.y=pi/2;
    }
    const ex=s*.303,ey=-.07,eye=group(head,ex,ey,surface(ex,ey)+.01);
    eye.rotation.y=s*.36;eyes.push(eye);
    oval(eye,'#281926',0,0,0,.091,.132,.052,.26);
    oval(eye,'#874430',0,-.055,.039,.053,.042,.012);
    oval(eye,cream,-.021,.045,.05,.029,.031,.009);
    if(girl)stroke(eye,ink,[[s*.055,.064,0],[s*.111,.092,0]],.016);
    const happy=group(head);joy.push(happy);
    line(happy,ink,[[ex-.105,-.09],[ex,-.014],[ex+.105,-.09]],.025);
    const lid=group(head);rest.push(lid);
    line(lid,ink,[[ex-.103,-.051],[ex,-.112],[ex+.103,-.051]],.022);
    line(head,hair,[[s*.21,.147],[s*.309,girl?.183:.169],[s*.413,.145]],girl?.019:.027);
    const cheek=oval(head,'#ed7967',s*.461,-.224,surface(.461,-.224),.12,.055,.019);
    cheek.rotation.order='YXZ';cheek.rotation.y=s*.6;cheek.rotation.x=.3;
  }
  if(girl){
    for(let i=0;i<2;i++)stroke(head,trim,[[.381+i*.066,.391-i*.047,.661],[.493+i*.067,.511-i*.046,.628]],.025);
  } else {
    stroke(head,navy,[[-.82,.095,0],[-.71,.533,-.014],[0,.874,-.04],[.71,.533,-.014],[.82,.095,0]],.052);
    for(const [x,y,z,w,h,a] of [[-.58,.368,.36,.242,.24,.1],[-.363,.521,.442,.347,.251,.49],[-.063,.554,.511,.421,.245,.48],[.286,.516,.456,.31,.224,.72],[.565,.395,.362,.239,.22,-.53],[-.19,.715,.187,.396,.204,.19],[.262,.69,.216,.339,.213,-.22]]){
      oval(head,hair,x,y,z,w,h,.244).rotation.z=a;
    }
  }
  oval(head,skin,0,-.182,.658,.066,.05,.063);
  const smile=group(head),laugh=group(head);
  line(smile,ink,[[-.119,-.284],[0,-.332],[.119,-.272]],.019);
  oval(laugh,ink,0,-.321,.619,.129,.106,.038).rotation.x=.455;
  oval(laugh,'#ff8678',0,-.366,.638,.077,.038,.015).rotation.x=.455;
  const sigh=group(head);
  oval(sigh,ink,0,-.311,.624,.066,.078,.027).rotation.x=.43;
  const puff=group(head,girl?-.22:.22,-.31,.74);
  for(const [dx,dy,r] of [[0,0,.08],[.095,.025,.109],[.19,-.016,.073]]) {
    oval(puff,'#c4eaff',girl?-dx:dx,dy,0,r,r,r);
  }
  const stars=[];
  for(let k=0;k<4;k++){
    const star=group(pose);
    for(const axis of [0,pi/2])oval(star,k%2?main:trim,0,0,0,.032,.127,.032).rotation.z=axis;
    stars.push(star);
  }
  // Varsity jacket and a contrasting pullover with a pouch pocket.
  oval(body,skin,0,.184,0,.188,.202,.182);
  box(jacket,main,0,-.244,0,.943,.899,.708,.295);
  box(jacket,girl?navy:'#ce4027',0,-.641,0,.914,.151,.649,.072);
  if(girl) {
    box(jacket,cream,0,-.249,.352,.035,.706,.022,.01);
    for(const y of [-.085,-.265,-.445])oval(jacket,trim,.054,y,.363,.025,.025,.015);
    oval(jacket,trim,.227,-.203,.358,.11,.11,.02);
    stroke(jacket,cream,[[.179,-.201,.383],[.217,-.236,.383],[.28,-.163,.383]],.014);
  } else {
    oval(jacket,'#d74422',0,.071,-.186,.529,.24,.314);
    box(jacket,'#ee4c26',0,-.425,.327,.578,.228,.109,.054);
    for(const s of [-1,1])stroke(jacket,cream,[[s*.105,.099,.31],[s*.122,-.05,.368],[s*.139,-.215,.367]],.016);
  }
  for(const s of [-1,1]){
    const upper=group(body),fore=group(body),hand=group(body);
    arms.push({upper,fore,hand});
    const sleeve=girl?cream:main;
    box(upper,sleeve,0,-.16,0,.34,.635,.368,.167);
    box(fore,sleeve,0,-.095,0,.318,.49,.336,.156);
    box(fore,girl?main:'#d74422',0,-.225,0,.302,.122,.318,.06);
    box(fore,cream,0,-.218,0,.306,.03,.322,.014);
    oval(hand,skin,0,0,0,.134,.155,.142);
    oval(hand,skin,-s*.088,.039,.096,.068,.085,.067);
    const leg=group(pose,s*.234,-.627,0);legs.push(leg);
    box(leg,navy,0,-.356,0,.411,.718,.496,.167);
    box(leg,main,s*.203,-.348,0,.023,.433,.067,.011);
    box(leg,cream,0,-.775,0,.326,.209,.362,.073);
    const shoe=group(leg,0,-.858,.073);shoe.rotation.y=s*.14;
    box(shoe,cream,0,0,0,.452,.303,.679,.145);
    box(shoe,main,0,-.112,0,.465,.108,.698,.053);
    box(shoe,trim,0,-.057,-.258,.457,.115,.142,.054);
    for(const z of [.07,.157])box(shoe,navy,0,.145,z,.244,.033,.045,.016);
  }
  return {pose,body,jacket,head,arms,legs,eyes,joy,rest,sigh,puff,stars,smile,laugh,shade,angle:0,tilt:girl?-.21:.21};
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
function buddy(scene,avo,color) {
  const base=group(scene), pose=group(base), body=group(pose), shade=shadow(scene,0);
  const feet=[],arms=[],shoulders=[],eyes=[],joy=[],rest=[],stars=[],accent=color || (avo?'#44884a':'#f57a42');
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
    oval(crown,color || '#4d9f45',-.215,.28,0,.345,.15,.13).rotation.z=-.44;
    oval(crown,color || '#79bf44',.305,.407,-.04,.367,.174,.13).rotation.z=.54;
    stroke(crown,'#b3dc57',[[.09,.28,.08],[.265,.4,.096],[.46,.5,.05]],.014);
  } else {
    shell(body,false,cream,0,[1,1,1]);
    const wrap=part(body,new RoundedBoxGeometry(1.07,.85,.36,6,.155),color || '#1b4541',0,-.902,.769);
    wrap.rotation.x=.28;
    for(let i=-2;i<=2;i++)oval(body,color ? new T.Color(color).multiplyScalar(.8) : '#2c5750',i*.177,-.89,.967,.014,.231,.016).rotation.x=.28;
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
  for(let k=0;k<4;k++){
    const star=group(base);
    for(const a of [0,pi/2])oval(star,k%2?'#ffac21':accent,0,0,0,.04,.16,.04).rotation.z=a;
    stars.push(star);
  }
  return {base,pose,body,rest,stars,sigh,cloud,feet,arms,shoulders,eyes,joy,shade,crown,smile,laugh,avo,angle:0,tilt:avo?-.115:.115};
}
const {sin,cos,abs,max,min}=Math;
const down=new T.Vector3(0,-1,0),vec=(...args)=>new T.Vector3(...args);
function sleeve(mesh,start,end){
  const axis=end.clone().sub(start);
  mesh.position.copy(start);
  mesh.scale.y=axis.length()/.32;
  mesh.quaternion.setFromUnitVectors(down,axis.normalize());
}
// Blend the elbow and hand positions, keeping the cuffs attached as the pose changes.
function moveArm(m,j,walk,wave,jack,pulse,breath,t,full,cheer){
  const side=j?1:-1,arm=m.arms[j],sway=sin(t*2.5+j*pi);
  const shoulder=vec(side*(.433+.122*full),-.076,0);
  const elbow=vec(side*.55,-.376,-walk*.157);
  const hand=vec(side*.61,-.692,.09-walk*.28);
  elbow.lerp(vec(side*.686,-.18,.14),wave);
  hand.lerp(vec(side*(.87+.115*sin(11*t)),.166,.26),wave);
  const angle=.3+jack*1.57;
  if(jack>0){
    const weight=min(1,jack*5);
    elbow.lerp(vec(side*(.433+.33*sin(angle)),-.076-.33*cos(angle),.06),weight);
    hand.lerp(vec(side*(.433+.69*sin(angle)),-.076-.69*cos(angle),.09),weight);
  }
  elbow.lerp(vec(side*.745,.011+.103*pulse,.09),cheer);
  hand.lerp(vec(side*(.981+.047*sway),.263+.129*pulse,.2),cheer);
  elbow.lerp(vec(side*.586,-.399+.047*sway,.327),full);
  hand.lerp(vec(side*(.244+.058*sway),-.397+.092*breath+.041*side,.621+.044*breath),full);
  // Keep the elbow outside the torso while the hand sweeps up to wave.
  elbow.x+=side*.159*sin(pi*wave)*(1-full)*(1-cheer);
  sleeve(arm.upper,shoulder,elbow);
  sleeve(arm.fore,elbow,hand);
  arm.hand.position.copy(hand);
  arm.hand.rotation.z=side*(.14+full*.98+wave*.27*sin(t*11));
}
function windowed(time,duration){
  return T.MathUtils.smoothstep(time,0,.29)*(1-T.MathUtils.smoothstep(time,duration-.29,duration));
}
function moveHuman(m,i,{t,clock,reduce,full,cheer,met,over}){
  const dir=i?-1:1,local=t+i*.33,cycle=local%15;
  const active=(1-full)*(1-cheer),breath=reduce?0:sin(local*2.52);
  const jack=reduce?0:windowed(cycle-9,4)*sin((cycle-9)*3.15)**2*active;
  const jog=reduce?0:windowed(cycle-4.5,4);
  const manual=reduce?0:windowed(clock-(m.wave??-10),1.8);
  const wave=max(manual,reduce?0:windowed(cycle-1.1,2.2))*active;
  const phase=3.9*local+4.1*(4*Math.floor(local/15)+max(0,min(4,cycle-4.5)))+i*pi;
  const walk=reduce?0:sin(phase)*active*(1-windowed(cycle-9,4));
  const pulse=reduce?0:sin(local*6.1);
  const jump=reduce?0:max(0,1-((local%1.36-.42)/.35)**2);
  m.pose.rotation.y=m.angle+m.tilt*(1-.6*full)+.062*walk+.116*cheer*pulse;
  m.pose.position.y=(.003+.034*jog)*walk**2+cheer*.213*jump+.11*jack;
  m.body.rotation.z=.039*walk+.077*dir*wave+.052*cheer*pulse+.021*full*breath;
  m.body.rotation.x=-.115*full+.055*jog*active;
  m.jacket.scale.set(1+full*(.405+.025*breath),1+.092*full+.012*breath,1+full*(.563+.065*breath));
  m.head.rotation.set(.05+.04*walk+full*(.215+.09*breath),-.079*walk+dir*.23*wave,dir*(.044+cheer*.08+full*.052)+.035*pulse);
  m.head.scale.set(1+.09*full,1,1+.045*full);
  m.shade.material.opacity=1-m.pose.position.y*1.6;
  m.eyes.forEach(e=>{e.visible=!met&&!over;e.scale.y=reduce?1:1-.96*max(0,cos(clock*1.72+i+1))**140});
  m.joy.forEach(e=>e.visible=met);m.rest.forEach(e=>e.visible=over);
  m.laugh.visible=met;m.sigh.visible=over;m.smile.visible=!met&&!over;
  const exhale=(local%2.5)/2.5;
  m.puff.visible=over&&!reduce&&exhale<.73;
  m.puff.position.set(dir*(.18+.86*exhale),-.352+.034*exhale,.754+.35*exhale);
  m.puff.scale.setScalar(max(.001,sin(exhale*pi/.73)));
  m.stars.forEach((star,k)=>{
    star.visible=met;
    const sparkle=reduce?.7:.63+.35*sin(6*local+k*1.7);
    star.position.set((k%2?1:-1)*(k<2?1.24:1.23),k<2?.83:1.56+.08*pulse,.18);
    star.scale.setScalar(sparkle);star.rotation.z=.42+.38*pulse;
  });
  m.legs.forEach((leg,j)=>{
    const sign=j?1:-1,stride=sign*walk;
    leg.rotation.x=stride*(.43+.23*jog);
    leg.rotation.z=sign*(.043+cheer*.16+jack*.33+full*.194);
    leg.position.y=-.627+.13*max(0,-stride)-.028*full;
    moveArm(m,j,stride,j===i?wave:0,jack*(1-manual),pulse,breath,local,full,cheer);
  });
}

function moveFood(m,i,{t,clock,reduce,full,cheer,met,over}){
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
}

// Single-character view. The shared scene owns resizing, frame scheduling and disposal.
export function companion({scene,camera,canvas,renderer,still,dark,wake},who,accent) {
  const food=who==='rice'||who==='avo', index=Number(who==='avo'||who==='mika');
  const model=food?buddy(scene,index,accent):athlete(scene,index,accent);
  const animate=food?moveFood:moveHuman;
  renderer.toneMapping=T.NoToneMapping;
  scene.add(new T.HemisphereLight(0xfffaff,0xffddc2,1.68));
  lamp(scene,-4,7,5,0xfff6e0,2.16);
  lamp(scene,4,2,-4,0xfff9dd,2.8);
  lamp(scene,4,0,4,0xd6eaff,.52);
  camera.position.set(0,2.8,14);
  camera.lookAt(0,.11,0);

  const band=(color,y)=>{
    const geo=new T.TorusGeometry(food?1.37:1.14,.046,10,180);
    // Group triangles by angular slice so progress uses only a draw range.
    const indices=geo.index.array, ordered=[];
    for(let slice=0;slice<180;slice++)for(let row=0;row<10;row++){
      const offset=(row*180+slice)*6;
      ordered.push(...indices.subarray(offset,offset+6));
    }
    geo.setIndex(ordered);
    geo.rotateZ(pi/2);
    geo.rotateY(pi);
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color}));
    mesh.rotation.x=-pi/2;
    mesh.position.y=y;
    scene.add(mesh);
    return mesh;
  };
  const track=band(0xffffff,-1.68), eaten=band(0xff6c0a,-1.67), pending=band(0x0a9dff,-1.66);
  const theme=d=>track.material.color.set(d?0x455067:0xd9dfe9);
  theme(dark);
  const state={clock:0,t:0,reduce:still,full:0,cheer:0,met:false,over:false};
  let drag=null;
  const down=e=>{
    drag={x:e.clientX,angle:model.angle,moved:false};
    canvas.setPointerCapture(e.pointerId);
  };
  const move=e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x;
    if(abs(dx)>5)drag.moved=true;
    model.angle=drag.angle+dx*.014;
    wake();
  };
  const up=()=>{
    if(drag&&!drag.moved)model.wave=state.clock;
    drag=null;
  };
  const events={pointerdown:down,pointermove:move,pointerup:up,lostpointercapture:()=>{drag=null}};
  for(const [type,fn] of Object.entries(events))canvas.addEventListener(type,fn);
  return {
    theme,
    get mood(){return state.over?'over':state.met?'met':'fit'},
    set({value,extra=0}){
      const total=value+extra,over=total>1+1e-8,met=!over&&total>=1-1e-8;
      if(state.over!==over||state.met!==met){state.t=0;model.wave=undefined}
      state.over=over;state.met=met;
      const count=v=>Math.round(T.MathUtils.clamp(v,0,1)*180)*60;
      const start=over?0:count(value);
      eaten.geometry.setDrawRange(0,start);
      pending.geometry.setDrawRange(start,max(0,count(total)-start));
    },
    resize(){
      const top=max(2.36,(food?1.94:1.58)/camera.aspect);
      Object.assign(camera,{top,bottom:-top,left:-top*camera.aspect,right:top*camera.aspect});
    },
    tick(dt){
      if(!still){state.t+=dt;state.clock+=dt}
      const ease=still?1:1-Math.exp(-dt*8);
      state.full+=(Number(state.over)-state.full)*ease;
      state.cheer+=(Number(state.met)-state.cheer)*ease;
      animate(model,index,state);
    },
    stop(){for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn)},
  };
}
