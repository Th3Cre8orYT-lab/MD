// Held weapons. The palm is at (0,0,0), +Z points forward and +Y is up.
export function createWeapons(THREE){
 // A soft sky-to-floor reflection so metal reads as metal instead of flat black.
 const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d'),sky=x.createLinearGradient(0,0,0,32);
 [[0,'#f4f8ff'],[.45,'#8c9bb4'],[.55,'#39414f'],[1,'#12151c']].forEach(([at,col])=>sky.addColorStop(at,col));x.fillStyle=sky;x.fillRect(0,0,64,32);
 x.fillStyle='#fff';x.fillRect(8,6,10,6);x.fillRect(42,9,6,5);
 const env=new THREE.CanvasTexture(c);env.mapping=THREE.EquirectangularReflectionMapping;env.colorSpace=THREE.SRGBColorSpace;
 const std=(color,metalness,roughness,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,envMap:env,envMapIntensity:1.1,...extra});
 const lit=(color,power=1.5)=>std(color,.2,.25,{emissive:color,emissiveIntensity:power});
 const M={steel:std(0xeef4fb,.85,.2,{emissive:0x3a4450}),gun:std(0x5b6676,.9,.32),black:std(0x161b24,.6,.45),leather:std(0x2b2027,.1,.8),gold:std(0xe8b84a,1,.25),white:std(0xf1f4f8,.25,.22),orange:std(0xe98a2c,.35,.45),red:std(0xb5223c,.55,.3),purple:std(0x6a46b8,.65,.3)};

 return function build(group,id){
  const part=(geo,mat,pos=[0,0,0],rot=[0,0,0])=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);m.rotation.set(...rot);m.castShadow=true;group.add(m);return m};
  // Side profile: points are [forward, up]; four numbers make a curve.
  const plate=(points,width,mat,bevel=.008,sx=0)=>{const s=new THREE.Shape();s.moveTo(...points[0]);for(const q of points.slice(1))q.length===4?s.quadraticCurveTo(...q):s.lineTo(...q);const geo=new THREE.ExtrudeGeometry(s,{depth:width,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:18});geo.translate(0,0,-width/2);geo.rotateY(-Math.PI/2);return part(geo,mat,[sx,0,0])};
  // Turned part along the barrel axis: profile points are [forward, radius].
  const turn=(profile,mat,y=0,sides=28)=>{const geo=new THREE.LatheGeometry(profile.map(([z,r])=>new THREE.Vector2(r,z)),sides);geo.rotateX(Math.PI/2);return part(geo,mat,[0,y,0])};
  const tube=(r,z0,z1,mat,y=0,xx=0,r2=r)=>part(new THREE.CylinderGeometry(r2,r,z1-z0,20),mat,[xx,y,(z0+z1)/2],[Math.PI/2,0,0]);
  const ring=(r,t,mat,y,z)=>part(new THREE.TorusGeometry(r,t,10,28),mat,[0,y,z]);
  const box=(w,h,d,mat,xx,y,z,rx=0)=>part(new THREE.BoxGeometry(w,h,d),mat,[xx,y,z],[rx,0,0]);
  const ball=(r,mat,xx,y,z)=>part(new THREE.SphereGeometry(r,20,14),mat,[xx,y,z]);
  const gem=(r,mat,xx,y,z)=>part(new THREE.OctahedronGeometry(r),mat,[xx,y,z]);
  const screws=(half,list)=>{for(const [y,z] of list)for(const k of [-1,1])part(new THREE.CylinderGeometry(.011,.011,.008,12),M.steel,[k*half,y,z],[0,0,Math.PI/2])};
  // Pistol grip with raised side panels and a trigger in its guard.
  const pistolGrip=(panel,trim)=>{
   plate([[-.085,-.15],[.005,-.14],[.02,-.05,.055,.05],[-.045,.05],[-.06,-.05,-.085,-.15]],.05,M.black,.012);
   for(const k of [-1,1])plate([[-.065,-.12],[-.012,-.115],[.025,.02],[-.025,.022]],.006,panel,.004,k*.04);
   box(.066,.022,.105,trim,0,-.165,-.04,.1);
   part(new THREE.TorusGeometry(.048,.008,10,22,Math.PI),M.gun,[0,.045,.095],[0,Math.PI/2,Math.PI]);
   box(.012,.045,.014,trim,0,.022,.075,-.35);
  };
  // Blade handle: leather core, wrapped cord and a pommel cap.
  const handle=(cord,cap)=>{
   turn([[-.135,0],[-.135,.038],[-.115,.033],[-.02,.04],[.07,.032],[.09,.036],[.09,0]],M.leather,0);
   const pts=[];for(let i=0;i<=120;i++){const t=i/120,a=t*Math.PI*14;pts.push(new THREE.Vector3(Math.cos(a)*.039,Math.sin(a)*.039,-.11+t*.19))}
   part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),160,.0055,6),cord);
   ring(.036,.009,cap,0,-.125);ring(.036,.009,cap,0,.09);
  };

  if(id==='uzi'){ // Rail rifle
   const glow=lit(0xb06bff,1.8);pistolGrip(M.purple,M.gun);
   plate([[-.34,.02],[-.33,.17],[-.19,.19],[-.14,.15],[-.14,.07],[-.26,.02]],.05,M.black,.012);
   plate([[-.16,.045],[-.13,.17],[.2,.18],[.34,.13],[.33,.045]],.1,M.purple,.014);
   plate([[-.08,.075],[.17,.075],[.22,.11],[.17,.145],[-.06,.145]],.006,M.black,.004,.066);
   plate([[-.08,.075],[.17,.075],[.22,.11],[.17,.145],[-.06,.145]],.006,M.black,.004,-.066);
   for(const k of [-1,1]){box(.008,.012,.22,glow,k*.074,.11,.05);box(.032,.026,.56,M.steel,k*.052,.11,.6);box(.032,.026,.46,M.gun,k*.052,.045,.55)}
   tube(.017,.3,.9,glow,.08);
   for(let i=0;i<5;i++){ring(.072,.013,M.gun,.08,.39+i*.11);ring(.072,.005,glow,.08,.415+i*.11)}
   turn([[.86,.02],[.87,.085],[.93,.078],[.95,.045],[.95,.03]],M.black,.08,8);ring(.033,.008,glow,.08,.952);
   turn([[-.1,.02],[-.1,.045],[-.05,.032],[.12,.032],[.17,.05],[.19,.045],[.19,0]],M.black,.255);
   part(new THREE.CircleGeometry(.04,24),lit(0xff5d9a,1.2),[0,.255,.191]);box(.03,.05,.04,M.gun,0,.2,.03);
   for(let i=0;i<3;i++)tube(.024,-.06+i*.075,-.01+i*.075,glow,.02);
   screws(.066,[[.16,-.11],[.06,-.11],[.065,.28]]);
  }else if(id==='n'){ // Sun blaster
   const glow=lit(0xffc52e,1.7);pistolGrip(M.gold,M.gold);
   turn([[-.17,0],[-.16,.055],[-.09,.092],[.03,.098],[.12,.08],[.19,.06],[.2,.055],[.2,0]],M.gun,.125);
   for(const [z,r] of [[-.085,.094],[.04,.099],[.19,.063]])ring(r,.012,M.gold,.125,z);
   for(const k of [-1,1]){ball(.036,glow,k*.085,.125,-.02);part(new THREE.TorusGeometry(.043,.009,10,24),M.gold,[k*.097,.125,-.02],[0,Math.PI/2,0])}
   tube(.04,.2,.42,M.black,.125);for(let i=0;i<5;i++)ring(.056,.01,M.steel,.125,.23+i*.042);
   turn([[.42,.035],[.43,.062],[.47,.066],[.49,.045],[.49,.035]],M.gold,.125);ball(.034,glow,0,.125,.485);
   for(let i=0;i<3;i++){const a=Math.PI/2+i*Math.PI*2/3;tube(.011,.42,.57,M.steel,.125+Math.sin(a)*.064,Math.cos(a)*.064,.004)}
   plate([[-.12,.2],[.08,.22],[-.17,.31],[-.14,.22]],.014,M.gold,.005);
  }else if(id==='v'){ // Combat knife
   const glow=lit(0xff4f98,1.6);handle(M.red,M.steel);gem(.04,glow,0,0,-.17);
   plate([[.09,-.11],[.135,-.125,.15,-.08],[.125,-.03],[.125,.03],[.15,.08],[.135,.125,.09,.11],[.105,0,.09,-.11]],.052,M.gun,.01);
   plate([[.12,-.045],[.42,-.06],[.6,-.055,.73,.035],[.58,.028],[.52,.07],[.47,.035],[.43,.062],[.39,.035],[.35,.062],[.31,.035],[.27,.062],[.23,.045],[.12,.045]],.016,M.steel,.01);
   plate([[.16,.004],[.5,-.002],[.56,.012],[.5,.02],[.16,.02]],.036,M.black,.002);
   plate([[.13,-.05],[.42,-.064],[.6,-.059,.725,.028],[.58,-.038,.42,-.047],[.13,-.035]],.02,glow,.002);
   ball(.022,glow,0,0,.108);
  }else if(id==='j'){ // Corporate sidearm
   const glow=lit(0xff3355,1.6);pistolGrip(M.red,M.steel);
   plate([[-.095,.045],[.25,.045],[.29,.07],[.27,.1],[-.095,.1]],.064,M.gun,.008);
   plate([[-.11,.1],[.31,.1],[.335,.12],[.31,.175],[-.08,.175],[-.11,.145]],.074,M.white,.01);
   for(let i=0;i<4;i++)for(const k of [-1,1])box(.006,.058,.012,M.black,k*.048,.14,-.065+i*.028,.3);
   for(const k of [-1,1]){box(.006,.012,.2,glow,k*.048,.128,.19);box(.004,.036,.07,M.black,k*.047,.148,.085)}
   turn([[.33,.02],[.34,.045],[.47,.045],[.49,.03],[.49,.018]],M.black,.135);
   for(const z of [.37,.41,.45])ring(.047,.006,M.steel,.135,z);ring(.022,.006,glow,.135,.492);
   box(.02,.028,.025,M.black,0,.197,-.07);box(.014,.028,.018,M.black,0,.197,.29);ball(.007,glow,0,.213,.29);
   box(.04,.022,.12,M.black,0,.035,.19);ball(.014,glow,0,.035,.256);
   screws(.043,[[.072,-.04],[.072,.2]]);
  }else if(id==='doll'){ // Ritual dagger
   const glow=lit(0xff1f3d,1.8);handle(M.gold,M.gold);
   gem(.058,glow,0,0,-.185);ring(.045,.008,M.gold,0,-.165);
   for(const k of [1,-1])plate([[.09,0],[.11,k*.07],[.08,k*.14,.19,k*.155],[.14,k*.11,.165,k*.07],[.15,k*.03],[.15,0]],.038,M.gold,.008);
   gem(.042,glow,0,0,.125).scale.set(1.5,1,1);
   plate([[.14,-.045],[.23,-.085,.32,-.038],[.41,.008,.5,-.038],[.6,-.045,.72,.028],[.57,.028,.48,.042],[.39,.084,.3,.042],[.21,.002,.14,.048]],.016,M.steel,.01);
   plate([[.17,-.01],[.25,-.038,.32,-.004],[.41,.038,.5,0],[.58,-.01,.66,.022],[.58,.014,.5,.018],[.41,.056,.32,.014],[.25,-.02,.17,.01]],.038,glow,.002);
  }else if(id==='cyn'){ // Solver blade
   const glow=lit(0xff7a14,2);handle(M.black,M.gun);gem(.036,glow,0,0,-.165);
   ring(.082,.02,M.gun,0,.155);ball(.047,glow,0,0,.155);box(.074,.062,.012,M.black,0,0,.2);
   for(let i=0;i<6;i++){const a=i*Math.PI/3;part(new THREE.ConeGeometry(.014,.06,10),M.gun,[Math.cos(a)*.11,Math.sin(a)*.11,.155],[0,0,a-Math.PI/2])}
   plate([[.22,-.03],[.5,-.05,.7,.04],[.82,.13,.76,.26],[.71,.12,.56,.07],[.4,.045,.22,.038]],.028,M.black,.01);
   plate([[.23,-.042],[.5,-.064,.7,.028],[.82,.115,.765,.245],[.8,.1,.69,.01],[.5,-.042,.23,-.026]],.012,glow,.003);
   for(const [z,y,s] of [[.28,-.048,1],[.42,-.052,.85],[.55,-.035,.7]])plate([[z,y],[z+.02*s,y-.095*s],[z+.085*s,y-.005]],.016,M.gun,.004);
   for(let i=0;i<4;i++)for(const k of [-1,1])ball(.011,glow,k*.026,.002+i*i*.005,.3+i*.095);
  }else if(id==='tessa'){ // White ray gun
   const glow=lit(0x7fdcff,1.9);pistolGrip(M.white,M.steel);
   turn([[-.2,0],[-.16,.03],[-.09,.085],[0,.103],[.08,.088],[.15,.05],[.2,.036],[.2,0]],M.white,.135);
   ring(.104,.009,M.steel,.135,0);ring(.075,.007,glow,.135,.108);
   tube(.026,.2,.42,M.steel,.135);
   for(let i=0;i<4;i++)ring(.068-i*.009,.012,i%2?M.white:M.steel,.135,.23+i*.052);
   turn([[.42,.026],[.45,.07],[.47,.072],[.455,.03],[.455,0]],M.steel,.135);tube(.008,.45,.52,M.steel,.135);ball(.034,glow,0,.135,.535);
   plate([[-.14,.19],[0,.23],[-.19,.34],[-.17,.24]],.014,M.white,.005);
   for(const k of [-1,1]){plate([[-.16,.14],[-.02,.135],[-.2,.075]],.008,M.white,.004,k*.09);ball(.02,glow,k*.099,.135,.025);part(new THREE.TorusGeometry(.028,.007,10,22),M.steel,[k*.099,.135,.025],[0,Math.PI/2,0])}
   tube(.006,-.25,-.17,M.steel,.135);ball(.02,glow,0,.135,-.255);
  }else{ // Colony blaster: chunky industrial tool-gun
   const glow=lit(0x4fe6f2,1.7);pistolGrip(M.orange,M.gun);
   plate([[-.15,.045],[-.17,.16],[-.11,.2],[.17,.2],[.24,.15],[.24,.045]],.096,M.gun,.016);
   for(const k of [-1,1]){plate([[-.11,.085],[.03,.085],[.06,.165],[-.1,.165]],.008,M.orange,.005,k*.066);for(let i=0;i<3;i++)box(.008,.07,.016,M.black,k*.068,.12,.1+i*.038,.45)}
   box(.05,.03,.2,M.black,0,.228,0);box(.016,.034,.02,M.steel,0,.258,-.08);box(.016,.034,.02,M.steel,0,.258,.08);
   turn([[.23,.03],[.24,.072],[.32,.068],[.33,.042],[.4,.042],[.41,.064],[.47,.06],[.47,.035]],M.black,.122);
   ring(.072,.01,M.orange,.122,.28);ring(.033,.009,glow,.122,.472);
   tube(.034,.11,.23,glow,.015);for(const z of [.11,.17,.23])ring(.039,.008,M.steel,.015,z);
   screws(.064,[[.07,-.13],[.175,-.09],[.07,.2],[.175,.14]]);
  }
 };
}
