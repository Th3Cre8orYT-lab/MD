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
function getDraft(id){try{const raw=localStorage.getItem(draftKey(id));if(!raw)return null;const d=JSON.parse(raw);return d&&ids.every(k=>typeof d[k]==='string'&&/^#[0-9a-f]{6}$/i.test(d[k]))?d:null}catch(e){return null}}
function say(s){if(status)status.textContent=s}
function applyFields(design){for(const k of ids)if(fields[k])fields[k].value=design?.[k]||base[character.value][k]}
function readFields(){return Object.fromEntries(ids.map(k=>[k,fields[k].value]))}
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
 if(!isAdmin){say('Only the Studio Owner can save designs.');return}
 const id=character.value,design=readFields();
 if(!publish){try{const key=draftKey(id),payload=JSON.stringify(design);localStorage.setItem(key,payload);const check=localStorage.getItem(key);if(check!==payload)throw new Error('The browser did not retain the saved data.');const verified=JSON.parse(check);if(ids.some(k=>verified[k]!==design[k]))throw new Error('Saved colors did not pass verification.');say(id.toUpperCase()+' draft saved and verified. Refresh, reopen Studio, and choose '+id.toUpperCase()+'.');}catch(e){say('DRAFT SAVE ERROR: '+(e?.message||'Browser storage is blocked.'));}return}
 const {error}=await supabase.from('character_designs').upsert({character_id:id,design,is_published:true,updated_at:new Date().toISOString()},{onConflict:'character_id'});
 if(error){say('Publish failed: '+error.message);return}
 try{localStorage.removeItem(draftKey(id))}catch{}
 await loadPublished();
 say(id.toUpperCase()+' published. Everyone will see this design after loading the game.');
}
character?.addEventListener('change',()=>{const draft=getDraft(character.value);applyFields(draft||window.COPPER9_DESIGNS?.[character.value]||base[character.value]);say(draft?character.value.toUpperCase()+' private draft restored.':character.value.toUpperCase()+' published/default colors loaded.');});
$('studioPreview')?.addEventListener('click',()=>{window.COPPER9_DESIGNS={...(window.COPPER9_DESIGNS||{}),[character.value]:readFields()};window.dispatchEvent(new CustomEvent('copper9:designs-updated'));say('Preview applied in this browser. Save it to keep the draft.')});
$('studioSave')?.addEventListener('click',()=>save(false));
$('studioPublish')?.addEventListener('click',()=>save(true));
for(const id of ['studioPreview','studioSave','studioPublish'])$(id).disabled=true;
const initialId=character?.value||'worker';const initialDraft=getDraft(initialId);applyFields(initialDraft||base[initialId]);if(initialDraft)say(initialId.toUpperCase()+' private draft restored from this browser.');
await loadPublished();
await checkAdmin();
