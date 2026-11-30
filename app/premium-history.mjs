// Premiums a policy has already paid, from its recorded schedule (owner request, 29 Oct 2026): start or first payment
// date, frequency, amount and payment end. Used for "paid so far" on every policy and for an investment's ROI.
// A premium discount (ILP terms) lowers what the client paid; it does not change what is invested.
const STEP={monthly:1,bimonthly:2,quarterly:3,half_yearly:6,annual:12};
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
export function addMonths(date,months){const [y,m,d]=date.split('-').map(Number),first=new Date(Date.UTC(y,m-1+months,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return `${first.getUTCFullYear()}-${String(first.getUTCMonth()+1).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`}

// [{date, amount}] for every premium due on or before asOf (billed amount, before any discount).
export function pastPremiums(policy,asOf){
 const amount=Number(policy?.premiumAmount);if(!(amount>0))return [];
 const type=policy.premiumType||'regular',start=[policy.firstPaymentDate,policy.startDate,policy.premiumDueDate,policy.paymentDate].find(iso);if(!start||start>asOf)return [];
 if(type==='single')return [{date:start,amount}];
 const step=STEP[policy.premiumFrequency];if(!step)return [];
 const end=iso(policy.paymentEndDate)?policy.paymentEndDate:null,term=Number(policy.paymentTermYears),count=type==='limited'&&term>0?Math.ceil(term*12/step):null,out=[];
 for(let i=0;i<1200;i++){if(count!==null&&i>=count)break;const d=addMonths(start,i*step);if(d>asOf||(end&&d>end))break;out.push({date:d,amount})}
 return out;
}
// What the client has paid so far: count, total billed and total after the discount.
export function paidSoFar(policy,asOf){
 const rows=pastPremiums(policy,asOf),billed=rows.reduce((s,r)=>s+r.amount,0),disc=Math.min(100,Math.max(0,Number(policy?.ilpTerms?.premiumDiscountPct)||0));
 return {count:rows.length,billed,paid:billed*(1-disc/100),discountPct:disc,first:rows[0]?.date||null,last:rows.at(-1)?.date||null};
}
