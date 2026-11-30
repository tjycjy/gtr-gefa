import test from 'node:test';
import assert from 'node:assert/strict';
import {Vault,seal,unseal} from './vault.mjs';
import {Cloud} from './cloud.mjs';
import {cloudRecordId,isUuid} from './cloud-id.mjs';

class MemoryDb{
 constructor(){this.stores=Object.fromEntries(['records','pending','meta','summaries','events'].map(name=>[name,new Map()]));}
 transaction(){
  const tx={oncomplete:null,onabort:null,onerror:null,error:null},stores=this.stores;let outstanding=0;
  const enqueue=fn=>{outstanding++;const req={onsuccess:null,onerror:null,result:undefined};setTimeout(()=>{try{req.result=fn();req.onsuccess?.()}catch(error){tx.error=error;req.onerror?.();tx.onabort?.()}finally{if(--outstanding===0&&!tx.error)setTimeout(()=>tx.oncomplete?.(),0)}},0);return req};
  tx.objectStore=name=>({get:id=>enqueue(()=>stores[name].get(id)),getAll:()=>enqueue(()=>[...stores[name].values()]),getAllKeys:()=>enqueue(()=>[...stores[name].keys()]),put:row=>enqueue(()=>stores[name].set(row.id,row)),delete:id=>enqueue(()=>stores[name].delete(id))});
  return tx;
 }
}
// Synthetic stand-in for alfred_cas_upsert(p_id uuid, ...): rejects non-UUID IDs exactly as Postgres does.
function fakeDatabase(){
 const rows=new Map(),calls=[];
 return {rows,calls,
  async upsert({p_id,p_kind,p_base_version,p_envelope}){calls.push(p_id);if(!isUuid(p_id))throw Error(`invalid input syntax for type uuid: "${p_id}"`);const row=rows.get(p_id),version=row?.version||0;if(version!==p_base_version)return {state:'CONFLICT',record:row};const next={id:p_id,kind:p_kind,version:version+1,envelope:p_envelope,updated_at:new Date().toISOString()};rows.set(p_id,next);return {state:'SYNCED',version:next.version}}};
}
function cloudFor(db){const cloud=new Cloud();cloud.session={access_token:'synthetic'};cloud.rows=async()=>[...db.rows.values()];cloud.request=async(path,{body})=>{if(path.endsWith('/alfred_cas_upsert'))return db.upsert(body);throw Error('Unexpected request '+path)};return cloud}
const phrase='TEST-SYNTHETIC-VAULT-2026',SHARE_LOG='alfred-share-log-v1',GOALS='alfred-sales-goals-v1',CLIENT='3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b';

test('UUID record IDs pass through unchanged; readable IDs map to a stable, valid UUID',async()=>{
 assert.equal(await cloudRecordId(CLIENT),CLIENT);
 assert.equal(await cloudRecordId(CLIENT.toUpperCase()),CLIENT.toUpperCase());
 const a=await cloudRecordId(SHARE_LOG),b=await cloudRecordId(SHARE_LOG);
 assert.equal(a,b);assert.ok(isUuid(a));assert.equal(a[14],'8');assert.ok('89ab'.includes(a[19]));
 assert.notEqual(a,await cloudRecordId(GOALS));
 assert.notEqual(a,await cloudRecordId('alfred-ge-reconciliation-v1:2026-10'));
 for(const bad of ['',null,undefined,42])await assert.rejects(()=>cloudRecordId(bad),/Record ID required/);
});

