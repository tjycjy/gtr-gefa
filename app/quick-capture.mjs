// Quick capture (owner request, 16 Nov 2026: "key in less").
// 1) New lead from contact text: paste a business card's text (iPad/iPhone Live Text: long-press the photo, Copy), a WhatsApp
//    contact or an email signature, or drop a shared contact (.vcf). Name, phone, email, company and job are picked out on this device.
// 2) Meeting notes → tasks: paste Note-orious (or any) notes, pick the client; G.T.R. logs a completed meeting with the notes
//    and turns the action items ("Homework and things to remember", "Action items", "Next steps", "To do") into Planner tasks.
import {readPolicyPdf,policyFromSchedule} from './policy-document.mjs';
import {catalogueProduct} from './products.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const titleName=s=>String(s).toLowerCase().replace(/\b([a-z])/g,c=>c.toUpperCase());
const sgToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const plus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const JOB=/\b(director|manager|founder|owner|ceo|cfo|coo|cto|engineer|executive|officer|consultant|specialist|analyst|associate|partner|president|head|lead|designer|teacher|nurse|doctor|lawyer|accountant|adviser|advisor|agent|sales|marketing|assistant|supervisor|technician|developer)\b/i;
const COMPANY=/\b(pte\.?\s*ltd|ltd|llp|limited|inc|corp|company|co\.|group|holdings|enterprise|services|solutions|clinic|bank|school|international|singapore)\b/i;

