import test from 'node:test';
import assert from 'node:assert/strict';
import {createIndividualPositionPlan} from './individual-plan.mjs';

const known=value=>({state:'known',value});
test('dated individual plan freezes facts, preserves unknown coverage and links a separate household plan',()=>{
 const person={id:'adult-a',kind:'client',name:'TEST / SYNTHETIC Adult A',annualIncome:known(120000),monthlyExpenses:known(3000),assets:known(615000),liabilities:known(210000),existingCover:known(300000),cpfOa:known(40000),privateNotes:'PRIVATE NOTE',policies:[]};
 const household={id:'family',kind:'form',category:'household',members:[{personId:person.id}]};
 const householdPlan={id:'family-plan',kind:'plan',tool:'household-position',inputs:{householdId:'family'},createdAt:'2026-10-11T00:00:00Z'};
 const plan=createIndividualPositionPlan({person,records:[household,householdPlan],id:'individual-plan',now:'2026-10-12T00:00:00Z'});
 assert.equal(plan.kind,'plan');assert.equal(plan.tool,'individual-position');assert.equal(plan.clientId,person.id);
 assert.equal(plan.result.financial.netWorth,405000);assert.equal(plan.result.protection.deathShortfall,780000);
 assert.equal(plan.result.protection.ciShortfall,null);assert.equal(plan.result.protection.eciShortfall,null);
 assert.equal(plan.result.householdPlanId,'family-plan');assert.equal(plan.result.cpf.oa,40000);
 assert.doesNotMatch(JSON.stringify(plan),/PRIVATE NOTE/);
 person.assets.value=700000;assert.equal(plan.result.financial.netWorth,405000);
 assert.equal(structuredClone(plan).result.financial.netWorth,405000);
});

test('individual snapshot rejects a factless relationship',()=>{
 assert.throws(()=>createIndividualPositionPlan({person:{id:'blank',kind:'client',name:'Blank'},records:[]}),/financial fact/);
});

import {effectiveMultipliers,clientMultiplierPatch,advisoryRules,ADVISORY_SETTINGS_ID} from './advisory-rules.mjs';
import {dashboardMetrics,financialDashboardMarkup} from './financial-dashboard.mjs';
import {validateHousehold,householdSnapshot} from './household.mjs';
import {reportModel,adviserOnlyReportHTML} from './client-report.mjs';

const settings=rules=>({id:ADVISORY_SETTINGS_ID,kind:'form',category:'advisory_rules',rules});
const stamped=()=>({id:'synthetic-d1',kind:'client',name:'TEST / SYNTHETIC D1',annualIncome:known(100000),existingCover:known(300000),ciCover:known(100000),multipliers:{death:9,critical_illness:4,early_critical_illness:2}});

test('D1: an auto-stamped 9/4/2 default never overrides adviser Settings, and every consumer agrees',()=>{
 const person=stamped(),records=[settings({deathMultiplier:12,ciMultiplier:5})];
 const m=effectiveMultipliers(person,records);
 assert.deepEqual([m.death,m.critical_illness,m.early_critical_illness],[12,5,2]);
 assert.deepEqual(m.source,{death:'settings',critical_illness:'settings',early_critical_illness:'default'});
 const p=createIndividualPositionPlan({person,records,id:'d1',now:'2026-10-13T00:00:00Z'}).result.protection;
 assert.equal(p.deathTarget,1200000);assert.equal(p.deathShortfall,p.deathTarget-p.deathCover);
 assert.equal(p.ciTarget,500000);assert.equal(p.ciShortfall,400000);assert.equal(p.multipliers.death,12);
 assert.equal(dashboardMetrics(person,records).cover.death.shortfall,900000);
 const partner={...stamped(),id:'synthetic-d1-partner',name:'TEST / SYNTHETIC D1 Partner'};
 const h=validateHousehold({id:'d1-family',name:'D1',members:[{personId:person.id,role:'self'},{personId:partner.id,role:'spouse'}]},[person,partner]);
 assert.equal(householdSnapshot(h,[person,partner,...records]).householdDeathShortfall,1800000);
 assert.match(adviserOnlyReportHTML(reportModel(person,records,{},'2026-10-13T00:00:00Z')),/12× recorded annual income/);
});

