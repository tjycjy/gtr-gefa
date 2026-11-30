import {inPlanning} from './policy-state.mjs';
import {policySplit,LTC_SUPPLEMENT_MEDISAVE_LIMIT} from './medisave.mjs';
// Calendar dates are Singapore civil dates. No browser timezone conversion is used.
const frequencyMonths={monthly:1,bimonthly:2,quarterly:3,half_yearly:6,annual:12};
const validDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const date=new Date(value+'T12:00:00Z');return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value};
const round=value=>Math.round((value+Number.EPSILON)*100)/100;
function addMonths(date,months){const [year,month,day]=date.split('-').map(Number),first=new Date(Date.UTC(year,month-1+months,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return `${first.getUTCFullYear()}-${String(first.getUTCMonth()+1).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`}
export function premiumObligation(policy,asOf=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'})){
 if(!validDate(asOf))throw Error('A valid Singapore as-of date is required.');
 const active=inPlanning(policy),type=policy?.premiumType||'regular';
 const amount=policy?.premiumAmount==null||policy.premiumAmount===''?null:Number(policy.premiumAmount);
 if(amount!==null&&(!Number.isFinite(amount)||amount<0))throw Error('Premium amount must be nonnegative.');
 const months=frequencyMonths[policy?.premiumFrequency],end=policy?.paymentEndDate||policy?.coverageEndDate||null;
 if(end&&!validDate(end))throw Error('Payment end date is invalid.');
 const first=type==='single'?(policy?.paymentDate||policy?.premiumDueDate):(type==='limited'&&policy?.remainingInstallments?policy?.premiumDueDate||policy?.firstPaymentDate:policy?.firstPaymentDate||policy?.premiumDueDate||policy?.startDate);
 const start=validDate(first)?first:null;
 if(!active)return {type,amount,annualized:0,monthlyEquivalent:0,dueThisYear:0,nextDate:null,endDate:end,totalRemaining:0,schedule:[],known:amount!==null};
 if(type==='single'){
  const due=start&&start>=asOf?[{date:start,amount}]:[];
  return {type,amount,annualized:0,monthlyEquivalent:0,dueThisYear:!start?null:start>=asOf&&start.slice(0,4)===asOf.slice(0,4)?amount:0,nextDate:due[0]?.date||null,endDate:start,totalRemaining:!start?null:due.length?amount:0,schedule:due,known:amount!==null};
 }
 if(!months)throw Error('Choose a premium frequency.');
 let count=null;
 if(type==='limited'){
  const installments=Number(policy.remainingInstallments);
  const term=Number(policy.paymentTermYears);
  if(policy.remainingInstallments!==''&&policy.remainingInstallments!=null&&Number.isInteger(installments)&&installments>=0)count=installments;
  else if(policy.paymentTermYears!==''&&policy.paymentTermYears!=null&&Number.isFinite(term)&&term>0&&start)count=Math.ceil(term*12/months);
 }
 const schedule=[];
 if(start){for(let i=0;i<600;i++){
  if(count!==null&&i>=count)break;
  const date=addMonths(start,i*months);
  if(end&&date>end)break;
  if(date>=asOf)schedule.push({date,amount});
  if(date.slice(0,4)>String(Number(asOf.slice(0,4))+40))break;
 }}
 const endDate=end||(count!==null&&start&&count>0?addMonths(start,(count-1)*months):null);
 const ended=(endDate&&endDate<asOf)||(count===0);
 const annualized=ended?0:amount===null?null:round(amount*12/months);
 const dueThisYear=!start?null:amount===null?null:round(schedule.filter(row=>row.date.slice(0,4)===asOf.slice(0,4)).reduce((sum,row)=>sum+row.amount,0));
 const finite=count!==null||!!end;
 return {type,amount,annualized,monthlyEquivalent:annualized===null?null:round(annualized/12),dueThisYear,nextDate:schedule[0]?.date||null,endDate,totalRemaining:!start||!finite||amount===null?null:round(schedule.reduce((sum,row)=>sum+row.amount,0)),schedule:schedule.slice(0,36),known:amount!==null};
}
// With the client (`person`), each recurring premium is also split into MediSave and cash (medisave.mjs); the cash
// totals are what the client pays out of pocket. The S$600 CareShield supplement limit is shared across policies.
export function clientPremiumSummary(policies,asOf,person=null){const rows=(policies||[]).map(policy=>({policy,obligation:premiumObligation(policy,asOf)})),active=rows.filter(row=>inPlanning(row.policy)),recurring=active.filter(row=>row.obligation.type!=='single'&&row.obligation.annualized!==0),knownRecurring=recurring.every(row=>row.obligation.annualized!==null),dueKnown=active.every(row=>row.obligation.dueThisYear!==null);const day=asOf||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'});let ltcLeft=LTC_SUPPLEMENT_MEDISAVE_LIMIT,medisave=0,cash=0,splitKnown=knownRecurring;
 for(const row of recurring){const split=policySplit(row.policy,row.obligation.annualized,{person,asOf:day,ltcLeft});row.split=split;if(split.medisave==null||split.cash==null){splitKnown=false;continue}if(row.policy.category==='long_term_care'&&split.basis==='supplement limit')ltcLeft-=split.medisave;medisave+=split.medisave;cash+=split.cash}
 return {rows,medisaveAnnualized:splitKnown?round(medisave):null,cashAnnualized:splitKnown?round(cash):null,cashMonthlyEquivalent:splitKnown?round(cash/12):null,splitNeedsBirthday:recurring.some(row=>row.split?.basis==='needs birthday'),annualized:knownRecurring?round(recurring.reduce((sum,row)=>sum+row.obligation.annualized,0)):null,monthlyEquivalent:knownRecurring?round(recurring.reduce((sum,row)=>sum+row.obligation.monthlyEquivalent,0)):null,dueThisYear:dueKnown?round(active.reduce((sum,row)=>sum+row.obligation.dueThisYear,0)):null,nextDate:active.map(row=>row.obligation.nextDate).filter(Boolean).sort()[0]||null,hasUnknownPremium:active.some(row=>!row.obligation.known)}}
