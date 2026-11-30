import test from 'node:test';
import assert from 'node:assert/strict';
import {earningsSnapshot,validateEarningsSettings} from './performance-earnings.mjs';
import {commissionSummary} from './practice.mjs';
import {renewalReferenceForecast} from './commission-forecast.mjs';

test('private earnings keeps reference forecast, recognition and paid totals separate',()=>{
 const rows=[
  {id:'one',kind:'production',month:'2026-10',policyReference:'TEST-1',caseStatus:'ISSUED',productClass:'LIFE',premiumBasis:'regular',production:6000,fyp:6000,referenceRatePercent:20,recognisedCommission:800,receivedCommission:500},
  {id:'duplicate',kind:'production',month:'2026-10',policyReference:'test-1',caseStatus:'ISSUED',productClass:'LIFE',production:6000,receivedCommission:500},
  {id:'two',kind:'production',month:'2026-11',caseStatus:'ACTIVE',productClass:'AH',premiumBasis:'single',production:900,receivedCommission:100},
  {id:'cancelled',kind:'production',month:'2026-11',caseStatus:'CANCELLED',receivedCommission:999},
  {id:'client',kind:'client',investmentPositions:[{platform:'iFAST',valuationStatus:'actual',valuationDate:'2026-10-01',valuationSource:'TEST statement',currentValue:100000}]}
 ];
 const result=earningsSnapshot(JSON.parse(JSON.stringify(rows)),'2026',{annualGoal:2000,ifastAnnualPercent:2});
 assert.equal(result.caseCount,2);assert.deepEqual(result.counts,{life:1,ah:1,regular:1,single:1});
 assert.equal(result.forecast,1200);assert.equal(result.recognised,800);assert.equal(result.paid,600);
 assert.equal(result.production,6900);assert.equal(result.ifastAnnualScenario,2000);
 assert.equal(result.goalRemaining,1400);
 assert.equal(commissionSummary(rows).totals.production,6900);
});
test('iFAST assumption stays bounded and unverified rates remain absent',()=>{
 assert.throws(()=>validateEarningsSettings({ifastAnnualPercent:4}),/1–3/);
 assert.equal(earningsSnapshot([{id:'x',kind:'production',month:'2026-01',caseStatus:'ISSUED',production:2000}],'2026').forecast,0);
});
test('same policy may have a later renewal period without double counting a duplicate entry',()=>{
 const base={kind:'production',policyReference:'TEST-POLICY',caseStatus:'ACTIVE',productClass:'LIFE',receivedCommission:100};
 const rows=[{...base,id:'first',month:'2026-01',commissionYear:1},{...base,id:'duplicate',month:'2026-01',commissionYear:1},{...base,id:'renewal',month:'2026-02',commissionYear:2,receivedCommission:40}];
 assert.equal(earningsSnapshot(rows,'2026').paid,140);
 assert.equal(commissionSummary(rows).totals.received,140);
});
test('renewal projection requires an entered rate and issued case, without creating paid income',()=>{
 const base={caseStatus:'ISSUED',fyp:6000,paymentTermYears:5,renewalRatePercent:3};
 const projection=renewalReferenceForecast(base);
 assert.equal(projection.status,'reference_scenario');
 assert.equal(projection.years.length,4);
 assert.equal(projection.total,720);
 assert.equal(renewalReferenceForecast({...base,caseStatus:'SUBMITTED'}).status,'not_closed');
 assert.equal(renewalReferenceForecast({...base,renewalRatePercent:''}).status,'unavailable');
 assert.equal(renewalReferenceForecast({...base,fyp:''}).status,'unavailable');
 assert.throws(()=>renewalReferenceForecast({...base,renewalRatePercent:101}),/valid term/);
});

import {validateAwardCriterion,awardProgress} from './performance-earnings.mjs';
test('award criteria need an official source; progress uses recognised statement totals only',()=>{
 assert.throws(()=>validateAwardCriterion({award:'MDRT',measure:'recognised_fyc',threshold:80000,year:'2026'}),/official schedule/);
 const c=validateAwardCriterion({award:'MDRT',measure:'recognised_fyc',threshold:80000,year:'2026',source:'TEST schedule 2026'});
 const p=validateAwardCriterion({award:'GELAC',measure:'persistency',threshold:85,year:'2026',source:'TEST statement',currentPersistency:88});
 assert.deepEqual(awardProgress([c],{rows:[],totals:{}}).map(r=>r.value),[null]);
 const [m,g]=awardProgress([c,p],{rows:[{}],totals:{fyc:40000}});
 assert.deepEqual([m.value,m.percent,m.remaining,m.met],[40000,50,40000,false]);assert.deepEqual([g.value,g.met],[88,true]);
});
test('sales goals: FYC/FYP against statements first, cases provisional, even phasing labelled',async()=>{
 const {validateSalesGoals,salesGoalProgress,AWARDS}=await import('./performance-earnings.mjs');
 for(const a of ['PB2','PB3','Convention'])assert.ok(AWARDS.includes(a));
 assert.throws(()=>validateSalesGoals({year:'2026'}),/FYC or FYP/);
 const g=validateSalesGoals({year:'2026',annualFyc:120000,annualFyp:'',fyc3:20000});
 assert.equal(g.monthlyFyc[2],20000);assert.equal(g.monthlyFyc[0],null);assert.equal(g.annualFyp,null);
 const records=[{kind:'form',category:'ge_reconciliation',period:'2026-01',fyc:9000,fyp:30000},{kind:'production',month:'2026-02',recognisedCommission:4000,production:12000},{kind:'production',month:'2026-02',caseStatus:'CANCELLED',recognisedCommission:999,production:999}];
 const p=salesGoalProgress(records,{2026:g},'2026');
 assert.equal(p.months[0].fyc,9000);assert.equal(p.months[0].basis,'statement');assert.equal(p.months[1].fyc,4000);assert.equal(p.months[1].basis,'cases');
 assert.deepEqual(p.months[0].goalFyc,{value:10000,phased:true});assert.deepEqual(p.months[2].goalFyc,{value:20000,phased:false});
 assert.equal(p.ytdFyc,13000);assert.equal(p.fycPercent,10.8);assert.equal(p.fypPercent,null);assert.deepEqual(p.provisionalMonths,['Feb']);
});
