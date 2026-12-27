import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// Load Three.js from a primary CDN with a fallback for networks that block jsDelivr.
let THREE;
try {
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
} catch (primaryError) {
  console.warn('Primary Three.js CDN failed; trying fallback.', primaryError);
  THREE = await import('https://unpkg.com/three@0.160.0/build/three.module.js');
}

import { createLab } from './lab.js?v=3';
import { createWeaponLab } from './weaponlab.js?v=3';
import { createEnemyLab } from './enemyLab.js?v=2';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createAssets } from './assets.js?v=81';
import { createSfx } from './sfx.js';
import { createCoop } from './coop.js?v=3';
import { createFriends } from './friends.js?v=2';
import { ESTATE_MAP, ESTATE_QUESTS, buildEstate } from './estate.js';

const $ = id => document.getElementById(id);
const cloudModels=createClient('https://ebrsrniiwlusgpxrjzyx.supabase.co','sb_publishable_xeeoNvluFJ51yqd9lXMK-w_0Q-HRoak');
const cloudGLTFCache=new Map();
const sharedDracoLoader=new DRACOLoader();
sharedDracoLoader.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/');
async function latestCloudGLTF(folder,id){
 const key=folder+':'+id;if(cloudGLTFCache.has(key))return cloudGLTFCache.get(key);
 const task=(async()=>{const {data,error}=await cloudModels.storage.from('game-models').list(folder,{limit:100,sortBy:{column:'created_at',order:'desc'}});if(error)throw error;
  const files=(data||[]).filter(x=>x.name?.startsWith(id+'--')&&x.name.toLowerCase().endsWith('.glb')).sort((a,b)=>{const at=Number(a.name.match(/--(\d+)\.glb$/i)?.[1]||0),bt=Number(b.name.match(/--(\d+)\.glb$/i)?.[1]||0);return bt-at||new Date(b.created_at||0)-new Date(a.created_at||0)});const file=files[0];if(!file){if(folder==='characters'&&id==='cyn'){const names=(data||[]).map(x=>x.name).filter(Boolean).slice(0,12);toast('CYN UPLOAD NOT FOUND. Files in characters: '+(names.join(', ')||'none'));}return null;}
  const url=cloudModels.storage.from('game-models').getPublicUrl(folder+'/'+file.name).data.publicUrl,response=await fetch(url+'?v='+encodeURIComponent(file.updated_at||file.created_at||file.name));if(!response.ok)throw new Error('Could not download '+folder+'/'+file.name);
  const buffer=await response.arrayBuffer();const gltf=await new Promise((resolve,reject)=>(()=>{const loader=new GLTFLoader();loader.setDRACOLoader(sharedDracoLoader);loader.parse(buffer,'',resolve,reject)})());if(folder==='characters'&&id==='cyn')toast('LOADED SHARED CYN: '+file.name);return gltf;
 })();cloudGLTFCache.set(key,task);try{return await task}catch(error){cloudGLTFCache.delete(key);console.warn('Shared model unavailable:',key,error);if(folder==='characters'&&id==='cyn')toast('CYN MODEL LOAD FAILED: '+(error?.message||'Storage access error'));return null}
}
function updateCloudProceduralAnimation(u,time,moving){
 const rig=u.cloudProceduralRig;
 if(!rig?.length){
  // A model with no bones can't move its limbs, so move the whole body: step bounce, waddle and lunge.
  const root=u.cloudCharacter;if(!root)return;const rest=root.userData.restY??=root.position.y,w=moving?1:0,strike=Math.sin(Math.PI*Math.min(1,(u.attackTimer||0)/.42));
  root.position.y=rest+Math.abs(Math.sin(time*8))*.09*w+Math.sin(time*2)*.012;root.rotation.z=Math.sin(time*8)*.07*w;root.rotation.x=.08*w+.28*strike;return;
 }
 const stride=moving?1:0,cycle=time*8;
 for(const item of rig){
  const {bone,base,kind,side}=item;bone.rotation.copy(base);
  const phase=cycle+(side==='left'?Math.PI:0);
  const swing=Math.sin(phase)*.48*stride;
  if(kind==='arm')bone.rotation.x+=swing;
  else if(kind==='leg')bone.rotation.x-=swing;
  else if(kind==='head')bone.rotation.y+=Math.sin(time*1.7)*.045;
  else if(kind==='tail')bone.rotation.x+=Math.sin(time*5)*.16;
 }
}
function playCloudAnimation(u,state){const actions=u.cloudActions;if(!actions)return;const next=actions[state]||actions.idle||Object.values(actions)[0];if(!next||next===u.cloudAction)return;u.cloudAction?.fadeOut(.12);next.reset().fadeIn(.12).play();u.cloudAction=next;}
async function attachCloudWeapon(anchor,skinId,weaponId){
 if(!anchor?.parent)return;
 const gltf=await latestCloudGLTF('weapons',weaponId);
 if(!anchor.parent)return;
 // Without an uploaded weapon, keep the built-in one. Building a second one inside it pushed it out of the hand.
 if(!gltf){if(anchor.name!=='character-held-weapon'){anchor.clear();buildHeldWeapon(anchor,skinId,weaponId).position.set(0,0,0);}return;}
 anchor.clear();
 const root=gltf.scene.clone(true);root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=.72/(Math.max(size.x,size.y,size.z)||1);
 root.scale.setScalar(scale);root.position.set(-center.x*scale,-center.y*scale,-center.z*scale+.16);root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});anchor.add(root);
}
async function attachCloudCharacter(id,target){
 const u=target.userData,token=(u.cloudModelToken||0)+1;u.cloudModelToken=token;// A character with its own rigged model in the game ignores any online upload, or both would show.
 const gltf=await(assets.has(id)?null:latestCloudGLTF('characters',id));if(!gltf){if(u.cloudModelToken===token)attachCloudWeapon(u.heldWeapon,id,equippedWeaponId(id));return;}if(u.cloudModelToken!==token||!target.parent)return;
 if(u.cloudCharacter)u.cloudCharacter.removeFromParent();if(u.cloudHidden)u.cloudHidden.forEach(([o,v])=>o.visible=v);
 const {clone}=await import('three/addons/utils/SkeletonUtils.js');if(u.cloudModelToken!==token)return;
 // A plain clone leaves a rigged model tied to the original skeleton, so it never moves.
 const root=clone(gltf.scene);root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),scale=2.55/(Math.max(size.x,size.y,size.z)||1);
 root.scale.setScalar(scale);root.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 const hidden=[u.body,u.head,u.headShell,u.eye,...(u.eyes||[]),u.face,...(u.limbs||[]),...(u.wings||[]),u.accessory,u.heldWeapon].filter(Boolean);u.cloudHidden=hidden.map(o=>[o,o.visible]);hidden.forEach(o=>o.visible=false);
 target.add(root);u.cloudCharacter=root;const mixer=new THREE.AnimationMixer(root);u.cloudMixer=mixer;const clips=gltf.animations||[];u.cloudActions={};for(const state of ['idle','walk','attack']){const clip=clips.find(c=>c.name.toLowerCase().includes(state));if(clip)u.cloudActions[state]=mixer.clipAction(clip);}const first=u.cloudActions.idle||Object.values(u.cloudActions)[0]||(clips[0]?mixer.clipAction(clips[0]):null);if(first){first.play();u.cloudAction=first;}
 u.cloudProceduralRig=[];
 root.traverse(o=>{if(!o.isBone)return;const n=o.name.toLowerCase();let kind=null;
  if(/(upperarm|lowerarm|forearm|arm|hand)/.test(n))kind='arm';
  else if(/(upleg|thigh|calf|lowerleg|shin|foot|leg)/.test(n))kind='leg';
  else if(/(neck|head)/.test(n))kind='head';
  else if(/tail/.test(n))kind='tail';
  if(kind)u.cloudProceduralRig.push({bone:o,base:o.rotation.clone(),kind,side:/left|_l|\.l/.test(n)?'left':'right'});
 });
 if(clips.length===0&&u.cloudProceduralRig.length===0)console.warn('Cyn GLB has no animation clips or recognizable rig bones');
 const hand=new THREE.Group();hand.name='cyn-weapon-grip';root.add(hand);root.updateMatrixWorld(true);
 const handBone=root.getObjectByName('RightHand')||root.getObjectByName('rightHand')||root.getObjectByName('mixamorigRightHand')||root.getObjectByName('Hand_R')||root.getObjectByName('hand_r')||root.getObjectByName('R_Hand')||root.getObjectByName('hand.R');
 if(handBone&&handBone.isBone){handBone.attach(hand);hand.position.set(0,0,0);hand.rotation.set(0,0,0);}else{target.add(hand);hand.position.set(.38,1.18,.24);hand.rotation.set(0,0,0);hand.scale.setScalar(1);target.updateMatrixWorld(true);root.attach(hand);}
 u.cloudWeaponAnchor=hand;attachCloudWeapon(hand,id,equippedWeaponId(id));
}


// Uzi model import: the selected GLB is stored locally in this browser (IndexedDB).
const UZI_MODEL_DB='copper9-character-models',UZI_MODEL_STORE='models';
function openCharacterModelDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(UZI_MODEL_DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(UZI_MODEL_STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function saveUziModelFile(file){const buffer=await file.arrayBuffer();const db=await openCharacterModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction(UZI_MODEL_STORE,'readwrite');tx.objectStore(UZI_MODEL_STORE).put(buffer,'uzi');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};});}
async function readUziModelFile(){const db=await openCharacterModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction(UZI_MODEL_STORE,'readonly'),req=tx.objectStore(UZI_MODEL_STORE).get('uzi');req.onsuccess=()=>{db.close();resolve(req.result||null)};req.onerror=()=>{db.close();reject(req.error)};});}
async function saveNModelFile(file){const buffer=await file.arrayBuffer();const db=await openCharacterModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction(UZI_MODEL_STORE,'readwrite');tx.objectStore(UZI_MODEL_STORE).put(buffer,'n');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)};});}
async function readNModelFile(){const db=await openCharacterModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction(UZI_MODEL_STORE,'readonly'),req=tx.objectStore(UZI_MODEL_STORE).get('n');req.onsuccess=()=>{db.close();resolve(req.result||null)};req.onerror=()=>{db.close();reject(req.error)};});}


// ---- Maps. Add another entry here to make a new one. ----
const MAPS=[
 {name:'FALLEN CITY',info:'What humans left behind',sky:0x9a9a8e,fog:.012,ground:0x8b8a80,patch:0x55584c,peak:0x5d6266,building:0x8a8178,flake:0xd8d4c8,drift:-.8,theme:'city',bossHp:140,power:1,
  find:'Find the glowing cyan beacon beside the wrecked convoy, then tap USE.',
  buildings:[[-22,-14,11,11,15],[22,-18,11,11,20],[-22,14,11,11,9],[24,18,11,11,13],[-22,-44,11,11,22],[22,-46,11,11,12],[-48,-14,11,11,10],[48,-16,11,11,17],[-48,26,11,11,14],[46,40,11,11,8]],
  enemies:[[14,-4],[-12,18],[36,2],[-36,-28],[8,-34]],boss:[0,-62]},
 {name:'ASSEMBLY WORKS',info:'Where machines build machines',sky:0x6b4a42,fog:.014,ground:0x55504c,patch:0xff6a1f,peak:0x3c2b28,building:0x6a4638,flake:0xffa040,drift:1.6,theme:'factory',bossHp:220,power:1.3,
  find:'Find the glowing cyan beacon at the shutdown console, then tap USE.',
  buildings:[[-36,-18,16,26,9],[36,-18,16,26,9],[-36,26,16,20,8],[36,26,16,20,8],[-16,-48,18,10,13],[18,-48,18,10,13]],
  enemies:[[14,-4],[-14,15],[20,30],[-20,-28],[10,-32],[-18,36],[54,6]],boss:[0,-66]},
 {name:'SERVER CITADEL',info:'The machine mind lives here',sky:0x0c0a1e,fog:.016,ground:0x1f2036,patch:0x4fd8d0,peak:0x17142e,building:0x2a2b48,flake:0xff5a6e,drift:.6,theme:'citadel',bossHp:300,power:1.6,
  find:'Find the glowing cyan beacon at the uplink pylon, then tap USE.',
  buildings:[[-18,-17,7,14,11],[18,-17,7,14,11],[-36,-22,7,16,14],[36,-22,7,16,14],[-18,22,7,16,9],[18,22,7,16,9],[-36,22,7,16,12],[36,22,7,16,12]],
  enemies:[[9,-6],[-9,16],[27,0],[-27,0],[8,-36],[-8,34],[-48,-40],[48,38]],boss:[0,-52]},
 {name:'FROSTBITE OUTPOST',info:'A buried colony on the frozen ridge',sky:0x9cb7c8,fog:.013,ground:0x8198a5,patch:0x4b7588,peak:0x405a6c,building:0x607887,flake:0xe7f7ff,drift:1.2,theme:'frost',bossHp:190,power:1.15,
  find:'Find the beacon beside the collapsed relay station, then tap USE.',
  buildings:[[-30,-20,14,18,12],[28,-22,12,20,17],[-32,24,18,14,10],[30,28,16,18,14],[-4,-48,18,12,16],[48,-2,12,18,9]],
  enemies:[[12,-5],[-14,18],[36,5],[-38,-25],[8,-35],[-28,42],[48,32]],boss:[0,-68]},
 {name:'DISASSEMBLY PLANT',info:'A derelict factory still running',sky:0x563b36,fog:.016,ground:0x48403d,patch:0xd65b25,peak:0x332523,building:0x69483c,flake:0xffb27b,drift:1.8,theme:'plant',bossHp:260,power:1.35,
  find:'Locate the cyan control beacon at the central conveyor, then tap USE.',
  buildings:[[-42,-22,18,30,13],[42,-22,18,30,13],[-42,30,18,22,10],[42,30,18,22,11],[-12,-52,20,12,18],[16,-52,20,12,18],[0,20,12,18,12]],
  enemies:[[15,-5],[-15,15],[30,34],[-30,-32],[12,-35],[-22,42],[50,5],[-52,8]],boss:[0,-72]},
 {name:'NULL RESEARCH LAB',info:'A sealed Solver research complex',sky:0x101b2b,fog:.019,ground:0x273443,patch:0x8b3e70,peak:0x1b2639,building:0x35475b,flake:0xc8d9ef,drift:.35,theme:'lab',bossHp:340,power:1.55,
  find:'Find the research beacon in the center of the containment ring, then tap USE.',
  buildings:[[-28,-26,12,20,15],[28,-26,12,20,15],[-42,12,14,18,12],[42,12,14,18,12],[-18,42,18,12,10],[18,42,18,12,10],[-48,-48,12,12,18],[48,-48,12,12,18]],
  enemies:[[12,-8],[-12,10],[34,2],[-34,2],[8,-42],[-8,35],[-50,30],[50,30]],boss:[0,-64]},
 {name:'ABSOLUTE FACILITY',info:'The last door leads to Cyn',sky:0x170d20,fog:.022,ground:0x21172b,patch:0x8e244f,peak:0x100b19,building:0x35233f,flake:0xff748f,drift:.15,theme:'absolute',bossHp:520,power:1.85,cynBoss:true,
  find:'Reach the sealed Solver chamber and activate the central beacon.',
  buildings:[[-24,-28,14,22,18],[24,-28,14,22,18],[-42,8,12,20,15],[42,8,12,20,15],[-22,42,18,14,13],[22,42,18,14,13],[-52,-48,14,14,20],[52,-48,14,14,20]],
  enemies:[[12,-8],[-12,10],[34,2],[-34,2],[8,-42],[-8,35],[-50,30],[50,30],[0,48]],boss:[0,-72]}
];
MAPS.push({name:'ABANDONED LABORATORY',info:'A sealed research wing where the Solver escaped containment',sky:0x100b20,fog:.021,ground:0x242536,patch:0x792b9f,peak:0x171323,building:0x343047,flake:0xc58cff,drift:.2,theme:'stalker-lab',bossHp:430,power:1.7,find:'Reach the containment chamber and activate the violet research beacon.',buildings:[[-32,-24,18,22,16],[32,-24,18,22,16],[-44,22,16,22,12],[44,22,16,22,12],[-18,52,22,12,10],[18,52,22,12,10],[-52,-52,14,14,20],[52,-52,14,14,20]],enemies:[[14,-8],[-14,10],[36,2],[-36,2],[8,-42],[-8,35],[-50,30],[50,30]],boss:[0,-68]});
MAPS.push({name:'FORGOTTEN OUTPOST',info:'A quiet worker shelter hiding a corrupted Solver specimen',sky:0x100b20,fog:.018,ground:0x25252d,patch:0x67258d,peak:0x171321,building:0x343047,flake:0xd49aff,drift:.16,theme:'forgotten-worker',bossHp:560,power:1.75,find:'Activate the shelter beacon, then approach the lone worker.' ,buildings:[[-28,-24,18,18,14],[28,-24,18,18,14],[-42,20,16,20,12],[42,20,16,20,12],[-16,48,22,12,10],[16,48,22,12,10]],enemies:[[14,-8],[-14,10],[36,2],[-36,2],[8,-42],[-8,35]],boss:[0,-62]});
MAPS.push(ESTATE_MAP);
const progress={unlocked:1,map:0,skin:'worker',cynUnlocked:false,tessaUnlocked:false,secretUnlocked:false};
try{Object.assign(progress,JSON.parse(localStorage.getItem('copper9-progress')||'{}'))}catch(e){}
progress.cynUnlocked=progress.cynUnlocked===true;
progress.tessaUnlocked=progress.tessaUnlocked===true;
try{if(localStorage.getItem('copper9-estate-unlocked')==='true')progress.secretUnlocked=true}catch(e){}
progress.secretUnlocked=progress.secretUnlocked===true;
// The secret estate is an independently unlocked bonus map, not part of the normal campaign count.
if(progress.secretUnlocked){progress.unlocked=Math.max(Number(progress.unlocked)||1,MAPS.length);try{localStorage.setItem('copper9-progress',JSON.stringify(progress))}catch(e){}}
// Mission definitions changed; clear only old per-map checkpoints, not unlocked maps or characters.
if(progress.questVersion!==2){progress.checkpoints={};progress.questVersion=2;try{localStorage.setItem('copper9-progress',JSON.stringify(progress))}catch(e){}}
if(!progress.cynUnlocked&&progress.skin==='cyn')progress.skin='worker';if(!progress.tessaUnlocked&&progress.skin==='tessa')progress.skin='worker';
// Reload to apply a new map or setting, without sitting through the intro again.
function reloadToMenu(){try{sessionStorage.setItem('copper9-skip-intro','1')}catch(e){}location.reload()}
function saveProgress(){if(progress.erased)return;try{localStorage.setItem('copper9-progress',JSON.stringify(progress))}catch(e){}}
// The standalone terminal in index.html writes the unlock to localStorage.
const joinParams=new URLSearchParams(location.search),joinCode=joinParams.get('join'),joinMap=Number(joinParams.get('map'));
const mapIndex=joinCode&&MAPS[joinMap]?joinMap:Math.max(0,Math.min(progress.map,progress.unlocked-1,MAPS.length-1));
const MAP=MAPS[mapIndex];
const scene = new THREE.Scene();
scene.background = new THREE.Color(MAP.sky);
scene.fog = new THREE.FogExp2(MAP.sky, MAP.fog);
const camera = new THREE.PerspectiveCamera(68, innerWidth/innerHeight, .1, 260);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; $('game').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xcfeeff,0x35465a,2.0));
const sun=new THREE.DirectionalLight(0xd9efff,2.2); sun.position.set(-35,55,25); sun.castShadow=true; sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-65;sun.shadow.camera.right=65;sun.shadow.camera.top=65;sun.shadow.camera.bottom=-65;scene.add(sun);
const mats={snow:new THREE.MeshStandardMaterial({color:MAP.ground,roughness:.96}),ice:new THREE.MeshStandardMaterial({color:MAP.patch,emissive:MAP.theme==='colony'?0x000000:MAP.patch,emissiveIntensity:.45,roughness:.3,metalness:.25}),dark:new THREE.MeshStandardMaterial({color:0x182534,metalness:.72,roughness:.4}),metal:new THREE.MeshStandardMaterial({color:0x788c9a,metalness:.75,roughness:.32}),yellow:new THREE.MeshStandardMaterial({color:0xffc75d,emissive:0x553000}),cyan:new THREE.MeshStandardMaterial({color:0x73e9f2,emissive:0x176a78}),red:new THREE.MeshStandardMaterial({color:0xff526d,emissive:0x771629}),black:new THREE.MeshStandardMaterial({color:0x080d17}),white:new THREE.MeshStandardMaterial({color:0xe5edf1}),peak:new THREE.MeshStandardMaterial({color:MAP.peak,roughness:.8,flatShading:true}),building:new THREE.MeshStandardMaterial({color:MAP.building,metalness:.45,roughness:.8})};
const ground=new THREE.Mesh(new THREE.PlaneGeometry(220,220),mats.snow);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
// Frosted ground patches and industrial debris
for(let i=0;i<95;i++){const r=1+Math.random()*4;const m=new THREE.Mesh(new THREE.CircleGeometry(r,7),i%3===0?mats.ice:mats.snow);m.rotation.x=-Math.PI/2;m.position.set((Math.random()-.5)*190,.018,(Math.random()-.5)*190);m.scale.y=.55;scene.add(m)}
function box(x,y,z,sx,sy,sz,mat,rot=0){const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);o.position.set(x,y,z);o.rotation.y=rot;o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
function cylinder(x,y,z,r1,r2,h,mat){const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,8),mat);o.position.set(x,y,z);o.castShadow=true;scene.add(o);return o}
// Colony structures
const buildings=[],cameraBlockers=[];
for(const [x,z,w,d,h] of MAP.buildings){
 const b=box(x,h/2,z,w,h,d,mats.building,Math.random()*.18);buildings.push({x,z,w,d});cameraBlockers.push(b);
 for(let k=0;k<3;k++){box(x-w*.3+k*w*.3,h*.55,z-d/2-.06,1.7,.5,.12,mats.cyan);}
 cameraBlockers.push(box(x,h+.35,z,w+.8,.35,d+.8,mats.dark));
 for(let k=0;k<4;k++)box(x-w/2+.5+k*(w-1)/3,1.6,z-d/2-.08,.35,2,.2,mats.yellow);
}
// crashed transport / beacon landmark
if(MAP.theme==='city'){box(0,1.2,-12,10,2.4,5,mats.dark,.3);box(0,2.7,-12,5,.5,3,mats.metal,.3);}
else if(MAP.theme==='factory'){box(0,.6,-12,6,1.2,3,mats.metal);box(0,1.8,-12.8,5,1.4,.4,mats.dark);for(let k=-2;k<=2;k++)box(k*.9,2,-12.55,.6,.5,.12,k%2?mats.red:mats.yellow);}
else if(MAP.theme==='frost'){box(0,.7,-12,8,1.4,5,mats.ice);for(let x=-2;x<=2;x+=2)cylinder(x,2.4,-12,.12,.3,3,mats.metal);}
else if(MAP.theme==='plant'){box(0,.6,-12,10,1.2,4,mats.dark);for(let x=-3;x<=3;x+=2)cylinder(x,2.4,-12,.35,.35,2.4,mats.red);}
else if(MAP.theme==='lab'||MAP.theme==='stalker-lab'){cylinder(0,.5,-12,4,4,1,mats.dark);for(let a=0;a<6;a++){const p=box(Math.cos(a*Math.PI/3)*3,2,-12+Math.sin(a*Math.PI/3)*3,.3,4,.3,mats.red);p.rotation.z=.2}}
else if(MAP.theme==='absolute'){cylinder(0,.5,-12,5,5,1,mats.black);const seal=new THREE.Mesh(new THREE.TorusGeometry(4,.35,10,48),mats.red);seal.rotation.x=Math.PI/2;seal.position.set(0,1.2,-12);scene.add(seal);}
else{cylinder(0,.4,-12,3.4,4,.8,mats.dark);cylinder(0,2,-12,.6,1.4,2.6,mats.metal);}
cylinder(0,4,-12,.18,.18,2,mats.cyan);const beacon= new THREE.PointLight(0x65eaff,3,22);beacon.position.set(0,4,-12);scene.add(beacon);
for(let i=0;i<22;i++){const x=(Math.random()-.5)*150,z=(Math.random()-.5)*150;if(Math.hypot(x,z)<18||MAP.theme!=='city')continue;const h=1+Math.random()*3;const a=box(x,h/2,z,.5+Math.random()*1.2,h,.5+Math.random()*1.2,mats.dark,Math.random()*2);a.rotation.z=(Math.random()-.5)*.5;}
// Distant mountains
for(let i=0;i<(MAP.theme==='citadel'?0:26);i++){const a=i/26*Math.PI*2;const r=91;const m=new THREE.Mesh(new THREE.ConeGeometry(8+Math.random()*8,15+Math.random()*20,5),mats.peak);m.position.set(Math.cos(a)*r,5,Math.sin(a)*r);m.castShadow=true;scene.add(m)}
// snow particles
const snowGeo=new THREE.BufferGeometry(), snowPos=[];for(let i=0;i<900;i++)snowPos.push((Math.random()-.5)*100,Math.random()*35,(Math.random()-.5)*100);snowGeo.setAttribute('position',new THREE.Float32BufferAttribute(snowPos,3));const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:MAP.flake,size:.12,transparent:true,opacity:.8}));scene.add(snow);

