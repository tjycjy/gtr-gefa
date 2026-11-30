// Suitability review and adviser-approved solutions. The system never selects a product: it records
// the fact-find position, the client's priorities and affordability, and computes the effect of
// alternatives the adviser enters. Only proposals the adviser approves after review can reach a
// client report or the timeline's "proposed changes" view.
import {dashboardMetrics} from './financial-dashboard.mjs';
import {advisoryRules} from './advisory-rules.mjs';
import {clientPremiumSummary} from './premium-obligations.mjs';
import {householdFor} from './household.mjs';
import {inPlanning} from './policy-state.mjs';

export const PRIORITIES=Object.freeze([['protection','Family protection (death / TPD)'],['critical_illness','Critical illness'],['health','Hospital and health'],['disability','Disability and long-term care'],['retirement','Retirement income'],['education','Children’s education'],['savings','Savings and wealth'],['legacy','Legacy and estate']]);
export const NEEDS=Object.freeze([['death','Death'],['tpd','TPD'],['ci','Critical illness'],['eci','Early critical illness'],['retirement','Retirement'],['savings','Savings'],['health','Hospital'],['ltc','Long-term care'],['other','Other']]);
const known=v=>v&&['known','estimated'].includes(v.state)&&Number.isFinite(Number(v.value));
const declined=v=>v?.state==='declined';
const num=(value,label,{min=0,max=1e9,required=false}={})=>{if(value===''||value==null){if(required)throw Error(`${label} is required.`);return null}const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw Error(`${label} must be between ${min} and ${max}.`);return n};
const text=(value,max=1000)=>String(value??'').trim().slice(0,max);

// Fact-find completeness. Each item says whether it is a recorded fact, declined, or missing.
export function suitabilityChecklist(person,records=[]){
 const household=householdFor(person.id,records),dependants=household?household.members.filter(m=>m.financialDependant).length:null;
 const item=(key,label,status,detail='')=>({key,label,status,detail});
 const fact=(key,label,v)=>item(key,label,known(v)?'recorded':declined(v)?'declined':'missing');
 const list=[
  item('birthday','Date of birth',/^\d{4}-\d{2}-\d{2}$/.test(person.birthday||'')?'recorded':'missing'),
  item('occupation','Occupation',String(person.occupation||'').trim()?'recorded':'missing'),
  item('smoking','Smoking status',person.smokingStatus?'recorded':'missing','Underwriting-sensitive; collect only when relevant'),
  item('residency','Residency',person.residency?'recorded':'missing'),
  fact('income','Annual income',person.annualIncome),
  fact('expenses','Monthly expenses',person.monthlyExpenses),
  fact('assets','Assets',person.assets),
  fact('liabilities','Liabilities',person.liabilities),
  item('dependants','Dependants',dependants!==null||Number.isFinite(Number(person.dependantCount))&&person.dependantCount!==''?'recorded':'missing',dependants!==null?`${dependants} in household`:''),
  item('insurance','Existing insurance',(person.policies||[]).length||person.existingCover?.state==='known'?'recorded':'missing'),
  item('retirement','Retirement goals',person.retirementPlan?'recorded':'missing'),
  item('risk','Risk profile',person.riskProfile&&!['Not recorded','Not assessed'].includes(person.riskProfile)?'recorded':'missing')
 ];
 // O2: an ILP account value lives on the policy and already feeds its death benefit; flag possible double entry.
 const ilpValue=(person.policies||[]).filter(p=>inPlanning(p)&&['gla4','gwa4'].includes(p.productModel)&&Number(p.investmentAccount?.currentValue)>0).reduce((t,p)=>t+Number(p.investmentAccount.currentValue),0);
 if(ilpValue>0&&known(person.investments))list.push(item('ilpDoubleCount','ILP value vs investments','check',`S$${ilpValue.toLocaleString('en-SG')} of ILP account value is on policies; confirm it is not also included in the investments fact`));
 return {items:list,recorded:list.filter(i=>i.status==='recorded').length,total:list.filter(i=>i.status!=='check').length,complete:list.every(i=>i.status!=='missing')};
}

export function validateSuitabilityInputs(input={}){
 const priorities=(Array.isArray(input.priorities)?input.priorities:[]).filter(p=>PRIORITIES.some(([k])=>k===p));
 if(!priorities.length)throw Error('Choose at least one client priority.');
 return {priorities:[...new Set(priorities)].slice(0,4),
  premiumBudgetMonthly:num(input.premiumBudgetMonthly,'Monthly premium budget',{required:true,max:1e6}),
  riskProfile:text(input.riskProfile,40)||null,
  objectives:text(input.objectives),
  clientInformed:input.clientInformed===true||input.clientInformed==='on'};
}

// Dated, immutable suitability review. Private adviser notes stay in the adviser-only field.
export function createSuitabilityReview({person,records=[],input,now=new Date().toISOString(),id=crypto.randomUUID()}){
 const inputs=validateSuitabilityInputs(input),checklist=suitabilityChecklist(person,records);
 if(!checklist.complete&&!inputs.clientInformed)throw Error('Some fact-find items are missing. Record them, or confirm the client was told how the gaps limit this review.');
 const m=dashboardMetrics(person,records),income=known(person.annualIncome)?Number(person.annualIncome.value):null;
 const existingSummary=clientPremiumSummary(person.policies,undefined,person),existing=existingSummary.cashAnnualized??existingSummary.annualized;
 const gaps={death:m.cover.death.shortfall,ci:m.cover.criticalIllness.shortfall,eci:m.cover.earlyCriticalIllness.shortfall,tpd:m.cover.tpd.shortfall};
 return {id,kind:'plan',schemaVersion:1,tool:'suitability-review',clientId:person.id,mode:'adviser_review',adviserReviewRequired:true,createdAt:now,updatedAt:now,
  label:`Suitability review · ${now.slice(0,10)}`,inputs,
  result:{facts:{checklist,annualIncome:income,existingAnnualPremiums:existing},gaps,assumptions:{multipliers:m.multipliers},
   affordability:{budgetMonthly:inputs.premiumBudgetMonthly,existingMonthly:existing==null?null:Math.round(existing/12*100)/100},
   adviserNotes:text(input.adviserNotes,2000)}};
}

