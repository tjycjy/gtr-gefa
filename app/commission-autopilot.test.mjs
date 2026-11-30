import test from 'node:test';
import assert from 'node:assert/strict';
import {findProduct,findTerm,autopilotPlan,applyPlan,statementCheck} from './commission-autopilot.mjs';
import {COMMISSION_SETUP_ID,rateFor} from './commission-schedule.mjs';
import {GE_RECONCILIATION_PREFIX} from './ge-reconciliation.mjs';

const SRC={source:'Product List (GEFA) - Updated Product Listing as at 13 Nov 2026',sourceDate:'2026-11-13'};
const ITEMS=[
 {product:'GREAT Term 2',table:'A',status:'current',aliases:['GT2'],throughout:false,single:false,page:'p4',notes:'',terms:[{term:'25 years or more',termYears:25,rates:[55,25,5,5,5,5],deferred:2.5},{term:'20 years',termYears:20,rates:[44,16,5,5,5,5],deferred:2.5}]},
 {product:'GREAT Life Advantage 4',table:'A',status:'current',aliases:['GLA4'],throughout:false,single:false,page:'p2',notes:'',terms:[{term:'Full pay',termYears:null,rates:[48,23,15,5,5,5],deferred:2.8}]},
 {product:'GREAT Life Advantage 4 Plus',table:'A',status:'current',aliases:[],throughout:false,single:false,page:'p2',notes:'',terms:[{term:'Full pay',termYears:null,rates:[48,23,15,5,5,5],deferred:2.8}]},
 {product:'PA Supreme',table:'GI',status:'current',aliases:[],terms:[{term:'Each policy',rates:[35,null,null,null,null,null]}]}];
const person=(id,policies)=>({id,kind:'client',name:'Client '+id,policies});

test('product and term matching',()=>{
 assert.equal(findProduct('GREAT Term 2',ITEMS).product,'GREAT Term 2');
 assert.equal(findProduct('gt2',ITEMS).product,'GREAT Term 2');
 assert.equal(findProduct('GREAT Life Advantage 4 Plus (GLA4P)',ITEMS).product,'GREAT Life Advantage 4 Plus','longest listed name wins');
 assert.equal(findProduct('PA Supreme',ITEMS),null,'GI is not a life schedule');
 assert.equal(findTerm(ITEMS[0],{termYears:20}).row.termYears,20);
 assert.equal(findTerm(ITEMS[0],{termYears:30}).row.termYears,25);
 assert.equal(findTerm(ITEMS[0],{}).reason,'premium term needed');
 assert.equal(findTerm(ITEMS[1],{}).row.term,'Full pay');
});

test('policies I sold get GEFA-rated forecast cases; others and incomplete ones are explained',()=>{
 const records=[person('a',[{id:'p1',productName:'GREAT Term 2',insurer:'Great Eastern',premiumType:'limited',paymentTermYears:20,premiumFrequency:'monthly',premiumAmount:250,startDate:'2026-03-05',policyReference:'0123456789'},
   {id:'p2',productName:'GREAT Term 2',insurer:'Great Eastern',premiumType:'limited',premiumAmount:100,startDate:'2026-01-01'},
   {id:'p3',productName:'My Protector',insurer:'Great Eastern',soldBy:'other',premiumAmount:50,startDate:'2020-01-01'},
   {id:'p4',productName:'Shield',insurer:'AIA',premiumAmount:300,startDate:'2024-01-01'},
   {id:'p5',productName:'GREAT Life Advantage 4',insurer:'Great Eastern',premiumType:'regular',premiumFrequency:'annual',premiumAmount:3000,startDate:'2025-06-01'}])];
 const {ready,needs}=autopilotPlan(records,ITEMS);
 assert.deepEqual(ready.map(p=>p.policy.id),['p1','p5']);
 assert.deepEqual(needs.map(p=>[p.policy.id,p.reason]),[['p2','add the premium term (years) on the policy']]);
 const {records:rows,added}=applyPlan(records,ready,SRC,'2026-11-16T00:00:00Z');
 assert.equal(rows[0].id,COMMISSION_SETUP_ID);assert.equal(added.length,2);
 const gt2=rows.find(r=>r.policyId==='p1'),schedule=rows[0].schedules.find(s=>s.id===gt2.scheduleId);
 assert.equal(gt2.forecastFrequency,'monthly');assert.equal(gt2.instalmentPremium,250);assert.equal(gt2.policyStartDate,'2026-03-05');assert.equal(gt2.premiumTermYears,20);
 assert.equal(schedule.channel,'GEFA');assert.equal(rateFor(schedule,1),44);assert.equal(rateFor(schedule,4),5);
 // Applying again finds nothing new and does not duplicate schedules.
 const again=autopilotPlan([...rows,...records],ITEMS);assert.equal(again.ready.length,0);
});

