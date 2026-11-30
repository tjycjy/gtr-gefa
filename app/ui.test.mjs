import test from 'node:test';
import assert from 'node:assert/strict';
import {affixFor} from './ui-enhance.mjs';
import {tabFor,WORKSPACE_TABS} from './workspace-tabs.mjs';

const input=(label,extra={})=>({type:'number',dataset:{},name:'',closest:()=>null,getAttribute:k=>k==='aria-label'?label:null,...extra});
test('money fields get S$, rates get %, ages and counts get nothing',()=>{
 for(const label of ['Annual income amount','Monthly expenses amount','Investment cost basis (S$)','Starting capital','Annual premium','Sum assured','Opening loan balance'])assert.deepEqual(affixFor(input(label)),{prefix:'S$'},label);
 for(const label of ['Annual growth %','Annual loan interest %','Inflation %','Annual fee %','Premium financed %'])assert.deepEqual(affixFor(input(label)),{suffix:'%'},label);
 for(const label of ['Current age','Years','Number of dependants','Death planning multiplier','Months','Years of support','Remaining installments'])assert.equal(affixFor(input(label)),null,label);
 assert.equal(affixFor(input('Annual income amount',{type:'text'})),null);
 assert.equal(affixFor(input('Annual income amount',{dataset:{affix:'none'}})),null);
});

const section=(heading,{id='',match=''}={})=>({id,matches:sel=>match!==''&&sel.split(',').includes(match),querySelector:()=>heading?{textContent:heading}:null});
test('workspace sections land in the five approved workflow tabs',()=>{
 assert.deepEqual(WORKSPACE_TABS.map(([,label])=>label),['Overview','Fact-find','Financial plan','Calculators','Report']);
 assert.equal(tabFor(section('',{match:'#insurancePortfolio'})),'overview');
 assert.equal(tabFor(section('Wealth and goals')),'overview');
 assert.equal(tabFor(section('Financial life snapshot')),'factfind');
 assert.equal(tabFor(section('Assets and holdings')),'factfind');
 assert.equal(tabFor(section('Retirement and CPF planning')),'plan');
 assert.equal(tabFor(section('Individual financial plan')),'report');
 assert.equal(tabFor(section('Household',{id:'householdPanel'})),'plan');
 assert.equal(tabFor(section('Client report history')),'report');
 assert.equal(tabFor(section('Something new')),'overview');
});