export function parseVcard(text){
 const get=re=>(String(text).match(re)||[])[1]?.trim()||'';
 const fn=get(/^FN[^:]*:(.+)$/mi)||get(/^N[^:]*:([^\r\n]+)$/mi).split(';').filter(Boolean).reverse().join(' ');
 return {name:fn.replace(/\\,/g,','),phone:get(/^TEL[^:]*:(.+)$/mi),email:get(/^EMAIL[^:]*:(.+)$/mi),company:get(/^ORG[^:]*:(.+)$/mi).replace(/;+$/,''),job:get(/^TITLE[^:]*:(.+)$/mi),birthday:(get(/^BDAY[^:]*:(.+)$/mi).match(/\d{4}-?\d{2}-?\d{2}/)||[''])[0].replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3')};
}
export function parseContactText(text){
 const raw=String(text||'');if(/BEGIN:VCARD/i.test(raw))return parseVcard(raw);
 const lines=raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const email=(raw.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)||[''])[0];
 const phone=((raw.match(/(?:\+?65[\s-]?)?[689]\d{3}[\s-]?\d{4}\b/)||raw.match(/\+\d[\d\s-]{7,16}\d/)||[''])[0]).replace(/\s+/g,' ').trim();
 const clean=lines.filter(l=>!l.includes(email||'\u0000')&&!(phone&&l.replace(/\D/g,'').includes(phone.replace(/\D/g,'').slice(-8)))&&!/^(www\.|https?:)|^(tel|mobile|hp|office|fax|email|e|m|t)\s*[:.]/i.test(l));
 const job=clean.find(l=>JOB.test(l)&&l.length<60)||'',company=clean.find(l=>l!==job&&COMPANY.test(l))||'';
 const name=clean.find(l=>l!==job&&l!==company&&/^[A-Za-z][A-Za-z'.,\- ]{1,48}$/.test(l)&&l.split(/\s+/).length<=5)||'';
 return {name:name.replace(/\s+/g,' '),phone,email,company,job,birthday:''};
}
export function leadFromContact(c,at=new Date().toISOString()){
 const name=String(c.name||'').trim();if(!name)throw Error('No name found: type the name.');
 return {id:crypto.randomUUID(),kind:'lead',name,stage:'NEW_LEAD',contact:[c.phone,c.email].filter(Boolean).join(' · '),occupation:[c.job,c.company].filter(Boolean).join(', '),
  ...(c.company?{company:c.company}:{}),...(/^\d{4}-\d{2}-\d{2}$/.test(c.birthday||'')?{birthday:c.birthday}:{}),source:'Quick capture',followUp:plus(sgToday(),2),nextAction:'Say hello and arrange a first chat',createdAt:at};
}

const ACTION_HEAD=/^(homework and things to remember|action items?|next steps?|to-?dos?|follow[- ]?ups?|things to do)\s*:?\s*$/i;
const ANY_HEAD=/^[A-Z][A-Z &/]{3,}:?\s*$|^#+\s|^(topic summary|key points|who said what|definitions and formulas|examples|questions asked and answers)\s*:?$/i;
export function actionItems(notes){
 const lines=String(notes||'').split(/\r?\n/),out=[];let on=false;
 for(const line of lines){const l=line.trim();if(!l)continue;
  if(ACTION_HEAD.test(l.replace(/^#+\s*/,''))){on=true;continue}
  if(on&&ANY_HEAD.test(l)&&!/^[-•*\d]/.test(l)){on=false;continue}
  if(on){const item=l.replace(/^([-•*]|\d+[.)])\s*/,'').trim();if(item&&!/^none mentioned\.?$/i.test(item))out.push(item.slice(0,160))}}
 return out.slice(0,12);
}
export function meetingFromNotes({clientId,notes,title,date},at=new Date().toISOString()){
 if(!clientId)throw Error('Choose the client.');if(!String(notes||'').trim())throw Error('Paste the notes.');
 const day=/^\d{4}-\d{2}-\d{2}$/.test(date||'')?date:sgToday();
 const meeting={id:crypto.randomUUID(),kind:'meeting',clientId,title:String(title||String(notes).trim().split(/\r?\n/)[0]||'Meeting').slice(0,140),startsAt:`${day}T10:00`,durationMinutes:60,status:'Completed',notes:String(notes).slice(0,20000),source:'Quick capture (pasted notes)',createdAt:at};
 const tasks=actionItems(notes).map((t,i)=>({id:crypto.randomUUID(),kind:'task',schemaVersion:1,title:t,dueDate:plus(day,3+i%3),status:'OPEN',clientId,notes:`From meeting notes ${day}`,meetingId:meeting.id,createdAt:at,updatedAt:at}));
 return {meeting,tasks};
}

export function mountQuickCapture(root,{records,onSaveMany,openPerson=()=>{},toast=()=>{},shared=null}){
 const state={tab:shared?'notes':'contact',contact:null,notes:shared?[shared.title,shared.text].filter(Boolean).join('\n\n'):'',clientId:''};
 const draw=()=>{
  const people=records().filter(r=>['client','lead'].includes(r.kind)&&!r.deletedAt&&!r.archivedAt).sort((a,b)=>a.name.localeCompare(b.name));
  const c=state.contact,items=actionItems(state.notes);
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">KEY IN LESS</span><h2>Quick capture</h2><p>Paste it, check it, save it.</p></div></div>
   <section class="card"><div class="news-pills">${[['contact','New lead from a contact'],['notes','Meeting notes → tasks'],['policy','Policy from PDF']].map(([k,l])=>`<button type="button" data-tab="${k}" class="${state.tab===k?'active':''}">${l}</button>`).join('')}</div><div style="margin-top:14px">
   ${state.tab==='policy'?`<p class="fine">Drop the policy document Great Eastern sends (the one with “THE SCHEDULE”). It is read on this device only. Check the details, choose the client, save; the commission autopilot then sets up the forecast.</p>
    <label class="secondary wb-file">Choose policy PDF<input id="qpFile" type="file" accept="application/pdf,.pdf"></label>
    ${state.policy?`<form id="qpForm" class="form-grid" style="margin-top:12px"><label class="full">Client<select name="clientId"><option value="">${state.policy.holderName?`New client: ${esc(state.policy.holderName)}`:'Choose…'}</option>${people.map(p=>`<option value="${esc(p.id)}" ${p.id===state.policyClient?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
     ${[['productName','Product'],['policyReference','Policy number'],['sumAssured','Sum assured (S$)'],['premiumAmount','Premium (S$)'],['premiumFrequency','Frequency (monthly / quarterly / half_yearly / annual)'],['paymentTermYears','Premium term (years)'],['startDate','Start date (YYYY-MM-DD)'],['coverageExpiry','Cover ends (YYYY-MM-DD)']].map(([k,l])=>`<label>${l}<input name="${k}" value="${esc(state.policy[k]??'')}"></label>`).join('')}
     ${state.policy.riders.length?`<p class="fine full">Riders: ${state.policy.riders.map(r=>esc(r.name)+(r.sumAssured?` S$${r.sumAssured.toLocaleString('en-SG')}`:'')+(r.premium?` · S$${r.premium.toFixed(2)}`:'')).join(' · ')}</p>`:''}
     <p class="fine full">Read ${state.policy.found} of 5 key fields${state.policy.currency==='USD'?' · USD policy':''}. Fix anything that looks wrong before saving.</p>
     <div class="full form-actions"><button class="primary" type="submit">Save policy</button></div></form>`:''}`
   :state.tab==='contact'?`<p class="fine">Business card: open the photo on your iPad or iPhone, long-press the text, tap Copy (Live Text), then paste here. A shared contact (.vcf) or an email signature also works.</p>
    <textarea id="qcText" rows="6" placeholder="Paste the card or contact text here"></textarea><div class="form-actions"><button type="button" class="secondary" id="qcRead">Read details</button><label class="secondary wb-file">Open .vcf<input id="qcVcf" type="file" accept=".vcf,text/vcard,text/x-vcard"></label></div>
    ${c?`<form id="qcLead" class="form-grid" style="margin-top:12px">${[['name','Name'],['phone','Phone'],['email','Email'],['company','Company'],['job','Job title'],['birthday','Birthday (YYYY-MM-DD)']].map(([k,l])=>`<label>${l}<input name="${k}" value="${esc(c[k]||'')}"></label>`).join('')}<div class="full form-actions"><button class="primary" type="submit">Save as new lead</button></div></form>`:''}`
   :`<label>Client<select id="qnClient"><option value="">Choose…</option>${people.map(p=>`<option value="${esc(p.id)}" ${p.id===state.clientId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Meeting date<input type="date" id="qnDate" value="${sgToday()}"></label>
    <textarea id="qnText" rows="10" placeholder="Paste the notes (Note-orious: Copy notes or Share)">${esc(state.notes)}</textarea>
    <p class="fine">${items.length?`${items.length} action item${items.length===1?'':'s'} found → Planner tasks: ${items.slice(0,4).map(esc).join(' · ')}${items.length>4?' …':''}`:'No action-item section found: the notes will be saved on the meeting only. (Recognised headings: Homework and things to remember, Action items, Next steps, To do.)'}</p>
    <div class="form-actions"><button type="button" class="primary" id="qnSave">Save meeting${items.length?` + ${items.length} task${items.length===1?'':'s'}`:''}</button></div>`}</div></section>`;
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.tab;draw()});
  const pf=root.querySelector('#qpFile');if(pf)pf.onchange=async ev=>{const f=ev.target.files?.[0];if(!f)return;try{const pdfjs=await import('./vendor/pdfjs/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.mjs';
   const s=await readPolicyPdf(f,pdfjs);if(!s.found)throw Error('This does not look like a Great Eastern policy schedule.');state.policy=s;
   const n=String(s.holderName||'').toLowerCase().replace(/[^a-z ]/g,'').trim();state.policyClient=(people.find(p=>n&&p.name.toLowerCase().replace(/[^a-z ]/g,'').trim()===n)||{}).id||'';draw()}catch(error){toast(error.message,true)}};
  const pform=root.querySelector('#qpForm');if(pform)pform.onsubmit=async ev=>{ev.preventDefault();try{const d=Object.fromEntries(new FormData(pform)),num=v=>v===''||v==null?null:Number(String(v).replace(/,/g,''));
   const s={...state.policy,...d,sumAssured:num(d.sumAssured),premiumAmount:num(d.premiumAmount),paymentTermYears:Number(d.paymentTermYears)||null,premiumFrequency:d.premiumFrequency||state.policy.premiumFrequency};
   const at=new Date().toISOString(),cat=catalogueProduct(s.productName),policy={id:crypto.randomUUID(),...policyFromSchedule(s),category:cat?.category||'death',createdAt:at,source:'Policy PDF (Quick capture)'};
   let owner=people.find(p=>p.id===d.clientId);
   if(!owner){if(!s.holderName)throw Error('Choose the client.');owner={id:crypto.randomUUID(),kind:'client',name:titleName(s.holderName),stage:'CLOSED',policies:[],source:'Policy PDF',createdAt:at}}
   await onSaveMany([{...owner,policies:[...(owner.policies||[]),policy],updatedAt:at}],`${policy.productName} saved to ${owner.name}. The commission autopilot will pick it up.`);state.policy=null}catch(error){toast(error.message,true)}};
  const read=root.querySelector('#qcRead');if(read)read.onclick=()=>{state.contact=parseContactText(root.querySelector('#qcText').value);draw()};
  const vcf=root.querySelector('#qcVcf');if(vcf)vcf.onchange=async ev=>{const f=ev.target.files?.[0];if(f){state.contact=parseVcard(await f.text());draw()}};
  const lead=root.querySelector('#qcLead');if(lead)lead.onsubmit=async ev=>{ev.preventDefault();try{const rec=leadFromContact(Object.fromEntries(new FormData(lead)));
   const dupe=people.find(p=>p.name.toLowerCase()===rec.name.toLowerCase());if(dupe&&!confirmDupe(dupe))return;await onSaveMany([rec],`${rec.name} added as a new lead. Follow-up in 2 days.`);state.contact=null}catch(error){toast(error.message,true)}};
  const confirmDupe=d=>{toast(`${d.name} already exists: open them instead.`,true);openPerson(d.id);return false};
  const text=root.querySelector('#qnText');if(text)text.oninput=()=>{state.notes=text.value;const p=root.querySelector('#qnText').selectionStart;clearTimeout(text._t);text._t=setTimeout(()=>{draw();const t2=root.querySelector('#qnText');t2.focus();t2.setSelectionRange(p,p)},500)};
  const client=root.querySelector('#qnClient');if(client)client.onchange=()=>{state.clientId=client.value};
  const save=root.querySelector('#qnSave');if(save)save.onclick=async()=>{try{const {meeting,tasks}=meetingFromNotes({clientId:root.querySelector('#qnClient').value,notes:root.querySelector('#qnText').value,date:root.querySelector('#qnDate').value});
   await onSaveMany([meeting,...tasks],`Meeting saved${tasks.length?` with ${tasks.length} follow-up task${tasks.length===1?'':'s'} in your Planner`:''}.`);state.notes=''}catch(error){toast(error.message,true)}};
 };
 draw();
}
