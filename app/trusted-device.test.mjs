import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {touchDevice,trustAvailable,isTrusted,trustThisComputer,openTrusted,stopTrusting} from './trusted-device.mjs';

const DESKTOP='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const IPAD_AS_MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';

function browser(ua,touchPoints,run,origin='https://gtr-gefa.pages.dev'){
 const names=['window','navigator','location','crypto'],old=new Map(names.map(n=>[n,Object.getOwnPropertyDescriptor(globalThis,n)]));
 for(const [name,value] of Object.entries({window:{isSecureContext:true},navigator:{userAgent:ua,maxTouchPoints:touchPoints},location:{origin},crypto:webcrypto}))Object.defineProperty(globalThis,name,{configurable:true,value});
 return Promise.resolve().then(run).finally(()=>{for(const n of names){const d=old.get(n);if(d)Object.defineProperty(globalThis,n,d);else delete globalThis[n]}});
}
function vault(phrase){
 const meta=new Map();
 const v={meta,passphrase:phrase,get unlocked(){return !!v.passphrase},read:async(_,id)=>meta.get(id),put:async(_,row)=>{meta.set(row.id,structuredClone(row))},remove:async(_,id)=>{meta.delete(id)},
  unlock:async p=>{if(p!==phrase)throw Error('wrong');v.passphrase=p},lock(){v.passphrase=null}};
 return v;
}

test('phones and tablets (including iPad reporting as a Mac) are never trustable',()=>{
 assert.equal(touchDevice({userAgent:IPHONE,maxTouchPoints:5}),true);
 assert.equal(touchDevice({userAgent:IPAD_AS_MAC,maxTouchPoints:5}),true);
 assert.equal(touchDevice({userAgent:DESKTOP,maxTouchPoints:0}),false);
 return browser(IPHONE,5,async()=>{
  assert.equal(trustAvailable(),false);
  const v=vault('SyntheticOnly!2026');
  await assert.rejects(()=>trustThisComputer(v),/Phones and tablets keep their lock/);
  assert.equal(v.meta.size,0);
 });
});

test('a trusted computer reopens the vault without the passphrase, and the key cannot be read out',()=>browser(DESKTOP,0,async()=>{
 const phrase='SyntheticOnly!2026',v=vault(phrase);
 await trustThisComputer(v);
 const row=v.meta.get('trusted-device-v1');
 assert.equal(row.key.extractable,false);
 await assert.rejects(()=>webcrypto.subtle.exportKey('raw',row.key));
 assert.ok(!JSON.stringify({...row,key:null}).includes(phrase));
 v.lock();
 assert.equal(await isTrusted(v),true);
 assert.equal(await openTrusted(v),true);
 assert.equal(v.passphrase,phrase);
}));

test('needs to be unlocked first; stop trusting brings the lock back',()=>browser(DESKTOP,0,async()=>{
 const v=vault('SyntheticOnly!2026');v.lock();
 await assert.rejects(()=>trustThisComputer(v),/Unlock G.T.R. first/);
 await v.unlock('SyntheticOnly!2026');await trustThisComputer(v);v.lock();
 await stopTrusting(v);
 assert.equal(await isTrusted(v),false);
 assert.equal(await openTrusted(v),false);
 assert.equal(v.unlocked,false);
}));

test('another site or a tampered row never opens the vault',async()=>{
 const v=vault('SyntheticOnly!2026');
 await browser(DESKTOP,0,()=>trustThisComputer(v));
 v.lock();
 await browser(DESKTOP,0,async()=>{assert.equal(await openTrusted(v),false);assert.equal(v.unlocked,false)},'https://evil.example');
 await browser(DESKTOP,0,async()=>{const row=v.meta.get('trusted-device-v1');v.meta.set(row.id,{...row,wrapped:btoa('nope-nope-nope-nope')});assert.equal(await openTrusted(v),false);assert.equal(v.unlocked,false)});
});

test('a trusted row that reaches a phone is removed, not used',async()=>{
 const v=vault('SyntheticOnly!2026');
 await browser(DESKTOP,0,()=>trustThisComputer(v));
 v.lock();
 await browser(IPHONE,5,async()=>{assert.equal(await openTrusted(v),false);assert.equal(v.meta.size,0)});
});
