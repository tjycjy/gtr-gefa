import test from 'node:test';
import assert from 'node:assert/strict';
import {inPlanning,isArchived,archivePolicy,restorePolicy} from './policy-state.mjs';
import {advisorySnapshot} from './advisory-rules.mjs';

test('archive keeps contract status and leaves planning; restore returns it',()=>{
 const p={id:'p1',status:'active',category:'death',sumAssured:100000};
 const a=archivePolicy(p,'2026-10-14T01:00:00Z');
 assert.equal(a.status,'active');assert.ok(isArchived(a));assert.equal(inPlanning(a),false);
 const r=restorePolicy(a,'2026-10-15T01:00:00Z');assert.equal(r.status,'active');assert.equal(r.archivedAt,undefined);assert.ok(inPlanning(r));
 assert.equal(inPlanning(archivePolicy({...p,status:'lapsed'})),false);assert.equal(restorePolicy(archivePolicy({...p,status:'lapsed'})).status,'lapsed');
});
test('records archived under the earlier convention restore their original status',()=>{
 const legacy={id:'p2',status:'ended',statusBeforeArchive:'active',archivedAt:'2026-10-13T00:00:00Z'};
 assert.equal(inPlanning(legacy),false);assert.equal(restorePolicy(legacy).status,'active');
 assert.equal(restorePolicy({id:'p3',status:'ended',archivedAt:'2026-10-13T00:00:00Z'}).status,'ended');// no recorded prior status: unchanged
});
test('an archived active policy is excluded from cover',()=>{
 const fact=v=>({state:'known',value:v});
 const person={annualIncome:fact(100000),policies:[{id:'a',status:'active',category:'death',sumAssured:200000,premiumAmount:1000,premiumType:'regular',premiumFrequency:'annual'},archivePolicy({id:'b',status:'active',category:'death',sumAssured:300000,premiumAmount:1000,premiumType:'regular',premiumFrequency:'annual'})]};
 const s=advisorySnapshot(person,[]);const death=JSON.stringify(s);assert.ok(death.includes('200000'));assert.ok(!death.includes('500000'));
});