// ---- Extra world detail ----
const blocked=(x,z,pad=1)=>buildings.some(b=>Math.abs(x-b.x)<b.w/2+pad&&Math.abs(z-b.z)<b.d/2+pad);
// Keep mission markers and rings in walkable outdoor space.
function safeQuestSpot(x,z){
 const clamp=v=>THREE.MathUtils.clamp(v,-72,72);x=clamp(x);z=clamp(z);
 if(!blocked(x,z,2.8))return [x,z];
 for(let radius=3;radius<=30;radius+=3){
  const steps=Math.max(8,Math.round(radius*2));
  for(let i=0;i<steps;i++){const a=i/steps*Math.PI*2,px=clamp(x+Math.cos(a)*radius),pz=clamp(z+Math.sin(a)*radius);if(!blocked(px,pz,2.8))return [px,pz]}
 }
 let best=null,bestD=Infinity;
 for(let gx=-70;gx<=70;gx+=3)for(let gz=-70;gz<=70;gz+=3){if(blocked(gx,gz,2.8))continue;const d=(gx-x)**2+(gz-z)**2;if(d<bestD){bestD=d;best=[gx,gz]}}
 return best||[0,0];
}
function scatter(n,fn,clear=12){for(let i=0,made=0;made<n&&i<n*20;i++){const x=(Math.random()-.5)*150,z=(Math.random()-.5)*150;if(Math.hypot(x,z-2)<clear||blocked(x,z,2))continue;fn(x,z);made++}}
// Doors, window rows, corner trim and rooftop gear on every building
for(const [x,z,w,d,h] of MAP.buildings){
 const front=z+d/2+.08;
 box(x,1.5,front,2.4,3,.16,mats.dark);box(x,3.15,front,2.8,.2,.3,mats.yellow);
 for(let y=4.6;y<h-1;y+=2.6)for(let k=-1;k<=1;k++){box(x+k*w*.3,y,front,1.5,.8,.12,Math.random()<.65?mats.cyan:mats.black);box(x+w/2+.06,y,z+k*d*.3,.12,.8,1.5,Math.random()<.5?mats.cyan:mats.black)}
 for(const sx of [-1,1])for(const sz of [-1,1])box(x+sx*w/2,h/2,z+sz*d/2,.45,h,.45,mats.metal);
 box(x-w*.2,h+1,z,2.6,1,2,mats.metal);cylinder(x+w*.28,h+2.2,z-d*.2,.07,.12,3.6,mats.dark);box(x+w*.28,h+4.1,z-d*.2,.3,.3,.3,mats.red);
}
const solid=o=>(o.receiveShadow=true,o);
if(MAP.theme==='city'){
 // Cracked roads, abandoned cars, street lamps, broken rooftops and a fallen billboard
 const road=new THREE.MeshStandardMaterial({color:0x34353a,roughness:1});
 for(const [x,z,w,d] of [[0,0,12,170],[0,-30,170,9],[0,30,170,9]]){const r=solid(new THREE.Mesh(new THREE.PlaneGeometry(w,d),road));r.rotation.x=-Math.PI/2;r.position.set(x,w<d?.04:.05,z);scene.add(r)}
 for(let z=-80;z<=80;z+=7)box(0,.07,z,.3,.04,2.6,mats.yellow);
 const paint=[0x8a3b32,0x3d5c73,0xb08a3a,0x6d7468].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.7,metalness:.4}));
 for(const [x,z,a] of [[-4,22,.2],[4,31,1.4],[-3,-24,2.9],[5,-40,.7],[-30,-30,1.6],[34,-29,1.2],[40,30,1.8],[-40,31,1.4],[3,48,.1]]){const m=paint[Math.floor(Math.random()*4)];box(x,.75,z,2.1,.8,4.2,m,a);box(x,1.45,z,1.8,.65,2,mats.black,a)}
 for(const x of [-7,7])for(let z=-58;z<=56;z+=19){cylinder(x,2.6,z,.1,.16,5.2,mats.dark);box(x-Math.sign(x)*.7,5.2,z,1.6,.14,.3,mats.metal)}
 for(const [x,z,w,d,h] of MAP.buildings)for(let k=0;k<6;k++){const s=1+Math.random()*3;box(x+(Math.random()-.5)*(w-2),h+s/2,z+(Math.random()-.5)*(d-2),.6+Math.random()*2,s,.6,mats.building,Math.random()*3)}
 cylinder(-12,3,-30,.3,.3,6,mats.metal);const board=box(-11,6.4,-30,9,3.6,.3,mats.white);board.rotation.z=-.28;box(-11,6.4,-29.8,6,.5,.1,mats.red).rotation.z=-.28;
 scatter(45,(x,z)=>{for(let k=0;k<4;k++)box(x+Math.random()*2-1,.25,z+Math.random()*2-1,.4+Math.random(),.5,.4+Math.random(),mats.building,Math.random()*3)},14);
}else if(MAP.theme==='factory'){
 // Conveyor lines carrying half-built drones, robot arms, chimneys and pipes
 for(const x of [-18,22]){box(x,.55,2,3,.5,70,mats.dark);for(let z=-32;z<=36;z+=2)box(x,.84,z,2.7,.08,.5,mats.metal);for(const s of [-1.6,1.6])box(x+s,.95,2,.2,.3,70,mats.yellow);
  for(let z=-28;z<=32;z+=10){box(x,1.45,z,.8,1,.5,mats.metal);box(x,2.3,z,.7,.6,.6,mats.black);box(x,2.35,z+.33,.4,.12,.05,mats.red)}
  for(let z=-23;z<=27;z+=20){const bx=x+Math.sign(x)*3.4;cylinder(bx,1.2,z,.5,.8,2.4,mats.metal);const lower=box(bx-Math.sign(x)*.9,3.2,z,.5,3,.5,mats.yellow);lower.rotation.z=Math.sign(x)*.7;box(bx-Math.sign(x)*2.6,4.2,z,2.6,.45,.45,mats.yellow);cylinder(x,3.6,z,.08,.2,1,mats.dark)}}
 scatter(14,(x,z)=>{const h=9+Math.random()*9;cylinder(x,h/2,z,.9,1.5,h,mats.dark);cylinder(x,h,z,1.05,1.05,.6,mats.red)},40);
 for(const z of [-36,44]){for(let x=-52;x<=52;x+=13)cylinder(x,3,z,.2,.2,6,mats.dark);const p=cylinder(0,6,z,.7,.7,108,mats.metal);p.rotation.z=Math.PI/2}
 scatter(30,(x,z)=>{cylinder(x,.7,z,.5,.5,1.4,mats.dark);cylinder(x,1.05,z,.53,.53,.14,mats.yellow)},16);
}else if(MAP.theme==='frost'){
 // Frostbite: ice ridges, frozen ravines, antenna masts and scattered ice spires.
 const iceWall=new THREE.MeshStandardMaterial({color:0x9ed9ec,metalness:.18,roughness:.24,transparent:true,opacity:.78});
 for(let side of [-1,1])for(let z=-68;z<=68;z+=17){const h=5+Math.random()*8;const shard=new THREE.Mesh(new THREE.ConeGeometry(3+Math.random()*2,h,5),iceWall);shard.position.set(side*(36+Math.random()*13),h/2,z);shard.rotation.z=(Math.random()-.5)*.25;scene.add(shard)}
 for(let z=-55;z<=55;z+=22){box(-18,1.4,z,2.2,2.8,3,mats.dark);box(18,1.4,z,2.2,2.8,3,mats.dark);for(let x of [-18,18]){cylinder(x,6,z,.12,.22,9,mats.metal);box(x,10,z,.8,.18,.8,mats.cyan)}}
 scatter(42,(x,z)=>{const h=1+Math.random()*5;const q=new THREE.Mesh(new THREE.ConeGeometry(.6+Math.random(),h,5),iceWall);q.position.set(x,h/2,z);scene.add(q)},18);
}else if(MAP.theme==='plant'){
 // Disassembly plant: overhead gantries, scrap crushers, cutting lasers and wreck piles.
 for(const z of [-42,-12,18,48]){for(const x of [-42,42]){cylinder(x,8,z,.35,.35,16,mats.dark);box(0,16,z,86,.8,1.2,mats.metal);for(let x2=-36;x2<=36;x2+=12){const hook=box(x2,12,z,.35,7,.35,mats.yellow);hook.rotation.z=.12;box(x2,8.4,z,2.8,.35,2.8,mats.red)}}}
 for(const x of [-26,26])for(let z=-45;z<=45;z+=18){box(x,1.2,z,7,2.4,5,mats.dark);for(let k=-2;k<=2;k++)box(x+k*1.2,2.6,z,.65,.45,5,mats.metal)}
 scatter(36,(x,z)=>{for(let k=0;k<4;k++){const h=.5+Math.random()*2;box(x+(Math.random()-.5)*2,h/2,z+(Math.random()-.5)*2,1+Math.random()*2,h,1+Math.random()*2,mats.building,Math.random()*3)}},17);
}else if(MAP.theme==='lab'){
 // Null lab: sealed containment pods, specimen tubes, hazard grids and broken glass.
 for(let x=-48;x<=48;x+=16)for(let z=-48;z<=48;z+=24){cylinder(x,3,z,1.4,1.4,6,mats.dark);cylinder(x,3,z,.95,.95,5,mats.cyan);cylinder(x,5.8,z,1.5,1.5,.25,mats.red);}
 for(let k=-60;k<=60;k+=15){box(k,.05,-8,.18,.04,120,mats.red);box(0,.06,k,120,.04,.18,mats.cyan)}
 for(let x of [-52,52])for(let z of [-48,0,48]){box(x,5,z,1,10,1,mats.metal);box(x,10.2,z,4,.4,4,mats.red)}
 scatter(30,(x,z)=>{const h=2+Math.random()*5;const shard=new THREE.Mesh(new THREE.OctahedronGeometry(h*.45),mats.ice);shard.position.set(x,h/2,z);shard.scale.y=1.8;scene.add(shard)},18);
}else if(MAP.theme==='stalker-lab'){
 // Abandoned lab set dressing: broken specimen tubes, violet hazard strips and suspended containment hardware.
 const violet=new THREE.MeshStandardMaterial({color:0x9b4cff,emissive:0x5b1599,emissiveIntensity:1.1,metalness:.35,roughness:.3});
 const glass=new THREE.MeshStandardMaterial({color:0x7ed9e8,emissive:0x164b64,transparent:true,opacity:.2,metalness:.25,roughness:.12});
 for(let x=-48;x<=48;x+=16)for(let z=-48;z<=48;z+=24){
  const broken=Math.random()<.38;cylinder(x,2.7,z,1.45,1.45,5.4,mats.dark);
  if(!broken)cylinder(x,2.7,z,1.08,1.08,4.7,glass);
  cylinder(x,5.55,z,1.5,1.5,.22,violet);
  if(broken)for(let k=0;k<5;k++){const shard=new THREE.Mesh(new THREE.ConeGeometry(.18,.9,4),glass);shard.position.set(x+(Math.random()-.5)*2,1+Math.random()*2,z+(Math.random()-.5)*2);shard.rotation.z=Math.random()*2;scene.add(shard)}
 }
 for(let k=-60;k<=60;k+=12){box(k,.045,-8,.16,.035,120,violet);box(0,.05,k,120,.035,.16,mats.red)}
 for(const side of [-1,1]){for(let z=-50;z<=48;z+=18){box(side*56,5,z,.8,10,.8,mats.metal);box(side*56,10.2,z,3,.35,3,violet)}for(let z=-42;z<=42;z+=21){const cable=cylinder(side*(12+Math.random()*4),8,z,.07,.07,18,mats.dark);cable.rotation.z=Math.PI/2}}
 for(let x=-2;x<=2;x++)box(x*5,7,18,4,.45,9,mats.dark,(Math.random()-.5)*.12);
 const seal=new THREE.Mesh(new THREE.TorusGeometry(10,.28,8,64),violet);seal.rotation.x=Math.PI/2;seal.position.set(0,.18,-38);scene.add(seal);
 const core=new THREE.Mesh(new THREE.IcosahedronGeometry(2.2,1),violet);core.position.set(0,6,-38);scene.add(core);
 scatter(34,(x,z)=>{const h=.4+Math.random()*2.2;box(x,h/2,z,.7+Math.random()*1.5,h,.7+Math.random()*1.5,mats.dark,Math.random()*3)},16);
}else if(MAP.theme==='absolute'){
 // Absolute Facility: a vast ritual chamber with fractured rings, black spires and Solver rifts.
 for(let r of [16,27,40]){const ring=new THREE.Mesh(new THREE.TorusGeometry(r,.42,8,100),r===27?mats.red:mats.cyan);ring.rotation.x=Math.PI/2;ring.position.y=.12;scene.add(ring)}
 for(let i=0;i<12;i++){const a=i*Math.PI/6,x=Math.cos(a)*48,z=Math.sin(a)*48,h=10+Math.random()*13;const spire=box(x,h/2,z,3,h,3,mats.dark,a);box(x,h+.2,z,3.5,.3,3.5,mats.red,a);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,14,6),mats.red);beam.position.set(x/2,h/2,z/2);beam.rotation.z=Math.atan2(x,z);scene.add(beam)}
 for(let i=0;i<7;i++){const r=7+i*3;const arc=new THREE.Mesh(new THREE.TorusGeometry(r,.16,6,48,Math.PI*.72),i%2?mats.red:mats.cyan);arc.rotation.x=Math.PI/2;arc.rotation.z=i*.73;arc.position.set(0,.35+i*.08,-38);scene.add(arc)}
 cylinder(0,8,-78,2,7,16,mats.black);const core=new THREE.Mesh(new THREE.IcosahedronGeometry(4,1),mats.red);core.position.set(0,18,-78);scene.add(core);
}else if(MAP.theme==='elliott'){
 // Elliott Estate grounds, mansion, hidden cellar hatch and laboratory yard.
 buildEstate({THREE,scene,mats,box,cylinder,scatter});
}else{
 // Glowing circuit floor, cables, sentry pylons and the central mind tower
 for(let k=-72;k<=72;k+=12){box(k,.03,0,.12,.02,150,mats.cyan);box(0,.035,k,150,.02,.12,mats.cyan)}
 for(const [x,z,w,dp,h] of MAP.buildings){for(let y=1;y<h;y+=1.4)for(const s of [-1,1])box(x+s*(w/2+.05),y,z,.08,.16,dp-1.5,Math.random()<.5?mats.red:mats.cyan);const c=cylinder(x/2,h-1,z,.12,.12,Math.abs(x),mats.black);c.rotation.z=Math.PI/2}
 cylinder(0,14,-78,3,8,28,mats.building);
 const rings=[9,7,5].map((r,i)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,.45,8,40),i===1?mats.cyan:mats.red);m.position.set(0,20+i*6,-78);m.rotation.x=Math.PI/2+(i-1)*.25;scene.add(m);return m});
 const core=new THREE.Mesh(new THREE.IcosahedronGeometry(3.4,0),mats.red);core.position.set(0,33,-78);scene.add(core);
 for(const x of [-9,9])for(let z=-42;z<=42;z+=14){cylinder(x,1.6,z,.15,.45,3.2,mats.metal);const o=new THREE.Mesh(new THREE.OctahedronGeometry(.42),mats.red);o.position.set(x,3.7,z);scene.add(o)}
 scatter(35,(x,z)=>{const h=.6+Math.random()*2.4;box(x,h/2,z,1.1,h,1.1,mats.building);box(x,h+.08,z,.9,.12,.9,mats.cyan)},16);
}

function makeDrone(kind='worker',color=0xe7edf1){
 const g=new THREE.Group(),shell=new THREE.MeshStandardMaterial({color,metalness:.48,roughness:.38}),darkShell=new THREE.MeshStandardMaterial({color:0x18212d,metalness:.66,roughness:.3}),jointMat=new THREE.MeshStandardMaterial({color:0x596b79,metalness:.78,roughness:.28}),glowMat=new THREE.MeshStandardMaterial({color:kind==='enemy'?0xff526d:0xffd15c,emissive:kind==='enemy'?0xff173d:0xffa51e,emissiveIntensity:1.25,metalness:.25,roughness:.2});
 const add=(p,geo,mat,pos,scale)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(scale)m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;p.add(m);return m};
 const sphere=(p,mat,pos,scale)=>add(p,new THREE.SphereGeometry(1,24,16),mat,pos,scale),capsule=(p,mat,pos,rad,len)=>add(p,new THREE.CapsuleGeometry(rad,len,6,12),mat,pos);
 const body=new THREE.Group();body.position.y=1.25;g.add(body);
 const cyl=(p,mat,pos,top,bottom,h)=>add(p,new THREE.CylinderGeometry(top,bottom,h,20),mat,pos);
 // Torso: one rounded chest, a narrow waist and a solid pelvis that the legs plug into.
 const bodyShell=add(body,new THREE.CylinderGeometry(.27,.19,.4,24),shell,[0,.13,0],[1,1,.66]);
 add(bodyShell,new THREE.SphereGeometry(.27,24,12,0,Math.PI*2,0,Math.PI/2),shell,[0,.2,0],[1,.42,1]);
 sphere(body,darkShell,[0,.16,.14],[.15,.11,.05]);
 cyl(body,jointMat,[0,-.14,0],.11,.11,.16).scale.z=.8;
 sphere(body,shell,[0,-.27,0],[.22,.12,.15]);
 // Neck fills the space between chest and head.
 cyl(g,jointMat,[0,1.72,0],.075,.095,.24);
 const head=new THREE.Group();head.position.set(0,2.02,0);g.add(head);
 const headShell=sphere(head,darkShell,[0,0,0],[.34,.285,.285]);
 add(head,new THREE.SphereGeometry(1,28,18),new THREE.MeshStandardMaterial({color:0x080d18,metalness:.62,roughness:.18}),[0,-.015,.19],[.29,.2,.15]);
 const eyeL=sphere(head,glowMat,[-.13,.01,.33],[.085,.06,.03]),eyeR=sphere(head,glowMat,[.13,.01,.33],[.085,.06,.03]);
 for(const side of [-1,1])sphere(head,jointMat,[side*.33,-.01,0],[.05,.09,.09]);
 const limbs=[];for(const side of [-1,1]){
  // Leg: hip, thigh, knee, shin, ankle and a foot that rests on the ground.
  const leg=new THREE.Group();leg.position.set(side*.135,.94,0);g.add(leg);limbs.push(leg);
  sphere(leg,jointMat,[0,0,0],[.095,.095,.095]);
  cyl(leg,shell,[0,-.22,0],.095,.07,.38);
  sphere(leg,jointMat,[0,-.44,0],[.075,.075,.075]);
  const shin=new THREE.Group();shin.position.set(0,-.44,0);leg.add(shin);leg.userData.shin=shin;
  cyl(shin,shell,[0,-.2,0],.08,.055,.36);
  sphere(shin,jointMat,[0,-.39,0],[.06,.06,.06]);
  sphere(shin,darkShell,[0,-.44,.06],[.095,.06,.17]);
  // Arm: shoulder, upper arm, elbow, forearm and a simple three-finger hand.
  const arm=new THREE.Group();arm.position.set(side*.34,1.53,0);g.add(arm);limbs.push(arm);
  sphere(arm,shell,[0,0,0],[.105,.105,.105]);
  cyl(arm,shell,[side*.02,-.19,0],.07,.052,.32).rotation.z=side*.06;
  sphere(arm,jointMat,[side*.035,-.37,0],[.058,.058,.058]);
  cyl(arm,shell,[side*.04,-.54,.015],.062,.045,.3);
  sphere(arm,jointMat,[side*.04,-.7,.03],[.047,.047,.047]);
  sphere(arm,darkShell,[side*.04,-.78,.045],[.07,.085,.055]);
  for(let f=-1;f<=1;f++)capsule(arm,darkShell,[side*.04+f*.04,-.875,.055],.018,.055).rotation.z=f*.12;
  capsule(arm,darkShell,[-side*.04,-.805,.075],.02,.05).rotation.z=side*.7;
 } const wings=[];for(const side of [-1,1]){const wing=new THREE.Group();wing.position.set(side*.3,1.72,-.2);wing.rotation.z=side*.24;g.add(wing);wings.push(wing);add(wing,new THREE.BoxGeometry(.09,.58,.1),jointMat,[side*.12,0,-.12]);for(let k=0;k<3;k++){const f=add(wing,new THREE.BoxGeometry(.11,.29,.58-k*.09),darkShell,[side*(.16+k*.1),-.08-k*.12,-.34-k*.12]);f.rotation.z=side*(.16+k*.13);f.rotation.x=-.12} sphere(wing,shell,[0,.2,.02],[.11,.11,.11]);wing.visible=false}
 const accessory=new THREE.Group();g.add(accessory);g.userData={body,head,bodyShell,headShell,eye:eyeL,eyes:[eyeL,eyeR],limbs,wings,accessory,kind,attackTimer:0,animPhase:Math.random()*Math.PI*2};return g;
}
// Procedural character animation: idle breathing, walk cycle, wing motion and attack swing.
function animateDrone(mesh,time,moveAmount=0,dt=0){
 const u=mesh.userData;if(!u)return;
 // Meshy Uzi is a single, unrigged mesh, so animate the complete model procedurally.
 const importedModel=selectedSkin==='n'?u.importedNModel:selectedSkin==='uzi'?u.importedUziModel:null;
 if(importedModel){
  const model=importedModel,base=model.userData.animBase||{y:1.28,rx:0,ry:0,rz:0};
  const phase=time*(moveAmount>0?10:2.1)+(model.userData.animPhase||0),stride=Math.max(0,Math.min(1,moveAmount));
  const step=Math.sin(phase),importedIdleMotion=Math.sin(phase);
  model.position.y=base.y+Math.abs(step)*.075*stride+importedIdleMotion*.018*(1-stride);
  model.rotation.x=base.rx-.08*stride+Math.sin(phase*2)*.025*stride;
  model.rotation.y=base.ry+Math.sin(time*.8+(model.userData.animPhase||0))*.035;
  model.rotation.z=base.rz+Math.sin(phase)*.055*stride+Math.sin(time*1.1)*.018*(1-stride);
  const p=model.userData.rigParts||{},swing=Math.sin(phase)*stride,idleMotion=Math.sin(time*1.7+(model.userData.animPhase||0));
  (p.leftArm||[]).forEach(part=>{part.rotation.x=-swing*.62+idleMotion*.025;part.rotation.z=.025+Math.sin(time*1.3)*.012});
  (p.rightArm||[]).forEach(part=>{part.rotation.x=swing*.62-idleMotion*.025;part.rotation.z=-.025-Math.sin(time*1.3)*.012});
  (p.leftLeg||[]).forEach(part=>{part.rotation.x=swing*.72});
  (p.rightLeg||[]).forEach(part=>{part.rotation.x=-swing*.72});
  (p.head||[]).forEach(part=>{part.rotation.x=Math.sin(time*1.4)*.025;part.rotation.z=Math.sin(time*1.1)*.03});
  (p.torso||[]).forEach(part=>{part.rotation.x=Math.sin(phase*2)*.018*stride;part.rotation.z=Math.sin(time*1.2)*.012});
  (p.tail||[]).forEach(part=>{if(importedModel===u.importedNModel){part.rotation.z=Math.sin(time*2.4+(model.userData.animPhase||0))*.20;part.rotation.y=Math.sin(time*1.8+(model.userData.animPhase||0))*.07}else{part.rotation.x=Math.sin(time*2.4+(model.userData.animPhase||0))*.10;part.rotation.y=Math.sin(time*1.8+(model.userData.animPhase||0))*.14}});
  (p.coat||[]).forEach(part=>{part.rotation.x=Math.sin(time*2.1+(model.userData.animPhase||0))*.045;part.rotation.y=Math.sin(time*1.6+(model.userData.animPhase||0))*.035});
  return;
 }
 if(!u.limbs)return;
 const phase=time*10+u.animPhase;const stride=Math.max(0,Math.min(1,moveAmount));
 const swing=Math.sin(phase)*stride;
 // limbs are ordered left leg, left arm, right leg, right arm
 u.limbs[0].rotation.x=swing*.72;u.limbs[2].rotation.x=-swing*.72;
 if(u.limbs[0].userData.shin)u.limbs[0].userData.shin.rotation.x=.12+Math.max(0,swing)*.42;
 if(u.limbs[2].userData.shin)u.limbs[2].userData.shin.rotation.x=.12+Math.max(0,-swing)*.42;
 u.limbs[1].rotation.x=-swing*.48;u.limbs[3].rotation.x=-.16+swing*.48;
 if(u.heldWeapon)u.heldWeapon.rotation.z=Math.sin(time*1.7+u.animPhase)*.025;
 const droneIdleMotion=Math.sin(time*2.1+u.animPhase);
 u.body.position.y=1.25+Math.abs(Math.sin(phase))*.055*stride+droneIdleMotion*.018*(1-stride);
 u.head.rotation.x=Math.sin(time*1.4+u.animPhase)*.025;
 u.head.rotation.z=Math.sin(time*1.1+u.animPhase)*.035;
 u.wings.forEach((wing,i)=>{const side=i===0?-1:1;wing.rotation.z=side*(.25+Math.sin(time*7+u.animPhase)*(.035+stride*.16));wing.rotation.x=Math.sin(time*7+u.animPhase)*(.025+stride*.08)});
 if(u.attackTimer>0){u.attackTimer=Math.max(0,u.attackTimer-dt);const pulse=u.attackTimer/.34;u.limbs[3].rotation.x=-1.45*pulse;u.limbs[3].rotation.z=-.22*pulse;u.body.rotation.x=-.12*pulse;}else{u.body.rotation.x=0;u.limbs[3].rotation.z=0}
 }
const SKINS={
 worker:{name:'Worker Drone',body:0xe3e9ed,head:0x182534,eye:0xffc75d,trim:0x788c9a,accent:0x75e8f2,detail:'Standard colony worker'},
 uzi:{name:'Uzi Doorman',body:0x594b78,head:0x211a32,eye:0xc77aff,trim:0x8c75b5,accent:0x9c70df,detail:'Purple hoodie colors + visor glow'},
 n:{name:'Serial Designation N',body:0xe8e6d8,head:0x30333a,eye:0xffd34f,trim:0xd8d3c2,accent:0xffd34f,detail:'Warm yellow eyes + pilot cap'},
 v:{name:'Serial Designation V',body:0xd9d5d0,head:0x28242a,eye:0xffd34f,trim:0xb7aeb0,accent:0xff5d9a,detail:'Pink eyes + sleek dark wings'},
 j:{name:'Serial Designation J',body:0xd8dce3,head:0x202a39,eye:0xffd34f,trim:0x9aa8b8,accent:0xff526d,detail:'Corporate silver + red accents'},
 doll:{name:'Doll',body:0xb94b55,head:0x2a1820,eye:0xff343f,trim:0x73323d,accent:0xff6b75,detail:'Crimson-and-black palette'},
 cyn:{name:'Cyn',body:0xb9b6a8,head:0x17191f,eye:0xff8a36,trim:0x6e6a62,accent:0xff8a36,detail:'Pale shell + orange solver glow'},
  tessa:{name:'Tessa Elliott',body:0x090b12,head:0x05060b,eye:0xf8fbff,trim:0x252936,accent:0xf8fbff,detail:'Cyn-inspired black robotic body, white eyes and glowing bow'}
};
let selectedSkin='worker';
function buildHeldWeapon(parent,id,weaponId=WEAPON_SHOP[id]?.[0]?.id){
 const group=new THREE.Group();group.name='character-held-weapon';parent.add(group);
 const metal=new THREE.MeshStandardMaterial({color:0x596b7a,metalness:.82,roughness:.24});
 const dark=new THREE.MeshStandardMaterial({color:0x111925,metalness:.72,roughness:.3});
 const glowColor=({worker:0x75e8f2,uzi:0xa56cff,n:0xffd34f,v:0xff5d9a,j:0xff526d,doll:0xff343f,cyn:0xff8a36,tessa:0xf8fbff})[id]||0x75e8f2;
 const visual=(WEAPON_SHOP[id]||[]).find(w=>w.id===weaponId)?.visual||'default';
 const glow=new THREE.MeshStandardMaterial({color:glowColor,emissive:glowColor,emissiveIntensity:1.15,metalness:.35,roughness:.2});
 const part=(geo,mat,pos,rot)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(rot)m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;};
 // The grip sits in the drone's palm; the business end points forward (+Z).
 part(new THREE.CylinderGeometry(.045,.055,.28,8),dark,[0,-.02,0],[0,0,0]);
 part(new THREE.BoxGeometry(.13,.07,.09),metal,[0,.13,0]);
 if(['j','doll','cyn','tessa'].includes(id)&&visual==='default'){
  // Built around the palm: the handle passes through (0,0,0), so nothing floats above the hand.
  group.clear();
  const steel=new THREE.MeshStandardMaterial({color:0xcfd8e3,metalness:.85,roughness:.22,emissive:0x1a2028});
  // Shape points are [forward, up].
  const flat=(points,depth,bevel,mat)=>{const s=new THREE.Shape();s.moveTo(...points[0]);for(const q of points.slice(1))q.length===4?s.quadraticCurveTo(...q):s.lineTo(...q);const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:14});geo.translate(0,0,-depth/2);geo.rotateY(-Math.PI/2);return part(geo,mat,[0,0,0]);};
  const rod=(r1,r2,len,mat,y,z)=>part(new THREE.CylinderGeometry(r1,r2,len,18),mat,[0,y,z],[Math.PI/2,0,0]);
  const ring=(r,t,mat,y,z)=>part(new THREE.TorusGeometry(r,t,8,22),mat,[0,y,z]);
  const handle=()=>{rod(.032,.035,.22,dark,0,-.01);for(let i=0;i<5;i++)ring(.036,.007,metal,0,-.09+i*.04);};
  if(id==='j'){
   // Sidearm: slanted grip, long slide, trigger guard and red accent lines.
   flat([[-.07,-.12],[.01,-.12],[.05,.05],[-.04,.05]],.055,.01,dark);
   flat([[-.09,.04],[.24,.04],[.26,.07],[.24,.09],[-.09,.09]],.062,.008,metal);
   flat([[-.1,.09],[.3,.09],[.32,.11],[.3,.16],[-.06,.16],[-.1,.13]],.07,.01,dark);
   part(new THREE.TorusGeometry(.045,.008,8,20,Math.PI),metal,[0,.04,.085],[0,Math.PI/2,Math.PI]);
   rod(.022,.022,.07,steel,.125,.345);ring(.022,.006,glow,.125,.382);
   for(const x of [-.047,.047])part(new THREE.BoxGeometry(.006,.014,.28),glow,[x,.122,.1]);
   for(const z of [-.07,.27])part(new THREE.BoxGeometry(.02,.03,.025),steel,[0,.18,z]);
  }else if(id==='doll'){
   // Ritual dagger: wavy blade with a crimson core and a cut crystal pommel.
   handle();
   part(new THREE.OctahedronGeometry(.055),glow,[0,0,-.16]);
   flat([[.09,-.1],[.15,-.12],[.13,-.03,.15,0],[.13,.03,.15,.12],[.09,.1],[.11,0,.09,-.1]],.045,.008,metal);
   flat([[.13,-.04],[.23,-.075,.32,-.035],[.41,.005,.5,-.035],[.6,-.04,.68,.03],[.56,.025,.48,.04],[.39,.08,.3,.04],[.21,.005,.13,.045]],.016,.009,steel);
   flat([[.16,-.008],[.25,-.035,.32,-.004],[.41,.036,.5,0],[.58,-.008,.64,.022],[.57,.012,.5,.018],[.41,.052,.32,.012],[.25,-.018,.16,.01]],.032,.003,glow);
  }else if(id==='cyn'){
   // Solver blade: a hooked dark spine carrying three orange edge segments.
   handle();
   ring(.075,.016,metal,0,.14);part(new THREE.OctahedronGeometry(.038),glow,[0,0,.14]);
   flat([[.2,-.025],[.5,-.02,.68,.06],[.76,.12,.72,.2],[.68,.09,.54,.05],[.4,.03,.2,.03]],.034,.008,dark);
   for(const [z,y,s] of [[.24,-.03,1],[.39,-.018,.9],[.53,.012,.8]])flat([[z,y],[z+.13*s,y-.075*s],[z+.14*s,y-.005]],.018,.006,glow);
  }else{
   // Ray gun: smooth white shell, ringed barrel, small fins and a lit emitter.
   const shell=new THREE.MeshStandardMaterial({color:0xe9eef5,metalness:.35,roughness:.3});
   const light=new THREE.MeshStandardMaterial({color:0x9fe8ff,emissive:0x6fd8ff,emissiveIntensity:1.2});
   flat([[-.08,-.12],[0,-.12],[.05,.06],[-.05,.06]],.055,.012,dark);
   const body=part(new THREE.SphereGeometry(.085,24,18),shell,[0,.115,.04]);body.scale.set(.9,1,1.7);
   part(new THREE.ConeGeometry(.05,.11,18),metal,[0,.115,-.15],[-Math.PI/2,0,0]);
   rod(.028,.042,.22,shell,.115,.28);
   for(let i=0;i<3;i++)ring(.058-i*.007,.01,metal,.115,.22+i*.06);
   rod(.048,.03,.05,metal,.115,.405);part(new THREE.SphereGeometry(.036,18,14),light,[0,.115,.44]);
   flat([[-.08,.18],[.02,.19],[-.11,.27]],.012,.004,shell);
   for(const x of [-.078,.078])part(new THREE.BoxGeometry(.006,.018,.15),light,[x,.115,.04]);
   part(new THREE.TorusGeometry(.043,.008,8,20,Math.PI),metal,[0,.04,.09],[0,Math.PI/2,Math.PI]);
  }
 }else if((id==='n'||id==='uzi')&&visual==='default'){
  group.clear();
  const steel=new THREE.MeshStandardMaterial({color:0xcfd8e3,metalness:.85,roughness:.2,emissive:0x1a2028});
  const flat=(points,depth,bevel)=>{const s=new THREE.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});geo.translate(0,0,-depth/2);geo.rotateY(-Math.PI/2);return geo;};
  const rod=(r,len,mat,y,z,x=0)=>part(new THREE.CylinderGeometry(r,r,len,14),mat,[x,y,z],[Math.PI/2,0,0]);
  // Shape points are [forward, up].
  if(id==='n'){
   // Sword: wrapped grip, swept guard and a long split blade with a glowing core.
   rod(.032,.26,dark,0,-.02);
   for(let i=0;i<6;i++)part(new THREE.TorusGeometry(.035,.007,8,18),metal,[0,0,-.12+i*.04]);
   part(new THREE.OctahedronGeometry(.055),glow,[0,0,-.18]);
   part(flat([[.11,-.13],[.19,-.1],[.15,0],[.19,.1],[.11,.13],[.09,0]],.05,.008),metal,[0,0,0]);
   for(const k of [-1,1])part(flat([[.16,k*.022],[.19,k*.066],[.68,k*.05],[.9,0],[.66,k*.018]],.016,.008),steel,[0,0,0]);
   part(flat([[.16,-.014],[.68,-.01],[.76,0],[.68,.01],[.16,.014]],.012,.003),glow,[0,0,0]);
  }else{
   // Rail rifle: angled body, twin rails, charge coils, scope and grip.
   part(flat([[-.2,-.02],[-.16,.12],[.2,.13],[.32,.08],[.3,-.01],[.06,-.02],[.02,-.06],[-.08,-.02]],.11,.012),dark,[0,0,0]);
   part(flat([[-.06,0],[.02,0],[-.01,-.17],[-.09,-.16]],.06,.01),metal,[0,0,0]);
   part(flat([[.1,-.02],[.2,-.02],[.21,-.13],[.11,-.13]],.07,.01),metal,[0,0,0]);
   for(const y of [.025,.1])part(new THREE.BoxGeometry(.05,.026,.56),steel,[0,y,.56]);
   rod(.014,.54,glow,.062,.56);
   for(let i=0;i<5;i++)part(new THREE.TorusGeometry(.062,.012,8,20),metal,[0,.062,.37+i*.1]);
   rod(.035,.22,metal,.18,.02);rod(.026,.008,glow,.18,.134);
   for(const x of [-.064,.064])part(new THREE.BoxGeometry(.006,.022,.22),glow,[x,.06,.02]);
  }
 }else if(id==='n'){
  // N carries a bright, compact worker-sword with a guarded hilt.
  part(new THREE.BoxGeometry(.055,.08,.12),metal,[0,.15,.02]);
  part(new THREE.CylinderGeometry(.018,.045,.58,7),glow,[0,.18,.43],[Math.PI/2,0,0]);
  part(new THREE.ConeGeometry(.045,.2,7),metal,[0,.18,.82],[Math.PI/2,0,0]);
  part(new THREE.BoxGeometry(.32,.055,.08),glow,[0,.15,.02]);
 }else if(id==='v'&&visual==='default'){
  // Combat knife: wrapped grip, curved crossguard and a bevelled blade with a glowing edge.
  group.clear();
  const steel=new THREE.MeshStandardMaterial({color:0xcfd8e3,metalness:.85,roughness:.2,emissive:0x1a2028});
  const flat=(points,depth,bevel)=>{const s=new THREE.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))p.length===4?s.quadraticCurveTo(...p):s.lineTo(...p);const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:16});geo.translate(0,0,-depth/2);geo.rotateY(-Math.PI/2);return geo;};
  // Shape points are [along the blade, up].
  part(new THREE.CylinderGeometry(.032,.036,.22,16),dark,[0,0,-.01],[Math.PI/2,0,0]);
  for(let i=0;i<5;i++)part(new THREE.TorusGeometry(.036,.007,8,20),metal,[0,0,-.09+i*.04]);
  part(new THREE.SphereGeometry(.042,16,12),metal,[0,0,-.14]);
  part(flat([[.1,-.09],[.14,-.09],[.13,0,.16,.09],[.12,.09],[.09,0,.1,-.09]],.045,.008),metal,[0,0,0]);
  part(flat([[.13,-.045],[.46,-.05],[.58,-.04,.66,.035],[.5,.045],[.13,.045]],.014,.01),steel,[0,0,0]);
  part(flat([[.16,-.062],[.46,-.067],[.58,-.057,.66,.035],[.55,-.035,.46,-.047],[.16,-.042]],.01,.003),glow,[0,0,0]);
  for(const side of [-1,1])part(new THREE.BoxGeometry(.004,.012,.3),dark,[side*.019,.012,.3]);
 }else if(id==='doll'){
  // Doll's crimson ritual dagger.
  part(new THREE.BoxGeometry(.24,.045,.07),glow,[0,.14,.04]);
  part(new THREE.BoxGeometry(.07,.05,.46),metal,[0,.15,.31]);
  part(new THREE.ConeGeometry(.055,.2,5),glow,[0,.15,.64],[Math.PI/2,0,0]);
 }else if(id==='cyn'){
  // Cyn's orange segmented Solver blade.
  part(new THREE.BoxGeometry(.12,.07,.12),dark,[0,.14,.04]);
  for(let k=0;k<4;k++)part(new THREE.ConeGeometry(.075,.22,6),glow,[0,.15,.2+k*.16],[Math.PI/2,0,0]);
  part(new THREE.TorusGeometry(.12,.025,6,12),glow,[0,.15,.08],[Math.PI/2,0,0]);
 }else if(id==='tessa'){
  // Tessa's signature white raygun: compact white casing, luminous barrel and sight.
  part(new THREE.BoxGeometry(.2,.17,.62),dark,[0,.16,.28]);
  part(new THREE.BoxGeometry(.22,.13,.48),glow,[0,.27,.31]);
  part(new THREE.BoxGeometry(.1,.1,.72),metal,[0,.2,.35]);
  part(new THREE.CylinderGeometry(.075,.075,.18,12),glow,[0,.2,.7],[Math.PI/2,0,0]);
  part(new THREE.BoxGeometry(.1,.22,.16),dark,[0,-.08,.08]);
  part(new THREE.BoxGeometry(.28,.055,.16),glow,[0,.38,.18]);
  part(new THREE.SphereGeometry(.055,10,8),glow,[0,.2,.79]);
 }else{
  // Uzi gets a long purple railgun; J a precise red-accent sidearm; worker a cyan blaster.
  const isUzi=id==='uzi', isJ=id==='j';
  const length=isUzi?.78:.48, accent=isUzi?glow:isJ?glow:glow;
  part(new THREE.BoxGeometry(isUzi?.2:.16,.14,length),dark,[0,.16,length*.34]);
  part(new THREE.BoxGeometry(.07,.07,length*.92),metal,[0,.25,length*.34]);
  part(new THREE.BoxGeometry(.045,.045,length*.86),accent,[0,.25,length*.36+.015]);
  part(new THREE.BoxGeometry(.11,.22,.12),dark,[0,-.08,.05]);
  part(new THREE.CylinderGeometry(.035,.035,.16,8),accent,[0,.16,length*.78],[Math.PI/2,0,0]);
  if(isUzi){part(new THREE.BoxGeometry(.28,.08,.2),glow,[0,.34,.13]);part(new THREE.BoxGeometry(.08,.22,.12),metal,[0,-.12,.28]);}
  if(isJ){part(new THREE.BoxGeometry(.2,.07,.12),glow,[0,.27,.08]);}
 }
 // Unlocked variants get their own unmistakable silhouette while retaining
 // the character's signature glow color.
 if(visual!=='default'){
  if(['spear','lance','greatblade','scythe'].includes(visual)){
   const long=visual==='spear'||visual==='lance';
   part(new THREE.CylinderGeometry(.025,.04,long?.95:.62,7),metal,[0,.12,long?.38:.3],[Math.PI/2,0,0]);
   if(visual==='scythe')part(new THREE.TorusGeometry(.32,.055,6,12,Math.PI*1.12),glow,[.2,.2,.58],[Math.PI/2,0,Math.PI/2]);
   else part(new THREE.ConeGeometry(long?.1:.16,long?.42:.48,5),glow,[0,.17,long?.95:.72],[Math.PI/2,0,0]);
  }else if(visual==='twins'||visual==='claws'){
   for(const side of [-1,1])part(new THREE.ConeGeometry(.075,.48,5),glow,[side*.14,.12,.38],[Math.PI/2,0,side*.18]);
  }else if(visual==='orb'){
   part(new THREE.SphereGeometry(.2,12,10),glow,[0,.2,.43]);
   part(new THREE.TorusGeometry(.28,.035,6,16),glow,[0,.2,.43],[0,0,0]);
  }else{
   const wide=visual==='shotgun'||visual==='cannon';
   part(new THREE.BoxGeometry(wide?.27:.18,.18,visual==='sniper'?.95:wide?.7:.82),dark,[0,.16,.42]);
   part(new THREE.BoxGeometry(wide?.2:.09,.07,.78),glow,[0,.28,.46]);
   if(visual==='sniper')part(new THREE.CylinderGeometry(.045,.045,.28,8),glow,[0,.34,.18],[Math.PI/2,0,0]);
   if(visual==='cannon')part(new THREE.CylinderGeometry(.12,.16,.38,10),metal,[0,.16,.88],[Math.PI/2,0,0]);
  }
 }
 group.position.set(0,-.62,.16);
 group.rotation.x=-.18;
 group.scale.setScalar(id==='uzi'?1.08:1);
 return group;
}
const WEAPON_NAMES={worker:'Colony Blaster',uzi:'Railgun',n:"N's Blaster",v:'Combat Knife',j:'Precision Sidearm',doll:'Crimson Dagger',cyn:'Solver Blade',tessa:'White Raygun'};
// Starting-weapon locker. Each drone has its own color-coded unlock tree.
const WEAPON_SHOP={
 worker:[{id:'worker-blaster',name:'Colony Blaster',cost:0,type:'ranged',range:14,damage:25,visual:'default'}],
 uzi:[{id:'uzi-railgun',name:'Railgun',cost:0,type:'ranged',range:22,damage:31,visual:'default'}],
 n:[{id:'n-sword',name:'N’s Episode 1 Blaster',cost:0,type:'ranged',range:18,damage:30,visual:'default'}],
 v:[{id:'v-knife',name:'Combat Knife',cost:0,type:'melee',range:3.2,damage:38,visual:'default'}],
 j:[{id:'j-sidearm',name:'Precision Sidearm',cost:0,type:'ranged',range:17,damage:27,visual:'default'}],
 doll:[{id:'doll-dagger',name:'Crimson Dagger',cost:0,type:'melee',range:3.2,damage:33,visual:'default'}],
 cyn:[{id:'cyn-blade',name:'Solver Blade',cost:0,type:'melee',range:3.4,damage:40,visual:'default'}],
 tessa:[{id:'tessa-white-blade',name:'White Raygun',cost:0,type:'ranged',range:20,damage:34,visual:'default'}]
};
const WEAPON_TINT={worker:'#75e8f2',uzi:'#a56cff',n:'#ffd34f',v:'#ff5d9a',j:'#ff526d',doll:'#ff343f',cyn:'#ff8a36',tessa:'#f8fbff'};
progress.weaponUnlocks=Array.isArray(progress.weaponUnlocks)?progress.weaponUnlocks:[];
progress.weaponLoadout=progress.weaponLoadout&&typeof progress.weaponLoadout==='object'?progress.weaponLoadout:{};
for(const [skin,list] of Object.entries(WEAPON_SHOP)){
 const starter=list[0].id;if(!progress.weaponUnlocks.includes(starter))progress.weaponUnlocks.push(starter);
 if(!list.some(w=>w.id===progress.weaponLoadout[skin])||!progress.weaponUnlocks.includes(progress.weaponLoadout[skin]))progress.weaponLoadout[skin]=starter;
}
// Uzi always starts with her signature railgun; the weapon locker is no longer shown.
if(!progress.weaponUnlocks.includes('uzi-railgun'))progress.weaponUnlocks.push('uzi-railgun');
progress.weaponLoadout.uzi='uzi-railgun';
function equippedWeaponId(skin=selectedSkin){return progress.weaponLoadout?.[skin]||WEAPON_SHOP[skin]?.[0]?.id;}
function equippedWeapon(skin=selectedSkin){const list=WEAPON_SHOP[skin]||WEAPON_SHOP.worker;return list.find(w=>w.id===equippedWeaponId(skin))||list[0];}

