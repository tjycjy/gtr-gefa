import test from 'node:test';
import assert from 'node:assert/strict';
import {Vault} from './vault.mjs';

// Separate in-memory stores model two devices; this never opens production IndexedDB.
class MemoryDb {
 constructor(){this.stores=Object.fromEntries(['records','pending','meta','summaries','events'].map(name=>[name,new Map()]));}
 transaction(){
  const tx={oncomplete:null,onabort:null,onerror:null,error:null};
  let outstanding=0;
  tx.objectStore=name=>{
   const run=fn=>{outstanding++;const request={onsuccess:null,onerror:null,result:undefined};setTimeout(()=>{try{request.result=fn();request.onsuccess?.()}catch(error){tx.error=error;request.onerror?.();tx.onabort?.()}finally{if(!--outstanding&&!tx.error)setTimeout(()=>tx.oncomplete?.(),0)}},0);return request};
   const rows=this.stores[name];
   return {get:id=>run(()=>rows.get(id)),getAll:()=>run(()=>[...rows.values()]),put:value=>run(()=>rows.set(value.id,value)),delete:id=>run(()=>rows.delete(id))};
  };
  return tx;
 }
}

test('encrypted backup restores synthetic records into an isolated fresh vault',async()=>{
 const phrase='SYNTHETIC-RECOVERY-TEST-PASSPHRASE';
 const first=new Vault(new MemoryDb());
 await first.unlock(phrase);
 await first.save({id:'recovery-synthetic-client',kind:'client',name:'TEST / SYNTHETIC',privateNotes:'never plaintext in backup'});
 await first.savePrivateDraft('pip-index',{schemaVersion:1,documents:[{hash:'a'.repeat(64),name:'TEST / SYNTHETIC PDF'}]});
 const bundle={format:'ALFRED-ENCRYPTED-V1',records:await first.all('records'),privateDrafts:await first.exportPrivateDrafts()};
 assert.equal(JSON.stringify(bundle).includes('never plaintext in backup'),false);
 const second=new Vault(new MemoryDb());
 await second.unlock(phrase);
 assert.deepEqual(await second.importEncrypted(bundle),{imported:1,skipped:0,draftsImported:1});
 assert.equal((await second.records())[0].privateNotes,'never plaintext in backup');
 assert.equal((await second.privateDraft('pip-index')).documents[0].name,'TEST / SYNTHETIC PDF');
 assert.equal((await second.pending()).length,1);
 second.lock();
 await assert.rejects(()=>second.unlock('SYNTHETIC-WRONG-PASSPHRASE'),/did not unlock/);
 await second.unlock(phrase);
 assert.equal((await second.records()).length,1);
});
