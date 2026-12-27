import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://ebrsrniiwlusgpxrjzyx.supabase.co','sb_publishable_xeeoNvluFJ51yqd9lXMK-w_0Q-HRoak');
const $=id=>document.getElementById(id),type=$('modelAssetType'),weaponWrap=$('modelWeaponWrap'),characterWrap=$('modelCharacterWrap'),enemyWrap=$('modelEnemyWrap'),fileInput=$('modelGlbFile'),publish=$('modelPublish'),status=$('modelManagerStatus'),musicFile=$('musicFile'),musicPublish=$('musicPublish'),musicStatus=$('musicManagerStatus');
const say=s=>{if(status)status.textContent=s};
function updateFields(){const mode=type?.value||'character';if(weaponWrap)weaponWrap.hidden=mode!=='weapon';if(characterWrap)characterWrap.hidden=mode!=='character';if(enemyWrap)enemyWrap.hidden=mode!=='enemy';}
type?.addEventListener('change',updateFields);updateFields();
const weaponByCharacter={worker:'worker-blaster',uzi:'uzi-railgun',n:'n-sword',v:'v-knife',j:'j-sidearm',doll:'doll-dagger',cyn:'cyn-blade',tessa:'tessa-white-blade'};
const weaponCharacterById=Object.fromEntries(Object.entries(weaponByCharacter).map(([character,id])=>[id,character]));
const weaponSelect=$('modelWeapon'),weaponCharacter=$('modelWeaponCharacter');
weaponCharacter?.addEventListener('change',()=>{if(weaponSelect)weaponSelect.value=weaponByCharacter[weaponCharacter.value]||weaponByCharacter.worker;});
weaponSelect?.addEventListener('change',()=>{if(weaponCharacter)weaponCharacter.value=weaponCharacterById[weaponSelect.value]||'worker';});
if(weaponSelect&&weaponCharacter)weaponSelect.value=weaponByCharacter[weaponCharacter.value]||weaponByCharacter.worker;

async function verifyAdmin(){
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError)throw authError;
 if(!user)throw new Error('Sign in with an administrator account first.');
 const {data,error}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('This account is not listed as a Studio Admin.');
 publish.disabled=false;if(musicPublish)musicPublish.disabled=false;say('ADMIN VERIFIED — choose a GLB file to publish.');if(musicStatus)musicStatus.textContent='ADMIN VERIFIED — choose an audio file to publish.';
}
verifyAdmin().catch(e=>{say('ADMIN CHECK: '+(e.message||String(e)));if(musicStatus)musicStatus.textContent='ADMIN CHECK: '+(e.message||String(e));});
publish?.addEventListener('click',async()=>{
 const file=fileInput?.files?.[0];
 if(!file){say('Choose a .glb file first.');return}
 if(!/\.glb$/i.test(file.name)){say('Only .glb files are supported.');return}
 if(file.size>40*1024*1024){say('The GLB must be smaller than 40 MB.');return}
 publish.disabled=true;
 try{
  await verifyAdmin();
  const mode=type.value;
  const isWeapon=mode==='weapon',isEnemy=mode==='enemy';
  const characterId=isWeapon?$('modelWeaponCharacter')?.value:null;
  const selectedWeaponId=isWeapon?$('modelWeapon').value:null;
  const id=isEnemy?$('modelEnemy').value:isWeapon?selectedWeaponId:$('modelCharacter').value;
  const folder=isEnemy?'enemies':isWeapon?'weapons':'characters',path=folder+'/'+id+'--'+Date.now()+'.glb';
  say('Uploading '+file.name+'…');
  const {error}=await supabase.storage.from('game-models').upload(path,file,{upsert:false,contentType:'model/gltf-binary',cacheControl:'0'});
  if(error)throw error;
  fileInput.value='';
  say(isEnemy?'ENEMY MODEL PUBLISHED ✓ '+id.toUpperCase()+' enemies will use it after reloading.':isWeapon?'WEAPON MODEL ASSIGNED TO '+characterId.toUpperCase()+' ✓ Everyone receives it when they load the game.':'CHARACTER MODEL PUBLISHED ✓ Everyone receives it when they load the game.');
 }catch(e){console.error(e);say('PUBLISH FAILED: '+(e.message||String(e)))}
 finally{publish.disabled=false}
});

musicPublish?.addEventListener('click',async()=>{
 const file=musicFile?.files?.[0];
 if(!file){if(musicStatus)musicStatus.textContent='Choose an MP3, MPEG audio, WAV, OGG, or M4A audio file first.';return}
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 const formats={mp3:'audio/mpeg',mpeg:'audio/mpeg',mpg:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4'};
 if(!formats[ext]){if(musicStatus)musicStatus.textContent='Unsupported file. Use MP3, MPEG audio, WAV, OGG, or M4A.';return}
 if(file.size>25*1024*1024){if(musicStatus)musicStatus.textContent='The audio file must be 25 MB or smaller.';return}
 musicPublish.disabled=true;
 try{
  await verifyAdmin();
  const path='music/song--'+Date.now()+'.'+ext;
  if(musicStatus)musicStatus.textContent='Uploading '+file.name+'…';
  let uploadResult=await supabase.storage.from('game-models').upload(path,file,{upsert:false,contentType:formats[ext],cacheControl:'0'});
  // Some Storage buckets reject audio/mpeg even though it is the correct MP3 MIME type.
  // Retry as a generic binary stream while keeping the real .mp3/.wav/etc extension.
  if(uploadResult.error && /mime|content.?type|not supported/i.test(uploadResult.error.message||'')){
   uploadResult=await supabase.storage.from('game-models').upload(path,file,{upsert:false,contentType:'application/octet-stream',cacheControl:'0'});
  }
  if(uploadResult.error)throw uploadResult.error;
  musicFile.value='';
  if(musicStatus)musicStatus.textContent='SHARED SONG PUBLISHED ✓ Everyone will hear it after reloading the game.';
 }catch(e){console.error(e);const msg=e.message||String(e);if(musicStatus)musicStatus.textContent=/mime|content.?type|not supported/i.test(msg)?'MPEG upload blocked by the Storage bucket MIME allow-list. The bucket must allow audio/mpeg and application/octet-stream. Error: '+msg:'MUSIC PUBLISH FAILED: '+msg}
 finally{musicPublish.disabled=false}
});

$('closeCharacterStudio')?.addEventListener('click',()=>{const p=$('characterStudioPanel');if(p){p.hidden=true;p.classList.add('hidden')}});
