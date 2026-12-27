// Animation floor: every character and weapon on one baseplate. The menu button is only shown to the Studio Owner.
export function createLab({THREE,renderer,home,assets,makeDrone,applySkin,animateDrone,playCloudAnimation,animateCloud,SKINS,WEAPON_SHOP}){
 const ids=Object.keys(SKINS);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x0d1420);
 const camera=new THREE.PerspectiveCamera(40,1,.1,200);
 scene.add(new THREE.HemisphereLight(0xdff3ff,0x3a4658,2.2));
 const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(-6,12,9);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
 Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10});scene.add(sun);
 const plate=new THREE.Mesh(new THREE.BoxGeometry(14,.2,14),new THREE.MeshStandardMaterial({color:0x56616f,roughness:.9}));
 plate.position.y=-.1;plate.receiveShadow=true;scene.add(plate);
 const grid=new THREE.GridHelper(14,14,0x9fb4c8,0x728498);grid.position.y=.005;scene.add(grid);

 const label=text=>{
  const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');
  x.fillStyle='rgba(6,10,18,.8)';x.fillRect(0,0,256,64);x.fillStyle='#fff';x.font='bold 30px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,128,33,244);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map,depthTest:false}));s.scale.set(1.2,.3,1);return s;
 };

 const ui=document.createElement('div');ui.id='animLab';
 ui.style.cssText='position:fixed;inset:0;z-index:100000;display:none;touch-action:none;background:#0d1420';
 const bar=document.createElement('div');
 bar.style.cssText='position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:8px;background:rgba(6,10,18,.85);font:600 13px sans-serif;color:#fff';
 const info=document.createElement('div');info.style.cssText='width:100%;text-align:center;opacity:.85';
 bar.append(info);ui.append(bar);document.body.append(ui);
 const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='padding:10px 12px;border:1px solid #5d7590;border-radius:8px;background:#182334;color:#fff;font:inherit';b.onclick=fn;bar.append(b);return b};

 let cast=[],active=false,mode='auto',speed=1,paused=false,time=0,weaponSlot=0,focus=-1,turn=0,yaw=0,pitch=.75,zoom=1,playing='idle',nextAttack=0;
 const CYCLE=[['idle',3],['walk',5],['attack',4]];
 const stateNow=()=>{if(mode!=='auto')return mode;let t=time%12;for(const [name,len] of CYCLE){if(t<len)return name;t-=len}return 'idle'};

 function dress(){
  for(const c of cast)applySkin(c.id,false,c.drone,(WEAPON_SHOP[c.id][weaponSlot]||WEAPON_SHOP[c.id][0]).id);
 }
 function layout(){
  const perRow=innerWidth>innerHeight?4:3,rows=perRow===4?[4,4]:[3,2,3];
  let i=0;rows.forEach((count,r)=>{for(let k=0;k<count&&i<cast.length;k++,i++){
   const c=cast[i];c.drone.position.set((k-(count-1)/2)*(perRow===4?2.1:1.9),0,(r-(rows.length-1)/2)*(perRow===4?3.8:3.6));
   c.tag.position.set(c.drone.position.x,2.9,c.drone.position.z);
  }});
 }
 function place(){
  const w=innerWidth,h=innerHeight;camera.aspect=w/h;
  // Shift the picture up so the buttons don't cover the front row.
  camera.setViewOffset(w,h,0,bar.offsetHeight/2,w,h);
  const half=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),free=Math.max(.35,1-bar.offsetHeight/h);
  const target=new THREE.Vector3(0,1.2,0);let width=8.4,height=6;
  if(focus>=0){const p=cast[focus].drone.position;target.set(p.x,1.35,p.z);width=2.6;height=3.3}
  else if(innerWidth<=innerHeight)width=7.2;
  const dist=Math.max(width/(2*half*camera.aspect),height/(2*half*free))*zoom+1;
  camera.position.set(target.x+Math.sin(yaw)*Math.cos(pitch)*dist,target.y+Math.sin(pitch)*dist,target.z+Math.cos(yaw)*Math.cos(pitch)*dist);
  camera.lookAt(target);camera.updateProjectionMatrix();
  // Only the chosen character shows while looking closely.
  cast.forEach((c,i)=>{c.drone.visible=c.tag.visible=focus<0||focus===i});
 }
 function status(){
  const who=focus<0?'ALL':SKINS[cast[focus].id].name;
  info.textContent=`${mode==='auto'?'AUTO: ':''}${playing.toUpperCase()} · ${speed}×${paused?' · PAUSED':''} · WEAPON ${weaponSlot+1} · ${who}`;
 }
 function advance(dt){
  time+=dt;const state=stateNow();
  if(state!==playing){playing=state;nextAttack=time}
  const strike=state==='attack'&&time>=nextAttack;if(strike)nextAttack=time+1;
  for(const c of cast){
   const u=c.drone.userData;
   if(u.cloudCharacter){
    if(strike)u.attackTimer=.42;u.attackTimer=Math.max(0,u.attackTimer-dt);u.cloudMixer?.update(dt);
    playCloudAnimation(u,u.attackTimer>0?'attack':state==='walk'?'walk':'idle');
    if(!Object.keys(u.cloudActions||{}).length)animateCloud(u,time,state==='walk'?1:0);
   }
   else if(u.custom){assets.setState(c.drone,state==='walk'?'walk':'idle');if(strike)assets.setState(c.drone,'attack')}
   else{if(strike)u.attackTimer=.34;animateDrone(c.drone,time,state==='walk'?1:0,dt)}
  }
  assets.update(dt);
  status();
 }

 for(const [text,value] of [['AUTO','auto'],['IDLE','idle'],['WALK','walk'],['ATTACK','attack']])button(text,()=>{mode=value;if(paused)advance(0);status()});
 const pause=button('PAUSE',()=>{paused=!paused;pause.textContent=paused?'PLAY':'PAUSE';status()});
 button('STEP ▶',()=>{if(!paused)pause.click();advance(1/30)});
 button('SPEED',()=>{const list=[1,.5,.25,2];speed=list[(list.indexOf(speed)+1)%list.length];status()});
 button('TURN',()=>{turn=(turn+Math.PI/4)%(Math.PI*2);cast.forEach(c=>c.drone.rotation.y=turn)});
 button('WEAPON',()=>{weaponSlot=(weaponSlot+1)%3;dress();place();status()});
 button('NEXT ▸',()=>{focus=focus+1>=cast.length?-1:focus+1;zoom=1;place();status()});
 button('CLOSE ✕',()=>close());

 // One finger (or mouse) looks around; two fingers or the wheel zoom.
 const touches=new Map();let spread=0;
 const gap=()=>{const [a,b]=[...touches.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
 const setZoom=z=>{zoom=THREE.MathUtils.clamp(z,.4,2);place()};
 ui.addEventListener('pointerdown',e=>{if(bar.contains(e.target))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)spread=gap()});
 ui.addEventListener('pointermove',e=>{
  const p=touches.get(e.pointerId);if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(touches.size===2){const now=gap();if(spread&&now)setZoom(zoom*spread/now);spread=now;return}
  yaw-=dx*.008;pitch=THREE.MathUtils.clamp(pitch+dy*.006,.02,1.4);place();
 });
 for(const ev of ['pointerup','pointercancel','pointerleave'])ui.addEventListener(ev,e=>touches.delete(e.pointerId));
 ui.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*(e.deltaY>0?1.1:.9))},{passive:false});
 addEventListener('resize',()=>{if(active){layout();place()}});
 addEventListener('copper9:designs-updated',()=>{if(active)dress()});

 function open(){
  if(active)return;active=true;
  cast=ids.map(id=>{const drone=makeDrone('worker',SKINS[id].body),tag=label(SKINS[id].name.replace('Serial Designation ',''));scene.add(drone,tag);return {id,drone,tag}});
  focus=-1;turn=0;yaw=0;pitch=.75;zoom=1;time=0;playing='idle';
  ui.style.display='block';ui.prepend(renderer.domElement);
  dress();layout();status();place();
 }
 function close(){
  if(!active)return;active=false;touches.clear();
  for(const c of cast){assets.detach(c.drone);scene.remove(c.drone,c.tag);c.tag.material.map.dispose();c.tag.material.dispose()}
  cast=[];ui.style.display='none';home.append(renderer.domElement);
 }
 return {open,close,scene,camera,get active(){return active},frame(dt){if(!paused)advance(dt*speed);renderer.render(scene,camera)}};
}