const COMBAT_KITS={worker:{name:'Overcharge Shot',cooldown:9,range:19,damage:48,color:0x75e8f2},uzi:{name:'Railgun Burst',cooldown:8,range:25,damage:72,color:0xa56cff},n:{name:'Guardian Dash',cooldown:7,range:5,damage:52,color:0xffd34f},v:{name:'Frenzy Lunge',cooldown:6,range:6,damage:62,color:0xff5d9a},j:{name:'Precision Volley',cooldown:8,range:23,damage:58,color:0xff526d},doll:{name:'Solver Snare',cooldown:10,range:13,damage:42,color:0xff343f},cyn:{name:'Absolute Solver Pulse',cooldown:12,range:14,damage:66,color:0xff8a36},tessa:{name:'White Solver Bloom',cooldown:10,range:16,damage:62,color:0xf8fbff}};
let abilityCooldown=0;
// Each character's second hotbar weapon. Slot 1 stays their everyday weapon.
const SPECIALS={
 worker:{slot:'BATON',name:'Shock Baton',icon:'ϟ',cooldown:5,color:0x75e8f2,info:'Stuns everything close in front'},
 uzi:{slot:'GRENADE',name:'Plasma Grenade',icon:'✸',cooldown:7,color:0xa56cff,info:'Explodes on a group of enemies'},
 n:{slot:'HARPOON',name:'Harpoon',icon:'⚓',cooldown:5,color:0xffd34f,info:'Drags one enemy to you'},
 v:{slot:'SPIN',name:'Blade Spin',icon:'✺',cooldown:5,color:0xff5d9a,info:'Slashes all around you'},
 j:{slot:'PIERCE',name:'Piercing Shot',icon:'➹',cooldown:6,color:0xff526d,info:'Goes through every enemy in a line'},
 doll:{slot:'HEX',name:'Crimson Hex',icon:'⬢',cooldown:9,color:0xff1f35,info:'Traps the 3 closest enemies in red crystal'},
 cyn:{slot:'NULL',name:'Null',icon:'∅',cooldown:12,color:0xd9c8ff,info:'Halves the HP of every nearby enemy'},tessa:{slot:'BOWLIGHT',name:'Bowlight Burst',icon:'✧',cooldown:10,color:0xf8fbff,info:'Releases a white Solver pulse around Tessa'}
};
const BASIC_LABELS={worker:'BLASTER',uzi:'RAILGUN',n:'SWORD',v:'KNIFE',j:'SIDEARM',doll:'DAGGER',cyn:'BLADE',tessa:'WHITE RAYGUN'};
let specialCooldown=0;const effects=[];
function updateSlots(){
 const k=SPECIALS[selectedSkin],slots=document.querySelectorAll('.slot');
 slots[0].querySelector('small').textContent=equippedWeapon().name.toUpperCase().slice(0,11);
 slots[0].style.setProperty('--weapon',WEAPON_TINT[selectedSkin]||'#75e8f2');
 slots[1].querySelector('.slot-icon').textContent=k.icon;slots[1].querySelector('small').textContent=specialCooldown>0?Math.ceil(specialCooldown)+'s':k.slot;
 slots[1].style.setProperty('--weapon','#'+k.color.toString(16).padStart(6,'0'));slots[1].title=k.name+': '+k.info;
}
function effect(geo,color,pos,{life=.45,grow=0,spin=0}={}){
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false}));m.position.copy(pos);scene.add(m);effects.push({m,life,max:life,grow,spin});return m;
}
const ringEffect=(pos,radius,color)=>{const m=effect(new THREE.TorusGeometry(1,.06,8,40),color,pos,{grow:radius});m.rotation.x=Math.PI/2};
function beamEffect(from,to,color){const dir=to.clone().sub(from),m=effect(new THREE.CylinderGeometry(.08,.08,dir.length(),8),color,from.clone().addScaledVector(dir,.5),{life:.25});m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize())}
function updateEffects(dt){
 for(let i=effects.length-1;i>=0;i--){const f=effects[i];f.life-=dt;const t=1-f.life/f.max;if(f.grow)f.m.scale.setScalar(Math.max(.01,f.grow*t));f.m.rotation.y+=f.spin*dt;f.m.material.opacity=.9*Math.max(0,Math.min(1,f.life/f.max*2));
  if(f.life<=0){scene.remove(f.m);f.m.geometry.dispose();f.m.material.dispose();effects.splice(i,1)}}
 if(specialCooldown>0){specialCooldown=Math.max(0,specialCooldown-dt);updateSlots()}
}
// Each drone type takes more from one kind of attack and less from another.
const MATCHUPS={crawler:{melee:1.4,ranged:.8},sentry:{ranged:1.4,melee:.8},brute:{skill:1.5,ranged:.75},boss:{},'eldritch-j':{},'solver-stalker':{},'forgotten-worker':{}};
function hurt(e,damage,source='skill',exact=false){
 if(!e.alive)return;
 const factor=exact?1:(MATCHUPS[e.type][source]||1),amount=Math.max(0,Math.round(damage*factor*(exact?1:powerBonus())));
 e.hp-=amount;e.engaged=true;flash(e);sfx('hit');
 floatText(e.mesh.position,amount,factor>1?'weak':factor<1?'resist':'');
 if(net.role==='guest'){e.hp=Math.max(1,e.hp);net.send({t:'hit',i:enemies.indexOf(e),amount,stun:e.attack,x:e.mesh.position.x,z:e.mesh.position.z});return}
 finishHit(e);
}
function triggerSolverGlitch(){
 let overlay=document.getElementById('solverGlitchOverlay');
 if(!overlay){
  const style=document.createElement('style');
  style.textContent='@keyframes solverGlitchFlash{0%,100%{opacity:0;transform:translateX(0);filter:none}8%{opacity:.9;transform:translateX(-7px);filter:hue-rotate(100deg) contrast(2)}16%{opacity:.2;transform:translateX(6px)}25%{opacity:.85;transform:translateX(-3px);filter:hue-rotate(250deg) contrast(1.8)}38%{opacity:.12;transform:translateX(4px)}52%{opacity:.7;transform:translateX(-2px);filter:hue-rotate(90deg)}68%{opacity:.18;transform:translateX(3px)}82%{opacity:.55;filter:contrast(2)}90%{opacity:.08}}#solverGlitchOverlay{position:fixed;inset:0;z-index:99999;pointer-events:none;opacity:0;background:repeating-linear-gradient(0deg,rgba(185,70,255,.13) 0 2px,transparent 2px 5px),linear-gradient(90deg,rgba(255,0,90,.22),transparent 28%,rgba(130,30,255,.2) 72%,transparent);mix-blend-mode:screen}#solverGlitchOverlay.active{animation:solverGlitchFlash 1.25s steps(2,end) both}';
  document.head.appendChild(style);
  overlay=document.createElement('div');overlay.id='solverGlitchOverlay';document.body.appendChild(overlay);
 }
 overlay.classList.remove('active');void overlay.offsetWidth;overlay.classList.add('active');
 setTimeout(()=>overlay.classList.remove('active'),1350);
}
function finishHit(e){
 if(e.hp<=0){e.alive=false;e.mesh.visible=e.type==='forgotten-worker';clearWarning(e);kills++;sfx('kill');if(e.type==='forgotten-worker'){triggerSolverGlitch();openDialogue('LONE WORKER','You... shouldn’t have come here. It knows you’re here now...',[{label:'What knows?',action:()=>toast('A faint Solver signal pulses beneath the shelter.')}]);}if(e.boss){bossDown=enemies.filter(other=>other.boss&&other.alive).length===0;if(MAP.theme==='elliott'){progress.tessaUnlocked=true;progress.skin='tessa';saveProgress();const tb=document.querySelector('[data-skin="tessa"]');if(tb)tb.hidden=false;toast('SECRET CLEARED - TESSA UNLOCKED!');}}else dropLoot(e.mesh.position);gainXP(e.boss?180:45);net.send({t:'xp',n:e.boss?180:45});if(e.type!=='forgotten-worker')toast(e.boss?'THREAT NEUTRALIZED — BOSS DOWN':'HOSTILE DISMANTLED');updateQuest();saveRun();hud()}
}
const floatPoint=new THREE.Vector3();
function floatText(pos,text,kind=''){
 floatPoint.set(pos.x+(Math.random()-.5),pos.y+2.6,pos.z).project(camera);if(floatPoint.z>1)return;
 const el=document.createElement('div');el.className='float '+kind;el.textContent=kind==='weak'?text+' WEAK':kind==='resist'?text+' RESIST':text;
 el.style.left=(floatPoint.x+1)/2*innerWidth+'px';el.style.top=(1-floatPoint.y)/2*innerHeight+'px';document.body.appendChild(el);setTimeout(()=>el.remove(),800);
}
const healthMat=new THREE.MeshStandardMaterial({color:0x6effba,emissive:0x17804f});
function dropLoot(pos,kind){
 const heal=kind?kind==='health':Math.random()<.3,g=new THREE.Mesh(heal?new THREE.BoxGeometry(.5,.5,.5):new THREE.OctahedronGeometry(.36),heal?healthMat:mats.yellow);
 g.position.set(pos.x,.8,pos.z);scene.add(g);pickups.push({mesh:g,type:'loot',loot:heal?'health':'scrap',active:true,id:nextPickupId++});
}
function collectLoot(p){
 p.active=false;p.mesh.visible=false;sfx('pickup',selectedSkin);
 if(p.loot==='health'){health=Math.min(maxHp(),health+25);toast('REPAIR CELL +25 HP')}else{scrap+=2;collected+=2;toast('+2 SCRAP');updateQuest()}
 hud();saveRun();
}
// ---- Enemy attacks show a red warning first, so they can be dodged ----
function showWarning(e,radius){
 const m=new THREE.Mesh(new THREE.CircleGeometry(radius,32),new THREE.MeshBasicMaterial({color:0xff2040,transparent:true,opacity:.3,depthWrite:false}));
 m.rotation.x=-Math.PI/2;m.position.set(e.mesh.position.x,.12,e.mesh.position.z);scene.add(m);e.warning=m;sfx('warn');
}
function clearWarning(e){e.windup=0;if(!e.warning)return;scene.remove(e.warning);e.warning.geometry.dispose();e.warning.material.dispose();e.warning=null}
function damagePlayer(base){
 takeDamage(Math.round(base*MAP.power*DIFF.damage*.75));
}
function takeDamage(amount){
 if(downed>0||health<=0)return;health=Math.max(0,health-amount);hud();sfx('hurt',selectedSkin);floatText(player.position,'-'+amount,'mine');
 const f=$('hurtFlash');f.classList.remove('on');void f.offsetWidth;f.classList.add('on');navigator.vibrate?.(40);
 if(health<=0&&net.connected){downed=5;downUntil=performance.now()+5000;toast('DRONE DOWN — REBOOTING IN 5 SECONDS');return}
 if(health<=0){$('gameOver').classList.remove('hidden');gameStarted=false;if(document.pointerLockElement)document.exitPointerLock()}
}
function updateEnemy(e,dt){
 const near=targets().sort((a,b)=>a.pos.distanceToSquared(e.mesh.position)-b.pos.distanceToSquared(e.mesh.position))[0];
 const to=(near?near.pos:e.mesh.position).clone().sub(e.mesh.position);to.y=0;const d=near?to.length():999;
 animateEnemy(e.mesh,clock.elapsedTime,0);
 if(e.attack>0){e.attack-=dt;if(e.windup>0&&e.attack>.3)clearWarning(e);if(e.windup<=0){assets.setState(e.mesh,'idle');return}}
 if(e.windup>0){
  e.windup-=dt;e.warning.material.opacity=.25+.35*Math.abs(Math.sin(e.windup*18));
  if(e.windup<=0){
   const radius=e.warning.geometry.parameters.radius,w=e.warning.position,slam=radius>4;clearWarning(e);assets.setState(e.mesh,'attack');
   if(slam){sfx('slam');ringEffect(new THREE.Vector3(w.x,.4,w.z),radius,0xff2040)}
   // Jumping clears a boss slam.
   for(const t of targets())if(Math.hypot(t.pos.x-w.x,t.pos.z-w.z)<radius&&!(slam&&t.pos.y>.6))t.hit(slam?e.damage*1.15:e.damage);
   e.attack=e.enraged?.55:.9;
  }
  return;
 }
 if(d>=(e.boss?26:10)&&!e.engaged){assets.setState(e.mesh,'idle');return}
 if(e.boss){
  e.engaged=d<38;if(!e.engaged)return;
  if(e.type==='eldritch-j'&&e.attack<=0&&e.windup<=0&&d<18){
   e.jCooldown=(e.jCooldown??1.5)-dt;
   if(e.jCooldown<=0){
    const phase=e.phase||1,move=e.jCycle=(e.jCycle||0)+1,kind=move%4;
    if(kind===1&&near){const old=e.mesh.position.clone();e.mesh.position.set(near.pos.x+(Math.random()-.5)*5,0,near.pos.z+(Math.random()-.5)*5);ringEffect(old.setY(.25),5,0xff263f);showWarning(e,phase===1?6:phase===2?8:10);toast('ELDRITCH J: HUNTER LUNGE — BREAK LINE OF SIGHT!');}
    else if(kind===2&&near){showWarning(e,phase===1?9:phase===2?12:15);toast('ELDRITCH J: TARGETED CLAW BURST — MOVE!');}
    else{showWarning(e,phase===1?11:phase===2?15:19);toast(kind===3?'ELDRITCH J: CENTIPEDE TAIL SWEEP!':'ELDRITCH J: SOLVER SHOCKWAVE — GET OUT!');}
    e.windup=phase===1?.72:phase===2?.53:.36;e.jCooldown=phase===1?3.4:phase===2?2.35:1.55;return;
   }
  }
  if(e.type==='forgotten-worker'&&e.attack<=0&&e.windup<=0&&d<18){
   e.forgottenCooldown=(e.forgottenCooldown??1.8)-dt;
   if(e.forgottenCooldown<=0){const phase=e.phase||1,cycle=e.forgottenCycle=(e.forgottenCycle||0)+1;const radius=phase===1?(cycle%2?6.2:8.4):phase===2?(cycle%3?9.8:7.2):(cycle%3?13:8.5);showWarning(e,radius);e.windup=phase===1?.68:phase===2?.52:.4;
    toast(phase===1?'CORRUPTED SWIPE — DODGE THE MARK!':phase===2?'SOLVER DEBRIS — GET CLEAR!':'FULL MUTATION — SURVIVE THE CORRUPTION WAVE!');e.forgottenCooldown=phase===1?3.25:phase===2?2.55:1.9;return;}
  }
  if(e.type==='solver-stalker'&&e.attack<=0&&e.windup<=0&&d<18){
   const phase=e.phase||1;e.stalkerCooldown-=dt;
   if(e.stalkerCooldown<=0){
    const move=e.stalkerCycle++%4,old=e.mesh.position.clone();
    if(move===0&&near){
     const behind=near.pos.clone().add(new THREE.Vector3(0,0,-3));
     e.mesh.position.set(behind.x,0,behind.z);ringEffect(old.clone().setY(.25),4,0x922dff);ringEffect(e.mesh.position.clone().setY(.25),4,0x922dff);
     showWarning(e,phase===1?6.2:phase===2?8:10);e.windup=phase===1?.58:phase===2?.46:.34;toast('SHADOW HUNT — THE STALKER TELEPORTED!');
    }else if(move===1){
     showWarning(e,phase===1?12:phase===2?14:16);e.windup=phase===1?.72:phase===2?.55:.42;toast('GRAVITY CRUSH — ESCAPE THE PURPLE FIELD!');
    }else if(move===2&&near){
     showWarning(e,phase===1?7:phase===2?8.5:10);e.windup=phase===1?.58:phase===2?.44:.32;toast('SOLVER CLAWS — MOVE OUT OF THE MARKED ZONE!');
    }else{
     showWarning(e,phase===1?14:phase===2?17:20);e.windup=phase===1?.82:phase===2?.62:.48;toast('CORRUPTION WAVE — RUN BEYOND THE RING!');
    }
    e.stalkerCooldown=phase===1?3.8:phase===2?2.8:2.0;return;
   }
  }
  const ratio=e.hp/e.maxHp,phase=(MAP.cynBoss||e.type==='forgotten-worker'||e.type==='solver-stalker'||e.type==='eldritch-j')?(ratio<=.38?3:ratio<=.72?2:1):(ratio<=.5?2:1);
  if(phase>e.phase){e.phase=phase;e.enraged=true;e.speed*=MAP.cynBoss?1.28:e.type==='forgotten-worker'?1.16:e.type==='eldritch-j'?1.32:1.18;e.damage*=MAP.cynBoss?1.22:e.type==='forgotten-worker'?1.18:e.type==='eldritch-j'?1.35:1.12;e.slam=1;if(e.type==='solver-stalker')e.stalkerCooldown=.55;if(e.type==='forgotten-worker')e.forgottenCooldown=.45;toast(MAP.cynBoss?'CYN PHASE '+phase+' — SOLVER SURGE':e.type==='solver-stalker'?'THE STALKER IS HUNTING FASTER':e.type==='forgotten-worker'?'FORGOTTEN WORKER — MUTATION PHASE '+phase:e.type==='eldritch-j'?'ELDRITCH J — HUNTER PROTOCOL '+phase:'PHASE 2 — THE BOSS IS ENRAGED');ringEffect(e.mesh.position.clone().setY(1),MAP.cynBoss?15:10,0xff2040)}
  e.slam-=dt;const attackRange=MAP.cynBoss?16:13;
  if(e.type!=='solver-stalker'&&e.type!=='forgotten-worker'&&e.slam<=0&&d<attackRange){e.slam=MAP.cynBoss?(phase===3?2.8:phase===2?3.8:5.2):(e.enraged?4.2:6.5);e.windup=MAP.cynBoss?(phase===3?.48:phase===2?.7:.95):(e.enraged?.85:1.15);showWarning(e,MAP.cynBoss?(phase===3?10:phase===2?9:8):8);toast('SOLVER STRIKE INCOMING — MOVE OR JUMP');return}
 }
 to.normalize();const moving=d>2.3;if(moving)e.mesh.position.addScaledVector(to,e.speed*dt);
 e.mesh.rotation.y=Math.atan2(to.x,to.z);animateEnemy(e.mesh,clock.elapsedTime,moving?1:0);assets.setState(e.mesh,moving?'walk':'idle');
 if(d<(e.boss&&MAP.cynBoss?4.2:2.6)){e.windup=e.boss?(MAP.cynBoss?.42:.65):.5;showWarning(e,e.boss?(MAP.cynBoss?5.2:3.6):2.8)}
}
function updateBossBar(){
 const b=enemies.find(e=>e.boss&&e.alive&&e.engaged);$('bossBar').classList.toggle('hidden',!b);if(!b)return;
 $('bossName').textContent=(b.type==='solver-stalker'?'SOLVER STALKER':b.type==='forgotten-worker'?'THE FORGOTTEN WORKER':b.type==='eldritch-j'?'ELDRITCH J':MAP.cynBoss?'CYN':quests[quests.length-1].title)+(b.enraged?' — ENRAGED':'');$('bossFill').style.width=Math.max(0,b.hp/b.maxHp*100)+'%';
}
function useSpecial(){
 if(!gameStarted||paused||dialogueOpen||attackCooldown>0)return;
 const k=SPECIALS[selectedSkin];if(specialCooldown>0){toast(k.name.toUpperCase()+' RECHARGING');return}
 faceCamera();
 const here=player.position,fwd=new THREE.Vector3(Math.sin(playerYaw),0,Math.cos(playerYaw)),chest=here.clone().add(new THREE.Vector3(0,1.3,0));
 const dist=e=>Math.hypot(e.mesh.position.x-here.x,e.mesh.position.z-here.z),facing=e=>e.mesh.position.clone().sub(here).setY(0).normalize().dot(fwd);
 const alive=enemies.filter(e=>e.alive).sort((a,b)=>dist(a)-dist(b)),mid=e=>e.mesh.position.clone().add(new THREE.Vector3(0,1,0));
 let hits=[];
 if(selectedSkin==='worker'){hits=alive.filter(e=>dist(e)<5&&facing(e)>.3);hits.forEach(e=>{e.attack=2.2;beamEffect(chest,mid(e),k.color);hurt(e,30,'melee')});ringEffect(here.clone().addScaledVector(fwd,2).setY(.8),2.5,k.color)}
 else if(selectedSkin==='uzi'){const aim=alive.find(e=>dist(e)<20&&facing(e)>.8),spot=aim?aim.mesh.position.clone():here.clone().addScaledVector(fwd,9);hits=alive.filter(e=>Math.hypot(e.mesh.position.x-spot.x,e.mesh.position.z-spot.z)<6);beamEffect(chest,spot.clone().setY(.8),k.color);effect(new THREE.SphereGeometry(1,20,14),k.color,spot.clone().setY(1),{grow:5});hits.forEach(e=>hurt(e,45,'skill'))}
 else if(selectedSkin==='n'){const e=alive.find(e=>dist(e)<16&&facing(e)>.8);if(e){hits=[e];beamEffect(chest,mid(e),k.color);if(!e.boss)e.mesh.position.copy(here).addScaledVector(fwd,2.2).setY(0);e.attack=1;hurt(e,30)}else beamEffect(chest,chest.clone().addScaledVector(fwd,12),k.color)}
 else if(selectedSkin==='v'){hits=alive.filter(e=>dist(e)<4.5);ringEffect(here.clone().setY(1),4.5,k.color);ringEffect(here.clone().setY(1.6),3.5,k.color);player.userData.attackTimer=.34;hits.forEach(e=>hurt(e,42))}
 else if(selectedSkin==='j'){hits=alive.filter(e=>{const to=e.mesh.position.clone().sub(here).setY(0),along=to.dot(fwd);return along>0&&along<30&&to.addScaledVector(fwd,-along).length()<1.6});beamEffect(chest,chest.clone().addScaledVector(fwd,30),k.color);hits.forEach(e=>hurt(e,48))}
 else if(selectedSkin==='doll'){hits=alive.filter(e=>dist(e)<15).slice(0,3);hits.forEach(e=>{e.attack=3;beamEffect(chest,mid(e),k.color);for(let i=0;i<6;i++){const a=i/6*Math.PI*2,c=effect(new THREE.OctahedronGeometry(.3),k.color,e.mesh.position.clone().add(new THREE.Vector3(Math.cos(a)*1.3,.9,Math.sin(a)*1.3)),{life:3});c.scale.y=2.6}hurt(e,30)})}
 else if(selectedSkin==='tessa'){
  const target=alive.find(e=>dist(e)<22&&facing(e)>.82);
  const spot=target?target.mesh.position.clone():here.clone().addScaledVector(fwd,15);
  const end=spot.clone().setY(1.05);
  beamEffect(chest,end,0xffffff);
  effect(new THREE.SphereGeometry(.72,18,14),0xffffff,end,{life:.55,grow:3.5});
  effect(new THREE.TorusGeometry(1.05,.055,8,24),0xf8fbff,end,{life:.6,grow:2.4,spin:2});
  hits=alive.filter(e=>{const to=e.mesh.position.clone().sub(here);const along=to.x*fwd.x+to.z*fwd.z;const side=Math.abs(to.x*fwd.z-to.z*fwd.x);return along>0&&along<22&&side<2.8});
  let tessaCritical=false;hits.forEach(e=>{if(e.boss&&Math.random()<.15){tessaCritical=true;const burst=effect(new THREE.SphereGeometry(.9,24,18),0xffffff,mid(e),{life:.9,grow:5,spin:3});burst.material.emissive?.setHex?.(0xaaaaff);ringEffect(mid(e),7,0xffffff);hurt(e,Math.ceil(e.maxHp*.5),'skill',true);toast('TESSA SOLVER SURGE — 50% BOSS INTEGRITY ERASED!')}else hurt(e,62,'skill')});
  if(!hits.some(e=>e.boss))toast('BOWLIGHT BURST — '+(hits.length?hits.length+' HIT(S)':'NO TARGET'));
 }else{hits=alive.filter(e=>dist(e)<14);ringEffect(here.clone().setY(1),14,k.color);hits.forEach(e=>{effect(new THREE.IcosahedronGeometry(1.1,0),k.color,mid(e),{life:.8,spin:6}).material.wireframe=true;hurt(e,Math.min(Math.floor(e.hp/2),e.hp-1),'skill',true)})}
 specialCooldown=k.cooldown;attackCooldown=.7;updateSlots();sfx('special',selectedSkin);assets.setState(player,'attack');
 toast(k.name.toUpperCase()+' — '+(hits.length?hits.length+' HIT(S)':'NO TARGET'));
}
function setImportedCharacterVisibility(id){
 const u=player.userData;const useUzi=false,useN=false; // N and Uzi models now ship with the game
 if(u.importedUziModel)u.importedUziModel.visible=useUzi;
 if(u.importedNModel)u.importedNModel.visible=useN;
 const useImported=useUzi||useN;
 ['body','head','accessory'].forEach(k=>{if(u[k])u[k].visible=!useImported});
 (u.limbs||[]).forEach(p=>p.visible=!useImported);
 (u.wings||[]).forEach(p=>p.visible=!useImported);
 if(u.heldWeapon)u.heldWeapon.visible=!useImported;
}
// Best-effort procedural rig for a single-piece Meshy GLB: split triangles into
// head, torso, arms and legs while keeping UVs/materials, then rotate each pivot.
function buildImportedCharacterParts(model){
 const parts={head:[],torso:[],leftArm:[],rightArm:[],leftLeg:[],rightLeg:[],tail:[],coat:[]};
 // N's uploaded GLB is one continuous, unrigged surface. Spatially cutting its triangles creates visible seams and detached body areas. Keep the original mesh intact until a real rig or connectivity-based split is available.
 if(model.name==='Imported Meshy N'){model.userData.rigParts=parts;return;}
 const meshes=[];model.traverse(o=>{if(o.isMesh)meshes.push(o)});
 for(const source of meshes){
  const g=source.geometry;if(!g?.attributes?.position)continue;
  const pos=g.attributes.position,normal=g.attributes.normal,uv=g.attributes.uv,idx=g.index;
  const box3=new THREE.Box3().setFromBufferAttribute(pos),size=box3.getSize(new THREE.Vector3());
  const min=box3.min,max=box3.max,w=Math.max(size.x,.001),h=Math.max(size.y,.001),d=Math.max(size.z,.001);
  // Meshy N is slightly off-center: use the vertex median as the body's left/right seam.
  const xs=[];for(let i=0;i<pos.count;i++)xs.push(pos.getX(i));xs.sort((a,b)=>a-b);
  const centerX=xs[Math.floor(xs.length*.5)];
  const buckets={head:[],torso:[],leftArm:[],rightArm:[],leftLeg:[],rightLeg:[],tail:[],coat:[]};
  const count=idx?idx.count:pos.count,triCount=Math.floor(count/3);
  for(let t=0;t<triCount;t++){
   const ids=[0,1,2].map(k=>idx?idx.getX(t*3+k):t*3+k);
   const cx=ids.reduce((a,i)=>a+pos.getX(i),0)/3,cy=ids.reduce((a,i)=>a+pos.getY(i),0)/3,cz=ids.reduce((a,i)=>a+pos.getZ(i),0)/3;
   const nx=(cx-min.x)/w,ny=(cy-min.y)/h,nz=(cz-min.z)/d,side=cx-centerX;let key='torso';
   // Remove the stray narrow cylinder behind N's left arm (identified in this GLB's local coordinates).
   if(model.name==='Imported Meshy N'&&cx<-.56&&cy>-.20&&cy<.06&&cz>.09&&cz<.28)continue;
   // N's tail curls out to the model's +X side in this GLB, not behind the torso on Z.
   const isN=model.name==='Imported Meshy N';
   // N's tail begins close to the body; include its full curled length, not just the outer tip.
   // N's tail is on the rear (negative-Z) side. Include the low curled section at its base as well as the upper loop.
   if(isN?(cx>min.x+w*.55&&ny>.36&&ny<.92):(nz<.32&&Math.abs(side)<w*.29&&ny>.08&&ny<.82))key='tail';
   else if(ny>.79)key='head';
   else if(ny<.39&&Math.abs(side)>w*.035)key=side<0?'leftLeg':'rightLeg';
   else if(ny>.30&&ny<.79&&Math.abs(side)>w*.19)key=side<0?'leftArm':'rightArm';
   else if(ny>.24&&ny<.57&&nz>.48&&Math.abs(side)<w*.24)key='coat';
   buckets[key].push(...ids);
  }
  for(const [key,ids] of Object.entries(buckets)){
   if(!ids.length)continue;
   let pivot;
   if(key==='head')pivot=new THREE.Vector3(centerX,min.y+h*.84,(min.z+max.z)/2);
   else if(key==='leftArm'||key==='rightArm')pivot=new THREE.Vector3(centerX+(key==='leftArm'?-w*.23:w*.23),min.y+h*.68,(min.z+max.z)/2);
   else if(key==='leftLeg'||key==='rightLeg')pivot=new THREE.Vector3(centerX+(key==='leftLeg'?-w*.105:w*.105),min.y+h*.38,(min.z+max.z)/2);
   else if(key==='tail')pivot=model.name==='Imported Meshy N'?new THREE.Vector3(min.x+w*.55,min.y+h*.43,(min.z+max.z)/2):new THREE.Vector3(centerX,min.y+h*.38,min.z+d*.12);
   else if(key==='coat')pivot=new THREE.Vector3(centerX,min.y+h*.43,min.z+d*.78);
   else pivot=new THREE.Vector3(centerX,min.y+h*.55,(min.z+max.z)/2);
   const attrs={position:[],normal:[],uv:[]};
   for(const i of ids){attrs.position.push(pos.getX(i)-pivot.x,pos.getY(i)-pivot.y,pos.getZ(i)-pivot.z);if(normal)attrs.normal.push(normal.getX(i),normal.getY(i),normal.getZ(i));if(uv)attrs.uv.push(uv.getX(i),uv.getY(i));}
   const partGeo=new THREE.BufferGeometry();partGeo.setAttribute('position',new THREE.Float32BufferAttribute(attrs.position,3));
   if(attrs.normal.length)partGeo.setAttribute('normal',new THREE.Float32BufferAttribute(attrs.normal,3));else partGeo.computeVertexNormals();
   if(attrs.uv.length)partGeo.setAttribute('uv',new THREE.Float32BufferAttribute(attrs.uv,2));
   const pivotGroup=new THREE.Group();pivotGroup.name='Imported '+key;pivotGroup.position.copy(pivot);
   const partMesh=new THREE.Mesh(partGeo,source.material);partMesh.castShadow=true;partMesh.receiveShadow=true;pivotGroup.add(partMesh);model.add(pivotGroup);parts[key].push(pivotGroup);
  }
  source.visible=false;
 }
 model.userData.rigParts=parts;
}
async function installImportedUziModel(buffer){
 const loader=new GLTFLoader();
 const gltf=await new Promise((resolve,reject)=>loader.parse(buffer,'',resolve,reject));
 const model=gltf.scene;
 model.name='Imported Meshy Uzi';
 buildImportedCharacterParts(model);
 model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const maxDim=Math.max(size.x,size.y,size.z)||1;
 model.scale.setScalar(2.55/maxDim);
 model.position.set(-center.x*model.scale.x,1.28-center.y*model.scale.y,-center.z*model.scale.z);
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>{m.side=THREE.DoubleSide;if(m.map)m.map.colorSpace=THREE.SRGBColorSpace;});}}});
 const u=player.userData;
 if(u.importedUziModel)player.remove(u.importedUziModel);
 model.userData.animBase={y:model.position.y,rx:model.rotation.x,ry:model.rotation.y,rz:model.rotation.z};
 model.userData.animPhase=Math.random()*Math.PI*2;
 u.importedUziModel=model;player.add(model);
 setImportedCharacterVisibility(selectedSkin);
 const status=$('uziModelStatus');if(status)status.textContent='UZI MODEL INSTALLED IN THIS BROWSER ✓';
}
async function restoreImportedUziModel(){
 try{const buffer=await readUziModelFile();if(buffer)await installImportedUziModel(buffer);}
 catch(err){console.warn('Could not restore imported Uzi model',err);const status=$('uziModelStatus');if(status)status.textContent='MODEL RESTORE FAILED — IMPORT THE GLB AGAIN';}
}
async function installImportedNModel(buffer){
 const loader=new GLTFLoader(),gltf=await new Promise((resolve,reject)=>loader.parse(buffer,'',resolve,reject)),model=gltf.scene;
 model.name='Imported Meshy N';buildImportedCharacterParts(model);model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),maxDim=Math.max(size.x,size.y,size.z)||1;
 model.scale.setScalar(2.55/maxDim);model.position.set(-center.x*model.scale.x,1.28-center.y*model.scale.y,-center.z*model.scale.z);
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>{m.side=THREE.DoubleSide;if(m.map)m.map.colorSpace=THREE.SRGBColorSpace;});}}});
 const u=player.userData;if(u.importedNModel)player.remove(u.importedNModel);
 model.userData.animBase={y:model.position.y,rx:model.rotation.x,ry:model.rotation.y,rz:model.rotation.z};model.userData.animPhase=Math.random()*Math.PI*2;
 u.importedNModel=model;player.add(model);setImportedCharacterVisibility(selectedSkin);
 const status=$('nModelStatus');if(status)status.textContent='N MODEL INSTALLED IN THIS BROWSER ✓';
}
async function restoreImportedNModel(){try{const b=await readNModelFile();if(b)await installImportedNModel(b);}catch(err){console.warn('Could not restore imported N model',err);const status=$('nModelStatus');if(status)status.textContent='MODEL RESTORE FAILED — IMPORT THE GLB AGAIN';}}

