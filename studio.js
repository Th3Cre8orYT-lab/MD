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
const appearanceIds=['hairStyle','outfitStyle','headpieceStyle','eyeStyle'];
const appearance=Object.fromEntries(appearanceIds.map(k=>[k,$('studio'+k[0].toUpperCase()+k.slice(1))]));
const defaults={hairStyle:'signature',outfitStyle:'standard',headpieceStyle:'none',eyeStyle:'glow'};
const presets={
 classic:{hairStyle:'signature',outfitStyle:'standard',headpieceStyle:'none',eyeStyle:'glow'},
 street:{body:'#8b849c',head:'#211c2c',eye:'#d98cff',trim:'#51445f',accent:'#bd83f2',hairStyle:'tufts',outfitStyle:'jacket',headpieceStyle:'headphones',eyeStyle:'wide'},
 tactical:{body:'#9da9b1',head:'#202b37',eye:'#72e9ff',trim:'#4b5c69',accent:'#72e9ff',hairStyle:'spikes',outfitStyle:'armor',headpieceStyle:'visor',eyeStyle:'narrow'},
 royal:{body:'#d8c6a1',head:'#292235',eye:'#ffe28a',trim:'#8e6c46',accent:'#e9c36d',hairStyle:'long',outfitStyle:'robe',headpieceStyle:'crown',eyeStyle:'glow'},
 stealth:{body:'#343943',head:'#10141d',eye:'#ff536d',trim:'#59616c',accent:'#ff536d',hairStyle:'none',outfitStyle:'armor',headpieceStyle:'none',eyeStyle:'narrow'}
};
function applyFields(design){hiddenWorkshopParts=new Set(Array.isArray(design?.hiddenWorkshopParts)?design.hiddenWorkshopParts:[]);selectedWorkshopPart=null;for(const k of ids)if(fields[k])fields[k].value=design?.[k]||base[character.value][k];for(const k of appearanceIds)if(appearance[k])appearance[k].value=design?.[k]||defaults[k];for(const k of Object.keys(partDefaults))partState[k]=design?.[k]||partDefaults[k];refreshPartButtons();renderWorkshop()}
function readFields(){return {...Object.fromEntries(ids.map(k=>[k,fields[k].value])),...Object.fromEntries(appearanceIds.map(k=>[k,appearance[k]?.value||defaults[k]])),...partState,hiddenWorkshopParts:[...hiddenWorkshopParts]}}
$('studioPreset')?.addEventListener('change',()=>{const p=presets[$('studioPreset').value];if(!p)return;applyFields({...base[character.value],...p});say('Preset loaded. Adjust any part, then preview or save.');});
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
character?.addEventListener('change',async()=>{const id=character.value;say('Loading '+id.toUpperCase()+' private draft…');const draft=await loadDraftCloud(id);if(character.value!==id)return;applyFields(draft||window.COPPER9_DESIGNS?.[id]||base[id]);say(draft?id.toUpperCase()+' private cloud draft restored.':id.toUpperCase()+' published/default colors loaded.');});
$('studioPreview')?.addEventListener('click',()=>{window.COPPER9_DESIGNS={...(window.COPPER9_DESIGNS||{}),[character.value]:readFields()};window.dispatchEvent(new CustomEvent('copper9:designs-updated'));say('Preview applied in this browser. Save it to keep the draft.')});
$('studioSave')?.addEventListener('click',()=>save(false));
$('studioPublish')?.addEventListener('click',()=>save(true));
for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=true;

/* Real part-by-part workshop preview. This is a separate rotatable Three.js model,
   so editing a draft never changes the live game until it is published. */
