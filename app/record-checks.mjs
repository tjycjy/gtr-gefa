// "Check my records" (owner request, 27 Oct 2026): flags entries that look mistyped, from patterns found in the
// owner's own book (a CI rider entered twice, a rider larger than its base plan, an annual Shield premium keyed as
// monthly, expenses of 0). A different CI rider with the same amount is not a duplicate: GLA4 can carry both the
// late-stage GREAT CI Advantage Rider and the early-stage-inclusive Plus rider (owner correction, 28 Oct 2026).
// More checks from the 28 Oct book: dependant count vs family links, a death plan with no TPD recorded, missing
// start dates, missing occupation or expenses.
// These are prompts to check, never corrections: the app changes nothing by itself.
import {inPlanning} from './policy-state.mjs';
import {premiumObligation} from './premium-obligations.mjs';
import {householdFor} from './household.mjs';
import {isCompany} from './company.mjs';

const money=v=>'S$'+Math.round(Number(v)).toLocaleString('en-SG');
const num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
const fact=(person,key)=>{const f=person?.[key];return f&&['known','estimated'].includes(f.state)?num(f.value):null};
const CI=['ci','eci','ci_eci'];
// Not asked yet (no answer, or "Not collected"); a client who declined is not flagged again.
const missing=(person,key)=>{const f=person?.[key];return !f||!['known','estimated','declined'].includes(f.state)};

export function policyIssues(policy){
 const out=[],name=policy.productName||'Policy',base=num(policy.sumAssured),riders=policy.riders||[];
 const add=(message,fix)=>out.push({policyId:policy.id,product:name,message,fix});
 const gla=policy.productModel==='gla4'&&policy.ciRider?.name?{name:policy.ciRider.name,sumAssured:num(policy.ciRider.sumAssured)}:null;
 if(gla&&riders.some(r=>CI.includes(r.covers)&&(r.name.trim().toLowerCase()===gla.name.toLowerCase())))
  add(`${gla.name} looks entered twice: in the GREAT Life Advantage 4 section and again under Riders, so its cover is counted twice.`,'Edit the policy and remove one of them (keep the GLA4 section).');
 for(const r of [...(gla?[{...gla,covers:'ci'}]:[]),...riders])
  if(CI.includes(r.covers)&&base!=null&&base>0&&num(r.sumAssured)>base)add(`${r.name} is ${money(r.sumAssured)}, more than the ${money(base)} base plan. A CI rider is usually no larger than the base sum assured.`,'Check the policy schedule for the rider amount (a missing or extra zero?).');
 const premium=num(policy.premiumAmount);
 if(policy.category==='hospital'&&policy.premiumFrequency==='monthly'&&premium>300)add(`Hospital plan premium is ${money(premium)} a month (${money(premium*12)} a year). Shield premiums are usually quoted per year.`,'If this is the yearly premium, change the frequency to Annual.');
 if(policy.premiumType!=='single'&&policy.premiumFrequency==='monthly'&&premium>=5000)add(`Premium of ${money(premium)} a month (${money(premium*12)} a year) is unusually high.`,'Check whether it is a yearly or single premium.');
 // GLA4 and GWA4 work out TPD from their own terms; other death plans carry it in the recorded details.
 const tpd=policy.detailFacts?.tpdBenefit;
 if(policy.category==='death'&&!['gla4','gwa4'].includes(policy.productModel)&&base>0&&(tpd===''||tpd==null))add(`TPD cover is not recorded, so this ${money(base)} death plan adds nothing to TPD cover.`,'If the plan covers TPD, enter the TPD amount in the policy details (enter 0 if it has none).');
 // Only for plans the adviser sold: a plan the client already had often has no known start date (owner, 28 Oct 2026).
 if(!policy.startDate&&policy.soldBy!=='other')out.push({policyId:policy.id,product:name,minor:true,message:'Start date is not recorded, so premium due dates and policy anniversaries cannot be worked out.',fix:'Add the start date from the policy schedule. If the client already had this plan before you, set Sold by to "Another adviser".'});
 return out;
}

// All prompts for one client: policy entries first, then missing or doubtful facts.
export function recordIssues(person,today,records=[]){
 const out=[];for(const p of (person.policies||[]).filter(inPlanning))out.push(...policyIssues(p));
 // A company has no personal fact-find: only its policies are checked.
 if(isCompany(person))return out;
 const income=fact(person,'annualIncome'),expenses=fact(person,'monthlyExpenses');
 let annualPremium=0,known=true;for(const p of (person.policies||[]).filter(inPlanning)){try{const o=premiumObligation(p,today);if(o.type==='single')continue;if(o.annualized==null)known=false;else annualPremium+=o.annualized}catch{known=false}}
 if(expenses===0)out.push({message:'Monthly expenses are recorded as S$0.',fix:'If you have not asked yet, set them to "Not collected" so budgets are not overstated.'});
 if(income==null&&person.kind==='client')out.push({message:'Annual income is not recorded, so death and CI targets cannot be worked out.',fix:'Add income in the fact-find.'});
 if(income!=null&&known&&annualPremium>0&&annualPremium/income>0.2)out.push({message:`Premiums are ${money(annualPremium)} a year, ${Math.round(annualPremium/income*100)}% of the ${money(income)} income.`,fix:'Check the income figure, or review affordability with the client.'});
 if(expenses==null&&person.kind==='client'&&missing(person,'monthlyExpenses'))out.push({message:'Monthly expenses are not recorded, so the monthly surplus and budget checks cannot be worked out.',fix:'Add monthly expenses in the fact-find.'});
 if(!String(person.occupation||'').trim()&&person.kind==='client')out.push({message:'Occupation is not recorded.',fix:'Add it in Edit details. It affects underwriting, accident and income-protection cover.'});
 // Dependant count in the fact-find vs people linked as financial dependants in the family.
 const count=person.dependantCount===''||person.dependantCount==null?null:Number(person.dependantCount),household=householdFor(person.id,records||[]);
 if(Number.isFinite(count)&&(count>0||household)){const linked=(household?.members||[]).filter(m=>m.personId!==person.id&&m.status!=='former'&&m.financialDependant).length;
  if(linked!==count)out.push({message:`${count} dependant${count===1?' is':'s are'} recorded in the fact-find, but ${linked||'no'} financial dependant${linked===1?' is':'s are'} linked in the family.`,fix:linked<count?'Link the dependants in Family (a dependant who is not a client can be added as dependant only), or correct the number.':'Correct the number of dependants, or untick Financial dependant on anyone who is not one.'})}
 if(!person.birthday)out.push({message:'Birthday is not recorded.',fix:'Add it so birthdays and age-based checks work.'});
 return out;
}
