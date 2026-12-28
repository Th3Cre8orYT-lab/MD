export function createEnemyLab({THREE,renderer,home,makeEnemy,animateEnemy,attachCloudEnemy}){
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
 const enemySelect=document.createElement('select');
 for(const [id,name] of IDS){const o=document.createElement('option');o.value=id;o.textContent=name;enemySelect.append(o)}
 for(const el of [enemySelect])el.style.cssText='max-width:100%;min-width:180px;padding:10px;border-radius:8px;background:#18243a;color:white;border:1px solid #a34c5c;font:inherit';
 controls.append(info,enemySelect);header.append(heading,close);ui.append(header,controls);document.body.append(ui);
 const btn=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:10px 12px;border:1px solid #81505c;border-radius:8px;background:#211b29;color:white;font:inherit';b.onclick=fn;controls.append(b);return b};
 let active=false,root=null,mode='idle',paused=false,time=0,yaw=0,pitch=.16,zoom=1,token=0;
 const name=()=>IDS.find(x=>x[0]===enemySelect.value)?.[1]||enemySelect.value;
 let attackAt=0;
 function fit(g){g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(g),s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()),k=3.25/(Math.max(s.x,s.y,s.z)||1);g.scale.setScalar(k);g.position.set(-c.x*k,-b.min.y*k,-c.z*k);g.traverse(o=>{if(o.isMesh)o.castShadow=true})}
 // The viewer shows the same enemy the mission does, uploaded model and all.
 async function choose(){const id=enemySelect.value,t=++token;if(root)scene.remove(root);root=null;info.textContent='LOADING '+name().toUpperCase()+'…';const g=makeEnemy(id);fit(g);scene.add(g);let note='GAME MODEL';try{await attachCloudEnemy(g,id);if(g.userData.cloudEnemyModel)note='UPLOADED MODEL'}catch(e){note='UPLOAD FAILED, SHOWING GAME MODEL'}if(!active||t!==token){scene.remove(g);return}root=g;if(g.userData.cloudEnemyModel){const size=new THREE.Box3().setFromObject(g.userData.cloudEnemyModel).getSize(new THREE.Vector3());g.scale.multiplyScalar(3.1/(Math.max(size.x,size.y,size.z)||1));g.position.set(0,0,0)}info.textContent=name().toUpperCase()+' · '+note}
 enemySelect.onchange=choose;
 function setMode(v){mode=v;attackAt=time;info.textContent=name().toUpperCase()+' · '+v.toUpperCase()}
 btn('IDLE',()=>setMode('idle'));btn('WALK',()=>setMode('walk'));btn('ATTACK',()=>setMode('attack'));const pause=btn('PAUSE',()=>{paused=!paused;pause.textContent=paused?'PLAY':'PAUSE';info.textContent=name()+(paused?' · PAUSED':'')});btn('RESET VIEW',()=>{yaw=0;pitch=.16;zoom=1;place()});close.onclick=shut;
 function place(){camera.aspect=innerWidth/innerHeight;const far=7*Math.max(1,1/camera.aspect)/zoom;camera.position.set(Math.sin(yaw)*Math.cos(pitch)*far,1.2+Math.sin(pitch)*far,Math.cos(yaw)*Math.cos(pitch)*far);camera.lookAt(0,.65,0);camera.updateProjectionMatrix()}
 const touches=new Map();let spread=0;const gap=()=>{const a=[...touches.values()];return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
 ui.addEventListener('pointerdown',e=>{if(controls.contains(e.target)||header.contains(e.target))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)spread=gap()});
 ui.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(touches.size===2){const n=gap();if(spread&&n)zoom=THREE.MathUtils.clamp(zoom*n/spread,.5,2.4);spread=n}else{yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch+dy*.006,-.8,1)}place()});
 for(const ev of ['pointerup','pointercancel','pointerleave'])ui.addEventListener(ev,e=>touches.delete(e.pointerId));
 ui.addEventListener('wheel',e=>{e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*(e.deltaY>0?.9:1.1),.5,2.4);place()},{passive:false});
 function open(){if(active)return;active=true;yaw=0;pitch=.16;zoom=1;ui.style.display='block';ui.prepend(renderer.domElement);place();choose()}
 function shut(){if(!active)return;active=false;token++;touches.clear();if(root)scene.remove(root);root=null;ui.style.display='none';home.append(renderer.domElement)}
 addEventListener('resize',()=>{if(active)place()});
 return {open,close:shut,get active(){return active},frame(dt){if(!paused){time+=dt;if(root){const u=root.userData,beat=(time-attackAt)%1.8;u.winding=mode==='attack'&&beat<.8;animateEnemy(root,time,mode==='walk'?1:0)}}renderer.render(scene,camera)}};
}
