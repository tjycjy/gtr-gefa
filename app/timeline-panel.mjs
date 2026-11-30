// Interactive life and retirement timeline for the Financial plan tab. Reads recorded facts,
// writes only dated scenario plans (tool 'life-timeline') when the adviser saves one.
import {lifeTimeline,combineTimelines,validateTimelineAssumptions,DEFAULT_ASSUMPTIONS,currentAgeOf,cpfContributes,cpfLifeEstimate,WHAT_IF_TYPES,validateWhatIf,whatIfList} from './life-timeline.mjs';
import {householdFor} from './household.mjs';
import {CPF_LIFE_REFERENCE_2026,SOURCES} from './sg-rules.mjs';
import {dashboardMetrics} from './financial-dashboard.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null?'Not recorded':`${v<0?'−':''}S$${Math.abs(Math.round(v)).toLocaleString('en-SG')}`;
const memory=new Map();// per person: {mode, age, compareId}

function series(rows,key){return rows.map(r=>({x:r.age??r.year,y:typeof key==='function'?key(r):r[key]}))}
function chart(lines,{marker,events=[]}){
 const W=760,H=240,L=58,R=12,T=14,B=28,all=lines.flatMap(l=>l.points.filter(p=>p.y!=null));
 if(!all.length)return '<p class="fine">Not enough recorded information to chart.</p>';
 const xs=all.map(p=>p.x),ys=all.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(0,...ys),y1=Math.max(1,...ys);
 const X=x=>L+(x-x0)/(x1-x0||1)*(W-L-R),Y=y=>T+(1-(y-y0)/(y1-y0||1))*(H-T-B);
 const step=Math.pow(10,Math.floor(Math.log10((y1-y0)||1))),ticks=[];for(let v=Math.ceil(y0/step)*step;v<=y1;v+=step)ticks.push(v);
 const fmt=v=>Math.abs(v)>=1e6?`${(v/1e6).toFixed(1)}m`:Math.abs(v)>=1e3?`${Math.round(v/1e3)}k`:String(v);
 const path=pts=>pts.filter(p=>p.y!=null).map((p,i)=>`${i?'L':'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
 return `<svg class="tl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Projected balances by age"><g class="tl-grid">${ticks.slice(0,8).map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${fmt(v)}</text>`).join('')}</g>
 ${y0<0?`<line class="tl-zero" x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}"/>`:''}
 ${lines.map(l=>`<path class="tl-line ${l.cls}" d="${path(l.points)}" fill="none"/>`).join('')}
 ${events.map(e=>`<circle class="tl-event" cx="${X(e.x)}" cy="${H-B+2}" r="3.5"><title>${esc(e.label)}</title></circle>`).join('')}
 <line class="tl-marker" x1="${X(marker)}" x2="${X(marker)}" y1="${T}" y2="${H-B}"/>
 <g class="tl-axis">${[x0,Math.round((x0+x1)/2),x1].map(v=>`<text x="${X(v)}" y="${H-6}" text-anchor="middle">${v}</text>`).join('')}</g></svg>`;
}

export function mountTimelinePanel(section,{person,records,onSave,onStatus}){
 const byId=new Map(records.filter(r=>['client','lead'].includes(r.kind)).map(r=>[r.id,r]));
 const household=householdFor(person.id,records);
 const adults=household?household.members.map(m=>({...m,person:byId.get(m.personId)})).filter(m=>m.person&&['client','lead'].includes(m.person.kind)&&m.status!=='former'):[];
 const partner=adults.find(m=>m.personId!==person.id&&['spouse','partner'].includes(m.role));
 const supports=household?household.members.filter(m=>m.financialDependant&&Number(m.annualSupportNeed)>0&&Number(m.supportYears)>0).map(m=>({name:m.name||'Dependant',annual:Number(m.annualSupportNeed),years:Number(m.supportYears)})):[];
 const saved=records.filter(r=>r.kind==='plan'&&r.tool==='life-timeline'&&r.clientId===person.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const plan=person.retirementPlan||{};
 const base={...DEFAULT_ASSUMPTIONS,retirementAge:plan.retirementAge??DEFAULT_ASSUMPTIONS.retirementAge,planningAge:Math.max(Number(plan.planningAge)||0,DEFAULT_ASSUMPTIONS.planningAge),cpfLifeMonthly:plan.cpfLifeMonthlyPayout??'',retirementMonthlySpend:plan.desiredMonthlyIncome??'',returnPercent:plan.annualGrowthPercent??DEFAULT_ASSUMPTIONS.returnPercent,...saved[0]?.inputs?.assumptions};
 const approved=records.filter(r=>r.kind==='plan'&&r.tool==='solution-proposal'&&r.clientId===person.id&&r.result?.status==='adviser_approved').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 const proposal=approved?{options:approved.result.options,label:approved.label}:null;
 const state={mode:'individual',view:'projected',age:null,compareId:'',assumptions:base,...memory.get(person.id)};
 if(state.view==='proposed'&&!proposal)state.view='projected';
 const VIEWS=[['current','Current arrangements'],['projected','Projected future'],['proposed','Proposed changes']];
 // Couple and Household views need each contributing adult's age (birthday, or a retirement-plan current age).
 const asOfDay=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'});
 const needAge=adults.filter(m=>!['child','grandchild','ward','dependant'].includes(m.role)&&currentAgeOf(m.person,asOfDay)==null).map(m=>m.person.name.replace(/^TEST \/ SYNTHETIC /,''));
 const ageNote=household&&needAge.length?`<p class="fine tl-age-note" data-tl-age-note>Couple and Household views need a birthday (or a current age in the retirement plan) for: <strong>${needAge.map(esc).join(', ')}</strong>. Add it in each person's Profile step.</p>`:'';
 const modes=[['individual','Individual']].concat(partner?[['couple','Couple']]:[]).concat(household&&adults.length?[['household','Household']]:[]);
 if(!modes.some(([m])=>m===state.mode))state.mode='individual';
 section.className='card wide timeline-panel';
 const build=()=>{
  const a=state.assumptions;
  const supportsFor=state.mode==='individual'?[]:supports;
  const own=lifeTimeline({person,records,assumptions:a,supports:supportsFor,proposal:state.view==='proposed'?proposal:null,whatIfs});
  const baseline=state.view==='proposed'?lifeTimeline({person,records,assumptions:a,supports:supportsFor,whatIfs}):null;
  // The same projection without the what-ifs, drawn dashed for comparison.
  const plain=whatIfs.some(w=>w.active!==false)?lifeTimeline({person,records,assumptions:a,supports:supportsFor,proposal:state.view==='proposed'?proposal:null}):null;
  const extra=state.mode==='couple'?[partner]:state.mode==='household'?adults.filter(m=>m.personId!==person.id):[];
  const others=extra.map(m=>{try{return lifeTimeline({person:m.person,records,assumptions:{...a,cpfLifeMonthly:m.person.retirementPlan?.cpfLifeMonthlyPayout??'',retirementMonthlySpend:m.person.retirementPlan?.desiredMonthlyIncome??''}})}catch(error){return {error:`${m.person.name}: ${error.message}`}}});
  const failed=others.filter(o=>o.error).map(o=>o.error),valid=others.filter(o=>!o.error);
  return {own,baseline,plain,combined:valid.length?combineTimelines([own,...valid]):null,failed};
 };
 const whatIfs=whatIfList(person);
 let ciCover=0;try{ciCover=Number(dashboardMetrics(person,records).coverFacts.criticalIllness?.value)||0}catch{}
 const saveWhatIfs=(list,msg)=>Promise.resolve(onSave({...person,timelineWhatIfs:list})).then(()=>onStatus?.(msg),error=>onStatus?.(error.message,true));
 const whatIfLine=w=>[w.oneOff?`one-off ${money(w.oneOff)}`:'',w.monthly?`${w.monthly>0?'+':'−'}${money(Math.abs(w.monthly))}/mo${w.years?` for ${w.years} yrs`:''}`:'',w.stopYears?`no income ${w.stopYears} yr${w.stopYears===1?'':'s'}`:'',
  w.type==='ci'?(w.insured&&w.payout?`insured · payout ${money(w.payout)}`:'not insured · no payout'):w.payout&&w.insured?`payout ${money(w.payout)}`:''].filter(Boolean).join(' · ');
 const whatIfHTML=own=>`<section class="tl-whatif"><div class="tl-whatif-head"><h4>What if…</h4><small class="fine">Add a life event at an age to see how spending and savings change. Dashed line = without what-ifs.</small></div>
  ${whatIfs.length?`<ul class="tl-whatif-list">${whatIfs.map(w=>`<li class="${w.active===false?'off':''}"><label class="contact-check"><input type="checkbox" data-tl-wi-on="${esc(w.id)}" ${w.active===false?'':'checked'} aria-label="Include ${esc(w.label)}"></label><span>${WHAT_IF_TYPES[w.type].icon}</span><span class="tl-wi-main"><strong>Age ${w.age} · ${own.rows[0].year+w.age-own.startAge} · ${esc(w.label)}</strong><small>${esc(whatIfLine(w)||'No change entered')}</small></span>${w.type==='ci'?`<button type="button" class="quiet small" data-tl-wi-ins="${esc(w.id)}">${w.insured?'Without insurance':'With insurance'}</button>`:''}<button type="button" class="quiet small" data-tl-wi-edit="${esc(w.id)}">Edit</button></li>`).join('')}</ul>`:''}
  <div class="wl-chips small">${Object.entries(WHAT_IF_TYPES).map(([k,t])=>`<button type="button" class="wl-suggest" data-tl-wi-add="${k}">+ ${t.icon} ${esc(t.label)}</button>`).join('')}</div><div data-tl-wi-slot></div></section>`;
 const whatIfForm=w=>{const n=(k,l,extra='')=>`<label>${l}<input name="${k}" type="number" step="any" inputmode="decimal" value="${esc(w[k]??'')}" ${extra}></label>`;
  return `<form class="form-grid tl-wi-form" data-tl-wi-form="${esc(w.id||'')}"><input type="hidden" name="type" value="${esc(w.type)}"><label>What happens<input name="label" maxlength="60" value="${esc(w.label)}"></label>${n('age','At age','required min="0" max="120" step="1"')}
   ${n('oneOff',"One-off cost (today's S$)",'min="0"')}${n('monthly','Spending change / month (S$, minus = less)')}${n('years','For how many years','min="1" step="1" placeholder="For life if blank"')}${n('stopYears','Years without income','min="0" step="1"')}
   <label class="contact-check"><input type="checkbox" name="insured" ${w.insured?'checked':''}>${w.type==='ci'?'Has CI insurance':'Insurance pays out'}</label>${n('payout','Insurance payout (S$)','min="0"')}
   <div class="form-actions full"><button class="primary" type="submit">Save what-if</button>${w.id?`<button type="button" class="quiet danger" data-tl-wi-del>Remove</button>`:''}<button type="button" class="quiet" data-tl-wi-cancel>Cancel</button></div></form>`};
 let model=null;
 const detail=()=>{
  const {own,combined,baseline,plain}=model,rows=own.rows,row=rows.find(r=>r.age===state.age)||rows[0],baseRow=baseline?.rows.find(r=>r.age===row.age),plainRow=plain?.rows.find(r=>r.age===row.age);
  const famRow=combined?.find(r=>r.year===row.year),compare=saved.find(s=>s.id===state.compareId);
  const toAge=r=>r.year-rows[0].year+own.startAge;
  const lines=combined?[{cls:'liquid',points:combined.map(r=>({x:toAge(r),y:r.liquid}))},{cls:'cpf',points:combined.map(r=>({x:toAge(r),y:r.cpfTotal}))},{cls:'networth',points:combined.map(r=>({x:toAge(r),y:r.netWorth}))}]
   :[{cls:'liquid',points:series(rows,'liquid')},{cls:'cpf',points:series(rows,'cpfTotal')},{cls:'networth',points:series(rows,'netWorth')}];
  if(!combined)lines.push({cls:'gap',points:series(rows,'deathGap')});
  if(baseline)lines.push({cls:'compare',points:series(baseline.rows,'liquid')});
  if(plain&&!combined)lines.push({cls:'compare',points:series(plain.rows,'liquid')});
  if(compare?.result?.points)lines.push({cls:'compare',points:compare.result.points.map(p=>({x:p.age,y:p.liquid}))});
  const events=rows.flatMap(r=>r.events.map(e=>({x:r.age,label:`Age ${r.age}: ${e.label}`})));
  const sums=row.retirementSums,upcoming=rows.filter(r=>r.age>=row.age&&r.events.length);
  let readout=combined&&famRow?[['Household income · per year',money(famRow.income)],['Household spending · per year',money(famRow.expenses)],['Premiums · per year',money(famRow.premiums)],['CPF LIFE estimates · per year',money(famRow.cpfLife)],['Liquid savings',money(famRow.liquid)],['CPF total',money(famRow.cpfTotal)],['Net worth',money(famRow.netWorth)],['Death protection gap',money(famRow.deathGap)]]
   :[['Income · per year',money(row.income)],['Take-home after CPF · per year',money(row.takeHome)],['Spending · per year',money(row.expenses)],['Premiums · per year',money(row.premiums)],['CPF LIFE estimate · per year',row.age>=65?money(row.cpfLife):'From 65'],['Liquid savings',money(row.liquid)],['Net worth',money(row.netWorth)],['Death protection gap',row.deathGap==null?'No income target':money(row.deathGap)],['Net cashflow · this year',money(row.net)]];
  if(plainRow&&!combined){const d=row.liquid-plainRow.liquid;readout.push(['Liquid vs without what-ifs',`${d>=0?'+':'−'}S$${Math.abs(Math.round(d)).toLocaleString('en-SG')}`])}
  if(baseRow&&!combined){const d=(v,b)=>v==null||b==null?'':` (${v-b>=0?'+':'−'}S$${Math.abs(Math.round(v-b)).toLocaleString('en-SG')} vs projected)`;readout.push(['Liquid savings with proposal',money(row.liquid)+d(row.liquid,baseRow.liquid)],['Death gap with proposal',money(row.deathGap)+d(row.deathGap,baseRow.deathGap)])}
  section.querySelector('[data-tl-chart]').innerHTML=chart(lines,{marker:row.age,events});
  section.querySelector('[data-tl-caption]').innerHTML=`Age <strong>${row.age}</strong> · ${row.year}${combined&&famRow?` · ${esc(famRow.members.map(m=>`${m.name.replace(/^TEST \/ SYNTHETIC /,'')} ${m.age}`).join(', '))}`:''}`;
  section.querySelector('[data-tl-detail]').innerHTML=`<div class="tl-readout">${readout.map(([l,v])=>`<div><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`).join('')}</div>
   <div class="tl-two"><div><h4>CPF at age ${row.age}${combined?' · this client':''}</h4><div class="tl-cpf">${['oa','sa','ma','ra'].map(k=>`<div><small>${k.toUpperCase()}</small><strong>${money(row.cpf[k])}</strong></div>`).join('')}</div>
    <p class="fine">Cohort turning 55 in ${sums.cohortYear}: BRS ${money(sums.brs)} · FRS ${money(sums.frs)} · ERS ${money(sums.ers)} <span class="pill ${sums.official?'':'amber'}">${sums.official?'Official':'Not yet announced'}</span> · BHS ${money(row.bhs)}.</p>
    ${(()=>{const ra55=(rows.find(r=>r.age===55)||rows[0]).cpf.ra,mine=cpfLifeEstimate(ra55,sums);
     return `<div class="tl-cpflife"><p class="wl-label">CPF LIFE ESTIMATE · A MONTH FROM 65</p><div class="tl-cpf">${['brs','frs','ers'].map(k=>`<div><small>Max ${k.toUpperCase()}</small><strong>≈ ${money(cpfLifeEstimate(sums[k],sums))}</strong></div>`).join('')}<div><small>Their RA at 55</small><strong>≈ ${money(mine)}</strong></div></div>
     <p class="fine">Projected RA at 55: ${money(ra55)}${own.cpfContributing?'':' (not contributing to CPF)'}. Scaled from the CPF Board's 2026-cohort figures (${CPF_LIFE_REFERENCE_2026.map(r=>`${r.sum} ≈ ${money(r.monthlyFrom65)}`).join(' · ')}); use the CPF Payout Estimator for an exact figure. ${mine&&Number(state.assumptions.cpfLifeMonthly)!==mine?`<button type="button" class="quiet small" data-tl-use-cpflife="${mine}">Use ${money(mine)}/mo in the timeline</button>`:''}</p></div>`})()}</div>
    <div><h4>Milestones ahead</h4>${upcoming.length?`<ul class="tl-events">${upcoming.flatMap(r=>r.events.map(e=>`<li><b>${r.age}</b> ${esc(e.label)}</li>`)).slice(0,6).join('')}</ul>`:'<p class="fine">No recorded milestones after this age.</p>'}
    ${own.depletionAge!==null?`<p class="warning">At these assumptions liquid savings run out at age ${own.depletionAge}.</p>`:''}</div></div>`;
 };
 const render=()=>{
  try{model=build()}catch(error){section.innerHTML=`<div class="home-card-head"><div><h3>Life &amp; retirement timeline</h3><p class="fine">See how this client's position changes through the years.</p></div></div><p class="empty">${esc(error.message)}</p>${ageNote}`;return}
  const {own,failed}=model;
  if(state.age==null||state.age<own.startAge||state.age>own.assumptions.planningAge)state.age=Math.min(own.assumptions.retirementAge,own.assumptions.planningAge);
  const compare=saved.find(s=>s.id===state.compareId);
  section.innerHTML=`<div class="home-card-head"><div><h3>Life &amp; retirement timeline</h3><p class="fine">Move through the years to see projected changes. Illustration on your assumptions; CPF rules verified ${esc(own.rulesVerified)}.</p></div>
   <div class="segmented" role="radiogroup" aria-label="Planning view">${modes.map(([m,label])=>`<button type="button" role="radio" aria-checked="${state.mode===m}" aria-pressed="${state.mode===m}" data-tl-mode="${m}">${label}</button>`).join('')}</div></div>
   ${ageNote}${failed.length?`<p class="warning">${esc(failed.join(' '))}</p>`:''}
   <div class="tl-legend"><span><i class="liquid"></i>Liquid savings</span><span><i class="cpf"></i>CPF total</span><span><i class="networth"></i>Net worth</span>${state.mode==='individual'?'<span><i class="gap"></i>Death protection gap</span>':''}${state.view==='proposed'?'<span><i class="compare"></i>Liquid savings before proposal</span>':''}${compare?`<span><i class="compare"></i>${esc(compare.label)}</span>`:''}${model.plain&&state.mode==='individual'?'<span><i class="compare"></i>Liquid savings without what-ifs</span>':''}</div>
   <div class="segmented tl-views" role="radiogroup" aria-label="Timeline view">${VIEWS.map(([v,l])=>`<button type="button" role="radio" aria-checked="${state.view===v}" aria-pressed="${state.view===v}" data-tl-view="${v}" ${v==='proposed'&&!proposal?'disabled title="Approve a proposal in Suitability first"':''}>${l}</button>`).join('')}</div>
   <label class="contact-check tl-cpf-toggle"><input type="checkbox" data-tl-cpf ${own.cpfContributing?'checked':''}>Contributes to CPF <small class="fine">untick for business owners and freelancers who don't</small></label>
   ${state.view==='current'?currentPanel():''}
   <div data-tl-chart ${state.view==='current'?'hidden':''}></div>
   <label class="tl-slider"><span data-tl-caption></span><input type="range" min="${own.startAge}" max="${own.assumptions.planningAge}" step="1" value="${state.age}" data-tl-age aria-label="Age to inspect"></label>
   <div data-tl-detail></div>
   ${state.view==='current'?'':whatIfHTML(own)}
   <details class="tl-assumptions"><summary>Assumptions</summary><form class="form-grid" data-tl-form>
    <label>Salary growth (%)<input name="salaryGrowthPercent" type="number" step="0.1" value="${esc(state.assumptions.salaryGrowthPercent)}"></label>
    <label>Inflation (%)<input name="inflationPercent" type="number" step="0.1" value="${esc(state.assumptions.inflationPercent)}"></label>
    <label>Investment return (%)<input name="returnPercent" type="number" step="0.1" value="${esc(state.assumptions.returnPercent)}"></label>
    <label>Retirement age<input name="retirementAge" type="number" step="1" value="${esc(state.assumptions.retirementAge)}"></label>
    <label>Planning age<input name="planningAge" type="number" step="1" value="${esc(state.assumptions.planningAge)}"></label>
    <label>CPF LIFE estimate per month (S$)<input name="cpfLifeMonthly" type="number" step="1" value="${esc(state.assumptions.cpfLifeMonthly)}" placeholder="From CPF Payout Estimator"></label>
    <label>Retirement spending per month (S$)<input name="retirementMonthlySpend" type="number" step="1" value="${esc(state.assumptions.retirementMonthlySpend)}" placeholder="Uses recorded expenses if blank"></label>
    <label>Outstanding home loan (S$)<input name="mortgageBalance" type="number" step="1" value="${esc(state.assumptions.mortgageBalance)}"></label>
    <label>Home loan interest rate (%)<input name="mortgageRatePercent" type="number" step="0.01" value="${esc(state.assumptions.mortgageRatePercent)}"></label>
    <label>Monthly instalment (S$)<input name="mortgageMonthlyPayment" type="number" step="1" value="${esc(state.assumptions.mortgageMonthlyPayment)}" placeholder="Assumed inside recorded expenses"></label>
    <label>Liabilities repaid by age (if no loan details)<input name="mortgageEndAge" type="number" step="1" value="${esc(state.assumptions.mortgageEndAge)}" placeholder="Held constant if blank"></label>
    <p class="fine full" data-tl-error role="status"></p></form></details>
   ${own.unknown.length?`<ul class="tl-unknown">${own.unknown.map(u=>`<li>${esc(u)}</li>`).join('')}</ul>`:''}
   <div class="form-actions tl-actions"><input class="tl-label" data-tl-label aria-label="Scenario name" value="${esc(`${person.name.replace(/^TEST \/ SYNTHETIC /,'')} · ${state.mode} timeline`)}"><button type="button" class="primary" data-tl-save>Save scenario</button>${saved.length?`<label class="tl-compare">Compare with<select data-tl-compare><option value="">No comparison</option>${saved.map(s=>`<option value="${esc(s.id)}" ${s.id===state.compareId?'selected':''}>${esc(s.label)} · ${esc(String(s.createdAt).slice(0,10))}</option>`).join('')}</select></label>`:''}</div>
   <p class="fine">${esc(own.caveat)} Sources: CPF Board (retirement sums, interest rates, Basic Healthcare Sum).</p>`;
  detail();
  section.querySelectorAll('[data-tl-mode]').forEach(b=>b.onclick=()=>{state.mode=b.dataset.tlMode;remember();render()});
  section.querySelectorAll('[data-tl-view]').forEach(b=>b.onclick=()=>{state.view=b.dataset.tlView;remember();render()});
  if(state.view==='current'){section.querySelector('.tl-slider').hidden=true;section.querySelector('[data-tl-detail]').hidden=true}
  const slider=section.querySelector('[data-tl-age]');slider.oninput=()=>{state.age=Number(slider.value);remember();detail()};
  const form=section.querySelector('[data-tl-form]');form.onchange=()=>{const next={...state.assumptions,...Object.fromEntries(new FormData(form))};try{validateTimelineAssumptions(next);state.assumptions=next;remember();render();section.querySelector('.tl-assumptions').open=true}catch(error){form.querySelector('[data-tl-error]').textContent=error.message}};
  section.querySelector('[data-tl-cpf]').onchange=e=>Promise.resolve(onSave({...person,cpfContributing:e.target.checked})).then(()=>onStatus?.(e.target.checked?'CPF contributions on.':'CPF contributions off.'),error=>onStatus?.(error.message,true));
  section.querySelector('[data-tl-detail]').addEventListener('click',e=>{const b=e.target.closest('[data-tl-use-cpflife]');if(!b)return;state.assumptions={...state.assumptions,cpfLifeMonthly:b.dataset.tlUseCpflife};remember();render()});
  const wiSlot=section.querySelector('[data-tl-wi-slot]');
  const openWhatIf=w=>{wiSlot.innerHTML=whatIfForm(w);const f=wiSlot.querySelector('form');f.querySelector('[name=age]').focus();
   f.querySelector('[data-tl-wi-cancel]').onclick=()=>{wiSlot.innerHTML=''};
   f.querySelector('[data-tl-wi-del]')?.addEventListener('click',()=>saveWhatIfs(whatIfs.filter(x=>x.id!==w.id),'What-if removed.'));
   f.onsubmit=e=>{e.preventDefault();try{const d=Object.fromEntries(new FormData(f));const item=validateWhatIf({...d,insured:f.querySelector('[name=insured]').checked,id:w.id,active:w.active});
    state.age=item.age;remember();saveWhatIfs([...whatIfs.filter(x=>x.id!==item.id),item].sort((a,b)=>a.age-b.age),'What-if saved.')}catch(error){onStatus?.(error.message,true)}}};
  section.querySelectorAll('[data-tl-wi-add]').forEach(b=>b.onclick=()=>{const t=WHAT_IF_TYPES[b.dataset.tlWiAdd];openWhatIf({...t,type:b.dataset.tlWiAdd,age:state.age,insured:b.dataset.tlWiAdd==='ci'?ciCover>0:false,payout:b.dataset.tlWiAdd==='ci'&&ciCover?ciCover:''})});
  section.querySelectorAll('[data-tl-wi-edit]').forEach(b=>b.onclick=()=>openWhatIf(whatIfs.find(x=>x.id===b.dataset.tlWiEdit)));
  section.querySelectorAll('[data-tl-wi-on]').forEach(c=>c.onchange=()=>saveWhatIfs(whatIfs.map(x=>x.id===c.dataset.tlWiOn?{...x,active:c.checked}:x),c.checked?'What-if included.':'What-if left out.'));
  section.querySelectorAll('[data-tl-wi-ins]').forEach(b=>b.onclick=()=>{const w=whatIfs.find(x=>x.id===b.dataset.tlWiIns);if(!w.insured&&!w.payout){openWhatIf({...w,insured:true,payout:ciCover||''});return}saveWhatIfs(whatIfs.map(x=>x.id===w.id?{...x,insured:!x.insured}:x),w.insured?'Showing it without insurance.':'Showing it with insurance.')});
  section.querySelector('[data-tl-compare]')?.addEventListener('change',e=>{state.compareId=e.target.value;remember();render()});
  section.querySelector('[data-tl-save]').onclick=async()=>{try{const {own}=model,now=new Date().toISOString();await onSave({id:crypto.randomUUID(),kind:'plan',schemaVersion:1,tool:'life-timeline',clientId:person.id,mode:'scenario',adviserReviewRequired:true,label:section.querySelector('[data-tl-label]').value.trim().slice(0,120)||'Timeline scenario',createdAt:now,updatedAt:now,inputs:{mode:state.mode,assumptions:validateTimelineAssumptions(state.assumptions)},result:{rulesVerified:own.rulesVerified,startAge:own.startAge,depletionAge:own.depletionAge,points:own.rows.map(r=>({age:r.age,year:r.year,liquid:r.liquid,cpfTotal:r.cpfTotal,netWorth:r.netWorth,deathGap:r.deathGap}))}});onStatus?.('Timeline scenario saved in the encrypted vault.')}catch(error){onStatus?.(error.message,true)}};
 };
 const currentPanel=()=>{let m;try{m=dashboardMetrics(person,records)}catch{return ''}
  const bar=(label,cover,target)=>{const pct=cover==null||target==null||target<=0?null:Math.min(100,cover/target*100);return `<div class="tl-need"><div><span>${esc(label)}</span><strong>${money(cover)}${target!=null?` <small>of ${money(target)}</small>`:''}</strong></div><div class="earn-track${pct==null?' unknown':''}"><i style="width:${pct??0}%"></i></div></div>`};
  const c=m.cover;return `<div class="tl-current"><div class="tl-readout">${[['Net worth',money(m.snapshot.netWorth)],['Liquid savings',money((m.cashSavings??0)+(m.investments??0))],['CPF OA · SA · MA',[m.cpf.oa,m.cpf.sa,m.cpf.ma].map(money).join(' · ')],['Premiums · per year',money(m.premiums.annualized)]].map(([l,v])=>`<div><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`).join('')}</div>
   <h4>Protection today</h4>${bar('Death',m.coverFacts.death?.value??null,c.death.required)}${bar('TPD',m.coverFacts.tpd?.value??null,c.tpd.required)}${bar('Critical illness',m.coverFacts.criticalIllness?.value??null,c.criticalIllness.required)}${bar('Early critical illness',m.coverFacts.earlyCriticalIllness?.value??null,c.earlyCriticalIllness.required)}
   <p class="fine">Recorded facts and active policies today. Targets use the agreed multipliers; unknown cover stays unknown.</p></div>`};
 const remember=()=>memory.set(person.id,{mode:state.mode,view:state.view,age:state.age,compareId:state.compareId,assumptions:state.assumptions});
 render();
}
