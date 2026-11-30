// Commission autopilot (owner request, 16 Nov 2026: "key in less, more automation").
// 1) Every policy the adviser sold gets a forecast case with the verified GEFA rate for its product and premium term.
// 2) Cases that only carry a first-year rate guessed from a statement are upgraded to the full GEFA schedule.
// 3) Each GE statement line is checked against the GEFA rate for that policy year, so under- or over-payments show up.
// Rates come from the owner-only /api/commission/index (Product Listing 13 Nov 2026). Nothing is saved until the adviser taps Apply.
import {COMMISSION_SETUP_ID,commissionSetup,rateFor,addMonths} from './commission-schedule.mjs';
import {GE_RECONCILIATION_PREFIX} from './ge-reconciliation.mjs';
import {PLAN_TYPES} from './ge-statement.mjs';
import {scheduleFrom} from './commission-rates.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').toLowerCase().replace(/\(.*?\)/g,' ').replace(/[^a-z0-9]+/g,' ').replace(/\bsupreme health\b/g,'supremehealth').replace(/\btotal care\b/g,'totalcare').replace(/\bcare shield\b/g,'careshield').replace(/\bpay assure\b/g,'payassure').trim().replace(/ policy$/,'').replace(/^great payassure$/,'payassure');
const digits=s=>String(s||'').replace(/\D/g,'');
const sameRef=(a,b)=>digits(a).length>=6&&digits(a)===digits(b);
const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
const isGe=p=>!p.insurer||/great\s*eastern|\bge\b|gels|gefa/i.test(p.insurer);
const monthsBetween=(a,b)=>{const [ay,am,ad]=a.split('-').map(Number),[by,bm,bd]=b.split('-').map(Number);return (by-ay)*12+(bm-am)-(bd<ad?1:0)};

// The GEFA listing item for a product name: exact name, then alias, then the longest listed name contained in it.
export function findProduct(productName,items){
 const n=norm(productName);if(!n)return null;
 const live=(items||[]).filter(i=>i.table!=='GI'),score=i=>i.status==='current'?2:i.status==='check'?1:0;
 const exact=live.filter(i=>norm(i.product)===n||(i.aliases||[]).some(a=>norm(a)===n)).sort((a,b)=>score(b)-score(a));if(exact.length)return exact[0];
 const within=live.filter(i=>{const m=norm(i.product);return m.length>4&&(` ${n} `.includes(` ${m} `))}).sort((a,b)=>norm(b.product).length-norm(a.product).length||score(b)-score(a));
 return within[0]||null;
}
// The listing row for the policy's premium term. Whole-life / full-pay products have one row; ladders need the term.
export function findTerm(item,{termYears,premiumType,productName}={}){
 const rows=item?.terms||[];if(!rows.length)return {row:null,reason:'no rates'};
 if(rows.length===1)return {row:rows[0]};
 if(/\bcpf/i.test(productName||'')){const cpf=rows.find(r=>/\bcpf/i.test(r.term));if(cpf)return {row:cpf}}  // e.g. GREAT Invest Advantage (CPF) → the CPFIS row
 const t=Number(termYears);
 if(Number.isFinite(t)&&t>0){const hit=rows.find(r=>r.termYears===t)||(t>=25?rows.find(r=>r.termYears===25):null);return hit?{row:hit}:{row:null,reason:`no ${t}-year option in the listing`}}
 if(premiumType==='regular'){const full=rows.find(r=>/full pay|whole of life|all terms/i.test(r.term));if(full)return {row:full}}
 return {row:null,reason:'premium term needed'};
}
// Government schemes GE administers pay the adviser nothing: never ask for details or forecast them.
const GOVERNMENT=/dependants'? protection scheme|\bdps\b|medishield life|careshield life/i;
const caseFor=(cases,policy)=>cases.find(c=>c.policyId===policy.id||(policy.policyReference&&sameRef(c.policyReference,policy.policyReference)));

