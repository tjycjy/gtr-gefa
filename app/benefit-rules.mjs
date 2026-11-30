import {inPlanning} from './policy-state.mjs';
// Contract-derived benefit rules, keyed to an exact product model and source edition.
// Never apply these to other products. Sources and pages: docs/alfred/product-research/ARCHITECTURE-REVIEW-20261013.md
export const SOURCES=Object.freeze({
 gla4:'PIP+-+GREAT+Life+Advantage+4+and+CI+UDRs.pdf · information as of 11 Dec 2024',
 gwa4:'GREAT Wealth Advantage 4 PIP_Final (notation).pdf · printed 28 Jun 2024',
 gpaRiders:'GPA+PIP+(Riders).pdf · accurate as of 26 Aug 2025'
});
// GLA4 p.46: early and intermediate-stage CI payouts are capped across the GE rider and ILPs/riders on the same life assured.
export const GE_EARLY_CI_CAP=350000;

const num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
const debtOf=policy=>num(policy.policyDebt)??0;

// Death benefit for one policy. Returns {amount, lowerBound, basis, source}.
export function policyDeathBenefit(policy){
 const av=num(policy.investmentAccount?.currentValue);
 if(policy.productModel==='gla4'){
  // p.9: higher of (basic sum assured + single-premium top-ups − partial withdrawals incl. charges) or account value, less debt.
  const sa=num(policy.sumAssured);if(sa===null&&av===null)return {amount:null,basis:'Sum assured not recorded',source:SOURCES.gla4};
  const base=sa===null?null:sa+(num(policy.topUpsPaid)??0)-(num(policy.withdrawals)??0);
  const parts=[base,av].filter(v=>v!==null);
  return {amount:Math.max(0,Math.max(...parts)-debtOf(policy)),lowerBound:base===null,basis:'Higher of sum assured + top-ups − withdrawals, or account value, less debt',source:SOURCES.gla4};
 }
 if(policy.productModel==='gwa4'){
  // p.9: higher of 101% × (basic regular premiums + top-ups − withdrawals incl. charges) or account value, less debts.
  const paid=num(policy.basicPremiumsPaid);
  const base=paid===null?null:1.01*(paid+(num(policy.topUpsPaid)??0)-(num(policy.withdrawals)??0));
  const parts=[base,av].filter(v=>v!==null);
  if(!parts.length)return {amount:null,basis:'Record basic premiums paid or a dated account value',source:SOURCES.gwa4};
  return {amount:Math.max(0,Math.round((Math.max(...parts)-debtOf(policy))*100)/100),lowerBound:parts.length<2,basis:'Higher of 101% of net premiums paid, or account value, less debts',source:SOURCES.gwa4};
 }
 return {amount:num(policy.sumAssured),basis:'Recorded sum assured',source:null};
}

// Age next birthday on a date, from an ISO birthday.
export function ageNextBirthday(birthday,at=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(birthday||'')))return null;
 const b=new Date(birthday+'T00:00:00Z'),d=new Date(at);let age=d.getUTCFullYear()-b.getUTCFullYear();
 if(d.getUTCMonth()<b.getUTCMonth()||(d.getUTCMonth()===b.getUTCMonth()&&d.getUTCDate()<b.getUTCDate()))age--;
 return age+1;
}

