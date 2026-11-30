// View Family: a private adviser view of one linked household from the viewed person's perspective.
// Read-only. Each member's record stays separate; nothing here enters a client-facing report.
import {householdFor,familyView} from './household.mjs';
import {localiseDatesInText,formatDate} from './dates.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money=v=>v==null?'Unknown':`${v<0?'−':''}S$${Math.abs(Math.round(v)).toLocaleString('en-SG')}`;
const GEN_NAMES={'-2':'Grandparents','-1':'Parents','0':'Same generation','1':'Children','2':'Grandchildren'};

export function familyMarkup(view){
 const s=view.snapshot,rows=view.generations.map(g=>`<div class="family-gen"><small>${esc(GEN_NAMES[g]||(g<0?'Older generation':'Younger generation'))}</small><div class="family-row">${view.members.filter(m=>m.generation===g).map(m=>`<button type="button" class="family-node ${m.personId===view.viewerId?'viewer':''} ${m.status==='former'?'former':''}" ${['client','lead'].includes(m.kind)&&m.personId!==view.viewerId?`data-family-open="${esc(m.personId)}"`:'disabled'}><strong>${esc(m.name.replace(/^TEST \/ SYNTHETIC /,''))}</strong><span>${esc(m.relation)}</span>${m.status==='former'?`<em>Former${m.until?` · ended ${esc(formatDate(m.until))}`:''} · not in combined finances</em>`:m.since?`<em>Since ${esc(formatDate(m.since))}</em>`:''}${m.financialDependant&&m.status!=='former'?'<em>Financial dependant</em>':''}${m.kind==='form'?'<em>Dependant identity</em>':''}</button>`).join('')}</div></div>`).join('');
 const cover=s.protection.length?`<div class="table-scroll"><table class="family-table"><thead><tr><th>Member</th><th>Death / TPD cover</th><th>Death gap</th><th>CI gap</th><th>Early CI gap</th><th>TPD gap</th></tr></thead><tbody>${s.protection.map(p=>`<tr><td>${esc(p.name.replace(/^TEST \/ SYNTHETIC /,''))}</td><td>${money(p.deathCover)}</td><td>${money(p.deathShortfall)}</td><td>${money(p.ciShortfall)}</td><td>${money(p.eciShortfall)}</td><td>${money(p.tpdShortfall)}</td></tr>`).join('')}<tr class="total"><td>Household</td><td>${money(s.householdDeathCover)}</td><td>${money(s.householdDeathShortfall)}</td><td>${money(s.householdCiShortfall)}</td><td>${money(s.householdEciShortfall)}</td><td>${money(s.householdTpdShortfall)}</td></tr></tbody></table></div>`:'<p class="fine">No income-earning members to assess.</p>';
 const goals=[view.household.goals?`<li><strong>Household:</strong> ${esc(view.household.goals)}</li>`:'',...view.members.filter(m=>m.goals).map(m=>`<li><strong>${esc(m.name.replace(/^TEST \/ SYNTHETIC /,''))}:</strong> ${esc(m.goals)}</li>`)].join('');
 const retirement=s.retirement.map(r=>`<li>${esc(r.name.replace(/^TEST \/ SYNTHETIC /,''))}: ${r.result?`retire at ${r.result.retirementAge}, illustrative shortfall ${money(r.result.illustrativeShortfall)}`:'no retirement plan saved'}</li>`).join('');
 return `<div class="form-actions family-head"><div><span class="eyebrow">VIEW FAMILY · PRIVATE ADVISER VIEW</span><h3>${esc(view.household.name)}</h3><p class="fine">${view.members.length} linked people. Each record stays separate; shared assets and debts are counted once. Not included in any client report.</p></div><button type="button" class="quiet" data-close>Close</button></div>
 <section class="family-tree" aria-label="Family tree">${rows}</section>
 <section><h4>Combined finances</h4><div class="cockpit-facts"><div><small>ANNUAL INCOME</small><strong>${money(s.annualIncome)}</strong></div><div><small>MONTHLY EXPENSES</small><strong>${money(s.monthlyExpenses)}</strong></div><div><small>MONTHLY SURPLUS</small><strong>${money(s.monthlySurplus)}</strong></div><div><small>ASSETS</small><strong>${money(s.assets)}</strong></div><div><small>LIABILITIES</small><strong>${money(s.liabilities)}</strong></div><div><small>NET WORTH</small><strong>${money(s.netWorth)}</strong></div></div>${s.duplicateAssetIds?.length?`<p class="fine">${s.duplicateAssetIds.length} shared holding(s) appear on more than one record and are counted once.</p>`:''}</section>
 <section><h4>Coverage and gaps</h4>${cover}<p class="fine">Illustrative planning gauge from each member's recorded policies and targets. Unknown stays unknown.</p></section>
 <section><h4>Goals</h4>${goals?`<ul class="fine">${goals}</ul>`:'<p class="fine">No goals recorded.</p>'}${s.dependantFundingNeed!=null?`<p class="fine">Recorded dependant support need: ${money(s.dependantFundingNeed)}</p>`:''}</section>
 <section><h4>Timelines</h4><ul class="fine">${retirement||'<li>No income-earning members.</li>'}</ul><button type="button" class="secondary" data-family-timeline>Open household timeline</button><p class="fine">The Household view needs a recorded birthday for each adult.</p></section>`;
}

export function openFamilyView({person,records,onOpenPerson}){
 const household=householdFor(person.id,records);if(!household)return null;
 const dialog=document.createElement('dialog');dialog.className='family-view';
 try{dialog.innerHTML=localiseDatesInText(familyMarkup(familyView(household,records,person.id)))}catch(error){dialog.innerHTML=`<div class="form-actions"><strong>View family</strong><button type="button" class="quiet" data-close>Close</button></div><p class="calc-error" role="alert">${esc(error.message)}</p>`}
 document.body.append(dialog);dialog.showModal();
 const close=()=>{dialog.close();dialog.remove()};
 dialog.addEventListener('click',event=>{
  if(event.target.closest('[data-close]'))return close();
  const open=event.target.closest('[data-family-open]');if(open){close();return onOpenPerson?.(open.dataset.familyOpen)}
  if(event.target.closest('[data-family-timeline]')){close();document.querySelector('[data-workspace-tab=plan]')?.click();document.querySelector('[data-tl-mode=household]')?.click();document.querySelector('[data-timeline-panel]')?.scrollIntoView({block:'start'})}
 });
 dialog.addEventListener('cancel',()=>dialog.remove());
 return dialog;
}