export function autopilotPlan(records,items){
 const setup=commissionSetup(records),schedules=new Map(setup.schedules.map(s=>[s.id,s]));
 const cases=(records||[]).filter(r=>r.kind==='production'&&!r.deletedAt&&r.caseStatus!=='CANCELLED');
 const people=(records||[]).filter(r=>['lead','client'].includes(r.kind)&&!r.deletedAt&&!r.archivedAt);
 const ready=[],needs=[];
 // FPMS policies the adviser records as riders on a Shield plan (TotalCare, Hospital Cash) earn their own commission.
 const linked=pol=>(pol.riders||[]).filter(r=>r.policyReference&&r.fpms).map(r=>({id:`${pol.id}:${r.id}`,productName:r.fpms.product||r.name,policyReference:r.policyReference,premiumAmount:r.fpms.premium??r.premium,
  premiumFrequency:['monthly','quarterly','half_yearly','annual'].includes(r.fpms.frequency)?r.fpms.frequency:'annual',premiumType:r.fpms.frequency==='single'?'single':'regular',startDate:r.fpms.startDate,insurer:pol.insurer,soldBy:pol.soldBy}))
  .concat((pol.detailFacts?.linkedRiders||[]).map(l=>({id:`${pol.id}:${l.family}`,productName:l.product,policyReference:l.policyReference,premiumAmount:l.premium,premiumFrequency:['monthly','quarterly','half_yearly','annual'].includes(l.frequency)?l.frequency:'annual',premiumType:'regular',startDate:l.startDate,insurer:pol.insurer,soldBy:pol.soldBy})));
 for(const person of people)for(const policy of (person.policies||[]).flatMap(pol=>[pol,...linked(pol)])){
  if(policy.archivedAt||policy.soldBy==='other'||!isGe(policy)||!policy.productName||GOVERNMENT.test(policy.productName))continue;
  const kase=caseFor(cases,policy),current=kase&&schedules.get(kase.scheduleId);
  if(kase&&current&&current.channel!=='assumption')continue;  // already on a real schedule
  const item=findProduct(policy.productName,items),base={person,policy,kase,action:kase?'upgrade':'create'};
  if(!item){needs.push({...base,reason:`"${policy.productName}" is not in the GEFA listing (check the product name)`});continue}
  const {row,reason}=findTerm(item,{termYears:policy.paymentTermYears||kase?.premiumTermYears,premiumType:policy.premiumType,productName:policy.productName});
  if(!row){needs.push({...base,item,reason:reason==='premium term needed'?'add the premium term (years) on the policy':reason});continue}
  const start=[policy.firstPaymentDate,policy.startDate,kase?.policyStartDate].find(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||''));
  const premium=Number(policy.fpms?.premium??policy.premiumAmount??kase?.instalmentPremium);  // FPMS's own premium beats a Shield total typed as a bundle
  if(!kase&&(!start||!(premium>0)))  {needs.push({...base,item,row,reason:!start?'add the start date on the policy':'add the premium on the policy'});continue}
  ready.push({...base,item,row,start,premium});
 }
 return {ready,needs};
}

