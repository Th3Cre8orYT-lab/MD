import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://ebrsrniiwlusgpxrjzyx.supabase.co','sb_publishable_xeeoNvluFJ51yqd9lXMK-w_0Q-HRoak');
const $=id=>document.getElementById(id),type=$('modelAssetType'),weaponWrap=$('modelWeaponWrap'),characterWrap=$('modelCharacterWrap'),fileInput=$('modelGlbFile'),publish=$('modelPublish'),status=$('modelManagerStatus');
const say=s=>{if(status)status.textContent=s};
function updateFields(){const weapon=type?.value==='weapon';if(weaponWrap)weaponWrap.hidden=!weapon;if(characterWrap)characterWrap.hidden=weapon;}
type?.addEventListener('change',updateFields);updateFields();
async function verifyAdmin(){
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError)throw authError;
 if(!user)throw new Error('Sign in with an administrator account first.');
 const {data,error}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('This account is not listed as a Studio Admin.');
 publish.disabled=false;say('ADMIN VERIFIED — choose a GLB file to publish.');
}
verifyAdmin().catch(e=>say('ADMIN CHECK: '+(e.message||String(e))));
publish?.addEventListener('click',async()=>{
 const file=fileInput?.files?.[0];
 if(!file){say('Choose a .glb file first.');return}
 if(!/\.glb$/i.test(file.name)){say('Only .glb files are supported.');return}
 if(file.size>40*1024*1024){say('The GLB must be smaller than 40 MB.');return}
 publish.disabled=true;
 try{
  await verifyAdmin();
  const isWeapon=type.value==='weapon',id=isWeapon?$('modelWeapon').value:$('modelCharacter').value;
  const folder=isWeapon?'weapons':'characters',path=folder+'/'+id+'--'+Date.now()+'.glb';
  say('Uploading '+file.name+'…');
  const {error}=await supabase.storage.from('game-models').upload(path,file,{upsert:false,contentType:'model/gltf-binary',cacheControl:'0'});
  if(error)throw error;
  fileInput.value='';
  say((isWeapon?'WEAPON':'CHARACTER')+' MODEL PUBLISHED ✓ Everyone receives it when they load the game.');
 }catch(e){console.error(e);say('PUBLISH FAILED: '+(e.message||String(e)))}
 finally{publish.disabled=false}
});
$('closeCharacterStudio')?.addEventListener('click',()=>{const p=$('characterStudioPanel');if(p){p.hidden=true;p.classList.add('hidden')}});
