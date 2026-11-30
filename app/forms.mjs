// Great Eastern forms library (owner request, 16 Nov 2026). The catalogue and the PDFs are Great Eastern internal documents,
// served by _worker.js only to the signed-in owner (/api/forms/*). Nothing is stored in the public site or the service worker cache.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STOP=new Set('a an the and or of to in on for is my me i do need want which what form forms how client clients his her their with'.split(' '));
const words=text=>String(text||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w&&!STOP.has(w));

// Ranks forms for a question like "client wants to put his kids as beneficiary in trust". Code and title hits weigh most.
export function searchForms(forms,query='',group=''){
 const list=(forms||[]).filter(f=>!group||f.group===group),terms=words(query);
 if(!terms.length)return list;
 const code=String(query).trim().toLowerCase();
 return list.map(f=>{const title=f.title.toLowerCase(),purpose=String(f.purpose||'').toLowerCase(),keys=(f.keywords||[]).join(' ').toLowerCase();
  let score=f.code&&code.replace(/\s+/g,'')===f.code.toLowerCase().replace(/\s+/g,'')?100:0;
  const exact=new Set((f.keywords||[]).map(k=>k.toLowerCase()));
 const q=' '+terms.join(' ')+' ';
 for(const t of terms){if(title.includes(t))score+=6;if(new RegExp('\\b'+t+'\\b').test(title))score+=3;if(keys.includes(t))score+=5;if(exact.has(t))score+=4;if(purpose.includes(t))score+=3}
 for(const k of exact)if(k.includes(' ')&&q.includes(' '+k+' '))score+=15; // "change address" names CDM 100 exactly
 if(score>0&&/revocation|revoke|removal|remove/.test(title)&&!/revok|remov|cancel|undo/.test(q))score-=8; // undo-forms only when asked
  return {f,score}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.f.title.localeCompare(b.f.title)).map(x=>x.f);
}
// Ask G.T.R.: "give me change of agent form" → the best library matches (17 Nov 2026). Null when it is not a forms question.
export const isFormQuestion=text=>/\bforms?\b/i.test(String(text||''));
export function formAnswer(forms,text){
 if(!isFormQuestion(text))return null;
 const query=String(text).replace(/\b(give|get|send|find|show|can|could|you|please|pls|need|want|download|open|me|the|a|an|forms?)\b/ig,' ').replace(/\s+/g,' ').trim();
 if(!query)return {text:'Which form? Say what the client wants to do, e.g. "change of agent form" or "trust nomination form".'};
 const hits=searchForms(forms,query);
 if(!hits.length)return {text:`No form in the Great Eastern library matches "${query}". Try another word, or open Tools → Forms.`};
 const top=hits.slice(0,3);
 return {text:top.map((f,i)=>`${i+1}. ${f.title}${f.purpose?`\n   ${f.purpose}`:''}${f.files.length?'':'\n   Not a PDF here: open it from LifeHub › Form Downloads.'}`).join('\n')+(hits.length>3?`\n…and ${hits.length-3} more in Tools → Forms.`:''),
  actions:top.filter(f=>f.files.length).map(f=>({label:`Open ${f.code||f.title.slice(0,32)}`,formId:f.files[0].id,name:f.title}))};
}
// Ask G.T.R.: "nomination form submit to who?" → the owner's admin Q&A (29 Nov 2026; source: the GE Admin Q&A guide, pushed in
// forms:index as `howto`). ASK entries are honest gaps the owner will fill in after asking GEFA Ops.
export const isHowtoQuestion=text=>/\b(submit|send|email|lodge|who|where|contact|hotline|handles?)\b/i.test(String(text||''));
export function howtoAnswer(howto,text){
 if(!isHowtoQuestion(text)||!howto?.length)return null;
 const raw=' '+String(text||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()+' ';
 const terms=raw.trim().split(' ').filter(w=>w&&!STOP.has(w)&&!['submit','send','email','who','where','contact','lodge','to'].includes(w)),q=' '+terms.join(' ')+' ';
 if(!terms.length)return null;
 const ranked=howto.map(h=>{const keys=h.keywords.map(k=>k.toLowerCase()),title=h.q.toLowerCase();let score=0;
  for(const k of keys)if(k.includes(' ')?raw.includes(' '+k+' '):terms.includes(k))score+=k.includes(' ')?8:4; // phrases match the raw words ("change of agent")
  for(const t of terms)if(title.includes(t))score+=2;
  if(/ life /.test(q)&&/\bGI\b|general insurance/i.test(h.q))score-=10; // a life question must not get the GI answer
  if(/ (gi|general) /.test(q)&&/\blife\b/i.test(h.q))score-=10;
  return {h,score}}).filter(x=>x.score>=6).sort((a,b)=>b.score-a.score);
 if(!ranked.length)return null;
 if(ranked[1]&&ranked[1].score===ranked[0].score)return {text:'Which one do you mean?\n'+ranked.filter(x=>x.score===ranked[0].score).slice(0,3).map((x,i)=>`${i+1}. ${x.h.q}`).join('\n')+'\nAsk again with "life" or "GI" (or the exact case).',source:'GE Admin Q&A guide'};
 const h=ranked[0].h,ask=h.status!=='CONFIRMED';
 return {text:(ask?'Not confirmed yet. ':'')+h.a+(ask?'\n\nAsk GEFA Ops or your BM, then tell Claude so this answer gets updated.':''),source:(ask?'To ask · ':'')+(h.source||'GE Admin Q&A guide')};
}
import {openDocument} from './doc-viewer.mjs';
// Opens (or saves) one library PDF for the signed-in owner; shared by the Forms page and Ask G.T.R..
export async function openFormFile(id,name,getToken,{save=false}={}){
 const token=await getToken();const response=await fetch('./api/forms/file?id='+encodeURIComponent(id),{cache:'no-store',headers:{Authorization:'Bearer '+token}});if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||`HTTP ${response.status}`)}
  const pdf=new Blob([await response.blob()],{type:'application/pdf'}),file=String(name).replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
  if(!save){openDocument({blob:pdf,name:file,title:String(name)});return}
  const url=URL.createObjectURL(pdf),a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);
}
export const formSize=bytes=>bytes>=1048576?`${(bytes/1048576).toFixed(1)} MB`:`${Math.max(1,Math.round(bytes/1024))} KB`;

