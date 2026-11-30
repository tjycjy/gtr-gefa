import test from 'node:test';
import assert from 'node:assert/strict';
import {lockMinutes,sessionExpired} from './vault-session.mjs';
test('vault session locks exactly at the configured inactivity threshold',()=>{
 assert.equal(sessionExpired(1000,900999,15),false);
 assert.equal(sessionExpired(1000,901000,15),true);
 assert.equal(sessionExpired(1000,301000,5),true);
});
test('unsupported intervals never disable inactivity locking',()=>assert.throws(()=>lockMinutes(0),/supported auto-lock/));
