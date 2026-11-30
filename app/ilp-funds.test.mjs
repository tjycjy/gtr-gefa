import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAllocations,validateTransaction,validatePrice,holdings,priceOn,xirr,fundPerformance,accountValueFromFunds} from './ilp-funds.mjs';

test('allocations: 1–10 funds, unique, totalling 100%',()=>{
 assert.deepEqual(validateAllocations([]),[]);
 assert.equal(validateAllocations([{fund:'A',percent:60},{fund:'B',percent:40}]).length,2);
 assert.throws(()=>validateAllocations([{fund:'A',percent:60},{fund:'B',percent:30}]),/total 100% \(now 90%\)/);
 assert.throws(()=>validateAllocations([{fund:'A',percent:50},{fund:'a',percent:50}]),/only once/);
 assert.throws(()=>validateAllocations(Array.from({length:11},(_,i)=>({fund:'F'+i,percent:100/11}))),/at most 10/);
});
test('transactions and prices are validated; no price is invented',()=>{
 assert.equal(validateTransaction({type:'premium',date:'2026-01-15',fund:'A',units:100,unitPrice:1.5}).amount,150);
 assert.throws(()=>validateTransaction({type:'premium',date:'15/01/2026',fund:'A',units:100,unitPrice:1.5}),/date/);
 assert.throws(()=>validatePrice({fund:'A',date:'2026-01-15',price:1.2}),/came from/);
 assert.equal(priceOn('A','2026-01-01',[{fund:'A',date:'2026-02-01',price:1}]),null);
});
test('holdings, value, gain and money-weighted return',()=>{
 const policy={fundTransactions:[
  {date:'2025-01-01',type:'premium',fund:'A',units:1000,unitPrice:1,amount:1000},
  {date:'2025-01-01',type:'premium',fund:'B',units:500,unitPrice:2,amount:1000},
  {date:'2025-06-01',type:'switch_out',fund:'B',units:100,unitPrice:2,amount:200},{date:'2025-06-01',type:'switch_in',fund:'A',units:200,unitPrice:1,amount:200},
  {date:'2025-09-01',type:'charge',fund:'A',units:10,unitPrice:1,amount:10}],
  fundPrices:[{fund:'A',date:'2026-01-01',price:1.1,source:'statement'},{fund:'B',date:'2026-01-01',price:2.2,source:'statement'}]};
 assert.deepEqual(holdings(policy.fundTransactions),[{fund:'A',units:1190},{fund:'B',units:400}]);
 const p=fundPerformance(policy,'2026-01-01');
 assert.equal(p.invested,2000);assert.equal(p.value,1190*1.1+400*2.2);assert.equal(p.gain,Math.round((1309+880-2000)*100)/100);
 assert.ok(Math.abs(p.moneyWeightedReturnPercent-9.45)<0.02);// ≈ one year (365/365.25): 2,189 / 2,000 − 1
 assert.deepEqual(accountValueFromFunds(p),{currentValue:2189,asOf:'2026-01-01',source:'Fund tracking (units × dated prices)'});
 const missing=fundPerformance({...policy,fundPrices:policy.fundPrices.slice(0,1)},'2026-01-01');
 assert.equal(missing.value,null);assert.deepEqual(missing.missingPrices,['B']);assert.equal(accountValueFromFunds(missing),null);
});
test('xirr matches a known two-flow case',()=>{assert.ok(Math.abs(xirr([{date:'2024-01-01',amount:-100},{date:'2025-01-01',amount:110}])-0.0997)<0.001)});
