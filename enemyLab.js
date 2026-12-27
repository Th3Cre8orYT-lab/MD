import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
export function createEnemyLab({THREE,renderer,home,loadEnemyModel}){
 const IDS=[['crawler','Crawler'],['sentry','Sentry'],['brute','Brute'],['boss','Boss'],['eldritch-j','Eldritch J (Boss)'],['solver-stalker','Solver Stalker (Boss)'],['forgotten-worker','Forgotten Worker (Boss)']];
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x090f19);
 const camera=new THREE.PerspectiveCamera(42,1,.1,100);
 scene.add(new THREE.HemisphereLight(0xdff4ff,0x30394c,2.2));
 const key=new THREE.DirectionalLight(0xffffff,2.6);key.position.set(-5,8,7);scene.add(key);
 const rim=new THREE.PointLight(0xff334f,20,18);rim.position.set(4,3,-3);scene.add(rim);
 const floor=new THREE.Mesh(new THREE.CircleGeometry(5,64),new THREE.MeshStandardMaterial({color:0x171d2b,metalness:.3,roughness:.75}));floor.rotation.x=-Math.PI/2;floor.position.y=-1.2;scene.add(floor);
 const ui=document.createElement('div');ui.id='enemyAnimationViewer';ui.style.cssText='position:fixed;inset:0;z-index:100002;display:none;touch-action:none;background:radial-gradient(ellipse at 50% 35%,#241923,#080c15 72%);color:#eef4ff;font:600 13px system-ui,sans-serif';
 const header=document.createElement('div');header.style.cssText='position:absolute;top:0;left:0;right:0;padding:12px;background:#080d19dd;display:flex;gap:8px;align-items:center;justify-content:space-between';
 const heading=document.createElement('b');heading.textContent='ENEMY ANIMATION VIEWER';heading.style.color='#ffb9c4';
 const close=document.createElement('button');close.textContent='CLOSE ✕';
 const controls=document.createElement('div');controls.style.cssText='position:absolute;left:0;right:0;bottom:0;max-height:44vh;overflow:auto;padding:10px;background:#080d19ee;display:flex;flex-wrap:wrap;gap:7px;justify-content:center;align-items:center';
 const info=document.createElement('div');info.style.cssText='width:100%;text-align:center;color:#f1bdc6;padding:4px';
 const enemySelect=document.createElement('select'),clipSelect=document.createElement('select');
 for(const [id,name] of IDS){const o=document.createElement('option');o.value=id;o.textContent=name;enemySelect.append(o)}
 for(const el of [enemySelect,clipSelect])el.style.cssText='max-width:100%;min-width:180px;padding:10px;border-radius:8px;background:#18243a;color:white;border:1px solid #a34c5c;font:inherit';
 clipSelect.disabled=true;controls.append(info,enemySelect,clipSelect);header.append(heading,close);ui.append(header,controls);document.body.append(ui);
 const btn=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:10px 12px;border:1px solid #81505c;border-radius:8px;background:#211b29;color:white;font:inherit';b.onclick=fn;controls.append(b);return b};
 let active=false,root=null,mixer=null,actions=[],action=null,mode='idle',paused=false,time=0,yaw=0,pitch=.16,zoom=1,token=0;
 const name=()=>IDS.find(x=>x[0]===enemySelect.value)?.[1]||enemySelect.value;
 function sample(){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:0x252b36,metalness:.75,roughness:.3}),r=new THREE.MeshStandardMaterial({color:0x8d2035,emissive:0x6f1026,emissiveIntensity:1.6});const b=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,5,10),m);b.rotation.z=Math.PI/2;g.add(b);const h=new THREE.Mesh(new THREE.SphereGeometry(.48,16,12),m);h.position.set(0,.35,.85);g.add(h);for(const x of [-.2,.2]){const e=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),r);e.position.set(x,.42,1.25);g.add(e)}for(let i=0;i<4;i++){const l=new THREE.Mesh(new THREE.CylinderGeometry(.06,.09,.8,8),m);l.position.set(i%2?.42:-.42,-.42,(i-1.5)*.42);l.rotation.z=i%2?-.5:.5;g.add(l)}return g}
 function fit(g){g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(g),s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()),k=3.25/(Math.max(s.x,s.y,s.z)||1);g.scale.setScalar(k);g.position.set(-c.x*k,-b.min.y*k,-c.z*k);g.traverse(o=>{if(o.isMesh)o.castShadow=true})}
 function play(i){if(!mixer||!actions.length)return;actions.forEach(a=>a.stop());action=actions[i];if(action){action.reset().fadeIn(.15).play();action.paused=paused;info.textContent=name()+' · '+(action.getClip().name||'Animation')}}
 async function choose(){const id=enemySelect.value,t=++token;if(root)scene.remove(root);root=null;mixer=null;actions=[];action=null;clipSelect.replaceChildren();clipSelect.disabled=true;info.textContent='LOADING '+name().toUpperCase()+'…';try{const gltf=await loadEnemyModel(id);if(!active||t!==token)return;root=gltf?.scene?cloneSkinned(gltf.scene):sample();fit(root);scene.add(root);if(gltf?.animations?.length){mixer=new THREE.AnimationMixer(root);actions=gltf.animations.map(c=>mixer.clipAction(c));gltf.animations.forEach((c,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=c.name||'Animation '+(i+1);clipSelect.append(o)});clipSelect.disabled=false;play(0);mode='clip'}else{mode='idle';info.textContent=name().toUpperCase()+(gltf?' · MODEL LOADED · NO EMBEDDED ANIMATIONS':' · NO PUBLISHED GLB — SAMPLE PREVIEW')}}catch(e){if(t!==token)return;root=sample();fit(root);scene.add(root);info.textContent='MODEL LOAD FAILED — SAMPLE PREVIEW: '+(e.message||e)}}
 enemySelect.onchange=choose;clipSelect.onchange=()=>play(Number(clipSelect.value));
 function setMode(v){mode=v;const i=actions.findIndex(a=>(a.getClip().name||'').toLowerCase().includes(v));if(i>=0){clipSelect.value=String(i);play(i)}else info.textContent=name().toUpperCase()+' · '+v.toUpperCase()+(paused?' · PAUSED':'')}
 btn('IDLE',()=>setMode('idle'));btn('WALK',()=>setMode('walk'));btn('ATTACK',()=>setMode('attack'));const pause=btn('PAUSE',()=>{paused=!paused;pause.textContent=paused?'PLAY':'PAUSE';if(action)action.paused=paused;info.textContent=name()+(paused?' · PAUSED':'')});btn('RESET VIEW',()=>{yaw=0;pitch=.16;zoom=1;place()});close.onclick=shut;
 function place(){camera.aspect=innerWidth/innerHeight;camera.position.set(Math.sin(yaw)*Math.cos(pitch)*7/zoom,1.2+Math.sin(pitch)*7/zoom,Math.cos(yaw)*Math.cos(pitch)*7/zoom);camera.lookAt(0,.65,0);camera.updateProjectionMatrix()}
 const touches=new Map();let spread=0;const gap=()=>{const a=[...touches.values()];return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
 ui.addEventListener('pointerdown',e=>{if(controls.contains(e.target)||header.contains(e.target))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)spread=gap()});
 ui.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(touches.size===2){const n=gap();if(spread&&n)zoom=THREE.MathUtils.clamp(zoom*n/spread,.5,2.4);spread=n}else{yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch+dy*.006,-.8,1)}place()});
 for(const ev of ['pointerup','pointercancel','pointerleave'])ui.addEventListener(ev,e=>touches.delete(e.pointerId));
 ui.addEventListener('wheel',e=>{e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*(e.deltaY>0?.9:1.1),.5,2.4);place()},{passive:false});
 function open(){if(active)return;active=true;yaw=0;pitch=.16;zoom=1;ui.style.display='block';ui.prepend(renderer.domElement);place();choose()}
 function shut(){if(!active)return;active=false;token++;touches.clear();if(root)scene.remove(root);root=null;mixer=null;actions=[];ui.style.display='none';home.append(renderer.domElement)}
 addEventListener('resize',()=>{if(active)place()});
 return {open,close:shut,get active(){return active},frame(dt){if(!paused){time+=dt;if(mixer)mixer.update(dt);else if(root){root.rotation.y=Math.sin(time*.55)*.08;if(mode==='walk')root.position.y=Math.abs(Math.sin(time*7))*.09;else if(mode==='attack'){root.rotation.x=Math.sin(time*9)*.2;root.position.z=Math.sin(time*9)*.1}else{root.position.y=0;root.rotation.x=Math.sin(time*1.2)*.025}}}renderer.render(scene,camera)}};
}
