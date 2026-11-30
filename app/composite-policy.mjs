import {inPlanning} from './policy-state.mjs';
// Additive private-record extension. No product rate, return or payout is inferred here.
export const GLA4_CI_RIDERS=['GREAT CI Advantage Rider','GREAT CI Advantage Plus Rider'];
export const GWA4_CHOICES=['Choice 5','Choice 10','Choice 15'];
export const GPA_RIDERS=['GREAT Protector Active Lifestyle Rider','GREAT Protector Active Recovery Cash Rider'];

function amount(value,label){
 if(value===''||value==null)return null;
 const n=Number(value);
 if(!Number.isFinite(n)||n<0)throw Error(`${label} must be nonnegative.`);
 return n;
}
// Riders and extra benefits attached to any policy (owner request, 27 Oct 2026). Each counts toward the cover it
// pays: a multi-stage CI rider counts toward both early CI and CI; an accidental-death rider counts toward Accident
// only, never toward Death, because it pays only on accidental death. Amounts come from the policy schedule.
export const RIDER_COVERS=Object.freeze([['ci_eci','Early + critical illness (multi-stage)'],['ci','Critical illness'],['eci','Early critical illness'],['accident','Accidental death / accident'],['death','Death'],['hospital','Hospital'],['hospital_income','Hospital income (S$ per day warded)'],['long_term_care','Long-term care'],['income_protection','Income protection'],['other','Other / waiver']]);
export const MAX_RIDERS=8;
const KNOWN_PRODUCTS=['GREAT Life Advantage 4','GREAT Wealth Advantage 4','GREAT Protector Active'];
// "Great life advantage 4" and "GREAT Life Advantage 4" are the same product.
export const canonicalProductName=name=>{const t=String(name??'').trim().replace(/\s+/g,' ');return KNOWN_PRODUCTS.find(k=>k.toLowerCase()===t.toLowerCase())||t};
export function validateRiders(list){
 const rows=(Array.isArray(list)?list:[]).filter(r=>String(r?.name||'').trim()||(r?.sumAssured!==''&&r?.sumAssured!=null));
 if(rows.length>MAX_RIDERS)throw Error(`Record at most ${MAX_RIDERS} riders on one policy.`);
 return rows.map(r=>{
  const name=String(r.name||'').trim().slice(0,120);if(!name)throw Error('Name each rider.');
  const covers=RIDER_COVERS.find(([k])=>k===r.covers)?.[0];if(!covers)throw Error(`Choose what ${name} covers.`);
  return {id:r.id||crypto.randomUUID(),name,covers,sumAssured:amount(r.sumAssured,`${name} sum assured`),premium:amount(r.premium,`${name} premium`)};
 });
}
const riderCounts=(covers,category)=>covers===category||(covers==='ci_eci'&&(category==='ci'||category==='eci'));
export function validateCompositePolicy(policy){
 if('riders' in policy)policy={...policy,riders:validateRiders(policy.riders)};
 if(policy.productModel==='gpa'){
  if(policy.insurer!=='Great Eastern'||policy.category!=='accident'||policy.productName!=='GREAT Protector Active')throw Error('Personal Accident riders belong to one exact GREAT Protector Active base contract.');
  const riders=Array.isArray(policy.paRiders)?policy.paRiders:[];
  if(new Set(riders).size!==riders.length||riders.some(name=>!GPA_RIDERS.includes(name)))throw Error('Choose at most one of each supported PA rider.');
  const edition=String(policy.paEditionDate||'');
  if(riders.length){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(edition)||!String(policy.paEligibilitySource||'').trim())throw Error('Rider attachment needs the issued base edition and eligibility source.');
   if(edition==='2025-09-22')throw Error('The 22 Sep 2025 base PIP explicitly prohibits rider attachment.');
   if(policy.paEligibilityConfirmed!==true)throw Error('Confirm rider eligibility against this issued policy edition.');
  }
  return {...policy,paRiders:riders,paEditionDate:edition||null,paEligibilitySource:String(policy.paEligibilitySource||'').trim()||null,paEligibilityConfirmed:riders.length?true:false};
 }
 if(policy.productModel==='gwa4'){
  if(policy.insurer!=='Great Eastern'||policy.category!=='investment'||policy.productName!=='GREAT Wealth Advantage 4')throw Error('GWA4 must be one Great Eastern investment-linked policy.');
  if(policy.premiumType!=='regular')throw Error('GWA4 requires regular basic premiums; top-ups belong to the same account.');
  if(!GWA4_CHOICES.includes(policy.planChoice))throw Error('Choose a supported GWA4 plan variant.');
  const account=policy.investmentAccount||{};
  const value=amount(account.currentValue,'GWA4 account value');
  if(value!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(account.asOf||'')||!String(account.source||'').trim()))throw Error('A recorded account value needs a valuation date and source.');
  const topUps=amount(policy.topUpsPaid,'Cumulative single-premium top-ups');
  const withdrawals=amount(policy.withdrawals,'Cumulative withdrawals');
  // These totals are historical inputs for the death-benefit rule, never a second account.
  return {...policy,planChoice:policy.planChoice,topUpsPaid:topUps,withdrawals,basicPremiumsPaid:amount(policy.basicPremiumsPaid,'Basic regular premiums paid'),policyDebt:amount(policy.policyDebt,'Policy debt'),
   investmentAccount:{kind:'ILP',currentValue:value,asOf:value===null?null:account.asOf,source:value===null?null:String(account.source).trim()}};
 }
 if(policy.productModel!=='gla4')return policy;
 if(policy.insurer!=='Great Eastern'||policy.category!=='death'||policy.productName!=='GREAT Life Advantage 4')throw Error('GLA4 must be one Great Eastern base death policy.');
 if(policy.premiumType!=='regular')throw Error('GLA4 requires a regular base premium.');
 const rider=policy.ciRider;
 if(rider?.name&&!GLA4_CI_RIDERS.includes(rider.name))throw Error('Choose a supported GLA4 CI rider.');
 const riderAmount=rider?.name?amount(rider.sumAssured,'CI rider sum assured'):null;
 if(rider?.name&&riderAmount===null)throw Error('Record the CI rider sum assured or remove the rider.');
 const account=policy.investmentAccount||{};
 const value=amount(account.currentValue,'ILP account value');
 if(value!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(account.asOf||'')||!String(account.source||'').trim()))throw Error('A recorded account value needs a valuation date and source.');
 return {...policy,topUpsPaid:amount(policy.topUpsPaid,'Single-premium top-ups'),withdrawals:amount(policy.withdrawals,'Partial withdrawals'),policyDebt:amount(policy.policyDebt,'Policy debt'),ciRider:rider?.name?{name:rider.name,sumAssured:riderAmount,claimMode:'additional',chargeMethod:'unit_deduction',coiGuarantee:'non_guaranteed'}:null,
  investmentAccount:{kind:'ILP',currentValue:value,asOf:value===null?null:account.asOf,source:value===null?null:String(account.source).trim()}};
}