export async function mountForms(root,{getToken,toast=()=>{}}){
 const state={forms:[],groups:[],query:'',group:'',source:'',checkLatest:''};
 root.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading the forms library…</span><i></i><i></i><i></i></div>';
 const authed=async path=>{const token=await getToken();const response=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+token}});
  if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||`HTTP ${response.status}`)}return response};
 try{const index=await (await authed('./api/forms/index')).json();Object.assign(state,{forms:index.forms||[],groups:index.groups||[],source:index.source||'',checkLatest:index.checkLatest||''})}
 catch(error){root.innerHTML=`<div class="section-head"><div><h2>Forms</h2></div></div><div class="card warning">${esc(/Cloud Sync|not signed/i.test(error.message)?error.message:'The forms library could not be loaded: '+error.message)}</div>`;return}
 const card=f=>`<article class="card form-card"><div class="form-card-head"><div><strong>${f.code?`<span class="pill">${esc(f.code)}</span> `:''}${esc(f.code?f.title.replace(f.code,'').replace(/^\s*[-–]\s*/,''):f.title)}</strong>
  <small class="muted">${esc(f.group)}${f.version?` · version ${esc(f.version)}`:''}</small></div></div>
  ${f.purpose?`<p>${esc(f.purpose)}</p>`:''}${f.note?`<p class="fine">LifeHub note: ${esc(f.note)}</p>`:''}
  <div class="form-actions">${f.files.length?f.files.map(file=>`<button type="button" class="${file===f.files[0]?'primary':'secondary'} small" data-open="${esc(file.id)}" data-name="${esc(f.title)}">Open${f.files.length>1?' · '+esc(file.label):''}</button>`).join('')
   +`<button type="button" class="quiet small" data-save="${esc(f.files[0].id)}" data-name="${esc(f.title)}">Save PDF</button>`:'<span class="fine">Not a PDF here: open it from LifeHub › Form Downloads.</span>'}</div></article>`;
 function draw(){
  const hits=searchForms(state.forms,state.query,state.group);
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">GREAT EASTERN</span><h2>Forms</h2><p>Type what the client wants to do, e.g. “trust for kids”, “surrender”, “change address” or a code like CS149.</p></div></div>
   <section class="card"><input id="formSearch" type="search" placeholder="Search forms" value="${esc(state.query)}" aria-label="Search forms" autocomplete="off">
   <div class="news-pills" style="margin-top:10px">${['',...state.groups].map(g=>`<button type="button" data-group="${esc(g)}" class="${state.group===g?'active':''}">${esc(g||'All')}</button>`).join('')}</div>
   <p class="fine">${hits.length} of ${state.forms.length} forms · ${esc(state.checkLatest)}</p></section>
   <div class="form-list">${hits.slice(0,60).map(card).join('')||'<div class="card empty">No form matches. Try another word, or pick a group.</div>'}</div>
   <p class="fine">${esc(state.source)}. Internal Great Eastern documents: shown only to you while signed in.</p>`;
  const input=root.querySelector('#formSearch');input.oninput=()=>{state.query=input.value;const at=input.selectionStart;draw();const again=root.querySelector('#formSearch');again.focus();again.setSelectionRange(at,at)};
  root.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{state.group=b.dataset.group;draw()});
  root.querySelectorAll('[data-open],[data-save]').forEach(b=>b.onclick=async()=>{
   const id=b.dataset.open||b.dataset.save,save=!!b.dataset.save;
   try{const blob=await (await authed('./api/forms/file?id='+encodeURIComponent(id))).blob();const pdf=new Blob([blob],{type:'application/pdf'}),file=b.dataset.name.replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
    if(!save){openDocument({blob:pdf,name:file,title:b.dataset.name});return}
    const url=URL.createObjectURL(pdf),a=document.createElement('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),120000)}catch(error){toast('Could not open the form: '+error.message,true)}});
 }
 draw();
}
