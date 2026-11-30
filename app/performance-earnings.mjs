import {referenceCommissionForecast} from './commission-forecast.mjs';
import {geReconciliationSnapshot} from './ge-reconciliation.mjs';

export const EARNINGS_SETTINGS_ID='alfred-earnings-settings-v1';
const number=(value,label)=>{const n=Number(value);if(!Number.isFinite(n)||n<0)throw Error(`${label} must be nonnegative.`);return n};

export function validateEarningsSettings(input){
 const annualGoal=number(input.annualGoal||0,'Annual earnings goal');
 const ifastAnnualPercent=number(input.ifastAnnualPercent||1,'iFAST scenario rate');
 if(ifastAnnualPercent<1||ifastAnnualPercent>3)throw Error('iFAST scenario rate must be 1–3%.');
 return {annualGoal,ifastAnnualPercent};
}

export function earningsSnapshot(records,year,settings={}){
 if(!/^\d{4}$/.test(String(year)))throw Error('Reporting year must be YYYY.');
 const options=validateEarningsSettings(settings);
 const official=geReconciliationSnapshot(records,year);
 const seen=new Set(),cases=[];
 for(const row of records||[]){
  if(row.kind!=='production'||!String(row.month||'').startsWith(year)||row.caseStatus==='CANCELLED')continue;
  const reference=String(row.policyReference||row.id||'').trim().toLowerCase();
  if(!reference)continue;
  const key=[reference,row.month,String(row.commissionYear||1)].join('|');
  if(seen.has(key))continue;
  seen.add(key);
  cases.push(row);
 }
 const sum=key=>cases.reduce((total,row)=>total+number(row[key]||0,key),0);
 const forecast=cases.reduce((total,row)=>total+(referenceCommissionForecast(row).amount||0),0);
 const positions=(records||[]).filter(row=>['client','lead'].includes(row.kind)).flatMap(row=>row.investmentPositions||[])
  .filter(row=>row.platform==='iFAST'&&row.valuationStatus==='actual'&&row.valuationDate&&row.valuationSource);
 const aum=positions.reduce((total,row)=>total+number(row.currentValue||0,'iFAST valuation'),0);
 const counts={life:0,ah:0,regular:0,single:0};
 for(const row of cases){if(row.productClass==='LIFE')counts.life++;if(row.productClass==='AH')counts.ah++;if(row.premiumBasis==='regular')counts.regular++;if(row.premiumBasis==='single')counts.single++}
 return {year,caseCount:cases.length,counts,production:sum('production'),forecast,
  recognised:sum('recognisedCommission'),paid:sum('receivedCommission'),
  expected:sum('expectedCommission'),annualGoal:options.annualGoal,
  goalRemaining:Math.max(0,options.annualGoal-(official.rows.length?official.totals.paidCommission:sum('receivedCommission'))),
  goalPaidBasis:official.rows.length?'GE statements':'case receipts',official,
  ifastAum:aum,ifastAnnualPercent:options.ifastAnnualPercent,
  ifastAnnualScenario:Math.round(aum*options.ifastAnnualPercent)/100,
  ifastSourceDates:[...new Set(positions.map(row=>row.valuationDate))].sort(),
  deduplicated:seen.size,cases};
}

// Award and qualification tracking. Thresholds come only from the adviser's official schedule (with a
// source); progress uses recognised GE statement totals, never forecasts. Persistency is entered from a statement.
export const AWARD_CRITERIA_ID='alfred-award-criteria-v1';
export const AWARDS=Object.freeze(['MDRT','GELAC','Dragon Award','PB2','PB3','Convention','Other']);
export const AWARD_MEASURES=Object.freeze([['recognised_fyc','Recognised FYC (S$)'],['recognised_fyp','Recognised FYP (S$)'],['eligible_cases','Eligible cases'],['paid_commission','Commission paid (S$)'],['persistency','Persistency (%)']]);
export function validateAwardCriterion(input={}){
 const award=AWARDS.includes(input.award)?input.award:null;if(!award)throw Error('Choose an award.');
 const measure=AWARD_MEASURES.find(([k])=>k===input.measure)?.[0];if(!measure)throw Error('Choose what the award measures.');
 const threshold=Number(input.threshold);if(input.threshold===''||!Number.isFinite(threshold)||threshold<=0)throw Error('Enter the official threshold.');
 if(measure==='persistency'&&threshold>100)throw Error('Persistency threshold must be a percentage.');
 const year=String(input.year||'');if(!/^\d{4}$/.test(year))throw Error('Enter the qualification year.');
 const source=String(input.source||'').trim().slice(0,160);if(!source)throw Error('Record the official schedule or statement this threshold comes from.');
 const current=measure==='persistency'?(input.currentPersistency===''||input.currentPersistency==null?null:Number(input.currentPersistency)):null;
 if(current!==null&&(!Number.isFinite(current)||current<0||current>100))throw Error('Current persistency must be a percentage.');
 return {id:input.id||crypto.randomUUID(),award,label:String(input.label||'').trim().slice(0,80)||award,measure,threshold,year,source,currentPersistency:current};
}
export function awardProgress(criteria=[],official){
 const totals=official?.totals||{},has=(official?.rows||[]).length>0;
 return criteria.map(c=>{const value=c.measure==='persistency'?c.currentPersistency:!has?null:{recognised_fyc:totals.fyc,recognised_fyp:totals.fyp,eligible_cases:totals.eligibleCases,paid_commission:totals.paidCommission}[c.measure]??null;
  return {...c,value,percent:value==null?null:Math.min(100,Math.round(value/c.threshold*1000)/10),remaining:value==null?null:Math.max(0,Math.round((c.threshold-value)*100)/100),met:value!=null&&value>=c.threshold}});
}

