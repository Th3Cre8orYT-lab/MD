// Standalone 2D pixel-art survival mode for Copper-9. Independent save; does not overwrite 3D progress.
(()=>{
 const $=id=>document.getElementById(id),root=$('pixel2d'),canvas=$('pixel2dCanvas'),ctx=canvas.getContext('2d',{alpha:false});
 if(!root||!canvas||!ctx)return;
 const W=480,H=270,T=16,saveKey='copper9-2d-save';
 let opened=false,running=false,raf=0,last=0,elapsed=0,score=0,kills=0,wave=1,health=100,scrap=0,attackCd=0,spawnCd=0,invuln=0;
 const keys=new Set(),touch={x:0,y:0,attack:false};
 const player={x:W/2,y:H/2,w:11,h:13,speed:92,face:1};
 let enemies=[],drops=[],walls=[];
 let best=0;try{best=Number(JSON.parse(localStorage.getItem(saveKey)||'{}').best)||0}catch(_){}
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function reset(){elapsed=0;score=0;kills=0;wave=1;health=100;scrap=0;attackCd=0;spawnCd=1;invuln=0;player.x=W/2;player.y=H/2;enemies=[];drops=[];walls=[{x:54,y:55,w:55,h:16},{x:350,y:65,w:65,h:18},{x:110,y:190,w:48,h:18},{x:350,y:190,w:60,h:16},{x:220,y:35,w:18,h:38},{x:235,y:205,w:20,h:30}];for(let i=0;i<4;i++)spawnEnemy()}
 function spawnEnemy(){const side=Math.floor(Math.random()*4);const e={x:side===0?12:side===1?W-12:Math.random()*W,y:side===2?12:side===3?H-12:Math.random()*H,hp:2,speed:25+Math.random()*10,hit:0};if(Math.hypot(e.x-player.x,e.y-player.y)<75)e.x=20;enemies.push(e)}
 function rectHit(x,y,w,h,r){return x<r.x+r.w&&x+w>r.x&&y<r.y+r.h&&y+h>r.y}
 function moveEntity(e,dx,dy){const ox=e.x,oy=e.y;e.x=clamp(e.x+dx,7,W-7);for(const w of walls)if(rectHit(e.x-5,e.y-6,10,12,w)){e.x=ox;break}e.y=clamp(e.y+dy,10,H-8);for(const w of walls)if(rectHit(e.x-5,e.y-6,10,12,w)){e.y=oy;break}}
 function attack(){if(!running||attackCd>0)return;attackCd=.34;let hit=0;for(const e of enemies){const dx=e.x-player.x,dy=e.y-player.y;if(Math.hypot(dx,dy)<27&&dx*player.face>-8){e.hp--;e.hit=.14;hit++;if(e.hp<=0){kills++;score+=10;drops.push({x:e.x,y:e.y,life:9});}}}enemies=enemies.filter(e=>e.hp>0);if(hit)score+=hit}
 function drawDrone(x,y,body= '#c6d9df',accent='#75e8f2',scale=1){const s=scale;ctx.fillStyle='#182331';ctx.fillRect(x-6*s,y-4*s,12*s,10*s);ctx.fillStyle=body;ctx.fillRect(x-5*s,y-5*s,10*s,9*s);ctx.fillStyle=accent;ctx.fillRect(x-4*s,y-2*s,3*s,2*s);ctx.fillRect(x+1*s,y-2*s,3*s,2*s);ctx.fillStyle='#eafaff';ctx.fillRect(x-2*s,y+4*s,4*s,2*s);ctx.fillStyle='#25384a';ctx.fillRect(x-5*s,y+6*s,3*s,3*s);ctx.fillRect(x+2*s,y+6*s,3*s,3*s)}
 function draw(){ctx.fillStyle='#101c2b';ctx.fillRect(0,0,W,H);for(let y=0;y<H;y+=T)for(let x=0;x<W;x+=T){ctx.fillStyle=((x/T+y/T)%2)?'#17283a':'#1a2c3d';ctx.fillRect(x,y,T,T);ctx.fillStyle='#294354';ctx.fillRect(x+2,y+2,1,1)}
  ctx.fillStyle='#263d50';walls.forEach(w=>{ctx.fillRect(w.x,w.y,w.w,w.h);ctx.fillStyle='#456276';ctx.fillRect(w.x,w.y,w.w,3);ctx.fillStyle='#263d50'});
  drops.forEach(d=>{ctx.fillStyle='#ffd36d';ctx.fillRect(d.x-3,d.y-3,6,6);ctx.fillStyle='#fff0b2';ctx.fillRect(d.x-1,d.y-1,2,2)});
  enemies.forEach(e=>{ctx.fillStyle='#ff526d';ctx.fillRect(e.x-6,e.y-6,12,12);ctx.fillStyle='#4a1727';ctx.fillRect(e.x-4,e.y-3,8,6);ctx.fillStyle='#ffdce2';ctx.fillRect(e.x-3,e.y-2,2,2);ctx.fillRect(e.x+1,e.y-2,2,2);if(e.hit>0){ctx.strokeStyle='#fff';ctx.strokeRect(e.x-7,e.y-7,14,14)}});
  if(invuln<=0||Math.floor(elapsed*14)%2===0)drawDrone(player.x,player.y,'#c8d6df','#75e8f2');
  if(attackCd>.2){ctx.strokeStyle='#fff0a3';ctx.lineWidth=2;ctx.beginPath();ctx.arc(player.x+player.face*13,player.y,13,-1,1);ctx.stroke()}
  ctx.fillStyle='#07111d';ctx.fillRect(0,0,W,25);ctx.fillStyle='#75e8f2';ctx.font='bold 9px monospace';ctx.fillText('COPPER-9 // 2D SURVIVAL',9,11);ctx.fillStyle='#dceaf4';ctx.fillText('HP '+Math.ceil(health)+'%',9,21);ctx.fillText('WAVE '+wave,170,16);ctx.fillText('SCRAP '+scrap,235,16);ctx.fillText('SCORE '+score,330,16);ctx.fillText('KOs '+kills,420,16);
  if(!running){ctx.fillStyle='#020711bb';ctx.fillRect(0,25,W,H-25);ctx.fillStyle='#75e8f2';ctx.textAlign='center';ctx.font='bold 19px monospace';ctx.fillText(health<=0?'DRONE OFFLINE':'COPPER-9 SURVIVAL',W/2,H/2-15);ctx.fillStyle='#e5f1fa';ctx.font='10px monospace';ctx.fillText(health<=0?'Tap REBOOT to try again':'Tap START to deploy',W/2,H/2+5);ctx.fillText('MOVE: WASD / ARROWS   ATTACK: SPACE',W/2,H/2+22);ctx.textAlign='left'}
 }
 function frame(now){if(!opened)return;const dt=Math.min(.04,(now-last)/1000||0);last=now;if(running)update(dt);draw();raf=requestAnimationFrame(frame)}
 function update(dt){elapsed+=dt;attackCd=Math.max(0,attackCd-dt);invuln=Math.max(0,invuln-dt);spawnCd-=dt;const mx=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0)+touch.x;const my=(keys.has('ArrowDown')||keys.has('s')?1:0)-(keys.has('ArrowUp')||keys.has('w')?1:0)+touch.y;const mag=Math.hypot(mx,my)||1;if(mx)player.face=Math.sign(mx);moveEntity(player,mx/mag*player.speed*dt,my/mag*player.speed*dt);if(keys.has(' ')||touch.attack)attack();
  if(spawnCd<=0&&enemies.length<Math.min(5+wave*2,18)){spawnEnemy();spawnCd=Math.max(.65,2.2-wave*.12)}
  for(const e of enemies){e.hit=Math.max(0,e.hit-dt);const dx=player.x-e.x,dy=player.y-e.y,d=Math.hypot(dx,dy)||1;if(d>11){moveEntity(e,dx/d*e.speed*dt,dy/d*e.speed*dt)}else if(invuln<=0){health=Math.max(0,health-18*dt);invuln=.25}}
  drops.forEach(d=>{d.life-=dt;if(Math.hypot(d.x-player.x,d.y-player.y)<17){d.life=-1;scrap++;score+=3}});drops=drops.filter(d=>d.life>0);
  const nextWave=1+Math.floor(kills/6);if(nextWave>wave){wave=nextWave;health=Math.min(100,health+15)}
  if(health<=0){running=false;best=Math.max(best,score);try{localStorage.setItem(saveKey,JSON.stringify({best,score,scrap,kills}))}catch(_){}$('pixel2dBest').textContent='BEST '+best}
 }
 function open(){opened=true;root.classList.add('open');document.body.classList.add('pixel2d-open');last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);$('pixel2dBest').textContent='BEST '+best}
 function close(){opened=false;running=false;root.classList.remove('open');document.body.classList.remove('pixel2d-open');cancelAnimationFrame(raf);keys.clear();touch.x=touch.y=0;touch.attack=false}
 function start(){reset();running=true;last=performance.now()}
 $('pixel2dOpen')?.addEventListener('click',open);$('pausePixel2dOpen')?.addEventListener('click',open);$('pixel2dClose')?.addEventListener('click',close);$('pixel2dStart')?.addEventListener('click',()=>{if(!running)start()});$('pixel2dReboot')?.addEventListener('click',start);
 document.addEventListener('keydown',e=>{if(!opened)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key);if(e.key==='Escape')close()});
 document.addEventListener('keyup',e=>keys.delete(e.key));
 root.querySelectorAll('[data-move]').forEach(b=>{const v=b.dataset.move;const down=e=>{e.preventDefault();if(v==='left')touch.x=-1;if(v==='right')touch.x=1;if(v==='up')touch.y=-1;if(v==='down')touch.y=1};const up=e=>{e.preventDefault();if(v==='left'&&touch.x<0||v==='right'&&touch.x>0)touch.x=0;if(v==='up'&&touch.y<0||v==='down'&&touch.y>0)touch.y=0};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('pointerleave',up)});
 const atk=$('pixel2dAttack');atk?.addEventListener('pointerdown',e=>{e.preventDefault();touch.attack=true});['pointerup','pointercancel','pointerleave'].forEach(n=>atk?.addEventListener(n,()=>touch.attack=false));
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&opened)running=false});
 draw();
 window.Copper9Pixel2D={open,close};
})();