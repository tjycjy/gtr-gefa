import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePolicy,advisoryRules,advisorySnapshot} from './advisory-rules.mjs';
import {coverageEntries,gla4BenefitView,gwa4BenefitView} from './composite-policy.mjs';
import {referenceCommissionForecast} from './commission-forecast.mjs';
import {reportModel,clientMarkdown} from './client-report.mjs';

const person={id:'synthetic-person',annualIncome:{value:120000},policies:[]};
const input={id:'synthetic-policy',category:'death',productModel:'gla4',productName:'GREAT Life Advantage 4',insurer:'Great Eastern',status:'active',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:500,sumAssured:300000,ciRider:{name:'GREAT CI Advantage Plus Rider',sumAssured:100000},investmentAccount:{currentValue:24000,asOf:'2026-10-01',source:'TEST / SYNTHETIC statement'}};

test('GLA4 base, additional CI and ILP account stay one contract',()=>{
 const policy=validatePolicy(input,person,advisoryRules());
 const saved=structuredClone({...person,policies:[policy]});
 const reopened=JSON.parse(JSON.stringify(saved));
 assert.equal(reopened.policies.length,1);
 assert.equal(coverageEntries(reopened.policies,'death')[0].amount,300000);
 assert.equal(coverageEntries(reopened.policies,'ci')[0].amount,100000);
 assert.equal(coverageEntries(reopened.policies,'eci')[0].amount,100000);
 const picture=advisorySnapshot(reopened,advisoryRules());
 assert.equal(picture.deathCover,300000);assert.equal(picture.ciCover,100000);assert.equal(picture.eciCover,100000);
 assert.equal(picture.annualPremiumTotal,6000);
 const benefits=gla4BenefitView(policy);
 assert.equal(benefits.ciRider.baseReduction,0);
 assert.equal(benefits.accountValue,24000);
 assert.match(benefits.deathRule,/higher_of/);
 const archive=clientMarkdown(reportModel({...reopened,kind:'client',name:'TEST / SYNTHETIC Contact'},[],{}));
 assert.match(archive,/one GLA4 contract/);
 assert.match(archive,/GREAT CI Advantage Plus Rider S\$100,000/);
 assert.match(archive,/ILP account S\$24,000/);
});
test('edit updates the same policy and unknown charges remain unknown',()=>{
 const first=validatePolicy(input,person,advisoryRules());
 const edited=validatePolicy({...first,ciRider:{...first.ciRider,sumAssured:120000}}, {...person,policies:[first]},advisoryRules());
 assert.equal(edited.id,first.id);
 assert.equal(coverageEntries([edited],'ci')[0].amount,120000);
 assert.match(gla4BenefitView(edited).charges,/not calculated/);
});
test('invalid linked records do not enter the vault',()=>{
 assert.throws(()=>validatePolicy({...input,ciRider:{name:'Other Rider',sumAssured:1}},person,advisoryRules()),/supported/);
 assert.throws(()=>validatePolicy({...input,investmentAccount:{currentValue:100}},person,advisoryRules()),/date and source/);
 assert.throws(()=>validatePolicy({...input,ciRider:{name:'GREAT CI Advantage Rider',sumAssured:-1}},person,advisoryRules()),/nonnegative/);
});
test('commission scenario requires explicit rate and never becomes recognised or paid',()=>{
 assert.equal(referenceCommissionForecast({fyp:6000}).status,'unavailable');
 assert.deepEqual(referenceCommissionForecast({fyp:6000,referenceRatePercent:20}),{status:'reference_scenario',fyp:6000,rate:20,amount:1200});
 assert.throws(()=>referenceCommissionForecast({fyp:6000,referenceRatePercent:120}),/0–100/);
});
test('GWA4 Choice 10 saves one account and keeps top-ups separate from value',()=>{
 const row=validatePolicy({id:'synthetic-gwa4',category:'investment',productModel:'gwa4',productName:'GREAT Wealth Advantage 4',insurer:'Great Eastern',status:'active',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:250,planChoice:'Choice 10',topUpsPaid:1000,withdrawals:200,investmentAccount:{currentValue:12345,asOf:'2026-10-01',source:'TEST / SYNTHETIC statement'}},person,advisoryRules());
 const reopened=JSON.parse(JSON.stringify({...person,policies:[row]}));
 assert.equal(reopened.policies.length,1);
 assert.equal(advisorySnapshot(reopened,advisoryRules()).annualPremiumTotal,3000);
 assert.deepEqual([row.investmentAccount.currentValue,row.topUpsPaid,row.withdrawals],[12345,1000,200]);
 assert.match(gwa4BenefitView(row).deathRule,/higher_of/);
 const archive=clientMarkdown(reportModel({...reopened,kind:'client',name:'TEST / SYNTHETIC Contact'},[],{}));
 assert.match(archive,/Choice 10 · one GWA4 ILP account S\$12,345/);
 assert.doesNotMatch(archive,/commission|earnings|reference rate/i);
 assert.throws(()=>validatePolicy({...row,planChoice:'Choice 20'},person,advisoryRules()),/supported/);
 assert.throws(()=>validatePolicy({...row,investmentAccount:{currentValue:100}},person,advisoryRules()),/date and source/);
});
test('PA rider attachment is edition-specific and never creates a second premium',()=>{
 const base={id:'synthetic-pa',category:'accident',productModel:'gpa',productName:'GREAT Protector Active',insurer:'Great Eastern',status:'active',premiumType:'regular',premiumFrequency:'annual',premiumAmount:300,sumAssured:100000,paEditionDate:'2025-08-26',paEligibilitySource:'TEST / SYNTHETIC issued terms p. 4',paEligibilityConfirmed:true,paRiders:['GREAT Protector Active Lifestyle Rider','GREAT Protector Active Recovery Cash Rider']};
 const policy=validatePolicy(base,person,advisoryRules());
 assert.equal(policy.paRiders.length,2);
 assert.equal(advisorySnapshot({...person,policies:[policy]},advisoryRules()).annualPremiumTotal,300);
 assert.equal(coverageEntries([policy],'accident').length,1);
 assert.throws(()=>validatePolicy({...base,paEditionDate:'2025-09-22'},person,advisoryRules()),/prohibits/);
 assert.throws(()=>validatePolicy({...base,paEligibilityConfirmed:false},person,advisoryRules()),/Confirm/);
 assert.throws(()=>validatePolicy({...base,paRiders:[base.paRiders[0],base.paRiders[0]]},person,advisoryRules()),/at most one/);
});

