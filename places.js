// Walls, enterable buildings and the Elliott mansion interior. Collision records are {x,z,w,d}.
export const WALL_H=4;
export const overlaps=(s,x,z,pad)=>Math.abs(x-s.x)<s.w/2+pad&&Math.abs(z-s.z)<s.d/2+pad;

// True when no solid stands between two points on the ground.
export function sight(solids,ax,az,bx,bz){
 for(const s of solids){
  let t0=0,t1=1,hit=true;
  for(const [a,d,c,half] of [[ax,bx-ax,s.x,s.w/2],[az,bz-az,s.z,s.d/2]]){
   if(Math.abs(d)<1e-6){if(Math.abs(a-c)>=half){hit=false;break}continue}
   let n=(c-half-a)/d,f=(c+half-a)/d;if(n>f)[n,f]=[f,n];
   t0=Math.max(t0,n);t1=Math.min(t1,f);if(t0>=t1){hit=false;break}
  }
  if(hit)return false;
 }
 return true;
}

function sign(THREE,scene,text,x,y,z){
 const c=document.createElement('canvas');c.width=512;c.height=80;const g=c.getContext('2d');
 g.fillStyle='rgba(6,10,18,.85)';g.fillRect(0,0,512,80);g.fillStyle='#9ff4ff';g.font='bold 36px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,42,490);
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map}));s.scale.set(6,.95,1);s.position.set(x,y,z);scene.add(s);
}

// Two open-topped buildings per map, placed on the nearest clear ground to where we'd like them.
const HW=16,HD=14;
export function houseSites(solids,keepClear,roads){
 const sites=[];
 for(const [px,pz] of [[-34,4],[34,-6]]){
  let best=null,bestD=Infinity;
  for(let x=-60;x<=60;x+=2)for(let z=-60;z<=60;z+=2){
   const d=(x-px)**2+(z-pz)**2;if(d>=bestD)continue;
   const box={x,z,w:HW,d:HD};
   if(solids.some(s=>overlaps(s,x,z,0)||(Math.abs(s.x-x)<(s.w+HW)/2+5&&Math.abs(s.z-z)<(s.d+HD)/2+5)))continue;
   if(sites.some(s=>Math.abs(s.x-x)<HW+4&&Math.abs(s.z-z)<HD+4))continue;
   if(keepClear.some(([cx,cz])=>overlaps(box,cx,cz,4)))continue;
   if(roads&&(Math.abs(x)<HW/2+7||Math.abs(Math.abs(z)-30)<HD/2+5))continue;
   best=box;bestD=d;
  }
  if(best)sites.push(best);
 }
 return sites;
}

// front is +1 when the door faces +z, -1 when it faces -z.
export function buildHouse({THREE,scene,addWall,mats,site,name}){
 const {x,z}=site,front=z>0?-1:1,T=.8,fz=z+front*HD/2,bz=z-front*HD/2,door=4;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(HW,HD),mats.dark);floor.rotation.x=-Math.PI/2;floor.position.set(x,.09,z);floor.receiveShadow=true;scene.add(floor);
 addWall(x,bz,HW+T,T);
 for(const side of [-1,1]){
  addWall(x+side*HW/2,z,T,HD-T);
  addWall(x+side*(door/2+(HW-door)/4),fz,(HW-door)/2+T,T);
  const post=new THREE.Mesh(new THREE.BoxGeometry(.3,WALL_H+.3,T+.3),mats.cyan);post.position.set(x+side*door/2,(WALL_H+.3)/2,fz);scene.add(post);
 }
 // The inner wall hides the back room; walk round its open end.
 const pz=bz+front*4.6,gap=3.6,len=HW-gap-T;
 addWall(x-HW/2+T/2+len/2,pz,len,.6);
 sign(THREE,scene,name,x,WALL_H+1.4,fz);
 return {name,x,z,w:HW+1,d:HD+1,front,
  // Spots inside: behind the inner wall, at the desk, mid-room and three guard posts.
  hidden:[x-HW/2+2.4,bz+front*2.2],desk:[x+4.5,z+front*1.5],hall:[x,z+front*1.8],
  guards:[[x-4,z+front*2],[x+1,z+front*.5],[x+4,z+front*3]]};
}

