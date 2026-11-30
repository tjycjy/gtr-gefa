import test from 'node:test';
import assert from 'node:assert/strict';
import {seal,unseal} from './vault.mjs';

test('synthetic client details remain inside encrypted envelope and need the correct phrase',async()=>{
 const record={id:'synthetic-id',kind:'client',name:'TEST CLIENT — DO NOT USE',income:12345,policyNotes:'Synthetic policy note'};
 const envelope=await seal(record,'TEST-SYNTHETIC-VAULT-2026');
 assert.equal(envelope.algorithm,'AES-GCM-256/PBKDF2-SHA256');
 assert.equal(JSON.stringify(envelope).includes(record.name),false);
 assert.equal(JSON.stringify(envelope).includes(record.policyNotes),false);
 assert.deepEqual(await unseal(envelope,'TEST-SYNTHETIC-VAULT-2026'),record);
 await assert.rejects(()=>unseal(envelope,'WRONG-SYNTHETIC-PHRASE'));
});

test('records() reuses opened copies until a record changes, and forgets them on lock',async()=>{
 const {Vault}=await import('./vault.mjs'),phrase='TEST-SYNTHETIC-VAULT-2026';
 const rows=[{id:'a',kind:'client',envelope:await seal({id:'a',kind:'client',name:'One'},phrase)},{id:'b',kind:'client',envelope:await seal({id:'b',kind:'client',name:'Two'},phrase)}];
 const v=new Vault(null);v.all=async()=>rows;v.passphrase=phrase;
 const first=await v.records();assert.deepEqual(first.map(r=>r.name),['One','Two']);
 first[0].name='mutated';const t=performance.now(),again=await v.records();assert.ok(performance.now()-t<20,'cached read should skip PBKDF2');
 assert.equal(again[0].name,'One');
 rows[1]={id:'b',kind:'client',envelope:await seal({id:'b',kind:'client',name:'Two v2'},phrase)};
 assert.equal((await v.records())[1].name,'Two v2');
 rows.pop();await v.records();assert.equal(v.plain.has('b'),false);
 v.lock();assert.equal(v.plain.size,0);await assert.rejects(()=>v.records(),/Unlock/);
});