// Sales goals: FYC and FYP targets the adviser sets for a year. Monthly targets are optional; when blank the
// month shows an even 1/12 phasing, labelled as such. Actuals come from GE statements where reconciled,
// otherwise from recorded cases (provisional, labelled), never from forecasts.
export const SALES_GOALS_ID='alfred-sales-goals-v1';
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const optional=(v,label)=>v===''||v==null?null:number(v,label);
export function validateSalesGoals(input={}){
 const year=String(input.year||'');if(!/^\d{4}$/.test(year))throw Error('Enter the goal year.');
 const annualFyc=optional(input.annualFyc,'Annual FYC goal'),annualFyp=optional(input.annualFyp,'Annual FYP goal');
 if(annualFyc==null&&annualFyp==null)throw Error('Enter an FYC or FYP goal.');
 const monthly=key=>Array.from({length:12},(_,i)=>optional(input[`${key}${i+1}`]??input[`${key}Monthly`]?.[i],`${MONTHS[i]} ${key.toUpperCase()} goal`));
 return {year,annualFyc,annualFyp,monthlyFyc:monthly('fyc'),monthlyFyp:monthly('fyp'),note:String(input.note||'').trim().slice(0,200)};
}
export function salesGoalProgress(records,goalsByYear,year){
 const goals=goalsByYear?.[year]||null,official=geReconciliationSnapshot(records,year);
 const months=MONTHS.map((name,i)=>{
  const period=`${year}-${String(i+1).padStart(2,'0')}`,statement=official.rows.find(r=>r.period===period);
  const cases=(records||[]).filter(r=>r.kind==='production'&&r.month===period&&r.caseStatus!=='CANCELLED');
  const lines=(records||[]).filter(r=>r.kind==='production').flatMap(r=>(r.statementLines||[]).filter(l=>!l.voidedAt&&l.period===period&&l.recognisedFyc!=null));
  const fyc=statement?Number(statement.fyc||0):lines.length?lines.reduce((s,l)=>s+Number(l.recognisedFyc),0):cases.length?cases.reduce((s,r)=>s+Number(r.recognisedCommission||0),0):null;
  const fyp=statement?Number(statement.fyp||0):cases.length?cases.reduce((s,r)=>s+Number(r.production||0),0):null;
  const goal=(key,annual)=>goals?.[key]?.[i]!=null?{value:goals[key][i],phased:false}:annual!=null?{value:Math.round(annual/12*100)/100,phased:true}:{value:null,phased:false};
  return {period,name,fyc,fyp,basis:statement||lines.length?'statement':cases.length?'cases':null,goalFyc:goal('monthlyFyc',goals?.annualFyc),goalFyp:goal('monthlyFyp',goals?.annualFyp)};
 });
 const total=key=>months.reduce((s,m)=>s+(m[key]||0),0);
 const annual=key=>goals?.[key]??null;
 return {year,goals,months,ytdFyc:total('fyc'),ytdFyp:total('fyp'),annualFyc:annual('annualFyc'),annualFyp:annual('annualFyp'),
  fycPercent:annual('annualFyc')?Math.round(total('fyc')/goals.annualFyc*1000)/10:null,fypPercent:annual('annualFyp')?Math.round(total('fyp')/goals.annualFyp*1000)/10:null,
  provisionalMonths:months.filter(m=>m.basis==='cases').map(m=>m.name)};
}
