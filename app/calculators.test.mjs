import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlan,calculatorPrefill} from './calculators.mjs';
import {validateRecord} from './core.mjs';

test('saved scenario is client linked, versioned and recomputed by the tested engine',()=>{
 const inputs={principal:'10000',monthly:'300',years:'10',rate:'4',fee:'0.5'};
 const plan=createPlan({clientId:'client-1',tool:'compound',inputs,labelText:'Education base',id:'plan-1',now:'2026-10-08T10:00:00Z'});
 assert.equal(validateRecord(plan),plan);
 assert.equal(plan.result.value,plan.result.series.at(-1));
 assert.equal(plan.schemaVersion,1);
 inputs.principal='999999';
 assert.equal(plan.inputs.principal,'10000');
 assert.equal(plan.adviserReviewRequired,true);
});

test('invalid or unlinked scenarios are rejected before vault storage',()=>{
 assert.throws(()=>createPlan({clientId:'',tool:'compound',inputs:{}}),/Choose a saved client/);
 assert.throws(()=>createPlan({clientId:'client-1',tool:'fake',inputs:{}}),/Choose a saved client/);
 assert.throws(()=>createPlan({clientId:'client-1',tool:'retirement',inputs:{currentAge:65,retirementAge:55}}),/Retirement age/);
 assert.throws(()=>validateRecord({id:'plan-1',kind:'plan',schemaVersion:2,clientId:'client-1',tool:'compound',inputs:{},result:{}}),/supported schema/);
});

test('calculator prefill uses compatible recorded facts and never mistakes gross income for chargeable tax income',()=>{
 const known=value=>({state:'known',value}),person={kind:'client',birthday:'1990-10-13',employmentType:'Employee',annualIncome:known(120000),ordinaryMonthlyWage:known(7000),grossMonthlySalary:known(8500),savings:known(20000),investments:known(50000),investmentCost:known(40000),chargeableIncome:known(80000),goalTarget:known(100000)};
 assert.deepEqual(calculatorPrefill('roi',person,'2026-10-12'),{initial:40000,final:50000});
 assert.deepEqual(calculatorPrefill('cpf',person,'2026-10-12'),{monthlyWage:7000,age:35});
 assert.deepEqual(calculatorPrefill('salary',person,'2026-10-12'),{grossMonthly:8500,age:35});
 assert.deepEqual(calculatorPrefill('cpf',{...person,ordinaryMonthlyWage:undefined},'2026-10-12'),{age:35});
 assert.deepEqual(calculatorPrefill('goal',person,'2026-10-12'),{target:100000,startingCapital:20000});
 assert.deepEqual(calculatorPrefill('tax',{...person,chargeableIncome:undefined},'2026-10-12'),{});
 assert.deepEqual(calculatorPrefill('tax',person,'2026-10-12'),{chargeableIncome:80000});
 assert.deepEqual(calculatorPrefill('premium',{...person,policies:[]},'2026-10-12'),{capital:50000});
});