function applySkin(id,showToast=false,target=player,weaponId=equippedWeaponId(id)){
 const skin={...(SKINS[id]||SKINS.worker),...(window.COPPER9_DESIGNS?.[id]||{})};if(target===player)selectedSkin=id;const u=target.userData;
 // Take off any custom model first, and clear its weapon holder.
 if(u.cloudCharacter)u.cloudCharacter.removeFromParent();if(u.cloudHidden){u.cloudHidden.forEach(([o,v])=>o.visible=v);u.cloudHidden=null;}u.cloudCharacter=null;u.cloudWeaponAnchor=null;u.cloudMixer=null;u.cloudActions=null;u.cloudAction=null;u.cloudModelToken=(u.cloudModelToken||0)+1;
 assets.detach(target);if(u.handHolder){u.handHolder.removeFromParent();u.handHolder=null}
 const previousBodyMaterial=u.bodyShell.material,bodyMaterial=new THREE.MeshStandardMaterial({color:skin.body,metalness:.58,roughness:.36});u.body.traverse(child=>{if(child.isMesh&&child.material===previousBodyMaterial)child.material=bodyMaterial});
 u.headShell.material=new THREE.MeshStandardMaterial({color:skin.head,metalness:.58,roughness:.3});
 const eyeMaterial=new THREE.MeshStandardMaterial({color:skin.eye,emissive:skin.eye,emissiveIntensity:1.1,metalness:.2,roughness:.2});
 (u.eyes||[u.eye]).forEach(eye=>eye.material=eyeMaterial);
 u.limbs.forEach((part,i)=>part.traverse(child=>{if(child.isMesh)child.material=new THREE.MeshStandardMaterial({color:i%2?skin.body:skin.trim,metalness:.68,roughness:.32})}));
 u.wings.forEach(w=>w.traverse(child=>{if(child.isMesh)child.material=new THREE.MeshStandardMaterial({color:skin.head,metalness:.68,roughness:.3})}));
 const showWings=['n','v','j','tessa'].includes(id);u.wings.forEach(w=>w.visible=showWings);
 u.accessory.clear();
 if(target===player)setImportedCharacterVisibility(id);
 if(u.heldWeapon)u.heldWeapon.parent?.remove(u.heldWeapon);
 u.heldWeapon=buildHeldWeapon(u.limbs[3],id,weaponId);
 if(target===player)cloudGLTFCache.delete('characters:'+id);attachCloudCharacter(id,target);
 const add=(geo,color,x,y,z,rx=0,ry=0,rz=0,metalness=.35)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,metalness,roughness:.42,emissive:color,emissiveIntensity:.055}));m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;u.accessory.add(m);return m};
 const spike=(color,x,y,z,sx,sy,sz,rx=0,rz=0)=>add(new THREE.SphereGeometry(1,16,12),color,x,y,z,rx,0,rz).scale.set(sx*1.15,sy*.72,sz*1.15);
 const hair=skin.accent, dark=skin.head, silver=0xdce3e8;
 if(id==='uzi'){
  // Oversized purple hood and jagged purple hair make Uzi's silhouette distinct.
  add(new THREE.BoxGeometry(1.02,.94,.72),0x34294d,0,2.02,-.29);
  add(new THREE.BoxGeometry(.9,.17,.62),0x4d3c70,0,2.37,-.08);
  for(const side of [-1,1])add(new THREE.BoxGeometry(.16,.42,.18),0x8e65c8,side*.4,2.14,-.12,0,0,side*.12);
  add(new THREE.BoxGeometry(.62,.1,.06),0xc58aff,0,1.88,.31);
  add(new THREE.BoxGeometry(.28,.12,.12),0x9c70df,0,1.04,.28);
 }
 if(id==='n'){
  // Pilot cap, pale hair tufts and a bright cap badge.
  add(new THREE.BoxGeometry(.9,.2,.72),0xd8d3c2,0,2.34,-.02);
  add(new THREE.BoxGeometry(.78,.1,.48),0xb9c5cb,0,2.43,-.03);
  add(new THREE.BoxGeometry(.46,.055,.08),0xffd34f,0,2.39,.34);
  add(new THREE.BoxGeometry(.48,.09,.05),0xffd34f,0,2.18,.32);
  add(new THREE.BoxGeometry(.16,.28,.12),0xffd34f,0,1.64,.29);
 }
 if(id==='v'){
  // Long swept blonde hair, side locks and pink accents.
  add(new THREE.BoxGeometry(.88,.22,.72),0xe8d8a8,0,2.34,-.08);
  add(new THREE.BoxGeometry(.78,.08,.16),0xff5d9a,0,2.29,-.25);
  add(new THREE.BoxGeometry(.14,.38,.12),0xff5d9a,0,1.73,.29);
 }
 if(id==='j'){
  // Neat silver bob, corporate hairband and chest tie.
  add(new THREE.BoxGeometry(.9,.25,.7),0xd7dce2,0,2.31,-.08);
  add(new THREE.BoxGeometry(.96,.09,.12),0x28374a,0,2.4,-.05);
  for(const x of [-.38,.38])add(new THREE.BoxGeometry(.18,.42,.22),0xc6ccd4,x,2.06,-.02,0,0,x<0?-.12:.12);
  add(new THREE.BoxGeometry(.14,.38,.08),0xff526d,0,1.68,.29);
  add(new THREE.BoxGeometry(.25,.13,.09),0xff526d,0,1.86,.3);
  add(new THREE.BoxGeometry(.5,.08,.08),0x9aa8b8,0,1.02,.28);
 }
 if(id==='doll'){
  // Red bob haircut with fringe and a dark collar.
  add(new THREE.BoxGeometry(.96,.35,.78),0x8f303d,0,2.27,-.07);
  for(const x of [-.4,.4])add(new THREE.BoxGeometry(.2,.48,.24),0x9d3543,x,2.02,-.03,0,0,x<0?-.08:.08);
  add(new THREE.BoxGeometry(.72,.14,.38),0x291b27,0,1.73,-.02);
  add(new THREE.BoxGeometry(.18,.28,.1),0xff5967,0,1.08,.29);
 }
 if(id==='cyn'){
  // Pale hood, black bow and orange solver tendrils.
  add(new THREE.BoxGeometry(.2,.16,.1),0x17191f,-.12,2.34,.08,0,0,-.35);
  add(new THREE.BoxGeometry(.2,.16,.1),0x17191f,.12,2.34,.08,0,0,.35);
  for(const x of [-.34,.34]){add(new THREE.CylinderGeometry(.045,.07,.62,6),0x292a30,x,1.91,-.36,0,0,x<0?-.18:.18);spike(0xff8a36,x,1.56,-.36,.09,.22,.09,0,x<0?-.2:.2)}
  add(new THREE.SphereGeometry(.12,8,8),0xff8a36,0,1.1,.3);
 }
 // Extra silhouette and outfit layers make each drone read more like its show design.
 if(id==='uzi'){
  // Keep Uzi's face clear; her jagged purple hair remains on top of the head.
  add(new THREE.TorusGeometry(.34,.09,8,18),0x34294d,0,1.54,-.02,Math.PI/2,0,0);
  add(new THREE.BoxGeometry(.5,.32,.12),0x34294d,0,1.08,.27);
 }
 if(id==='n'){
  // N's fluffy white side hair and aviator ear pads.
  for(const side of [-1,1]){
   add(new THREE.BoxGeometry(.13,.22,.14),0x30333a,side*.43,2.0,0);
  }
  add(new THREE.BoxGeometry(.52,.07,.09),0xffd34f,0,1.83,.31);
 }
 if(id==='v'){
  // Longer blonde side locks and a fitted black collar.
  add(new THREE.TorusGeometry(.3,.075,8,18),0x25232a,0,1.55,-.02,Math.PI/2);
  add(new THREE.BoxGeometry(.24,.16,.1),0xff5d9a,0,1.12,.3);
 }
 if(id==='j'){
  // Corporate collar, tie and shoulder epaulettes.
  add(new THREE.BoxGeometry(.46,.16,.16),0xe8edf2,0,1.55,.18);
  add(new THREE.ConeGeometry(.09,.34,4),0xff526d,0,1.31,.31,Math.PI,0,0);
  for(const side of [-1,1])add(new THREE.BoxGeometry(.3,.12,.25),0x9aa8b8,side*.34,1.43,0,0,0,side*.08);
 }
 if(id==='doll'){
  // Doll's dark red uniform, high collar and layered hair panels.
  add(new THREE.BoxGeometry(.62,.5,.16),0x742b36,0,1.17,.25);
  add(new THREE.BoxGeometry(.5,.12,.18),0x20151d,0,1.48,.18);
  for(const side of [-1,1]){
   add(new THREE.BoxGeometry(.12,.32,.08),0xc34c58,side*.22,1.13,.34,0,0,side*.15);
  }
 }
 if(id==='cyn'){
  // White hair falls over the shoulders; a dark dress panel and bow finish the silhouette.
  add(new THREE.BoxGeometry(.7,.58,.14),0x24232b,0,1.13,.22);
  add(new THREE.BoxGeometry(.34,.16,.12),0x17191f,0,1.52,.27);
  add(new THREE.SphereGeometry(.09,8,8),0xff8a36,0,1.55,.35);
 }
 // Cinematic silhouette pass: rounded layered hair, cloth-like caps and stronger show-inspired details.
 const puff=(color,x,y,z,sx,sy,sz)=>{const m=add(new THREE.SphereGeometry(1,16,12),color,x,y,z);m.scale.set(sx,sy,sz);return m};
 const lock=(color,x,y,z,sx,sy,sz,rz=0,rx=0)=>{const m=add(new THREE.SphereGeometry(1,16,12),color,x,y,z,rx,0,rz);m.scale.set(sx*1.2,sy*.72,sz*1.2);return m};
 const ribbon=(color,x,y,z,w,h,d,rz=0)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z,0,0,rz);
 if(id==='uzi'){
  // Smooth violet crown; keep pointed strands away from Uzi's forehead and visor.
  ribbon(0x34294d,0,1.56,.17,.72,.22,.3);
 }
 if(id==='n'){
  ribbon(0xffd34f,0,2.39,.31,.18,.07,.035);
 }
 if(id==='v'){
  ribbon(0xff5d9a,0,2.24,.31,.72,.055,.04);
 }
 if(id==='j'){
  ribbon(0x273449,0,2.52,-.08,.72,.055,.08);
 }
 if(id==='n'){
  // Meshy-inspired N: long black pilot coat, plush collar, layered silver hair,
  // illuminated aviator band, precision silver limbs and a segmented stinger tail.
  const coatMat=new THREE.MeshStandardMaterial({color:0x11141a,metalness:.28,roughness:.78});
  const coatEdge=new THREE.MeshStandardMaterial({color:0x303640,metalness:.62,roughness:.36});
  const furMat=new THREE.MeshStandardMaterial({color:0xe5e1d7,roughness:.96});
  const furLight=new THREE.MeshStandardMaterial({color:0xf4f0e8,roughness:.94});
  const silverMat=new THREE.MeshStandardMaterial({color:0xcbd3d9,metalness:.82,roughness:.24});
  const yellowMat=new THREE.MeshStandardMaterial({color:0xffd34f,emissive:0x9a650e,emissiveIntensity:.8,metalness:.35,roughness:.24});
  const blackMat=new THREE.MeshStandardMaterial({color:0x080b11,metalness:.72,roughness:.28});
  const detailPart=(geo,mat,pos,rot)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(rot)m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=true;u.accessory.add(m);return m;};
  // Tailored long coat: back, front skirts, lapels, seams and belt.
  detailPart(new THREE.BoxGeometry(.57,.67,.13),coatMat,[0,1.17,-.015]);
  for(const side of [-1,1]){
   const skirt=detailPart(new THREE.BoxGeometry(.29,.76,.12),coatMat,[side*.16,.73,.025],[0,0,side*-.055]);
   skirt.scale.x=1.04;
   detailPart(new THREE.BoxGeometry(.075,.58,.035),coatEdge,[side*.285,.78,.09],[0,0,side*-.06]);
   detailPart(new THREE.BoxGeometry(.13,.12,.19),coatMat,[side*.29,1.43,0],[0,0,side*-.12]);
   detailPart(new THREE.BoxGeometry(.12,.12,.045),furLight,[side*.34,1.12,.09],[0,0,side*-.12]);
   detailPart(new THREE.BoxGeometry(.035,.49,.035),coatEdge,[side*.19,.92,.105],[0,0,side*-.08]);
   detailPart(new THREE.BoxGeometry(.055,.08,.035),yellowMat,[side*.21,1.12,.13]);
  }
  detailPart(new THREE.BoxGeometry(.055,.62,.035),silverMat,[0,1.08,.105]);
  detailPart(new THREE.BoxGeometry(.18,.075,.035),coatEdge,[0,1.05,.13]);
  detailPart(new THREE.BoxGeometry(.13,.1,.04),silverMat,[0,1.05,.16]);
  // Plush high collar with many separate soft tufts, wrapping both shoulders.
  for(let i=0;i<19;i++){
   const t=i/18, angle=Math.PI*.12+t*Math.PI*.76;
   const x=Math.cos(angle)*.34, z=.12+Math.sin(angle)*.13;
   const y=1.48+Math.sin(t*Math.PI)*.045;
   const tuft=detailPart(new THREE.SphereGeometry(1,10,8),i%3===0?furLight:furMat,[x,y,z]);
   tuft.scale.set(.095,.12,.105);
  }
  for(const side of [-1,1])for(let i=0;i<4;i++){
   const tuft=detailPart(new THREE.SphereGeometry(1,10,8),i%2?furMat:furLight,[side*(.34+i*.012),1.48-i*.045,.035]);
   tuft.scale.set(.105,.095,.11);
  }
  // Cuffs and tapered metallic forearm armor, matching the model's polished silver.
  for(const side of [-1,1]){
   detailPart(new THREE.TorusGeometry(.082,.025,8,16),furLight,[side*.42,.82,.02],[0,0,Math.PI/2]);
   const forearm=detailPart(new THREE.CylinderGeometry(.085,.115,.36,12),silverMat,[side*.43,.57,.015],[0,0,side*-.12]);
   detailPart(new THREE.TorusGeometry(.09,.018,8,16),yellowMat,[side*.43,.39,.015],[0,0,Math.PI/2]);
   // articulated finger plates
   for(let f=-1;f<=1;f++)detailPart(new THREE.BoxGeometry(.035,.12,.035),silverMat,[side*.43+f*.045,.25,.075],[0,0,f*.12]);
  }
  // Silver shin guards, black knee pivots and yellow boot-toe markers.
  for(const side of [-1,1]){
   detailPart(new THREE.SphereGeometry(.105,14,10),blackMat,[side*.14,.56,.025]);
   const shin=detailPart(new THREE.CylinderGeometry(.07,.105,.38,12),silverMat,[side*.145,.31,.035],[0,0,side*-.04]);
   detailPart(new THREE.BoxGeometry(.12,.055,.2),blackMat,[side*.145,.085,.09]);
   for(let k=-1;k<=1;k++)detailPart(new THREE.BoxGeometry(.035,.045,.025),yellowMat,[side*.145+k*.045,.08,.195]);
  }
  // Soft layered silver hair around the crown and nape, with swept fringe locks.
  const hairBase=0xd7d9d8, hairHi=0xf0eee8, hairShade=0xaeb6bc;
  const crown=detailPart(new THREE.SphereGeometry(1,22,16),hairBase,[0,2.26,-.025]);crown.scale.set(.37,.25,.31);
  for(let i=0;i<13;i++){
   const a=i/13*Math.PI*2;
   const lock=detailPart(new THREE.SphereGeometry(1,12,10),i%3===0?hairHi:hairBase,[Math.cos(a)*.27,2.18+(i%4)*.045,Math.sin(a)*.22-.025],[0,0,Math.cos(a)*-.25]);
   lock.scale.set(.16,.13,.19);
  }
  for(let i=0;i<6;i++){
   const x=-.25+i*.1;
   const fringe=detailPart(new THREE.SphereGeometry(1,12,10),i%2?hairBase:hairHi,[x,2.14+Math.abs(x)*.14,.255],[0,0,-.28-x*.5]);
   fringe.scale.set(.13,.19,.105);
  }
  for(const side of [-1,1])for(let i=0;i<3;i++){
   const sideLock=detailPart(new THREE.SphereGeometry(1,12,10),i===1?hairHi:hairShade,[side*(.31+i*.018),2.02-i*.09,.035]);
   sideLock.scale.set(.105,.18,.13);
  }
  // Aviator headband with separate glowing yellow lenses around the crown.
  const band=detailPart(new THREE.TorusGeometry(.355,.045,8,32),blackMat,[0,2.29,-.01],[Math.PI/2,0,0]);
  band.scale.set(1,1,.92);
  for(let i=0;i<7;i++){
   const a=Math.PI*.12+i/6*Math.PI*.76;
   const lamp=detailPart(new THREE.SphereGeometry(1,12,8),yellowMat,[Math.cos(a)*.34,2.31+Math.sin(a)*.19,.17]);
   lamp.scale.set(.052,.042,.025);
  }
  // Long curved segmented black cable tail, yellow segment markers and bright stinger.
  const tailCurve=new THREE.CatmullRomCurve3([
   new THREE.Vector3(.12,1.04,-.12),new THREE.Vector3(.34,.92,-.34),
   new THREE.Vector3(.58,.67,-.48),new THREE.Vector3(.72,.48,-.25),
   new THREE.Vector3(.78,.64,.02),new THREE.Vector3(.86,.88,.13)
  ]);
  detailPart(new THREE.TubeGeometry(tailCurve,42,.052,10,false),blackMat,[0,0,0]);
  for(let i=0;i<=17;i++){
   const t=i/18, p=tailCurve.getPoint(t);
   const joint=detailPart(new THREE.SphereGeometry(1,10,8),i%3===0?coatEdge:blackMat,[p.x,p.y,p.z]);
   joint.scale.set(.064,.064,.064);
   if(i%2===0){const mark=detailPart(new THREE.SphereGeometry(1,8,6),yellowMat,[p.x,p.y,p.z+.025]);mark.scale.set(.018,.018,.018);}
  }
  const tip=tailCurve.getPoint(1);
  const canister=detailPart(new THREE.CylinderGeometry(.085,.085,.22,12),yellowMat,[tip.x,tip.y-.11,tip.z],[0,0,Math.PI/2]);
  detailPart(new THREE.CylinderGeometry(.035,.055,.16,8),blackMat,[tip.x,tip.y-.28,tip.z],[0,0,Math.PI/2]);
  detailPart(new THREE.ConeGeometry(.045,.2,8),yellowMat,[tip.x,tip.y-.44,tip.z],[0,0,Math.PI/2]);
  // Distinctive yellow upper-arm identification patch.
  detailPart(new THREE.BoxGeometry(.16,.19,.025),yellowMat,[-.39,1.42,.085],[0,0,-.12]);
 }
 if(id==='doll'){
  // Traditional Russian ushanka: soft dark fur band and ear flaps.
  const fur=0x25242b;
  const brim=add(new THREE.BoxGeometry(.98,.16,.76),fur,0,2.49,-.045);
  const frontBand=add(new THREE.BoxGeometry(.9,.13,.12),fur,0,2.48,.335);
  for(const side of [-1,1]){
   const flap=add(new THREE.SphereGeometry(1,16,12),fur,side*.46,2.23,-.045);
   flap.scale.set(.15,.31,.19);
   add(new THREE.BoxGeometry(.12,.24,.12),fur,side*.46,2.12,.12,0,0,side*-.08);
  }
  // Small red star badge on the front of the hat.
  add(new THREE.CylinderGeometry(.105,.105,.035,5),0xff5967,0,2.49,.414,Math.PI/2,0,0);
 }


 if(id==='cyn'){
  // Oversized black bow and stitched-looking dark dress trim.
  // Distinct glowing Solver X eyes layered over the visor.
  const xmat=new THREE.MeshStandardMaterial({color:0xffdf58,emissive:0xff9b22,emissiveIntensity:2.8,metalness:.08,roughness:.18});
  for(const ex of [-.16,.16]){const a=new THREE.Mesh(new THREE.BoxGeometry(.22,.05,.045),xmat);a.position.set(ex,2.035,.405);a.rotation.z=Math.PI/4;u.accessory.add(a);const b=a.clone();b.position.z=.406;b.rotation.z=-Math.PI/4;u.accessory.add(b);}
 }
 if(id==='cyn'){
  // Rebuild Cyn as the Episode 8-inspired blonde-haired Solver form.
  // Clear the older placeholder hood so it cannot poke through the smooth hair.
  u.accessory.clear();
  const blonde=0xf0dfb8, blondeLight=0xffedcf, bowBlack=0x090a0e;
  const crown=add(new THREE.SphereGeometry(1,28,20),blonde,0,2.34,-.035);
  crown.scale.set(.39,.28,.32);
  const back=add(new THREE.SphereGeometry(1,24,16),blonde,0,2.18,-.17);
  back.scale.set(.36,.34,.24);
  // One distinct swept diagonal bang, rather than several rounded fringe tufts.
  const bangShape=new THREE.Shape();
  bangShape.moveTo(-.31,.12);bangShape.quadraticCurveTo(-.08,.19,.29,.12);
  bangShape.quadraticCurveTo(.17,-.01,-.10,-.20);
  bangShape.quadraticCurveTo(-.18,-.04,-.31,.12);
  const bangGeo=new THREE.ExtrudeGeometry(bangShape,{depth:.055,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.025,bevelThickness:.025});
  const bang=new THREE.Mesh(bangGeo,new THREE.MeshStandardMaterial({color:blondeLight,metalness:.12,roughness:.58}));
  bang.position.set(0,2.20,.30);bang.rotation.z=-.10;u.accessory.add(bang);
  for(const side of [-1,1]){
   const lock=add(new THREE.SphereGeometry(1,22,16),blonde,side*.34,2.02,.015);lock.scale.set(.15,.39,.19);lock.rotation.z=side*.12;
   const tip=add(new THREE.SphereGeometry(1,18,12),blondeLight,side*.31,1.78,.075);tip.scale.set(.13,.17,.15);tip.rotation.z=side*-.18;
  }
  // A large black double-loop bow sits on top of the hair.
  const loopL=add(new THREE.SphereGeometry(1,18,12),bowBlack,-.19,2.61,.005);loopL.scale.set(.19,.12,.075);loopL.rotation.z=-.32;
  const loopR=add(new THREE.SphereGeometry(1,18,12),bowBlack,.19,2.61,.005);loopR.scale.set(.19,.12,.075);loopR.rotation.z=.32;
  add(new THREE.SphereGeometry(.075,14,10),0x171820,0,2.61,.075);
  // Glowing yellow Solver X eyes and a small unsettling smile.
  const solverEye=new THREE.MeshBasicMaterial({color:0xffe45b});
  for(const ex of [-.16,.16]){
   for(const angle of [-Math.PI/4,Math.PI/4]){
    const slash=new THREE.Mesh(new THREE.BoxGeometry(.22,.045,.035),solverEye);
    slash.position.set(ex,2.035,.416);slash.rotation.z=angle;u.accessory.add(slash);
   }
  }
  const smile=add(new THREE.TorusGeometry(.105,.018,6,18,Math.PI),0x050609,0,1.91,.385,0,0,Math.PI);
 }
 if(id==='tessa'){
  // Tessa's black Cyn-inspired silhouette with a large, bright white bow.
  const bowMat=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xf8fbff,emissiveIntensity:1.45,metalness:.12,roughness:.22});
  const leftBow=new THREE.Mesh(new THREE.BoxGeometry(.36,.21,.14),bowMat);leftBow.position.set(-.19,2.37,.045);leftBow.rotation.z=-.48;u.accessory.add(leftBow);
  const rightBow=leftBow.clone();rightBow.position.x=.19;rightBow.rotation.z=.48;u.accessory.add(rightBow);
  const knot=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),bowMat);knot.position.set(0,2.35,.13);u.accessory.add(knot);
  ribbon(0xf8fbff,0,1.48,.31,.34,.055,.045);
 }

 // Private Character Studio designs are applied to every drone.
 const design=window.COPPER9_DESIGNS?.[id]||{};
 const eyeStyle=['glow','narrow','wide'].includes(design.eyeStyle)?design.eyeStyle:'glow';
 (u.eyes||[u.eye]).forEach(eye=>{eye.visible=true;eye.scale.set(.12,.07,.045);if(eyeStyle==='narrow')eye.scale.set(.13,.04,.045);if(eyeStyle==='wide')eye.scale.set(.135,.085,.045)});
 const bodyShape=design.bodyShape||'standard',headShape=design.headShape||'round',hairPart=design.hairPart||'signature',facePart=design.facePart||'glow';
 u.bodyShell.scale.set(bodyShape==='slim'?.84:bodyShape==='heavy'?1.16:1,1,bodyShape==='heavy'?1.12:1);
 if(facePart==='wide'){(u.eyes||[u.eye]).forEach(e=>e.scale.set(e.scale.x*1.25,e.scale.y*1.2,e.scale.z))}
 else if(facePart==='mono'){(u.eyes||[u.eye]).forEach((e,i)=>{e.visible=i===0;e.scale.set(.25,.04,.045)})}
 else{(u.eyes||[u.eye]).forEach(e=>{e.visible=true})}
 if(headShape==='visor')add(new THREE.BoxGeometry(.82,.14,.12),skin.accent,0,2.02,.34);
 else if(headShape==='helmet'){add(new THREE.BoxGeometry(.96,.2,.76),skin.trim,0,2.43,-.04);add(new THREE.BoxGeometry(.68,.08,.12),skin.accent,0,2.33,.32)}
 // "signature" keeps each drone's hand-built hairstyle. Other choices replace it cleanly.
 if(hairPart!=='signature'){
  u.accessory.children.forEach(part=>{if(id!=='tessa'&&part.position.y>1.78)part.visible=false});
  const hairColor=skin.accent;
  if(hairPart==='tufts'||hairPart==='spikes'){
   const count=hairPart==='spikes'?5:3;
   for(let i=0;i<count;i++){const x=(i-(count-1)/2)*.18;const m=add(new THREE.SphereGeometry(1,16,12),hairColor,x,2.45,-.015);m.scale.set(.15,.22,.15);m.rotation.z=-x*.65}
  }else if(hairPart==='long'||hairPart==='sideLocks'){
   for(const side of [-1,1]){const m=add(new THREE.SphereGeometry(1,16,12),hairColor,side*.4,2.02,-.04);m.scale.set(.17,.43,.16);m.rotation.z=side*.13}
  }else if(hairPart==='fringe'){
   for(let i=0;i<7;i++){const x=(i-3)*.105;const m=add(new THREE.SphereGeometry(1,14,10),hairColor,x,2.24,.31);m.scale.set(.08,.2,.09);m.rotation.z=-x*.7}
   for(let i=0;i<3;i++){const x=(i-1)*.18;const capStrand=add(new THREE.SphereGeometry(1,14,10),hairColor,x,2.39,-.05);capStrand.scale.set(.12,.1,.12);capStrand.rotation.z=-x*.35;}
  }else if(hairPart==='bob'){
   for(let i=0;i<3;i++){const x=(i-1)*.2;const capStrand=add(new THREE.SphereGeometry(1,14,10),hairColor,x,2.35,-.06);capStrand.scale.set(.13,.13,.12);capStrand.rotation.z=-x*.25;}
   for(const side of [-1,1])add(new THREE.BoxGeometry(.18,.52,.22),hairColor,side*.39,2.02,-.02,0,0,side*.08);
  }
 }
 // Additional modular details selected in the private workshop.
 const earPart=design.earPart||'none',tailPart=design.tailPart||'none',wingPart=design.wingPart||'none',emblemPart=design.emblemPart||'core',handPart=design.handPart||'claws',legPart=design.legPart||'standard',expressionPart=design.expressionPart||'neutral';
 if(earPart==='antenna'){for(const x of [-.3,.3]){const a=add(new THREE.SphereGeometry(1,14,10),skin.accent,x,2.57,-.02);a.scale.set(.065,.2,.065)}}
 else if(earPart==='pointed'){for(const x of [-.53,.53])add(new THREE.ConeGeometry(.17,.55,8),skin.head,x,2.37,0)}
 else if(earPart==='round'){for(const x of [-.53,.53])add(new THREE.SphereGeometry(.2,12,10),skin.head,x,2.1,0)}
  const detail=(geo,color,x,y,z,rx=0,ry=0,rz=0)=>add(geo,color,x,y,z,rx,ry,rz,.72);
  if(tailPart!=='none'){
   const zombie=tailPart==='zombie',pts=zombie?[new THREE.Vector3(0,1.18,-.25),new THREE.Vector3(-.18,.98,-.58),new THREE.Vector3(-.42,.78,-.88),new THREE.Vector3(-.3,.5,-1.16)]:[new THREE.Vector3(0,1.2,-.28),new THREE.Vector3(.15,.95,-.65),new THREE.Vector3(.34,.72,-.95),new THREE.Vector3(.28,.48,-1.18)];
   const curve=new THREE.CatmullRomCurve3(pts);
   detail(new THREE.TubeGeometry(curve,32,zombie?.085:.052,10,false),zombie?skin.accent:skin.trim,0,0,0);
   for(let i=1;i<4;i++){const p=curve.getPoint(i/4);detail(new THREE.TorusGeometry(zombie?.09:.06,.018,6,12),skin.trim,p.x,p.y,p.z,Math.PI/2,0,0)}
   if(tailPart==='spike'||zombie){for(let i=0;i<3;i++)detail(new THREE.ConeGeometry(.075,.22,6),skin.accent,.28-i*.1,.34+i*.08,-1.18-i*.04,0,0,-.45)}
   if(tailPart==='fluffy'){for(let i=0;i<5;i++)detail(new THREE.SphereGeometry(.095,10,8),skin.accent,.28+Math.cos(i*1.25)*.12,.48+Math.sin(i*1.25)*.12,-1.18)}
   if(tailPart==='disassembly'){
    detail(new THREE.CylinderGeometry(.12,.085,.28,12),skin.trim,.28,.34,-1.22,0,0,.08);
    detail(new THREE.CylinderGeometry(.085,.12,.08,12),skin.accent,.28,.17,-1.22);
    detail(new THREE.ConeGeometry(.06,.22,10),0xcbd5df,.28,.02,-1.22,0,0,Math.PI);
    detail(new THREE.TorusGeometry(.1,.018,6,14),0xf3d34a,.28,.3,-1.22,Math.PI/2,0,0);
   }
  }
  const wingPlate=(x,y,z,w,h,color,rz)=>{const p=detail(new THREE.BoxGeometry(w,h,.075),color,x,y,z,0,0,rz);return p};
  if(wingPart==='disassembly'||wingPart==='zombie'||wingPart!=='none'){
   for(const side of [-1,1]){
    if(wingPart==='disassembly'){
     const root=wingPlate(side*.64,1.58,-.23,.34,.2,0x252c38,side*-.35);
     const spar=wingPlate(side*.94,1.68,-.29,.78,.105,0x596575,side*-.48);
     wingPlate(side*1.05,1.43,-.31,.62,.12,0x343d4b,side*-.62);
     for(let n=0;n<4;n++){const x=side*(.62+n*.16),y=1.84-n*.12;const blade=detail(new THREE.ConeGeometry(.12,.55,4),n%2?0x596575:0x303846,x,y,-.3,0,0,side*-.9);blade.scale.z=.42}
     const tip=detail(new THREE.ConeGeometry(.17,.48,4),0x171d27,side*1.3,1.93,-.29,0,0,side*-.82);
     for(let n=0;n<3;n++)wingPlate(side*(.76+n*.18),1.7-n*.12,-.36,.24,.045,0xf3d34a,side*-.48);
     detail(new THREE.CylinderGeometry(.1,.1,.13,10),0xaeb8c4,side*.53,1.58,-.25,0,0,Math.PI/2);
    }else if(wingPart==='zombie'){
     const membrane=wingPlate(side*.88,1.56,-.24,.78,.55,0x394b45,side*-.38);
     for(let n=0;n<5;n++){const x=side*(.56+n*.17),y=1.35-(n%2)*.12;detail(new THREE.ConeGeometry(.09,.34,4),0x263b35,x,y,-.29,0,0,side*(Math.PI+.12))}
     for(let n=0;n<4;n++){const vein=wingPlate(side*(.64+n*.14),1.53-n*.07,-.32,.38,.025,0x86a66d,side*-.38);vein.scale.z=.5}
     detail(new THREE.CylinderGeometry(.035,.055,.66,7),0x86a66d,side*.62,1.62,-.34,0,0,side*-.8);
     detail(new THREE.TorusGeometry(.12,.025,6,12),0x6f8761,side*.55,1.56,-.29,Math.PI/2,0,0);
    }else{
     const w=wingPart==='small'?.38:wingPart==='large'?.82:.58;
     wingPlate(side*(.48+w/2),1.48,-.2,w,.62,skin.trim,side*-.18);
     for(let n=0;n<3;n++)wingPlate(side*(.52+n*w/3),1.42-n*.12,-.27,w*.38,.12,skin.head,side*-.22);
     detail(new THREE.CylinderGeometry(.045,.045,.58,8),skin.accent,side*.52,1.48,-.31,0,0,side*-.35);
    }
   }
  }
  if(emblemPart!=='none'){
   const geo=emblemPart==='heart'?new THREE.OctahedronGeometry(.16,1):emblemPart==='star'?new THREE.OctahedronGeometry(.19):emblemPart==='skull'?new THREE.SphereGeometry(.14,12,10):new THREE.CylinderGeometry(.14,.14,.075,16);
   detail(geo,skin.accent,0,1.18,.34,Math.PI/2,0,0);
   detail(new THREE.TorusGeometry(.19,.018,6,20),skin.trim,0,1.18,.36,Math.PI/2,0,0);
   if(emblemPart==='core'){detail(new THREE.SphereGeometry(.055,10,8),0xffffff,0,1.18,.405)}
   if(emblemPart==='skull'){for(const x of [-.055,.055])detail(new THREE.SphereGeometry(.025,8,6),0xffd34f,x,1.2,.46)}
  }
  if(handPart!=='normal'){for(const x of [-.53,.53]){
   detail(new THREE.BoxGeometry(.2,.16,.18),skin.trim,x,1.54,.02);
   if(handPart==='paws'){detail(new THREE.SphereGeometry(.14,12,10),skin.accent,x,1.48,.12);for(let n=-1;n<=1;n++)detail(new THREE.SphereGeometry(.045,8,6),skin.trim,x+n*.075,1.42,.2)}
   else for(let n=-1;n<=1;n++)detail(new THREE.ConeGeometry(.055,.2,6),skin.accent,x+n*.075,1.39,.12,0,0,Math.PI)
  }}
  if(legPart==='boots'){for(const x of [-.23,.23]){
   detail(new THREE.BoxGeometry(.29,.24,.38),skin.trim,x,.12,.12);
   detail(new THREE.BoxGeometry(.3,.055,.39),0x252b34,x,.025,.14);
   detail(new THREE.BoxGeometry(.2,.045,.025),skin.accent,x,.19,.32);
   for(let n=-1;n<=1;n++)detail(new THREE.SphereGeometry(.025,8,6),0xcbd5df,x+n*.07,.13,.32);
  }}
  if(legPart==='digitigrade'){for(const x of [-.23,.23]){
   detail(new THREE.ConeGeometry(.12,.34,8),skin.trim,x,.35,-.13,0,0,Math.PI);
   detail(new THREE.BoxGeometry(.16,.08,.28),skin.head,x,.12,.1);
  }}
 if(expressionPart==='happy')add(new THREE.TorusGeometry(.11,.025,6,14,Math.PI),skin.accent,0,1.91,.43);
 if(expressionPart==='angry'){for(const x of [-.19,.19])add(new THREE.BoxGeometry(.2,.045,.06),skin.accent,x,2.22,.44)}
 if(expressionPart==='surprised')add(new THREE.SphereGeometry(.09,10,8),skin.accent,0,1.88,.44);

 // Rebuild signature head accessories after workshop styling so saved editor options cannot hide them.
 if(id==='cyn'){
  const hairWhite=0xe4e5e2,hairShade=0xc7c9c7;
  const puff=(color,x,y,z,sx,sy,sz,rz=0)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),new THREE.MeshStandardMaterial({color,roughness:.82}));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.z=rz;m.castShadow=true;u.accessory.add(m);return m};
  // Smooth continuous-looking bob with rounded crown and gently curved fringe.
  puff(hairWhite,0,2.43,-.07,.5,.24,.43);
  puff(hairWhite,-.34,2.12,.1,.19,.34,.2,-.12);puff(hairWhite,.34,2.12,.1,.19,.34,.2,.12);
  for(const side of [-1,1]){
   puff(hairWhite,side*.43,1.88,.015,.17,.43,.18,side*.08);
   puff(hairShade,side*.45,1.58,-.005,.135,.25,.15,side*.06);
  }
  // Large black bow resting on top of Cyn's hair.
  const bowMat=new THREE.MeshStandardMaterial({color:0x111218,metalness:.18,roughness:.48});
  const bowL=new THREE.Mesh(new THREE.SphereGeometry(1,20,16),bowMat);bowL.position.set(-.22,2.62,.12);bowL.scale.set(.22,.14,.09);bowL.rotation.z=-.38;u.accessory.add(bowL);
  const bowR=bowL.clone();bowR.position.x=.22;bowR.rotation.z=.38;u.accessory.add(bowR);
  const knot=new THREE.Mesh(new THREE.SphereGeometry(.085,16,12),bowMat);knot.position.set(0,2.61,.19);u.accessory.add(knot);
 }
 if(id==='tessa'){
  // Fully spherical white astronaut helmet with a solid glossy-black front faceplate.
  const helmetCenter=new THREE.Vector3(0,2.08,-.015);
  const helmetScale=new THREE.Vector3(1,1,1);
  const whiteMat=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.24,roughness:.32,side:THREE.DoubleSide});
  const shell=new THREE.Mesh(new THREE.SphereGeometry(.67,48,32),whiteMat);
  shell.position.copy(helmetCenter);shell.scale.copy(helmetScale);u.accessory.add(shell);
  const visorMat=new THREE.MeshPhysicalMaterial({color:0x080a10,metalness:.62,roughness:.16,clearcoat:1,clearcoatRoughness:.12,side:THREE.DoubleSide});
  const visor=new THREE.Mesh(new THREE.SphereGeometry(.676,48,32,0,Math.PI,.58,1.98),visorMat);
  visor.position.copy(helmetCenter);visor.scale.copy(helmetScale);u.accessory.add(visor);
  const rimMat=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.32,roughness:.28});
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.615,.055,16,48),rimMat);rim.rotation.x=Math.PI/2;rim.position.set(0,1.82,-.015);u.accessory.add(rim);
  for(const side of [-1,1]){
   const pod=new THREE.Mesh(new THREE.SphereGeometry(.125,24,18),rimMat);pod.position.set(side*.625,2.08,-.02);pod.scale.set(1,1,.9);u.accessory.add(pod);
   const light=new THREE.Mesh(new THREE.SphereGeometry(.04,16,12),new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:.35}));light.position.set(side*.69,2.08,.045);u.accessory.add(light);
  }
  // Keep Tessa's signature white bow on the upper front of the helmet.
  const bowMat=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.12,roughness:.28});
  const leftBow=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),bowMat);leftBow.position.set(-.2,2.55,.36);leftBow.scale.set(.2,.13,.075);leftBow.rotation.z=-.42;u.accessory.add(leftBow);
  const rightBow=leftBow.clone();rightBow.position.x=.2;rightBow.rotation.z=.42;u.accessory.add(rightBow);
  const knot=new THREE.Mesh(new THREE.SphereGeometry(.075,18,14),bowMat);knot.position.set(0,2.55,.43);u.accessory.add(knot);
 }

 // Shared silhouette pass based on the user's silver-and-black disassembly drone model.
 // Keep each character's signature hair, face, and accent colors, but give the cast
 // the same tailored coat, pale fur collar, segmented silver armor, and cable tail.
 const coatMat=new THREE.MeshStandardMaterial({color:0x11151d,metalness:.38,roughness:.72});
 const coatEdge=new THREE.MeshStandardMaterial({color:0x3b4652,metalness:.72,roughness:.3});
 const silverMat=new THREE.MeshStandardMaterial({color:0xcbd4dc,metalness:.82,roughness:.24});
 const furMat=new THREE.MeshStandardMaterial({color:0xe8e6df,metalness:.08,roughness:.94});
 const warningMat=new THREE.MeshStandardMaterial({color:0xf2cf43,emissive:0x6b4a08,emissiveIntensity:.38,metalness:.35,roughness:.3});
 // Long black coat with split lower panels and a fitted waist.
 add(new THREE.BoxGeometry(.68,.72,.105),0x11151d,0,1.12,.205,0,0,0,.35);
 add(new THREE.BoxGeometry(.27,.58,.035),0x202630,-.19,1.08,.27,0,0,.035,.48);
 add(new THREE.BoxGeometry(.27,.58,.035),0x202630,.19,1.08,.27,0,0,-.035,.48);
 add(new THREE.BoxGeometry(.7,.085,.13),0x080c13,0,1.48,.2,0,0,0,.7);
 add(new THREE.BoxGeometry(.14,.12,.035),0xf0f2ee,0,1.48,.28,0,0,0,.6);
 // Bright seam piping and a small yellow warning tab.
 add(new THREE.BoxGeometry(.018,.58,.018),0x8995a2,-.29,1.11,.28,0,0,.02,.65);
 add(new THREE.BoxGeometry(.018,.58,.018),0x8995a2,.29,1.11,.28,0,0,-.02,.65);
 add(new THREE.BoxGeometry(.13,.1,.035),0xf2cf43,.34,1.43,.16,0,0,-.12,.4);
 // Soft pale fur collar, built from overlapping rounded tufts rather than a hard ring.
 for(let i=0;i<9;i++){const a=Math.PI*.12+i*Math.PI*.76/8;const p=add(new THREE.SphereGeometry(1,16,12),0xe8e6df,Math.cos(a)*.31,1.66+Math.sin(a)*.075,.12);p.scale.set(.105,.12,.09)}
 // Segmented silver forearm and shin guards with small yellow safety marks.
 for(const side of [-1,1]){
  const fore=add(new THREE.CapsuleGeometry(.073,.2,5,10),0xcbd4dc,side*.405,1.12,.055,0,0,side*-.12,.82);
  fore.scale.set(.92,1,.72);
  add(new THREE.BoxGeometry(.17,.045,.13),0xf2cf43,side*.405,1.25,.09,0,0,side*-.12,.5);
  add(new THREE.CapsuleGeometry(.073,.25,5,10),0xcbd4dc,side*.145,.39,.035,0,0,side*.04,.82);
  add(new THREE.BoxGeometry(.13,.035,.14),0xf2cf43,side*.145,.52,.09,0,0,0,.5);
  add(new THREE.BoxGeometry(.16,.07,.2),0x151a22,side*.145,.075,.055,0,0,0,.72);
  for(let k=0;k<3;k++)add(new THREE.SphereGeometry(.018,8,6),0xf2cf43,side*.145+(k-1)*.045,.04,.16);
 }
 // Articulated black cable tail with yellow joint bands and a pointed silver stinger.
 if(tailPart==='none'){
  const pts=[new THREE.Vector3(.17,1.12,-.16),new THREE.Vector3(.48,1.02,-.28),new THREE.Vector3(.72,.78,-.38),new THREE.Vector3(.66,.52,-.48),new THREE.Vector3(.9,.4,-.58)];
  const curve=new THREE.CatmullRomCurve3(pts);
  const cableMat=new THREE.MeshStandardMaterial({color:0x11151d,metalness:.72,roughness:.28});
  add(new THREE.TubeGeometry(curve,36,.045,10,false),0x11151d,0,0,0,0,0,0,.75);
  for(let i=1;i<6;i++){const p=curve.getPoint(i/6);const band=add(new THREE.TorusGeometry(.052,.012,6,12),0xf2cf43,p.x,p.y,p.z,Math.PI/2,0,0,.6)}
  add(new THREE.CylinderGeometry(.085,.06,.2,12),0xf2cf43,.9,.3,-.58,0,0,.15,.7);
  add(new THREE.ConeGeometry(.035,.2,10),0xcbd4dc,.9,.12,-.58,0,0,Math.PI,.85);
 }

 if(assets.attach(target,id)){const hand=target.userData.custom.hand;if(hand){u.heldWeapon?.parent?.remove(u.heldWeapon);u.handHolder=new THREE.Group();u.handHolder.position.set(hand[0],hand[1]+.62,hand[2]-.16);target.add(u.handHolder);u.heldWeapon=buildHeldWeapon(u.handHolder,id,weaponId);const bone=target.userData.custom.handBone;if(bone){target.updateMatrixWorld(true);bone.attach(u.handHolder)}}}if(target!==player)return;specialCooldown=0;updateSlots();$('playerName').textContent=skin.name.toUpperCase();document.querySelectorAll('[data-skin]').forEach(b=>b.classList.toggle('chosen',b.dataset.skin===id));if(showToast)toast(skin.name+' EQUIPPED — '+WEAPON_NAMES[id]);
}
const assetProblems=[];
// co-op state
let net={role:null,connected:false,send(){}},friend=null,downed=0,downUntil=0,wasGuest=false,nextPickupId=1;
const assets=await createAssets(THREE,scene,m=>{console.warn(m);assetProblems.push(m)});
let sfxVolume=.7;try{const v=Number(localStorage.getItem('copper9-sfx')??.7);if(v>=0&&v<=1)sfxVolume=v}catch(e){}
const sfx=createSfx(()=>sfxVolume,assets.sounds);
const DIFFICULTY={easy:{label:'EASY',hp:.75,damage:.6},normal:{label:'NORMAL',hp:1,damage:1},hard:{label:'HARD',hp:1.35,damage:1.45}};
if(!DIFFICULTY[progress.difficulty])progress.difficulty='normal';
const DIFF=DIFFICULTY[progress.difficulty];
progress.run=Object.assign({level:1,xp:0,scrap:0},progress.run);
progress.upgrades=Object.assign({armor:0,power:0,stamina:0},progress.upgrades);
progress.checkpoints=progress.checkpoints||{};
const saved=progress.checkpoints[MAP.name]||progress.checkpoints[MAP.theme]||{stage:0,collected:0,kills:0};
const UPGRADES={armor:{name:'Armor plating',info:'+20 max HP'},power:{name:'Weapon tuning',info:'+10% damage'},stamina:{name:'Coolant cell',info:'+25 sprint energy'}};
const MAX_UPGRADE=5;
const maxHp=()=>100+progress.upgrades.armor*20,maxStamina=()=>100+progress.upgrades.stamina*25,powerBonus=()=>1+progress.upgrades.power*.1;
const player=makeDrone('worker',0xe3e9ed);player.position.set(0,0,7);scene.add(player);applySkin('worker');

