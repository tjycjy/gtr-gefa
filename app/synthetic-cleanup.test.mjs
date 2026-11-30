import test from 'node:test';
import assert from 'node:assert/strict';
import {Vault,seal} from './vault.mjs';
import {Cloud} from './cloud.mjs';
import {STAGE3_SYNTHETIC_IDS} from './stage3-synthetic.mjs';

class MemoryDb{
 constructor(){this.stores=Object.fromEntries(['records','pending','meta','summaries','events'].map(name=>[name,new Map()]));}
 transaction(names){
  const tx={oncomplete:null,onabort:null,onerror:null,error:null},stores=this.stores;
  let outstanding=0;
  const enqueue=fn=>{outstanding++;const req={onsuccess:null,onerror:null,result:undefined};setTimeout(()=>{try{req.result=fn();req.onsuccess?.()}catch(error){tx.error=error;req.onerror?.();tx.onabort?.()}finally{if(--outstanding===0&&!tx.error)setTimeout(()=>tx.oncomplete?.(),0)}},0);return req};
  tx.objectStore=name=>({get:id=>enqueue(()=>stores[name].get(id)),getAll:()=>enqueue(()=>[...stores[name].values()]),put:row=>enqueue(()=>stores[name].set(row.id,row)),delete:id=>enqueue(()=>stores[name].delete(id))});
  return tx;
 }
}
const phrase='TEST-SYNTHETIC-VAULT-2026';
async function fixture(){const db=new MemoryDb(),vault=new Vault(db);await vault.unlock(phrase);await vault.saveCloudSession({user:{id:'owner'},access_token:'test',refresh_token:'test'});for(let i=0;i<4;i++){const id=STAGE3_SYNTHETIC_IDS[i],kind=['client','lead','meeting','production'][i],envelope=await seal({id,kind,name:'TEST / SYNTHETIC '+i},phrase);await vault.put('records',{id,kind,version:0,envelope});await vault.put('pending',{id,kind,baseVersion:0,status:'QUEUED',envelope})}await vault.save({id:'unrelated-record',kind:'client',name:'Keep this record'});return {db,vault}}

test('exact-ID cleanup removes four encrypted records and matching queued operations only',async()=>{
 const {db,vault}=await fixture();await vault.put('summaries',{id:'unrelated-summary',kind:'lead'});
 assert.deepEqual(await vault.syntheticCleanupCount(),{records:4,pending:4});
 assert.deepEqual(await vault.removeStage3Synthetic(),{records:4,pending:4});
 assert.deepEqual(await vault.syntheticCleanupCount(),{records:0,pending:0});
 assert.deepEqual((await vault.records()).map(row=>row.id),['unrelated-record']);
 assert.deepEqual((await vault.pending()).map(row=>row.id),['unrelated-record']);
 assert.equal((await vault.cloudSession()).access_token,'test');
 assert.equal((await vault.summaries()).length,1);
 assert.equal(db.stores.meta.size,2);
});

test('removed records stay gone after vault reload and offline use',async()=>{
 const {db,vault}=await fixture();await vault.removeStage3Synthetic();vault.lock();
 const reopened=new Vault(db);await reopened.unlock(phrase);
 assert.equal((await reopened.records()).length,1);
 assert.equal((await reopened.pending()).length,1);
 assert.equal(reopened.unlocked,true);
 await assert.rejects(()=>reopened.unlock('WRONG-SYNTHETIC-PHRASE'),/Passphrase did not unlock/);
});

test('sync ignores stale queued IDs, preserves unrelated sync, and does not restore retired remote IDs',async()=>{
 const {vault}=await fixture(),cloud=new Cloud();cloud.session={access_token:'test'};
 let uploaded=[];cloud.rows=async()=>[];cloud.upsert=async row=>{uploaded.push(row.id);return {state:'SYNCED',version:1}};cloud.refresh=async()=>{};cloud.publishSummary=async()=>({state:'SYNCED'});
 await cloud.sync(vault);assert.deepEqual(uploaded,['unrelated-record']);
 assert.deepEqual(await vault.syntheticCleanupCount(),{records:4,pending:4});
 await vault.removeStage3Synthetic();await cloud.sync(vault);
 assert.deepEqual(uploaded,['unrelated-record']);
 assert.equal((await vault.records()).length,1);
 await assert.rejects(()=>Cloud.prototype.upsert.call(cloud,{id:STAGE3_SYNTHETIC_IDS[0]}),/cannot be uploaded/);
 assert.equal(await vault.acceptRemote({id:STAGE3_SYNTHETIC_IDS[0],version:1}), 'RETIRED_TEST_ID');
});

test('retired IDs cannot return through save or encrypted backup import',async()=>{
 const {vault}=await fixture();await vault.removeStage3Synthetic();
 await assert.rejects(()=>vault.save({id:STAGE3_SYNTHETIC_IDS[0],kind:'client'}),/cannot be saved/);
 const blocked={id:STAGE3_SYNTHETIC_IDS[0],kind:'client',version:0,envelope:await seal({id:STAGE3_SYNTHETIC_IDS[0],kind:'client'},phrase)};
 const safe={id:'new-unrelated-record',kind:'client',version:0,envelope:await seal({id:'new-unrelated-record',kind:'client'},phrase)};
 assert.deepEqual(await vault.importEncrypted({format:'ALFRED-ENCRYPTED-V1',records:[blocked,safe]}),{imported:1,skipped:1,draftsImported:0});
 assert.deepEqual((await vault.records()).map(row=>row.id).sort(),['new-unrelated-record','unrelated-record']);
});

test('wrong recovery phrase preserves verifier and encrypted records',async()=>{
 const {db,vault}=await fixture();const verifier=JSON.stringify(db.stores.meta.get('verifier')),records=db.stores.records.size;
 vault.lock();await assert.rejects(()=>vault.unlock('WRONG-SYNTHETIC-PHRASE'),/encrypted vault was not changed/);
 assert.equal(vault.unlocked,false);assert.equal(JSON.stringify(db.stores.meta.get('verifier')),verifier);assert.equal(db.stores.records.size,records);
 await vault.unlock(phrase);assert.equal((await vault.records()).length,5);
});

test('missing verifier with encrypted records never creates a replacement vault',async()=>{
 const {db,vault}=await fixture();db.stores.meta.delete('verifier');vault.lock();
 await assert.rejects(()=>vault.unlock('ANOTHER-SYNTHETIC-PHRASE'),/No new vault was created/);
 assert.equal(db.stores.meta.has('verifier'),false);assert.equal(db.stores.records.size,5);assert.equal(vault.unlocked,false);
});