const partDefaults={bodyShape:'standard',headShape:'round',hairPart:'tufts',facePart:'glow',outfitPart:'jacket',accessoryPart:'headphones',earPart:'antenna',tailPart:'none',wingPart:'none',emblemPart:'core',handPart:'claws',legPart:'standard',expressionPart:'neutral'};
// Put the requested external parts first so they are immediately visible in the mobile editor.
const partChoices={
 bodyShape:[['slim','Slim'],['standard','Standard'],['heavy','Heavy']],
 headShape:[['round','Round'],['visor','Visor'],['helmet','Helmet']],
 hairPart:[['none','No hair'],['tufts','Tufts'],['long','Long'],['spikes','Spikes']],
 facePart:[['glow','Glow eyes'],['wide','Wide eyes'],['mono','Mono visor']],
 outfitPart:[['standard','Standard'],['jacket','Jacket'],['armor','Armor'],['robe','Robe']],
 accessoryPart:[['none','None'],['headphones','Headphones'],['crown','Crown'],['antenna','Antenna']],
 earPart:[['none','No ears'],['antenna','Antenna'],['pointed','Pointed'],['round','Round']],
 tailPart:[['none','No tail'],['cable','Cable'],['spike','Spiked tail'],['fluffy','Fluffy'],['disassembly','Murder Drone stinger'],['zombie','Zombie Drone tendril']],
 wingPart:[['none','No wings'],['small','Small'],['standard','Standard'],['large','Large'],['disassembly','Murder Drone wings'],['zombie','Zombie Drone wings']],
 emblemPart:[['none','No emblem'],['core','Core'],['star','Star'],['heart','Heart'],['skull','Skull']],
 handPart:[['normal','Hands'],['claws','Claws'],['paws','Paws']],
 legPart:[['standard','Standard'],['digitigrade','Digitigrade'],['boots','Boots']],
 expressionPart:[['neutral','Neutral'],['happy','Happy'],['angry','Angry'],['surprised','Surprised']]
};
const partLabels={wingPart:'WINGS',tailPart:'TAIL',accessoryPart:'ACCESSORIES',earPart:'EARS / ANTENNA',hairPart:'HAIR',outfitPart:'OUTFIT',headShape:'HEAD / HELMET',facePart:'FACE',bodyShape:'BODY SHAPE',emblemPart:'CHEST EMBLEM',handPart:'HANDS',legPart:'LEGS / FEET',expressionPart:'EXPRESSION'};
const partState={...partDefaults};
let workshopScene=null,workshopCamera=null,workshopRenderer=null,workshopModel=null,workshopYaw=-.35,workshopPartCounter=0,selectedWorkshopPart=null,hiddenWorkshopParts=new Set(),workshopPointerStart=null;
function setupRemovalControls(){
 if($('studioRemovalControls'))return;const root=$('studioPartControls');if(!root)return;
 const panel=document.createElement('div');panel.id='studioRemovalControls';panel.className='studio-part-group';
 const title=document.createElement('span');title.className='studio-part-title';title.textContent='REMOVE INDIVIDUAL DETAILS';
 const hint=document.createElement('p');hint.textContent='Tap a detail on the 3D character to select it, then remove it. Drag to rotate. Use RESTORE if you change your mind.';
 const selected=document.createElement('div');selected.id='studioSelectedPart';selected.textContent='Nothing selected';
 const remove=document.createElement('button');remove.type='button';remove.id='studioRemoveSelected';remove.className='studio-part-choice';remove.textContent='REMOVE SELECTED PART';remove.disabled=true;
 const restore=document.createElement('button');restore.type='button';restore.id='studioRestoreParts';restore.className='studio-part-choice';restore.textContent='RESTORE ALL REMOVED PARTS';
 remove.addEventListener('click',()=>{if(selectedWorkshopPart===null)return;hiddenWorkshopParts.add(selectedWorkshopPart);selectedWorkshopPart=null;renderWorkshop();updateRemovalControls();say('Selected detail removed. Save your draft to keep this change.')});
 restore.addEventListener('click',()=>{hiddenWorkshopParts.clear();selectedWorkshopPart=null;renderWorkshop();updateRemovalControls();say('All removed details restored. Save your draft to keep this change.')});
 panel.append(title,hint,selected,remove,restore);root.parentNode.insertBefore(panel,root);
}
function updateRemovalControls(){setupRemovalControls();const selected=$('studioSelectedPart'),remove=$('studioRemoveSelected'),restore=$('studioRestoreParts');if(selected)selected.textContent=selectedWorkshopPart===null?'Nothing selected':'Selected: Part '+selectedWorkshopPart;if(remove)remove.disabled=selectedWorkshopPart===null;if(restore)restore.disabled=hiddenWorkshopParts.size===0}
function refreshPartButtons(){
 const root=$('studioPartControls');if(!root)return;root.innerHTML='';
 for(const key of ['wingPart','tailPart','accessoryPart','earPart','hairPart','outfitPart','headShape','facePart','bodyShape','emblemPart','handPart','legPart','expressionPart']){const choices=partChoices[key];
  const group=document.createElement('div');group.className='studio-part-group';
  const title=document.createElement('span');title.className='studio-part-title';title.textContent=partLabels[key];group.appendChild(title);
  const options=document.createElement('div');options.className='studio-part-options';
  for(const [value,label] of choices){const b=document.createElement('button');b.type='button';b.className='studio-part-choice'+(partState[key]===value?' selected':'');b.textContent=label;b.setAttribute('aria-pressed',String(partState[key]===value));b.addEventListener('click',()=>{partState[key]=value;refreshPartButtons();renderWorkshop()});options.appendChild(b)}
  group.appendChild(options);root.appendChild(group);
 }
}
function workshopMat(color,metalness=.35,roughness=.42){return new THREE.MeshStandardMaterial({color,metalness,roughness})}
function workshopMesh(parent,geo,mat,pos,scale){const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(scale)m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;m.userData.workshopPartId=workshopPartCounter++;m.visible=!hiddenWorkshopParts.has(m.userData.workshopPartId);parent.add(m);return m}
function setupWorkshop(){
 const canvas=$('studio3dPreview');if(!canvas||workshopRenderer)return;
 workshopScene=new THREE.Scene();workshopScene.background=new THREE.Color('#0b1725');
 workshopCamera=new THREE.PerspectiveCamera(34,1,.1,100);workshopCamera.position.set(4.4,3.2,7.2);workshopCamera.lookAt(0,1.45,0);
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
 const torsoScale=d.bodyShape==='slim'?[.62,.76,.42]:d.bodyShape==='heavy'?[.95,.88,.58]:[.76,.82,.48];
 workshopMesh(model,new THREE.BoxGeometry(1,1,1),body,[0,1.15,0],torsoScale);
 workshopMesh(model,new THREE.BoxGeometry(.22,.18,.5),trim,[0,1.65,.02]);
 for(const x of [-.23,.23]){workshopMesh(model,new THREE.CylinderGeometry(.105,.12,.78,10),body,[x*.0,.55,0],[1,1,1]);workshopMesh(model,new THREE.BoxGeometry(.16,.72,.17),trim,[x*2,.5,.02]);}
 for(const x of [-.53,.53]){workshopMesh(model,new THREE.CylinderGeometry(.105,.13,.78,10),body,[x,1.16,0],[1,1,1]);workshopMesh(model,new THREE.SphereGeometry(.14,12,10),trim,[x,1.55,0]);}
 if(d.outfitPart==='jacket'){workshopMesh(model,new THREE.BoxGeometry(.84,.7,.56),trim,[0,1.18,.02]);workshopMesh(model,new THREE.BoxGeometry(.1,.58,.06),accent,[0,1.18,.31])}
 if(d.outfitPart==='armor'){workshopMesh(model,new THREE.BoxGeometry(.9,.78,.6),trim,[0,1.18,.02]);for(const x of [-.34,.34])workshopMesh(model,new THREE.BoxGeometry(.18,.52,.12),accent,[x,1.18,.34])}
 if(d.outfitPart==='robe'){workshopMesh(model,new THREE.CylinderGeometry(.35,.62,.95,8),trim,[0,1.12,0]);workshopMesh(model,new THREE.BoxGeometry(.12,.72,.05),accent,[0,1.18,.53])}
 const headGeo=d.headShape==='helmet'?new THREE.BoxGeometry(.86,.78,.72):d.headShape==='visor'?new THREE.SphereGeometry(.48,20,16):new THREE.SphereGeometry(.48,20,16);
 workshopMesh(model,headGeo,head,[0,2.05,0],d.headShape==='visor'?[1.12,.86,.92]:[1,1,1]);
 if(d.facePart==='mono'){workshopMesh(model,new THREE.BoxGeometry(.65,.19,.09),eye,[0,2.08,.43])}
 else {const eyeScale=d.facePart==='wide'?[.18,.15,.08]:[.14,.11,.08];for(const x of [-.19,.19])workshopMesh(model,new THREE.SphereGeometry(1,12,10),eye,[x,2.08,.42],eyeScale)}
 if(d.hairPart==='tufts'||d.hairPart==='spikes'){for(const x of [-.25,0,.25])workshopMesh(model,new THREE.ConeGeometry(.17,.42,5),accent,[x,2.52,-.02],[1,1,1])}
 if(d.hairPart==='long'){for(const x of [-.38,.38])workshopMesh(model,new THREE.ConeGeometry(.16,.86,6),accent,[x,2.15,-.18],[1,1,1])}
 if(d.hairPart==='tufts')workshopMesh(model,new THREE.SphereGeometry(.4,12,10),accent,[0,2.43,-.08],[1,.28,.9]);
 if(d.accessoryPart==='headphones'){for(const x of [-.49,.49])workshopMesh(model,new THREE.CylinderGeometry(.13,.13,.12,12),accent,[x,2.03,0],[1,1,1]);const arc=workshopMesh(model,new THREE.TorusGeometry(.49,.045,8,24,Math.PI),accent,[0,2.16,0]);arc.rotation.z=Math.PI}
 if(d.accessoryPart==='crown'){for(let i=-1;i<=1;i++)workshopMesh(model,new THREE.ConeGeometry(.09,.3,5),accent,[i*.22,2.65,0])}

 if(d.earPart==='antenna'){for(const x of [-.3,.3])workshopMesh(model,new THREE.ConeGeometry(.07,.48,8),accent,[x,2.62,-.02])}
 if(d.earPart==='pointed'){for(const x of [-.53,.53])workshopMesh(model,new THREE.ConeGeometry(.17,.55,8),head,[x,2.37,0],[1,1,1])}
 if(d.earPart==='round'){for(const x of [-.53,.53])workshopMesh(model,new THREE.SphereGeometry(.2,12,10),head,[x,2.1,0])}
  if(d.tailPart!=='none'){
   const zombie=d.tailPart==='zombie';
   const points=zombie?[new THREE.Vector3(0,1.18,-.25),new THREE.Vector3(-.18,.98,-.58),new THREE.Vector3(-.42,.78,-.88),new THREE.Vector3(-.3,.5,-1.16)]:[new THREE.Vector3(0,1.2,-.28),new THREE.Vector3(.15,.95,-.65),new THREE.Vector3(.34,.72,-.95),new THREE.Vector3(.28,.48,-1.18)];
   const curve=new THREE.CatmullRomCurve3(points);
   workshopMesh(model,new THREE.TubeGeometry(curve,22,d.tailPart==='spike'?.065:zombie?.075:.045,8,false),zombie?accent:trim,[0,0,0]);
   if(d.tailPart==='spike')workshopMesh(model,new THREE.ConeGeometry(.14,.34,6),accent,[.28,.28,-1.18]);
   if(d.tailPart==='fluffy')workshopMesh(model,new THREE.SphereGeometry(.2,12,10),accent,[.28,.48,-1.18]);
   if(d.tailPart==='disassembly'){
    workshopMesh(model,new THREE.CylinderGeometry(.105,.085,.3,10),trim,[.28,.34,-1.22]);
    workshopMesh(model,new THREE.CylinderGeometry(.075,.105,.08,10),accent,[.28,.17,-1.22]);
    workshopMesh(model,new THREE.ConeGeometry(.055,.2,10),workshopMat('#cbd5df',.8,.2),[.28,.03,-1.22]);
   }
   if(zombie){
    workshopMesh(model,new THREE.SphereGeometry(.16,10,8),accent,[-.3,.5,-1.16]);
    for(let i=-1;i<=1;i++)workshopMesh(model,new THREE.ConeGeometry(.055,.2,6),accent,[-.3+i*.1,.37,-1.2]);
   }
  }
  if(d.wingPart==='disassembly'){
   for(const side of [-1,1]){
    const wing=workshopMesh(model,new THREE.BoxGeometry(.82,.16,.12),workshopMat('#343b48',.8,.28),[side*.83,1.62,-.24]);wing.rotation.z=side*-.48;
    const outer=workshopMesh(model,new THREE.ConeGeometry(.19,.52,4),workshopMat('#202632',.85,.22),[side*1.19,1.93,-.24]);outer.rotation.z=side*-.78;
    for(let n=0;n<3;n++){const blade=workshopMesh(model,new THREE.BoxGeometry(.34,.075,.08),workshopMat('#596575',.8,.24),[side*(.67+n*.2),1.38-n*.16,-.3]);blade.rotation.z=side*-.42}
    workshopMesh(model,new THREE.BoxGeometry(.52,.045,.035),workshopMat('#f3d34a',.55,.3),[side*.86,1.68,-.16]).rotation.z=side*-.48;
   }
  }else if(d.wingPart==='zombie'){
   for(const side of [-1,1]){
    const membrane=workshopMesh(model,new THREE.BoxGeometry(.78,.48,.055),workshopMat('#394b45',.15,.85),[side*.82,1.55,-.24]);membrane.rotation.z=side*-.38;
    for(let n=0;n<4;n++){const tear=workshopMesh(model,new THREE.ConeGeometry(.095,.38,4),workshopMat('#263b35',.1,.9),[side*(.55+n*.2),1.22-(n%2)*.12,-.25]);tear.rotation.z=side*(Math.PI+.15)}
    const vein=workshopMesh(model,new THREE.BoxGeometry(.58,.035,.04),workshopMat('#86a66d',.1,.8),[side*.83,1.58,-.17]);vein.rotation.z=side*-.38;
   }
  }else if(d.wingPart!=='none'){
   const w=d.wingPart==='small'?.34:d.wingPart==='large'?.78:.55;
   for(const x of [-1,1])workshopMesh(model,new THREE.BoxGeometry(w,.62,.12),trim,[x*(.48+w/2),1.45,-.2],[1,1,1]);
  }
 if(d.emblemPart!=='none'){const geo=d.emblemPart==='heart'?new THREE.SphereGeometry(.13,12,10):d.emblemPart==='star'?new THREE.OctahedronGeometry(.16):new THREE.CylinderGeometry(.13,.13,.055, d.emblemPart==='skull'?8:12);workshopMesh(model,geo,accent,[0,1.18,.33],d.emblemPart==='core'?[1,1,.35]:[1,1,.5])}
 if(d.handPart!=='normal'){for(const x of [-.53,.53])workshopMesh(model,d.handPart==='paws'?new THREE.SphereGeometry(.17,12,10):new THREE.ConeGeometry(.13,.22,5),accent,[x,1.54,.02])}
 if(d.legPart==='boots'){for(const x of [-.23,.23])workshopMesh(model,new THREE.BoxGeometry(.24,.22,.34),trim,[x,.12,.12])}
 if(d.legPart==='digitigrade'){for(const x of [-.23,.23])workshopMesh(model,new THREE.ConeGeometry(.11,.3,8),trim,[x,.35,-.13])}
 if(d.expressionPart==='happy')workshopMesh(model,new THREE.TorusGeometry(.11,.025,6,14,Math.PI),accent,[0,1.91,.43],[1,1,1]);
 if(d.expressionPart==='angry'){for(const x of [-.19,.19])workshopMesh(model,new THREE.BoxGeometry(.2,.045,.06),accent,[x,2.22,.44],[1,1,1])}
 if(d.expressionPart==='surprised')workshopMesh(model,new THREE.SphereGeometry(.09,10,8),accent,[0,1.88,.44]);
 model.rotation.y=workshopYaw;updateRemovalControls();
}
for(const key of ids){fields[key]?.addEventListener('input',renderWorkshop)}
for(const key of appearanceIds){appearance[key]?.addEventListener('change',renderWorkshop)}
refreshPartButtons();setupRemovalControls();setupWorkshop();

const initialId=character?.value||'worker';applyFields(base[initialId]);
await loadPublished();
await checkAdmin();
if(isAdmin&&character){const id=character.value;const draft=await loadDraftCloud(id);if(draft&&character.value===id){applyFields(draft);say(id.toUpperCase()+' private cloud draft restored.');}}
