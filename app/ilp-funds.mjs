// ILP fund tracking on a policy record. Additive, optional fields (no existing record is rewritten):
//   fundAllocations  [{fund, isin, currency, percent, effectiveDate, feesNote}]  premium-direction intent, sums to 100%
//   fundTransactions [{id, date, type, fund, units, unitPrice, amount, source, removedAt?}]  the only source of holdings;
//                    a removed transaction is kept with removedAt and ignored
//   fundPrices       [{fund, date, price, source}]                               dated prices; never invented
import {isValidIso} from './dates.mjs';

export const FUND_TX_TYPES={premium:'Premium allocation',topup:'Top-up',withdrawal:'Withdrawal',switch_in:'Switch in',switch_out:'Switch out',charge:'Charge / fee deduction',dividend:'Dividend reinvested'};
const ADDS=new Set(['premium','topup','switch_in','dividend']);
const MONEY_IN=new Set(['premium','topup']),MONEY_OUT=new Set(['withdrawal']);
const r2=n=>Math.round(n*100)/100,r4=n=>Math.round(n*1e4)/1e4;
const text=(v,max=120)=>String(v??'').trim().slice(0,max);

export function validateAllocations(rows){
 const list=(rows||[]).map(r=>({fund:text(r.fund),isin:text(r.isin,20),currency:text(r.currency||'SGD',3).toUpperCase(),percent:Number(r.percent),effectiveDate:text(r.effectiveDate,10),feesNote:text(r.feesNote,200),...(/^\d{1,4}$/.test(String(r.gauge||''))?{gauge:String(r.gauge)}:{})})).filter(r=>r.fund||r.percent);
 if(!list.length)return [];
 if(list.length>10)throw Error('Use at most 10 funds in an allocation.');
 if(list.some(r=>!r.fund))throw Error('Name every fund in the allocation.');
 if(new Set(list.map(r=>r.fund.toLowerCase())).size!==list.length)throw Error('Each fund can appear only once in the allocation.');
 if(list.some(r=>!Number.isFinite(r.percent)||r.percent<=0||r.percent>100))throw Error('Each allocation must be more than 0% and at most 100%.');
 const total=list.reduce((s,r)=>s+r.percent,0);if(Math.abs(total-100)>0.01)throw Error(`Allocations must total 100% (now ${r2(total)}%).`);
 if(list.some(r=>r.effectiveDate&&!isValidIso(r.effectiveDate)))throw Error('Enter valid allocation dates.');
 return list;
}
export function validateTransaction(input){
 const type=String(input.type||''),date=text(input.date,10),fund=text(input.fund),units=Number(input.units),unitPrice=Number(input.unitPrice);
 if(!FUND_TX_TYPES[type])throw Error('Choose a transaction type.');
 if(!isValidIso(date))throw Error('Enter the transaction date.');
 if(!fund)throw Error('Choose the fund.');
 if(!Number.isFinite(units)||units<=0)throw Error('Units must be more than zero (the type sets the direction).');
 if(!Number.isFinite(unitPrice)||unitPrice<=0)throw Error('Enter the unit price from the statement.');
 const amount=input.amount===''||input.amount==null?r2(units*unitPrice):Number(input.amount);
 if(!Number.isFinite(amount)||amount<0)throw Error('Amount must be zero or more.');
 return {id:input.id||crypto.randomUUID(),date,type,fund,units:r4(units),unitPrice,amount:r2(amount),source:text(input.source,200)};
}
export function validatePrice(input){
 const fund=text(input.fund),date=text(input.date,10),price=Number(input.price),source=text(input.source,200);
 if(!fund||!isValidIso(date)||!Number.isFinite(price)||price<=0)throw Error('A price needs a fund, a valid date and a positive price.');
 if(!source)throw Error('Record where the price came from (statement, insurer website or catalogue).');
 return {fund,date,price,source};
}
// Latest recorded price on or before the date. Returns null rather than estimating.
export function priceOn(fund,date,prices){let best=null;for(const p of prices||[])if(p.fund===fund&&p.date<=date&&(!best||p.date>best.date))best=p;return best}
export function holdings(transactions,asOf='9999-12-31'){
 const units=new Map();for(const t of [...(transactions||[])].filter(t=>t.date<=asOf).sort((a,b)=>a.date.localeCompare(b.date)))units.set(t.fund,(units.get(t.fund)||0)+(ADDS.has(t.type)?t.units:-t.units));
 return [...units].map(([fund,u])=>({fund,units:r4(u)})).filter(h=>Math.abs(h.units)>1e-6);
}
// Money-weighted return (XIRR) on dated cash flows: money paid in is negative, withdrawals and final value positive.
export function xirr(flows){
 if(flows.length<2||!flows.some(f=>f.amount<0)||!flows.some(f=>f.amount>0))return null;
 const t0=Date.parse(flows[0].date+'T00:00:00Z'),years=f=>(Date.parse(f.date+'T00:00:00Z')-t0)/31557600000;
 const npv=r=>flows.reduce((s,f)=>s+f.amount/(1+r)**years(f),0);
 let lo=-.9999,hi=10;if(npv(lo)*npv(hi)>0)return null;
 for(let i=0;i<300;i++){const mid=(lo+hi)/2;npv(lo)*npv(mid)<=0?hi=mid:lo=mid}return (lo+hi)/2;
}
export function fundPerformance(policy,asOf){
 const tx=[...(policy.fundTransactions||[])].filter(t=>!t.removedAt&&t.date<=asOf).sort((a,b)=>a.date.localeCompare(b.date)),prices=policy.fundPrices||[];
 const held=holdings(tx,asOf).map(h=>{const p=priceOn(h.fund,asOf,prices);return {...h,price:p?.price??null,priceDate:p?.date??null,priceSource:p?.source??null,value:p?r2(h.units*p.price):null}});
 const missing=held.filter(h=>h.value==null).map(h=>h.fund);
 const paidIn=r2(tx.filter(t=>MONEY_IN.has(t.type)).reduce((s,t)=>s+t.amount,0)),withdrawn=r2(tx.filter(t=>MONEY_OUT.has(t.type)).reduce((s,t)=>s+t.amount,0));
 const value=missing.length?null:r2(held.reduce((s,h)=>s+h.value,0)),invested=r2(paidIn-withdrawn),gain=value==null?null:r2(value-invested);
 const valueDate=held.length&&!missing.length?held.map(h=>h.priceDate).sort()[0]:null;
 const flows=[...tx.filter(t=>MONEY_IN.has(t.type)).map(t=>({date:t.date,amount:-t.amount})),...tx.filter(t=>MONEY_OUT.has(t.type)).map(t=>({date:t.date,amount:t.amount}))].sort((a,b)=>a.date.localeCompare(b.date));
 const mwr=value==null||!valueDate?null:xirr([...flows,{date:valueDate,amount:value}]);
 // Value over time only at dates where every held fund has a recorded price (no interpolation).
 const dates=[...new Set(prices.map(p=>p.date))].filter(d=>d<=asOf).sort(),series=[];
 for(const d of dates){const h=holdings(tx,d);if(!h.length)continue;let v=0,ok=true;for(const x of h){const p=priceOn(x.fund,d,prices);if(!p){ok=false;break}v+=x.units*p.price}if(ok){const inv=tx.filter(t=>t.date<=d).reduce((s,t)=>s+(MONEY_IN.has(t.type)?t.amount:MONEY_OUT.has(t.type)?-t.amount:0),0);series.push({date:d,value:r2(v),invested:r2(inv)})}}
 const total=value||0;
 return {asOf,holdings:held.map(h=>({...h,weightPercent:value?r2(h.value/total*100):null})),paidIn,withdrawn,invested,value,valueDate,gain,gainPercent:value==null||!invested?null:r2(gain/invested*100),moneyWeightedReturnPercent:mwr==null?null:r2(mwr*100),missingPrices:missing,series,
  note:'Value uses recorded dated prices only; a fund with no price leaves the value unknown. Charges not recorded as transactions are not reflected.'};
}
// The tracked value can be adopted as the policy's account value (used for GLA4/GWA4 benefits). The
// adviser chooses this; it is never applied automatically, and ILP value is never added to investments.
export function accountValueFromFunds(performance){return performance.value==null?null:{currentValue:performance.value,asOf:performance.valueDate,source:'Fund tracking (units × dated prices)'}}