test('D1: explicit and legacy per-client values beat Settings; unflagged defaults do not',()=>{
 const records=[settings({deathMultiplier:12,ciMultiplier:5})];
 assert.equal(effectiveMultipliers({...stamped(),multipliers:{death:9},multiplierExplicit:{death:true}},records).death,9);
 assert.equal(effectiveMultipliers({...stamped(),multipliers:{death:10}},records).death,10);
 assert.equal(effectiveMultipliers({...stamped(),advisoryRuleOverrides:{deathMultiplier:11}},records).death,11);
 assert.equal(effectiveMultipliers({},[]).death,9);
 assert.equal(advisoryRules(records,stamped()).deathMultiplier,12);
});

test('D1: saving a form marks only deliberately changed multipliers as explicit',()=>{
 const records=[settings({deathMultiplier:12,ciMultiplier:5})],person=stamped();
 const unchanged={...person,...clientMultiplierPatch(person,records,{death:12,critical_illness:5,early_critical_illness:2})};
 assert.deepEqual(unchanged.multiplierExplicit,{death:false,critical_illness:false,early_critical_illness:false});
 assert.equal(effectiveMultipliers(unchanged,[settings({deathMultiplier:15,ciMultiplier:5})]).death,15);
 const changed={...person,...clientMultiplierPatch(person,records,{death:8,critical_illness:5,early_critical_illness:3})};
 assert.equal(effectiveMultipliers(changed,[settings({deathMultiplier:15,ciMultiplier:5})]).death,8);
 assert.equal(changed.multiplierExplicit.early_critical_illness,true);
 const legacy={...person,advisoryRuleOverrides:{deathMultiplier:11,guidelinePercent:30}};
 const patched=clientMultiplierPatch(legacy,records,{death:11});
 assert.equal(patched.advisoryRuleOverrides.deathMultiplier,undefined);assert.equal(patched.advisoryRuleOverrides.guidelinePercent,30);
 assert.equal(effectiveMultipliers({...legacy,...patched},records).death,11);
});

test('D2: the rendered dashboard uses adviser Settings when given all records',()=>{
 const person=stamped(),records=[settings({deathMultiplier:12,ciMultiplier:5})];
 const html=financialDashboardMarkup(person,[],records);
 assert.match(html,/12× annual income/);assert.match(html,/S\$900,000/);
});

test('D3: an invalid stored retirement plan is recorded as unavailable instead of blocking the save',()=>{
 const person={...stamped(),retirementPlan:{currentAge:60,retirementAge:50,planningAge:90}};
 const plan=createIndividualPositionPlan({person,records:[],id:'d3',now:'2026-10-13T00:00:00Z'});
 assert.equal(plan.result.financial.annualIncome,100000);
 assert.match(plan.result.retirement.unavailable,/incomplete or invalid/);
});

test('Step 13: TPD from structured death policies uses the death target; long-term care and temporary accident cash stay separate',()=>{
 const records=[settings({deathMultiplier:10,ciMultiplier:4})];
 const policies=[
  {id:'term',status:'active',premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01',category:'death',sumAssured:500000,detailFacts:{tpdBenefit:400000}},
  {id:'ltc',status:'active',premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01',category:'long_term_care',detailFacts:{monthlyBenefit:1200}},
  {id:'pa',status:'active',premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01',category:'accident',detailFacts:{weeklyIncomeBenefit:300}},
  {id:'old',status:'archived',premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01',category:'death',sumAssured:1,detailFacts:{tpdBenefit:999999}},
 ];
 const person={...stamped(),existingCover:undefined,policies};
 const plan=createIndividualPositionPlan({person,records,id:'s13',now:'2026-10-13T00:00:00Z'}).result.protection;
 assert.equal(plan.deathTarget,1000000);assert.equal(plan.tpdCover,400000);assert.equal(plan.tpdShortfall,600000);
 assert.equal(plan.longTermCareMonthly,1200);assert.equal(plan.accidentWeeklyTemporary,300);assert.equal(plan.disabilityIncomeMonthly,undefined);assert.match(plan.disabilityIncomeNeed,/temporary/);
 const none=createIndividualPositionPlan({person:stamped(),records,id:'s13b',now:'2026-10-13T00:00:00Z'}).result.protection;
 assert.equal(none.tpdCover,null);assert.equal(none.tpdShortfall,null);assert.equal(none.longTermCareMonthly,null);assert.equal(none.accidentWeeklyTemporary,null);
 const html=financialDashboardMarkup(person,[],records);
 assert.match(html,/Indicative TPD gap/);assert.match(html,/S\$1,200 \/ month/);assert.match(html,/S\$300 \/ week/);assert.doesNotMatch(html,/S\$2,500/);
 assert.match(adviserOnlyReportHTML(reportModel(person,records,{},'2026-10-13T00:00:00Z')),/Indicative TPD gap \(death target\)/);
});
