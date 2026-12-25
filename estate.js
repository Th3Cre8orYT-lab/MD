// The secret sector: ELLIOTT ESTATE — THE FINAL TRANSMISSION.
// The mansion, guardian and messages here are original fan-made work.
export const SECRET_CODE='ELLIOTT';
export const ESTATE_MAP={secretCode:SECRET_CODE,name:'ELLIOTT ESTATE',info:'The final transmission',sky:0x131a2c,fog:.017,ground:0x9fb0bd,patch:0x5f7890,peak:0x1d2739,building:0x3b3444,flake:0xeef6ff,drift:1.1,theme:'elliott',secret:true,bossHp:430,power:1.7,
 find:'The front doors are sealed. Search the grounds for another way in. No arrow this time.',
 buildings:[[0,-34,26,10,11],[-20,-32,8,14,8],[20,-32,8,14,8],[-40,8,10,12,6],[40,12,10,12,6]],
 enemies:[[14,-4],[-14,12],[30,-14],[-30,-14],[10,-56],[-10,-58],[34,34]],boss:[0,-66],
 entrance:[-30,-46]};
const BOSS=(title,desc)=>({type:'boss',title,desc,goal:1,label:'BOSS DEFEATED'});
export const ESTATE_QUESTS=[
 {type:'beacon',title:'FIND THE HIDDEN ENTRANCE',goal:1,label:'ENTRANCE FOUND'},
 {type:'use',title:'RESTORE THE POWER',desc:'Reset the 3 fuse boxes around the mansion.',goal:3,label:'FUSES RESET',points:[[-32,-20],[32,-22],[0,30]]},
 {type:'use',title:'RECORDED MESSAGES',desc:'Recover 4 recordings Tessa left in the laboratory yard.',goal:4,label:'MESSAGES RECOVERED',points:[[-24,-56],[24,-56],[-44,-30],[44,-30]]},
 {type:'hold',title:'SURVIVE THE EXPERIMENTS',desc:'Stay inside the ring while the old experiments wake up.',goal:45,label:'SECONDS SURVIVED',points:[[0,-54]]},
 BOSS('THE SOLVER GUARDIAN','Defeat the mansion’s guardian behind the laboratories.')
];
export const MESSAGES=[
 'LOG 1 — “If you’re hearing this, the lights still work. That’s a start.”',
 'LOG 2 — “The lab under the house was never on any floor plan.”',
 'LOG 3 — “The guardian was built to protect us. It no longer knows who we are.”',
 'LOG 4 — “Shut it down. Then leave the porch light on for me.”'
];