const uziModelInput=$('uziModelFile');if(uziModelInput)uziModelInput.addEventListener('change',async()=>{const file=uziModelInput.files?.[0];if(!file)return;const status=$('uziModelStatus');try{if(!/\.glb$/i.test(file.name))throw new Error('Please choose a .glb file');if(file.size>40*1024*1024)throw new Error('GLB must be under 40 MB');if(status)status.textContent='IMPORTING UZI MODEL…';await saveUziModelFile(file);await installImportedUziModel(await file.arrayBuffer());if(selectedSkin!=='uzi')document.querySelector('.skin-choice[data-skin="uzi"]')?.click();}catch(err){console.error(err);if(status)status.textContent=err.message||'IMPORT FAILED';}finally{uziModelInput.value='';}});

const nModelInput=$('nModelFile');if(nModelInput)nModelInput.addEventListener('change',async()=>{const file=nModelInput.files?.[0];if(!file)return;const status=$('nModelStatus');try{if(!/\.glb$/i.test(file.name))throw new Error('Please choose a .glb file');if(file.size>40*1024*1024)throw new Error('GLB must be under 40 MB');if(status)status.textContent='IMPORTING N MODEL…';await saveNModelFile(file);await installImportedNModel(await file.arrayBuffer());if(selectedSkin!=='n')document.querySelector('.skin-choice[data-skin="n"]')?.click();}catch(err){console.error(err);if(status)status.textContent=err.message||'IMPORT FAILED';}finally{nModelInput.value='';}});
let playerYaw=Math.PI, cameraYaw=Math.PI,cameraPitch=.28,health=maxHp(),xp=progress.run.xp,level=progress.run.level,scrap=progress.run.scrap,kills=saved.kills,stamina=maxStamina(),sprinting=false,stepTimer=0,selectedSlot=0,attackCooldown=0,empCooldown=0,repairCooldown=0,gameStarted=false,paused=false,dialogueOpen=false;
// ---- Settings (remembered between visits) ----
const settings={sensitivity:1,invertY:false,autoFollow:true,distance:6,showMap:false};
try{Object.assign(settings,JSON.parse(localStorage.getItem('copper9-settings')||'{}'))}catch(e){}
function saveSettings(){try{localStorage.setItem('copper9-settings',JSON.stringify(settings))}catch(e){}}
let inMenu=true,lastLook=-10;
const npcs=[];function addNPC(name,x,z,role){const g=makeDrone('npc',0xb6c7d0);g.position.set(x,0,z);scene.add(g);assets.attach(g,name.toLowerCase());npcs.push({name,x,z,role,mesh:g});}addNPC('FORGOTTEN WORKER',MAP.theme==='forgotten-worker'?0:24,MAP.theme==='forgotten-worker'?-9:24,'mystery');addNPC('THAD',-7,2,'scout');addNPC('LIZZY',13,4,'mechanic');addNPC('V',-19,-27,'hunter')
// Each enemy type has its own shape, toughness, speed and bite.
const ENEMY_TYPES={crawler:{hp:40,speed:3.6,damage:6},sentry:{hp:55,speed:2.8,damage:8},brute:{hp:90,speed:1.9,damage:12},boss:{hp:0,speed:2.5,damage:15},'forgotten-worker':{hp:0,speed:2.9,damage:19},'eldritch-j':{hp:0,speed:2.25,damage:18},'solver-stalker':{hp:0,speed:2.65,damage:21}};
// A box with softened edges: pull each corner in, then push it back out along a curve.
function roundedBox(w,h,d){
 const r=Math.min(w,h,d)*.42,geo=new THREE.BoxGeometry(w,h,d,6,6,6),pos=geo.attributes.position,normal=geo.attributes.normal,v=new THREE.Vector3(),c=new THREE.Vector3(),half=new THREE.Vector3(w/2-r,h/2-r,d/2-r),low=half.clone().negate();
 for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i);c.copy(v).clamp(low,half);v.sub(c).normalize();normal.setXYZ(i,v.x,v.y,v.z);v.multiplyScalar(r).add(c);pos.setXYZ(i,v.x,v.y,v.z)}
 return geo;
}
function makeEnemy(type,variant='standard'){
 const g=new THREE.Group(),body=new THREE.Group();g.add(body);
 const colors={crawler:0x3f4a2e,sentry:0x6d7280,brute:0x7a4a22,boss:0x2a1020,'solver-stalker':0x21102f,'forgotten-worker':0x302638};
 const hull=new THREE.MeshStandardMaterial({color:colors[type]||0x53606d,metalness:.7,roughness:.35,emissive:0x000000});
 const eye=new THREE.MeshStandardMaterial({color:0xff3b4e,emissive:0xff1030,emissiveIntensity:1.5});
 const add=(parent,geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m};
 const B=roundedBox,S=r=>new THREE.SphereGeometry(r,24,18),C=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,20),K=(r,h)=>new THREE.ConeGeometry(r,h,16);
 const legs=[],spinners=[],tendrils=[];
 const spiderLegs=(count,height,reach)=>{for(let i=0;i<count;i++){const side=i%2?1:-1,z=(Math.floor(i/2)/(count/2-1)-.5)*1.1;const leg=new THREE.Group();leg.position.set(side*.35,height,z);g.add(leg);legs.push(leg);add(leg,B(reach,.11,.11),mats.dark,side*reach*.45,.15,0,0,0,side*.45);add(leg,K(.09,height+.35),hull,side*reach*.9,-(height-.3)/2,0,Math.PI)}};
 const makeCynBoss=()=>{
  const pale=new THREE.MeshStandardMaterial({color:0xd8d2bd,metalness:.48,roughness:.42});
  const porcelain=new THREE.MeshStandardMaterial({color:0xf0e9d5,metalness:.22,roughness:.52});
  const black=new THREE.MeshStandardMaterial({color:0x090811,metalness:.48,roughness:.28});
  const cloth=new THREE.MeshStandardMaterial({color:0x211522,metalness:.12,roughness:.85});
  const orange=new THREE.MeshStandardMaterial({color:0xff8a24,emissive:0xff3c08,emissiveIntensity:2.4});
  const red=new THREE.MeshStandardMaterial({color:0x9d153e,emissive:0x500018,emissiveIntensity:1.2});
  // A tall, unsettling drone silhouette with a porcelain mask and torn maid-like shell.
  const torso=add(body,B(.72,.95,.43),cloth,0,1.45,0);torso.rotation.z=-.05;
  add(body,B(.82,.16,.5),pale,0,1.91,0);
  add(body,B(.95,.42,.64),cloth,0,.88,-.02,0,0,-.06);
  add(body,B(.72,.12,.54),red,0,.64,.02);
  const neck=add(body,C(.13,.17,.24),black,0,2.04,0);
  const head=new THREE.Group();head.position.set(0,2.42,.04);body.add(head);
  add(head,S(.39),porcelain,0,0,0).scale.set(.88,1.08,.78);
  add(head,S(.30),black,0,.015,.235).scale.set(1,.74,.42);
  // Two blazing orange eyes and a narrow, expressionless mouth slit.
  for(const x of [-.145,.145]){add(head,S(.075),orange,x,.035,.365).scale.set(1,.68,.45);add(head,S(.022),black,x,.035,.397)}
  add(head,B(.19,.025,.025),red,0,-.19,.39);
  // Heavy black hair cap and long side locks frame the face.
  add(head,S(.40),black,0,.27,-.04).scale.set(1.02,.62,.92);
  for(const side of [-1,1]){
   const lock=add(head,B(.16,.68,.2),black,side*.32,-.28,.12,0,0,side*.13);lock.position.y=-.24;
   add(head,K(.12,.48),black,side*.32,-.72,.13,Math.PI,0,side*.12);
  }
  for(let i=-2;i<=2;i++)add(head,K(.095,.38),black,i*.13,.45,.02,0,0,-i*.14);
  // Long, thin arms with oversized claw hands.
  for(const side of [-1,1]){
   const arm=new THREE.Group();arm.position.set(side*.47,1.78,0);body.add(arm);legs.push(arm);
   add(arm,C(.105,.075,.72),pale,side*.04,-.34,0,0,0,side*.12);
   add(arm,S(.13),black,side*.08,-.76,.05);
   for(let k=-1;k<=1;k++)add(arm,K(.035,.27),black,side*.08+k*.07,-.94,.13,Math.PI,0,k*.16);
   const leg=new THREE.Group();leg.position.set(side*.22,.57,0);body.add(leg);legs.push(leg);
   add(leg,C(.13,.10,.72),pale,0,-.34,0);
   add(leg,B(.27,.15,.42),black,0,-.73,.1);
  }
  // Six articulated Solver tendrils: curved segmented silhouettes with glowing tips.
  const tendrilMat=new THREE.MeshStandardMaterial({color:0x090711,metalness:.58,roughness:.25});
  for(let i=0;i<6;i++){
   const side=i%2?1:-1,row=Math.floor(i/2),root=new THREE.Group();root.position.set(side*.2,1.62-row*.16,-.22);root.rotation.z=side*(.45+row*.25);g.add(root);tendrils.push(root);
   const pts=[new THREE.Vector3(0,0,0),new THREE.Vector3(side*.55,.22,-.18),new THREE.Vector3(side*(.95+row*.12),-.18,-.34),new THREE.Vector3(side*(1.12+row*.15),-.72+row*.14,-.18)];
   const curve=new THREE.CatmullRomCurve3(pts);const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,18,.075-row*.006,7,false),tendrilMat);tube.castShadow=true;root.add(tube);
   const tip=add(root,S(.105),orange,pts[3].x,pts[3].y,pts[3].z);tip.scale.set(.7,.7,.7);
   add(root,K(.07,.3),red,pts[3].x,pts[3].y-.16,pts[3].z,Math.PI);
  }
  // Floating Solver halo and a pulsing core behind her shoulders.
  const halo=add(g,new THREE.TorusGeometry(.72,.055,10,48),red,0,3.45,-.2,Math.PI/2);
  const core=add(g,new THREE.IcosahedronGeometry(.24,1),orange,0,2.15,-.72);core.userData.solverCore=true;
  g.userData.cynBoss=true;g.userData.solverHalo=halo;g.userData.solverCore=core;
 };
 if(type==='boss'&&MAP.cynBoss){makeCynBoss();}
 else if(type==='crawler'){
  spiderLegs(6,.6,.8);add(body,S(.45),hull,0,.7,-.1).scale.set(1,.65,1.35);add(body,S(.26),mats.dark,0,.72,.55);
  for(const x of [-.14,0,.14])add(body,S(.055),eye,x,.8,.76);for(const x of [-.15,.15])add(body,K(.05,.35),mats.metal,x,.6,.82,Math.PI/2);
 }else if(type==='sentry'){
  add(body,S(.55),hull,0,1.5,0);add(body,S(.26),eye,0,1.5,.42);add(body,C(.3,.3,.12),mats.dark,0,1.5,.4,Math.PI/2);
  const ring=add(g,new THREE.TorusGeometry(.85,.06,8,28),mats.metal,0,1.5,0,Math.PI/2);spinners.push(ring);
  for(const x of [-1,1]){add(body,B(.14,.14,.7),mats.dark,x*.68,1.3,.15);add(body,S(.07),eye,x*.68,1.3,.52)}
  add(body,K(.22,.6),mats.dark,0,.75,0,Math.PI);add(body,C(.02,.02,.5),mats.metal,0,2.25,0);
 }else if(type==='brute'){
  for(const x of [-.38,.38]){const leg=new THREE.Group();leg.position.set(x,.8,0);g.add(leg);legs.push(leg);add(leg,B(.34,.8,.4),mats.dark,0,-.35,0);add(leg,B(.46,.18,.6),hull,0,-.71,.08)}
  add(body,B(1.3,.95,.8),hull,0,1.35,0);add(body,B(1.34,.12,.84),mats.yellow,0,1.05,0);add(body,B(.5,.34,.4),mats.dark,0,2,.1);add(body,B(.36,.08,.05),eye,0,2,.32);
  for(const x of [-1,1]){add(body,S(.3),mats.metal,x*.8,1.7,0);add(body,B(.3,1,.34),mats.dark,x*.9,1.15,.1);add(body,B(.46,.46,.52),hull,x*.9,.55,.18)}
 }else if(type==='forgotten-worker'){
  // The Forgotten Worker: a familiar worker-drone silhouette ruptured by Solver growth.
  const shell=new THREE.MeshStandardMaterial({color:0xc8c5c0,metalness:.48,roughness:.42});
  const dark=new THREE.MeshStandardMaterial({color:0x17121f,metalness:.7,roughness:.3});
  const violet=new THREE.MeshStandardMaterial({color:0x8429d5,emissive:0x5b12b0,emissiveIntensity:2.1});
  const hot=new THREE.MeshStandardMaterial({color:0xf0a4ff,emissive:0xb52cff,emissiveIntensity:3.2});
  add(body,B(.82,1.05,.5),shell,0,1.35,0);add(body,B(.9,.18,.58),dark,0,1.86,0);
  add(body,S(.38),shell,0,2.35,.08).scale.set(.95,1.05,.8);add(body,B(.64,.22,.09),dark,0,2.32,.38);
  for(const x of [-.16,.16])add(body,S(.075),eye,x,2.34,.46);
  add(body,new THREE.IcosahedronGeometry(.28,1),hot,0,1.42,.32);
  for(const side of [-1,1]){
   const arm=new THREE.Group();arm.position.set(side*.48,1.72,0);body.add(arm);legs.push(arm);
   add(arm,C(.1,.075,.68),shell,side*.05,-.32,0,0,0,side*.12);add(arm,S(.12),dark,side*.1,-.68,.04);
   for(let k=-1;k<=1;k++)add(arm,K(.045,.32),dark,side*.1+k*.075,-.88,.16,Math.PI,0,k*.2);
   const leg=new THREE.Group();leg.position.set(side*.22,.62,0);body.add(leg);legs.push(leg);add(leg,C(.13,.1,.68),shell,0,-.3,0);add(leg,B(.28,.15,.4),dark,0,-.68,.08);
  }
  // Solver tendrils unfold from the back during its reveal.
  for(let i=0;i<5;i++){const side=i%2?1:-1,row=Math.floor(i/2),root=new THREE.Group();root.position.set(side*.18,1.65,-.24-row*.08);g.add(root);tendrils.push(root);
   const pts=[new THREE.Vector3(0,0,0),new THREE.Vector3(side*.38,.42,-.25),new THREE.Vector3(side*(.8+row*.12),.18,-.5),new THREE.Vector3(side*(1.05+row*.12),-.55,-.35)];
   root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),16,.07,7,false),dark));add(root,S(.12),hot,pts[3].x,pts[3].y,pts[3].z);add(root,K(.07,.28),violet,pts[3].x,pts[3].y-.18,pts[3].z,Math.PI);
  }
  g.userData.forgottenWorker=true;
 }else if(type==='solver-stalker'){
  // Solver Stalker: skeletal drone, cracked visor, violet eye, exposed core and four levitating arms.
  const voidMat=new THREE.MeshStandardMaterial({color:0x100b19,metalness:.82,roughness:.24});
  const purple=new THREE.MeshStandardMaterial({color:0x7629c7,emissive:0x4a0c91,emissiveIntensity:1.7,metalness:.55,roughness:.25});
  const glow=new THREE.MeshStandardMaterial({color:0xd18aff,emissive:0x9a35ff,emissiveIntensity:2.8});
  add(body,B(.78,1.12,.48),voidMat,0,1.55,0);add(body,B(.9,.12,.56),purple,0,2.05,0);add(body,C(.12,.2,.5),voidMat,0,2.28,0);
  const skull=new THREE.Group();skull.position.set(0,2.72,.08);body.add(skull);
  add(skull,S(.43),voidMat,0,0,0).scale.set(.82,1.08,.78);add(skull,B(.62,.18,.08),purple,0,.05,.36,0,0,-.12);
  add(skull,S(.18),glow,.06,.02,.42).scale.set(1,.78,.42);add(skull,B(.34,.035,.035),mats.red,-.08,-.2,.39,0,0,-.12);
  const core=add(body,new THREE.IcosahedronGeometry(.34,1),glow,0,1.48,.32);core.userData.stalkerCore=true;g.userData.stalkerCore=core;
  for(const side of [-1,1]){
   const arm=new THREE.Group();arm.position.set(side*.92,2.12,.02);g.add(arm);tendrils.push(arm);add(arm,S(.18),purple,0,0,0);
   add(arm,C(.1,.15,.72),voidMat,side*.18,-.42,.04,0,0,side*.22);add(arm,S(.13),glow,side*.34,-.78,.08);
   add(arm,C(.07,.12,.48),purple,side*.42,-1.05,.14,0,0,side*.35);
   for(let claw=-1;claw<=1;claw++)add(arm,K(.075,.34),glow,side*.43+claw*.13,-1.42,.2,Math.PI,0,claw*.3);
  }
  for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.68,1.2,-.28);g.add(arm);tendrils.push(arm);add(arm,C(.08,.13,.8),voidMat,side*.2,-.34,0,0,0,side*.3);add(arm,S(.13),purple,side*.38,-.72,.02);add(arm,K(.1,.5),glow,side*.43,-1.02,.1,Math.PI,0,side*.18)}
  for(let i=0;i<4;i++){const seg=add(body,C(.11,.18,.62),i%2?purple:voidMat,0,1.35,-.55-i*.48,.32,0,0);seg.rotation.x=-.55}
  const tail=add(body,K(.12,1.35),purple,0,1.18,-2.35,Math.PI,0,0);tail.rotation.x=-.85;add(body,S(.12),glow,0,.62,-2.95);
  g.userData.solverStalker=true;
 }else if(type==='eldritch-j'){
  // Eldritch J: long centipede-like Solver body with a raised head and many grasping limbs.
  for(let i=0;i<7;i++){const z=.95-i*.48,r=.34+(i===0?.08:0);add(body,S(r),i%2?mats.dark:hull,0,1.05-i*.035,z).scale.set(1,.92,1.25);}
  add(body,S(.46),hull,0,1.38,1.28).scale.set(1.05,.9,1.05);
  add(body,S(.22),eye,0,1.43,1.68);for(const x of [-.22,.22])add(body,S(.085),eye,x,1.57,1.57);
  for(let i=0;i<6;i++){const z=.72-i*.48;for(const side of [-1,1]){const limb=new THREE.Group();limb.position.set(side*.2,1.0,z);body.add(limb);legs.push(limb);add(limb,K(.09,.68),mats.dark,side*.28,-.18,0,0,0,side*.75);add(limb,K(.065,.42),hull,side*.52,-.52,.05,0,0,side*.35);add(limb,K(.045,.26),mats.red,side*.66,-.78,.1,0,0,side*.2);}}
  for(let i=0;i<4;i++){const z=.2-i*.48;const tail=add(body,K(.07,.68),mats.red,(i%2?-.18:.18),1.25,z,0,0,(i%2?-.5:.5));tail.scale.set(.8,1.15,1);}
  const core=add(body,new THREE.IcosahedronGeometry(.3,1),mats.red,0,1.16,-.45);core.userData.eldritchCore=true;
 }else{
  spiderLegs(8,1.2,1.3);add(body,S(.85),hull,0,1.35,-.25).scale.set(1,.7,1.25);add(body,C(.32,.5,1),mats.dark,0,2,.35,.35);add(body,S(.42),hull,0,2.65,.55);
  add(body,S(.17),eye,0,2.68,.93);for(const x of [-.24,.24])add(body,S(.07),eye,x,2.8,.86);
  for(let i=-2;i<=2;i++)add(body,K(.09,.7-Math.abs(i)*.1),mats.red,i*.22,3.15-Math.abs(i)*.08,.45,0,0,-i*.35);
  for(const x of [-1,1]){add(body,B(.16,.16,1.1),mats.metal,x*.75,2,.75,0,-x*.2);add(body,K(.14,.9),mats.red,x*.66,2,1.6,Math.PI/2)}
 }
 // Add a different silhouette kit to each map's ordinary hostiles.
 if(!(type==='boss'&&MAP.cynBoss)){
  const accent={city:0x75d8e8,factory:0xff8a32,citadel:0xc45bff}[MAP.theme]||0x75d8e8;
  const trim=new THREE.MeshStandardMaterial({color:accent,emissive:accent,emissiveIntensity:.35,metalness:.55,roughness:.3});
  const dark=new THREE.MeshStandardMaterial({color:0x101722,metalness:.72,roughness:.28});
  const variantIndex=(mapIndex*3+Math.max(0,Math.floor(Math.random()*4)))%9;
  const v=variant==='standard'?variantIndex:variant;
  if(v===0||v==='spiker'){
   for(let i=-2;i<=2;i++)add(body,K(.13,.55-Math.abs(i)*.06),trim,i*.2,type==='crawler'?.95:1.95,-.28,0,0,-i*.18);
   add(body,B(.56,.12,.18),dark,0,type==='crawler'?.48:1.05,.45);
  }else if(v===1||v==='horned'){
   for(const side of [-1,1]){add(body,K(.16,.75),trim,side*.34,type==='crawler'?.92:2.15,-.1,0,0,side*.3);add(body,S(.12),eye,side*.28,type==='crawler'?.82:1.55,.42)}
  }else if(v===2||v==='blade'){
   for(const side of [-1,1]){const blade=add(body,B(.12,.95,.18),trim,side*.82,1.25,.12,0,0,side*.55);add(body,K(.11,.35),trim,side*.82,1.8,.12,Math.PI)}
  }else if(v===3||v==='spore'){
   for(let i=0;i<5;i++){const a=i*Math.PI*2/5;add(body,S(.16),trim,Math.cos(a)*.68,1.5+Math.sin(i*2)*.28,Math.sin(a)*.68)}
  }else if(v===4||v==='crystal'){
   for(let i=-1;i<=1;i++)add(body,K(.18,.8+Math.abs(i)*.18),trim,i*.35,type==='crawler'?.98:2.1,-.25,0,0,-i*.22);
  }else if(v===5||v==='cannon'){
   for(const side of [-1,1]){add(body,C(.13,.2,.72),dark,side*.78,1.35,.12,Math.PI/2,0,side*.18);add(body,S(.16),trim,side*.78,1.35,.52)}
  }else if(v===6||v==='plated'){
   for(let y=.75;y<2.1;y+=.42)add(body,B(1.15,.13,.78),trim,0,y,-.05,0,0,(Math.random()-.5)*.12);
  }else if(v===7||v==='stilt'){
   for(const side of [-1,1]){const strut=add(body,C(.055,.09,1.35),trim,side*.48,.5,0,0,0,side*.12);strut.scale.z=1.2;add(body,K(.12,.32),dark,side*.48,.0,.08,Math.PI)}
  }else{
   const fins=add(body,new THREE.TorusGeometry(.7,.08,7,18),trim,0,1.55,-.42,Math.PI/2);spinners.push(fins);
   for(let i=0;i<4;i++)add(body,K(.12,.55),dark,(i-1.5)*.28,2.15,-.22,0,0,(i-1.5)*.16);
  }
  g.userData.visualVariant=v;
 }
 g.userData={...g.userData,enemy:true,type,body,hull,legs,spinners,tendrils,animPhase:Math.random()*6,attackTimer:0,cynBoss:!!g.userData.cynBoss};
 return g;
}
function animateEnemy(mesh,time,move){
 const u=mesh.userData,t=time*(u.type==='crawler'?16:9)+u.animPhase;
 u.legs.forEach((leg,i)=>{const beat=Math.sin(t+(i%4===0||i%4===3?0:Math.PI))*move;if(u.type==='brute')leg.rotation.x=beat*.5;else{leg.rotation.y=beat*.35;leg.rotation.z=Math.abs(beat)*.12*(i%2?1:-1)}});
 u.body.position.y=u.type==='sentry'?Math.sin(time*2.5+u.animPhase)*.18:Math.abs(Math.sin(t))*.05*move;
 u.spinners.forEach(r=>{r.rotation.z=time*3;r.position.y=(r.userData.solverHalo?3.45:1.5)+u.body.position.y});
 if(u.cynBoss){u.tendrils.forEach((v,i)=>{v.rotation.z=Math.sin(time*1.8+i*.9)*.18+(i%2?-.18:.18);v.rotation.x=Math.cos(time*1.4+i)*.12});if(u.solverCore){u.solverCore.rotation.y=time*1.4;u.solverCore.scale.setScalar(1+Math.sin(time*5)*.12)}}
 if(u.solverStalker){u.tendrils.forEach((v,i)=>{v.rotation.z=Math.sin(time*2+i*1.2)*.18+(i%2?-.16:.16);v.rotation.x=Math.cos(time*1.6+i)*.12});if(u.stalkerCore){u.stalkerCore.rotation.y=time*2.1;u.stalkerCore.scale.setScalar(1+Math.sin(time*6)*.16)}}
}
function flash(e){const hull=e.mesh.userData.hull;hull.emissive.set(0xff2030);setTimeout(()=>hull.emissive.set(0x000000),120)}

