import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNav,fundMetrics,simulateAllocation,newFund} from './funds.mjs';
import {validateRecord} from './core.mjs';

test('manual monthly NAV reports return, volatility and drawdown without live-price claim',()=>{
 const nav=parseNav('date,nav\n2026-01-31,1.0\n2026-02-28,1.1\n2026-03-31,0.9\n2026-04-30,1.2');
 const metrics=fundMetrics(nav);
 assert.equal(metrics.totalPercent,20);
 assert.equal(metrics.maxDrawdownPercent,-18.18);
 assert.equal(metrics.monthlyReturns.length,3);
 assert.ok(metrics.volatilityPercent>0);
 assert.equal(metrics.frequency,'monthly');
 const fund=newFund({id:'fund-1',name:'Synthetic manual example',source:'Synthetic fixture, no live feed',navText:'2026-01-31,1\n2026-02-28,1.1'});
 assert.equal(validateRecord(fund),fund);
 assert.equal(fund.dataStatus,'MANUAL_HISTORICAL');
});

test('NAV parser rejects duplicate dates, invalid dates and absent observations',()=>{
 assert.throws(()=>parseNav('2026-01-31,1\n2026-01-31,2'),/Duplicate/);
 assert.throws(()=>parseNav('2026-02-30,1\n2026-03-31,2'),/Invalid NAV date/);
 assert.throws(()=>parseNav('2026-01-31,1'),/2–1200/);
});

test('allocation simulator requires distinct 100 percent weighting and shows fee-sensitive downside',()=>{
 const args={funds:[{assumedReturnPercent:5,feePercent:1},{assumedReturnPercent:3,feePercent:0.5}],allocations:[60,40],lumpSum:10000,monthlyContribution:200,years:10,downsidePercent:-20};
 const result=simulateAllocation(args);
 assert.equal(result.contributed,34000);
 assert.ok(result.base.endBalance>result.contributed);
 assert.ok(result.downside.endBalance<result.base.endBalance);
 assert.throws(()=>simulateAllocation({...args,allocations:[60,39]}),/exactly 100/);
 assert.throws(()=>simulateAllocation({...args,funds:[args.funds[0]]}),/two to four/);
});