// The mansion: you start in the foyer and every room is indoors.
export const MANSION={
 key:[-26,13],door:[20,-30.2],
 area:{x1:-29,x2:29,z1:-31,z2:15},
 doorways:[[-10,8],[10,8],[22,0],[10,-8],[-10,-8],[-20,0],[-22,-16],[-10,-24],[10,-24],[20,-32],[20,-29]]
};
export function buildMansion({THREE,scene,addWall,mats}){
 const std=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...extra});
 const plaster=std(0x6d5a72),wood=std(0x5a3426),floorMat=std(0x8f8578),rug=std(0x7a2436),warm=std(0xffc46b,{emissive:0xc8761f}),shelf=std(0x6b432c);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(60,66),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(0,.08,-17);floor.receiveShadow=true;scene.add(floor);
 const T=.8,wall=(x1,z1,x2,z2)=>addWall((x1+x2)/2,(z1+z2)/2,Math.abs(x2-x1)+T,Math.abs(z2-z1)+T,plaster);
 // A straight run with doorways cut into it, each 4 wide.
 const run=(fixed,from,to,holes,alongX)=>{
  let at=from;
  for(const hole of [...holes,null]){
   const end=hole===null?to:hole-2;
   if(end-at>.5)alongX?wall(at,fixed,end,fixed):wall(fixed,at,fixed,end);
   if(hole!==null)at=hole+2;
  }
 };
 run(16,-30,30,[],true);run(-50,-30,30,[],true);run(-30,-50,16,[],false);run(30,-50,16,[],false);
 run(0,-30,30,[-20,22],true);
 run(-16,-30,30,[-22],true);
 run(-32,-30,30,[20],true);
 run(-10,0,16,[8],false);run(10,0,16,[8],false);
 run(-10,-16,0,[-8],false);run(10,-16,0,[-8],false);
 run(-10,-32,-16,[-24],false);run(10,-32,-16,[-24],false);
 // The library alcove where the key is kept.
 wall(-30,10,-23,10);
 const thing=(x,z,w,h,d,mat,solid=true)=>{if(solid)addWall(x,z,w,d,mat,h);else{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,h/2,z);scene.add(m)}};
 // Bookshelves (several look alike), tables, beds and crates.
 for(const [x,z] of [[-28,3],[-18,3],[-27,-31],[24,13],[-14,-31],[4,-15],[29,-24]])thing(x,z,Math.abs(x)>28.5?.9:3,3,Math.abs(x)>28.5?3:.9,shelf);
 thing(20,8,8,1,3,wood);thing(-20,-8,5,1,2.6,wood);thing(22,-9,2.4,1.2,5,wood);thing(-20,-24,6,1.1,2,wood);
 for(const [x,z] of [[14,-20],[26,-20],[24,-27],[15,-28]])thing(x,z,2.2,1.6,2.2,wood);
 for(const [x,z,w,d] of [[0,8,6,12],[0,-8,7,9],[0,-41,16,10]])thing(x,z,w,.03,d,rug,false);
 for(const [x,z] of [[-20,8],[0,8],[20,8],[-20,-8],[0,-8],[20,-8],[-20,-24],[0,-24],[20,-24],[-14,-41],[14,-41]]){
  const lamp=new THREE.PointLight(0xffc98a,14,17);lamp.position.set(x,3.6,z);scene.add(lamp);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),warm);bulb.position.set(x,3.9,z);scene.add(bulb);
 }
}

// The hidden door: it looks like one more bookshelf, with a small keyhole glint.
export function buildSecretDoor({THREE,scene}){
 const g=new THREE.Group(),shelf=new THREE.MeshStandardMaterial({color:0x6b432c,roughness:.8});
 const panel=new THREE.Mesh(new THREE.BoxGeometry(4,WALL_H,.9),shelf);panel.position.y=WALL_H/2;g.add(panel);
 const glint=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),new THREE.MeshStandardMaterial({color:0x8dffc4,emissive:0x2fbf7f}));glint.position.set(1.2,1.5,.5);g.add(glint);
 g.position.set(20,0,-32);scene.add(g);
 return {x:20,z:-32,w:4.4,d:.9,group:g};
}

// The estate's boss: an all-black figure with white eyes and a black hat.
export function buildShadow({THREE,g,body}){
 const black=new THREE.MeshStandardMaterial({color:0x000000,roughness:1,metalness:0});
 const white=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:1.5});
 const add=(parent,geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m};
 const tube=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,16);
 add(body,tube(.3,.55,1.5),black,0,1.35,0);
 add(body,new THREE.SphereGeometry(.38,20,14),black,0,2.4,0);
 for(const x of [-.14,.14])add(body,new THREE.SphereGeometry(.075,12,10),white,x,2.42,.34);
 add(body,tube(.66,.66,.08),black,0,2.7,0);add(body,tube(.34,.38,.62),black,0,3.04,0);
 const limbs=[];
 for(const side of [-1,1]){
  const arm=new THREE.Group();arm.position.set(side*.44,1.95,0);body.add(arm);add(arm,tube(.09,.07,1.2),black,side*.08,-.55,0);
  const leg=new THREE.Group();leg.position.set(side*.2,.75,0);body.add(leg);add(leg,tube(.12,.09,.75),black,0,-.37,0);
  limbs.push(arm,leg);
 }
 return {hull:black,eye:white,limbs};
}
