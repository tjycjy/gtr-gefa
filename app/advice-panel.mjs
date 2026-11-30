// Suitability review → adviser-entered options → adviser approval. Writes dated plan records only.
import {suitabilityChecklist,createSuitabilityReview,proposalEffect,createSolutionProposal,PRIORITIES,NEEDS} from './suitability.mjs';
import {advisoryRules} from './advisory-rules.mjs';
import {formatDate,localiseDatesInText} from './dates.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null?'Unknown':`S$${Math.round(v).toLocaleString('en-SG')}`;
const drafts=new Map();// unsaved options per client, in memory only

export function mountAdvicePanel(section,{person,records,onSave,onStatus,onEditFacts}){
 section.className='card wide advice-panel';
 const rules=advisoryRules(records,person),checklist=suitabilityChecklist(person,records);
 const reviews=records.filter(r=>r.kind==='plan'&&r.tool==='suitability-review'&&r.clientId===person.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const proposals=records.filter(r=>r.kind==='plan'&&r.tool==='solution-proposal'&&r.clientId===person.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const review=reviews[0];
 const options=drafts.get(person.id)||(proposals[0]?.result?.status==='draft'?structuredClone(proposals[0].inputs.options):[{title:'',need:'death',premiumMonthly:''}]);
 const statusPill={recorded:'',declined:'amber',missing:'amber',check:'blue'};
 const optionRow=(o,i)=>`<fieldset class="advice-option" data-option="${i}"><legend>Option ${i+1}</legend><div class="form-grid">
  <label>Name<input name="title" value="${esc(o.title)}" placeholder="e.g. Term top-up to age 65"></label>
  <label>Need addressed<select name="need">${NEEDS.map(([k,l])=>`<option value="${k}" ${o.need===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>Insurer<input name="insurer" value="${esc(o.insurer)}"></label><label>Product<input name="productName" value="${esc(o.productName)}"></label>
  <label>Benefit amount (S$)<input name="benefitAmount" type="number" min="0" step="1" value="${esc(o.benefitAmount??'')}"></label>
  <label>Premium per month (S$)<input name="premiumMonthly" type="number" min="0" step="0.01" value="${esc(o.premiumMonthly??'')}"></label>
  <label>Premium term (years)<input name="premiumYears" type="number" min="1" max="100" step="1" value="${esc(o.premiumYears??'')}"></label>
  <label>Source of figures<input name="source" value="${esc(o.source)}" placeholder="e.g. insurer quotation dated …"></label>
  <label class="full">Why this option suits the client<textarea name="rationale">${esc(o.rationale)}</textarea></label></div>
  <button type="button" class="quiet small" data-remove-option="${i}">Remove option</button></fieldset>`;
 const render=()=>{
  section.innerHTML=`<div class="home-card-head"><div><h3>Suitability &amp; proposed solutions</h3><p class="fine">Facts → client priorities and affordability → options you enter → your approval. G.T.R. calculates effects; it never selects a product.</p></div></div>
  <ol class="advice-steps">
   <li class="advice-step"><h4><span>1</span>Fact-find readiness · ${checklist.recorded}/${checklist.total}</h4><div class="advice-chips">${checklist.items.map(i=>`<span class="pill ${statusPill[i.status]}" title="${esc(i.detail)}">${esc(i.label)} · ${i.status}</span>`).join('')}</div>${checklist.complete?'':'<button type="button" class="secondary small" data-advice-facts>Complete fact-find</button>'}</li>
   <li class="advice-step"><h4><span>2</span>Suitability review${review?` · last saved ${esc(formatDate(review.createdAt))}`:''}</h4>
    <form data-review class="form-grid">
     <fieldset class="full advice-priorities"><legend>Client priorities (up to 4)</legend>${PRIORITIES.map(([k,l])=>`<label><input type="checkbox" name="priorities" value="${k}" ${review?.inputs.priorities.includes(k)?'checked':''}>${l}</label>`).join('')}</fieldset>
     <label>Monthly premium budget (S$)<input name="premiumBudgetMonthly" type="number" min="0" step="1" required value="${esc(review?.inputs.premiumBudgetMonthly??'')}"></label>
     <label>Risk profile (confirmed with client)<select name="riskProfile">${['','Conservative','Balanced','Growth'].map(v=>`<option value="${v}" ${(review?.inputs.riskProfile??person.riskProfile)===v?'selected':''}>${v||'Not confirmed'}</option>`).join('')}</select></label>
     <label class="full">Client objectives in their words<textarea name="objectives">${esc(review?.inputs.objectives)}</textarea></label>
     <label class="full">Private adviser notes (never in client reports)<textarea name="adviserNotes"></textarea></label>
     ${checklist.complete?'':'<label class="full contact-check"><input type="checkbox" name="clientInformed"> The client was told which fact-find items are missing and how that limits this review.</label>'}
     <div class="full form-actions"><button class="primary" type="submit">Save dated review</button></div></form></li>
   <li class="advice-step ${review?'':'locked'}"><h4><span>3</span>Proposed solutions</h4>${review?`<p class="fine">Enter alternatives from quotations or product research. Figures you type are shown as entered; nothing is inferred.</p>
    <form data-options>${(drafts.get(person.id)||options).map(optionRow).join('')}<button type="button" class="secondary small" data-add-option>+ Add option</button></form>
    <div data-effect></div>
    <label class="contact-check"><input type="checkbox" data-confirm> I reviewed these options against the client’s needs, priorities, affordability and risk profile.</label>
    <label>Approval rationale (required above the ${rules.reviewPercent}% premium-load threshold)<textarea data-approval-rationale></textarea></label>
    <div class="form-actions"><button type="button" class="secondary" data-save-draft>Save draft</button><button type="button" class="primary" data-approve>Approve for client report</button></div>`:'<p class="fine">Save a suitability review first.</p>'}</li>
  </ol>
  ${proposals.length?`<h4>History</h4><div class="list">${proposals.slice(0,6).map(p=>`<div class="list-row"><div><strong>${esc(localiseDatesInText(p.label))}</strong><small>${p.result.options.length} option(s) · S$${p.result.totalMonthly.toLocaleString('en-SG')}/month total</small></div><span class="pill ${p.result.status==='adviser_approved'?'':'amber'}">${p.result.status==='adviser_approved'?'Adviser approved':'Draft'}</span></div>`).join('')}</div>`:''}`;
  wire();
 };
 const readOptions=()=>[...section.querySelectorAll('[data-option]')].map(fs=>Object.fromEntries([...fs.querySelectorAll('input,select,textarea')].map(el=>[el.name,el.value])));
 const showEffect=()=>{const box=section.querySelector('[data-effect]');if(!box)return;const opts=readOptions();drafts.set(person.id,opts);
  try{const e=proposalEffect(review,opts.filter(o=>o.title||o.premiumMonthly),rules);
   box.innerHTML=`<div class="advice-effect"><table><tr><th>Need</th><th>Gap today</th><th>Gap with options</th></tr>${['death','tpd','ci','eci'].map(k=>`<tr><td>${esc(NEEDS.find(([n])=>n===k)[1])}</td><td>${money(e.gapsBefore[k])}</td><td>${money(e.gapsAfter[k])}</td></tr>`).join('')}</table>
    <p><strong>Premiums:</strong> S$${e.totalMonthly.toLocaleString('en-SG')}/month including existing · budget S$${e.budgetMonthly.toLocaleString('en-SG')}/month${e.loadPercent!=null?` · ${e.loadPercent}% of income`:''}</p>
    ${e.flags.map(f=>`<p class="warning">${esc(f)}</p>`).join('')}${e.unaddressedPriorities.length?`<p class="fine">Priorities without an option: ${esc(e.unaddressedPriorities.map(p=>PRIORITIES.find(([k])=>k===p)[1]).join(', '))}.</p>`:''}</div>`}
  catch(error){box.innerHTML=`<p class="fine">${esc(error.message)}</p>`}};
 const wire=()=>{
  section.querySelector('[data-advice-facts]')?.addEventListener('click',()=>onEditFacts?.());
  section.querySelector('[data-review]').onsubmit=async event=>{event.preventDefault();const f=event.target,fd=new FormData(f);
   try{await onSave(createSuitabilityReview({person,records,input:{priorities:fd.getAll('priorities'),premiumBudgetMonthly:fd.get('premiumBudgetMonthly'),riskProfile:fd.get('riskProfile'),objectives:fd.get('objectives'),adviserNotes:fd.get('adviserNotes'),clientInformed:fd.get('clientInformed')==='on'}}));onStatus?.('Suitability review saved.')}catch(error){onStatus?.(error.message,true)}};
  const form=section.querySelector('[data-options]');if(!form)return;
  form.addEventListener('input',showEffect);form.addEventListener('change',showEffect);
  section.querySelector('[data-add-option]').onclick=()=>{drafts.set(person.id,[...readOptions(),{title:'',need:'death',premiumMonthly:''}]);render()};
  section.querySelectorAll('[data-remove-option]').forEach(b=>b.onclick=()=>{const o=readOptions();o.splice(Number(b.dataset.removeOption),1);drafts.set(person.id,o.length?o:[{title:'',need:'death',premiumMonthly:''}]);render()});
  const save=async approve=>{try{const p=createSolutionProposal({person,review,options:readOptions(),rules,approve,approval:{suitabilityConfirmed:section.querySelector('[data-confirm]').checked,rationale:section.querySelector('[data-approval-rationale]').value}});await onSave(p);drafts.delete(person.id);onStatus?.(approve?'Proposal approved for the client report.':'Draft proposal saved.')}catch(error){onStatus?.(error.message,true)}};
  section.querySelector('[data-save-draft]').onclick=()=>save(false);section.querySelector('[data-approve]').onclick=()=>save(true);
  showEffect();
 };
 render();
}