test('riders on any policy count toward the cover they pay',async()=>{
 const {validateRiders,coverageEntries,canonicalProductName}=await import('./composite-policy.mjs');
 const riders=validateRiders([{name:'GREAT CI Advantage Plus Rider',covers:'ci_eci',sumAssured:'50000'},{name:'Accident Care Plus II Rider',covers:'accident',sumAssured:'100000',premium:'9.15'},{name:'',sumAssured:''}]);
 assert.equal(riders.length,2);assert.equal(riders[1].premium,9.15);
 assert.throws(()=>validateRiders([{name:'X',covers:'nope',sumAssured:1}]),/Choose what X covers/);
 const policy={id:'p1',status:'active',category:'death',insurer:'Great Eastern',productName:'GREAT Life Advantage 4',sumAssured:100000,riders};
 assert.deepEqual(coverageEntries([policy],'ci').map(r=>r.amount),[50000]);
 assert.deepEqual(coverageEntries([policy],'eci').map(r=>r.amount),[50000]);
 assert.deepEqual(coverageEntries([policy],'accident').map(r=>r.amount),[100000]);
 assert.deepEqual(coverageEntries([policy],'death').map(r=>r.component),['base']); // accidental death is not Death cover
 assert.equal(canonicalProductName(' Great  Life Advantage 4 '),'GREAT Life Advantage 4');
});

test('hospital income is a per-day benefit, never added to a sum assured',async()=>{
 const {validateRiders,coverageEntries,hospitalIncomeEntries}=await import('./composite-policy.mjs');
 const riders=validateRiders([{name:'Synthetic Hospital Income Rider',covers:'hospital_income',sumAssured:'200'}]);
 const life={id:'p1',status:'active',category:'death',productName:'Synthetic Life',sumAssured:100000,riders};
 const shield={id:'p2',status:'active',category:'hospital',productName:'Synthetic Shield',detailFacts:{hospitalClass:'Private',dailyIncome:100}};
 assert.deepEqual(hospitalIncomeEntries([life,shield]).map(r=>r.perDay).sort(),[100,200]);
 for(const c of ['death','ci','eci','accident','hospital'])assert.ok(!coverageEntries([life],c).some(r=>r.component==='rider'));
});