test('a case with a first-year guess from a statement is upgraded, keeping its collections',()=>{
 const guess={id:'s1',label:'GLA4 …6789 · first-year rate from GE statement',channel:'assumption',rates:[{fromYear:1,toYear:1,percent:47}]};
 const records=[{id:COMMISSION_SETUP_ID,kind:'form',category:'commission_setup',schedules:[guess],audit:[]},
  {id:'c1',kind:'production',clientId:'a',policyId:'p5',policyReference:'0001236789',scheduleId:'s1',collections:[{id:'x',dueDate:'2025-06-01',amount:3000}],caseStatus:'ACTIVE'},
  person('a',[{id:'p5',productName:'GREAT Life Advantage 4',insurer:'Great Eastern',premiumType:'regular',premiumAmount:3000,startDate:'2025-06-01'}])];
 const {ready}=autopilotPlan(records,ITEMS);assert.equal(ready[0].action,'upgrade');
 const {records:rows}=applyPlan(records,ready,SRC);const c=rows.find(r=>r.id==='c1');
 assert.notEqual(c.scheduleId,'s1');assert.equal(c.collections.length,1);assert.equal(rows[0].schedules.length,2,'the old guess is kept for history');
});

test('statement lines are checked against the GEFA rate for that policy year',()=>{
 const schedule={id:'g',label:'GREAT Term 2 · 20 years',channel:'GEFA',rates:[{fromYear:1,toYear:1,percent:44},{fromYear:2,toYear:2,percent:16}]};
 const records=[{id:COMMISSION_SETUP_ID,kind:'form',category:'commission_setup',schedules:[schedule],audit:[]},
  {id:'c',kind:'production',clientId:'a',policyReference:'0123456789',policyStartDate:'2026-03-05',scheduleId:'g'},
  {id:GE_RECONCILIATION_PREFIX+'2026-04',kind:'form',category:'ge_reconciliation',period:'2026-04',statement:{lines:[
   {policy:'0123456789',plan:'X',premium:250,rate:44,commission:110,txDate:'2026-04-05',firstYear:true},
   {policy:'0123456789',plan:'X',premium:250,rate:40,commission:100,txDate:'2026-04-20',firstYear:true}]}}];
 const rows=statementCheck(records,ITEMS);
 assert.equal(rows.length,2);assert.equal(rows[0].flag,true);assert.equal(rows[0].gap,10);assert.equal(rows[1].flag,false);
});

test('PayAssure spelling, CPF funding row, and government schemes (21 Nov 2026)',()=>{
 const items=[...ITEMS,
  {product:'PayAssure Policy',table:'A',status:'current',aliases:[],terms:[{term:'25 years or more',termYears:25,rates:[50,25,5,5,5,5]}]},
  {product:'PayAssure Rider',table:'A',status:'current',aliases:[],terms:[{term:'25 years or more',termYears:25,rates:[50,25,5,5,5,5]}]},
  {product:'GREAT Invest Advantage (Cash/SRS)',table:'A',status:'current',aliases:[],terms:[{term:'Cash/SRS',termYears:null,rates:[2,null,null,null,null,null]},{term:'CPFIS',termYears:null,rates:[0,null,null,null,null,null]}]}];
 for(const n of ['Pay Assure','PayAssure','GREAT PayAssure'])assert.equal(findProduct(n,items).product,'PayAssure Policy',n);
 assert.equal(findProduct('PayAssure Rider',items).product,'PayAssure Rider');
 const gia=findProduct('GREAT Invest Advantage (CPF)',items);
 assert.equal(findTerm(gia,{productName:'GREAT Invest Advantage (CPF)'}).row.term,'CPFIS');
 assert.equal(findTerm(gia,{}).row,null,'no funding source named: still asks');
 const records=[person('t',[{id:'d',productName:'Dependants Protection Scheme (DPS)',insurer:'Great Eastern',premiumType:'regular',premiumAmount:30,startDate:'2020-01-01'}])];
 const {ready,needs}=autopilotPlan(records,items);
 assert.equal(ready.length+needs.length,0,'DPS pays no adviser commission: not listed at all');
});

test('a rider line on the same policy is not checked against the base plan rate',()=>{
 const schedule={id:'g',label:'GREAT Life Advantage 4',channel:'GEFA',rates:[{fromYear:1,toYear:1,percent:48}]};
 const records=[{id:COMMISSION_SETUP_ID,kind:'form',category:'commission_setup',schedules:[schedule],audit:[]},
  {id:'c',kind:'production',clientId:'a',policyReference:'0123456789',policyStartDate:'2026-03-05',scheduleId:'g',productName:'GREAT Life Advantage 4'},
  {id:GE_RECONCILIATION_PREFIX+'2026-04',kind:'form',category:'ge_reconciliation',period:'2026-04',statement:{lines:[
   {section:'life',policy:'0123456789',plan:'10040-FA',premium:500,rate:48,commission:240,txDate:'2026-04-05',firstYear:true},
   {section:'rider',policy:'0123456789',plan:'ACCPII A1000',premium:60,rate:25,commission:15,txDate:'2026-04-05',firstYear:true}]}}];
 const rows=statementCheck(records,ITEMS);
 assert.equal(rows.length,1,'the rider line is left out (no rate of its own known)');
 assert.equal(rows[0].plan,'GREAT Life Advantage 4');assert.equal(rows.some(r=>r.flag),false);
});