test('Share log, settings and client records sync; reload and Share again update the same cloud rows',async()=>{
 const db=fakeDatabase(),vault=new Vault(new MemoryDb());await vault.unlock(phrase);
 await vault.save({id:CLIENT,kind:'client',name:'TEST / SYNTHETIC client'});
 await vault.save({id:GOALS,kind:'form',category:'sales_goals',goals:{}});
 await vault.save({id:SHARE_LOG,kind:'form',category:'share_log',shares:[{date:'2026-10-14',version:1}]});
 const first=await cloudFor(db).sync(vault);
 assert.deepEqual(first.map(x=>x.state),['SYNCED','SYNCED','SYNCED']);
 assert.ok(db.calls.every(isUuid),'every cloud ID is a UUID');
 assert.deepEqual([...db.rows.keys()].sort(),[CLIENT,await cloudRecordId(GOALS),await cloudRecordId(SHARE_LOG)].sort());
 assert.equal((await vault.pending()).length,0,'nothing left pending');
 assert.equal((await vault.read('records',SHARE_LOG)).version,1,'local ID kept, cloud version recorded');
 assert.ok(!await vault.read('records',await cloudRecordId(SHARE_LOG)),'no duplicate local row under the cloud ID');
 // A synced cloud row maps back to its readable local ID: no duplicate, no change.
 const again=await cloudFor(db).sync(vault);assert.deepEqual(again,[]);
 assert.equal((await vault.all('records')).length,3);
 // Share again (version 2): the same cloud row moves to version 2.
 await vault.save({id:SHARE_LOG,kind:'form',category:'share_log',shares:[{date:'2026-10-14',version:1},{date:'2026-10-14',version:2}]});
 await cloudFor(db).sync(vault);
 assert.equal(db.rows.size,3,'no duplicate cloud rows');
 assert.equal(db.rows.get(await cloudRecordId(SHARE_LOG)).version,2);
 assert.equal((await vault.read('records',SHARE_LOG)).version,2);
 const stored=await unseal(db.rows.get(await cloudRecordId(SHARE_LOG)).envelope,phrase);
 assert.equal(stored.id,SHARE_LOG,'the encrypted record keeps its readable local ID');
});

test('a second device receives readable-ID records under their local ID',async()=>{
 const db=fakeDatabase(),first=new Vault(new MemoryDb());await first.unlock(phrase);
 await first.save({id:GOALS,kind:'form',category:'sales_goals',goals:{}});
 await cloudFor(db).sync(first);
 const second=new Vault(new MemoryDb());await second.unlock(phrase);
 await cloudFor(db).sync(second);
 const row=await second.read('records',GOALS);
 assert.ok(row,'stored under the readable ID');assert.equal(row.version,1);
 assert.equal((await second.all('records')).length,1);
 assert.equal((await unseal(row.envelope,phrase)).category,'sales_goals');
 // Editing on the second device updates the same cloud row.
 await second.save({id:GOALS,kind:'form',category:'sales_goals',goals:{total:3}});
 await cloudFor(db).sync(second);
 assert.equal(db.rows.size,1);assert.equal(db.rows.get(await cloudRecordId(GOALS)).version,2);
});

test('a cloud row whose encrypted ID does not match its cloud ID is refused',async()=>{
 const vault=new Vault(new MemoryDb());await vault.unlock(phrase);
 const envelope=await seal({id:GOALS,kind:'form'},phrase);
 assert.equal(await vault.acceptRemote({id:await cloudRecordId(SHARE_LOG),kind:'form',version:1,envelope,updated_at:new Date().toISOString()}),'ID_MISMATCH');
 assert.equal((await vault.all('records')).length,0);
});

test('UUID validation is unchanged: a raw readable ID is still rejected by the database',async()=>{
 const db=fakeDatabase();
 await assert.rejects(()=>db.upsert({p_id:SHARE_LOG,p_kind:'form',p_base_version:0,p_envelope:{}}),/invalid input syntax for type uuid: "alfred-share-log-v1"/);
 const cloud=new Cloud();let body;cloud.request=async(_,options)=>{body=options.body;return {state:'SYNCED',version:1}};
 await cloud.upsert({id:SHARE_LOG,kind:'form',baseVersion:0,envelope:{}});
 assert.equal(body.p_id,await cloudRecordId(SHARE_LOG));
});
