import test from 'node:test';
import assert from 'node:assert/strict';
import {deletePolicy,restoreDeletedPolicy,erasePolicy,deletePerson,restorePerson,erasePerson,activeRecords,deletedPeople,deletionImpact} from './record-lifecycle.mjs';
import {advisorySnapshot} from './advisory-rules.mjs';

const gla=id=>({id,category:'death',productName:'GREAT Life Advantage 4',status:'active',sumAssured:100000,premiumAmount:1200,premiumType:'regular',premiumFrequency:'annual'});
test('deleting one of three GLA entries removes it from planning; restore and erase work',()=>{
 const p={id:'c1',kind:'client',name:'A',annualIncome:{state:'known',value:100000},policies:[gla('g1'),gla('g2'),gla('g3')]};
 assert.throws(()=>deletePolicy(p,'g2',''),/reason/);
 const d=deletePolicy(p,'g2','Duplicate entry','2026-10-14T00:00:00Z');
 assert.deepEqual(d.policies.map(r=>r.id),['g1','g3']);assert.equal(d.deletedPolicies[0].deleteReason,'Duplicate entry');
 assert.ok(JSON.stringify(advisorySnapshot(d,[])).includes('200000'));assert.ok(!JSON.stringify(advisorySnapshot(d,[])).includes('300000'));
 const r=restoreDeletedPolicy(d,'g2');assert.deepEqual(r.policies.map(x=>x.id).sort(),['g1','g2','g3']);assert.equal(r.deletedPolicies.length,0);
 assert.throws(()=>erasePolicy(p,'g1'),/deleted policy/);
 const e=erasePolicy(d,'g2','2026-10-15T00:00:00Z');assert.equal(e.deletedPolicies.length,0);
 assert.deepEqual(e.policyAudit.map(a=>a.action),['delete','erase']);assert.ok(!JSON.stringify(e.policyAudit.at(-1)).includes('Advantage'));
});

const fixture=()=>{
 const del={id:'p1',kind:'client',name:'Wrong Entry'},other={id:'p2',kind:'client',name:'Spouse',policies:[{id:'x',insuredPerson:'Wrong Entry',status:'active'}]},kid={id:'p3',kind:'client',name:'Kid'};
 return [del,other,kid,
  {id:'m1',kind:'meeting',clientId:'p1',title:'Review',startsAt:'2026-11-01T10:00',status:'Confirmed',durationMinutes:60,category:'client_review',locationCategory:'office'},
  {id:'m2',kind:'meeting',clientId:'p2',title:'Other',startsAt:'2026-11-02T10:00',status:'Planned'},
  {id:'t1',kind:'task',clientId:'p1',title:'Call',dueDate:'2026-11-01',status:'OPEN'},
  {id:'c1',kind:'production',clientId:'p1',production:100},{id:'pl1',kind:'plan',clientId:'p1'},{id:'pl2',kind:'plan',clientId:'p2'},
  {id:'h1',kind:'form',category:'household',name:'H',members:[{personId:'p2',role:'self'},{personId:'p1',role:'spouse'},{personId:'p3',role:'child'}]}];
};
test('deleting a client cascades only to their own records and is fully restorable',()=>{
 const records=fixture(),person=records[0];
 const impact=deletionImpact(person,records);
 assert.deepEqual(impact.namedOnOtherPeoplesPolicies,['Spouse']);
 const writes=deletePerson(person,records,'Created by mistake','2026-10-14T00:00:00Z'),ids=writes.map(w=>w.id).sort();
 assert.deepEqual(ids,['c1','h1','m1','p1','pl1','t1']);// never m2, pl2, p2 or p3
 const m1=writes.find(w=>w.id==='m1');assert.equal(m1.status,'Cancelled');assert.equal(m1.statusBeforeDelete,'Confirmed');
 const h1=writes.find(w=>w.id==='h1');assert.deepEqual(h1.members.map(m=>m.personId),['p2','p3']);assert.equal(h1.deletedAt,undefined);
 const after=records.map(r=>writes.find(w=>w.id===r.id)||r);
 assert.deepEqual(activeRecords(after).map(r=>r.id).sort(),['h1','m2','p2','p3','pl2']);
 assert.deepEqual(deletedPeople(after).map(r=>r.id),['p1']);
 const back=restorePerson(after.find(r=>r.id==='p1'),after,'2026-10-15T00:00:00Z'),restored=after.map(r=>back.find(w=>w.id===r.id)||r);
 assert.equal(activeRecords(restored).length,records.length);
 assert.equal(restored.find(r=>r.id==='m1').status,'Confirmed');
 assert.deepEqual(restored.find(r=>r.id==='h1').members.map(m=>m.personId).sort(),['p1','p2','p3']);
 assert.equal(restored.find(r=>r.id==='p1').deletionHistory.length,1);
});
test('reference person deletion deletes the household with them; erase leaves tombstones only',()=>{
 const records=fixture();records[9].members=[{personId:'p1',role:'self'},{personId:'p2',role:'spouse'}];
 const writes=deletePerson(records[0],records,'Mistake','2026-10-14T00:00:00Z');
 assert.ok(writes.find(w=>w.id==='h1').deletedAt);
 const after=records.map(r=>writes.find(w=>w.id===r.id)||r);
 assert.throws(()=>erasePerson(records[1],after),/Delete the record first/);
 const erased=erasePerson(after[0],after,'2026-10-20T00:00:00Z');
 const p=erased.find(w=>w.id==='p1');assert.deepEqual(Object.keys(p).sort(),['deletedAt','erased','erasedAt','id','kind']);
 const m=erased.find(w=>w.id==='m1');assert.equal(m.title,undefined);assert.equal(m.clientId,undefined);assert.equal(m.startsAt,'2026-11-01T10:00');
 assert.ok(!erased.some(w=>['p2','m2','pl2'].includes(w.id)));
 assert.equal(activeRecords(records.map(r=>erased.find(w=>w.id===r.id)||r)).filter(r=>r.clientId==='p1').length,0);
});
