import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestGauge,estimateValue,priceOn,valueAnchor,ilpTerms} from './ilp-estimate.mjs';
import {pastPremiums,paidSoFar} from './premium-history.mjs';
import {validateAllocations} from './ilp-funds.mjs';
import {isIlpPolicy} from './fund-panel.mjs';
import {donut,combinedSplit} from './ilp-daily.mjs';

const catalogue={funds:[{code:'09',name:'GreatLink Global Technology Fund',bid:4,offer:4.2},{code:'18',name:'GreatLink Global Equity Fund'},{code:'12',name:'GreatLink Global Bond Fund'},{code:'33',name:'GreatLink Lion India Fund'}]};
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);

test('gauges: GreatLink funds use their own price, others the closest GreatLink fund',()=>{
 assert.deepEqual(suggestGauge('AIA Global Technology Fund',catalogue),{code:'09',name:'GreatLink Global Technology Fund',own:false});
 assert.equal(suggestGauge('GreatLink Global Technology Fund',catalogue).own,true);
 assert.equal(suggestGauge('AIA India Equity',catalogue).code,'33');assert.equal(suggestGauge('Something unrelated',catalogue),null);
});
test('premiums paid so far follow the schedule and the discount',()=>{
 const p={premiumAmount:1000,premiumFrequency:'annual',startDate:'2022-03-01',paymentEndDate:'2030-03-01',ilpTerms:{premiumDiscountPct:5}};
 assert.deepEqual(pastPremiums(p,'2024-12-31').map(r=>r.date),['2022-03-01','2023-03-01','2024-03-01']);
 const s=paidSoFar(p,'2024-12-31');assert.equal(s.count,3);assert.equal(s.billed,3000);assert.equal(s.paid,2850);
 assert.equal(pastPremiums({premiumAmount:5000,premiumType:'single',startDate:'2023-01-01'},'2026-01-01').length,1);
 assert.equal(pastPremiums({premiumAmount:100,premiumFrequency:'monthly',startDate:'2027-01-01'},'2026-01-01').length,0);
});
test('a GreatLink ILP is built from its premiums: units at the offer price, welcome and loyalty bonuses, ROI',()=>{
 const history={'09':{dates:['2024-01-02','2025-01-02','2026-01-02','2026-10-27','2026-10-28'],bid:[2,2.5,3,3.9,4]}};
 const p={productName:'GREAT Life Advantage 4',premiumAmount:1050,premiumFrequency:'annual',startDate:'2024-01-02',fundAllocations:[{fund:'GreatLink Global Technology Fund',percent:100}],
  ilpTerms:{allocationPct:100,welcomeBonusPct:10,loyaltyBonusPct:2,loyaltyBonusYear:2}};
 const e=estimateValue(p,{catalogue,history,asOf:'2026-10-28'});
 assert.equal(e.status,'ok');assert.equal(e.method,'premiums');assert.equal(e.estimated,false);assert.equal(e.premiumsCounted,3);assert.equal(e.loyaltyApplied,true);
 const spread=4.2/4,units=(1050*1.1/(2*spread)+1050/(2.5*spread))*1.02+1050/(3*spread);
 close(e.value,units*4,1e-6);close(e.roi,units*4/3150-1);assert.ok(e.dayChange>0);assert.ok(e.path.length>10);
});
test('an AIA policy starts from its statement and adds later premiums; gauged funds are flagged as estimates',()=>{
 const history={'09':{dates:['2024-07-17','2024-07-18','2025-07-18','2026-10-27','2026-10-28'],bid:[2,2,2.5,4,4.4]},'12':{dates:['2024-07-18','2025-07-18','2026-10-28'],bid:[1,1,1.1]}};
 const p={category:'investment',premiumAmount:12000,premiumFrequency:'annual',startDate:'2024-07-18',detailFacts:{currentValue:46120.37,valueDate:'2024-07-18'},fundAllocations:[{fund:'AIA Global Technology Fund',percent:60},{fund:'AIA Global Bond Fund',percent:40}]};
 const e=estimateValue(p,{catalogue,history,asOf:'2026-10-28'});
 assert.equal(e.method,'statement');assert.ok(e.estimated);
 // statement units + the 2025 and 2026 premiums (the 2024 one is the statement day itself); gauges have no bid-offer spread
 const tech=46120.37*0.6/2+12000*0.6/2.5,bond=46120.37*0.4/1+12000*0.4/1;
 // the Jul 2026 premium has no price within 35 days in this test data, so it is kept as cash
 close(e.value,tech*4.4+bond*1.1+12000,1e-6);close(e.roi,e.value/36000-1);
 assert.equal(estimateValue({...p,fundAllocations:[]},{catalogue,history}).status,'no-funds');
 assert.equal(estimateValue({category:'investment',fundAllocations:p.fundAllocations},{catalogue,history}).status,'no-value');
});
test('a price gap around the statement date never shows as a fake move',()=>{
 const gap={'09':{dates:['2026-10-07','2026-10-27'],bid:[3.5,3.9]}};
 const e=estimateValue({detailFacts:{currentValue:1000,valueDate:'2026-10-26'},fundAllocations:[{fund:'AIA Global Tech',percent:100}]},{catalogue,history:gap,asOf:'2026-10-28'});
 assert.equal(e.status,'no-prices');assert.equal(e.rows[0].waiting,true);
});
test('helpers: price lookup, anchors, terms defaults, the gauge survives validation, investment policies get Funds',()=>{
 assert.equal(priceOn({dates:['2024-01-01','2025-01-01'],bid:[1,2]},'2024-06-01').price,1);
 assert.deepEqual(valueAnchor({investmentAccount:{currentValue:5,asOf:'2026-01-02'}}),{value:5,date:'2026-01-02'});
 assert.equal(ilpTerms({}).allocationPct,100);assert.equal(ilpTerms({ilpTerms:{allocationPct:'95'}}).allocationPct,95);
 assert.equal(validateAllocations([{fund:'A',percent:100,gauge:'09'}])[0].gauge,'09');
 assert.ok(isIlpPolicy({category:'investment',productName:'AIA Pro Achiever 3'}));
});
test('the donut and combined split add up across policies',()=>{
 const split=combinedSplit([{rows:[{fund:'A',value:600},{fund:'B',value:400}]},{rows:[{fund:'A',value:100}]},{status:'no-funds'}]);
 assert.deepEqual(split,[{label:'A',value:700},{label:'B',value:400}]);
 assert.equal((donut(split,{center:'2 funds'}).match(/<path/g)||[]).length,2);assert.equal(donut([]),'');
});
