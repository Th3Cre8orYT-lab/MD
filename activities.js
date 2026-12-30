// Optional Copper-9 side activities. All progress is local to this browser.
const $a = id => document.getElementById(id);
const KEY = 'copper9-arcade-v1';
const fresh = () => ({tokens:0,totalRuns:0,bests:{memory:0,signal:0,scrap:0,dash:0,sweep:0},dailyDate:'',dailyRuns:0,dailyClaimed:false,achievements:[]});
let stats = fresh(), currentCleanup = null, returnTarget = 'menu';
try { stats = {...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch (_) {}
function save(){ try{localStorage.setItem(KEY,JSON.stringify(stats));}catch(_){} }
function dayKey(){return new Date().toISOString().slice(0,10);}
function resetDaily(){const today=dayKey();if(stats.dailyDate!==today){stats.dailyDate=today;stats.dailyRuns=0;stats.dailyClaimed=false;save();}}
function unlock(id){if(!stats.achievements.includes(id))stats.achievements.push(id);}
const achievements=[
 ['first','FIRST SIGNAL','Complete your first arcade run.'],
 ['veteran','ARCADE REGULAR','Complete 10 arcade runs.'],
 ['memory','SHARP MEMORY','Clear the memory grid.'],
 ['signal','SIGNAL MASTER','Reach a sequence of 8.'],
 ['scrap','SCRAP MAGNET','Collect 25 scrap in Scrap Rush.'],
 ['daily','DAILY DUTY','Finish today’s two-run directive.'],
 ['dash','DODGE PROTOCOL','Score 20 or more in Drone Dash.'],
 ['sweep','SIGNAL PURGE','Score 15 or more in Solver Sweep.']
];
const overlay=document.createElement('div');overlay.id='activityHub';overlay.innerHTML=`
 <section class="arcade-shell" role="dialog" aria-modal="true" aria-label="Copper-9 Arcade">
  <header class="arcade-top"><div><div class="arcade-kicker">JCJENSON RECREATION TERMINAL</div><div class="arcade-title">COPPER-9 ARCADE</div><p class="arcade-sub">Take a break from the wasteland. Earn arcade tokens and set personal records.</p></div><button class="arcade-close" id="arcadeClose" aria-label="Close">×</button></header>
  <div class="arcade-stats"><div class="arcade-stat"><b id="arcadeTokens">0</b><small>ARCADE TOKENS</small></div><div class="arcade-stat"><b id="arcadeRuns">0</b><small>RUNS PLAYED</small></div><div class="arcade-stat"><b id="arcadeBest">0</b><small>BEST RECORD</small></div></div>
  <div class="arcade-daily"><b>DAILY DIRECTIVE // TWO RUNS</b><p id="arcadeDaily">Complete two arcade games today to earn 30 bonus tokens.</p></div>
  <div class="arcade-games">
   <button class="arcade-game" data-game="memory"><span class="arcade-icon">▦</span><b>DRONE MEMORY</b><small>Match all 8 pairs with as few moves as possible.</small></button>
   <button class="arcade-game" data-game="signal"><span class="arcade-icon">◈</span><b>SIGNAL TRACE</b><small>Repeat the growing signal sequence. How far can you get?</small></button>
   <button class="arcade-game" data-game="scrap"><span class="arcade-icon">✦</span><b>SCRAP RUSH</b><small>Collect as many drifting scrap nodes as you can in 20 seconds.</small></button>
   <button class="arcade-game" data-game="dash"><span class="arcade-icon">▰</span><b>DRONE DASH</b><small>Dodge Solver hazards across three lanes and survive for 30 seconds.</small></button>
   <button class="arcade-game" data-game="sweep"><span class="arcade-icon">⌁</span><b>SOLVER SWEEP</b><small>Tap corrupted Solver signals. Avoid friendly drone signals for 20 seconds.</small></button>
  </div>
  <div class="arcade-view" id="arcadeView"><h3>SELECT AN ACTIVITY</h3><p>Three quick activities are available. Your best records and arcade tokens save on this device.</p></div>
  <div class="arcade-achievements" id="arcadeAchievements"></div>
 </section>`;
document.body.appendChild(overlay);
function renderStats(){
 resetDaily();
 $a('arcadeTokens').textContent=stats.tokens;
 $a('arcadeRuns').textContent=stats.totalRuns;
 $a('arcadeBest').textContent=Math.max(0,...Object.values(stats.bests));
 const left=Math.max(0,2-stats.dailyRuns);
 $a('arcadeDaily').textContent=stats.dailyClaimed?'Directive complete. +30 bonus tokens secured.':`Complete ${left} more arcade run${left===1?'':'s'} today to earn 30 bonus tokens. (${stats.dailyRuns}/2)`;
 $a('arcadeAchievements').innerHTML=achievements.map(([id,name])=>`<span class="arcade-achievement ${stats.achievements.includes(id)?'unlocked':''}">${stats.achievements.includes(id)?'✓ ':'◇ '}${name}</span>`).join('');
}
function view(html){$a('arcadeView').innerHTML=html;}
function stopGame(){if(currentCleanup){currentCleanup();currentCleanup=null;}}
function finish(kind,score,extra={}){
 stats.totalRuns++;stats.tokens+=Math.max(1,Math.floor(score));stats.bests[kind]=Math.max(stats.bests[kind]||0,score);
 resetDaily();stats.dailyRuns++;
 unlock('first');if(stats.totalRuns>=10)unlock('veteran');
 if(kind==='memory'&&extra.cleared)unlock('memory');
 if(kind==='signal'&&score>=8)unlock('signal');
 if(kind==='scrap'&&score>=25)unlock('scrap');
 if(kind==='dash'&&score>=20)unlock('dash');
 if(kind==='sweep'&&score>=15)unlock('sweep');
 if(stats.dailyRuns>=2&&!stats.dailyClaimed){stats.dailyClaimed=true;stats.tokens+=30;unlock('daily');}
 save();renderStats();
}
function startMemory(){
 stopGame();
 const icons=['⚙','✦','❄','☠','◆','◈','✚','⌁'];
 const deck=[...icons,...icons].sort(()=>Math.random()-.5);
 let first=-1,locked=false,moves=0,matched=0,done=false;
 view(`<h3>DRONE MEMORY</h3><p>Find all eight matching pairs. Moves: <b id="memoryMoves">0</b> · Pairs: <b id="memoryPairs">0/8</b></p><div class="memory-board" id="memoryBoard">${deck.map((_,i)=>`<button class="memory-card" data-card="${i}" aria-label="Hidden card">?</button>`).join('')}</div><div class="arcade-result" id="memoryResult"></div><button class="arcade-secondary" id="memoryRestart">SHUFFLE AGAIN</button>`);
 const board=$a('memoryBoard');
 const onClick=e=>{const b=e.target.closest('[data-card]');if(!b||locked||done||b.classList.contains('matched')||b.textContent!=='?')return;const i=Number(b.dataset.card);b.textContent=deck[i];b.dataset.face='1';if(first<0){first=i;return;}moves++;$a('memoryMoves').textContent=moves;const other=board.querySelector(`[data-card="${first}"]`);if(deck[first]===deck[i]){b.classList.add('matched');other.classList.add('matched');matched++;$a('memoryPairs').textContent=matched+'/8';first=-1;if(matched===8){done=true;const score=Math.max(10,100-moves);$a('memoryResult').textContent='GRID CLEARED // '+score+' TOKENS';finish('memory',score,{cleared:true});}}else{locked=true;const old=first;first=-1;setTimeout(()=>{const a=board.querySelector(`[data-card="${old}"]`);if(a){a.textContent='?';delete a.dataset.face;}b.textContent='?';delete b.dataset.face;locked=false;},650);}};
 board.addEventListener('click',onClick);
 $a('memoryRestart').addEventListener('click',startMemory);
 currentCleanup=()=>board.removeEventListener('click',onClick);
}
function startSignal(){
 stopGame();let sequence=[],step=0,round=0,playing=false,done=false;const colors=['#ef6479','#75e8f2','#ffd36d','#a98cff'];
 view(`<h3>SIGNAL TRACE</h3><p>Watch the lights, then repeat the sequence. Each round adds one signal.</p><div class="arcade-result" id="signalStatus">READY // START ROUND</div><div class="signal-pads">${colors.map((c,i)=>`<button class="signal-pad" data-pad="${i}" style="background:${c}33;color:${c}" aria-label="Signal ${i+1}"></button>`).join('')}</div><button class="arcade-action" id="signalStart">START SIGNAL</button><button class="arcade-secondary" id="signalAgain">RESTART</button>`);
 const pads=[...$a('arcadeView').querySelectorAll('[data-pad]')];
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function light(i){pads[i].classList.add('lit');await delay(360);pads[i].classList.remove('lit');await delay(130);}
 async function next(){if(done)return;playing=true;step=0;round++;$a('signalStatus').textContent='ROUND '+round+' // WATCH';for(const n of sequence){await light(n);if(done)return;}playing=false;$a('signalStatus').textContent='YOUR TURN // '+round+' SIGNALS';}
 function press(i){if(playing||done||!sequence.length)return;light(i);if(i!==sequence[step]){done=true;const score=round-1;$a('signalStatus').textContent='SIGNAL LOST // BEST STREAK '+score;finish('signal',score);return;}step++;if(step===sequence.length){$a('signalStatus').textContent='SIGNAL ACCEPTED';setTimeout(()=>{if(!done){sequence.push(Math.floor(Math.random()*4));next();}},500);}}
 pads.forEach((b,i)=>b.addEventListener('click',()=>press(i)));
 const begin=()=>{if(done)return;sequence=[Math.floor(Math.random()*4)];round=0;next();};
 $a('signalStart').addEventListener('click',begin);$a('signalAgain').addEventListener('click',startSignal);
 currentCleanup=()=>{done=true;};
}
function startScrap(){
 stopGame();let score=0,left=20,ended=false,timer=null,spawner=null;
 view(`<h3>SCRAP RUSH</h3><p>Tap the glowing scrap nodes before they disappear. Time: <b id="scrapTime">20</b>s · Collected: <b id="scrapScore">0</b></p><div class="scrap-field" id="scrapField"></div><div class="arcade-result" id="scrapResult">READY // START WHEN YOU ARE</div><button class="arcade-action" id="scrapStart">START 20-SECOND RUN</button>`);
 const field=$a('scrapField');
 function spawn(){if(ended)return;const t=document.createElement('button');t.className='scrap-target';t.setAttribute('aria-label','Collect scrap');t.style.left=Math.random()*Math.max(0,field.clientWidth-45)+'px';t.style.top=Math.random()*Math.max(0,field.clientHeight-45)+'px';t.addEventListener('click',()=>{if(ended)return;score++;$a('scrapScore').textContent=score;t.remove();});field.appendChild(t);setTimeout(()=>t.remove(),850);}
 function end(){if(ended)return;ended=true;clearInterval(timer);clearInterval(spawner);field.innerHTML='';$a('scrapResult').textContent='RUN COMPLETE // '+score+' SCRAP COLLECTED';finish('scrap',score);}
 $a('scrapStart').addEventListener('click',()=>{if(timer)return;ended=false;left=20;spawn();spawner=setInterval(spawn,520);timer=setInterval(()=>{left--;$a('scrapTime').textContent=left;if(left<=0)end();},1000);});
 currentCleanup=()=>{ended=true;clearInterval(timer);clearInterval(spawner);};
}

function startDash(){
 stopGame();let lane=1,score=0,left=30,ended=false,tickTimer=null,clockTimer=null,rows=[];
 view(`<h3>DRONE DASH</h3><p>Dodge the Solver hazards. Score: <b id="dashScore">0</b> · Time: <b id="dashTime">30</b>s</p><div class="dash-board" id="dashBoard"><div class="dash-lanes"><i></i><i></i><i></i></div><div class="dash-player" id="dashPlayer">◆</div><div class="dash-hazards" id="dashHazards"></div></div><div class="dash-controls"><button class="arcade-secondary" id="dashLeft">◀ LEFT</button><button class="arcade-secondary" id="dashRight">RIGHT ▶</button></div><div class="arcade-result" id="dashResult">READY // DODGE TO SURVIVE</div><button class="arcade-action" id="dashStart">START RUN</button>`);
 const board=$a('dashBoard'),player=$a('dashPlayer'),hazards=$a('dashHazards');
 function draw(){player.style.left=(lane*33.333+16.666)+'%';hazards.innerHTML=rows.map(h=>'<span class="dash-hazard" style="left:'+(h.lane*33.333+16.666)+'%;top:'+(h.row*24+4)+'%">✕</span>').join('')}
 function move(n){if(ended)return;lane=Math.max(0,Math.min(2,lane+n));draw()}
 const key=e=>{if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'||e.key.toLowerCase()==='d'){e.preventDefault();move(1)}};
 document.addEventListener('keydown',key);
 $a('dashLeft').onclick=()=>move(-1);$a('dashRight').onclick=()=>move(1);
 function end(hit=false){if(ended)return;ended=true;clearInterval(tickTimer);clearInterval(clockTimer);$a('dashResult').textContent=(hit?'SIGNAL HIT // ':'RUN COMPLETE // ')+score+' DODGES';finish('dash',score)}
 function tick(){if(ended)return;for(const h of rows)h.row++;if(rows.some(h=>h.row>=3&&h.lane===lane)){end(true);return}rows=rows.filter(h=>h.row<4);if(Math.random()<.9)rows.push({lane:Math.floor(Math.random()*3),row:0});score+=1;$a('dashScore').textContent=score;draw()}
 $a('dashStart').onclick=()=>{if(tickTimer)return;ended=false;score=0;left=30;rows=[];draw();tickTimer=setInterval(tick,520);clockTimer=setInterval(()=>{left--;$a('dashTime').textContent=left;if(left<=0)end()},1000)};
 currentCleanup=()=>{ended=true;clearInterval(tickTimer);clearInterval(clockTimer);document.removeEventListener('keydown',key)};
}
function startSweep(){
 stopGame();let score=0,left=20,ended=false,timer=null,spawnTimer=null,active=-1,serial=0;
 view(`<h3>SOLVER SWEEP</h3><p>Tap red corrupted signals (+1). Avoid cyan friendly drones (-2). Score: <b id="sweepScore">0</b> · Time: <b id="sweepTime">20</b>s</p><div class="sweep-grid" id="sweepGrid">${Array.from({length:9},(_,i)=>'<button class="sweep-cell" data-cell="'+i+'" aria-label="Signal slot"></button>').join('')}</div><div class="arcade-result" id="sweepResult">READY // WAIT FOR THE RED SIGNAL</div><button class="arcade-action" id="sweepStart">START SWEEP</button>`);
 const cells=[...$a('sweepGrid').querySelectorAll('[data-cell]')];
 function clear(){cells.forEach(b=>{b.className='sweep-cell';b.textContent='';b.dataset.kind=''});active=-1}
 function spawn(){if(ended)return;clear();active=Math.floor(Math.random()*9);const b=cells[active],friendly=Math.random()<.28;b.dataset.kind=friendly?'friendly':'solver';b.classList.add(friendly?'friendly':'solver');b.textContent=friendly?'◆':'✕';const stamp=++serial;setTimeout(()=>{if(!ended&&stamp===serial)clear()},620)}
 function tap(e){const b=e.currentTarget;if(ended||!b.dataset.kind)return;if(b.dataset.kind==='solver')score++;else score=Math.max(0,score-2);$a('sweepScore').textContent=score;clear();serial++}
 cells.forEach(b=>b.addEventListener('click',tap));
 function end(){if(ended)return;ended=true;clearInterval(timer);clearInterval(spawnTimer);clear();$a('sweepResult').textContent='SWEEP COMPLETE // '+score+' POINTS';finish('sweep',score)}
 $a('sweepStart').onclick=()=>{if(timer)return;ended=false;score=0;left=20;serial++;$a('sweepScore').textContent='0';spawn();spawnTimer=setInterval(spawn,760);timer=setInterval(()=>{left--;$a('sweepTime').textContent=left;if(left<=0)end()},1000)};
 currentCleanup=()=>{ended=true;clearInterval(timer);clearInterval(spawnTimer);serial++;cells.forEach(b=>b.removeEventListener('click',tap))};
}

function open(target){
 returnTarget=target;stopGame();renderStats();overlay.classList.add('open');document.body.classList.add('arcade-open');
 view('<h3>SELECT AN ACTIVITY</h3><p>Play an arcade activity to earn tokens, build your streak and unlock achievement stamps. These rewards are separate from combat scrap.</p>');
}
function close(){stopGame();overlay.classList.remove('open');document.body.classList.remove('arcade-open');}
document.addEventListener('click',e=>{
 if(e.target.closest('#activityHubBtn'))open('menu');
 if(e.target.closest('#pauseActivityBtn'))open('pause');
 if(e.target.closest('#arcadeClose')||e.target===overlay)close();
 const game=e.target.closest('[data-game]');if(game){if(game.dataset.game==='memory')startMemory();if(game.dataset.game==='signal')startSignal();if(game.dataset.game==='scrap')startScrap();if(game.dataset.game==='dash')startDash();if(game.dataset.game==='sweep')startSweep();}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay.classList.contains('open'))close();});
renderStats();
