import test from 'node:test';
import assert from 'node:assert/strict';
import {policyIssues,recordIssues} from './record-checks.mjs';

const gla=(extra={})=>({id:'g',status:'active',category:'death',productModel:'gla4',productName:'GREAT Life Advantage 4',sumAssured:100000,premiumAmount:2400,premiumFrequency:'annual',startDate:'2026-01-15',...extra});
test('flags a CI rider entered twice and a rider larger than its base',()=>{
 const twice=policyIssues(gla({ciRider:{name:'GREAT CI Advantage Plus Rider',sumAssured:50000},riders:[{name:'GREAT CI Advantage Plus Rider',covers:'ci_eci',sumAssured:50000}]}));
 assert.equal(twice.length,1);assert.match(twice[0].message,/entered twice/);
 assert.equal(policyIssues(gla({ciRider:{name:'GREAT CI Advantage Plus Rider',sumAssured:50000},riders:[{name:'GREAT CI Advantage Rider',covers:'ci',sumAssured:50000}]})).length,0,'different CI riders with the same amount are not a duplicate');
 const big=policyIssues(gla({ciRider:{name:'GREAT CI Advantage Rider',sumAssured:800000}}));
 assert.equal(big.length,1);assert.match(big[0].message,/S\$800,000, more than the S\$100,000 base/);
 assert.equal(policyIssues(gla({ciRider:{name:'GREAT CI Advantage Rider',sumAssured:80000},riders:[{name:'Accident Care Plus II Rider',covers:'accident',sumAssured:100000}]})).length,0);
});
test('flags an annual Shield premium keyed as monthly, expenses of 0, high premium load and missing facts',()=>{
 assert.match(policyIssues({id:'h',status:'active',category:'hospital',productName:'Synthetic Shield',startDate:'2026-01-15',premiumAmount:792.24,premiumFrequency:'monthly'})[0].fix,/Annual/);
 assert.equal(policyIssues({id:'h',status:'active',category:'hospital',productName:'Synthetic Shield',startDate:'2026-01-15',premiumAmount:45,premiumFrequency:'monthly'}).length,0);
 const p={kind:'client',birthday:'1990-01-01',annualIncome:{value:12000,state:'known'},monthlyExpenses:{value:0,state:'known'},policies:[gla({premiumAmount:3000})]};
 const msgs=recordIssues(p,'2026-10-27').map(i=>i.message).join('\n');
 assert.match(msgs,/expenses are recorded as S\$0/);assert.match(msgs,/25% of the S\$12,000 income/);assert.doesNotMatch(msgs,/Birthday/);
 assert.match(recordIssues({kind:'client',policies:[]},'2026-10-27').map(i=>i.message).join('\n'),/income is not recorded[\s\S]*Birthday is not recorded/);
});
test('flags a death plan with no TPD, a missing start date, missing occupation or expenses, and dependants not linked',()=>{
 const term={id:'t',status:'active',category:'death',productName:'Synthetic Term',sumAssured:1000000,premiumAmount:77,premiumFrequency:'monthly',startDate:'2018-03-01'};
 assert.match(policyIssues(term)[0].message,/TPD cover is not recorded/);
 assert.equal(policyIssues({...term,detailFacts:{tpdBenefit:0}}).length,0,'0 means the plan has no TPD');
 assert.equal(policyIssues({...term,detailFacts:{tpdBenefit:1000000}}).length,0);
 assert.equal(policyIssues(gla()).length,0,'GLA4 works out TPD from its own terms');
 const noStart=policyIssues({...term,detailFacts:{tpdBenefit:1000000},startDate:''});
 assert.equal(noStart.length,1);assert.match(noStart[0].message,/Start date is not recorded/);assert.ok(noStart[0].minor);
 assert.equal(policyIssues({...term,detailFacts:{tpdBenefit:1000000},startDate:'',soldBy:'other'}).length,0,'a plan the client already had is not asked for a start date');
 const base={kind:'client',id:'c',birthday:'1960-01-01',occupation:'Retired',annualIncome:{value:60000,state:'known'},monthlyExpenses:{value:4000,state:'known'},policies:[]};
 assert.equal(recordIssues(base,'2026-10-28').length,0);
 const msgs=p=>recordIssues(p,'2026-10-28',records).map(i=>i.message).join('\n');let records=[];
 assert.match(msgs({...base,occupation:'',monthlyExpenses:{state:'not_collected',value:null}}),/expenses are not recorded[\s\S]*Occupation is not recorded/);
 assert.doesNotMatch(msgs({...base,monthlyExpenses:{state:'declined',value:null}}),/expenses/,'a client who declined is not asked again');
 records=[{kind:'form',category:'household',members:[{personId:'c',role:'self'},{personId:'f',role:'child',financialDependant:false}]}];
 assert.match(msgs({...base,dependantCount:2}),/2 dependants are recorded in the fact-find, but no financial dependants are linked/);
 records[0].members.push({personId:'k',role:'child',financialDependant:true},{personId:'k2',role:'child',financialDependant:true});
 assert.doesNotMatch(msgs({...base,dependantCount:2}),/dependant/);
 assert.match(msgs({...base,dependantCount:0}),/0 dependants are recorded in the fact-find, but 2 financial dependants are linked/);
 records=[];assert.doesNotMatch(msgs({...base,dependantCount:0}),/dependant/,'no family and none recorded is consistent');
});
