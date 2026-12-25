import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://ebrsrniiwlusgpxrjzyx.supabase.co','sb_publishable_xeeoNvluFJ51yqd9lXMK-w_0Q-HRoak');
const $=id=>document.getElementById(id);
const ids=['body','head','eye','trim','accent'];
const fields=Object.fromEntries(ids.map(k=>[k,$('studio'+k[0].toUpperCase()+k.slice(1))]));
const character=$('studioCharacter'),status=$('studioStatus');
const base={
 worker:{body:'#e3e9ed',head:'#182534',eye:'#ffc75d',trim:'#788c9a',accent:'#75e8f2'},
 uzi:{body:'#594b78',head:'#211a32',eye:'#c77aff',trim:'#8c75b5',accent:'#9c70df'},
 n:{body:'#e8e6d8',head:'#30333a',eye:'#ffd34f',trim:'#d8d3c2',accent:'#ffd34f'},
 v:{body:'#d9d5d0',head:'#28242a',eye:'#ffd34f',trim:'#b7aeb0',accent:'#ff5d9a'},
 j:{body:'#d8dce3',head:'#202a39',eye:'#ffd34f',trim:'#9aa8b8',accent:'#ff526d'},
 doll:{body:'#b94b55',head:'#2a1820',eye:'#ff343f',trim:'#73323d',accent:'#ff6b75'},
 cyn:{body:'#b9b6a8',head:'#17191f',eye:'#ff8a36',trim:'#6e6a62',accent:'#ff8a36'},
 tessa:{body:'#090b12',head:'#05060b',eye:'#f8fbff',trim:'#252936',accent:'#f8fbff'}
};
let isAdmin=false;
const draftKey=id=>'copper9-studio-draft-'+id;
async function loadDraftCloud(id){const {data:{user}}=await supabase.auth.getUser();if(!user)return null;const {data,error}=await supabase.from('character_design_drafts').select('design').eq('character_id',id).maybeSingle();if(error){say('Could not load private draft: '+error.message);return null}const d=data?.design;return d&&ids.every(k=>typeof d[k]==='string'&&/^#[0-9a-f]{6}$/i.test(d[k]))?d:null}
function say(s){if(status)status.textContent=s}
const appearanceIds=['hairStyle','outfitStyle','headpieceStyle','eyeStyle'];
const appearance=Object.fromEntries(appearanceIds.map(k=>[k,$('studio'+k[0].toUpperCase()+k.slice(1))]));
const defaults={hairStyle:'signature',outfitStyle:'standard',headpieceStyle:'none',eyeStyle:'glow'};
const presets={
 classic:{hairStyle:'signature',outfitStyle:'standard',headpieceStyle:'none',eyeStyle:'glow'},
 street:{body:'#8b849c',head:'#211c2c',eye:'#d98cff',trim:'#51445f',accent:'#bd83f2',hairStyle:'tufts',outfitStyle:'jacket',headpieceStyle:'headphones',eyeStyle:'wide'},
 tactical:{body:'#9da9b1',head:'#202b37',eye:'#72e9ff',trim:'#4b5c69',accent:'#72e9ff',hairStyle:'spikes',outfitStyle:'armor',headpieceStyle:'visor',eyeStyle:'narrow'},
 royal:{body:'#d8c6a1',head:'#292235',eye:'#ffe28a',trim:'#8e6c46',accent:'#e9c36d',hairStyle:'long',outfitStyle:'robe',headpieceStyle:'crown',eyeStyle:'glow'},
 stealth:{body:'#343943',head:'#10141d',eye:'#ff536d',trim:'#59616c',accent:'#ff536d',hairStyle:'none',outfitStyle:'armor',headpieceStyle:'none',eyeStyle:'narrow'}
};
function applyFields(design){for(const k of ids)if(fields[k])fields[k].value=design?.[k]||base[character.value][k];for(const k of appearanceIds)if(appearance[k])appearance[k].value=design?.[k]||defaults[k]}
function readFields(){return {...Object.fromEntries(ids.map(k=>[k,fields[k].value])),...Object.fromEntries(appearanceIds.map(k=>[k,appearance[k]?.value||defaults[k]]))}}
$('studioPreset')?.addEventListener('change',()=>{const p=presets[$('studioPreset').value];if(!p)return;applyFields({...base[character.value],...p});say('Preset loaded. Adjust any part, then preview or save.');});
async function loadPublished(){
 const {data,error}=await supabase.from('character_designs').select('character_id,design').eq('is_published',true);
 if(error){say('Could not load published designs: '+error.message);return}
 window.COPPER9_DESIGNS=Object.fromEntries((data||[]).map(row=>[row.character_id,row.design]));
 window.dispatchEvent(new CustomEvent('copper9:designs-updated'));
 say('Published designs loaded. Choose a character to edit.');
}
async function checkAdmin(){
 const {data:{user}}=await supabase.auth.getUser();
 if(!user){say('Sign in with the Studio Owner account to edit designs.');return}
 const {data,error}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error||!data){say('Studio owner access could not be verified.');return}
 isAdmin=true;
 for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=false;
 say('Studio Owner verified. Pick a character and customize its colors.');
}
async function save(publish){
 try{
  say('Saving '+character.value.toUpperCase()+'…');
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError)throw new Error('Login check failed: '+authError.message);
  if(!user)throw new Error('Your Studio login is not active in this page. Sign out and sign in again.');
  const {data:admin,error:adminError}=await supabase.from('studio_admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw new Error('Owner check failed: '+adminError.message);
  if(!admin)throw new Error('This account is not listed as Studio Owner.');
  isAdmin=true;
  const id=character.value,design=readFields();
  if(!publish){
   const {data,error}=await supabase.from('character_design_drafts').upsert({character_id:id,design,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'character_id'}).select('character_id').single();
   if(error)throw new Error('Cloud draft save failed: '+error.message);
   if(!data)throw new Error('Supabase did not confirm the draft row.');
   say(id.toUpperCase()+' PRIVATE CLOUD DRAFT SAVED. Refresh and select Tessa to test it.');
   return;
  }
  const {error}=await supabase.from('character_designs').upsert({character_id:id,design,is_published:true,updated_at:new Date().toISOString()},{onConflict:'character_id'});
  if(error)throw new Error('Publish failed: '+error.message);
  try{localStorage.removeItem(draftKey(id))}catch{}
  await loadPublished();
  say(id.toUpperCase()+' published. Everyone will see this design after loading the game.');
 }catch(error){say('SAVE ERROR: '+(error?.message||String(error)));console.error(error);}
}
character?.addEventListener('change',async()=>{const id=character.value;say('Loading '+id.toUpperCase()+' private draft…');const draft=await loadDraftCloud(id);if(character.value!==id)return;applyFields(draft||window.COPPER9_DESIGNS?.[id]||base[id]);say(draft?id.toUpperCase()+' private cloud draft restored.':id.toUpperCase()+' published/default colors loaded.');});
$('studioPreview')?.addEventListener('click',()=>{window.COPPER9_DESIGNS={...(window.COPPER9_DESIGNS||{}),[character.value]:readFields()};window.dispatchEvent(new CustomEvent('copper9:designs-updated'));say('Preview applied in this browser. Save it to keep the draft.')});
$('studioSave')?.addEventListener('click',()=>save(false));
$('studioPublish')?.addEventListener('click',()=>save(true));
for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=true;
const initialId=character?.value||'worker';applyFields(base[initialId]);
await loadPublished();
await checkAdmin();
if(isAdmin&&character){const id=character.value;const draft=await loadDraftCloud(id);if(draft&&character.value===id){applyFields(draft);say(id.toUpperCase()+' private cloud draft restored.');}}
