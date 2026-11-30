import test from 'node:test';
import assert from 'node:assert/strict';
import {geReconciliationChange,geReconciliationSnapshot} from './ge-reconciliation.mjs';
import {earningsSnapshot} from './performance-earnings.mjs';

const entry={period:'2026-10',sourceDate:'2026-11-02',source:'TEST / SYNTHETIC GE statement',fyc:'850',fyp:'6000',eligibleCases:'2',lifeProduction:'5000',ahProduction:'1000',singlePremiumProduction:'0',regularPremiumProduction:'6000',adjustments:'-50',paidCommission:'600'};
test('dated GE statement stays separate from case forecast and payment',()=>{
 const caseRow={id:'case-1',kind:'production',month:'2026-10',fyp:6000,referenceRatePercent:20,receivedCommission:0};
 const official=geReconciliationChange(null,entry,'');
 const records=[caseRow,official];
 assert.equal(earningsSnapshot(records,'2026').forecast,1200);
 assert.equal(earningsSnapshot(records,'2026').paid,0);
 assert.equal(earningsSnapshot(records,'2026',{annualGoal:1000}).goalRemaining,400);
 assert.equal(earningsSnapshot(records,'2026',{annualGoal:1000}).goalPaidBasis,'GE statements');
 const snapshot=geReconciliationSnapshot(records,'2026');
 assert.equal(snapshot.totals.fyc,850);
 assert.equal(snapshot.totals.paidCommission,600);
 assert.equal(snapshot.rows[0].sourceDate,'2026-11-02');
});
test('correction requires reason and retains prior official values',()=>{
 const first=geReconciliationChange(null,entry,'');
 assert.throws(()=>geReconciliationChange(first,{...entry,fyc:'800'},''),/reason/);
 const edited=geReconciliationChange(first,{...entry,fyc:'800'},'TEST correction','2026-11-04T00:00:00Z');
 assert.equal(edited.fyc,800);
 assert.equal(edited.audit[0].before.fyc,850);
 assert.equal(edited.audit[0].reason,'TEST correction');
 assert.equal(edited.id,first.id);
});
test('invalid or missing statement provenance and counts are rejected',()=>{
 assert.throws(()=>geReconciliationChange(null,{...entry,source:''},''),/source/);
 assert.throws(()=>geReconciliationChange(null,{...entry,eligibleCases:'1.5'},''),/eligibleCases/);
 assert.throws(()=>geReconciliationChange(null,{...entry,period:'2026-13'},''),/period/);
});
