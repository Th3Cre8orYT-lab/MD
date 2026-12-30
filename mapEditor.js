// Owner-only map editor, opened from the pause menu. Move, resize, add and delete buildings and
// enemy spawns from above, then publish the layout so everyone gets it when they load the map.
export const LIMITS={edge:75,buildings:60,enemies:40};
const BUCKET='game-models',FOLDER='maps';
const slug=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const prefix=name=>'map-'+slug(name)+'--';
const TYPES=['crawler','sentry','brute'];
// Starting size [width, depth, height] of each shape that can be inserted.
const SHAPES={cube:[4,4,4],wall:[12,2,4],cylinder:[5,5,5],cone:[5,5,6],pyramid:[8,8,6],sphere:[5,5,5]};

const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const spot=p=>Array.isArray(p)&&num(p[0],-LIMITS.edge,LIMITS.edge)&&num(p[1],-LIMITS.edge,LIMITS.edge);
export function validLayout(l){
 return !!l&&Array.isArray(l.buildings)&&l.buildings.length<=LIMITS.buildings&&
  l.buildings.every(b=>spot(b)&&num(b[2],2,60)&&num(b[3],2,60)&&num(b[4],2,40)&&(b[5]===undefined||Object.hasOwn(SHAPES,b[5])))&&
  Array.isArray(l.enemies)&&l.enemies.length<=LIMITS.enemies&&l.enemies.every(e=>spot(e)&&TYPES.includes(e[2]))&&spot(l.boss);
}

// The newest published layout for a map, or null to use the built-in one.
export async function loadSharedLayout(client,mapName,minVersion=0){
 const task=(async()=>{
  const {data,error}=await client.storage.from(BUCKET).list(FOLDER,{limit:100,search:prefix(mapName),sortBy:{column:'name',order:'desc'}});
  if(error)throw error;
  const file=(data||[]).filter(f=>f.name?.startsWith(prefix(mapName))).sort((a,b)=>b.name.localeCompare(a.name))[0];
  if(!file)return null;
  const response=await fetch(client.storage.from(BUCKET).getPublicUrl(FOLDER+'/'+file.name).data.publicUrl,{cache:'no-store'});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const layout=await response.json();
  return validLayout(layout)&&(layout.v||1)>=minVersion?layout:null;
 })();
 // A slow or offline service must not stop the game from starting.
 try{return await Promise.race([task,new Promise((_,no)=>setTimeout(()=>no(new Error('timed out')),4000))])}
 catch(e){console.warn('Shared map unavailable; using the built-in layout.',e);return null}
}

async function publishLayout(client,mapName,layout){
 const {data:{user},error:authError}=await client.auth.getUser();
 if(authError||!user)throw new Error('Sign in with your owner account on the main menu first.');
 const {data,error}=await client.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('This account is not a Studio Admin.');
 const path=FOLDER+'/'+prefix(mapName)+Date.now()+'.json',body=JSON.stringify(layout);
 const send=type=>client.storage.from(BUCKET).upload(path,new Blob([body],{type}),{upsert:false,contentType:type,cacheControl:'0'});
 let result=await send('application/json');
 if(result.error&&/mime|content.?type|not supported/i.test(result.error.message||''))result=await send('application/octet-stream');
 if(result.error)throw result.error;
}

