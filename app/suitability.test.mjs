import test from 'node:test';
import assert from 'node:assert/strict';
import {suitabilityChecklist,createSuitabilityReview,proposalEffect,createSolutionProposal,clientSafeProposal} from './suitability.mjs';

const k=v=>({state:'known',value:v});
const premium={premiumType:'regular',premiumFrequency:'annual',premiumAmount:1200,firstPaymentDate:'2025-01-15',premiumDueDate:'2027-01-15'};
const person=(extra={})=>({id:'s',kind:'client',name:'TEST / SYNTHETIC Suit',birthday:'1986-03-14',occupation:'Engineer',smokingStatus:'non_smoker',residency:'citizen',annualIncome:k(120000),monthlyExpenses:k(3000),assets:k(400000),liabilities:k(100000),dependantCount:2,riskProfile:'Balanced',retirementPlan:{currentAge:40},policies:[{id:'t',status:'active',category:'death',sumAssured:300000,...premium}],multipliers:{death:9,critical_illness:4,early_critical_illness:2},...extra});

test('checklist distinguishes recorded, declined and missing fact-find items',()=>{
 const full=suitabilityChecklist(person());assert.equal(full.complete,true);assert.equal(full.recorded,full.total);
 const gaps=suitabilityChecklist(person({smokingStatus:'',annualIncome:{state:'declined',value:null}}));
 assert.equal(gaps.items.find(i=>i.key==='smoking').status,'missing');assert.equal(gaps.items.find(i=>i.key==='income').status,'declined');assert.equal(gaps.complete,false);
});

test('a review with missing facts requires confirming the client was informed; gaps are frozen',()=>{
 const p=person({riskProfile:'Not assessed'});
 assert.throws(()=>createSuitabilityReview({person:p,input:{priorities:['protection'],premiumBudgetMonthly:500}}),/client was told/);
 const r=createSuitabilityReview({person:p,input:{priorities:['protection','retirement'],premiumBudgetMonthly:500,clientInformed:true,adviserNotes:'PRIVATE NOTE'},id:'rv',now:'2026-10-14T00:00:00Z'});
 assert.equal(r.tool,'suitability-review');assert.equal(r.result.gaps.death,1080000-300000);
 assert.equal(r.result.affordability.existingMonthly,100);
 assert.throws(()=>createSuitabilityReview({person:p,input:{priorities:[],premiumBudgetMonthly:500,clientInformed:true}}),/priority/);
});

test('proposal effect reduces only the addressed gap and flags budget and premium load; it never chooses a product',()=>{
 const p=person();const r=createSuitabilityReview({person:p,input:{priorities:['protection','critical_illness'],premiumBudgetMonthly:400},id:'rv'});
 const e=proposalEffect(r,[{title:'Term top-up',need:'death',benefitAmount:500000,premiumMonthly:80},{title:'CI plan',need:'ci',benefitAmount:200000,premiumMonthly:300}]);
 assert.equal(e.gapsAfter.death,780000-500000);
 // CI cover was never recorded, so the CI gap stays unknown rather than being treated as zero.
 assert.equal(e.gapsBefore.ci,null);assert.equal(e.gapsAfter.ci,null);
 assert.equal(e.totalMonthly,100+80+300);assert.equal(e.withinBudget,false);assert.match(e.flags[0],/exceed the client's budget/);
 assert.deepEqual(e.unaddressedPriorities,[]);
 const one=proposalEffect(r,[{title:'Term',need:'death',benefitAmount:100000,premiumMonthly:20}]);assert.deepEqual(one.unaddressedPriorities,['critical_illness']);
});

test('approval requires explicit suitability confirmation, and a rationale above the review threshold',()=>{
 const p=person();const r=createSuitabilityReview({person:p,input:{priorities:['protection'],premiumBudgetMonthly:9000},id:'rv'});
 const draft=createSolutionProposal({person:p,review:r,options:[{title:'Term',need:'death',benefitAmount:500000,premiumMonthly:80}]});
 assert.equal(draft.result.status,'draft');assert.equal(clientSafeProposal(draft),null);
 assert.throws(()=>createSolutionProposal({person:p,review:r,options:[{title:'Term',need:'death',premiumMonthly:80}],approve:true}),/Confirm/);
 assert.throws(()=>createSolutionProposal({person:p,review:r,options:[{title:'Big',need:'death',premiumMonthly:6000}],approve:true,approval:{suitabilityConfirmed:true}}),/rationale/);
 const ok=createSolutionProposal({person:p,review:r,options:[{title:'Term',need:'death',benefitAmount:500000,premiumMonthly:80,rationale:'Closes most of the gap within budget'}],approve:true,approval:{suitabilityConfirmed:true}});
 assert.equal(ok.result.status,'adviser_approved');
 const safe=clientSafeProposal(ok);assert.equal(safe.options[0].title,'Term');assert.doesNotMatch(JSON.stringify(safe),/PRIVATE|approvalRationale|commission/);
 assert.throws(()=>createSolutionProposal({person:{...p,id:'other'},review:r,options:[{title:'x',need:'death',premiumMonthly:1}]}),/this client/);
});

test('O2: ILP account values on policies plus an investments fact raise a non-blocking double-entry check',()=>{
 const p=person({investments:k(100000),policies:[{id:'g',status:'active',category:'investment',productModel:'gwa4',investmentAccount:{currentValue:80000},...premium}]});
 const c=suitabilityChecklist(p);const check=c.items.find(i=>i.key==='ilpDoubleCount');
 assert.equal(check.status,'check');assert.match(check.detail,/S\$80,000/);assert.equal(c.complete,true);
});