async function attachCloudEnemy(group,type){
 const gltf=await latestCloudGLTF('enemies',type);if(!gltf||!group.parent||group.userData.custom)return;
 const u=group.userData;
 // Keep the Lone Worker's procedural body visible so he never renders as an invisible map encounter.
 if(type!=='forgotten-worker'){
  if(u.body)u.body.visible=false;
  [...(u.legs||[]),...(u.spinners||[]),...(u.tendrils||[])].forEach(o=>o.visible=false);
  if(u.solverHalo)u.solverHalo.visible=false;if(u.solverCore)u.solverCore.visible=false;if(u.stalkerCore)u.stalkerCore.visible=false;
 }
 const root=gltf.scene.clone(true);root.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const targetHeight=type==='crawler'?1.15:type==='sentry'?2.0:type==='brute'?2.5:type==='eldritch-j'?3.6:type==='solver-stalker'?3.8:type==='forgotten-worker'?3.2:3.0;
 const scale=targetHeight/(size.y||Math.max(size.x,size.z)||1);
 root.scale.setScalar(scale);root.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 group.add(root);u.cloudEnemyModel=root;
}
const enemies=[];function addEnemy(x,z,boss=false,forcedType=null){const type=boss?(forcedType||(MAP.cynBoss?'boss':MAP.theme==='forgotten-worker'?'forgotten-worker':MAP.theme==='stalker-lab'?'solver-stalker':MAP.theme==='lab'?'eldritch-j':'boss')):['crawler','sentry','brute'][enemies.length%3],kind=ENEMY_TYPES[type],hp=Math.round((boss?MAP.bossHp*(type==='eldritch-j'?5.2:type==='forgotten-worker'||type==='solver-stalker'?3.6:MAP.cynBoss?3.25:2.15):kind.hp)*DIFF.hp);const g=makeEnemy(type);g.position.set(x,0,z);g.scale.setScalar(boss?(MAP.cynBoss?1.58:MAP.theme==='stalker-lab'?1.42:1.35):.72);scene.add(g);if(!(boss&&MAP.cynBoss))assets.attach(g,type);attachCloudEnemy(g,type).catch(error=>console.warn('Shared enemy model unavailable:',type,error));enemies.push({type,windup:0,warning:null,slam:4,enraged:false,engaged:false,mesh:g,hp,maxHp:hp,boss,speed:kind.speed*(boss?(type==='eldritch-j'?1.72:type==='forgotten-worker'||type==='solver-stalker'?1.48:1.28):1),damage:kind.damage*(boss?(type==='eldritch-j'?2.85:type==='forgotten-worker'||type==='solver-stalker'?2.05:1.55):1)*.42,phase:1,alive:true,attack:0,home:new THREE.Vector3(x,0,z),stalkerCooldown:4.5,stalkerCycle:0});return enemies[enemies.length-1];}

MAP.enemies.forEach(([x,z])=>addEnemy(x,z));
// Exactly one boss entity is created for this run; the Lone Worker is one of the random choices.
const bossChoices=['boss','eldritch-j','solver-stalker','forgotten-worker'];
const chosenBossType=bossChoices[Math.floor(Math.random()*bossChoices.length)];
const chosenBoss=addEnemy(...MAP.boss,true,chosenBossType);
// Put the selected encounter close enough to the spawn area to be seen and engaged immediately.
chosenBoss.mesh.position.set(MAP.boss[0],0,MAP.boss[1]);chosenBoss.home.copy(chosenBoss.mesh.position);chosenBoss.engaged=false;chosenBoss.alive=true;chosenBoss.dormant=false;chosenBoss.mesh.visible=true;
// The Lone Worker is an active boss encounter too; never substitute a hidden NPC for the boss.
const loneWorkerNpc=npcs.find(n=>n.name==='FORGOTTEN WORKER');if(loneWorkerNpc)loneWorkerNpc.mesh.visible=false;
const pickups=[];function addPickup(x,z,type='scrap'){const g=new THREE.Mesh(new THREE.OctahedronGeometry(type==='eventCache'?.7:.42),type==='beacon'||type==='eventCache'?mats.cyan:mats.yellow);g.position.set(x,.8,z);g.castShadow=true;scene.add(g);pickups.push({mesh:g,type,active:true,id:nextPickupId++});}
// Timed world events add optional exploration/reward moments between story objectives.
let worldEventClock=55, worldEventActive=false, worldEventSerial=0;
function startWorldEvent(){
 if(worldEventActive||quest.stage>=quests.length||net.role==='guest')return;
 worldEventActive=true;worldEventSerial++;
 const angle=Math.random()*Math.PI*2,dist=18+Math.random()*10;
 const ex=THREE.MathUtils.clamp(player.position.x+Math.cos(angle)*dist,-68,68);
 const ez=THREE.MathUtils.clamp(player.position.z+Math.sin(angle)*dist,-68,68);
 let x=ex,z=ez;
 if(blocked(x,z,4)){x=THREE.MathUtils.clamp(player.position.x+18,-68,68);z=THREE.MathUtils.clamp(player.position.z-14,-68,68)}
 addPickup(x,z,'eventCache');
 if(!net.connected){
  for(let i=0;i<2;i++){
   const a=angle+(i?1:-1)*.8;
   addEnemy(THREE.MathUtils.clamp(x+Math.cos(a)*7,-75,75),THREE.MathUtils.clamp(z+Math.sin(a)*7,-75,75));
  }
  toast('DISTRESS SIGNAL — HOSTILES GUARDING A SUPPLY CACHE');
 }else toast('DISTRESS SIGNAL — A SUPPLY CACHE HAS APPEARED');
}
function updateWorldEvents(dt){
 if(!gameStarted||paused||worldEventActive||quest.stage>=quests.length)return;
 worldEventClock-=dt;
 if(worldEventClock<=0){worldEventClock=95+Math.random()*35;startWorldEvent()}
}
addPickup(...safeQuestSpot(...(MAP.theme==='elliott'?ESTATE_MAP.entrance:[2,-13])),'beacon');for(let i=0,n=0;n<15&&i<300;i++){const x=(Math.random()-.5)*75,z=(Math.random()-.5)*75;if(!blocked(x,z)){addPickup(x,z);n++}}

const quest={stage:saved.stage,progress:0};let collected=saved.collected,bossDown=false,staged=-1,holdZone=null,holdTime=0,reinforce=0;
const BEACON={type:'beacon',title:'RECOVER THE DISTRESS SIGNAL',desc:'Locate the crashed convoy beacon and recover its final transmission.',goal:1,label:'SIGNAL RECOVERED'};
const BOSS=(title,desc)=>({type:'boss',title,desc,goal:1,label:'BOSS DEFEATED'});
// Every sector has its own mission sequence, not just a renamed version of the same hunt.
const QUESTS={
 city:[BEACON,
  {type:'scrap',title:'PATCH THE COMMS ARRAY',desc:'Scavenge 5 usable circuit bundles from the abandoned street wrecks.',goal:5,label:'CIRCUITS RECOVERED'},
  {type:'kill',title:'STOP THE ROOFTOP AMBUSH',desc:'Hunt down the 3 hostiles stalking the convoy route.',goal:3,label:'AMBUSHERS ELIMINATED'},
  BOSS('THE STREET HUNTER','Track the heavy signal to the northern avenue and destroy its guardian.')],
 factory:[
  {type:'use',title:'SHUT DOWN LINE A',desc:'Trip the three emergency cutoff switches before the assembly arms restart.',goal:3,label:'CUTOFFS ACTIVATED',points:[[-24,4],[32,-4],[2,34]]},
  {type:'hold',title:'HOLD THE COOLANT VALVE',desc:'Stay in the marked valve zone for 28 seconds while the pressure drops. Reinforcements will attack.',goal:28,label:'SECONDS STABILIZED',points:[[0,-26]]},
  {type:'kill',title:'SCRAP THE FOREMAN GUARD',desc:'Destroy 5 security drones protecting the central production core.',goal:5,label:'GUARDS DISMANTLED'},
  BOSS('THE FOREMAN','Break the oversized assembly guardian before the factory powers back up.')],
 citadel:[
  {type:'use',title:'STEAL THE MEMORY SHARDS',desc:'Extract 4 encrypted memory shards from the citadel pylons.',goal:4,label:'SHARDS DOWNLOADED',points:[[-27,-38],[27,-38],[-27,38],[27,38]]},
  {type:'kill',title:'SILENCE THE SENTINEL NET',desc:'Destroy 6 sentries before they finish tracing your signal.',goal:6,label:'SENTINELS SILENCED'},
  {type:'hold',title:'UPLOAD THE FALSE MEMORY',desc:'Defend the uplink circle for 42 seconds while the virus overwrites the core.',goal:42,label:'UPLOAD SECONDS',points:[[0,14]]},
  BOSS('THE CITADEL WARDEN','Defeat the guardian beneath the central machine-mind tower.')],
 frost:[
  {type:'scrap',title:'FIND THE LOST HEAT CELLS',desc:'Recover 8 power cells buried around the frozen relay buildings.',goal:8,label:'HEAT CELLS RECOVERED'},
  {type:'use',title:'RESTART THE THREE RELAYS',desc:'Activate the ridge relays to bring the colony distress beacon back online.',goal:3,label:'RELAYS RESTARTED',points:[[-34,-38],[34,-38],[0,34]]},
  {type:'kill',title:'BREAK THE WHITEOUT PATROL',desc:'Eliminate 5 patrol drones closing in through the blizzard.',goal:5,label:'PATROLS DESTROYED'},
  BOSS('THE GLACIER WARDEN','Lure the armored sentinel away from the relay and destroy it.')],
 plant:[
  {type:'kill',title:'CLEAR THE DISMANTLING FLOOR',desc:'Destroy 4 worker drones trapped in the active dismantling lanes.',goal:4,label:'WORKERS DISABLED'},
  {type:'use',title:'JAM THE CRUSHER SEQUENCE',desc:'Reach the three control stations and jam the crusher motors.',goal:3,label:'CRUSHERS JAMMED',points:[[-34,-38],[34,-38],[0,34]]},
  {type:'hold',title:'SURVIVE THE SCRAP COMPACTOR',desc:'Hold the marked safe platform for 35 seconds while the compactor cycles.',goal:35,label:'SECONDS SURVIVED',points:[[0,20]]},
  BOSS('THE SCRAP TITAN','Destroy the colossal machine assembled from the plant wreckage.')],
 'forgotten-worker':[BEACON,BOSS('THE FORGOTTEN WORKER','Confront the friendly drone hiding a corrupted Solver creature in the outpost.')],
 lab:[
  {type:'use',title:'LOCK DOWN SPECIMEN WING',desc:'Seal all 4 unstable Solver containment pods before they rupture.',goal:4,label:'PODS SEALED',points:[[-34,-38],[34,-38],[-34,32],[34,32]]},
  {type:'scrap',title:'RECOVER RESEARCH BLACK BOXES',desc:'Collect 6 data cores scattered through the abandoned laboratories.',goal:6,label:'DATA CORES RECOVERED'},
  {type:'kill',title:'NEUTRALIZE THE ESCAPED TESTS',desc:'Destroy 7 experimental drones before they reach the outer doors.',goal:7,label:'EXPERIMENTS NEUTRALIZED'},
  BOSS('THE NULL EXPERIMENT','Defeat the escaped Solver specimen at the center of the lab.')],
 absolute:[
  {type:'use',title:'DISABLE THE SOLVER SEALS',desc:'Break the four anchors holding the Absolute Solver chamber closed.',goal:4,label:'ANCHORS DISABLED',points:[[-30,-42],[30,-42],[-30,30],[30,30]]},
  {type:'hold',title:'WITHSTAND THE NULL RITUAL',desc:'Stay inside the ritual circle for 48 seconds as the chamber destabilizes.',goal:48,label:'SECONDS WITHSTOOD',points:[[0,8]]},
  {type:'kill',title:'SURVIVE CYN’S LAST DEFENSE',desc:'Eliminate 9 elite drones before Cyn fully manifests.',goal:9,label:'ELITES ELIMINATED'},
  BOSS('CYN — ABSOLUTE SOLVER','Survive Cyn’s three escalating phases and destroy the Absolute Solver manifestation.')],
 elliott:ESTATE_QUESTS
};
const quests=(QUESTS[MAP.theme]||QUESTS.lab).map(q=>({...q}));quests[0]={...BEACON,desc:MAP.find};
// Sets up the markers or ring an objective needs, at the moment it begins.
function enterStage(q){
 if(holdZone){scene.remove(holdZone);holdZone=null}
 if(q.type==='use'&&net.role!=='guest')for(const [rawX,rawZ] of q.points){const [x,z]=safeQuestSpot(rawX,rawZ);addPickup(x,z,'target');const g=pickups[pickups.length-1].mesh;g.scale.setScalar(1.6);const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,14,6),mats.white);beam.position.y=5;g.add(beam)}
 if(q.type==='hold'){const [x,z]=safeQuestSpot(...q.points[0]);holdTime=0;reinforce=0;holdZone=new THREE.Mesh(new THREE.TorusGeometry(6,.18,8,48),mats.yellow);holdZone.rotation.x=Math.PI/2;holdZone.position.set(x,.2,z);scene.add(holdZone)}
}
function updateHold(dt){
 if(!holdZone||net.role==='guest'||!targets().some(t=>Math.hypot(t.pos.x-holdZone.position.x,t.pos.z-holdZone.position.z)<=6))return;
 // Destroyed drones are rebuilt at their posts and sent to the ring.
 reinforce+=dt;if(reinforce>7){reinforce=0;const e=enemies.find(e=>!e.alive&&!e.boss);if(e){e.alive=true;e.hp=e.maxHp;e.attack=1;e.engaged=true;e.mesh.visible=true;e.mesh.position.set(holdZone.position.x+(Math.random()<.5?-13:13),0,holdZone.position.z);toast('REINFORCEMENTS INBOUND')}}
 const before=Math.floor(holdTime);holdTime+=dt;if(Math.floor(holdTime)!==before){quest.progress=Math.floor(holdTime);updateQuest()}
}
function updateQuest(){
 const q=quests[quest.stage];if(!q)return;
 if(quest.stage>0)for(const p of pickups)if(p.type==='beacon'){p.active=false;p.mesh.visible=false}
 if(staged!==quest.stage){staged=quest.stage;enterStage(q)}
 // Scrap and kills from before an objective started still count, so a map can't get stuck.
 if(q.type==='scrap')quest.progress=collected;else if(q.type==='kill')quest.progress=kills;else if(q.type==='boss')quest.progress=bossDown?1:0;
 $('questTitle').textContent=q.title;$('questDesc').textContent=q.desc;$('questCount').textContent=`${Math.min(quest.progress,q.goal)} / ${q.goal} ${q.label}`;$('questFill').style.width=`${Math.min(100,quest.progress/q.goal*100)}%`;renderSteps();
 if(quest.progress>=q.goal){quest.stage++;quest.progress=0;if(quest.stage>=quests.length){winMap();return}toast('OBJECTIVE COMPLETE');updateQuest();saveRun()}}
