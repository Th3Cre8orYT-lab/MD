// Friends list and game invites. Each browser gets a friend code; messages travel over
// Supabase Realtime, so both players need the game open. No database tables are needed.
const KEY='copper9-friends',LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',ID=/^[A-Z2-9]{8}$/;
const cleanName=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,16)||'Drone';

export function createFriends({client,panel,inviteRoom,joinRoom,toast}){
 let data={};try{data=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
 if(!ID.test(data.id))data.id=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>LETTERS[n%LETTERS.length]).join('');
 data.name=cleanName(data.name);data.friends=Array.isArray(data.friends)?data.friends:[];data.asked=Array.isArray(data.asked)?data.asked:[];
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}};save();
 const waiting=new Map();

 const make=(tag,props={},...kids)=>{const el=Object.assign(document.createElement(tag),props);el.append(...kids);return el};
 const button=(text,fn)=>make('button',{type:'button',className:'secondary-btn',textContent:text,onclick:fn});
 const status=make('p'),list=make('div');
 const nameInput=make('input',{value:data.name,maxLength:16,ariaLabel:'Your name',className:'friend-input'});
 nameInput.onchange=()=>{data.name=cleanName(nameInput.value);nameInput.value=data.name;save()};
 const codeInput=make('input',{maxLength:8,placeholder:'FRIEND CODE',autocomplete:'off',spellcheck:false,ariaLabel:'Friend code',className:'friend-input'});
 const copy=button('COPY',()=>navigator.clipboard?.writeText(data.id).then(()=>say('Code copied.'),()=>say('Press and hold your code to copy it.')));
 panel.append(
  make('p',{textContent:'Your name'}),nameInput,
  make('div',{className:'friend-row'},make('p',{},'Your friend code: ',make('b',{textContent:data.id})),copy),
  make('div',{className:'friend-row'},codeInput,button('ADD',add)),
  list,status);
 const say=text=>{status.textContent=text};

 // Each player marks themself present on their own channel; friends only watch it.
 const online=new Set(),watching=new Map(),summary=panel.parentNode.querySelector('summary');
 function watch(){
  for(const [id,channel] of watching)if(!data.friends.some(f=>f.id===id)){client.removeChannel(channel);watching.delete(id);online.delete(id)}
  for(const f of data.friends){
   if(watching.has(f.id))continue;
   const channel=client.channel('c9-here-'+f.id);watching.set(f.id,channel);
   channel.on('presence',{event:'sync'},()=>{
    const here=Object.keys(channel.presenceState()).length>0;
    if(here===online.has(f.id))return;
    here?online.add(f.id):online.delete(f.id);render();
   }).subscribe(state=>{if(state!=='SUBSCRIBED'&&online.delete(f.id))render()});
  }
 }
 function render(){
  if(summary)summary.textContent=online.size?`FRIENDS (${online.size} ONLINE)`:'FRIENDS';
  list.replaceChildren(...data.friends.map(f=>make('div',{className:'friend-row'},make('p',{},f.name,
    make('small',{className:online.has(f.id)?'friend-state online':'friend-state',textContent:online.has(f.id)?'● Online':'○ Offline'})),
   button('INVITE',()=>invite(f)),
   button('✕',()=>{if(confirm('Remove '+f.name+' from your friends?')){data.friends=data.friends.filter(x=>x.id!==f.id);save();watch();render()}}))));
 }
 function remember(id,name){
  data.friends=data.friends.filter(f=>f.id!==id);data.friends.push({id,name:cleanName(name)});
  data.asked=data.asked.filter(x=>x!==id);save();watch();render();
 }

 // Send one message to another player's inbox.
 function send(to,message){
  return new Promise(resolve=>{
   const channel=client.channel('c9-user-'+to);let done=false;
   const finish=ok=>{if(done)return;done=true;clearTimeout(timer);client.removeChannel(channel);resolve(ok)};
   const timer=setTimeout(()=>finish(false),8000);
   channel.subscribe(async state=>{
    if(state==='SUBSCRIBED')finish(await channel.send({type:'broadcast',event:'msg',payload:{...message,from:data.id,name:data.name}})==='ok');
    else if(state==='CHANNEL_ERROR'||state==='TIMED_OUT')finish(false);
   });
  });
 }
 // A friend's game answers "seen" straight away; silence means they are not online.
 async function sendAndWait(f,message,sent){
  say('Sending…');
  if(!await send(f.id,message)){say('Could not reach the online service. Check your connection.');return}
  say(sent);
  clearTimeout(waiting.get(f.id));
  waiting.set(f.id,setTimeout(()=>say(`${f.name||'That player'} did not answer. They need the game open.`),7000));
 }
 function add(){
  const id=codeInput.value.trim().toUpperCase();
  if(!ID.test(id)){say('Friend codes have 8 letters and numbers.');return}
  if(id===data.id){say('That is your own code.');return}
  if(data.friends.some(f=>f.id===id)){say('You are already friends.');return}
  data.asked=[...data.asked.filter(x=>x!==id),id].slice(-20);save();codeInput.value='';
  sendAndWait({id},{type:'request'},'Friend request sent.');
 }
 async function invite(f){
  say('Opening a room…');
  const room=await inviteRoom();
  if(!room.code){say(room.problem);return}
  sendAndWait(f,{type:'invite',code:room.code,map:room.map},`Invite sent to ${f.name}. Press start when you are ready.`);
 }

 function ask(text,yes,onYes){
  document.getElementById('friendAsk')?.remove();
  const box=make('div',{id:'friendAsk',className:'friend-ask'},make('p',{textContent:text}));
  box.append(button(yes,()=>{box.remove();onYes()}),button('NO THANKS',()=>box.remove()));
  document.body.append(box);
  if(document.pointerLockElement)document.exitPointerLock();
 }
 function receive(m){
  if(!m||!ID.test(m.from)||m.from===data.id)return;
  const name=cleanName(m.name),friend=data.friends.find(f=>f.id===m.from);
  if(m.type==='seen'){clearTimeout(waiting.get(m.from));return}
  if(m.type==='request'){
   send(m.from,{type:'seen'});
   if(friend){send(m.from,{type:'accept'});return}
   ask(`${name} wants to be your friend.`,'ACCEPT',()=>{remember(m.from,name);send(m.from,{type:'accept'});toast('FRIEND ADDED')});
  }else if(m.type==='accept'){
   if(!data.asked.includes(m.from))return;
   clearTimeout(waiting.get(m.from));remember(m.from,name);say(`${name} is now your friend.`);toast('FRIEND ADDED');
  }else if(m.type==='invite'&&friend){
   if(!/^[A-Z0-9]{5}$/.test(m.code)||!Number.isInteger(m.map)||m.map<0||m.map>30)return;
   send(m.from,{type:'seen'});
   ask(`${friend.name} invited you to their game.`,'JOIN',()=>joinRoom(m.code,m.map));
  }
 }
 render();watch();
 const here=client.channel('c9-here-'+data.id);
 here.subscribe(state=>{if(state==='SUBSCRIBED')here.track({at:Date.now()})});
 client.channel('c9-user-'+data.id).on('broadcast',{event:'msg'},({payload})=>receive(payload)).subscribe(state=>{
  if(state==='CHANNEL_ERROR'||state==='TIMED_OUT')say('Friends are offline right now. Reload to try again.');
 });
}
