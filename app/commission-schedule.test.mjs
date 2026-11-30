import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSchedule,validatePaymentRuns,adjustRunDate,expectedRun,commissionLedger,commissionOutlook,recordCollection,validateStatementLine,voidEntry,DEFAULT_SETUP,rateFor} from './commission-schedule.mjs';

// The owner's illustrative figures: S$12,000 a year at an assumed 48% first-year rate. Not verified GEFA rates.
const schedule=validateSchedule({id:'s1',label:'Illustrative assumption',channel:'assumption',rates:[{fromYear:1,toYear:1,percent:48},{fromYear:2,toYear:2,percent:15},{fromYear:3,toYear:6,percent:5}]});
const setup={...DEFAULT_SETUP,schedules:[schedule]};
const kase=(f,premium,extra={})=>({id:'c-'+f,kind:'production',clientId:'p1',title:f,caseStatus:'ISSUED',scheduleId:'s1',forecastFrequency:f,instalmentPremium:premium,policyStartDate:'2026-01-05',premiumTermYears:10,...extra});
const ledger=(c,to='2026-12-31')=>commissionLedger([c],setup,{from:'2026-01-01',to,today:'2026-01-01'}).rows;

test('annual, monthly and two-monthly illustrative scenarios',()=>{
 const annual=ledger(kase('annual',12000));assert.equal(annual.length,1);assert.equal(annual[0].forecastCommission,5760);
 const monthly=ledger(kase('monthly',1000));assert.equal(monthly.length,12);assert.ok(monthly.every(r=>r.forecastCommission===480));
 const bi=ledger(kase('bimonthly',2000));assert.equal(bi.length,6);assert.ok(bi.every(r=>r.forecastCommission===960));
 for(const rows of [annual,monthly,bi])assert.equal(rows.reduce((t,r)=>t+r.forecastCommission,0),5760);
 assert.equal(ledger(kase('single',50000,{premiumTermYears:''})).length,1);
});
test('the rate changes by policy year, and a modal factor applies only when the schedule states one',()=>{
 const rows=ledger(kase('monthly',1000),'2028-12-31');
 assert.equal(rows.find(r=>r.dueDate==='2026-12-05').ratePercent,48);
 assert.equal(rows.find(r=>r.dueDate==='2027-01-05').ratePercent,15);assert.equal(rows.find(r=>r.dueDate==='2027-01-05').commissionType,'renewal');
 assert.equal(rows.find(r=>r.dueDate==='2028-06-05').ratePercent,5);assert.equal(rateFor(schedule,7),null);
 const modal={...setup,schedules:[validateSchedule({...schedule,modalFactors:{monthly:0.9}})]};
 assert.equal(commissionLedger([kase('monthly',1000)],modal,{from:'2026-01-01',to:'2026-01-31',today:'2026-01-01'}).rows[0].forecastCommission,432);
});
test('schedules: GELS is never marked GEFA; sources required; overlapping ranges refused',()=>{
 const gels=validateSchedule({label:'GLA4 GELS',channel:'GELS',source:'Updated Product Listing 9 Jun 2026',sourceDate:'2026-06-09',rates:[{fromYear:1,toYear:1,percent:40}]});
 assert.equal(gels.verified,false);
 assert.throws(()=>validateSchedule({label:'x',channel:'GEFA',rates:[{fromYear:1,percent:10}]}),/document name and date/);
 assert.throws(()=>validateSchedule({label:'x',channel:'assumption',rates:[{fromYear:1,toYear:3,percent:10},{fromYear:2,toYear:4,percent:5}]}),/overlap/);
});
test('collected, unpaid and pending instalments are distinct; collection is append-only',()=>{
 let c=kase('monthly',1000);
 c=recordCollection(c,{dueDate:'2026-01-05',amount:1000,collectedOn:'2026-01-07'});
 assert.throws(()=>recordCollection(c,{dueDate:'2026-01-05',amount:1000,collectedOn:'2026-01-08'}),/already/);
 const rows=commissionLedger([c],setup,{from:'2026-01-01',to:'2026-04-30',today:'2026-03-10'}).rows;
 assert.deepEqual(rows.map(r=>r.status),['collected','overdue','overdue','scheduled']);
 assert.equal(rows[0].collected,1000);assert.equal(rows[1].collected,null);assert.equal(rows[1].expectedRunDate,null);
 const pend=commissionLedger([{...kase('annual',12000),caseStatus:'SUBMITTED'}],setup,{from:'2026-01-01',to:'2026-12-31',today:'2026-03-10'}).rows;
 assert.equal(pend[0].status,'pending_issue');
 c={...c,collections:voidEntry(c.collections,c.collections[0].id,'Bank reversal')};
 assert.equal(commissionLedger([c],setup,{from:'2026-01-01',to:'2026-01-31',today:'2026-03-10'}).rows[0].status,'overdue');
});
test('payment runs: working-day adjustment only when the convention is set; holidays respected',()=>{
 const runs={...DEFAULT_SETUP.paymentRuns};
 assert.match(adjustRunDate('2026-04-12',runs).flag,/not confirmed/);// Sunday
 const next=validatePaymentRuns({days:'12, 25',adjustment:'next_working_day',holidays:runs.holidays.join(' ')});
 assert.equal(adjustRunDate('2026-04-12',next).date,'2026-04-13');
 assert.equal(adjustRunDate('2026-12-25',next).date,'2026-12-28');// Christmas Friday → Monday
 const prev=validatePaymentRuns({days:'12,25',adjustment:'previous_working_day',holidays:runs.holidays.join(' ')});
 assert.equal(adjustRunDate('2026-12-25',prev).date,'2026-12-24');
 assert.equal(expectedRun('2026-03-10',next).date,'2026-03-12');
 assert.equal(expectedRun('2026-03-12',next).date,'2026-03-25');
 assert.equal(expectedRun('2026-03-10',{...next,cutoffDays:5}).date,'2026-03-25');
 assert.throws(()=>validatePaymentRuns({days:'12,25',status:'confirmed'}),/GEFA document/);
});
test('forecast, recognised and paid never mix in the outlook',()=>{
 let c=kase('monthly',1000,{policyStartDate:'2026-10-05'});
 c={...c,statementLines:[validateStatementLine({period:'2026-10',statementDate:'2026-10-31',source:'GE statement Oct 2026',recognisedFyc:300,paidCommission:250,adjustment:-20})]};
 const o=commissionOutlook({cases:[c],setup,today:'2026-10-14',policies:new Map(),ge:{rows:[]}});
 const oct=o.monthly[0];
 assert.equal(oct.month,'2026-10');assert.equal(oct.premiumDue,1000);assert.equal(oct.collected,0);
 assert.equal(oct.recognisedFyc,300);assert.equal(oct.paidCommission,250);assert.equal(oct.adjustments,-20);
 assert.equal(o.official.recognisedFyc,300);assert.ok(o.next12>0);assert.notEqual(o.next12,o.official.recognisedFyc);
 assert.equal(o.usesUnverified,true);assert.equal(o.overdue.length,1);// 05/10 instalment not collected by 14/10
 assert.throws(()=>validateStatementLine({period:'2026-10',statementDate:'2026-10-31',source:'x'}),/at least one/);
});
test('uncollected instalments older than 90 days are not recorded, not overdue, and never forecast',()=>{
 const rows=commissionLedger([kase('monthly',1000,{policyStartDate:'2025-11-05'})],setup,{from:'2025-10-01',to:'2026-10-31',today:'2026-10-14'}).rows;
 assert.equal(rows.find(r=>r.dueDate==='2026-06-05').status,'not_recorded');assert.equal(rows.find(r=>r.dueDate==='2026-08-05').status,'overdue');
 assert.ok(rows.filter(r=>r.status==='not_recorded').every(r=>r.expectedRunDate===null));
});
