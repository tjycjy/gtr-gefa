import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardMetrics,financialDashboardMarkup} from './financial-dashboard.mjs';
const known=value=>({state:'known',value});

test('client dashboard recomputes from shared fact-find without treating missing as zero',()=>{
 const client={id:'client-1',kind:'client',name:'TEST / SYNTHETIC Client',annualIncome:known(120000),monthlyExpenses:known(5000),assets:known(250000),liabilities:known(50000),savings:known(30000),existingCover:known(100000),multipliers:{death:9,critical_illness:4,early_critical_illness:2}};
 const first=dashboardMetrics(client);
 assert.equal(first.monthlyIncome,10000);assert.equal(first.monthlySurplus,5000);assert.equal(first.potentialSavingsRatio,50);assert.equal(first.snapshot.netWorth,200000);assert.equal(first.cover.death.shortfall,980000);assert.equal(first.cover.criticalIllness.shortfall,null);
 const revised=dashboardMetrics({...client,annualIncome:known(180000),assets:known(300000)});
 assert.equal(revised.monthlySurplus,10000);assert.equal(revised.snapshot.netWorth,250000);assert.equal(revised.cover.death.shortfall,1520000);
});

test('dashboard keeps undisclosed and estimated facts distinct and escapes stored text',()=>{
 const person={id:'client-2',kind:'client',name:'TEST / SYNTHETIC Client',annualIncome:{state:'declined',value:null},existingCover:known(0),savings:{state:'estimated',value:5000},family:'<img src=x onerror=alert(1)>',privateNotes:'SECRET ADVISER NOTE',expectedCommission:9999};
 const html=financialDashboardMarkup(person,[]);
 assert.match(html,/Undisclosed/);assert.match(html,/S\$5,000 · estimate/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img|SECRET ADVISER NOTE|9,999/);
});

test('saved retirement scenario is scoped to selected client and labelled hypothetical',()=>{
 const person={id:'client-3',kind:'client',name:'TEST / SYNTHETIC Client'};
 const plans=[{kind:'plan',tool:'retirement',clientId:'someone-else',label:'Other client secret',createdAt:'2026-10-08',result:{series:[{age:65,balance:1},{age:90,balance:2}]}},{kind:'plan',tool:'retirement',clientId:person.id,label:'TEST / SYNTHETIC plan',createdAt:'2026-10-08',result:{capitalAtRetirement:100000,endBalance:25000,depletionAge:null,series:[{age:65,balance:100000},{age:90,balance:25000}]}}];
 const html=financialDashboardMarkup(person,plans);
 assert.match(html,/TEST \/ SYNTHETIC plan/);assert.match(html,/hypothetical/);assert.match(html,/financial-scenario-chart/);assert.doesNotMatch(html,/Other client secret/);
});

test('cash-flow and CPF charts use disclosed facts and otherwise show a missing-data state',()=>{
 const base={id:'client-4',kind:'client',name:'TEST / SYNTHETIC Client',annualIncome:known(120000),monthlyExpenses:known(4500),cpfOa:known(20000),cpfSa:known(10000),cpfMa:known(5000)};
 const populated=financialDashboardMarkup(base);
 assert.match(populated,/Monthly cash flow/);
 assert.match(populated,/S\$10,000/);
 assert.match(populated,/financial-allocation-ring/);
 assert.match(populated,/S\$35,000/);
 const incomplete=financialDashboardMarkup({...base,monthlyExpenses:{state:'not_collected',value:null},cpfMa:{state:'declined',value:null}});
 assert.match(incomplete,/Record income and expenses/);
 assert.match(incomplete,/Record all three CPF balances/);
 assert.doesNotMatch(incomplete,/financial-allocation-ring/);
});

test('financial dashboard separates recurring premiums from expenses and includes dated single payments',()=>{
 const person={id:'client-5',kind:'client',annualIncome:known(120000),monthlyExpenses:known(4000),policies:[
  {id:'regular',status:'active',premiumType:'regular',premiumAmount:100,premiumFrequency:'monthly',firstPaymentDate:'2026-01-01'},
  {id:'single',status:'active',premiumType:'single',premiumAmount:5000,paymentDate:'2026-12-01'}]};
 const metrics=dashboardMetrics(person);
 assert.equal(metrics.monthlyExpenses,4000);
 assert.equal(metrics.monthlySurplus,6000);
 assert.equal(metrics.premiums.monthlyEquivalent,100);
 assert.equal(metrics.premiums.annualized,1200);
 const html=financialDashboardMarkup(person);
 assert.match(html,/Recurring policy premiums \/ month/);
 assert.match(html,/Shown separately; may already be included in expenses/);
 assert.match(html,/Includes dated single payments/);
});

test('structured active cover fills missing legacy coverage without adding accelerated CI to death',()=>{
 const person={id:'client-6',kind:'client',annualIncome:known(100000),policies:[
  {id:'death',category:'death',status:'active',sumAssured:100000,premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01'},
  {id:'ci',category:'ci',status:'active',sumAssured:50000,detailFacts:{benefitType:'Accelerated'},premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01'}]};
 const metrics=dashboardMetrics(person);
 assert.equal(metrics.coverFacts.death.value,100000);
 assert.equal(metrics.coverFacts.criticalIllness.value,50000);
 assert.equal(metrics.cover.death.shortfall,800000);
 const html=financialDashboardMarkup(person);
 assert.match(html,/Death cover<\/small><strong>S\$100,000/);
 assert.match(html,/Critical illness cover<\/small><strong>S\$50,000/);
});
test('active policy cover wins over a separate manual coverage estimate',()=>{
 const person={id:'client-policy-source',kind:'client',annualIncome:known(100000),existingCover:known(900000),policies:[{id:'death-policy',category:'death',status:'active',sumAssured:150000,premiumType:'single',premiumAmount:0,paymentDate:'2026-12-01'}]};
 const metrics=dashboardMetrics(person);
 assert.equal(metrics.coverFacts.death.value,150000);
 assert.equal(metrics.cover.death.shortfall,750000);
 assert.match(financialDashboardMarkup(person),/Death cover<\/small><strong>S\$150,000/);
});
