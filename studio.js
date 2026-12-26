import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import * as THREE from 'three';
const supabase=createClient('https://ebrsrniiwlusgpxrjzyx.supabase.co','sb_publishable_xeeoNvluFJ51yqd9lXMK-w_0Q-HRoak');
const $=id=>document.getElementById(id);
const ids=['body','head','eye','trim','accent'];
const fields=Object.fromEntries(ids.map(k=>[k,$('studio'+k[0].toUpperCase()+k.slice(1))]));
const character=$('studioCharacter'),status=$('studioStatus');
const base={
 worker:{body:'#e3e9ed',head:'#182534',eye:'#ffc75d',trim:'#788c9a',accent:'#75e8f2'},
 uzi:{body:'#594b78',head:'#211a32',eye:'#c77aff',trim:'#8c75b5',accent:'#9c70df'},
 n:{body:'#e8e6d8',head:'#30333a',eye:'#ffd34f',trim:'#d8d3c2',accent:'#ffd34f'},
 v:{body:'#d9d5d0',head:'#28242a',eye:'#ffd34f',trim:'#b7aeb0',accent:'#ff5d9a'},
 j:{body:'#d8dce3',head:'#202a39',eye:'#ffd34f',trim:'#9aa8b8',accent:'#ff526d'},
 doll:{body:'#b94b55',head:'#2a1820',eye:'#ff343f',trim:'#73323d',accent:'#ff6b75'},
 cyn:{body:'#b9b6a8',head:'#17191f',eye:'#ff8a36',trim:'#6e6a62',accent:'#ff8a36'},
 tessa:{body:'#090b12',head:'#05060b',eye:'#f8fbff',trim:'#252936',accent:'#f8fbff'}
};
let isAdmin=false;
const draftKey=id=>'copper9-studio-draft-'+id;
async function loadDraftCloud(id){const {data:{user}}=await supabase.auth.getUser();if(!user)return null;const {data,error}=await supabase.from('character_design_drafts').select('design').eq('character_id',id).maybeSingle();if(error){say('Could not load private draft: '+error.message);return null}const d=data?.design;return d&&ids.every(k=>typeof d[k]==='string'&&/^#[0-9a-f]{6}$/i.test(d[k]))?d:null}
function say(s){if(status)status.textContent=s}
const appearanceIds=[];
const appearance={};
const defaults={};
function applyFields(design){hiddenWorkshopParts=new Set(Array.isArray(design?.hiddenWorkshopParts)?design.hiddenWorkshopParts:[]);workshopPartOffsets={...(design?.workshopPartOffsets||{})};customWorkshopParts=Array.isArray(design?.customWorkshopParts)?design.customWorkshopParts.map(p=>({...p,position:{...p.position},scale:{...p.scale}})):[];selectedWorkshopPart=null;for(const k of ids)if(fields[k])fields[k].value=design?.[k]||base[character.value][k];for(const k of appearanceIds)if(appearance[k])appearance[k].value=design?.[k]||defaults[k];for(const k of Object.keys(partDefaults))partState[k]=design?.[k]||partDefaults[k];refreshPartButtons();renderWorkshop()}
function readFields(){return {...Object.fromEntries(ids.map(k=>[k,fields[k].value])),...Object.fromEntries(appearanceIds.map(k=>[k,appearance[k]?.value||defaults[k]])),...partState,hiddenWorkshopParts:[...hiddenWorkshopParts],workshopPartOffsets:{...workshopPartOffsets},customWorkshopParts:customWorkshopParts.map(p=>({...p,position:{...p.position},scale:{...p.scale}}))}}
async function loadPublished(){
 const {data,error}=await supabase.from('character_designs').select('character_id,design').eq('is_published',true);
 if(error){say('Could not load published designs: '+error.message);return}
 window.COPPER9_DESIGNS=Object.fromEntries((data||[]).map(row=>[row.character_id,row.design]));
 window.dispatchEvent(new CustomEvent('copper9:designs-updated'));
 say('Published designs loaded. Choose a character to edit.');
}
async function checkAdmin(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){say('Sign in with the Studio Owner account to edit designs.');return}
 const {data,error}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error||!data){say('Studio owner access could not be verified.');return}
 isAdmin=true;
 for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=false;
 say('Studio Owner verified. Pick a character and customize its colors.');
}
async function save(publish){
 try{
  say('Saving '+character.value.toUpperCase()+'…');
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError)throw new Error('Login check failed: '+authError.message);
  if(!user)throw new Error('Your Studio login is not active in this page. Sign out and sign in again.');
  const {data:admin,error:adminError}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw new Error('Owner check failed: '+adminError.message);
  if(!admin)throw new Error('This account is not listed as Studio Owner.');
  isAdmin=true;
  const id=character.value,design=readFields();
  if(!publish){
   const {data,error}=await supabase.from('character_design_drafts').upsert({character_id:id,design,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'character_id'}).select('character_id').single();
   if(error)throw new Error('Cloud draft save failed: '+error.message);
   if(!data)throw new Error('Supabase did not confirm the draft row.');
   say(id.toUpperCase()+' PRIVATE CLOUD DRAFT SAVED. Refresh and select Tessa to test it.');
   return;
  }
  const {error}=await supabase.from('character_designs').upsert({character_id:id,design,is_published:true,updated_at:new Date().toISOString()},{onConflict:'character_id'});
  if(error)throw new Error('Publish failed: '+error.message);
  try{localStorage.removeItem(draftKey(id))}catch{}
  await loadPublished();
  say(id.toUpperCase()+' published. Everyone will see this design after loading the game.');
 }catch(error){say('SAVE ERROR: '+(error?.message||String(error)));console.error(error);}
}
character?.addEventListener('change',async()=>{const id=character.value;say('Loading '+id.toUpperCase()+' private draft…');const draft=await loadDraftCloud(id);if(character.value!==id)return;history.length=0;applyFields(draft||window.COPPER9_DESIGNS?.[id]||base[id]);say(draft?id.toUpperCase()+' private cloud draft restored.':id.toUpperCase()+' published/default colors loaded.');});
$('studioPreview')?.addEventListener('click',()=>{window.COPPER9_DESIGNS={...(window.COPPER9_DESIGNS||{}),[character.value]:readFields()};window.dispatchEvent(new CustomEvent('copper9:designs-updated'));say('Preview applied in this browser. Save it to keep the draft.')});
$('studioSave')?.addEventListener('click',()=>save(false));
$('studioPublish')?.addEventListener('click',()=>save(true));
for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=true;