export function createMapEditor({THREE,scene,renderer,client,map,original,world,onOpen,onClose}){
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,1,500);
 camera.up.set(0,0,-1);
 const marks=new THREE.Group();
 let active=false,selected=null,dirty=false,drag=null,half=85,cx=0,cz=0,fog=null,busy=false;

 const make=(tag,css,text='')=>{const el=document.createElement(tag);el.style.cssText=css;el.textContent=text;return el};
 const ui=make('div','position:fixed;inset:0;z-index:100000;display:none;touch-action:none;user-select:none');
 ui.id='mapEditor';
 const bar=make('div','position:absolute;left:0;right:0;bottom:0;max-height:45%;overflow:auto;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:8px;background:rgba(6,10,18,.9);font:600 13px sans-serif;color:#fff;touch-action:pan-y');
 const info=make('div','width:100%;text-align:center');
 bar.append(info);ui.append(bar);document.body.append(ui);
 const button=(text,fn)=>{const b=make('button','padding:10px 11px;border:1px solid #5d7590;border-radius:8px;background:#182334;color:#fff;font:inherit',text);b.type='button';b.onclick=fn;bar.append(b);return b};
 const say=text=>{info.textContent=text};

 const layout=()=>({
  v:2,
  buildings:world.buildings().map(b=>b.shape?[b.x,b.z,b.w,b.d,b.h,b.shape]:[b.x,b.z,b.w,b.d,b.h]),
  enemies:world.spawns().map(s=>[s.x,s.z,s.type]),
  boss:world.boss()
 });

 function outline(x,z,w,d,color){
  const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>new THREE.Vector3(x+a*w/2,60,z+b*d/2));
  const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color,depthTest:false,fog:false}));
  line.renderOrder=10;marks.add(line);
 }
 function dot(x,z,r,color){
  const m=new THREE.Mesh(new THREE.CircleGeometry(r,20),new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true,opacity:.85,fog:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,60,z);m.renderOrder=11;marks.add(m);
 }
 const is=(kind,ref)=>selected?.kind===kind&&selected.ref===ref;
 const COLORS={crawler:0xff9a3c,sentry:0xff526d,brute:0xb56cff};
 function redraw(){
  for(const m of [...marks.children]){marks.remove(m);m.geometry.dispose();m.material.dispose()}
  for(const b of world.buildings())outline(b.x,b.z,b.w,b.d,is('building',b)?0xffff00:0x75e8f2);
  for(const s of world.spawns()){if(is('enemy',s))dot(s.x,s.z,3,0xffff00);dot(s.x,s.z,2,COLORS[s.type])}
  const [bx,bz]=world.boss();if(selected?.kind==='boss')dot(bx,bz,4.6,0xffff00);dot(bx,bz,3.4,0xc4001f);
  const [sx,sz]=world.start;dot(sx,sz,1.6,0x6effba);
 }
 function describe(){
  if(!selected)return 'Tap something to select it, then drag to move. Drag empty ground to look around.';
  if(selected.kind==='building'){const b=selected.ref;return `${(b.shape||'building').toUpperCase()} · width ${b.w} · depth ${b.d} · height ${b.h}`}
  return selected.kind==='boss'?'BOSS SPAWN':selected.ref.type.toUpperCase()+' SPAWN';
 }
 const refresh=message=>{redraw();say(message||describe())};
 const changed=message=>{dirty=true;refresh(message)};

 const clamp=v=>Math.round(THREE.MathUtils.clamp(v,-LIMITS.edge,LIMITS.edge));
 const covers=(b,x,z,pad)=>Math.abs(x-b.x)<b.w/2+pad&&Math.abs(z-b.z)<b.d/2+pad;
 // Why a building can't go here, or nothing if it can.
 function blocks(b){
  if(world.reserved.some(r=>Math.abs(b.x-r.x)<(b.w+r.w)/2&&Math.abs(b.z-r.z)<(b.d+r.d)/2))return 'A mission or doorway needs that space.';
  if(covers(b,...world.start,1.5))return 'That would cover the player start (green dot).';
  if(world.spawns().some(s=>covers(b,s.x,s.z,1))||covers(b,...world.boss(),1.5))return 'That would cover an enemy spawn.';
 }
 const inside=(x,z)=>world.blocked(x,z);

 // Look for open ground near the middle of the view.
 function openSpot(fits){
  for(let r=0;r<=60;r+=4)for(let a=0;a<6.28;a+=r?4/r:7){const x=clamp(cx+Math.cos(a)*r),z=clamp(cz+Math.sin(a)*r);if(fits(x,z))return [x,z]}
 }
 function addBuilding(){
  if(world.buildings().length>=LIMITS.buildings){say('Building limit reached.');return}
  const at=openSpot((x,z)=>!blocks({x,z,w:10,d:10})&&!world.buildings().some(b=>Math.abs(x-b.x)<(b.w+10)/2&&Math.abs(z-b.z)<(b.d+10)/2));
  if(!at){say('No open ground here. Move the view and try again.');return}
  selected={kind:'building',ref:world.addBuilding([...at,10,10,10])};changed();
 }
 function addShape(shape){
  if(world.buildings().length>=LIMITS.buildings){say('Shape limit reached.');return}
  const [w,d,h]=SHAPES[shape];
  const at=openSpot((x,z)=>!inside(x,z)&&!blocks({x,z,w,d}));
  if(!at){say('No open ground here. Move the view and try again.');return}
  selected={kind:'building',ref:world.addBuilding([...at,w,d,h,shape])};changed();
 }
 function rotate(){
  if(selected?.kind!=='building'){say('Select a building or shape first.');return}
  const b=selected.ref,next={x:b.x,z:b.z,w:b.d,d:b.w,h:b.h};
  const problem=blocks(next);if(problem){say(problem);return}
  selected.ref=world.rebuild(b,[next.x,next.z,next.w,next.d,next.h]);changed();
 }
 function addEnemy(type){
  if(world.spawns().length>=LIMITS.enemies){say('Enemy limit reached.');return}
  const at=openSpot((x,z)=>!inside(x,z)&&!world.spawns().some(s=>Math.hypot(s.x-x,s.z-z)<4)&&Math.hypot(x-world.start[0],z-world.start[1])>8);
  if(!at){say('No open ground here. Move the view and try again.');return}
  selected={kind:'enemy',ref:world.addSpawn(...at,type)};changed();
 }
 function resize(key,step){
  if(selected?.kind!=='building'){say('Select a building or shape first.');return}
  const b=selected.ref,next={x:b.x,z:b.z,w:b.w,d:b.d,h:b.h};
  next[key]=THREE.MathUtils.clamp(next[key]+step,b.shape?2:4,key==='h'?30:40);
  const problem=blocks(next);if(problem){say(problem);return}
  selected.ref=world.rebuild(b,[next.x,next.z,next.w,next.d,next.h]);changed();
 }
 function remove(){
  if(!selected){say('Select something first.');return}
  if(selected.kind==='boss'){say('Every map needs its boss. Drag it somewhere else instead.');return}
  if(selected.kind==='enemy'){
   if(world.spawns().length<=world.minEnemies){say(`This map's missions need at least ${world.minEnemies} enemies.`);return}
   world.removeSpawn(selected.ref);
  }else world.removeBuilding(selected.ref);
  selected=null;changed('Deleted.');
 }
 function restore(){
  if(!confirm('Put this map back to the original layout? Press SAVE FOR EVERYONE afterwards to share it.'))return;
  world.apply(original);selected=null;changed('Original layout restored. Not saved yet.');
 }
 async function save(){
  if(busy)return;
  if(!confirm(`Publish this layout of ${map} to every player?`))return;
  busy=true;say('Saving…');
  const sent=layout();
  try{await publishLayout(client,map,sent);dirty=JSON.stringify(sent)!==JSON.stringify(layout());say('SAVED ✓ Everyone gets this map the next time they load it.')}
  catch(e){console.error(e);say('SAVE FAILED: '+(e.message||e))}
  finally{busy=false}
 }

 button('+ BUILDING',addBuilding);
 for(const shape in SHAPES)button('+ '+shape.toUpperCase(),()=>addShape(shape)).style.borderColor='#c9a24a';
 button('ROTATE',rotate);
 for(const type of TYPES)button('+ '+type.toUpperCase(),()=>addEnemy(type));
 button('WIDTH −',()=>resize('w',-2));button('WIDTH +',()=>resize('w',2));
 button('DEPTH −',()=>resize('d',-2));button('DEPTH +',()=>resize('d',2));
 button('HEIGHT −',()=>resize('h',-2));button('HEIGHT +',()=>resize('h',2));
 button('DELETE',remove);
 button('ZOOM +',()=>zoom(.8));button('ZOOM −',()=>zoom(1.25));
 button('ORIGINAL',restore);
 button('SAVE FOR EVERYONE',save).style.background='#1f6f4a';
 button('CLOSE',()=>close());

 function fit(){
  const aspect=innerWidth/innerHeight,hh=aspect<1?half/aspect:half;
  Object.assign(camera,{left:-hh*aspect,right:hh*aspect,top:hh,bottom:-hh});
  // Shift the view up a little so the toolbar doesn't hide the middle of the map.
  camera.position.set(cx,200,cz+hh*.2);camera.lookAt(cx,0,cz+hh*.2);camera.updateProjectionMatrix();
 }
 function zoom(by){half=THREE.MathUtils.clamp(half*by,20,110);fit()}
 function ground(e){
  const v=new THREE.Vector3(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2,0).unproject(camera);
  return [v.x,v.z];
 }
 function pick(x,z){
  // Keep the spawn dots big enough to hit with a finger on a small screen.
  const finger=20*(camera.right-camera.left)/innerWidth;
  const s=world.spawns().find(s=>Math.hypot(s.x-x,s.z-z)<Math.max(3.2,finger));if(s)return {kind:'enemy',ref:s};
  const [bx,bz]=world.boss();if(Math.hypot(bx-x,bz-z)<Math.max(4.5,finger))return {kind:'boss',ref:null};
  const b=world.buildings().find(b=>covers(b,x,z,.5));return b?{kind:'building',ref:b}:null;
 }
 const where=()=>selected.kind==='boss'?world.boss():[selected.ref.x,selected.ref.z];
 ui.addEventListener('pointerdown',e=>{
  if(bar.contains(e.target))return;
  e.preventDefault();ui.setPointerCapture(e.pointerId);
  const [x,z]=ground(e),hit=pick(x,z);
  if(hit){selected=hit;const [ox,oz]=where();drag={id:e.pointerId,dx:ox-x,dz:oz-z,from:[ox,oz]}}
  else{selected=null;drag={id:e.pointerId,pan:[x,z]}}
  refresh();
 });
 ui.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const [x,z]=ground(e);
  if(drag.pan){cx=THREE.MathUtils.clamp(cx+drag.pan[0]-x,-80,80);cz=THREE.MathUtils.clamp(cz+drag.pan[1]-z,-80,80);fit();return}
  const nx=clamp(x+drag.dx),nz=clamp(z+drag.dz);
  if(selected.kind==='building')world.slide(selected.ref,nx,nz);
  else if(selected.kind==='boss')world.moveBoss(nx,nz);
  else world.moveSpawn(selected.ref,nx,nz);
  refresh();
 });
 function drop(e){
  if(!drag||e.pointerId!==drag.id)return;
  const {from,pan}=drag;drag=null;
  if(pan||!selected)return;
  const [x,z]=where();
  if(x===from[0]&&z===from[1])return;
  const problem=selected.kind==='building'?blocks(selected.ref):inside(x,z)?'Spawns can’t be inside a building.':null;
  if(problem){
   if(selected.kind==='building')world.slide(selected.ref,...from);
   else if(selected.kind==='boss')world.moveBoss(...from);
   else world.moveSpawn(selected.ref,...from);
  }
  if(selected.kind==='building')selected.ref=world.rebuild(selected.ref,[selected.ref.x,selected.ref.z,selected.ref.w,selected.ref.d,selected.ref.h]);
  problem?refresh(problem):changed();
 }
 ui.addEventListener('pointerup',drop);ui.addEventListener('pointercancel',drop);
 ui.addEventListener('wheel',e=>{if(!bar.contains(e.target))zoom(e.deltaY>0?1.1:.9)},{passive:true});
 // Keep game controls from firing underneath the editor.
 addEventListener('keydown',e=>{if(!active)return;e.stopImmediatePropagation();if(e.code==='Escape')close();if(e.code==='Delete'||e.code==='Backspace')remove()},true);
 addEventListener('resize',()=>{if(active)fit()});
 addEventListener('beforeunload',e=>{if(dirty)e.preventDefault()});

 function open(){
  if(active)return;
  onOpen();active=true;selected=null;
  fog=scene.fog;scene.fog=null;scene.add(marks);
  document.body.classList.add('editing-map');
  ui.style.display='block';fit();
  refresh();
 }
 function close(){
  if(!active)return;
  active=false;drag=null;scene.fog=fog;scene.remove(marks);
  document.body.classList.remove('editing-map');
  ui.style.display='none';
  onClose(dirty);
 }
 return {open,close,frame:()=>renderer.render(scene,camera),get active(){return active},get dirty(){return dirty}};
}
