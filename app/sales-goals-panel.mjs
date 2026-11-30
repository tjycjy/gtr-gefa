// Sales goals card (Performance & Earnings) and its compact Home summary. Goals are adviser-entered;
// actuals are GE statements or, until reconciled, recorded cases (labelled provisional).
import {SALES_GOALS_ID,validateSalesGoals,salesGoalProgress} from './performance-earnings.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money=v=>v==null?'—':`S$${Math.round(v).toLocaleString('en-SG')}`;
export const goalsRecord=records=>records.find(row=>row.id===SALES_GOALS_ID)||null;
export const goalProgress=(records,year)=>salesGoalProgress(records,goalsRecord(records)?.years||{},year);

function bars(p,key,goalKey,label){
 const hi=Math.max(1,...p.months.map(m=>Math.max(m[key]||0,m[goalKey].value||0)));
 return `<figure class="goal-chart"><figcaption>${esc(label)} · monthly actual vs goal</figcaption><div class="goal-bars" role="img" aria-label="${esc(label)} by month, actual against goal">${p.months.map(m=>`<div class="goal-col" title="${esc(m.name)}: ${money(m[key])} of ${money(m[goalKey].value)}${m[goalKey].phased?' (even phasing)':''}${m.basis==='cases'?' · provisional':''}"><div class="goal-track">${m[goalKey].value!=null?`<i class="goal-mark ${m[goalKey].phased?'phased':''}" style="bottom:${(m[goalKey].value/hi*100).toFixed(1)}%"></i>`:''}<b class="${m.basis==='cases'?'provisional':''} ${m[key]!=null&&m[goalKey].value!=null&&m[key]>=m[goalKey].value?'met':''}" style="height:${((m[key]||0)/hi*100).toFixed(1)}%"></b></div><span>${esc(m.name)}</span></div>`).join('')}</div></figure>`;
}
const progress=(label,ytd,goal,percent)=>`<div class="production-goal"><span>${esc(label)} year to date</span><strong>${money(ytd)} / ${goal==null?'goal not set':money(goal)}${percent!=null?` · ${percent}%`:''}</strong><progress max="${goal||1}" value="${Math.min(ytd,goal||0)}"></progress></div>`;

export function salesGoalsHomeCard(records,year){
 const p=goalProgress(records,year);
 return `<section class="card home-sales-goals"><div class="home-card-head"><h3>Sales goals &amp; awards · ${esc(year)}</h3></div>${p.goals?`<div class="production-goal-grid">${progress('FYC',p.ytdFyc,p.annualFyc,p.fycPercent)}${progress('FYP',p.ytdFyp,p.annualFyp,p.fypPercent)}</div>`:'<p class="fine">No FYC or FYP goal set for this year. Set one in Performance &amp; Earnings.</p>'}</section>`;
}

export function mountSalesGoals(section,{records,year,onSave}){
 const saved=goalsRecord(records),p=goalProgress(records,year),g=saved?.years?.[year]||{};
 const val=v=>v==null?'':v;
 section.innerHTML=`<div class="home-card-head"><div><h3>Sales goals · ${esc(year)}</h3><p class="fine">Your FYC and FYP goals against GE statements${p.provisionalMonths.length?`; ${esc(p.provisionalMonths.join(', '))} use recorded cases until a statement is reconciled (provisional)`:''}.</p></div><button type="button" class="quiet small" id="editSalesGoals" aria-expanded="false">${p.goals?'Edit goals':'Set goals'}</button></div>
  ${p.goals?`<div class="production-goal-grid">${progress('FYC',p.ytdFyc,p.annualFyc,p.fycPercent)}${progress('FYP',p.ytdFyp,p.annualFyp,p.fypPercent)}</div><div class="goal-charts">${p.annualFyc!=null||p.goals.monthlyFyc.some(v=>v!=null)?bars(p,'fyc','goalFyc','FYC'):''}${p.annualFyp!=null||p.goals.monthlyFyp.some(v=>v!=null)?bars(p,'fyp','goalFyp','FYP'):''}</div><p class="fine">Dashed markers are an even 1/12 phasing of the annual goal; solid markers are monthly goals you set. Lighter bars are provisional.</p>`:'<p class="empty">No goals set for this year yet.</p>'}
  <form id="salesGoalsForm" class="form-grid" hidden><input type="hidden" name="year" value="${esc(year)}"><label>Annual FYC goal (S$)<input name="annualFyc" type="number" min="0" step="1" value="${val(g.annualFyc)}"></label><label>Annual FYP goal (S$)<input name="annualFyp" type="number" min="0" step="1" value="${val(g.annualFyp)}"></label>
   <details class="full"><summary>Monthly goals (optional; blank months use even phasing)</summary><div class="goal-month-grid">${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m,i)=>`<fieldset><legend>${m}</legend><label>FYC (S$)<input name="fyc${i+1}" type="number" min="0" step="1" value="${val(g.monthlyFyc?.[i])}"></label><label>FYP (S$)<input name="fyp${i+1}" type="number" min="0" step="1" value="${val(g.monthlyFyp?.[i])}"></label></fieldset>`).join('')}</div></details>
   <label class="full">Note<input name="note" maxlength="200" value="${esc(g.note||'')}" placeholder="e.g. Agreed with manager, Jan 2026"></label><div class="full form-actions"><button class="primary">Save goals</button></div><p class="error full" role="alert" data-error></p></form>`;
 const form=section.querySelector('#salesGoalsForm'),toggle=section.querySelector('#editSalesGoals');
 toggle.onclick=()=>{form.hidden=!form.hidden;toggle.setAttribute('aria-expanded',String(!form.hidden))};
 form.onsubmit=async e=>{e.preventDefault();try{const goals=validateSalesGoals(Object.fromEntries(new FormData(form)));await onSave?.({...(saved||{}),id:SALES_GOALS_ID,kind:'form',category:'sales_goals',title:'Private sales goals',years:{...(saved?.years||{}),[year]:goals}})}catch(error){form.querySelector('[data-error]').textContent=error.message}};
}
