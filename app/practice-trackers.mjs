// Practice trackers (owner request, 16 Nov 2026).
// Claims: log a client's claim once; every follow-up date becomes an open task in the Planner, and closing the claim closes it.
// Licence & CPD: life 30 h (incl. 6 h ethics/rules) and GI 8 h a year by 31 Dec (GEG Agents' Welcome Pack), plus the GEFA GI
// production bonus tier from the GI net revenue the adviser records (0% <S$3k, 10% S$3k, 15% S$5k, 20% S$10k a year).
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
const money=v=>'S$'+Number(v||0).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2});
export const CLAIM_STATUSES=[['preparing','Preparing documents'],['submitted','Submitted'],['more_docs','Insurer asked for more'],['approved','Approved'],['paid','Paid'],['rejected','Rejected'],['withdrawn','Withdrawn']];
const CLOSED=new Set(['paid','rejected','withdrawn']);
export const CPD_ID='alfred-cpd-v1';
export const CPD_TARGETS={life:30,ethics:6,gi:8};
export const GI_TIERS=[[10000,20],[5000,15],[3000,10],[0,0]];

export function validateClaim(input,people){
 const person=people.find(p=>p.id===input.clientId);if(!person)throw Error('Choose the client.');
 const type=String(input.type||'').trim().slice(0,80);if(!type)throw Error('What is the claim for (e.g. hospitalisation, accident, motor)?');
 const status=CLAIM_STATUSES.some(([k])=>k===input.status)?input.status:'preparing';
 for(const [k,l] of [['incidentDate','Incident date'],['submittedDate','Submitted date'],['followUpDate','Follow-up date']])if(input[k]&&!iso(input[k]))throw Error(l+' must be a date.');
 if(!CLOSED.has(status)&&!input.followUpDate)throw Error('Set the next follow-up date so G.T.R. can remind you.');
 const num=v=>v===''||v==null?null:Math.max(0,Number(v));
 return {id:input.id||'alfred-claim-'+crypto.randomUUID(),kind:'form',category:'claim',title:`Claim · ${person.name} · ${type}`,clientId:person.id,policyId:input.policyId||'',type,status,
  incidentDate:input.incidentDate||'',submittedDate:input.submittedDate||'',followUpDate:CLOSED.has(status)?'':input.followUpDate,claimed:num(input.claimed),paid:num(input.paid),
  reference:String(input.reference||'').trim().slice(0,60),notes:String(input.notes||'').trim().slice(0,1000),updatedAt:new Date().toISOString(),createdAt:input.createdAt||new Date().toISOString()};
}
// The follow-up task for a claim: open while the claim is open, done when it closes.
export function claimTask(claim,existing,personName){
 const id=existing?.id||'alfred-claim-task-'+claim.id.slice(-36);
 if(CLOSED.has(claim.status))return existing?{...existing,status:'DONE',completedAt:new Date().toISOString()}:null;
 return {...(existing||{}),id,kind:'task',schemaVersion:1,notes:existing?.notes||'',createdAt:existing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),title:`Claim follow-up: ${personName} · ${claim.type}${claim.status==='more_docs'?' (insurer asked for more documents)':''}`,dueDate:claim.followUpDate,status:'OPEN',clientId:claim.clientId,claimId:claim.id,source:'Claims tracker'};
}

export function cpdSummary(row,year){
 const entries=(row?.entries||[]).filter(e=>String(e.date).startsWith(String(year)));
 const sum=type=>entries.filter(e=>e.type===type||(type==='life'&&e.type==='ethics')).reduce((t,e)=>t+Number(e.hours||0),0);
 const revenue=Object.entries(row?.giRevenue||{}).filter(([m])=>m.startsWith(String(year))).reduce((t,[,v])=>t+Number(v||0),0);
 const tier=GI_TIERS.find(([min])=>revenue>=min),next=[...GI_TIERS].reverse().find(([min])=>min>revenue);
 return {life:sum('life'),ethics:sum('ethics'),gi:sum('gi'),revenue,tier:tier[1],nextTier:next?{at:next[0],rate:next[1],gap:next[0]-revenue}:null,entries};
}