// GLA4 p.10 and GWA4 p.9: the "unable to work" TPD definition applies only before the policy
// anniversary on which the life assured is 65 next birthday (loss of sight/limbs applies for the whole term).
// Exact when the policy start date and birthday are recorded; otherwise null.
export function tpdWorkLimbEnd(policy,person){
 const start=String(policy?.startDate||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(String(person?.birthday||'')))return null;
 const [y,m,d]=start.split('-').map(Number);
 for(let n=1;n<=120;n++){const anniversary=`${y+n}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;if(ageNextBirthday(person.birthday,anniversary+'T00:00:00Z')>=65)return anniversary}
 return null;
}
// TPD for one policy. GLA4/GWA4 TPD pays the death benefit itself (shared, never additional).
export function policyTpdBenefit(policy,person={},at=new Date()){
 if(policy.productModel==='gla4'){
  const death=policyDeathBenefit(policy);
  // p.10: the "unable to work" TPD limb applies only before the policy anniversary at age 65 next birthday.
  return tpdWithAgeLimb(policy,person,at,death,SOURCES.gla4);
 }
 if(policy.productModel==='gwa4'){
  const death=policyDeathBenefit(policy);
  return tpdWithAgeLimb(policy,person,at,death,SOURCES.gwa4);
 }
 if(policy.category==='death')return {amount:num(policy.detailFacts?.tpdBenefit),shared:false,basis:'Recorded TPD benefit',source:null};
 return {amount:null,shared:false,basis:null,source:null};
}

function tpdWithAgeLimb(policy,person,at,death,source){
 const iso=new Date(at).toISOString().slice(0,10),end=tpdWorkLimbEnd(policy,person);
 if(end!==null){
  if(iso>=end)return {amount:null,shared:true,limbEnds:end,basis:`Work-based TPD definition ended at the ${end} policy anniversary (age 65 next birthday); only loss of sight/limbs remains, so it is not counted as general TPD cover`,source};
  return {amount:death.amount,shared:true,lowerBound:death.lowerBound,limbEnds:end,basis:`Same benefit as death; work-based TPD definition applies until the ${end} policy anniversary`,source};
 }
 const anb=ageNextBirthday(person?.birthday,at);
 if(anb!==null&&anb>=65)return {amount:null,shared:true,basis:'Age 65 next birthday or older (policy start date not recorded): only the loss-of-sight/limb TPD definition is assumed to remain',source};
 return {amount:death.amount,shared:true,lowerBound:death.lowerBound,basis:anb===null?'Same benefit as death. Birthday not recorded: TPD work-definition age limit (65 next birthday) not checked':'Same benefit as death. Record the policy start date for the exact TPD age-limit date',source};
}

// Early-CI: GE ILP riders (GLA4 Plus) are capped together at S$350,000; other insurers' ECI is not.
export function capEarlyCi(rows){
 let geTotal=0,other=0,capped=false;
 for(const row of rows){const amount=num(row.amount);if(amount===null)continue;if(row.component==='rider'&&(row.policy?.productModel==='gla4'||row.policy?.insurer==='Great Eastern'))geTotal+=amount;else other+=amount}
 if(geTotal>GE_EARLY_CI_CAP){geTotal=GE_EARLY_CI_CAP;capped=true}
 return {amount:geTotal+other,capped};
}

// Disability: long-term benefits and temporary accident cash are different things and are never summed.
export function disabilityBenefits(policies=[]){
 const active=policies.filter(inPlanning);
 const sum=(category,key)=>{const rows=active.filter(row=>row.category===category&&num(row.detailFacts?.[key])!==null);return rows.length?rows.reduce((s,row)=>s+num(row.detailFacts[key]),0):null};
 return {
  longTermCareMonthly:sum('long_term_care','monthlyBenefit'),
  // GPA riders p.2: Recovery Cash temporary total disability weekly benefit, up to 104 weeks per accident.
  accidentWeeklyTemporary:sum('accident','weeklyIncomeBenefit'),
  // Recorded monthly income-protection benefits; never added to LTC, accident cash, CI or TPD.
  incomeProtectionMonthly:sum('income_protection','monthlyBenefit')
 };
}

// Integrated Shield premiums: MediShield Life portion fully MediSave-payable; the additional private
// portion only up to the MediSave Additional Withdrawal Limit per insured per policy year; riders such as
// GREAT TotalCare 2 are not MediSave-approved (cash only).
// Sources: PIP - GREAT SupremeHealth_1025_v1.4 (information as at 3 Dec 2025) p.44;
// PIP - GREAT TotalCare 2 and GREAT TotalCare Plus 2_0426.v1.0 (as at 1 Apr 2026) p.53.
export const MEDISAVE_AWL=Object.freeze([{maxAnb:40,amount:300},{maxAnb:70,amount:600},{maxAnb:Infinity,amount:900}]);
export function shieldPremiumSplit({annualPremium,mshlPremium,riderPremium=0,anb}){
 const total=Number(annualPremium),mshl=Number(mshlPremium),rider=Number(riderPremium)||0;
 if(!Number.isFinite(total)||!Number.isFinite(mshl)||total<0||mshl<0||rider<0||mshl+rider>total)return null;
 if(!Number.isFinite(Number(anb)))return null;
 const awl=MEDISAVE_AWL.find(b=>anb<=b.maxAnb).amount,privatePortion=total-mshl-rider;
 const medisave=Math.round((mshl+Math.min(awl,privatePortion))*100)/100;
 return {medisave,cash:Math.round((total-medisave)*100)/100,awl,source:'GREAT SupremeHealth PIP p.44 (AWL); TotalCare 2 PIP p.53 (rider cash only)'};
}