let briefUntil=0,briefStage=-1,briefLeft=8;
// Points at whatever the current objective needs next.
function objectiveTarget(){
 const q=quests[quest.stage];if(!q)return null;
 const nearest=list=>list.sort((a,b)=>a.distanceTo(player.position)-b.distanceTo(player.position))[0];
 if(q.type==='hold')return holdZone&&holdZone.position;
 if(q.type==='kill')return nearest(enemies.filter(e=>e.alive&&!e.boss).map(e=>e.mesh.position));
 if(q.type==='boss')return nearest(enemies.filter(e=>e.alive&&e.boss).map(e=>e.mesh.position));
 const type=q.type==='use'?'target':q.type;return nearest(pickups.filter(p=>p.active&&p.type===type).map(p=>p.mesh.position));
}
function updateGuide(dt){
 // The full description shows for a few seconds at the start of each step.
 if(briefStage!==quest.stage){briefStage=quest.stage;briefLeft=8}
 briefLeft=Math.max(0,briefLeft-dt);document.querySelector('.quest-panel').classList.toggle('brief',briefLeft>0);
 const t=objectiveTarget();$('questGuide').classList.toggle('hidden',!t);if(!t)return;
 const dx=t.x-player.position.x,dz=t.z-player.position.z;
 $('questArrow').style.transform=`rotate(${cameraYaw-Math.atan2(dx,dz)}rad)`;$('questDistance').textContent=Math.round(Math.hypot(dx,dz))+' m';
}
function renderSteps(){
 $('questStep').textContent=quest.stage<quests.length?`STEP ${quest.stage+1} OF ${quests.length}`:'COMPLETE';
 
}
function winMap(){
 renderSteps();
 $('questTitle').textContent='SECTOR SECURED';$('questDesc').textContent='All objectives complete.';$('questFill').style.width='100%';
 const next=wasGuest?null:MAPS[mapIndex+1];if(!wasGuest){progress.unlocked=Math.max(progress.unlocked,Math.min(MAPS.length,mapIndex+2));delete progress.checkpoints[MAP.name];delete progress.checkpoints[MAP.theme];if(MAP.cynBoss){progress.cynUnlocked=true;toast('CYN UNLOCKED — CHARACTER AVAILABLE');}}saveRun(false);if(net.role==='host')sendState();
 gameStarted=false;if(document.pointerLockElement)document.exitPointerLock();
 $('winText').textContent=wasGuest?'Co-op sector cleared. Stay here: you will follow the host to the next map.':next?`${next.name} is now unlocked.`:'You cleared every map.';
 $('nextBtn').classList.toggle('hidden',!next);$('winScreen').classList.remove('hidden');
}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2300)}
function hud(){$('healthText').textContent=`${Math.ceil(health)} / ${maxHp()}`;$('healthFill').style.width=health/maxHp()*100+'%';$('xpText').textContent=`${xp} / ${level*100}`;$('xpFill').style.width=(xp/(level*100)*100)+'%';$('levelText').textContent='LV '+level;document.querySelector('.hud-left').classList.toggle('low',health<=maxHp()*.3);$('scrapText').textContent=scrap;$('killText').textContent=kills;}
function gainXP(n){xp+=n;while(xp>=level*100){xp-=level*100;level++;health=Math.min(maxHp(),health+25);toast('LEVEL UP — LV '+level);sfx('level',selectedSkin)}hud();saveRun()}
function openDialogue(name,text,choices){dialogueOpen=true;if(document.pointerLockElement)document.exitPointerLock();$('dialogueName').textContent=name;$('dialogueText').textContent=text;const root=$('dialogueChoices');root.innerHTML='';choices.forEach(c=>{const b=document.createElement('button');b.className='choice-btn';b.textContent=c.label;b.onclick=()=>{c.action();closeDialogue()};root.appendChild(b)});$('dialogue').classList.remove('hidden')}
function closeDialogue(){dialogueOpen=false;$('dialogue').classList.add('hidden')}$('dialogueClose').onclick=closeDialogue;
function talk(npc){if(npc.name==='FORGOTTEN WORKER'){
 const boss=enemies.find(e=>e.boss&&e.type==='forgotten-worker');
 if(!boss||boss.alive){openDialogue('FORGOTTEN WORKER','...please... help me... the voice is still inside my head.',[{label:'Back away.',action:()=>toast('A metallic shriek echoes through the shelter.')}]);return}
 openDialogue('LONE WORKER','I found something beneath this shelter. It keeps whispering my name. Can you help me?',[{label:'I will help you.',action:()=>{const decoy=npcs.find(n=>n.name==='FORGOTTEN WORKER');if(decoy){boss.mesh.position.copy(decoy.mesh.position);decoy.mesh.visible=false;}boss.dormant=false;boss.alive=true;boss.hp=boss.maxHp;boss.mesh.visible=true;boss.engaged=true;boss.phase=1;toast('IT WAS NEVER A WORKER — THE FORGOTTEN ONE AWAKENS!');ringEffect(boss.mesh.position.clone().setY(.3),13,0x9b35ff);}}]);
 }else if(npc.name==='THAD'){openDialogue('THAD — SCOUT',`Here’s the job: ${(quests[quest.stage]||quests[quests.length-1]).desc}`,[{label:'On it.',action:()=>toast('THAD: Watch yourself. Something is moving out there.')},{label:'Any combat tips?',action:()=>toast('THAD: Keep moving. The red-eyed ones lunge when close.')}]);}else if(npc.name==='LIZZY'){openDialogue('LIZZY — MECHANIC','I can patch you up. Scrap is useful, but staying alive is more useful.',[{label:'Repair 30 integrity (10 scrap)',action:()=>{if(scrap>=10&&health<maxHp()){scrap-=10;health=Math.min(maxHp(),health+30);hud();toast('REPAIRS COMPLETE')}else toast('NEED 10 SCRAP AND SOME DAMAGE')}},{label:'What is that EMP slot?',action:()=>toast('LIZZY: EMP briefly stuns nearby hostiles.')}]);}else{openDialogue('V — UNKNOWN ALLY?','Try not to get yourself dismantled. There is a bigger signal in the frozen dark.',[{label:'I can handle it.',action:()=>toast('V: We’ll see.')},{label:'Where is the signal?',action:()=>toast('V: North. Follow the wreckage.')}]);}}
function nearestInteract(){let best=null,dist=3.2;for(const n of npcs){const d=player.position.distanceTo(n.mesh.position);if(d<dist){best=n;dist=d}}for(const p of pickups){if(!p.active)continue;const d=player.position.distanceTo(p.mesh.position);if(d<2.5){best={pickup:p};dist=d}}return best;}
function interact(){if(!gameStarted||paused)return;const target=nearestInteract();if(!target){toast('NOTHING IN RANGE');return}if(target.pickup){const p=target.pickup;if(net.role!=='guest'){p.active=false;p.mesh.visible=false}if(net.role==='guest'){net.send({t:'take',id:p.id});return}if(p.loot){collectLoot(p);return}sfx('pickup',selectedSkin);if(p.type==='eventCache'){worldEventActive=false;worldEventClock=95;const reward=8+Math.floor(Math.random()*5);scrap+=reward;gainXP(65);toast(`SUPPLY CACHE SECURED — +${reward} SCRAP +65 XP`);saveRun()}else if(p.type==='target'){quest.progress++;updateQuest();gainXP(25)}else if(p.type==='beacon'){if(quest.stage===0){quest.progress=1;updateQuest();gainXP(40);toast('BEACON SIGNAL ACQUIRED')}}else{scrap++;collected++;updateQuest();gainXP(8);toast('+1 SCRAP')}hud();return}talk(target);}
function faceCamera(){playerYaw=cameraYaw;player.rotation.y=playerYaw}
function attack(){if(!gameStarted||paused||dialogueOpen||attackCooldown>0)return;const kit=COMBAT_KITS[selectedSkin]||COMBAT_KITS.worker;const weapon=equippedWeapon();const ranged=weapon.type==='ranged';faceCamera();attackCooldown=selectedSkin==='v'?.34:selectedSkin==='n'?.42:.48;player.userData.attackTimer=.42;sfx(ranged?'shot':'claw',selectedSkin);assets.setState(player,'attack');const forward=new THREE.Vector3(Math.sin(playerYaw),0,Math.cos(playerYaw));let hit=false;for(const e of enemies){if(!e.alive)continue;const to=e.mesh.position.clone().sub(player.position);const d=to.length();to.y=0;const dot=forward.dot(to.normalize());if(d<=weapon.range&&dot>(ranged?.72:.35)){hit=true;const push=e.mesh.position.clone().sub(player.position).normalize();e.mesh.position.add(push.multiplyScalar(ranged?.25:1.0));hurt(e,weapon.damage,ranged?'ranged':'melee');if(ranged&&selectedSkin==='uzi')break;}}if(!hit)toast(weapon.name+': NO TARGET');}
function useSlot(){if(selectedSlot===1){useSpecial();return}if(selectedSlot===2){if(repairCooldown>0)return;if(health>=maxHp()){toast('INTEGRITY ALREADY FULL');return}if(scrap<3){toast('NEED 3 SCRAP TO REPAIR');return}scrap-=3;health=Math.min(maxHp(),health+45);repairCooldown=4;hud();toast('FIELD REPAIR +45')}else if(selectedSlot===3){if(empCooldown>0){toast('EMP RECHARGING');return}empCooldown=8;let count=0;for(const e of enemies){if(e.alive&&e.mesh.position.distanceTo(player.position)<12){e.attack=2.8;count++}}if(net.role==='guest')net.send({t:'emp'});toast(count?`EMP PULSE — ${count} HOSTILE(S) STUNNED`:'EMP PULSE — NO HOSTILES IN RANGE')}else attack();}

const keys={};addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')interact();if(e.code==='KeyQ')useAbility();if(e.code==='Space')e.preventDefault();if(e.code.startsWith('Digit'))selectSlot(Number(e.code.slice(5))-1);if(e.code==='Escape')togglePause()});addEventListener('keyup',e=>keys[e.code]=false);function selectSlot(i){if(i<0||i>3)return;selectedSlot=i;document.querySelectorAll('.slot').forEach(s=>s.classList.toggle('selected',Number(s.dataset.slot)===i));}document.querySelectorAll('.slot').forEach(s=>s.addEventListener('click',()=>selectSlot(Number(s.dataset.slot))));
let shiftLock=false;const shiftLockBtn=$('shiftLockBtn');if(shiftLockBtn)shiftLockBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();shiftLock=!shiftLock;if(shiftLock){cameraYaw=playerYaw;player.rotation.y=playerYaw;lastLook=clock.elapsedTime}shiftLockBtn.classList.toggle('active',shiftLock);shiftLockBtn.setAttribute('aria-pressed',String(shiftLock));shiftLockBtn.innerHTML=shiftLock?'◎<small>LOCKED</small>':'◎<small>LOCK</small>';toast(shiftLock?'SHIFT LOCK ON — DRAG TO AIM':'SHIFT LOCK OFF')});
let joy={x:0,y:0,active:false,pointerId:null};const joystick=$('joystick'),stick=$('stick');function joyMove(e){const r=joystick.getBoundingClientRect();let x=e.clientX-(r.left+r.width/2),y=e.clientY-(r.top+r.height/2),len=Math.hypot(x,y),max=Math.min(28,Math.min(r.width,r.height)*.28);if(len>max&&len>0){x=x/len*max;y=y/len*max}joy.x=x/max;joy.y=y/max;stick.style.left='50%';stick.style.top='50%';stick.style.transform=`translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`}joystick.addEventListener('pointerdown',e=>{e.preventDefault();joy.active=true;joy.pointerId=e.pointerId;joystick.setPointerCapture(e.pointerId);joyMove(e)});joystick.addEventListener('pointermove',e=>{if(joy.active&&e.pointerId===joy.pointerId)joyMove(e)});function joyEnd(e){if(e&&joy.pointerId!==null&&e.pointerId!==joy.pointerId)return;joy.active=false;joy.pointerId=null;joy.x=joy.y=0;stick.style.left='50%';stick.style.top='50%';stick.style.transform='translate(-50%,-50%)'}joystick.addEventListener('pointerup',joyEnd);joystick.addEventListener('pointercancel',joyEnd);joystick.addEventListener('lostpointercapture',joyEnd);
$('attackBtn').addEventListener('pointerdown',e=>{e.preventDefault();useSlot()});$('interactBtn').addEventListener('pointerdown',e=>{e.preventDefault();interact()});$('jumpBtn').addEventListener('pointerdown',e=>{e.preventDefault();if(player.position.y<.1)player.userData.vy=6.5});
// ---- Camera look: mouse (pointer lock), mouse drag, or a finger drag on the screen ----
let dragId=null,lastX=0,lastY=0;
function look(dx,dy,scale){const s=scale*settings.sensitivity;cameraYaw-=dx*s;cameraPitch=THREE.MathUtils.clamp(cameraPitch+dy*s*.7*(settings.invertY?-1:1),-.12,1.05);lastLook=clock.elapsedTime}
renderer.domElement.addEventListener('pointerdown',e=>{if(!gameStarted||paused)return;if(e.pointerType==='mouse'){if(document.pointerLockElement===renderer.domElement){if(e.button===0)useSlot();return}if(!dialogueOpen){try{renderer.domElement.requestPointerLock()?.catch?.(()=>{})}catch(err){}}}dragId=e.pointerId;lastX=e.clientX;lastY=e.clientY});
addEventListener('pointermove',e=>{if(!gameStarted||paused||document.pointerLockElement||e.pointerId!==dragId)return;look(e.clientX-lastX,e.clientY-lastY,.005);lastX=e.clientX;lastY=e.clientY});
addEventListener('mousemove',e=>{if(gameStarted&&!paused&&document.pointerLockElement===renderer.domElement)look(e.movementX,e.movementY,.003)});
const dragEnd=e=>{if(e.pointerId===dragId)dragId=null};addEventListener('pointerup',dragEnd);addEventListener('pointercancel',dragEnd);
addEventListener('wheel',e=>{if(!gameStarted||paused)return;settings.distance=THREE.MathUtils.clamp(settings.distance+Math.sign(e.deltaY)*.6,3.5,11);$('distanceRange').value=settings.distance;saveSettings()},{passive:true});

// ---- Third-person follow camera ----
const camRay=new THREE.Raycaster(),pivot=new THREE.Vector3(),camDir=new THREE.Vector3(),camSmooth=new THREE.Vector3();
function followCamera(dt,snap){
 pivot.set(player.position.x,player.position.y+2,player.position.z);
 if(snap)camSmooth.copy(pivot);else camSmooth.lerp(pivot,1-Math.exp(-14*dt));
 camDir.set(-Math.sin(cameraYaw)*Math.cos(cameraPitch),Math.sin(cameraPitch),-Math.cos(cameraYaw)*Math.cos(cameraPitch));
 // Pull the camera in when a building is between it and the drone.
 // Portrait screens sit further back and frame the drone higher, clear of the touch buttons.
 const tall=innerHeight>innerWidth,want=settings.distance*(tall?1.4:1);
 camRay.set(camSmooth,camDir);camRay.far=want+.5;
 const hit=camRay.intersectObjects(cameraBlockers,false)[0];
 const dist=hit?Math.max(.6,Math.min(want,hit.distance-.5)):want;
 camera.position.copy(camSmooth).addScaledVector(camDir,dist);
 camera.position.y=Math.max(.4,camera.position.y);
 camera.lookAt(camSmooth.x,camSmooth.y+(tall?-.8:.35),camSmooth.z);
}

// ---- Main menu backdrop: a slow turntable view of the chosen drone ----
function menuCamera(time){
 const wide=innerWidth>800,a=Math.sin(time*.25)*.6;
 camera.position.set(player.position.x+Math.sin(a)*5.2,2.5,player.position.z+Math.cos(a)*5.2);
 camera.lookAt(player.position.x,1.45,player.position.z);
 camera.setViewOffset(innerWidth,innerHeight,wide?-innerWidth*.22:0,wide?0:innerHeight*.27,innerWidth,innerHeight);
 player.rotation.y=0;animateDrone(player,time,0,0);
}

function startGame(){
  if (gameStarted) return;
  gameStarted=true;
  paused=false;
  inMenu=false;
  document.body.classList.remove('in-menu');
  camera.clearViewOffset();
  player.rotation.y=playerYaw;
  followCamera(0,true);
  document.activeElement?.blur();
  $('startScreen').classList.add('hidden');
  $('pauseScreen').classList.add('hidden');
  toast('SURVIVAL PROTOCOL ONLINE');
}
const cynChoice=document.querySelector('[data-skin=\"cyn\"]');if(cynChoice)cynChoice.hidden=!progress.cynUnlocked;
const tessaChoice=document.querySelector('[data-skin="tessa"]');if(tessaChoice){tessaChoice.hidden=false;tessaChoice.classList.toggle('locked',!progress.tessaUnlocked);tessaChoice.setAttribute('aria-disabled',String(!progress.tessaUnlocked));}
document.querySelectorAll('[data-skin]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.skin==='cyn'&&!progress.cynUnlocked){toast('DEFEAT CYN IN ABSOLUTE FACILITY FIRST');return}if(button.dataset.skin==='tessa'&&!progress.tessaUnlocked){toast('CLEAR ELLIOTT ESTATE FIRST');return}applySkin(button.dataset.skin,true);progress.skin=button.dataset.skin;saveProgress();$('skinDescription').textContent=SKINS[button.dataset.skin].detail;}));
$('startBtn').addEventListener('click', startGame);
window.addEventListener('copper9:designs-updated',()=>{if(SKINS[selectedSkin])applySkin(selectedSkin)});
if(SKINS[progress.skin]&&(progress.skin!=='cyn'||progress.cynUnlocked)&&(progress.skin!=='tessa'||progress.tessaUnlocked)){applySkin(progress.skin);$('skinDescription').textContent=SKINS[progress.skin].detail}
MAPS.forEach((m,i)=>{const isSecret=m.secret===true||m.theme==='elliott';const locked=isSecret?!progress.secretUnlocked:i>=progress.unlocked;const b=document.createElement('button');b.className='map-choice'+(i===mapIndex?' chosen':'');b.disabled=false;
 b.innerHTML=`<b>${m.name}</b><small>${isSecret?(locked?'🔒 CLASSIFIED SIGNAL':m.info):(locked?'🔒 Beat the map before':m.info)}</small>`;
 b.onclick=()=>{if(isSecret&&locked){const status=$('secretMapStatus');if(status)status.textContent='CLASSIFIED SIGNAL // ACCESS REQUIRED';$('secretMapCode')?.focus();document.querySelector('.secret-code-panel')?.scrollIntoView({behavior:'smooth',block:'center'});return}if(locked||i===mapIndex)return;progress.map=i;saveProgress();reloadToMenu()};$('mapGrid').appendChild(b)});
// Each map is built when the page loads, so moving on reloads and then carries straight on.
let leavingForMap=false;
$('nextBtn').onclick=()=>{
 progress.map=mapIndex+1;saveProgress();leavingForMap=true;
 const hosting=net.role==='host',party=net.connected;
 if(party)net.send({t:'next',map:mapIndex+1});
 try{sessionStorage.setItem('copper9-resume',JSON.stringify({role:hosting?'host':'solo',code:hosting?net.code:null,party}))}catch(e){}
 $('nextBtn').disabled=true;setTimeout(reloadToMenu,party?600:0);
};
function joinRoom(code,map){
 try{sessionStorage.setItem('copper9-skip-intro','1')}catch(e){}
 leavingForMap=true;location.replace(location.pathname+'?join='+code+'&map='+map);
}
// Called when you invite a friend: make sure a room is open and report its code.
async function inviteRoom(){
 if(net.connected)return {problem:'Your game already has two players.'};
 if(net.role!=='host'||!net.ready){
  net.host();
  for(let i=0;i<60&&!net.ready;i++)await new Promise(r=>setTimeout(r,250));
 }
 return net.ready?{code:net.code,map:mapIndex}:{problem:'Could not open a room. Try again.'};
}
const syncEstateUnlock=()=>{
 let savedUnlock=false;
 try{savedUnlock=localStorage.getItem('copper9-estate-unlocked')==='true'}catch(e){}
 if(!savedUnlock&&!progress.secretUnlocked)return;
 progress.secretUnlocked=true;
 progress.unlocked=Math.max(Number(progress.unlocked)||1,MAPS.length);
 try{localStorage.setItem('copper9-progress',JSON.stringify(progress))}catch(e){}
 const estateIndex=MAPS.findIndex(m=>m.secret===true||m.theme==='elliott');
 const card=$('mapGrid')?.children[estateIndex];
 if(card){
  card.classList.remove('locked');
  card.innerHTML='<b>'+MAPS[estateIndex].name+'</b><small>'+MAPS[estateIndex].info+'</small>';
  card.onclick=()=>{progress.map=estateIndex;saveProgress();reloadToMenu()};
 }
};
window.addEventListener('copper9:estate-unlocked',syncEstateUnlock);
// The terminal may unlock while this module is still loading; recheck storage
// after registering the listener so an early event cannot be missed.
syncEstateUnlock();
$('menuBtn').onclick=()=>reloadToMenu();
function togglePause(){if(!gameStarted)return;paused=!paused;if(paused){renderUpgrades();saveRun()}$('pauseScreen').classList.toggle('hidden',!paused);for(const k in keys)keys[k]=false;dragId=null;document.activeElement?.blur();if(paused&&document.pointerLockElement)document.exitPointerLock()}$('pauseBtn').onclick=togglePause;$('resumeBtn').onclick=togglePause;$('restartBtn').onclick=()=>reloadToMenu();$('quitBtn').onclick=()=>{if(confirm('Quit to menu? Your level, scrap, upgrades and current objective are saved.')){saveRun();reloadToMenu()}};
// Esc releases the mouse without sending a key press, so pause when the lock is lost.
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&gameStarted&&!paused&&!dialogueOpen)togglePause()});
const sens=$('sensRange'),distanceRange=$('distanceRange'),followCheck=$('followCheck'),invertCheck=$('invertCheck');
sens.value=settings.sensitivity;distanceRange.value=settings.distance;followCheck.checked=settings.autoFollow;invertCheck.checked=settings.invertY;
sens.oninput=()=>{settings.sensitivity=Number(sens.value);saveSettings()};
distanceRange.oninput=()=>{settings.distance=Number(distanceRange.value);saveSettings();followCamera(0,true)};
const mapCheck=$('mapCheck'),showMap=()=>document.body.classList.toggle('no-map',!settings.showMap);mapCheck.checked=settings.showMap;showMap();
mapCheck.onchange=()=>{settings.showMap=mapCheck.checked;saveSettings();showMap()};
followCheck.onchange=()=>{settings.autoFollow=followCheck.checked;saveSettings()};
invertCheck.onchange=()=>{settings.invertY=invertCheck.checked;saveSettings()};

const mini=$('minimap'),ctx=mini.getContext('2d');function drawMap(){const w=mini.width,h=mini.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0a1724';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#264357';ctx.lineWidth=1;for(let i=0;i<=w;i+=30){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,h);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(w,i);ctx.stroke()}const map=(x,z)=>({x:w/2+x*1.25,y:h/2+z*1.25});ctx.fillStyle='#536c7b';for(const b of buildings){const p=map(b.x,b.z);ctx.fillRect(p.x-b.w*.55,p.y-b.d*.55,b.w*1.1,b.d*1.1)}if(holdZone){const p=map(holdZone.position.x,holdZone.position.z);ctx.strokeStyle='#ffc75d';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,7.5,0,Math.PI*2);ctx.stroke()}for(const n of npcs){const p=map(n.mesh.position.x,n.mesh.position.z);ctx.fillStyle='#ffc66e';ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill()}for(const e of enemies){if(!e.alive)continue;const p=map(e.mesh.position.x,e.mesh.position.z);ctx.fillStyle='#ff526d';ctx.beginPath();ctx.arc(p.x,p.y,e.boss?5:3,0,Math.PI*2);ctx.fill()}for(const p of pickups){if(!p.active)continue;const q=map(p.mesh.position.x,p.mesh.position.z);const s=p.type==='target'?8:4;ctx.fillStyle=p.type==='target'?'#ffffff':'#75e8f2';ctx.fillRect(q.x-s/2,q.y-s/2,s,s)}const me=map(player.position.x,player.position.z);ctx.save();ctx.translate(me.x,me.y);ctx.rotate(Math.PI-playerYaw);ctx.fillStyle='#75e8f2';ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.closePath();ctx.fill();ctx.restore()}

