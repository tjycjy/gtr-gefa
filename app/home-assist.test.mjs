import test from 'node:test';
import assert from 'node:assert/strict';
import {comingUp,toComplete,nextYearly} from './home-assist.mjs';
import {validateClaim,claimTask,cpdSummary} from './practice-trackers.mjs';

test('yearly dates and coming-up moments from recorded facts',()=>{
 assert.equal(nextYearly('2020-12-01','2026-11-16'),'2026-12-01');assert.equal(nextYearly('2020-02-29','2027-02-01'),'2027-02-28');assert.equal(nextYearly('2026-11-20','2026-11-16'),'2027-11-20','first anniversary is a year after the start');
 const c={id:'a',kind:'client',name:'Mei Ling Tan',birthday:'1971-12-01',childBirthday:'2008-12-10',policies:[
  {id:'p',productName:'GREAT Term 2',startDate:'2023-12-05'},{id:'q',productName:'Endowment',detailFacts:{maturityDate:'2027-01-02'},soldBy:'other'},
  {id:'g',category:'motor',productName:'Drive and Save Plus',startDate:'2025-12-01'},{id:'e',productName:'GLA4',paymentEndDate:'2026-12-31'}]};
 const up=comingUp([c],'2026-11-16',60),kinds=up.map(x=>x.kind);
 assert.ok(kinds.includes('Turns 55'));assert.ok(kinds.includes('Child turns 18'));assert.ok(kinds.includes('Policy anniversary'));assert.ok(kinds.includes('Maturity'));assert.ok(kinds.includes('Last premium'));
 assert.ok(!up.some(x=>x.detail.includes('Drive and Save')),'GI renewals are on the GI page');
 assert.match(up.find(x=>x.kind==='Policy anniversary').message,/^Hi Mei!.*turns 3/);
});
test('to-complete list names the detail and why it matters; other agents\' policies are skipped',()=>{
 const t=toComplete([{id:'a',kind:'client',name:'A',policies:[{id:'1',productName:'GREAT Term 2',premiumType:'limited',startDate:'2026-01-01',premiumAmount:100},{id:'2',productName:'X',soldBy:'other'}]},{id:'c',kind:'production',clientId:'a'}]);
 assert.deepEqual(t.map(x=>x.what),['Birthday','Premium term · GREAT Term 2','1 commission case without a rate']);
});
test('claims create a planner task and closing the claim closes it',()=>{
 const people=[{id:'a',name:'A'}];
 assert.throws(()=>validateClaim({clientId:'a',type:'Hospital'},people),/follow-up/);
 const claim=validateClaim({clientId:'a',type:'Hospital',status:'submitted',followUpDate:'2026-11-23'},people),task=claimTask(claim,null,'A');
 assert.equal(task.kind,'task');assert.equal(task.dueDate,'2026-11-23');assert.equal(task.status,'OPEN');assert.equal(task.schemaVersion,1);
 const closed=validateClaim({...claim,status:'paid',paid:'1200'},people);assert.equal(closed.followUpDate,'');assert.equal(claimTask(closed,task,'A').status,'DONE');
});
test('CPD hours and GI bonus tier',()=>{
 const s=cpdSummary({entries:[{date:'2026-03-01',hours:20,type:'life'},{date:'2026-05-01',hours:6,type:'ethics'},{date:'2026-06-01',hours:3,type:'gi'},{date:'2025-06-01',hours:9,type:'gi'}],giRevenue:{'2026-10':2500,'2026-11':1200,'2025-12':9000}},2026);
 assert.deepEqual([s.life,s.ethics,s.gi],[26,6,3]);assert.equal(s.revenue,3700);assert.equal(s.tier,10);assert.deepEqual(s.nextTier,{at:5000,rate:15,gap:1300});
});
import {matchClient,calendarMeetings} from './home-assist.mjs';
test('calendar events that name a client become meetings, once',()=>{
 const people=[{id:'a',kind:'client',name:'Tan Mei Ling'},{id:'b',kind:'client',name:'Tan Wei Ming'},{id:'c',kind:'lead',name:'Jason Lim',alias:'JL'}];
 assert.equal(matchClient('Review with Mei Ling Tan',people).id,'a');assert.equal(matchClient('Coffee with Tan',people),null,'ambiguous');
 assert.equal(matchClient('JL policy delivery',people).id,'c');assert.equal(matchClient('Dentist',people),null);
 const events=[{date:'2026-11-18',start:'14:00',end:'15:30',title:'Review with Mei Ling Tan'},{date:'2026-11-19',allDay:true,title:'Jason Lim birthday'},{date:'2026-11-20',start:'10:00',end:'10:30',title:'Jason Lim signing'}];
 const found=calendarMeetings(events,[...people,{id:'m',kind:'meeting',clientId:'c',startsAt:'2026-11-20T10:00'}]);
 assert.equal(found.length,1);assert.equal(found[0].record.durationMinutes,90);assert.equal(found[0].record.startsAt,'2026-11-18T14:00');assert.equal(found[0].record.status,'Planned');
});
