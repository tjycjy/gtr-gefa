// Adviser servicing: which client premiums are coming up, which look unpaid, and who needs a follow-up.
// This is a reminder for the adviser, not a policy grace period or lapse rule; contract terms decide those.
import {inPlanning} from './policy-state.mjs';
import {addMonths} from './commission-schedule.mjs';
export const SERVICING_SETTINGS_ID='alfred-servicing-settings-v1';
export const DEFAULT_SERVICING={monitorDays:90,upcomingDays:30};
const STEP={monthly:1,bimonthly:2,quarterly:3,half_yearly:6,annual:12};
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const addDays=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
export const servicingSettings=records=>({...DEFAULT_SERVICING,...((records||[]).find(r=>r.id===SERVICING_SETTINGS_ID)||{})});
export function validateServicingSettings(input){
 const monitorDays=Number(input.monitorDays),upcomingDays=Number(input.upcomingDays);
 if(!Number.isInteger(monitorDays)||monitorDays<7||monitorDays>365)throw Error('Monitoring window must be 7–365 days.');
 if(!Number.isInteger(upcomingDays)||upcomingDays<0||upcomingDays>120)throw Error('Upcoming window must be 0–120 days.');
 return {id:SERVICING_SETTINGS_ID,kind:'form',category:'servicing_settings',title:'Private servicing settings',monitorDays,upcomingDays};
}
const live=list=>(list||[]).filter(x=>!x.removedAt&&!x.voidedAt);
// A due date counts as paid if marked on the policy or collected on a production case linked to it.
export function paidDates(policy,records){
 const fromCases=(records||[]).filter(r=>r.kind==='production'&&r.policyId===policy.id).flatMap(r=>live(r.collections).map(c=>[c.dueDate,{paidOn:c.collectedOn,amount:c.amount,source:'case'}]));
 return new Map([...fromCases,...live(policy.premiumPayments).map(p=>[p.dueDate,{paidOn:p.paidOn,amount:p.amount,source:'policy'}])]);
}
export function premiumDueDatesInWindow(policy,from,to){
 if(policy.premiumType==='single'||!STEP[policy.premiumFrequency])return [];
 const start=[policy.firstPaymentDate,policy.premiumDueDate,policy.startDate].find(iso);if(!start)return [];
 const end=iso(policy.paymentEndDate)?policy.paymentEndDate:null,out=[];
 for(let i=0;i<1200;i++){const d=addMonths(start,i*STEP[policy.premiumFrequency]);if(d>to||(end&&d>end))break;if(d>=from)out.push(d)}
 return out;
}
export function premiumWatch(records,today,settings=DEFAULT_SERVICING){
 const from=addDays(today,-settings.monitorDays),to=addDays(today,settings.upcomingDays),rows=[];
 const tasks=(records||[]).filter(r=>r.kind==='task'&&r.status==='OPEN'&&r.premiumFollowUp);
 for(const person of (records||[]).filter(r=>['client','lead'].includes(r.kind)&&!r.archivedAt)){
  for(const policy of (person.policies||[]).filter(inPlanning)){
   // An in-force policy is taken as paid up (owner, 27 Oct 2026). Only instalments from the "Next premium due"
   // date the adviser recorded onward are watched; with no such date, past instalments are never chased.
   const paid=paidDates(policy,records),watchFrom=iso(policy.premiumDueDate)?policy.premiumDueDate:null;
   for(const dueDate of premiumDueDatesInWindow(policy,from,to)){
    const p=paid.get(dueDate);if(!p&&dueDate<today&&(!watchFrom||dueDate<watchFrom))continue;
    const status=p?'paid':dueDate<today?'overdue':'upcoming';
    rows.push({personId:person.id,name:person.name,policyId:policy.id,product:policy.productName||'Policy',category:policy.category,reference:policy.policyReference||'',dueDate,amount:policy.premiumAmount==null||policy.premiumAmount===''?null:Number(policy.premiumAmount),frequency:policy.premiumFrequency,status,
     daysOverdue:status==='overdue'?daysBetween(dueDate,today):0,daysUntil:status==='upcoming'?daysBetween(today,dueDate):null,paidOn:p?.paidOn||null,paidSource:p?.source||null,
     followUpTask:tasks.find(t=>t.premiumFollowUp?.policyId===policy.id&&t.premiumFollowUp?.dueDate===dueDate)||null});
   }
  }
 }
 rows.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
 const overdue=rows.filter(r=>r.status==='overdue').sort((a,b)=>b.daysOverdue-a.daysOverdue);
 return {settings,rows,overdue,upcoming:rows.filter(r=>r.status==='upcoming'),paid:rows.filter(r=>r.status==='paid'),
  clientsToFollow:[...new Map(overdue.map(r=>[r.personId,{personId:r.personId,name:r.name,count:overdue.filter(x=>x.personId===r.personId).length,maxDays:Math.max(...overdue.filter(x=>x.personId===r.personId).map(x=>x.daysOverdue))}])).values()]};
}
// Append-only payment mark on the policy (kept inside the person record).
export function markPremiumPaid(person,policyId,{dueDate,paidOn,amount},at=new Date().toISOString()){
 if(!iso(dueDate)||!iso(paidOn))throw Error('Enter the due date and the date the premium was paid.');
 const value=Number(amount);if(amount===''||amount==null||!Number.isFinite(value)||value<0)throw Error('Enter the amount paid.');
 const policy=(person.policies||[]).find(p=>p.id===policyId);if(!policy)throw Error('Policy not found.');
 if(live(policy.premiumPayments).some(p=>p.dueDate===dueDate))throw Error('This premium is already marked paid.');
 return {...person,policies:person.policies.map(p=>p.id===policyId?{...p,premiumPayments:[...(p.premiumPayments||[]),{id:crypto.randomUUID(),dueDate,paidOn,amount:value,recordedAt:at}]}:p)};
}
export function undoPremiumPaid(person,policyId,dueDate,reason,at=new Date().toISOString()){
 if(!String(reason||'').trim())throw Error('Give a reason for the correction.');
 return {...person,policies:person.policies.map(p=>p.id===policyId?{...p,premiumPayments:(p.premiumPayments||[]).map(x=>x.dueDate===dueDate&&!x.removedAt?{...x,removedAt:at,removeReason:String(reason).trim().slice(0,200)}:x)}:p)};
}
export const followUpTitle=row=>`Follow up premium · ${row.product} · due ${row.dueDate.slice(8,10)}/${row.dueDate.slice(5,7)}/${row.dueDate.slice(0,4)}`;