export function validateProposalOption(option={}){
 const need=NEEDS.find(([k])=>k===option.need)?.[0];if(!need)throw Error('Choose the need this option addresses.');
 const title=text(option.title,120);if(!title)throw Error('Give the option a short name.');
 return {id:option.id||crypto.randomUUID(),title,need,insurer:text(option.insurer,80),productName:text(option.productName,120),
  benefitAmount:num(option.benefitAmount,'Benefit amount',{max:1e9}),premiumMonthly:num(option.premiumMonthly,'Monthly premium',{required:true,max:1e6}),
  premiumYears:num(option.premiumYears,'Premium term (years)',{min:1,max:100}),rationale:text(option.rationale,1000),
  source:text(option.source,160)};
}

// Effect of adviser-entered options on gaps and affordability. Computation only, never a recommendation.
export function proposalEffect(review,options,rules={}){
 const opts=options.map(validateProposalOption),gaps={...review.result.gaps};
 const after={...gaps};for(const o of opts)if(o.benefitAmount!=null&&after[o.need]!=null)after[o.need]=Math.max(0,after[o.need]-o.benefitAmount);
 const addedMonthly=opts.reduce((t,o)=>t+o.premiumMonthly,0),existingMonthly=review.result.affordability.existingMonthly??0;
 const totalMonthly=Math.round((existingMonthly+addedMonthly)*100)/100,budget=review.result.affordability.budgetMonthly,income=review.result.facts.annualIncome;
 const loadPercent=income>0?Math.round(totalMonthly*12/income*1000)/10:null,guide=rules.guidelinePercent??25,reviewAt=rules.reviewPercent??50;
 const flags=[];if(totalMonthly>budget)flags.push(`Total premiums S$${totalMonthly.toLocaleString('en-SG')}/month exceed the client's budget of S$${budget.toLocaleString('en-SG')}/month.`);
 if(loadPercent!=null&&loadPercent>reviewAt)flags.push(`Premium load ${loadPercent}% of income is above the ${reviewAt}% review threshold; a written rationale is required.`);
 else if(loadPercent!=null&&loadPercent>guide)flags.push(`Premium load ${loadPercent}% of income is above the ${guide}% advisory benchmark.`);
 const unaddressed=review.inputs.priorities.filter(p=>!opts.some(o=>({protection:['death','tpd'],critical_illness:['ci','eci'],retirement:['retirement'],savings:['savings'],health:['health'],disability:['ltc','tpd'],education:['savings'],legacy:['death']}[p]||[]).includes(o.need)));
 return {options:opts,gapsBefore:gaps,gapsAfter:after,addedMonthly,totalMonthly,budgetMonthly:budget,withinBudget:totalMonthly<=budget,loadPercent,flags,unaddressedPriorities:unaddressed};
}

// A proposal is a dated record linked to one review. Approval needs explicit adviser confirmation;
// a high-load proposal also needs a written rationale.
export function createSolutionProposal({person,review,options,rules=advisoryRules([],person),approve=false,approval={},now=new Date().toISOString(),id=crypto.randomUUID()}){
 if(!review||review.tool!=='suitability-review'||review.clientId!==person.id)throw Error('Link the proposal to this client’s suitability review.');
 if(!options.length)throw Error('Add at least one adviser-entered option.');
 const effect=proposalEffect(review,options,rules);
 let status='draft';
 if(approve){
  if(approval.suitabilityConfirmed!==true)throw Error('Confirm the options were reviewed against the client’s needs, priorities and affordability.');
  if(effect.loadPercent!=null&&effect.loadPercent>(rules.reviewPercent??50)&&!text(approval.rationale))throw Error('Record a written rationale for a premium load above the review threshold.');
  status='adviser_approved';
 }
 return {id,kind:'plan',schemaVersion:1,tool:'solution-proposal',clientId:person.id,mode:status,adviserReviewRequired:status!=='adviser_approved',createdAt:now,updatedAt:now,
  label:`Proposed solutions · ${now.slice(0,10)}`,inputs:{reviewId:review.id,options:effect.options},
  result:{...effect,status,approvedAt:status==='adviser_approved'?now:null,approvalRationale:text(approval.rationale,1000)}};
}

// Client-safe projection of an approved proposal (no adviser notes, no commission, no other member's data).
export function clientSafeProposal(proposal){
 if(proposal?.tool!=='solution-proposal'||proposal.result?.status!=='adviser_approved')return null;
 const r=proposal.result;
 return {date:String(proposal.createdAt).slice(0,10),options:r.options.map(o=>({title:o.title,need:o.need,insurer:o.insurer,productName:o.productName,benefitAmount:o.benefitAmount,premiumMonthly:o.premiumMonthly,premiumYears:o.premiumYears,rationale:o.rationale})),gapsBefore:r.gapsBefore,gapsAfter:r.gapsAfter,totalMonthly:r.totalMonthly,budgetMonthly:r.budgetMonthly};
}
