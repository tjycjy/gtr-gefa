import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumWatch,markPremiumPaid,undoPremiumPaid,validateServicingSettings,DEFAULT_SERVICING} from './premium-servicing.mjs';
import {commissionLedger,DEFAULT_SETUP,validateSchedule,importScheduleFile,rateBasis} from './commission-schedule.mjs';

const person=(extra={})=>({id:'p1',kind:'client',name:'Synthetic Client',policies:[{id:'pol1',productName:'Synthetic Protector',status:'active',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:100,firstPaymentDate:'2026-01-10',premiumDueDate:'2026-07-10'}],...extra});

test('upcoming, overdue with days, and clients to follow up within the window',()=>{
 const w=premiumWatch([person()],'2026-10-14');
 assert.deepEqual(w.overdue.map(r=>[r.dueDate,r.daysOverdue]),[['2026-08-10',65],['2026-09-10',34],['2026-10-10',4]]);// 10/07 is 96 days old: outside the 90-day window
 assert.equal(w.upcoming.length,1);assert.equal(w.upcoming[0].dueDate,'2026-11-10');assert.equal(w.upcoming[0].daysUntil,27);
 assert.deepEqual(w.clientsToFollow,[{personId:'p1',name:'Synthetic Client',count:3,maxDays:65}]);
 const narrow=premiumWatch([person()],'2026-10-14',{monitorDays:30,upcomingDays:0});
 assert.deepEqual(narrow.overdue.map(r=>r.dueDate),['2026-10-10']);assert.equal(narrow.upcoming.length,0);
 assert.throws(()=>validateServicingSettings({monitorDays:3,upcomingDays:30}),/7–365/);
 assert.equal(validateServicingSettings({monitorDays:'120',upcomingDays:'14'}).monitorDays,120);
});
test('in-force policies are paid up unless a next-due date is recorded and passes',()=>{
 const pol=x=>person({policies:[{...person().policies[0],premiumDueDate:x}]});
 const none=premiumWatch([pol('')],'2026-10-14');
 assert.equal(none.overdue.length,0);assert.deepEqual(none.upcoming.map(r=>r.dueDate),['2026-11-10']);
 assert.deepEqual(premiumWatch([pol('2026-10-10')],'2026-10-14').overdue.map(r=>r.dueDate),['2026-10-10']);
 assert.equal(premiumWatch([pol('2026-11-10')],'2026-10-14').overdue.length,0);
});
test('marking paid is append-only, can be corrected with a reason, and linked case collections count',()=>{
 let p=markPremiumPaid(person(),'pol1',{dueDate:'2026-10-10',paidOn:'2026-10-12',amount:100});
 assert.throws(()=>markPremiumPaid(p,'pol1',{dueDate:'2026-10-10',paidOn:'2026-10-12',amount:100}),/already/);
 assert.equal(premiumWatch([p],'2026-10-14').overdue.length,2);
 assert.throws(()=>undoPremiumPaid(p,'pol1','2026-10-10',''),/reason/);
 p=undoPremiumPaid(p,'pol1','2026-10-10','Bank reversal');assert.equal(premiumWatch([p],'2026-10-14').overdue.length,3);
 assert.equal(p.policies[0].premiumPayments.length,1);// kept, with removedAt
 const kase={id:'c1',kind:'production',policyId:'pol1',collections:[{id:'x',dueDate:'2026-09-10',amount:100,collectedOn:'2026-09-11'}]};
 assert.equal(premiumWatch([person(),kase],'2026-10-14').overdue.length,2);
 // Archived clients and archived/lapsed policies are not chased.
 assert.equal(premiumWatch([person({archivedAt:'2026-10-01'})],'2026-10-14').rows.length,0);
 assert.equal(premiumWatch([person({policies:[{...person().policies[0],status:'lapsed'}]})],'2026-10-14').rows.length,0);
});
test('policy premium payments count as collected in the commission ledger; window is configurable',()=>{
 const schedule=validateSchedule({id:'s',label:'Synthetic',channel:'assumption',rates:[{fromYear:1,percent:10}]});
 const policy={...person().policies[0],premiumPayments:[{id:'a',dueDate:'2026-09-10',paidOn:'2026-09-12',amount:100}]};
 const c={id:'c',kind:'production',clientId:'p1',caseStatus:'ISSUED',scheduleId:'s',policyId:'pol1'};
 const rows=commissionLedger([c],{...DEFAULT_SETUP,schedules:[schedule]},{from:'2026-01-01',to:'2026-10-31',today:'2026-10-14',policies:new Map([['pol1',policy]]),monitorDays:60}).rows;
 assert.equal(rows.find(r=>r.dueDate==='2026-09-10').status,'collected');
 assert.equal(rows.find(r=>r.dueDate==='2026-08-10').status,'not_recorded');// older than 60 days
 assert.equal(rows.find(r=>r.dueDate==='2026-08-20'),undefined);
 assert.equal(DEFAULT_SERVICING.monitorDays,90);
});
test('GELS / GEFA equivalence is labelled as owner-confirmed, and import skips duplicates',()=>{
 const file={format:'ALFRED-COMMISSION-SCHEDULES-V1',schedules:[{label:'Synthetic product · Full Pay',channel:'GELS_GEFA_EQ',source:'Synthetic listing',sourceDate:'2026-06-09',rates:[{fromYear:1,toYear:1,percent:40},{fromYear:2,toYear:6,percent:5}],beyondTable:'Years 1–6 only.'}]};
 const {added}=importScheduleFile(file,[]);
 assert.equal(rateBasis(added[0]),'GELS schedule / GEFA equivalence owner-confirmed');assert.equal(added[0].verified,false);
 assert.equal(importScheduleFile(file,added).added.length,0);
 assert.throws(()=>importScheduleFile({format:'x'}),/Not an G.T.R./);
 assert.throws(()=>importScheduleFile({...file,schedules:[{...file.schedules[0],source:''}]}),/document name and date/);
});
