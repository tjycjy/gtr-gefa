import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarItems,commissionSummary,commissionCsv} from './practice.mjs';

const records=[{kind:'client',id:'a',name:'TEST / SYNTHETIC',followUp:'2026-10-12',reviewDue:'2026-11-04'},{kind:'meeting',id:'m',clientId:'a',startsAt:'2026-10-13T09:30',title:'Review'},{kind:'production',id:'p',clientId:'a',month:'2026-10',title:'Synthetic case',production:1000,expectedCommission:120,receivedCommission:90}];
test('calendar combines saved meetings and client reminders without duplicate synthetic entries',()=>{const rows=calendarItems(records);assert.deepEqual(rows.map(x=>x.date),['2026-10-12','2026-10-13','2026-11-04']);assert.equal(rows[1].time,'09:30')});
test('birthday recurs in selected year with leap-day fallback',()=>{const rows=calendarItems([{kind:'client',id:'b',birthday:'2000-02-29'}],2027);assert.equal(rows[0].date,'2027-02-28')});
test('calendar expands a private recurring meeting with one move and one cancellation',()=>{
 const meeting={kind:'meeting',id:'series',clientId:'person',title:'TEST / SYNTHETIC Team Meeting',startsAt:'2026-10-12T09:00',status:'Planned',recurrence:{frequency:'weekly',interval:1,count:4,weekdays:[0],exceptions:{'2026-10-19':{startsAt:'2026-10-20T09:00'},'2026-10-26':{status:'Cancelled'}}}};
 const rows=calendarItems([meeting],2026);
 assert.deepEqual(rows.map(row=>row.date),['2026-10-12','2026-10-20','2026-11-02']);
 assert.equal(rows[1].occurrenceDate,'2026-10-19');
});
test('commission totals and outstanding amount reconcile',()=>{const {totals}=commissionSummary(records);assert.deepEqual(totals,{production:1000,expected:120,received:90,outstanding:30})});
test('commission CSV quotes untrusted fields',()=>{const csv=commissionCsv([{...records[2],title:'Case, "quoted"'}],()=> 'TEST, Client');assert.match(csv,/"TEST, Client","Case, ""quoted"""/);assert.equal(csv.endsWith('\r\n'),true)});
