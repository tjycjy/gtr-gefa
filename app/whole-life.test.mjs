import test from 'node:test';
import assert from 'node:assert/strict';
import {coverMap,retirementNeed,cpfProjection,cohortSums,cpfLifeEstimate,compareRoutes,validateRoute,validateStrategy,strategyPlan,ruleOf72,settingsOf,wholeLifeReport} from './whole-life.mjs';

const pol=(o)=>({status:'active',...o});
const person={id:'p1',kind:'client',name:'Sample',birthday:'1993-01-01',customTags:'',policies:[pol({category:'hospital',productName:'Great SupremeHealth'}),pol({category:'accident'}),pol({category:'death',productModel:'gla4',productName:'GREAT Life Advantage 4'}),pol({category:'motor',soldBy:'other'})]};

test('cover map counts policies with us toward 7 and flags gaps',()=>{
 const m=coverMap(person,{today:'2026-11-17',snapshot:{deathShortfall:100000,deathCover:200000}});
 assert.equal(m.withUs,3);assert.equal(m.toGo,4);
 assert.equal(m.core.find(x=>x.key==='hospital').status,'covered');
 assert.equal(m.core.find(x=>x.key==='life').status,'under');
 assert.equal(m.core.find(x=>x.key==='retirement').status,'missing');
 assert.equal(m.core.find(x=>x.key==='legacy').status,'later');
 assert.equal(m.lifestyle.find(x=>x.key==='motor').status,'covered');
});

test("owner's lump sum: S$15k today, 33→65, live to 90, 3% inflation",()=>{
 const s={...settingsOf({}),desiredMonthlyToday:15000,retirementAge:65,lifeExpectancy:90,inflationPercent:3,ownGrowthPercent:0,ownAssets:0,ownAnnualAdd:0};
 const r=retirementNeed(s,{age:33,cpfMonthly:0});
 const monthly=15000*Math.pow(1.03,32);
 assert.ok(Math.abs(r.monthlyAtRetirement-monthly)<1);
 assert.ok(Math.abs(r.lumpSum-monthly*12*25)<1);
 assert.equal(r.gap,r.lumpSum);
 assert.equal(r.runOutAge,66);
 assert.equal(Math.round(r.doublesIn),24);
});

test('savings that last show money left for the family',()=>{
 const s={...settingsOf({}),desiredMonthlyToday:1000,retirementAge:65,lifeExpectancy:90,inflationPercent:0,ownGrowthPercent:0,ownAssets:1000000,ownAnnualAdd:0};
 const r=retirementNeed(s,{age:64,cpfMonthly:0});
 assert.equal(r.runOutAge,null);
 assert.equal(Math.round(r.leftAtLifeExpectancy),1000000-1000*12*25);
});

test('CPF: published cohort sums are used, later cohorts grow and are flagged',()=>{
 assert.deepEqual(cohortSums(2026),{brs:110200,frs:220400,ers:440800,official:true});
 const later=cohortSums(2030,3.5);assert.equal(later.official,false);assert.ok(later.brs>114100);
});

test('CPF LIFE estimate matches the 2026 reference points',()=>{
 const sums=cohortSums(2026);
 assert.equal(Math.round(cpfLifeEstimate(110200,sums)),950);
 assert.equal(Math.round(cpfLifeEstimate(220400,sums)),1780);
 assert.equal(Math.round(cpfLifeEstimate(999999,sums)),3440);
});

test('CPF projection reports the age each retirement sum is reached',()=>{
 const p=cpfProjection({age:55,year:2026,sa:0,ra:230000,growthPercent:4,annualContribution:0,sumGrowthPercent:3.5});
 assert.equal(p.reach.brs,55);assert.equal(p.reach.frs,55);assert.ok(p.reach.ers>55||p.reach.ers===null);
 const flat=cpfProjection({age:40,year:2026,sa:10000,growthPercent:0,annualContribution:0});
 assert.equal(flat.reach.brs,null);
});

test('routes compare premium, income and how much of the gap they close',()=>{
 const r=validateRoute({product:'PLR',monthlyPremium:1000,premiumYears:10,incomeMonthly:2000,incomeStartAge:65,gap:'retirement'});
 const [c]=compareRoutes([r],{need:{monthlyGap:4000},lifeExpectancy:85});
 assert.equal(c.totalPremium,120000);assert.equal(c.totalIncome,2000*12*20);assert.equal(c.gapClosedPercent,50);
 assert.throws(()=>validateRoute({product:''}));
});

test('strategy switches: suggestions for GLA, saved switches due soon',()=>{
 assert.throws(()=>validateStrategy({age:'x',label:'Stop GLA'}));
 const s=validateStrategy({type:'stop',age:34,label:'Stop GLA'});
 const plan=strategyPlan({...person,wholeLife:{strategies:[s]}},{today:'2026-11-17'});
 assert.equal(plan.due.length,1);
 assert.equal(plan.suggestions.some(x=>/GLA/.test(x.label)),false);
 assert.equal(strategyPlan(person,{today:'2026-11-17'}).suggestions.some(x=>/GLA/.test(x.label)),true);
});

test('rule of 72 and the whole-life report next steps',()=>{
 assert.equal(ruleOf72(6),12);assert.equal(ruleOf72(0),null);
 const map=coverMap(person,{today:'2026-11-17'});
 const rep=wholeLifeReport(person,{snapshot:{},map,need:{gap:500000},routes:[{status:'chosen',product:'PLR'}],strategies:[],today:'2026-11-17'});
 assert.ok(rep.next.some(x=>/retirement gap/.test(x)));assert.equal(rep.chosen.length,1);assert.ok(rep.insuredScore>0);
});

test('CI held as a rider counts as cover, shown under target when short',()=>{
 const m=coverMap({...person,policies:[pol({category:'death',productModel:'gla4'})]},{today:'2026-11-17',snapshot:{ciCover:100000,ciTarget:134400,ciShortfall:34400}});
 assert.equal(m.core.find(x=>x.key==='ci').status,'under');
});
