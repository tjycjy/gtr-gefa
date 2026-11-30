import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {enrollDeviceUnlock,unlockWithDevice} from './device-unlock.mjs';

function withBrowser(getResult,run){
 const names=['window','navigator','location','crypto'],old=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 const rawId=new Uint8Array([4,9,12,19]),authenticatorData=new Uint8Array(37);authenticatorData[32]=4;
 const credential={rawId,response:{authenticatorData},getClientExtensionResults:()=>({prf:{results:getResult?{first:new Uint8Array(32).fill(7)}:{}}})};
 for(const [name,value] of Object.entries({window:{isSecureContext:true},navigator:{credentials:{create:async()=>credential,get:async()=>credential}},location:{hostname:'preview.example.test',origin:'https://preview.example.test'},crypto:webcrypto}))Object.defineProperty(globalThis,name,{configurable:true,value});
 return Promise.resolve().then(run).finally(()=>{for(const name of names){const descriptor=old.get(name);if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name]}});
}

test('device credential wraps recovery phrase and reopens the vault without storing plaintext',async()=>withBrowser(true,async()=>{
 const meta=new Map(),phrase='SyntheticOnly!2026';
 const vault={passphrase:phrase,unlocked:true,read:async(_,id)=>meta.get(id),put:async(_,row)=>meta.set(row.id,row)};
 await enrollDeviceUnlock(vault);
 const saved=meta.get('device-unlock-v1');
 assert.ok(saved.credentialId&&saved.wrapped&&saved.iv);
 assert.ok(!JSON.stringify(saved).includes(phrase));
 const reopened={passphrase:null,read:vault.read,unlock:async value=>{assert.equal(value,phrase);reopened.passphrase=value}};
 await unlockWithDevice(reopened);
 assert.equal(reopened.passphrase,phrase);
}));

test('unsupported PRF never saves a device unlock wrapper',async()=>withBrowser(false,async()=>{
 const meta=new Map(),vault={passphrase:'SyntheticOnly!2026',unlocked:true,read:async(_,id)=>meta.get(id),put:async(_,row)=>meta.set(row.id,row)};
 await assert.rejects(()=>enrollDeviceUnlock(vault),/does not support secure vault unlock/);
 assert.equal(meta.size,0);
}));

test('returning device unlock works after locking without another passphrase entry',async()=>withBrowser(true,async()=>{
 const meta=new Map(),phrase='SyntheticOnly!2026';let unlocks=0;
 const vault={passphrase:phrase,unlocked:true,read:async(_,id)=>meta.get(id),put:async(_,row)=>meta.set(row.id,row)};
 await enrollDeviceUnlock(vault);vault.passphrase=null;vault.unlocked=false;
 vault.unlock=async value=>{assert.equal(value,phrase);vault.passphrase=value;vault.unlocked=true;unlocks++};
 await unlockWithDevice(vault);vault.passphrase=null;vault.unlocked=false;
 await unlockWithDevice(vault);
 assert.equal(unlocks,2);
 assert.equal(meta.size,1);
 assert.ok(!JSON.stringify([...meta.values()]).includes(phrase));
}));

test('tampered wrapped secret cannot unlock or overwrite the enrolled credential',async()=>withBrowser(true,async()=>{
 const meta=new Map(),vault={passphrase:'SyntheticOnly!2026',unlocked:true,read:async(_,id)=>meta.get(id),put:async(_,row)=>meta.set(row.id,row)};
 await enrollDeviceUnlock(vault);
 const saved=meta.get('device-unlock-v1');meta.set(saved.id,{...saved,wrapped: saved.wrapped.slice(0,-4)+'AAAA'});
 let unlocked=false;vault.unlock=async()=>{unlocked=true};vault.passphrase=null;vault.unlocked=false;
 await assert.rejects(()=>unlockWithDevice(vault),/Device unlock failed/);
 assert.equal(unlocked,false);
 assert.equal(meta.size,1);
}));