/* Real part-by-part workshop preview. This is a separate rotatable Three.js model,
   so editing a draft never changes the live game until it is published. */
const partDefaults={bodyShape:'standard',headShape:'round',hairPart:'signature',facePart:'glow',earPart:'none',tailPart:'none',wingPart:'none',emblemPart:'core',handPart:'claws',legPart:'standard',expressionPart:'neutral'};
// Put the requested external parts first so they are immediately visible in the mobile editor.
const partChoices={
 bodyShape:[['slim','Slim'],['standard','Standard'],['heavy','Heavy']],
 headShape:[['round','Round'],['visor','Visor'],['helmet','Helmet']],
 hairPart:[['signature','Character original'],['none','Remove hair'],['fringe','Layered fringe'],['bob','Short bob'],['sideLocks','Long side locks'],['tufts','Soft tufts'],['long','Long locks'],['spikes','Spikes']],
 facePart:[['glow','Glow eyes'],['wide','Wide eyes'],['mono','Mono visor']],
 earPart:[['none','No ears'],['antenna','Rounded antenna'],['pointed','Pointed'],['round','Round']],
 tailPart:[['none','No tail'],['cable','Cable'],['spike','Spiked tail'],['fluffy','Fluffy'],['disassembly','Murder Drone stinger'],['zombie','Zombie Drone tendril']],
 wingPart:[['none','No wings'],['small','Small'],['standard','Standard'],['large','Large'],['disassembly','Murder Drone wings'],['zombie','Zombie Drone wings']],
 emblemPart:[['none','No emblem'],['core','Core'],['star','Star'],['heart','Heart'],['skull','Skull']],
 handPart:[['normal','Hands'],['claws','Claws'],['paws','Paws']],
 legPart:[['standard','Standard'],['digitigrade','Digitigrade'],['boots','Boots']],
 expressionPart:[['neutral','Neutral'],['happy','Happy'],['angry','Angry'],['surprised','Surprised']]
};
const partLabels={wingPart:'WINGS',tailPart:'TAIL',hairPart:'HAIR STYLE',earPart:'EARS / ANTENNA',headShape:'HEAD / HELMET',facePart:'FACE',bodyShape:'BODY SHAPE',emblemPart:'CHEST EMBLEM',handPart:'HANDS',legPart:'LEGS / FEET',expressionPart:'EXPRESSION'};
const partState={...partDefaults};
let workshopScene=null,workshopCamera=null,workshopRenderer=null,workshopModel=null,workshopYaw=-.35;
let workshopPartCounter=0,hiddenWorkshopParts=new Set(),workshopPartOffsets={},selectedWorkshopPart=null,workshopPointerStart=null,customWorkshopParts=[];
function setupRemovalControls(){
 if($('studioRemovalControls'))return;
 const root=$('studioPartControls');if(!root)return;
 const panel=document.createElement('div');panel.id='studioRemovalControls';panel.className='studio-part-group';
 const title=document.createElement('span');title.className='studio-part-title';title.textContent='SELECT AND EDIT INDIVIDUAL PARTS';
 const hint=document.createElement('p');hint.textContent='Tap a part on the 3D character. The selected part will glow cyan. Use the arrows to move it, or remove it.';
 const selected=document.createElement('div');selected.id='studioSelectedPart';selected.textContent='Nothing selected';
 const shapeTitle=document.createElement('span');shapeTitle.className='studio-part-title';shapeTitle.textContent='ADD BUILDING SHAPES';
 const shapeHint=document.createElement('p');shapeHint.textContent='Add a shape to your drone, then tap it to select and move it.';
 const shapeTools=document.createElement('div');shapeTools.className='studio-part-options';
 const addShape=(type)=>{const shapes={cube:{scale:{x:.22,y:.22,z:.22}},sphere:{scale:{x:.18,y:.18,z:.18}},cylinder:{scale:{x:.14,y:.25,z:.14}},cone:{scale:{x:.16,y:.3,z:.16}},torus:{scale:{x:.2,y:.2,z:.08}}};const shape=shapes[type];customWorkshopParts.push({type,color:fields.accent?.value||'#75e8f2',position:{x:0,y:1.45,z:.5},scale:shape.scale});renderWorkshop();selectedWorkshopPart=customWorkshopParts[customWorkshopParts.length-1]._id??null;updateRemovalControls();say(type.toUpperCase()+' added. Tap movement arrows to position it.')};
 for(const [type,label] of [['cube','+ CUBE'],['sphere','+ SPHERE'],['cylinder','+ CYLINDER'],['cone','+ CONE'],['torus','+ RING']]){const b=document.createElement('button');b.type='button';b.className='studio-part-choice';b.textContent=label;b.addEventListener('click',()=>addShape(type));shapeTools.appendChild(b)}
 const move=document.createElement('div');move.className='studio-part-options studio-move-controls';
 const makeButton=(id,label,action)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='studio-part-choice';b.textContent=label;b.disabled=true;b.addEventListener('click',action);move.appendChild(b)};
 const shift=(axis,amount)=>{if(selectedWorkshopPart===null)return;const key=String(selectedWorkshopPart),offset={...(workshopPartOffsets[key]||{x:0,y:0,z:0})};offset[axis]=Math.max(-3,Math.min(3,(offset[axis]||0)+amount));workshopPartOffsets[key]=offset;renderWorkshop();updateRemovalControls();say('Moved selected part. Save your draft to keep this change.')};
 makeButton('studioMoveUp','↑ UP',()=>shift('y',.08));makeButton('studioMoveDown','↓ DOWN',()=>shift('y',-.08));
 makeButton('studioMoveLeft','← LEFT',()=>shift('x',-.08));makeButton('studioMoveRight','RIGHT →',()=>shift('x',.08));
 makeButton('studioMoveForward','FORWARD +',()=>shift('z',.08));makeButton('studioMoveBack','BACK −',()=>shift('z',-.08));
 const remove=document.createElement('button');remove.type='button';remove.id='studioRemoveSelected';remove.className='studio-part-choice';remove.textContent='REMOVE SELECTED PART';remove.disabled=true;
 const restore=document.createElement('button');restore.type='button';restore.id='studioRestoreParts';restore.className='studio-part-choice';restore.textContent='RESTORE ALL REMOVED PARTS';
 remove.addEventListener('click',()=>{if(selectedWorkshopPart===null)return;hiddenWorkshopParts.add(selectedWorkshopPart);selectedWorkshopPart=null;renderWorkshop();updateRemovalControls();say('Selected detail removed. Save your draft to keep this change.')});
 restore.addEventListener('click',()=>{hiddenWorkshopParts.clear();selectedWorkshopPart=null;renderWorkshop();updateRemovalControls();say('All removed details restored. Save your draft to keep this change.')});
 panel.append(title,hint,selected,shapeTitle,shapeHint,shapeTools,move,remove,restore);root.parentNode.insertBefore(panel,root);
}
function updateRemovalControls(){
 setupRemovalControls();
 const selected=$('studioSelectedPart'),remove=$('studioRemoveSelected'),restore=$('studioRestoreParts');
 if(selected)selected.textContent=selectedWorkshopPart===null?'Nothing selected':'SELECTED PART #'+(selectedWorkshopPart+1)+' — glowing cyan';
 if(remove)remove.disabled=selectedWorkshopPart===null;
 if(restore)restore.disabled=hiddenWorkshopParts.size===0;
 for(const id of ['studioMoveUp','studioMoveDown','studioMoveLeft','studioMoveRight','studioMoveForward','studioMoveBack'])if($(id))$(id).disabled=selectedWorkshopPart===null;
 if(workshopModel)workshopModel.traverse(o=>{if(!o.isMesh||!o.material)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){if(!m.emissive)continue;if(o.userData.workshopPartId===selectedWorkshopPart){m.emissive.set('#00eaff');m.emissiveIntensity=1.8}else{m.emissive.set('#000000');m.emissiveIntensity=0}}});
}
const openGroups=new Set();
const history=[];let recordTimer=0;
function record(){clearTimeout(recordTimer);recordTimer=0;const now=JSON.stringify(readFields());if(history[history.length-1]!==now){history.push(now);if(history.length>60)history.shift()}const b=$('studioUndo');if(b)b.disabled=history.length<2}
function recordSoon(){clearTimeout(recordTimer);recordTimer=setTimeout(record,350)}
$('studioUndo')?.addEventListener('click',()=>{if(recordTimer)record();if(history.length<2)return;history.pop();applyFields(JSON.parse(history[history.length-1]));say('Undid the last change.')});
$('studioReset')?.addEventListener('click',()=>{if(recordTimer)record();applyFields(base[character.value]);say('Reset to the default look. Tap UNDO to go back.')});
$('studioRandom')?.addEventListener('click',()=>{if(recordTimer)record();for(const k of ids)fields[k].value='#'+Math.floor(Math.random()*0x1000000).toString(16).padStart(6,'0');renderWorkshop();say('New random colors. Tap UNDO to go back.')});
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{workshopYaw=Number(b.dataset.view)});
function refreshPartButtons(){
 const root=$('studioPartControls');if(!root)return;root.innerHTML='';
 for(const key of ['wingPart','tailPart','hairPart','earPart','headShape','facePart','bodyShape','emblemPart','handPart','legPart','expressionPart']){const choices=partChoices[key];
  const group=document.createElement('details');group.className='studio-part-group';group.open=openGroups.has(key);group.addEventListener('toggle',()=>group.open?openGroups.add(key):openGroups.delete(key));
  const title=document.createElement('summary');title.className='studio-part-title';title.textContent=partLabels[key]+': '+(choices.find(c=>c[0]===partState[key])?.[1]||'');group.appendChild(title);
  const options=document.createElement('div');options.className='studio-part-options';
  for(const [value,label] of choices){const b=document.createElement('button');b.type='button';b.className='studio-part-choice'+(partState[key]===value?' selected':'');b.textContent=label;b.setAttribute('aria-pressed',String(partState[key]===value));b.addEventListener('click',()=>{partState[key]=value;refreshPartButtons();renderWorkshop()});options.appendChild(b)}
  group.appendChild(options);root.appendChild(group);
 }
}
function workshopMat(color,metalness=.35,roughness=.42){return new THREE.MeshStandardMaterial({color,metalness,roughness})}
function workshopMesh(parent,geo,mat,pos,scale){const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(scale)m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;m.userData.workshopPartId=workshopPartCounter++;const offset=workshopPartOffsets[String(m.userData.workshopPartId)]||{};m.position.x+=offset.x||0;m.position.y+=offset.y||0;m.position.z+=offset.z||0;m.visible=!hiddenWorkshopParts.has(m.userData.workshopPartId);parent.add(m);return m}
function setupWorkshop(){
 const canvas=$('studio3dPreview');if(!canvas||workshopRenderer)return;
 workshopScene=new THREE.Scene();workshopScene.background=new THREE.Color('#0b1725');
 workshopCamera=new THREE.PerspectiveCamera(34,1,.1,100);workshopCamera.position.set(0,1.9,5.8);workshopCamera.lookAt(0,1.4,0);
 workshopRenderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});workshopRenderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));workshopRenderer.shadowMap.enabled=true;
 workshopScene.add(new THREE.HemisphereLight(0xcceeff,0x17202c,2));
 const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(4,7,5);key.castShadow=true;workshopScene.add(key);
 const rim=new THREE.PointLight(0x57dff5,18,12);rim.position.set(-3,3,-3);workshopScene.add(rim);
 const floor=new THREE.Mesh(new THREE.CircleGeometry(2.2,48),new THREE.MeshStandardMaterial({color:0x12283a,metalness:.45,roughness:.8}));floor.rotation.x=-Math.PI/2;floor.position.y=-.04;workshopScene.add(floor);
 const grid=new THREE.GridHelper(8,24,0x31536a,0x1a3042);grid.position.y=-.025;workshopScene.add(grid);
 const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const selectPart=e=>{if(!workshopModel)return;const rect=canvas.getBoundingClientRect();pointer.x=((e.clientX-rect.left)/rect.width)*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(pointer,workshopCamera);const hits=raycaster.intersectObjects(workshopModel.children.filter(o=>o.isMesh&&o.visible),true);const hit=hits.find(h=>Number.isInteger(h.object.userData.workshopPartId));if(hit){selectedWorkshopPart=hit.object.userData.workshopPartId;updateRemovalControls()}};
  const resize=()=>{const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);workshopRenderer.setSize(w,h,false);workshopCamera.aspect=w/h;workshopCamera.updateProjectionMatrix()};
 new ResizeObserver(resize).observe(canvas);resize();
 let dragging=false,lastX=0;canvas.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;workshopPointerStart={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!dragging)return;workshopYaw+=(e.clientX-lastX)*.012;lastX=e.clientX;renderWorkshop()});
 canvas.addEventListener('pointerup',e=>{if(workshopPointerStart&&Math.hypot(e.clientX-workshopPointerStart.x,e.clientY-workshopPointerStart.y)<7)selectPart(e);workshopPointerStart=null;dragging=false});for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>{dragging=false;workshopPointerStart=null});
 const animate=()=>{requestAnimationFrame(animate);if(workshopModel)workshopModel.rotation.y=workshopYaw;workshopRenderer.render(workshopScene,workshopCamera)};animate();
}
function renderWorkshop(){
 if(!workshopRenderer)setupWorkshop();if(!workshopScene)return;
 if(workshopModel){workshopScene.remove(workshopModel);workshopModel.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose()}})}
 const d=readFields(),model=new THREE.Group();workshopPartCounter=0;workshopModel=model;workshopScene.add(model);
 const body=workshopMat(d.body),head=workshopMat(d.head),trim=workshopMat(d.trim,.7),eye=workshopMat(d.eye,.2,.2),accent=workshopMat(d.accent,.45);
 const torsoScale=d.bodyShape==='slim'?[.25,.48,.19]:d.bodyShape==='heavy'?[.34,.56,.25]:[.29,.52,.21];
  const wide=torsoScale[0]/.29,cyl=(top,bottom,h)=>new THREE.CylinderGeometry(top,bottom,h,20),ball=r=>new THREE.SphereGeometry(r,18,12);
  workshopMesh(model,cyl(.27,.19,.44),body,[0,1.38,0],[wide,1,.7*wide]);
  workshopMesh(model,ball(1),body,[0,1.6,0],[.27*wide,.1,.19*wide]);
  workshopMesh(model,new THREE.BoxGeometry(.3,.18,.045),trim,[0,1.42,.18*wide]);
  workshopMesh(model,new THREE.BoxGeometry(.2,.04,.035),accent,[0,1.55,.19*wide]);
  workshopMesh(model,cyl(.11,.11,.22),head,[0,1.08,0]);
  for(const x of [-.16,.16]){workshopMesh(model,cyl(.11,.08,.5),body,[x,.75,0]);workshopMesh(model,cyl(.085,.06,.45),trim,[x,.3,0]);workshopMesh(model,ball(1),head,[x,.07,.07],[.11,.07,.19]);}
  for(const x of [-.4,.4]){workshopMesh(model,ball(.12),body,[x*wide,1.54,0]);workshopMesh(model,cyl(.075,.055,.46),trim,[x*wide*1.05,1.27,0]);workshopMesh(model,ball(.09),body,[x*wide*1.08,.98,.02]);for(let f=-1;f<=1;f++)workshopMesh(model,new THREE.ConeGeometry(.028,.12,6),head,[x*wide*1.08+f*.045,.88,.05]).rotation.z=Math.PI;}
  const headGeo=d.headShape==='helmet'?new THREE.BoxGeometry(.86,.78,.72):new THREE.SphereGeometry(.48,24,16);
  workshopMesh(model,headGeo,head,[0,2.05,0],d.headShape==='visor'?[1.12,.86,.92]:[1,.9,.85]);
  workshopMesh(model,new THREE.SphereGeometry(1,24,16),workshopMat('#080d18',.65,.18),[0,2.035,.19],[.32,.215,.16]);
  if(d.facePart==='mono'){workshopMesh(model,new THREE.BoxGeometry(.65,.12,.07),eye,[0,2.08,.4])}
  else {const eyeScale=d.facePart==='wide'?[.18,.14,.055]:[.14,.09,.055];for(const x of [-.19,.19])workshopMesh(model,new THREE.SphereGeometry(1,16,12),eye,[x,2.08,.405],eyeScale)}
  const previewHair=d.hairPart==='signature'?'tufts':d.hairPart;
  if(previewHair==='tufts'||previewHair==='spikes'){for(const x of [-.25,0,.25])workshopMesh(model,new THREE.ConeGeometry(.17,.42,5),accent,[x,2.52,-.02],[1,1,1])}
 if(previewHair==='long'||previewHair==='sideLocks'){for(const x of [-.38,.38])workshopMesh(model,new THREE.ConeGeometry(.16,.86,6),accent,[x,2.15,-.18],[1,1,1])}
 if(previewHair==='tufts'){for(let i=0;i<5;i++){const x=(i-2)*.13;const strand=workshopMesh(model,new THREE.ConeGeometry(.12,.25,6),accent,[x,2.4,-.06]);strand.rotation.z=-x*.3}}
 if(previewHair==='fringe'){for(let i=0;i<5;i++){const x=(i-2)*.13;const m=workshopMesh(model,new THREE.ConeGeometry(.105,.48,6),accent,[x,2.27,.3]);m.rotation.z=(i-2)*-.13}}
 if(previewHair==='bob'){for(let i=0;i<5;i++){const x=(i-2)*.13;const strand=workshopMesh(model,new THREE.ConeGeometry(.105,.32,6),accent,[x,2.38,-.06]);strand.rotation.z=-x*.25;}for(const x of [-.38,.38])workshopMesh(model,new THREE.BoxGeometry(.17,.48,.22),accent,[x,2.04,-.02])}

 if(d.earPart==='antenna'){for(const x of [-.3,.3])workshopMesh(model,new THREE.ConeGeometry(.07,.48,8),accent,[x,2.62,-.02])}
 if(d.earPart==='pointed'){for(const x of [-.53,.53])workshopMesh(model,new THREE.ConeGeometry(.17,.55,8),head,[x,2.37,0],[1,1,1])}
 if(d.earPart==='round'){for(const x of [-.53,.53])workshopMesh(model,new THREE.SphereGeometry(.2,12,10),head,[x,2.1,0])}
  const detail=(geo,mat,pos,scale)=>workshopMesh(model,geo,mat,pos,scale);
  const plate=(x,y,z,w,h,mat,rz)=>{const p=detail(new THREE.BoxGeometry(w,h,.075),mat,[x,y,z]);p.rotation.z=rz;return p};
  if(d.tailPart!=='none'){
   const zombie=d.tailPart==='zombie',pts=zombie?[new THREE.Vector3(0,1.18,-.25),new THREE.Vector3(-.18,.98,-.58),new THREE.Vector3(-.42,.78,-.88),new THREE.Vector3(-.3,.5,-1.16)]:[new THREE.Vector3(0,1.2,-.28),new THREE.Vector3(.15,.95,-.65),new THREE.Vector3(.34,.72,-.95),new THREE.Vector3(.28,.48,-1.18)];
   const curve=new THREE.CatmullRomCurve3(pts);
   detail(new THREE.TubeGeometry(curve,32,zombie?.085:.052,10,false),zombie?accent:trim,[0,0,0]);
   for(let i=1;i<4;i++){const p=curve.getPoint(i/4),ring=detail(new THREE.TorusGeometry(zombie?.09:.06,.018,6,12),trim,[p.x,p.y,p.z]);ring.rotation.x=Math.PI/2}
   if(d.tailPart==='spike'||zombie){for(let i=0;i<3;i++)detail(new THREE.ConeGeometry(.075,.22,6),accent,[.28-i*.1,.34+i*.08,-1.18-i*.04])}
   if(d.tailPart==='fluffy'){for(let i=0;i<5;i++)detail(new THREE.SphereGeometry(.095,10,8),accent,[.28+Math.cos(i*1.25)*.12,.48+Math.sin(i*1.25)*.12,-1.18])}
   if(d.tailPart==='disassembly'){
    detail(new THREE.CylinderGeometry(.12,.085,.28,12),trim,[.28,.34,-1.22]);
    detail(new THREE.CylinderGeometry(.085,.12,.08,12),accent,[.28,.17,-1.22]);
    detail(new THREE.ConeGeometry(.06,.22,10),workshopMat('#cbd5df',.8,.2),[.28,.02,-1.22]);
    detail(new THREE.TorusGeometry(.1,.018,6,14),workshopMat('#f3d34a',.55,.3),[.28,.3,-1.22]);
   }
  }
  if(d.wingPart!=='none'){
   for(const side of [-1,1]){
    if(d.wingPart==='disassembly'){
     plate(side*.64,1.58,-.23,.34,.2,workshopMat('#252c38',.85,.25),side*-.35);
     plate(side*.94,1.68,-.29,.78,.105,workshopMat('#596575',.8,.24),side*-.48);
     plate(side*1.05,1.43,-.31,.62,.12,workshopMat('#343d4b',.8,.3),side*-.62);
     for(let n=0;n<4;n++){const x=side*(.62+n*.16),y=1.84-n*.12;const blade=detail(new THREE.ConeGeometry(.12,.55,4),workshopMat(n%2?'#596575':'#303846',.8,.25),[x,y,-.3]);blade.rotation.z=side*-.9;blade.scale.z=.42}
     const tip=detail(new THREE.ConeGeometry(.17,.48,4),workshopMat('#171d27',.85,.22),[side*1.3,1.93,-.29]);tip.rotation.z=side*-.82;
     for(let n=0;n<3;n++)plate(side*(.76+n*.18),1.7-n*.12,-.36,.24,.045,workshopMat('#f3d34a',.55,.3),side*-.48);
     detail(new THREE.CylinderGeometry(.1,.1,.13,10),workshopMat('#aeb8c4',.8,.22),[side*.53,1.58,-.25]).rotation.z=Math.PI/2;
    }else if(d.wingPart==='zombie'){
     plate(side*.88,1.56,-.24,.78,.55,workshopMat('#394b45',.15,.85),side*-.38);
     for(let n=0;n<5;n++){const tear=detail(new THREE.ConeGeometry(.09,.34,4),workshopMat('#263b35',.1,.9),[side*(.56+n*.17),1.35-(n%2)*.12,-.29]);tear.rotation.z=side*(Math.PI+.12)}
     for(let n=0;n<4;n++)plate(side*(.64+n*.14),1.53-n*.07,-.32,.38,.025,workshopMat('#86a66d',.1,.8),side*-.38);
     const spar=detail(new THREE.CylinderGeometry(.035,.055,.66,7),workshopMat('#86a66d',.1,.8),[side*.62,1.62,-.34]);spar.rotation.z=side*-.8;
     detail(new THREE.TorusGeometry(.12,.025,6,12),workshopMat('#6f8761',.1,.8),[side*.55,1.56,-.29]).rotation.x=Math.PI/2;
    }else{
     const w=d.wingPart==='small'?.38:d.wingPart==='large'?.82:.58;
     plate(side*(.48+w/2),1.48,-.2,w,.62,trim,side*-.18);
     for(let n=0;n<3;n++)plate(side*(.52+n*w/3),1.42-n*.12,-.27,w*.38,.12,head,side*-.22);
     const spar=detail(new THREE.CylinderGeometry(.045,.045,.58,8),accent,[side*.52,1.48,-.31]);spar.rotation.z=side*-.35;
    }
   }
  }
  if(d.emblemPart!=='none'){
   const geo=d.emblemPart==='heart'?new THREE.OctahedronGeometry(.16,1):d.emblemPart==='star'?new THREE.OctahedronGeometry(.19):d.emblemPart==='skull'?new THREE.SphereGeometry(.14,12,10):new THREE.CylinderGeometry(.14,.14,.075,16);
   const emblemMat=accent;detail(geo,emblemMat,[0,1.18,.34],[1,1,1]).rotation.x=Math.PI/2;
   detail(new THREE.TorusGeometry(.19,.018,6,20),trim,[0,1.18,.36]).rotation.x=Math.PI/2;
   if(d.emblemPart==='core')detail(new THREE.SphereGeometry(.055,10,8),workshopMat('#ffffff'),[0,1.18,.405]);
   if(d.emblemPart==='skull'){for(const x of [-.055,.055])detail(new THREE.SphereGeometry(.025,8,6),workshopMat('#ffd34f'),[x,1.2,.46])}
  }
  if(d.handPart!=='normal'){for(const x of [-.432,.432]){
   detail(new THREE.BoxGeometry(.2,.16,.18),trim,[x,.98,.02]);
   if(d.handPart==='paws'){detail(new THREE.SphereGeometry(.14,12,10),accent,[x,.92,.12]);for(let n=-1;n<=1;n++)detail(new THREE.SphereGeometry(.045,8,6),trim,[x+n*.075,.86,.2])}
   else for(let n=-1;n<=1;n++){const claw=detail(new THREE.ConeGeometry(.055,.2,6),accent,[x+n*.075,.83,.12]);claw.rotation.z=Math.PI}
  }}
  if(d.legPart==='boots'){for(const x of [-.23,.23]){
   detail(new THREE.BoxGeometry(.29,.24,.38),trim,[x,.12,.12]);
   detail(new THREE.BoxGeometry(.3,.055,.39),workshopMat('#252b34'),[x,.025,.14]);
   detail(new THREE.BoxGeometry(.2,.045,.025),accent,[x,.19,.32]);
   for(let n=-1;n<=1;n++)detail(new THREE.SphereGeometry(.025,8,6),workshopMat('#cbd5df'),[x+n*.07,.13,.32]);
  }}
  if(d.legPart==='digitigrade'){for(const x of [-.23,.23]){
   const joint=detail(new THREE.ConeGeometry(.12,.34,8),trim,[x,.35,-.13]);joint.rotation.z=Math.PI;
   detail(new THREE.BoxGeometry(.16,.08,.28),head,[x,.12,.1]);
  }}
 if(d.expressionPart==='happy')workshopMesh(model,new THREE.TorusGeometry(.11,.025,6,14,Math.PI),accent,[0,1.91,.43],[1,1,1]);
 if(d.expressionPart==='angry'){for(const x of [-.19,.19])workshopMesh(model,new THREE.BoxGeometry(.2,.045,.06),accent,[x,2.22,.44],[1,1,1])}
 if(d.expressionPart==='surprised')workshopMesh(model,new THREE.SphereGeometry(.09,10,8),accent,[0,1.88,.44]);
 for(const part of customWorkshopParts){const geo=part.type==='cube'?new THREE.BoxGeometry(1,1,1):part.type==='sphere'?new THREE.SphereGeometry(.5,16,12):part.type==='cylinder'?new THREE.CylinderGeometry(.5,.5,1,16):part.type==='cone'?new THREE.ConeGeometry(.5,1,16):new THREE.TorusGeometry(.5,.12,8,20);const mat=workshopMat(part.color||d.accent,.45);const p=workshopMesh(model,geo,mat,[part.position.x,part.position.y,part.position.z],[part.scale.x,part.scale.y,part.scale.z]);part._id=p.userData.workshopPartId}
  model.rotation.y=workshopYaw;updateRemovalControls();recordSoon();
}
for(const key of ids){fields[key]?.addEventListener('input',renderWorkshop)}
for(const key of appearanceIds){appearance[key]?.addEventListener('change',renderWorkshop)}
refreshPartButtons();setupRemovalControls();setupWorkshop();

// Open the editor on whichever character is selected in the game.
const pickedSkin=()=>{try{const id=JSON.parse(localStorage.getItem('copper9-progress')||'{}').skin;return base[id]?id:null}catch{return null}};
function followPicked(){const id=pickedSkin();if(!character||!id||character.value===id)return;character.value=id;character.dispatchEvent(new Event('change'))}
$('characterStudioBtn')?.addEventListener('click',followPicked);
if(character)character.value=pickedSkin()||character.value;
const initialId=character?.value||'worker';applyFields(base[initialId]);
await loadPublished();
if(window.COPPER9_DESIGNS?.[character.value]){history.length=0;applyFields(window.COPPER9_DESIGNS[character.value])}
await checkAdmin();
if(isAdmin&&character){const id=character.value;const draft=await loadDraftCloud(id);if(draft&&character.value===id){applyFields(draft);say(id.toUpperCase()+' private cloud draft restored.');}}