// Records to save for the ready proposals: one setup row with any new GEFA schedules, plus new or updated cases.
export function applyPlan(records,ready,{source,sourceDate},at=new Date().toISOString()){
 const setup=commissionSetup(records),schedules=[...setup.schedules],added=[],out=[];
 for(const p of ready){
  let s=scheduleFrom(p.item,p.row,{source,sourceDate});
  const same=schedules.find(x=>x.label===s.label&&x.source===s.source&&x.sourceDate===s.sourceDate);
  if(same)s=same;else{schedules.push(s);added.push(s.label)}
  const frequency=p.policy.premiumType==='single'||p.item.single?'single':p.policy.premiumFrequency||p.kase?.forecastFrequency||'annual';
  if(p.kase)out.push({...p.kase,scheduleId:s.id,premiumTermYears:p.row.termYears??p.kase.premiumTermYears??null,rateSource:'GEFA listing (autopilot)',updatedAt:at});
  else out.push({id:crypto.randomUUID(),kind:'production',clientId:p.person.id,policyId:p.policy.id,title:`${p.policy.productName}${p.policy.policyReference?' …'+digits(p.policy.policyReference).slice(-4):''}`,
   policyReference:p.policy.policyReference||'',productName:p.policy.productName,productClass:p.item.table==='A'?'LIFE':'AH',caseStatus:'ACTIVE',month:p.start.slice(0,7),
   production:0,expectedCommission:0,receivedCommission:0,scheduleId:s.id,forecastFrequency:frequency,instalmentPremium:p.premium,policyStartDate:p.start,
   premiumTermYears:p.row.termYears??(Number(p.policy.paymentTermYears)||null),collections:[],source:'Created by commission autopilot from the policy',createdAt:at});
 }
 const setupRow={...setup,schedules,id:COMMISSION_SETUP_ID,kind:'form',category:'commission_setup',title:'Private commission setup',
  audit:[...setup.audit,{at,change:`Commission autopilot: ${ready.length} case(s), ${added.length} new GEFA schedule(s)`}]};
 return {records:[setupRow,...out],added};
}

// Each GE statement line against the GEFA rate for that policy year. Statement rate is what GE paid; tolerance 0.05 points.
export function statementCheck(records,items){
 const setup=commissionSetup(records),schedules=new Map(setup.schedules.map(s=>[s.id,s]));
 const cases=(records||[]).filter(r=>r.kind==='production'&&!r.deletedAt);
 const policies=new Map((records||[]).filter(r=>['lead','client'].includes(r.kind)).flatMap(p=>(p.policies||[]).map(x=>[x.id,x])));
 const statements=(records||[]).filter(r=>r.kind==='form'&&r.category==='ge_reconciliation'&&r.id?.startsWith(GE_RECONCILIATION_PREFIX)&&!r.deletedAt&&r.statement?.lines);
 const rows=[];
 for(const st of statements)for(const l of st.statement.lines){
  if(!l.policy||!(l.premium>0))continue;
  // A rider line (Accident & Hospital section, e.g. ACCP II on a GLA4 policy) shares the base policy number but has its own rate:
  // never check it against the base plan's schedule (that raised false "underpaid" flags).
  const rider=l.section&&l.section!=='life';
  const kase=cases.find(c=>sameRef(c.policyReference,l.policy)),schedule=!rider&&kase&&schedules.get(kase.scheduleId);
  let expected=null,basis='';
  const start=kase?.policyStartDate||(kase?.policyId&&policies.get(kase.policyId)?.startDate)||l.issueDate;
  const year=start&&l.txDate?Math.floor(monthsBetween(start,l.txDate)/12)+1:(l.firstYear?1:null);
  if(schedule&&schedule.channel!=='assumption'&&year){expected=rateFor(schedule,year);basis=schedule.label}
  else{const item=findProduct(PLAN_TYPES[l.plan]?.name||(!rider&&kase?.productName)||'',items),only=item&&item.terms.length===1?item.terms[0]:null;if(only&&year&&year<=6){expected=only.rates[year-1];basis=item.product+' (GEFA)'}}
  if(expected==null)continue;
  const gap=cents(l.premium*expected/100-l.commission);
  rows.push({period:st.period,policy:l.policy,plan:PLAN_TYPES[l.plan]?.name||l.plan,txDate:l.txDate,year,premium:l.premium,paidRate:l.rate,expectedRate:expected,paid:l.commission,gap,basis,flag:Math.abs(l.rate-expected)>0.05&&Math.abs(gap)>=1});
 }
 return rows.sort((a,b)=>Number(b.flag)-Number(a.flag)||b.period.localeCompare(a.period));
}

