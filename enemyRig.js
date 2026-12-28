// Animation for the Studio's uploaded enemy models. None has a skeleton, so each is recognised
// by its contents (whichever enemy slot it was uploaded to) and rigged here.
const sin=Math.sin,cos=Math.cos;
// Motions get {time,t:walk phase,move,idle,wind:0-1 charging,strike:0-1 hitting} and return [x,y,z] turns. +Z is forward.
const leg=phase=>s=>[sin(s.t+phase)*.5*s.move+(phase?.12:-.12)*s.strike,0,0];
const arm=(side,phase)=>s=>[sin(s.t+phase)*.35*s.move+sin(s.time*1.7+phase)*.06*s.idle-1.5*s.wind-.6*s.strike,0,side*(.4*s.wind-.1*s.strike+sin(s.time*2+phase)*.03)];
const claw=(side,phase)=>s=>[sin(s.t+phase)*.32*s.move+sin(s.time*2.2+phase)*.09-.55*s.wind+.75*s.strike,sin(s.time*1.3+phase)*.07,side*(.35*s.wind-.15*s.strike)];
const tail=i=>s=>[sin(s.time*2.1-i*.8)*.06-.1*s.wind+.17*s.strike,sin(s.time*(2.4+2.5*s.move)-i*.85)*(.13+.08*s.move+.1*s.wind),0];
const head=s=>[sin(s.time*1.9)*.04-.28*s.wind+.34*s.strike+sin(s.t*2)*.04*s.move,sin(s.time*.8)*.2*s.idle,sin(s.time*1.1)*.04];
const sway=(phase,amount)=>s=>[sin(s.time*2+phase)*amount-.3*s.wind+.4*s.strike,sin(s.time*1.4+phase)*amount,sin(s.time*1.7+phase)*amount*.6];
// part: [from, to, radius, motion, {parent,minY,maxY}]
const MESHES={
 500000:{file:'cowboy_robot',yaw:0,hover:.12,parts:[
  [[-.12,.34,0],[-.1,.86,0],.27,head,{minY:.3}],
  [[-.68,.24,0],[-.6,-.8,.02],.07,claw(-1,0)],
  [[-.57,.21,.05],[-.43,-.98,.05],.07,claw(-1,2.2)],
  [[.3,.24,0],[.17,-.82,0],.06,claw(1,Math.PI)],
  [[.48,.25,-.3],[.49,-.13,-.34],.06,arm(1,1)],
  [[.49,-.15,-.34],[.54,-.36,.4],.18,s=>[-.5*s.wind+.35*s.strike+sin(s.time*2)*.08,0,0],{parent:4}]]},
 499550:{file:'uzi_doorman',yaw:0,parts:[
  [[-.17,-.3,0],[-.23,-.99,.03],.11,leg(0),{maxY:-.3}],
  [[-.09,-.3,0],[-.05,-.99,.03],.11,leg(Math.PI),{maxY:-.3}],
  [[-.27,-.01,0],[-.48,-.36,.02],.05,arm(-1,Math.PI)],
  [[.02,-.01,0],[.17,-.43,.02],.05,arm(1,0)],
  [[-.12,.3,0],[-.12,.85,0],.5,head,{minY:.08}],
  [[.02,-.33,-.1],[.27,-.44,-.08],.035,tail(1)],
  [[.27,-.44,-.08],[.35,.02,-.08],.035,tail(2),{parent:5}],
  [[.35,.02,-.08],[.46,.33,-.08],.035,tail(3),{parent:6}],
  [[.46,.33,-.08],[.59,.14,-.08],.035,tail(4),{parent:7}],
  [[.59,.14,-.08],[.53,-.31,-.08],.08,tail(5),{parent:8}]]},
 499334:{file:'diablo',yaw:-Math.PI/2,parts:[
  [[-.08,.02,.14],[-.13,-.46,.18],.1,leg(0),{maxY:.02}],
  [[.38,.02,.14],[.31,-.46,.18],.1,leg(Math.PI),{maxY:.02}],
  [[.09,0,-.14],[.22,-.4,-.15],.1,leg(Math.PI),{maxY:.02}],
  [[.4,0,-.14],[.43,-.36,-.17],.09,leg(0),{maxY:.02}],
  [[.5,.01,0],[.69,-.15,0],.13,s=>[-.3*s.wind+.25*s.strike+sin(s.t*2)*.05*s.move,sin(s.time*.9)*.18*s.idle,0]],
  [[.69,-.15,0],[.98,-.28,0],.17,head,{parent:4}],
  [[-.2,.08,0],[-.46,.13,0],.11,tail(1)],
  [[-.46,.13,0],[-.66,.36,0],.09,tail(2),{parent:6}],
  [[-.66,.36,0],[-.9,.36,0],.09,tail(3),{parent:7}],
  [[-.9,.36,0],[-.94,.02,0],.09,tail(4),{parent:8}],
  [[-.94,.02,0],[-.64,-.22,0],.09,tail(5),{parent:9}]]},
 498060:{file:'mechanical_insect',yaw:-.7,hover:.06,parts:[
  [[.33,.3,.28],[.43,.14,.42],.2,head],
  [[-.7,-.06,-.2],[-.84,-.6,-.28],.14,claw(-1,0)],
  [[.55,0,0],[.9,-.45,0],.22,claw(1,Math.PI)],
  [[.12,0,.3],[-.15,-.54,.35],.12,claw(-1,1.6)],
  [[-.36,-.2,0],[-.6,-.6,.02],.14,claw(-1,4)],
  [[.55,.34,-.3],[.95,.34,-.3],.2,sway(1,.09)],
  [[-.55,.05,-.28],[-.6,.55,-.3],.24,sway(3,.06)]]}
};
export function createEnemyRigs({THREE,GLTFLoader}){
 const cache=new Map(),V=a=>new THREE.Vector3(...a);
 async function prepare(spec){
  const gltf=await new GLTFLoader().loadAsync('./assets/enemies/'+spec.file+'.glb?v=1');
  let source;gltf.scene.updateMatrixWorld(true);gltf.scene.traverse(o=>{if(o.isMesh&&!source)source=o});
  const turn=new THREE.Matrix4().makeRotationY(spec.yaw),geo=source.geometry.clone().applyMatrix4(source.matrixWorld).applyMatrix4(turn);
  const parts=spec.parts.map(([a,b,r,motion,opt={}])=>({a:V(a).applyMatrix4(turn),b:V(b).applyMatrix4(turn),r,motion,...opt}));
  const pos=geo.attributes.position,index=new Uint16Array(pos.count*4),weight=new Float32Array(pos.count*4),p=new THREE.Vector3(),line=new THREE.Line3(),near=new THREE.Vector3();
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i);let best=-1,score=.07,along=0;
   parts.forEach((part,n)=>{
    if((part.minY!=null&&p.y<part.minY)||(part.maxY!=null&&p.y>part.maxY))return;
    line.set(part.a,part.b);const t=line.closestPointToPointParameter(p,true),d=line.at(t,near).distanceTo(p)-part.r;
    if(d<score){score=d;best=n;along=t}
   });
   if(best<0){weight[i*4]=1;continue}
   // Bone 0 holds the body still; soft edges stop the surface tearing at the joints.
   const part=parts[best],w=Math.min(1,Math.max(0,1-score/.07)),k=Math.min(1,along/.3+.25);
   index.set([best+1,part.parent!=null?part.parent+1:0,0,0],i*4);weight.set([w*k,w*(1-k),1-w,0],i*4);
  }
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(index,4));geo.setAttribute('skinWeight',new THREE.BufferAttribute(weight,4));
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return {geo,material:source.material,parts};
 }
 async function skinned(spec){
  if(!cache.has(spec.file))cache.set(spec.file,prepare(spec).catch(error=>{cache.delete(spec.file);throw error}));
  const {geo,material,parts}=await cache.get(spec.file);
  const mesh=new THREE.SkinnedMesh(geo,material.clone()),base=new THREE.Bone(),bones=parts.map(()=>new THREE.Bone()),root=new THREE.Group();
  parts.forEach((part,i)=>{const up=part.parent;bones[i].position.copy(part.a);if(up!=null)bones[i].position.sub(parts[up].a);(up!=null?bones[up]:base).add(bones[i])});
  mesh.add(base);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new THREE.Skeleton([base,...bones]));mesh.frustumCulled=false;
  return {root,hover:spec.hover||0,animate:s=>parts.forEach((part,i)=>bones[i].rotation.set(...part.motion(s)))};
 }
 // Models made of separate named pieces: gather the pieces of each limb under one joint.
 function jointed(scene,yaw){
  const root=new THREE.Group(),model=scene.clone(true);model.rotation.y+=yaw;root.add(model);root.updateMatrixWorld(true);
  const all=[];model.traverse(o=>{if(o.isMesh){o.material=o.material.clone();all.push(o)}});
  const centre=o=>new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  const joint=(match,pivot)=>{
   const list=all.filter(o=>match.test(o.name));if(!list.length)return null;
   const group=new THREE.Group();group.position.copy(centre(all.find(o=>pivot.test(o.name))||list[0]));root.add(group);group.updateMatrixWorld(true);list.forEach(o=>group.attach(o));group.userData.home=group.position.clone();return group;
  };
  return {root,all,joint,centre};
 }
 function worker(scene){
  const {root,joint}=jointed(scene,Math.PI),moves=[];
  const add=(group,fn)=>{if(group)moves.push(()=>0,s=>fn(group,s))};
  for(const name of ['left','right']){
   const hand=joint(new RegExp('^'+name+'_(shoulder|upper|elbow|forearm|claw)'),new RegExp('^'+name+'_shoulder'));
   const foot=joint(new RegExp('^'+name+'_(hip|thigh|knee|shin|foot)'),new RegExp('^'+name+'_hip'));
   if(hand){const side=Math.sign(hand.position.x)||1;add(hand,(g,s)=>g.rotation.set(...arm(side,side>0?0:Math.PI)(s)))}
   if(foot)add(foot,(g,s)=>g.rotation.set(...leg(foot.position.x>0?0:Math.PI)(s)));
  }
  add(joint(/head|visor|eye|antenna|forehead|warning|neck/,/neck/),(g,s)=>g.rotation.set(...head(s)));
  for(let i=0;i<5;i++){
   const tendril=joint(new RegExp('(tendril|tip)_(joint_)?'+i+'(_|$)'),new RegExp('tendril_'+i+'_segment_0'));
   if(tendril){const side=Math.sign(tendril.position.x);add(tendril,(g,s)=>g.rotation.set(sin(s.time*1.9+i)*.14-.3*s.wind+.8*s.strike,sin(s.time*1.5+i*2)*.16,side*(sin(s.time*2.3+i)*.12+.35*s.wind-.2*s.strike)))}
  }
  for(let i=0;i<7;i++){const shard=joint(new RegExp('shard_'+i+'$'),new RegExp('shard_'+i+'$'));if(shard)add(shard,(g,s)=>{g.position.y=g.userData.home.y+sin(s.time*2+i)*.1+.2*s.wind;g.rotation.y=s.time*1.5+i})}
  return {root,hover:0,animate:s=>moves.forEach(f=>f(s))};
 }
 function core(scene){
  const {root,joint,centre,all}=jointed(scene,0),moves=[];
  const middle=centre(all.find(o=>o.name==='Core_shell')||root);
  for(let i=1;i<=3;i++){const ring=joint(new RegExp('^Orbital_ring_'+i+'$'),/^Core_shell/);if(!ring)continue;ring.position.copy(middle);ring.children[0].position.sub(middle.clone().sub(ring.userData.home));
   moves.push(s=>ring.rotation.set(i===1?sin(s.time*.9)*.5:0,i===2?sin(s.time*1.2)*.6:0,s.time*(i%2?.8:-1.1)*(1+4*s.wind)))}
  for(let i=1;i<=8;i++){
   const tendril=joint(new RegExp('^Tendril_'+i+'_'),new RegExp('^Tendril_'+i+'_base'));if(!tendril)continue;
   const out=tendril.position.clone().sub(middle).setZ(0).normalize(),axis=new THREE.Vector3().crossVectors(out,new THREE.Vector3(0,0,1)).normalize();
   // Curl back while charging, then stab forward.
   moves.push(s=>tendril.quaternion.setFromAxisAngle(axis,sin(s.time*2+i*.8)*.18-.5*s.wind+1.05*s.strike));
  }
  const eye=joint(/^(Eye_socket|Violet_eye|Central_singularity|Pupil|Inner_iris_ring|Outer_iris_ring)$/,/^Violet_eye/);
  if(eye)moves.push(s=>eye.scale.setScalar(1+sin(s.time*4)*.04+.3*s.wind+.12*s.strike));
  for(let i=1;i<=4;i++){const shard=joint(new RegExp('^(Floating_shard|Shard_glow)_'+i+'$'),new RegExp('^Floating_shard_'+i+'$'));if(shard)moves.push(s=>{shard.position.copy(shard.userData.home).sub(middle).applyAxisAngle(new THREE.Vector3(0,0,1),s.time*.7).multiplyScalar(1+.25*s.wind-.1*s.strike).add(middle);shard.rotation.z=s.time*.7})}
  return {root,hover:.3,animate:s=>moves.forEach(f=>f(s))};
 }
 // Returns null for a model this file does not know.
 return async function rig(gltf){
  let triangles=0,first=null;const names=[];
  gltf.scene.traverse(o=>{if(!o.isMesh)return;first??=o;names.push(o.name);const g=o.geometry;triangles+=(g.index?g.index.count:g.attributes.position.count)/3});
  if(names.includes('Central_singularity'))return core(gltf.scene);
  if(names.some(n=>n==='solver_chest_core'))return worker(gltf.scene);
  const spec=names.length===1&&MESHES[triangles];
  return spec?skinned(spec):null;
 }
}
