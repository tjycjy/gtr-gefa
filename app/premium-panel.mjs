// Planner / Home: premium follow-up. An adviser servicing reminder, not a grace-period or lapse rule.
import {premiumWatch,servicingSettings,validateServicingSettings,markPremiumPaid,followUpTitle} from './premium-servicing.mjs';
import {newTask} from './tasks.mjs';
import {formatDate} from './dates.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null?'amount not recorded':`S$${Number(v).toLocaleString('en-SG',{maximumFractionDigits:2})}`;
const NOTE='An adviser servicing reminder only. It is not a policy grace period or a lapse rule; the contract and insurer records decide those.';

export function premiumHomeCard(records,today){
 const w=premiumWatch(records,today,servicingSettings(records));
 return `<section class="card home-premium-watch"><div class="home-card-head"><h3>Premium follow-up</h3></div><p>${w.overdue.length?`<strong>${w.overdue.length} premium(s) unpaid</strong> across ${w.clientsToFollow.length} client(s) · longest ${Math.max(...w.overdue.map(r=>r.daysOverdue))} days`:'No unpaid premiums in the monitoring window.'} · ${w.upcoming.length} due in the next ${w.settings.upcomingDays} days.</p></section>`;
}

export function mountPremiumFollowUp(section,{records,today,onSave}){
 const settings=servicingSettings(records),w=premiumWatch(records,today,settings);
 const people=new Map(records.filter(r=>['client','lead'].includes(r.kind)).map(p=>[p.id,p]));
 const row=r=>`<div class="list-row premium-row ${r.status}" data-premium="${esc(r.policyId)}|${esc(r.dueDate)}"><div><strong>${esc(r.name)} · ${esc(r.product)}</strong><small>Due ${esc(formatDate(r.dueDate))} · ${esc(money(r.amount))}${r.reference?` · ${esc(r.reference)}`:''}${r.followUpTask?` · follow-up task on ${esc(formatDate(r.followUpTask.dueDate))}`:''}</small></div><div class="premium-state">${r.status==='overdue'?`<span class="pill amber">${r.daysOverdue} day${r.daysOverdue===1?'':'s'} overdue</span>`:r.status==='upcoming'?`<span class="pill">${r.daysUntil===0?'Due today':`In ${r.daysUntil} day${r.daysUntil===1?'':'s'}`}</span>`:`<span class="pill blue">Paid ${esc(formatDate(r.paidOn))}</span>`}</div><div class="form-actions">${r.status==='paid'?'':`<button type="button" class="quiet small" data-mark-paid>Mark paid</button>${r.status==='overdue'&&!r.followUpTask?'<button type="button" class="quiet small" data-remind>Remind me</button>':''}`}<button type="button" class="quiet small" data-person="${esc(r.personId)}">Client</button></div></div>`;
 section.innerHTML=`<div class="home-card-head"><div><h3>Premium follow-up</h3><p class="fine">Recorded policy premiums due in the last ${settings.monitorDays} days or the next ${settings.upcomingDays} days. ${NOTE}</p></div><button type="button" class="quiet small" id="servicingSettingsToggle" aria-expanded="false">Window</button></div>
  <form id="servicingSettings" class="form-grid" hidden><label>Monitor unpaid premiums for (days)<input name="monitorDays" type="number" min="7" max="365" step="1" value="${settings.monitorDays}"></label><label>Show upcoming premiums for (days)<input name="upcomingDays" type="number" min="0" max="120" step="1" value="${settings.upcomingDays}"></label><div class="full form-actions"><button class="primary">Save window</button></div><p class="error full" role="alert" data-error></p></form>
  <div class="premium-summary"><div><small>OVERDUE</small><strong>${w.overdue.length}</strong></div><div><small>CLIENTS TO FOLLOW UP</small><strong>${w.clientsToFollow.length}</strong></div><div><small>UPCOMING</small><strong>${w.upcoming.length}</strong></div><div><small>PAID (MARKED)</small><strong>${w.paid.length}</strong></div></div>
  ${w.clientsToFollow.length?`<p class="fine">Follow up: ${w.clientsToFollow.map(c=>`${esc(c.name)} (${c.count} unpaid, ${c.maxDays} days)`).join(' · ')}</p>`:''}
  <h4>Overdue</h4><div class="list">${w.overdue.map(row).join('')||'<p class="muted">Nothing unpaid. A policy in force counts as paid up; only instalments from the “Next premium due” date you record on a policy are watched.</p>'}</div>
  <h4>Upcoming</h4><div class="list">${w.upcoming.map(row).join('')||'<p class="muted">No recorded premiums due soon.</p>'}</div>
  ${w.paid.length?`<details><summary>Marked paid in the window (${w.paid.length})</summary><div class="list">${w.paid.map(row).join('')}</div></details>`:''}`;
 const form=section.querySelector('#servicingSettings'),toggle=section.querySelector('#servicingSettingsToggle');
 toggle.onclick=()=>{form.hidden=!form.hidden;toggle.setAttribute('aria-expanded',String(!form.hidden))};
 form.onsubmit=async e=>{e.preventDefault();try{await onSave(validateServicingSettings(Object.fromEntries(new FormData(form))))}catch(error){form.querySelector('[data-error]').textContent=error.message}};
 const find=el=>{const [policyId,dueDate]=el.closest('[data-premium]').dataset.premium.split('|');return w.rows.find(r=>r.policyId===policyId&&r.dueDate===dueDate)};
 section.querySelectorAll('[data-remind]').forEach(b=>b.onclick=async()=>{const r=find(b);const task=newTask({title:followUpTitle(r),dueDate:today,clientId:r.personId,notes:`Premium ${money(r.amount)} for ${r.product} was due ${formatDate(r.dueDate)}. Servicing reminder only.`});await onSave({...task,premiumFollowUp:{policyId:r.policyId,dueDate:r.dueDate,personId:r.personId}})});
 section.querySelectorAll('[data-mark-paid]').forEach(b=>b.onclick=()=>{const r=find(b),actions=b.parentElement;if(actions.querySelector('form'))return;b.hidden=true;actions.insertAdjacentHTML('beforeend',`<form class="collect-form"><label>Paid on<input name="paidOn" type="date" required value="${esc(today)}"></label><label>Amount (S$)<input name="amount" type="number" min="0" step="0.01" required value="${esc(r.amount??'')}"></label><button class="primary small">Save</button></form>`);const f=actions.querySelector('form');f.onsubmit=async e=>{e.preventDefault();try{await onSave(markPremiumPaid(people.get(r.personId),r.policyId,{dueDate:r.dueDate,paidOn:f.elements.paidOn.value,amount:f.elements.amount.value}))}catch(error){f.insertAdjacentHTML('beforeend',`<p class="error" role="alert">${esc(error.message)}</p>`)}}});
}
