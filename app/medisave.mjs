// MediSave vs cash (owner, 28 Oct 2026): hospital (Shield) and CareShield premiums are paid partly from MediSave, so
// only the cash part counts toward what the client pays out of pocket and the premium-to-income ratio.
// Rules:
//  - Integrated Shield: the MediShield Life part is fully MediSave-payable; the insurer's additional private part only up
//    to the Additional Withdrawal Limit (S$300 to ANB 40, S$600 to 70, S$900 after); riders are cash only
//    (GREAT SupremeHealth PIP p.44; TotalCare 2 PIP p.53).
//  - CareShield Life / ElderShield supplements: MediSave up to S$600 per insured per calendar year, shared across all
//    supplement plans (MOH, CPF and Great Eastern GREAT CareShield pages, checked 28 Oct 2026). CareShield Life itself
//    and ElderShield are fully MediSave-payable.
//  - Foreigners have no MediSave.
// A premium recorded with its MediSave or cash part from the premium notice always wins over these estimates.
import {SHIELD_RATES} from './shield-rates.mjs';
import {isHospitalCash} from './published-rates.mjs';
import {MEDISAVE_AWL} from './benefit-rules.mjs';

export const LTC_SUPPLEMENT_MEDISAVE_LIMIT=600;
const round=v=>Math.round((v+Number.EPSILON)*100)/100;
const num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
// Age next birthday, the age Shield premium tables use.
export function anbOn(birthday,on){if(!iso(birthday)||!iso(on))return null;let a=Number(on.slice(0,4))-Number(birthday.slice(0,4));if(on.slice(5,10)<birthday.slice(5,10))a--;return a>=0&&a<130?a+1:null}
const rate=(table,age)=>table?.[String(Math.min(age,101))];

// GREAT SupremeHealth plan from a product name ("Great Supreme Health A Plus" → A_PLUS); null if not one.
export function shieldPlan(name){
 const t=String(name||'');if(!/supreme\s*health/i.test(t))return null;
 return /p\s*prime/i.test(t)?'P_PRIME':/p\s*plus/i.test(t)?'P_PLUS':/a\s*plus/i.test(t)?'A_PLUS':/b\s*plus/i.test(t)?'B_PLUS':/standard/i.test(t)?'STANDARD':null;
}
export const SHIELD_PLANS=[['P_PLUS','P Plus'],['P_PRIME','P Prime'],['A_PLUS','A Plus'],['B_PLUS','B Plus'],['STANDARD','Standard']];
// TotalCare 2 rider tier that goes with each plan (the rider must match the plan's ward class).
const RIDER_TIER={P_PLUS:'P',P_PRIME:'PRIME',A_PLUS:'A',B_PLUS:'B'};

// Published yearly premium for a new GREAT SupremeHealth plan at an age next birthday, split into MediSave and cash.
export function shieldQuote({anb,plan,rider=false,foreigner=false}){
 const residency=foreigner?'FOREIGNER':'SCPR',ip=rate(SHIELD_RATES.gsh_new?.[residency]?.[plan],anb);
 if(!Number.isInteger(anb)||anb<1||ip==null)return null;
 const mshl=foreigner?0:rate(SHIELD_RATES.medishield_life,anb)??0,tier=RIDER_TIER[plan],riderPremium=rider&&tier?rate(SHIELD_RATES.gtc2_new?.[tier],anb)??null:0;
 if(riderPremium==null)return null;
 const awl=MEDISAVE_AWL.find(b=>anb<=b.maxAnb).amount,medisave=foreigner?0:round(mshl+Math.min(awl,ip));
 const total=round(ip+mshl+riderPremium);
 return {anb,plan,mshl,ip,rider:riderPremium,riderName:rider&&tier?`GREAT TotalCare 2 · ${tier==='PRIME'?'Prime':tier}`:null,total,medisave,cash:round(total-medisave),awl,
  source:SHIELD_RATES.meta.source};
}

// MediSave and cash parts of one policy's yearly premium. `ltcLeft` is what is left of the S$600 supplement limit.
export function policySplit(policy,annual,{person,asOf,ltcLeft=LTC_SUPPLEMENT_MEDISAVE_LIMIT}={}){
 if(annual==null||annual<=0)return {medisave:0,cash:annual,basis:null};
 const f=policy.detailFacts||{},foreigner=person?.residency==='foreigner',out=(medisave,basis)=>{const m=round(Math.max(0,Math.min(annual,medisave)));return {medisave:m,cash:round(annual-m),basis}};
 if(!['hospital','long_term_care'].includes(policy.category)||foreigner)return {medisave:0,cash:annual,basis:null};
 if(isHospitalCash(policy.productName))return {medisave:0,cash:annual,basis:null};  // a hospital cash plan is not a Shield plan: no MediSave
 if(num(f.medisavePremium)!=null)return out(num(f.medisavePremium),'recorded');
 if(num(f.cashPremium)!=null)return out(annual-num(f.cashPremium),'recorded');
 if(policy.category==='long_term_care'){
  if(/^(careshield life|eldershield)/i.test(String(policy.productName||'').trim()))return out(annual,'scheme');
  return out(Math.min(ltcLeft,annual),'supplement limit');
 }
 const anb=anbOn(person?.birthday,asOf);if(anb==null)return {medisave:null,cash:null,basis:'needs birthday'};
 const mshl=num(f.mshlPremium)??rate(SHIELD_RATES.medishield_life,anb)??0,awl=MEDISAVE_AWL.find(b=>anb<=b.maxAnb).amount;
 const plan=shieldPlan(policy.productName),ip=plan?rate(SHIELD_RATES.gsh_new?.SCPR?.[plan],anb):null;
 // Known GREAT SupremeHealth plan: the private part comes from the published table, so any rider is left as cash.
 if(ip!=null)return out(mshl+Math.min(awl,ip),'published table');
 // Other Shield plans: the private part is what is left after MediShield Life and any rider premium recorded.
 const rider=num(f.riderPremium);
 if(rider!=null)return out(mshl+Math.min(awl,Math.max(0,annual-mshl-rider)),'MediShield Life + limit');
 // A rider of unknown cost: only MediShield Life is counted as MediSave, so cash is not understated.
 if(f.rider==='Yes')return out(mshl,'MediShield Life only');
 return out(mshl+Math.min(awl,Math.max(0,annual-mshl)),'MediShield Life + limit');
}
