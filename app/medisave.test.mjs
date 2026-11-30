import test from 'node:test';
import assert from 'node:assert/strict';
import {anbOn,shieldPlan,shieldQuote,policySplit} from './medisave.mjs';
import {clientPremiumSummary} from './premium-obligations.mjs';
import {advisorySnapshot,advisoryRules} from './advisory-rules.mjs';

test('age next birthday and plan from the product name',()=>{
 assert.equal(anbOn('1991-03-01','2026-10-28'),36);assert.equal(anbOn('1991-12-01','2026-10-28'),35);assert.equal(anbOn('','2026-10-28'),null);
 assert.equal(shieldPlan('Great Supreme Health A Plus'),'A_PLUS');assert.equal(shieldPlan('GREAT SupremeHealth P PLUS'),'P_PLUS');assert.equal(shieldPlan('Great Supreme Health P Prime'),'P_PRIME');
 assert.equal(shieldPlan('AIA HealthShield Gold Max'),null);
});
test('published GREAT SupremeHealth premium matches the official April 2026 samples',()=>{
 // GE premium PDF: SCPR age 35 P Plus 631.11, MediShield Life 503, GTC2 P 935.22.
 const q=shieldQuote({anb:35,plan:'P_PLUS',rider:true});
 assert.equal(q.ip,631.11);assert.equal(q.mshl,503);assert.equal(q.rider,935.22);assert.equal(q.total,2069.33);
 assert.equal(q.medisave,803);assert.equal(q.cash,1266.33,'MediShield Life + S$300 limit from MediSave; the rest and the rider in cash');
 const a=shieldQuote({anb:27,plan:'A_PLUS'});assert.equal(a.total,398.55);assert.equal(a.medisave,398.55);assert.equal(a.cash,0);
 assert.equal(shieldQuote({anb:35,plan:'P_PLUS',foreigner:true}).medisave,0);
 assert.equal(shieldQuote({anb:null,plan:'P_PLUS'}),null);
});
test('split of a recorded premium into MediSave and cash',()=>{
 const person={birthday:'1999-01-01'},asOf='2026-10-28';// ANB 28: MediShield Life 295, A Plus 103.55, limit 300
 const gsh={category:'hospital',productName:'Great Supreme Health A Plus'};
 assert.deepEqual(policySplit(gsh,792.24,{person,asOf}),{medisave:398.55,cash:393.69,basis:'published table'});
 const aia={category:'hospital',productName:'AIA HealthShield Gold Max',detailFacts:{}};
 assert.deepEqual(policySplit(aia,500,{person,asOf}),{medisave:500,cash:0,basis:'MediShield Life + limit'});
 assert.equal(policySplit({...aia,detailFacts:{rider:'Yes'}},900,{person,asOf}).medisave,295,'unknown rider cost: only MediShield Life');
 assert.equal(policySplit({...aia,detailFacts:{cashPremium:120}},900,{person,asOf}).cash,120,'the premium notice wins');
 assert.equal(policySplit(gsh,792.24,{person:{...person,residency:'foreigner'},asOf}).medisave,0);
 assert.equal(policySplit(gsh,792.24,{person:{},asOf}).basis,'needs birthday');
 assert.deepEqual(policySplit({category:'long_term_care',productName:'Great CareShield Supreme'},578.2,{person,asOf}),{medisave:578.2,cash:0,basis:'supplement limit'});
 assert.equal(policySplit({category:'long_term_care',productName:'Great CareShield Supreme'},900,{person,asOf}).cash,300);
 assert.equal(policySplit({category:'death',productName:'Term'},1000,{person,asOf}).cash,1000);
});
test('premium totals count only the cash part; the S$600 CareShield limit is shared',()=>{
 const person={birthday:'1985-06-01',annualIncome:{value:33600,state:'known'},policies:[
  {id:'h',status:'active',category:'hospital',productName:'Great Supreme Health A Plus',premiumAmount:1610.58,premiumFrequency:'annual',startDate:'2026-01-01'},
  {id:'c1',status:'active',category:'long_term_care',productName:'Great CareShield Supreme',premiumAmount:400,premiumFrequency:'annual',startDate:'2026-01-01'},
  {id:'c2',status:'active',category:'long_term_care',productName:'Other CareShield supplement',premiumAmount:400,premiumFrequency:'annual',startDate:'2026-01-01'},
  {id:'t',status:'active',category:'death',productName:'Term',premiumAmount:100,premiumFrequency:'monthly',startDate:'2026-01-01'}]};
 const s=clientPremiumSummary(person.policies,'2026-10-28',person);// ANB 42: MSHL 637 + min(600, 258.33)
 assert.equal(s.annualized,3610.58);assert.equal(s.medisaveAnnualized,round(637+258.33+600));assert.equal(s.cashAnnualized,round(3610.58-637-258.33-600));
 const adv=advisorySnapshot(person,advisoryRules([],person));
 assert.ok(Math.abs(adv.annualPremiumTotal-s.cashAnnualized)<0.01,'affordability uses cash');
 assert.equal(clientPremiumSummary(person.policies,'2026-10-28').cashAnnualized,null,'without the client the split is not worked out');
});
function round(v){return Math.round(v*100)/100}