export function gwa4BenefitView(policy){
 if(policy.productModel!=='gwa4')return null;
 return {policyId:policy.id,choice:policy.planChoice,accountValue:policy.investmentAccount?.currentValue??null,
  accountValueSource:policy.investmentAccount?.source??null,
  deathRule:'higher_of_101_percent_net_paid_premiums_or_account_value_less_debt',
  topUpsPaid:policy.topUpsPaid??null,withdrawals:policy.withdrawals??null,
  premiumAmount:policy.premiumAmount??null,charges:'actual surrender, holiday and insurance charges require policy year and statement'};
}

export function coverageEntries(policies,category){
 return (policies||[]).filter(inPlanning).flatMap(policy=>{
  const rows=[];
  if(policy.category===category)rows.push({policyId:policy.id,policy,component:'base',amount:policy.sumAssured??null,label:policy.productName});
  if(policy.productModel==='gla4'&&policy.ciRider?.name&&(category==='ci'||category==='eci'&&policy.ciRider.name==='GREAT CI Advantage Plus Rider'))rows.push({policyId:policy.id,policy,component:'rider',amount:policy.ciRider.sumAssured??null,label:policy.ciRider.name+(category==='eci'?' · same rider, early-stage view':'')});
  for(const rider of policy.riders||[])if(riderCounts(rider.covers,category))rows.push({policyId:policy.id,policy,component:'rider',amount:rider.sumAssured??null,label:`${rider.name} · rider on ${policy.productName}`+(rider.covers==='ci_eci'&&category==='eci'?' · same rider, early-stage view':'')});
  return rows;
 });
}

// Hospital income pays a fixed amount per day warded (e.g. S$200/day), so it is shown per day on the
// Hospital / Shield card and never added to a sum assured. From a rider, or a hospital plan's own daily benefit.
export function hospitalIncomeEntries(policies){
 return (policies||[]).filter(inPlanning).flatMap(policy=>[
  ...(policy.category==='hospital'&&policy.detailFacts?.dailyIncome!=null&&policy.detailFacts.dailyIncome!==''?[{policyId:policy.id,policy,perDay:Number(policy.detailFacts.dailyIncome),label:policy.productName}]:[]),
  ...(policy.riders||[]).filter(r=>r.covers==='hospital_income').map(r=>({policyId:policy.id,policy,perDay:r.sumAssured??null,label:`${r.name} · rider on ${policy.productName}`}))]);
}

export function gla4BenefitView(policy){
 if(policy.productModel!=='gla4')return null;
 return {policyId:policy.id,baseSumAssured:policy.sumAssured??null,deathRule:'higher_of_adjusted_base_or_account_value_less_debt',
  ciRider:policy.ciRider?.name?{...policy.ciRider,baseReduction:0}:null,
  accountValue:policy.investmentAccount?.currentValue??null,accountValueSource:policy.investmentAccount?.source??null,
  premiumAmount:policy.premiumAmount??null,charges:'monthly unit deductions; actual COI amount not calculated'};
}
