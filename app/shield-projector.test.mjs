import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shieldProjection} from './shield-projector.mjs';

const rates=JSON.parse(readFileSync(new URL('./data/shield-rates.json',import.meta.url)));

test('officially cross-checked age 35 published rates split correctly',()=>{
 const result=shieldProjection(rates,{age:35,plan:'P_PLUS',rider:'GTC2_P',endAge:35});
 const row=result.rows[0];
 assert.equal(row.base,631.11);assert.equal(row.mshl,503);assert.equal(row.rider,935.22);
 assert.equal(row.medisave,803);assert.equal(Number(row.cash.toFixed(2)),1266.33);
 assert.equal(Number(row.total.toFixed(2)),2069.33);
});

test('age and plan selection use different published premiums, with milestones',()=>{
 const age41=shieldProjection(rates,{age:41,plan:'P_PLUS',rider:'GTC2_P',endAge:90});
 assert.equal(age41.rows[0].base,1293.83);
 assert.equal(age41.rows[0].rider,1507.47);
 assert.equal(age41.milestones.length,4);
 const a=shieldProjection(rates,{age:41,plan:'A_PLUS',rider:'GTC2_A',endAge:41});
 assert.notEqual(a.rows[0].total,age41.rows[0].total);
});

test('foreign plan restrictions and zero MediSave prevent false eligibility',()=>{
 const foreign=shieldProjection(rates,{age:35,residency:'FOREIGNER',plan:'P_PLUS',rider:'GTC2_P',endAge:35});
 assert.equal(foreign.rows[0].medisave,0);
 assert.throws(()=>shieldProjection(rates,{age:35,residency:'FOREIGNER',plan:'B_PLUS',rider:'none'}),/not available/);
 assert.throws(()=>shieldProjection(rates,{age:35,plan:'A_PLUS',rider:'GTC2_P'}),/not compatible/);
});
