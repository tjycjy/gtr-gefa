import test from 'node:test';
import assert from 'node:assert/strict';
import {statementCaseProposals,statementCaseRecords} from './statement-cases.mjs';
import {commissionOutlook,DEFAULT_SETUP} from './commission-schedule.mjs';

// Synthetic statement lines shaped like GE's: policy numbers and amounts are made up.
const line=(policy,plan,premium,rate,txDate,issueDate,extra={})=>({section:'ah',label:'Accident First Year',single:false,firstYear:true,txDate,issueDate,policy,plan,premium,rate,commission:Math.round(premium*rate)/100,...extra});
const month=(period,lines)=>({id:'alfred-ge-reconciliation-v1:'+period,kind:'form',category:'ge_reconciliation',period,fyc:lines.reduce((t,l)=>t+l.commission,0),paidCommission:lines.reduce((t,l)=>t+l.commission,0),statement:{lines}});
const paired=(...l)=>l.flatMap(x=>[x,{...x}]);
const records=[
 {kind:'client',id:'p1',name:'TEST / SYNTHETIC A',policies:[{id:'pol-1',policyReference:'0000001111'}]},
 month('2026-06',[line('0000001111','M48A1',25.67,20,'2026-06-22','2026-06-21'),line('0000002222','W05I1',500,40,'2026-06-21','2026-06-20')]),
 month('2026-07',[line('0000001111','M48A1',25.67,20,'2026-07-28','2026-06-21')]),
 // Monthly plan: first two premiums collected together. Two riders share a premium by coincidence.
 month('2026-08',[...paired(line('0000003333','G',0.31,30,'2026-08-04','2026-08-03'),line('0000003333','G',0.31,30,'2026-08-04','2026-08-03'),line('0000003333','M26A1',8.09,30,'2026-08-04','2026-08-03')),
  line('0000004444','10162-FS',19000,0.5,'2026-08-10','2026-08-09',{section:'life',single:true})]),
];

test('proposes one case per regular policy with frequency, instalment and statement rate',()=>{
 const p=statementCaseProposals(records),by=Object.fromEntries(p.map(x=>[x.policy.slice(-4),x]));
 assert.deepEqual(Object.keys(by).sort(),['1111','2222','3333']); // single premium is not forecast
 assert.equal(by['1111'].frequency,'monthly');assert.equal(by['1111'].collections.length,2);assert.equal(by['1111'].clientId,'p1');assert.equal(by['1111'].policyId,'pol-1');
 assert.equal(by['2222'].frequency,'annual');assert.equal(by['2222'].ratePercent,40);assert.equal(by['2222'].clientId,'');
 assert.equal(by['3333'].frequency,'monthly');assert.deepEqual(by['3333'].collections.map(c=>c.dueDate),['2026-08-03','2026-09-03']);
 assert.equal(by['3333'].instalmentPremium,8.71);
});

test('skips policies that already have a case',()=>{
 const p=statementCaseProposals([...records,{kind:'production',id:'x',clientId:'p1',policyReference:'0000002222',caseStatus:'ACTIVE'}]);
 assert.ok(!p.some(x=>x.policy==='0000002222'));
});

test('created cases forecast first-year commission only, with statement premiums marked collected',()=>{
 const p=statementCaseProposals(records).find(x=>x.policy.endsWith('1111'));
 assert.throws(()=>statementCaseRecords(p,{clientId:''}),/Choose the client/);
 const {schedule,kase}=statementCaseRecords(p,{clientId:'p1'});
 assert.equal(schedule.channel,'assumption');assert.deepEqual(schedule.rates,[{fromYear:1,toYear:1,percent:p.ratePercent}]);
 assert.equal(kase.policyReference,'0000001111');assert.equal(kase.collections.length,2);
 const o=commissionOutlook({cases:[kase],setup:{...DEFAULT_SETUP,schedules:[schedule]},today:'2026-07-30',policies:new Map(),ge:{rows:[{period:'2026-06',fyc:5.13,paidCommission:5.13}],totals:{fyc:5.13,paidCommission:5.13,adjustments:0}}});
 assert.equal(o.overdue.length,0);
 assert.equal(o.monthly.find(m=>m.month==='2026-09').forecastCommission,5.13);
 assert.ok(o.rows.filter(r=>r.policyYear===2).every(r=>r.forecastCommission==null)); // year 2: rate unknown
 assert.ok(o.rows.some(r=>r.policyYear===2));
});

test('the monthly table starts at the first statement month this year',()=>{
 const o=commissionOutlook({cases:[],setup:DEFAULT_SETUP,today:'2026-10-27',policies:new Map(),ge:{rows:[{period:'2026-06',fyc:1,paidCommission:1},{period:'2025-12',fyc:1,paidCommission:1}],totals:{fyc:2,paidCommission:2,adjustments:0}}});
 assert.equal(o.monthly[0].month,'2026-06');assert.ok(o.monthly[0].past);assert.equal(o.monthly[0].recognisedFyc,1);
 assert.equal(o.monthly.at(-1).month,'2027-09');assert.equal(o.monthly.filter(m=>!m.past).length,12);
});