export function buildEstate({THREE,scene,mats,box,cylinder,scatter}){
 const mesh=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;scene.add(m);return m};
 const std=(color,extra={})=>new THREE.MeshStandardMaterial(Object.assign({color,roughness:.75},extra));
 const stone=std(0x4a4355),roof=std(0x221d2e,{flatShading:true}),iron=std(0x15161d,{metalness:.7}),warm=std(0xffc46b,{emissive:0xc8761f}),glass=std(0x7dffd0,{emissive:0x1f7a5c,transparent:true,opacity:.55});
 // Courtyard lamp and well
 cylinder(0,.6,-12,2.6,3,1.2,stone);mesh(new THREE.TorusGeometry(2.6,.2,8,32),iron,0,1.3,-12,Math.PI/2);
 // Mansion roofs, towers, porch and lit windows
 for(const [x,z,w,h] of [[0,-34,26,11],[-20,-32,8,8],[20,-32,8,8]]){const r=mesh(new THREE.ConeGeometry(1,4,4),roof,x,h+2.4,z,0,Math.PI/4);r.scale.set(w*.72,1,w>10?7.5:10)}
 for(const x of [-12,12]){cylinder(x,8,-29,2,2.3,16,stone);mesh(new THREE.ConeGeometry(2.8,5,8),roof,x,18.5,-29);box(x,13,-26.8,.8,1.4,.2,warm)}
 for(let x=-9;x<=9;x+=3.6)box(x,7,-28.9,1.1,1.8,.15,warm);
 box(0,2,-28.8,3.2,4,.3,iron);box(0,4.4,-28,6,.4,2.4,stone);for(const x of [-2.6,2.6])cylinder(x,2.2,-27.2,.22,.3,4.4,stone);
 // Iron fence with a gate gap
 for(let x=-60;x<=60;x+=2.4){if(Math.abs(x)<5)continue;box(x,1.1,46,.16,2.2,.16,iron)}
 for(const x of [-5,5])cylinder(x,2,46,.5,.7,4,stone);
 for(const x of [-32.5,32.5])box(x,1.7,46,55,.12,.12,iron);
 // Laboratory yard: metal floor, specimen tanks and pipes
 const floor=mesh(new THREE.PlaneGeometry(64,22),std(0x2b3540,{metalness:.6}),0,.06,-55,-Math.PI/2);floor.castShadow=false;
 for(const x of [-30,-18,18,30]){cylinder(x,.4,-64,1.5,1.7,.8,iron);mesh(new THREE.CylinderGeometry(1.2,1.2,3.6,16),glass,x,2.6,-64);cylinder(x,4.6,-64,1.5,1.5,.4,iron)}
 for(const z of [-45,-66])mesh(new THREE.CylinderGeometry(.25,.25,62,8),mats.metal,0,.4,z,0,0,Math.PI/2);
 // The hidden cellar hatch
 box(-30,.15,-46,3.4,.3,3.4,iron);for(const x of [-.8,.8])box(-30+x,.36,-46,1.4,.12,3,stone);
 // Bare trees and lanterns
 const bark=std(0x2a2026);
 scatter(46,(x,z)=>{const h=3+Math.random()*4;cylinder(x,h/2,z,.14,.34,h,bark);for(let k=0;k<4;k++){const a=Math.random()*6;mesh(new THREE.CylinderGeometry(.03,.09,1.8,5),bark,x+Math.cos(a)*.6,h-k*.5,z+Math.sin(a)*.6,Math.sin(a),0,-Math.cos(a))}},24);
 for(const x of [-6,6])for(let z=-20;z<=40;z+=12){cylinder(x,1.3,z,.08,.14,2.6,iron);box(x,2.8,z,.4,.5,.4,warm)}
}

// An original boss: a walking clock-tower sentinel with lantern arms.
export function buildGuardian({THREE,g,body,hull,eye,mats,add,B,C,K,S,spiderLegs,spinners}){
 hull.color.set(0x2c2438);eye.color.set(0x8dffc4);eye.emissive.set(0x2fbf7f);
 const brass=new THREE.MeshStandardMaterial({color:0xb8924a,metalness:.8,roughness:.35});
 spiderLegs(4,1.3,1.4);
 add(body,B(1.3,2.2,.9),hull,0,2.2,0);
 add(body,K(1.15,1),hull,0,3.8,0,0,Math.PI/4);
 add(body,C(.46,.46,.12),brass,0,2.85,.5,Math.PI/2);add(body,C(.38,.38,.14),eye,0,2.85,.52,Math.PI/2);
 add(body,B(.05,.34,.05),mats.dark,0,3,.62);add(body,B(.26,.05,.05),mats.dark,.11,2.85,.62);
 add(body,C(.04,.04,.7),brass,0,1.75,.52);add(body,S(.2),brass,0,1.35,.52);
 for(const x of [-1,1]){add(body,B(1,.16,.16),brass,x*1.15,3,0,0,0,x*.25);add(body,C(.02,.02,.8),mats.metal,x*1.65,2.7,0);add(body,B(.46,.6,.46),mats.dark,x*1.65,2.05,0);add(body,S(.18),eye,x*1.65,2.05,.26)}
 spinners.push(add(g,new THREE.TorusGeometry(1.5,.05,6,48),brass,0,1.5,0,Math.PI/2));
}
