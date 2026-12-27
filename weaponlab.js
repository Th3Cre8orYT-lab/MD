// Weapon-only animation floor. Displays shared published weapon GLBs with preview animation controls.
export function createWeaponLab({THREE,renderer,home,loadWeaponModel}){
 const IDS=[
  ['worker-blaster','Colony Blaster'],['worker-arc','Arc Carbine'],['worker-cryo','Cryo Cannon'],
  ['uzi-railgun','Uzi Railgun'],['uzi-scatter','Pulse Scattergun'],['uzi-void','Void Lance'],
  ['n-sword','Solver Sword'],['n-spear','Sentinel Spear'],['n-greatblade','Guardian Greatblade'],
  ['v-knife','Combat Knife'],['v-twins','Twin Daggers'],['v-claws','Executioner Claws'],
  ['j-sidearm','Precision Sidearm'],['j-burst','Corporate Burst Rifle'],['j-sniper','Longshot Rifle'],
  ['doll-dagger','Crimson Dagger'],['doll-scythe','Crimson Scythe'],['doll-orb','Solver Orb'],
  ['cyn-blade','Solver Blade'],['cyn-null','Null Scythe'],['cyn-core','Absolute Core'],
  ['tessa-white-blade','White Raygun'],['tessa-bow-pulse','Bowlight Pulse'],['tessa-null-edge','Null Edge']
 ];
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x0b1020);
 const camera=new THREE.PerspectiveCamera(42,1,.1,100);
 scene.add(new THREE.HemisphereLight(0xdff4ff,0x342b50,2.1));
 const key=new THREE.DirectionalLight(0xffffff,2.5);key.position.set(-5,8,7);scene.add(key);
 const rim=new THREE.PointLight(0x9d5cff,18,18);rim.position.set(4,3,-3);scene.add(rim);
 const floor=new THREE.Mesh(new THREE.CircleGeometry(5,64),new THREE.MeshStandardMaterial({color:0x171d2d,metalness:.35,roughness:.7}));
 floor.rotation.x=-Math.PI/2;floor.position.y=-1.25;scene.add(floor);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(2.25,.018,8,96),new THREE.MeshBasicMaterial({color:0x8655c9}));
 ring.rotation.x=Math.PI/2;ring.position.y=-1.22;scene.add(ring);
 const grid=new THREE.GridHelper(12,24,0x624b91,0x28354b);grid.position.y=-1.23;scene.add(grid);
 const ui=document.createElement('div');ui.id='weaponAnimationLab';
 ui.style.cssText='position:fixed;inset:0;z-index:100001;display:none;touch-action:none;background:radial-gradient(ellipse at 50% 35%,#1b2340,#080c16 72%);color:#eef4ff;font:600 13px system-ui,sans-serif';
 const header=document.createElement('div');header.style.cssText='position:absolute;top:0;left:0;right:0;padding:12px 14px;background:#080d19dd;border-bottom:1px solid #8f65d855;display:flex;gap:10px;align-items:center;justify-content:space-between';
 const heading=document.createElement('b');heading.textContent='WEAPON ANIMATION BAY';heading.style.cssText='letter-spacing:1.5px;color:#d5b6ff';
 const close=document.createElement('button');close.textContent='CLOSE ✕';
 const controls=document.createElement('div');controls.style.cssText='position:absolute;left:0;right:0;bottom:0;max-height:42vh;overflow:auto;padding:10px;background:#080d19ee;border-top:1px solid #8f65d855;display:flex;flex-wrap:wrap;gap:7px;justify-content:center';
 const info=document.createElement('div');info.style.cssText='width:100%;text-align:center;color:#c9b6ed;padding:2px 0 4px';
 const select=document.createElement('select');select.style.cssText='max-width:100%;min-width:210px;padding:10px;border-radius:8px;background:#18243a;color:#fff;border:1px solid #8464b6;font:inherit';
 for(const [id,name] of IDS){const o=document.createElement('option');o.value=id;o.textContent=name;select.append(o)}
 header.append(heading,close);controls.append(info,select);ui.append(header,controls);document.body.append(ui);
 const btn=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:10px 12px;border:1px solid #6f5b91;border-radius:8px;background:#1a2134;color:#fff;font:inherit';b.onclick=fn;controls.append(b);return b};
 let active=false,root=null,weaponGroup=null,weaponId=IDS[0][0],mode='idle',paused=false,time=0,yaw=0,pitch=.18,zoom=1,baseRotation=0,loadToken=0;
 function placeholder(){
  const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:0x292638,metalness:.7,roughness:.32}),vio=new THREE.MeshStandardMaterial({color:0x9d4cff,emissive:0x5b1ca8,emissiveIntensity:1.3});
  const add=(geo,m,pos)=>{const o=new THREE.Mesh(geo,m);o.position.set(...pos);o.castShadow=true;g.add(o)};
  add(new THREE.BoxGeometry(.52,.42,1.65),mat,[0,0,0]);add(new THREE.BoxGeometry(.12,.08,2.1),vio,[0,.22,.05]);add(new THREE.BoxGeometry(.3,.6,.32),mat,[0,-.42,-.28]);add(new THREE.BoxGeometry(.55,.2,.4),mat,[0,0,-1]);add(new THREE.BoxGeometry(.4,.16,.5),vio,[0,0,1.02]);return g;
 }
 function frameModel(g){
  g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
  const scale=3.1/(Math.max(size.x,size.y,size.z)||1);g.scale.setScalar(scale);g.position.set(-center.x*scale,-center.y*scale,-center.z*scale);g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
 }
 async function choose(id){
  weaponId=id;const token=++loadToken;if(weaponGroup){scene.remove(weaponGroup);weaponGroup=null}
  info.textContent='LOADING '+(IDS.find(x=>x[0]===id)?.[1]||id).toUpperCase()+'…';
  try{const gltf=await loadWeaponModel(id);if(!active||token!==loadToken)return;weaponGroup=new THREE.Group();root=weaponGroup;
   const model=gltf?.scene?.clone(true)||placeholder();frameModel(model);weaponGroup.add(model);scene.add(weaponGroup);
   info.textContent=(IDS.find(x=>x[0]===id)?.[1]||id).toUpperCase()+(gltf?' · SHARED GLB':' · PREVIEW PLACEHOLDER — PUBLISH A GLB TO SEE IT');
  }catch(e){if(token!==loadToken)return;weaponGroup=new THREE.Group();const model=placeholder();frameModel(model);weaponGroup.add(model);root=weaponGroup;scene.add(weaponGroup);info.textContent='MODEL LOAD FAILED: '+(e.message||e)}
 }
 select.onchange=()=>choose(select.value);
 function status(){const name=IDS.find(x=>x[0]===weaponId)?.[1]||weaponId;info.textContent=name.toUpperCase()+' · '+mode.toUpperCase()+(paused?' · PAUSED':'')+' · DRAG TO ORBIT / PINCH TO ZOOM'}
 function setMode(m){mode=m;status()}
 btn('IDLE',()=>setMode('idle'));btn('SWING',()=>setMode('swing'));btn('FIRE',()=>setMode('fire'));btn('SPIN',()=>setMode('spin'));
 const pause=btn('PAUSE',()=>{paused=!paused;pause.textContent=paused?'PLAY':'PAUSE';status()});
 btn('RESET',()=>{time=0;yaw=0;pitch=.18;zoom=1;if(weaponGroup)weaponGroup.rotation.set(0,0,0);place();status()});
 btn('NEXT WEAPON',()=>{const i=IDS.findIndex(x=>x[0]===weaponId);select.value=IDS[(i+1)%IDS.length][0];choose(select.value)});
 close.onclick=()=>shut();
 function place(){const w=innerWidth,h=innerHeight;camera.aspect=w/h;camera.position.set(Math.sin(yaw)*Math.cos(pitch)*7/zoom,1.3+Math.sin(pitch)*7/zoom,Math.cos(yaw)*Math.cos(pitch)*7/zoom);camera.lookAt(0,0,0);camera.updateProjectionMatrix()}
 const touches=new Map();let spread=0;const gap=()=>{const a=[...touches.values()];return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
 ui.addEventListener('pointerdown',e=>{if(controls.contains(e.target)||header.contains(e.target))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)spread=gap()});
 ui.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(touches.size===2){const n=gap();if(spread&&n)zoom=THREE.MathUtils.clamp(zoom*n/spread,.5,2.4);spread=n}else{yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch+dy*.006,-.8,1.0)}place()});
 for(const ev of ['pointerup','pointercancel','pointerleave'])ui.addEventListener(ev,e=>touches.delete(e.pointerId));
 ui.addEventListener('wheel',e=>{e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*(e.deltaY>0?.9:1.1),.5,2.4);place()},{passive:false});
 function open(){if(active)return;active=true;time=0;yaw=0;pitch=.18;zoom=1;ui.style.display='block';ui.prepend(renderer.domElement);place();choose(select.value)}
 function shut(){if(!active)return;active=false;loadToken++;touches.clear();if(weaponGroup){scene.remove(weaponGroup);weaponGroup=null}root=null;ui.style.display='none';home.append(renderer.domElement)}
 addEventListener('resize',()=>{if(active)place()});
 return {open,close:shut,get active(){return active},frame(dt){if(!paused){time+=dt;if(weaponGroup){const g=weaponGroup;g.rotation.set(0,0,0);g.rotation.y=yaw+(mode==='spin'?time*1.8:Math.sin(time*1.2)*.08);if(mode==='swing')g.rotation.x=Math.sin(time*7)*.75;if(mode==='fire'){g.position.z=Math.sin(time*12)*.12;g.rotation.x=Math.sin(time*12)*.08}else g.position.z=0;if(mode==='idle')g.rotation.x=Math.sin(time*1.1)*.035}}renderer.render(scene,camera)}};
}