export async function mountCommissionAutopilot(section,{getToken,records,onSaveMany,toast=()=>{}}){
 section.className='card autopilot-card';section.innerHTML='<p class="fine">Commission autopilot: loading GEFA rates…</p>';
 let meta;try{const token=await getToken();const r=await fetch('./api/commission/index',{cache:'no-store',headers:{Authorization:'Bearer '+token}});meta=await r.json();if(!r.ok)throw Error(meta.error||`HTTP ${r.status}`)}
 catch(error){section.innerHTML=`<p class="fine">Commission autopilot is off: ${esc(error.message)}</p>`;return}
 const draw=()=>{
  const rs=records(),{ready,needs}=autopilotPlan(rs,meta.items),check=statementCheck(rs,meta.items),flagged=check.filter(x=>x.flag);
  section.innerHTML=`<div class="home-card-head"><div><span class="eyebrow">AUTOPILOT · GEFA ${esc(meta.sourceDate)}</span><h3>Commission sets itself up</h3></div></div>
   <p>${ready.length?`<b>${ready.length}</b> polic${ready.length===1?'y is':'ies are'} ready for a GEFA-rated forecast.`:'Every policy you sold has a GEFA-rated forecast.'}${needs.length?` ${needs.length} need${needs.length===1?'s':''} one more detail.`:''}${check.length?` Statement check: ${flagged.length?`<b>${flagged.length} line${flagged.length===1?'':'s'} differ</b> from the GEFA rate`:`all ${check.length} lines match the GEFA rates`}.`:''}</p>
   ${ready.length?`<details open><summary>Ready (${ready.length})</summary><div class="list">${ready.map(p=>`<div class="list-row"><div><strong>${esc(p.person.name)} · ${esc(p.policy.productName)}</strong><small class="muted">${p.action==='create'?'New forecast case':'Upgrade first-year guess to full GEFA rates'} · ${esc(p.item.product)} · ${esc(p.row.term)} · Y1 ${p.row.rates[0]}%${p.row.rates[1]!=null?` · Y2 ${p.row.rates[1]}%`:''}</small></div></div>`).join('')}</div>
    <div class="form-actions"><button type="button" class="primary" id="autopilotApply">Apply all ${ready.length}</button></div></details>`:''}
   ${needs.length?`<details><summary>Needs one detail (${needs.length})</summary><div class="list">${needs.map(p=>`<div class="list-row"><div><strong>${esc(p.person.name)} · ${esc(p.policy.productName)}</strong><small class="muted">${esc(p.reason)}</small></div></div>`).join('')}</div></details>`:''}
   ${check.length?`<details><summary>Statement check (${check.length} lines)</summary><div class="table-wrap"><table class="data-table"><thead><tr><th>Month</th><th>Policy</th><th>Year</th><th>Premium</th><th>Paid</th><th>GEFA</th><th>Gap</th></tr></thead><tbody>${check.slice(0,80).map(x=>`<tr class="${x.flag?'warning':''}"><td>${esc(x.period)}</td><td>…${esc(digits(x.policy).slice(-4))} ${esc(x.plan)}</td><td>${x.year??'—'}</td><td>S$${x.premium.toFixed(2)}</td><td>${x.paidRate}% · S$${x.paid.toFixed(2)}</td><td>${x.expectedRate}%</td><td>${x.flag?`<b>S$${x.gap.toFixed(2)}</b>`:'—'}</td></tr>`).join('')}</tbody></table></div><p class="fine">Gap = GEFA rate × premium − commission paid. A gap can be a campaign rate, a rider on a different rate or a GE adjustment: check before raising it.</p></details>`:''}`;
  const apply=section.querySelector('#autopilotApply');
  if(apply)apply.onclick=async()=>{apply.disabled=true;try{const {records:rows,added}=applyPlan(records(),ready,{source:meta.source,sourceDate:meta.sourceDate});await onSaveMany(rows,`Autopilot set up ${ready.length} forecast(s) with GEFA rates (${added.length} new schedule${added.length===1?'':'s'}).`)}catch(error){apply.disabled=false;toast(error.message,true)}};
 };
 draw();
}