export function mountClaims(root,{records,onSaveMany,openPerson=()=>{},toast=()=>{}}){
 const state={editing:null,showClosed:false};
 const draw=()=>{
  const rs=records(),people=rs.filter(r=>['client','lead'].includes(r.kind)&&!r.deletedAt),name=id=>people.find(p=>p.id===id)?.name||'—';
  const claims=rs.filter(r=>r.kind==='form'&&r.category==='claim'&&!r.deletedAt).sort((a,b)=>String(a.followUpDate||'9').localeCompare(String(b.followUpDate||'9')));
  const open=claims.filter(c=>!CLOSED.has(c.status)),shown=state.showClosed?claims:open,e=state.editing;
  const statusLabel=k=>CLAIM_STATUSES.find(([x])=>x===k)?.[1]||k;
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">SERVICE</span><h2>Claims</h2><p>Log a claim once. Each follow-up date goes into your Planner as a task, and closing the claim closes the task.</p></div></div>
   <section class="card"><div class="form-actions"><button type="button" class="primary" id="claimNew">New claim</button><label class="fine"><input type="checkbox" id="claimClosed" ${state.showClosed?'checked':''}> Show closed</label></div>
   ${e?`<form id="claimForm" class="form-grid" style="margin-top:12px"><label>Client<select name="clientId" required><option value="">Choose…</option>${people.map(p=>`<option value="${esc(p.id)}" ${p.id===e.clientId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Claim for<input name="type" required value="${esc(e.type||'')}" placeholder="Hospitalisation, accident, motor, travel…"></label>
    <label>Status<select name="status">${CLAIM_STATUSES.map(([k,l])=>`<option value="${k}" ${k===(e.status||'preparing')?'selected':''}>${l}</option>`).join('')}</select></label>
    <label>Next follow-up<input type="date" name="followUpDate" value="${esc(e.followUpDate||'')}"></label><label>Incident date<input type="date" name="incidentDate" value="${esc(e.incidentDate||'')}"></label>
    <label>Submitted on<input type="date" name="submittedDate" value="${esc(e.submittedDate||'')}"></label><label>Amount claimed (S$)<input type="number" step="any" name="claimed" value="${esc(e.claimed??'')}"></label>
    <label>Amount paid (S$)<input type="number" step="any" name="paid" value="${esc(e.paid??'')}"></label><label>Claim / policy reference<input name="reference" value="${esc(e.reference||'')}"></label>
    <label class="full">Notes (documents still needed, who you spoke to)<textarea name="notes" rows="3">${esc(e.notes||'')}</textarea></label>
    <div class="full form-actions"><button class="primary" type="submit">Save claim</button><button type="button" class="quiet" id="claimCancel">Cancel</button></div></form>`:''}</section>
   <div class="form-list">${shown.map(c=>`<button type="button" class="card list-row rate-row" data-claim="${esc(c.id)}"><strong>${esc(name(c.clientId))} · ${esc(c.type)}</strong><small class="muted">${esc(statusLabel(c.status))}${c.followUpDate?` · follow up ${esc(c.followUpDate.split('-').reverse().join('/'))}`:''}${c.claimed!=null?` · claimed ${money(c.claimed)}`:''}${c.paid!=null?` · paid ${money(c.paid)}`:''}</small></button>`).join('')||`<div class="card empty">${open.length?'':'No open claims.'}</div>`}</div>`;
  root.querySelector('#claimNew').onclick=()=>{state.editing={};draw()};
  root.querySelector('#claimClosed').onchange=ev=>{state.showClosed=ev.target.checked;draw()};
  root.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>{state.editing=claims.find(c=>c.id===b.dataset.claim);draw();root.querySelector('#claimForm')?.scrollIntoView?.()});
  const cancel=root.querySelector('#claimCancel');if(cancel)cancel.onclick=()=>{state.editing=null;draw()};
  const form=root.querySelector('#claimForm');if(form)form.onsubmit=async ev=>{ev.preventDefault();try{
   const d=Object.fromEntries(new FormData(form)),claim=validateClaim({...e,...d,id:e.id,createdAt:e.createdAt},people);
   const existing=rs.find(r=>r.kind==='task'&&r.claimId===claim.id),task=claimTask(claim,existing,name(claim.clientId));
   await onSaveMany([claim,...(task?[task]:[])],CLOSED.has(claim.status)?'Claim closed; its follow-up task is done.':`Claim saved. Follow-up task on ${claim.followUpDate.split('-').reverse().join('/')}.`);state.editing=null}catch(error){toast(error.message,true)}};
 };
 draw();
}

export function mountCpd(root,{records,onSave,toast=()=>{},year=new Date().getFullYear()}){
 const draw=()=>{
  const row=records().find(r=>r.id===CPD_ID)||{id:CPD_ID,kind:'form',category:'cpd',title:'Licence & CPD',entries:[],giRevenue:{}},s=cpdSummary(row,year);
  const bar=(have,need,label)=>`<div class="cpd-bar"><div><strong>${label}</strong> <span class="muted">${have} / ${need} h</span></div><div class="cpd-track"><div style="width:${Math.min(100,have/need*100)}%"></div></div>${have<need?`<small class="muted">${need-have} h to go by 31 Dec ${year}</small>`:'<small>Done ✓</small>'}</div>`;
  root.innerHTML=`<div class="section-head"><div><span class="eyebrow">LICENCE</span><h2>Licence & CPD</h2><p>Your yearly CPD hours and the GEFA GI production bonus tier. Missing GI CPD by 31 Dec means no GI renewal next year.</p></div></div>
   <section class="card">${bar(s.life,CPD_TARGETS.life,'Life CPD (FAA)')}${bar(s.ethics,CPD_TARGETS.ethics,'of which ethics / rules & regulations')}${bar(s.gi,CPD_TARGETS.gi,'General insurance CPD')}
   <form id="cpdForm" class="form-grid"><label>Date<input type="date" name="date" required value="${new Date().toISOString().slice(0,10)}"></label><label>Hours<input type="number" step="0.25" min="0.25" name="hours" required></label>
   <label>Type<select name="type"><option value="life">Life (general)</option><option value="ethics">Life · ethics / rules & regs</option><option value="gi">General insurance</option></select></label><label class="full">Course / event<input name="title" required maxlength="140"></label>
   <div class="full form-actions"><button class="primary" type="submit">Add CPD hours</button></div></form>
   ${s.entries.length?`<details><summary>${s.entries.length} entries in ${year}</summary><div class="list">${[...s.entries].reverse().map(e=>`<div class="list-row"><div><strong>${esc(e.title)}</strong><small class="muted">${esc(e.date)} · ${e.hours} h · ${esc(e.type)}</small></div></div>`).join('')}</div></details>`:''}</section>
   <section class="card"><div class="home-card-head"><div><span class="eyebrow">GEFA GI PRODUCTION BONUS</span><h3>${money(s.revenue)} GI net revenue in ${year} · tier ${s.tier}%</h3></div></div>
   <p>${s.nextTier?`<b>${money(s.nextTier.gap)}</b> more GI net revenue reaches the <b>${s.nextTier.rate}%</b> tier (${money(s.nextTier.at)} a year).`:'Top tier reached: 20% production bonus.'} Bonus paid as you go is clawed back in Q1 next year if the full year falls short.</p>
   <form id="giRevForm" class="form-grid"><label>Month<input type="month" name="month" required value="${new Date().toISOString().slice(0,7)}"></label><label>GI net revenue that month (S$)<input type="number" step="any" min="0" name="amount" required></label><div class="full form-actions"><button class="secondary" type="submit">Save month</button></div></form></section>`;
  root.querySelector('#cpdForm').onsubmit=async ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));if(!(Number(d.hours)>0))return toast('Enter the hours.',true);
   await onSave({...row,entries:[...(row.entries||[]),{id:crypto.randomUUID(),date:d.date,hours:Number(d.hours),type:d.type,title:String(d.title).trim().slice(0,140)}]})};
  root.querySelector('#giRevForm').onsubmit=async ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));await onSave({...row,giRevenue:{...(row.giRevenue||{}),[d.month]:Number(d.amount)}})};
 };
 draw();
}
