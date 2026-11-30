import test from 'node:test';
import assert from 'node:assert/strict';
import {ADVISORY_SETTINGS_ID,advisoryRules,advisorySnapshot,validatePolicy,validateAdvisoryRules} from './advisory-rules.mjs';
import {reportModel,clientReportHTML,clientMarkdown} from './client-report.mjs';

const policy={id:'p',category:'death',productName:'TEST / SYNTHETIC Plan',insurer:'Great Eastern',status:'active',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:1500,sumAssured:100000};
test('global and client advisory settings are validated and layered',()=>{
 const records=[{id:ADVISORY_SETTINGS_ID,kind:'form',category:'advisory_rules',rules:{deathMultiplier:10,ciMultiplier:5,guidelinePercent:20,reviewPercent:45}}];
 assert.equal(advisoryRules(records).deathMultiplier,10);
 assert.equal(advisoryRules(records,{advisoryRuleOverrides:{deathMultiplier:11}}).deathMultiplier,11);
 assert.throws(()=>validateAdvisoryRules({deathMultiplier:9,ciMultiplier:4,guidelinePercent:60,reviewPercent:50}));
});
test('coverage targets and premium load are computed from active structured records',()=>{
 const rules=advisoryRules();
 const summary=advisorySnapshot({annualIncome:{value:60000},policies:[policy,{...policy,id:'ended',status:'ended',premiumAmount:9999}]},rules);
 assert.equal(summary.deathTarget,540000);assert.equal(summary.ciTarget,240000);
 assert.equal(summary.deathShortfall,440000);assert.equal(summary.annualPremiumTotal,18000);
 assert.equal(summary.premiumPercent,30);assert.equal(summary.guidance,'above_guideline');
});
test('factual policy save is allowed above 50 percent; accepting the load requires rationale',()=>{
 const person={annualIncome:{value:60000},policies:[]},rules=advisoryRules();
 const factual=validatePolicy({...policy,premiumAmount:3000},person,rules);
 assert.equal(factual.premiumAmount,3000);
 assert.throws(()=>validatePolicy({...policy,premiumAmount:3000,acceptHighLoad:true},person,rules),/rationale/);
 const saved=validatePolicy({...policy,premiumAmount:3000,acceptHighLoad:true,adviserRationale:'TEST / SYNTHETIC review with client'},person,rules);
 assert.equal(saved.premiumAmount,3000);
 assert.throws(()=>validatePolicy({...policy,insurer:'Other'},person,rules),/other insurer/);
});
test('client report shows policy totals without private rationale or reference',()=>{
 const person={id:'TEST',kind:'client',name:'TEST / SYNTHETIC Contact',annualIncome:{state:'known',value:60000},policies:[{...policy,adviserRationale:'PRIVATE REVIEW ONLY',policyReference:'PRIVATE-123'}]};
 const model=reportModel(person,[],{});
 const html=clientReportHTML(model),markdown=clientMarkdown(model);
 assert.match(html,/S\$18,000/);assert.match(markdown,/Structured policies and advisory benchmarks/);
 for(const output of [html,markdown]){assert.doesNotMatch(output,/PRIVATE REVIEW ONLY/);assert.doesNotMatch(output,/PRIVATE-123/)}
});
test('category-specific facts are typed, scoped, and validated',()=>{
 const person={annualIncome:{value:60000},policies:[]},rules=advisoryRules();
 const hospital=validatePolicy({...policy,category:'hospital',premiumAmount:100,detailFacts:{wardType:'B1',rider:'Yes',deductible:'1500',medicalReimbursement:'999'}},person,rules);
 assert.equal(hospital.detailFacts.wardType,'B1');assert.equal(hospital.detailFacts.deductible,1500);
 assert.equal(hospital.detailFacts.medicalReimbursement,undefined);
 assert.throws(()=>validatePolicy({...policy,category:'hospital',detailFacts:{wardType:'Q'}},person,rules),/valid wardType/);
 assert.throws(()=>validatePolicy({...policy,category:'accident',detailFacts:{tcmCover:'-1'}},person,rules),/nonnegative/);
});