const clock=new THREE.Clock();let lastMap=0;function update(dt){
 if(player.userData.cloudMixer)player.userData.cloudMixer.update(dt);if(!gameStarted||(paused&&!net.connected))return;if(downed>0){downed=Math.max(0,(downUntil-performance.now())/1000);keys.KeyW=keys.KeyA=keys.KeyS=keys.KeyD=false;attackCooldown=abilityCooldown=Math.max(.2,attackCooldown);if(downed<=0){health=maxHp();player.position.set(0,0,7);hud();toast('BACK ONLINE')}}attackCooldown=Math.max(0,attackCooldown-dt);abilityCooldown=Math.max(0,abilityCooldown-dt);empCooldown=Math.max(0,empCooldown-dt);repairCooldown=Math.max(0,repairCooldown-dt);
 let forward=0,side=0;if(keys.KeyW||keys.ArrowUp)forward+=1;if(keys.KeyS||keys.ArrowDown)forward-=1;if(keys.KeyA||keys.ArrowLeft)side-=1;if(keys.KeyD||keys.ArrowRight)side+=1;forward+=-joy.y;side-=joy.x;if(downed>0)forward=side=0;const mag=Math.hypot(forward,side);if(mag>1){forward/=mag;side/=mag}sprinting=(keys.ShiftLeft||keys.ShiftRight||sprintHeld)&&mag>.1&&stamina>1;const moveSpeed=sprinting?11:7;stamina=THREE.MathUtils.clamp(stamina+(sprinting?-30:18)*dt,0,maxStamina());$('staminaFill').style.width=stamina/maxStamina()*100+'%';if(mag>.1&&player.position.y<.01){stepTimer-=dt;if(stepTimer<=0){stepTimer=sprinting?.24:.34;sfx('step',selectedSkin)}}const fwd=new THREE.Vector3(Math.sin(cameraYaw),0,Math.cos(cameraYaw)),right=new THREE.Vector3(Math.cos(cameraYaw),0,-Math.sin(cameraYaw));const move=fwd.multiplyScalar(forward).add(right.multiplyScalar(side));const moving=move.lengthSq()>.001;const moveAmount=moving?Math.min(1,mag):0;if(moving){move.normalize();const step=move.clone().multiplyScalar(moveSpeed*dt);const radius=.62;const collides=(x,z)=>buildings.some(b=>{const cx=THREE.MathUtils.clamp(x,b.x-b.w/2-radius,b.x+b.w/2+radius),cz=THREE.MathUtils.clamp(z,b.z-b.d/2-radius,b.z+b.d/2+radius);return (x-cx)*(x-cx)+(z-cz)*(z-cz)<radius*radius});let nx=player.position.x+step.x,nz=player.position.z+step.z;if(!collides(nx,player.position.z))player.position.x=nx;if(!collides(player.position.x,nz))player.position.z=nz;playerYaw=shiftLock?cameraYaw:Math.atan2(move.x,move.z);
  const turn=Math.atan2(Math.sin(playerYaw-player.rotation.y),Math.cos(playerYaw-player.rotation.y));player.rotation.y+=turn*(1-Math.exp(-15*dt));
  // Swing in behind the drone: fully when running forward, gently when strafing, not at all when backing up.
  if(settings.autoFollow&&!shiftLock&&clock.elapsedTime-lastLook>.8){const diff=Math.atan2(Math.sin(playerYaw-cameraYaw),Math.cos(playerYaw-cameraYaw));cameraYaw+=diff*(1+Math.cos(diff))/2*(1-Math.exp(-2.2*dt))}}
 if(shiftLock&&!moving){playerYaw=cameraYaw;const lockTurn=Math.atan2(Math.sin(playerYaw-player.rotation.y),Math.cos(playerYaw-player.rotation.y));player.rotation.y+=lockTurn*(1-Math.exp(-15*dt))}
 player.position.x=THREE.MathUtils.clamp(player.position.x,-82,82);player.position.z=THREE.MathUtils.clamp(player.position.z,-82,82);if(player.userData.vy){player.position.y+=player.userData.vy*dt;player.userData.vy-=16*dt;if(player.position.y<0){player.position.y=0;player.userData.vy=0}}if(keys.Space&&player.position.y<.01)player.userData.vy=6.5;player.moving=moving;animateDrone(player,clock.elapsedTime,moveAmount,dt);assets.setState(player,moving?'walk':'idle');playCloudAnimation(player.userData,player.userData.attackTimer>0?'attack':moving?'walk':'idle');if(!player.userData.cloudActions||Object.keys(player.userData.cloudActions).length===0)updateCloudProceduralAnimation(player.userData,clock.elapsedTime,moveAmount);assets.update(dt);player.position.y=Math.max(0,player.position.y);
 if(net.role!=='guest')for(const e of enemies){if(e.alive&&gameStarted)updateEnemy(e,dt)}else for(const e of enemies){if(e.alive)animateEnemy(e.mesh,clock.elapsedTime,e.moving?1:0)}
 coopUpdate(dt);
 for(const p of pickups)if(p.active)p.mesh.rotation.y+=dt*1.5;for(const n of npcs){n.mesh.rotation.y=Math.sin(clock.elapsedTime*.5)*.15;animateDrone(n.mesh,clock.elapsedTime,0,dt)}
 updateEffects(dt);updateHold(dt);updateWorldEvents(dt);updateBossBar();if(net.role!=='guest')for(const p of pickups)if(p.active&&p.loot&&Math.hypot(p.mesh.position.x-player.position.x,p.mesh.position.z-player.position.z)<1.6)collectLoot(p);followCamera(dt);updateGuide(dt);
 const near=nearestInteract();$('interactionHint').classList.toggle('hidden',!near||dialogueOpen);if(near&&near.pickup)$('interactionHint').innerHTML='PRESS <b>E</b> TO COLLECT';else $('interactionHint').innerHTML='PRESS <b>E</b> TO INTERACT';
 const pos=snow.geometry.attributes.position;for(let i=0;i<pos.count;i++){let y=pos.getY(i)+dt*MAP.drift;if(y<0)y=35;else if(y>35)y=0;pos.setY(i,y)}pos.needsUpdate=true;if(clock.elapsedTime-lastMap>.12){drawMap();lastMap=clock.elapsedTime}
}
// Owner-only animation floor (the button is revealed by the Studio Owner check in index.html).
const lab=createLab({THREE,renderer,home:$('game'),assets,makeDrone,applySkin,animateDrone,playCloudAnimation,animateCloud:updateCloudProceduralAnimation,SKINS,WEAPON_SHOP});
const weaponLab=createWeaponLab({THREE,renderer,home:$('game'),loadWeaponModel:id=>latestCloudGLTF('weapons',id)});
const enemyLab=createEnemyLab({THREE,renderer,home:$('game'),loadEnemyModel:id=>latestCloudGLTF('enemies',id)});
$('animLabBtn')?.addEventListener('click',lab.open);
$('weaponLabBtn')?.addEventListener('click',weaponLab.open);
$('enemyLabBtn')?.addEventListener('click',enemyLab.open);
addEventListener('copper9:owner-lost',()=>{lab.close();weaponLab.close();enemyLab.close()});
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);if(enemyLab.active){enemyLab.frame(dt);return}if(weaponLab.active){weaponLab.frame(dt);return}if(lab.active){lab.frame(dt);return}update(dt);if(!gameStarted)assets.update(dt);if(inMenu)menuCamera(clock.elapsedTime);renderer.render(scene,camera)}animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))});
function saveRun(checkpoint=true){
 progress.run={level,xp,scrap};
 if(checkpoint&&!wasGuest&&quest.stage<quests.length)progress.checkpoints[MAP.name]={stage:quest.stage,collected,kills};
 saveProgress();
}
addEventListener('pagehide',()=>saveRun(quest.stage<quests.length));
function renderUpgrades(){
 const root=$('upgradeList');root.innerHTML='';
 for(const [id,u] of Object.entries(UPGRADES)){
  const rank=progress.upgrades[id],cost=8+rank*7,b=document.createElement('button');b.className='upgrade';b.disabled=rank>=MAX_UPGRADE||scrap<cost;
  b.innerHTML=`<b>${u.name} ${rank}/${MAX_UPGRADE}</b><small>${u.info}</small><em>${rank>=MAX_UPGRADE?'MAX':cost+' SCRAP'}</em>`;
  b.onclick=()=>{scrap-=cost;progress.upgrades[id]++;if(id==='armor')health+=20;if(id==='stamina')stamina=maxStamina();sfx('level',selectedSkin);hud();saveRun();renderUpgrades()};root.appendChild(b);
 }
 $('upgradeScrap').textContent=scrap;
}
let sprintHeld=false;const sprintBtn=$('sprintBtn');
sprintBtn.addEventListener('pointerdown',e=>{e.preventDefault();sprintHeld=true;sprintBtn.setPointerCapture(e.pointerId)});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])sprintBtn.addEventListener(ev,()=>sprintHeld=false);
const QUALITY={low:{ratio:1,shadows:false,flakes:200},medium:{ratio:1.3,shadows:true,flakes:500},high:{ratio:1.7,shadows:true,flakes:900}};
function applyQuality(){const q=QUALITY[settings.quality]||QUALITY.medium;renderer.setPixelRatio(Math.min(devicePixelRatio,q.ratio));sun.castShadow=q.shadows;snowGeo.setDrawRange(0,q.flakes)}
$('qualitySelect').value=QUALITY[settings.quality]?settings.quality:'medium';$('qualitySelect').onchange=e=>{settings.quality=e.target.value;saveSettings();applyQuality()};
addEventListener('resize',applyQuality);applyQuality();
$('sfxRange').value=sfxVolume;$('sfxRange').oninput=e=>{sfxVolume=Number(e.target.value);try{localStorage.setItem('copper9-sfx',sfxVolume)}catch(err){}};
$('difficultySelect').value=progress.difficulty;$('difficultySelect').onchange=e=>{progress.difficulty=e.target.value;saveRun(false);reloadToMenu()};
$('eraseBtn').onclick=()=>{if(!confirm('Erase ALL saved progress? This cannot be undone.'))return;try{localStorage.removeItem('copper9-progress')}catch(e){}progress.erased=true;reloadToMenu()};
hud();updateQuest();drawMap();renderUpgrades();
if(assetProblems.length)toast(assetProblems[0]);

// ---- Two-player co-op ----
function coopStatus(text,code){$('coopStatus').textContent=text;$('coopLeave').classList.toggle('hidden',!net.role);if(code)$('coopCode').value=code}
function nameTag(text){
 const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.font='700 34px sans-serif';g.textAlign='center';g.lineWidth=6;g.strokeStyle='#000';g.fillStyle='#6effba';g.strokeText(text,128,44);g.fillText(text,128,44);
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(2,.5,1);s.position.y=3;return s;
}
// Your friend is the plain built-in drone in their colour, or your custom model for their pick.
function setFriend(skin){
 if(friend&&friend.skin===skin)return;removeFriend();const s=SKINS[skin]||SKINS.worker;
 const mesh=makeDrone('npc',s.body);assets.attach(mesh,skin);mesh.add(nameTag(s.name.toUpperCase()));scene.add(mesh);
 friend={skin,mesh,target:new THREE.Vector3(0,0,7),yaw:0,moving:false,down:false};
}
function removeFriend(){if(!friend)return;assets.detach(friend.mesh);scene.remove(friend.mesh);friend=null}
function targets(){
 const list=[];
 if(downed<=0&&health>0)list.push({pos:player.position,hit:damagePlayer});
 if(net.role==='host'&&friend&&!friend.down)list.push({pos:friend.target,hit:base=>net.send({t:'dmg',n:Math.round(base*MAP.power*DIFF.damage)})});
 return list;
}
const me=()=>({t:'me',skin:selectedSkin,x:player.position.x,y:player.position.y,z:player.position.z,yaw:player.rotation.y,moving:player.moving||false,down:downed>0||health<=0});
function sendState(){
 net.send({t:'world',stage:quest.stage,progress:quest.progress,collected,kills,bossDown,
  enemies:enemies.map(e=>({x:e.mesh.position.x,z:e.mesh.position.z,ry:e.mesh.rotation.y,hp:e.hp,max:e.maxHp,alive:e.alive,rage:e.enraged,on:e.engaged,r:e.warning?e.warning.geometry.parameters.radius:0,wx:e.warning?.position.x,wz:e.warning?.position.z})),
  pickups:pickups.filter(p=>p.active).map(p=>({id:p.id,type:p.type,loot:p.loot,x:p.mesh.position.x,z:p.mesh.position.z}))});
}
function syncPickups(list){
 const wanted=new Map(list.map(p=>[p.id,p]));
 for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];if(p.fromHost&&wanted.has(p.id)){wanted.delete(p.id);continue}scene.remove(p.mesh);pickups.splice(i,1)}
 for(const d of wanted.values()){
  if(d.loot){dropLoot(new THREE.Vector3(d.x,0,d.z),d.loot)}else addPickup(d.x,d.z,d.type);
  const p=pickups[pickups.length-1];p.id=d.id;p.fromHost=true;if(d.type==='target')p.mesh.scale.setScalar(1.6);
 }
}
function applyWorld(d){
 d.enemies.forEach((s,i)=>{
  const e=enemies[i];if(!e)return;
  e.moving=Math.hypot(s.x-e.mesh.position.x,s.z-e.mesh.position.z)>.03;e.mesh.position.set(s.x,0,s.z);e.mesh.rotation.y=s.ry;
  e.hp=s.hp;e.maxHp=s.max;e.alive=s.alive;e.mesh.visible=s.alive;e.enraged=s.rage;e.engaged=s.on;
  if(s.r&&!e.warning){showWarning(e,s.r);e.warning.position.set(s.wx,.12,s.wz)}else if(!s.r&&e.warning)clearWarning(e);
 });
 syncPickups(d.pickups);
 collected=d.collected;kills=d.kills;bossDown=d.bossDown;hud();
 if(d.stage>=quests.length){if(quest.stage<quests.length){quest.stage=d.stage;winMap()}}
 else{quest.stage=d.stage;quest.progress=d.progress;updateQuest()}
}
function coopData(d){
 if(d.t==='me'){
  if(![d.x,d.y,d.z,d.yaw].every(Number.isFinite))return;
  setFriend(SKINS[d.skin]?d.skin:'worker');friend.target.set(d.x,d.y,d.z);friend.yaw=d.yaw;friend.moving=!!d.moving;friend.down=!!d.down;return;
 }
 if(net.role==='host'){
  if(d.t==='hit'){
   const e=enemies[d.i];if(!e||!e.alive||!(d.amount>=0))return;
   e.hp-=d.amount;e.engaged=true;e.attack=Math.max(e.attack,d.stun||0);if(!e.boss&&Number.isFinite(d.x)&&Number.isFinite(d.z))e.mesh.position.set(d.x,0,d.z);flash(e);finishHit(e);
  }else if(d.t==='emp'){for(const e of enemies)if(e.alive&&friend&&e.mesh.position.distanceTo(friend.target)<12)e.attack=2.8}
  else if(d.t==='take')giveFriend(pickups.find(p=>p.id===d.id&&p.active));
  return;
 }
 if(d.t==='hello'){
  // Load the host's map first if this is a different one.
  if(d.map!==mapIndex){const u=new URL(location.href);u.searchParams.set('join',$('coopCode').value.trim().toUpperCase());u.searchParams.set('map',d.map);location.replace(u);return}
  wasGuest=true;for(const e of enemies)clearWarning(e);downed=0;health=maxHp();if(!gameStarted)startGame();toast('CONNECTED TO HOST');
 }else if(!wasGuest)return;
 else if(d.t==='next'){if(Number.isInteger(d.map)&&MAPS[d.map]&&!leavingForMap)joinRoom(net.code,d.map)}
 else if(d.t==='world')applyWorld(d);
 else if(d.t==='dmg')takeDamage(d.n);
 else if(d.t==='xp')gainXP(d.n);
 else if(d.t==='got'){
  sfx('pickup',selectedSkin);
  if(d.loot==='health'){health=Math.min(maxHp(),health+25);toast('REPAIR CELL +25 HP')}
  else if(d.loot){scrap+=2;toast('+2 SCRAP')}
  else if(d.type==='scrap'){scrap++;gainXP(8);toast('+1 SCRAP')}
  else gainXP(d.type==='beacon'?40:25);
  hud();saveRun();
 }
}
// The host hands a pickup to the guest and counts it toward the shared objective.
function giveFriend(p){
 if(!p||!friend||Math.hypot(p.mesh.position.x-friend.target.x,p.mesh.position.z-friend.target.z)>4)return;
 p.active=false;p.mesh.visible=false;net.send({t:'got',type:p.type,loot:p.loot});
 if(p.loot){if(p.loot==='scrap'){collected+=2;updateQuest()}}
 else if(p.type==='target'){quest.progress++;updateQuest()}
 else if(p.type==='beacon'){if(quest.stage===0){quest.progress=1;updateQuest()}}
 else{collected++;updateQuest()}
}
let sendTimer=0;
function coopUpdate(dt){
 if(!friend)return;
 friend.mesh.position.lerp(friend.target,1-Math.exp(-12*dt));
 const turn=Math.atan2(Math.sin(friend.yaw-friend.mesh.rotation.y),Math.cos(friend.yaw-friend.mesh.rotation.y));friend.mesh.rotation.y+=turn*(1-Math.exp(-12*dt));
 friend.mesh.rotation.z=friend.down?Math.PI/2:0;animateDrone(friend.mesh,clock.elapsedTime,friend.moving?1:0,dt);assets.setState(friend.mesh,friend.moving?'walk':'idle');
 if(net.role==='host')for(const p of pickups)if(p.active&&p.loot&&!friend.down&&Math.hypot(p.mesh.position.x-friend.target.x,p.mesh.position.z-friend.target.z)<1.6)giveFriend(p);
}
// A timer (not the draw loop) sends updates, so messages keep flowing on a slow phone.
setInterval(()=>{if(!net.connected)return;net.send(me());if(net.role==='host')sendState()},90);
let startWhenJoined=false;
function coopOpen(){
 if(net.role==='host'&&startWhenJoined){startWhenJoined=false;startGame()}
 if(net.role==='host'){net.send({t:'hello',map:mapIndex});coopStatus('Friend connected.');toast('FRIEND CONNECTED');if(!gameStarted)coopStatus('Friend connected. Start the game.')}
 else coopStatus('Connected.');
}
function coopClose(role){
 removeFriend();
 if(leavingForMap)return;
 if(role==='host'){coopStatus('Your friend left. The room is still open.');toast('FRIEND DISCONNECTED');if(health<=0||downed>0){downed=0;health=maxHp();hud()}}
 else if(wasGuest){gameStarted=false;if(document.pointerLockElement)document.exitPointerLock();$('coopLost').classList.remove('hidden')}
}
net=createCoop({onStatus:coopStatus,onOpen:coopOpen,onData:coopData,onClose:coopClose});
function loadTurnSettings(){
 try {
  const saved=JSON.parse(localStorage.getItem('copper9-turn-credentials')||'null');
  if(saved){$('turnUsername').value=saved.username||'';$('turnPassword').value=saved.credential||'';$('turnStatus').textContent='TURN credentials are saved on this device.';}
 }catch(e){}
}
$('turnSave').onclick=()=>{
 const username=$('turnUsername').value.trim(),credential=$('turnPassword').value;
 if(!username||!credential){$('turnStatus').textContent='Enter both the TURN username and password.';return;}
 try{localStorage.setItem('copper9-turn-credentials',JSON.stringify({username,credential}));$('turnStatus').textContent='Saved privately on this device. Rejoin co-op to use the TURN relay.';toast('TURN SETTINGS SAVED');}
 catch(e){$('turnStatus').textContent='Could not save on this device. Check browser storage settings.';}
};
$('turnClear').onclick=()=>{
 try{localStorage.removeItem('copper9-turn-credentials');}catch(e){}
 $('turnUsername').value='';$('turnPassword').value='';$('turnStatus').textContent='Saved TURN credentials cleared from this device.';toast('TURN SETTINGS CLEARED');
};
loadTurnSettings();
$('coopHost').onclick=()=>net.host();
$('coopJoin').onclick=()=>net.join($('coopCode').value);
$('coopLeave').onclick=()=>{net.leave();removeFriend()};
$('coopLostBtn').onclick=()=>location.replace(location.pathname);
if(joinCode){history.replaceState(null,'',location.pathname);$('coopCode').value=joinCode;$('coopPanel').open=true;net.join(joinCode,12)}
createFriends({client:cloudModels,panel:$('friendsPanelBody'),inviteRoom,joinRoom,toast});
// Carry on after NEXT MAP: straight into the game, waiting briefly for a co-op friend.
try{
 const resume=JSON.parse(sessionStorage.getItem('copper9-resume')||'null');sessionStorage.removeItem('copper9-resume');
 if(resume?.role==='solo')startGame();
 else if(resume?.role==='host'){
  net.host(resume.code,8);
  if(resume.party){startWhenJoined=true;coopStatus('Waiting for your friend to arrive…');toast('WAITING FOR YOUR FRIEND');setTimeout(()=>{if(startWhenJoined){startWhenJoined=false;startGame()}},30000)}
  else startGame();
 }
}catch(e){console.warn('Could not resume',e)}
$('loading').classList.add('hidden');

// ---- Music: original tracks generated in the browser, so there are no audio files to upload ----
const TRACKS={
 // chords are root notes (MIDI numbers); lead is one note per half beat, as steps above the root
 menu:{bpm:96,chords:[40,40,36,38],lead:[12,null,19,null,15,null,null,22,null,19,null,null,15,null,14,null]},
 game:{bpm:150,chords:[38,34,41,36],lead:[24,null,31,29,null,27,26,null,24,null,27,31,null,34,31,29]},
 boss:{bpm:172,chords:[38,39,34,37],lead:[36,35,31,null,36,35,30,null,34,31,null,27,30,31,34,36]}
};
function makeRock(ctx,out,noise){
 const sr=ctx.sampleRate,hz=m=>440*Math.pow(2,(m-69)/12),strings=new Map();
 const node=(make,props,to)=>{const n=make.call(ctx);for(const k in props){if(n[k]&&n[k].value!==undefined)n[k].value=props[k];else n[k]=props[k]}if(to)n.connect(to);return n};
 const filter=(type,f,to,q=.7,gain=0)=>node(ctx.createBiquadFilter,{type,frequency:f,Q:q,gain},to);
 const gainNode=(v,to)=>node(ctx.createGain,{gain:v},to);
 // Room reverb from a decaying noise impulse
 const room=ctx.createConvolver(),ir=ctx.createBuffer(2,sr*1.2,sr);for(let c=0;c<2;c++){const a=ir.getChannelData(c);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/a.length,3)}room.buffer=ir;room.connect(gainNode(.22,out));
 // A plucked string: a burst of noise circulating and fading in a delay line
 function pluck(midi){
  if(strings.has(midi))return strings.get(midi);
  const f=hz(midi),period=Math.round(sr/f),len=Math.floor(sr*1.6),buf=ctx.createBuffer(1,len,sr),a=buf.getChannelData(0);
  let last=0;for(let i=0;i<=period;i++){last=(last+(Math.random()*2-1))/2;a[i]=last*1.6}
  const decay=Math.pow(.001,period/(sr*3.5));for(let i=period+1;i<len;i++)a[i]=decay*.5*(a[i-period]+a[i-period-1]);
  const s={buf,rate:f*(period+.5)/sr};strings.set(midi,s);return s;
 }
 // Amp and speaker cabinet. Two of them, panned apart, for a double-tracked sound.
 const curve=new Float32Array(2048);for(let i=0;i<2048;i++){const x=i/1023.5-1;curve[i]=Math.tanh(x*9+.4)-Math.tanh(.4)}
 const amps=[-.75,.75].map(side=>{
  const pan=node(ctx.createStereoPanner,{pan:side},out);pan.connect(room);
  const level=gainNode(.11,pan),cab2=filter('lowpass',4800,level),cab1=filter('lowpass',5200,cab2),bite=filter('peaking',2200,cab1,1,4),scoop=filter('peaking',550,bite,1,-4),tight=filter('highpass',95,scoop);
  const shaper=node(ctx.createWaveShaper,{curve,oversample:'4x'},tight);
  return gainNode(2.2,filter('highpass',140,shaper));
 });
 function string(midi,t,len,vol,to,mute,detune=0){
  const s=pluck(midi),src=ctx.createBufferSource(),g=ctx.createGain(),f=filter('lowpass',mute?1100:9000,g);
  src.buffer=s.buf;src.playbackRate.value=s.rate;src.detune.value=detune;src.connect(f);g.gain.setValueAtTime(vol,t);g.gain.setTargetAtTime(0,t+len,mute?.02:.05);g.connect(to);src.start(t);src.stop(t+len+.3);
 }
 const strum=(notes,t,len,vol,mute)=>amps.forEach((amp,side)=>notes.forEach((m,i)=>string(m,t+side*.009+i*.004,len,vol,amp,mute,side?6:-6)));
 // Bass guitar through a little drive
 const bassCurve=new Float32Array(512);for(let i=0;i<512;i++)bassCurve[i]=Math.tanh((i/255.5-1)*2.5);
 const bass=node(ctx.createWaveShaper,{curve:bassCurve},filter('lowpass',1200,gainNode(.3,out)));
 // Lead guitar gets its own echo
 const echo=node(ctx.createDelay,{delayTime:.28}),feedback=gainNode(.3,echo);echo.connect(feedback);echo.connect(gainNode(.05,out));
 const lead=gainNode(1,amps[0]);lead.connect(amps[1]);const leadSend=gainNode(.5,echo);
 // Drums
 const env=(t,peak,len,wet)=>{const g=ctx.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+len);g.connect(out);if(wet)g.connect(room);return g};
 const thump=(t,from,to,len,vol,wet)=>{const o=ctx.createOscillator();o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+len*.6);o.connect(env(t,vol,len,wet));o.start(t);o.stop(t+len+.05)};
 const splash=(t,type,freq,q,len,vol,wet)=>{const s=ctx.createBufferSource();s.buffer=noise;s.connect(filter(type,freq,env(t,vol,len,wet),q));s.start(t,Math.random()*.1);s.stop(t+len+.05)};
 const kick=t=>{thump(t,120,44,.22,.85);splash(t,'bandpass',3500,1,.018,.25)};
 const snare=(t,vol)=>{thump(t,230,170,.12,vol*.7,true);splash(t,'bandpass',2200,.6,.2,vol,true);splash(t,'highpass',6000,.7,.13,vol*.5,true)};
 return (name,step,t)=>{
  const tr=TRACKS[name],six=60/tr.bpm/4,bar=Math.floor(step/16),root=tr.chords[bar%4],s=step%16,boss=name==='boss';
  // Palm-muted verse for 4 bars, then an open chorus for 4
  const chorus=boss||bar%8>=4,fill=bar%4===3&&s>=12,human=Math.random()*.004;
  if(boss?s%4<2:[0,6,8,11].includes(s))kick(t);
  if(s===4||s===12)snare(t,.45);else if(fill){snare(t,.2+(s-12)*.06);thump(t,200-(s-12)*30,80,.2,.3,true)}
  if(s%2===0&&!fill){if(chorus)splash(t,'bandpass',5200,.8,.22,.09,true);else splash(t,'highpass',8500,.7,s%4?.03:.05,s%4?.06:.11)}
  if(s===0&&bar%4===0){splash(t,'highpass',4000,.5,1.6,.2,true);splash(t,'bandpass',7500,2,1.2,.12,true)}
  if(s%2===0)string(root-(root>39?12:0),t+human,six*1.7,.9,bass);
  const chord=[root,root+7,root+12];
  if(chorus){if([0,3,6,8,11,14].includes(s))strum(chord,t+human,six*(s===14?2:2.8),.45,false)}
  else if([0,6,11].includes(s))strum(chord,t+human,six*2.5,.5,false);
  else if(s%2===0||s===13||s===15)strum([root,root+7],t+human,six*.8,.6,true);
  const note=step%2?null:tr.lead[(step/2+(bar%8>3?8:0))%16];
  if(chorus&&note!==null){string(root+note,t,six*2.4,.3,lead,false);string(root+note,t,six*2.4,.3,leadSend,false)}
 };
}
function makeBand(ctx,out){
 const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),n=noise.getChannelData(0);for(let i=0;i<n.length;i++)n[i]=Math.random()*2-1;
 const env=(t,peak,len)=>{const g=ctx.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+len);g.connect(out);return g};
 const tone=(t,midi,len,type,vol,cutoff)=>{const o=ctx.createOscillator(),f=ctx.createBiquadFilter();o.type=type;o.frequency.value=440*Math.pow(2,(midi-69)/12);f.type='lowpass';f.frequency.value=cutoff;o.connect(f);f.connect(env(t,vol,len));o.start(t);o.stop(t+len+.05)};
 const kick=t=>{const o=ctx.createOscillator();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(45,t+.12);o.connect(env(t,.8,.2));o.start(t);o.stop(t+.25)};
 const hiss=(t,len,vol,freq)=>{const s=ctx.createBufferSource(),f=ctx.createBiquadFilter();s.buffer=noise;f.type='highpass';f.frequency.value=freq;s.connect(f);f.connect(env(t,vol,len));s.start(t,Math.random()*.5);s.stop(t+len+.05)};
 const rock=makeRock(ctx,out,noise);
 // plays one sixteenth note of a track
 return (name,step,t)=>{
  if(name!=='menu'){rock(name,step,t);return}
  const tr=TRACKS[name],sixteenth=60/tr.bpm/4,bar=Math.floor(step/16),root=tr.chords[bar%4],s=step%16,lead=step%2?null:tr.lead[(step/2+(bar%8>3?8:0))%16];
  if(name==='menu'){
   if(s%4===0)hiss(t,.03,s%8?.08:.14,6000);
   if(s===0||s===10)kick(t);
   if(s%4===0)tone(t,root,sixteenth*3,'triangle',.3,900);
   if(s===0)for(const k of [12,15,19])tone(t,root+k,sixteenth*15,'sawtooth',.035,700);
   if(lead!==null&&bar%2)tone(t,root+lead+12,sixteenth*3,'square',.06,2200);
   return;
  }

 };
}
const musicSettings={volume:.6,muted:false};
try{Object.assign(musicSettings,JSON.parse(localStorage.getItem('copper9-music')||'{}'))}catch(e){}
let audio=null,master=null,band=null,trackName='',beatStep=0,nextBeat=0;
const musicLevel=()=>musicSettings.muted?0:musicSettings.volume*(paused?.25:.6);
function currentTrack(){if(inMenu||!gameStarted)return 'menu';return enemies.some(e=>e.boss&&e.alive&&e.mesh.position.distanceTo(player.position)<26)?'boss':'game'}
// Use the newest supported audio file uploaded in the shared Music Manager; keep the local song as fallback.
const menuSong=new Audio('knife-dance.mp3');menuSong.loop=true;menuSong.preload='auto';
let songReady=false;menuSong.addEventListener('canplay',()=>songReady=true);menuSong.addEventListener('error',()=>songReady=false);
async function loadSharedMusic(){
 try{
  const {data,error}=await cloudModels.storage.from('game-models').list('music',{limit:100,sortBy:{column:'created_at',order:'desc'}});
  if(error)throw error;
  const files=(data||[]).filter(f=>/^song--.*\.(mp3|mpeg|mpg|wav|ogg|m4a)$/i.test(f.name||'')).sort((a,b)=>{
   const at=Number(a.name.match(/--(\d+)\./i)?.[1]||0),bt=Number(b.name.match(/--(\d+)\./i)?.[1]||0);
   return bt-at||new Date(b.created_at||0)-new Date(a.created_at||0);
  });
  if(files.length){
   const f=files[0],url=cloudModels.storage.from('game-models').getPublicUrl('music/'+f.name).data.publicUrl;
   menuSong.src=url+'?v='+encodeURIComponent(f.updated_at||f.created_at||f.name);menuSong.load();
  }
 }catch(e){console.warn('Shared background music unavailable; using fallback song.',e)}
}
loadSharedMusic();
function playSong(){
 const want=songReady&&!musicSettings.muted&&!document.hidden;
 if(want){menuSong.volume=musicSettings.volume;if(menuSong.paused)menuSong.play().catch(()=>{})}else if(!menuSong.paused)menuSong.pause();
 return songReady;
}
function musicTick(){
 if(!audio||audio.state!=='running')return;
 master.gain.setTargetAtTime(musicLevel(),audio.currentTime,.1);
 const name=currentTrack();if(playSong()){trackName='uploaded-song';return}if(name!==trackName){trackName=name;beatStep=0;nextBeat=audio.currentTime+.05}
 if(nextBeat<audio.currentTime)nextBeat=audio.currentTime+.05;
 while(nextBeat<audio.currentTime+.2){if(!musicSettings.muted)band(name,beatStep,nextBeat);nextBeat+=60/TRACKS[name].bpm/4/(name==='boss'&&enemies.some(e=>e.boss&&e.enraged)?1.15:1);beatStep++}
}
// Browsers only allow sound after a click, tap or key press.
function wakeMusic(){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 if(!audio){audio=new AC();const limit=audio.createDynamicsCompressor();limit.connect(audio.destination);master=audio.createGain();master.gain.value=musicLevel();master.connect(limit);band=makeBand(audio,master);setInterval(musicTick,50)}
 if(audio.state!=='running'&&!document.hidden)audio.resume();
 playSong();
}
for(const ev of ['pointerdown','pointerup','touchend','keydown'])addEventListener(ev,wakeMusic,true);
document.addEventListener('visibilitychange',()=>{playSong();if(audio)document.hidden?audio.suspend():audio.resume()});
const volumeRange=$('volumeRange'),muteCheck=$('muteCheck');volumeRange.value=musicSettings.volume;muteCheck.checked=musicSettings.muted;
function saveMusic(){try{localStorage.setItem('copper9-music',JSON.stringify(musicSettings))}catch(e){}$('muteBtn').textContent=musicSettings.muted?'MUSIC: OFF':'MUSIC: ON'}
volumeRange.oninput=()=>{musicSettings.volume=Number(volumeRange.value);saveMusic()};
muteCheck.onchange=()=>{musicSettings.muted=muteCheck.checked;saveMusic()};
$('muteBtn').onclick=()=>{musicSettings.muted=!musicSettings.muted;muteCheck.checked=musicSettings.muted;saveMusic()};
saveMusic();
