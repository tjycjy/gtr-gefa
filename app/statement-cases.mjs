// Forecast cases proposed from imported GE statements (owner request, 27 Oct 2026). Adviser only.
// One proposal per regular-premium policy that has no case yet. Monthly when a line repeats on one statement
// (first two months collected together) or the policy appears on more than one statement; otherwise yearly.
// The first-year rate is the policy's own blended rate on the statement (commission ÷ premium), saved as an
// adviser assumption. Year 2+ rates are unknown, so those instalments forecast no commission until a rate is added.
import {GE_RECONCILIATION_PREFIX} from './ge-reconciliation.mjs';
import {PLAN_TYPES} from './ge-statement.mjs';
import {addMonths,validateSchedule} from './commission-schedule.mjs';

const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
const key=l=>[l.section,l.txDate,l.plan,l.premium,l.commission].join('|');
const sameRef=(a,b)=>String(a||'').replace(/\D/g,'')===String(b||'').replace(/\D/g,'')&&String(a||'').replace(/\D/g,'').length>=6;

export function statementCaseProposals(records){
 const rows=(records||[]).filter(r=>r.kind==='form'&&r.category==='ge_reconciliation'&&r.id?.startsWith(GE_RECONCILIATION_PREFIX)&&!r.deletedAt&&r.statement?.lines);
 const existing=(records||[]).filter(r=>r.kind==='production'&&!r.deletedAt&&r.caseStatus!=='CANCELLED').map(r=>r.policyReference);
 const people=(records||[]).filter(r=>['lead','client'].includes(r.kind)&&!r.deletedAt);
 const byPolicy=new Map();
 for(const r of rows)for(const l of r.statement.lines){if(l.single||!l.firstYear||!l.policy)continue;const p=byPolicy.get(l.policy)||new Map();(p.get(r.period)||p.set(r.period,[]).get(r.period)).push(l);byPolicy.set(l.policy,p)}
 const out=[];
 for(const [policy,months] of byPolicy){
  if(existing.some(ref=>sameRef(ref,policy)))continue;
  const periods=[...months.keys()].sort(),collections=[];
  let paired=false,latest=null;
  for(const period of periods){
   const lines=months.get(period),count=new Map();for(const l of lines)count.set(key(l),(count.get(key(l))||0)+1);
   // Copies per instalment: the most common repeat count (two riders can share a premium by coincidence).
   const tally=new Map();for(const n of count.values())tally.set(n,(tally.get(n)||0)+1);
   const k=[...tally].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0];if(k>1)paired=true;
   const premium=cents(lines.reduce((t,l)=>t+l.premium,0)/k),commission=cents(lines.reduce((t,l)=>t+l.commission,0)/k);
   const collectedOn=lines.map(l=>l.txDate).sort()[0];
   for(let i=0;i<k;i++)collections.push({amount:premium,collectedOn});
   latest={premium,commission};
  }
  const all=[...months.values()].flat(),issue=all.map(l=>l.issueDate||l.txDate).filter(Boolean).sort()[0];
  const frequency=paired||periods.length>1?'monthly':'annual';
  const plans=[...new Set(all.map(l=>l.plan))],base=[...all].sort((a,b)=>b.premium-a.premium)[0];
  const product=PLAN_TYPES[base.plan]?.name||base.plan;
  const owner=people.find(p=>(p.policies||[]).some(x=>sameRef(x.policyReference||x.reference,policy)));
  out.push({policy,plans,product,productClass:all.some(l=>l.section==='life')?'LIFE':'AH',frequency,startDate:issue,
   instalmentPremium:latest.premium,firstYearCommission:latest.commission,ratePercent:latest.premium?cents(latest.commission/latest.premium*100):0,
   collections:collections.map((c,i)=>({...c,dueDate:frequency==='monthly'?addMonths(issue,i):issue})).filter((c,i)=>frequency==='monthly'||i===0),
   periods,clientId:owner?.id||'',policyId:(owner?.policies||[]).find(x=>sameRef(x.policyReference||x.reference,policy))?.id||''});
 }
 return out.sort((a,b)=>a.startDate.localeCompare(b.startDate));
}

// The schedule and case records for one confirmed proposal.
export function statementCaseRecords(p,{clientId,frequency=p.frequency},at=new Date().toISOString()){
 if(!clientId)throw Error(`Choose the client for policy …${p.policy.slice(-4)}.`);
 const schedule=validateSchedule({label:`${p.product} …${p.policy.slice(-4)} · first-year rate from GE statement`,channel:'assumption',product:p.product,
  source:`GE commission statement ${p.periods.at(-1)}`,rates:[{fromYear:1,toYear:1,percent:p.ratePercent}],
  notes:`Blended rate on the statement (${p.plans.join(', ')}). Year 2 onwards not known: add it from your schedule to forecast renewals.`});
 const dues=frequency==='monthly'?p.collections:p.collections.slice(0,1).map(c=>({...c,dueDate:p.startDate}));
 const kase={id:crypto.randomUUID(),kind:'production',clientId,...(p.policyId?{policyId:p.policyId}:{}),title:`${p.product} …${p.policy.slice(-4)}`,policyReference:p.policy,productName:p.product,
  productClass:p.productClass,caseStatus:'ACTIVE',month:p.startDate.slice(0,7),production:0,expectedCommission:0,receivedCommission:0,
  scheduleId:schedule.id,forecastFrequency:frequency,instalmentPremium:p.instalmentPremium,policyStartDate:p.startDate,
  collections:dues.map(c=>({id:crypto.randomUUID(),dueDate:c.dueDate,amount:c.amount,collectedOn:c.collectedOn,recordedAt:at})),
  source:'Created from imported GE statements',createdAt:at};
 return {schedule,kase};
}
