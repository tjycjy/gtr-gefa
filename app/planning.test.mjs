import test from 'node:test';
import assert from 'node:assert/strict';
import {compound,timeValue,roi,residentTax,cpf,salary,retirement,goalSavings,premiumFinancing,financialSnapshot} from './planning.mjs';

test('compound interest handles zero rate, deposits and negative return',()=>{
 assert.equal(compound({principal:1000,monthly:100,years:1,rate:0}).value,2200);
 assert.equal(compound({principal:1000,monthly:0,years:1,rate:-12}).value<1000,true);
 assert.throws(()=>compound({principal:0,monthly:0,years:-1}),/Years/);
});
test('time value handles future, present, payment and zero-rate cases',()=>{
 assert.equal(timeValue({present:1000,payment:100,periods:12,rate:0}).value,2200);
 assert.equal(timeValue({present:1200,periods:12,rate:0,mode:'payment'}).value,100);
 assert.equal(timeValue({present:1200,periods:12,rate:0,mode:'present'}).value,1200);
});
test('ROI reports total and annualised outcomes',()=>{
 assert.deepEqual(roi({initial:100,final:121,years:2}),{profit:21,totalPercent:21,annualizedPercent:10});
});
test('IRAS resident tax bands from YA 2024 calculate chargeable income',()=>{
 assert.equal(residentTax({chargeableIncome:20000}).tax,0);
 assert.equal(residentTax({chargeableIncome:80000}).tax,3350);
 assert.equal(residentTax({chargeableIncome:120000}).tax,7950);
 assert.equal(residentTax({chargeableIncome:500000}).tax,84150);
});
test('CPF 2026 ordinary wage rates, ceiling, rounding and allocation',()=>{
 const young=cpf({monthlyWage:5000,age:35});
 assert.deepEqual([young.employee,young.employer,young.total],[1000,850,1850]);
 assert.equal(young.allocation.medisave,399.97);
 assert.deepEqual([cpf({monthlyWage:10000,age:35}).employee,cpf({monthlyWage:10000,age:35}).employer],[1600,1360]);
 assert.deepEqual([cpf({monthlyWage:600,age:35}).employee,cpf({monthlyWage:600,age:35}).total],[60,162]);
 assert.deepEqual([cpf({monthlyWage:600,age:61}).employee,cpf({monthlyWage:600,age:61}).total],[37,113]);
 assert.equal(cpf({monthlyWage:50,age:35}).total,0);
 assert.equal(cpf({monthlyWage:5000,age:57}).allocation.retirementOrOrdinary>0,true);
 assert.equal(cpf({monthlyWage:5000,age:57,raAtFrs:'yes'}).allocation.retirementOrOrdinary,undefined);
 assert.throws(()=>cpf({monthlyWage:5000,age:35,residency:'pr1'}),/Only Singapore/);
 assert.throws(()=>cpf({monthlyWage:5000,age:35,additionalWages:1000}),/Additional wage/);
});
test('salary reconciles gross, employee CPF and employer cost',()=>{
 const result=salary({grossMonthly:5000,age:35});
 assert.deepEqual([result.netBeforeTax,result.employerCost],[4000,5850]);
});
test('retirement series detects shortfall at month-end and fee-sensitive outcomes',()=>{
 const result=retirement({currentAge:65,retirementAge:65,lifeExpectancy:66,capital:1200,monthlySaving:0,monthlySpending:100,returnPercent:0,inflationPercent:0});
 assert.equal(result.endBalance,0);
 assert.equal(result.depletionAge,null);
 const short=retirement({currentAge:65,retirementAge:65,lifeExpectancy:67,capital:1200,monthlySaving:0,monthlySpending:100,returnPercent:0,inflationPercent:0});
 assert.equal(short.depletionAge,66.08);
 assert.equal(short.shortfall,1200);
});
test('goal savings solves monthly deposit and premium downside exposes risk',()=>{
 assert.equal(goalSavings({target:1200,startingCapital:0,years:1,rate:0}).monthlyRequired,100);
 assert.throws(()=>goalSavings({target:1200,years:0.001}),/Years/);
 const premium=premiumFinancing({capital:10000,annualPremium:1000,years:10,returnPercent:4,downsidePercent:-10});
 assert.equal(premium.downside.shortfallYear!==null,true);
 assert.equal(premium.base.endBalance>premium.downside.endBalance,true);
});

test('premium financing separates investment, cash premiums, financed premiums, loan interest and downside',()=>{
 const result=premiumFinancing({capital:10000,annualPremium:1000,years:2,returnPercent:0,downsidePercent:-10,loanPrincipal:2000,loanRatePercent:10,financedPremiumPercent:50,annualLoanRepayment:600});
 // Independent two-year ledger: debt 2000→2100→2210; invested cash 10000→8900→7800.
 assert.equal(result.base.endBalance,7800);assert.equal(result.base.endDebt,2210);assert.equal(result.base.netEquity,5590);
 assert.equal(result.base.interestAccrued,410);assert.equal(result.base.cashPremiumTotal,1000);assert.equal(result.base.financedPremiumTotal,1000);assert.equal(result.base.loanRepaymentTotal,1200);
 assert.equal(result.downside.endBalance,6010);assert.equal(result.downside.netEquity,3800);
 assert.deepEqual(result.base.debtSeries,[2000,2100,2210]);
 assert.throws(()=>premiumFinancing({capital:10000,annualPremium:1000,years:2,financedPremiumPercent:101}),/between 0 and 100/);
 assert.throws(()=>premiumFinancing({capital:10000,annualPremium:1000,years:2,loanPrincipal:-1}),/between 0 and/);
});
test('shared financial snapshot preserves unknown, undisclosed and genuine zero',()=>{
 const result=financialSnapshot({annualIncome:{state:'known',value:0},monthlyExpenses:{state:'declined',value:null},assets:{state:'known',value:10000},liabilities:{state:'known',value:2500}});
 assert.equal(result.annualIncome,0);
 assert.equal(result.monthlySurplus,null);
 assert.equal(result.netWorth,7500);
});
test('blank calculator inputs are rejected rather than silently treated as zero',()=>{
 assert.throws(()=>roi({initial:'',final:120,years:1}),/Initial amount/);
 assert.throws(()=>residentTax({chargeableIncome:''}),/Chargeable income/);
 assert.throws(()=>cpf({monthlyWage:'',age:35}),/Monthly ordinary wages/);
 assert.throws(()=>premiumFinancing({capital:'',annualPremium:100,years:2}),/Invested capital/);
});
