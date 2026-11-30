import test from 'node:test';
import assert from 'node:assert/strict';
import {productionMetrics,DEFAULT_PRODUCTION_SETTINGS} from './production-metrics.mjs';

test('four qualifying A&H cases become 4 / 30 then 4 / 40',()=>{
  const rows=Array.from({length:4},(_,i)=>({kind:'production',id:`case-${i}`,month:'2026-10',caseStatus:'ISSUED',productClass:'AH'}));
  assert.equal(productionMetrics(rows,'2026-10').ah,4);
  assert.equal(productionMetrics(rows,'2026-10',{...DEFAULT_PRODUCTION_SETTINGS,ahTarget:30}).targets.ah,30);
  assert.equal(productionMetrics(rows,'2026-10',{...DEFAULT_PRODUCTION_SETTINGS,ahTarget:40}).targets.ah,40);
});
test('nonqualifying status and duplicate reference never inflate case totals',()=>{
  const rows=[{kind:'production',id:'1',month:'2026-10',caseStatus:'ISSUED',productClass:'AH',policyReference:'P-01'},
    {kind:'production',id:'2',month:'2026-10',caseStatus:'ACTIVE',productClass:'AH',policyReference:'p-01'},
    {kind:'production',id:'3',month:'2026-10',caseStatus:'SUBMITTED',productClass:'LIFE'}];
  assert.equal(productionMetrics(rows,'2026-10').total,1);
  assert.equal(productionMetrics(rows,'2026-10').life,0);
});
test('iFAST AUM includes only actual dated and sourced valuations',()=>{
  const records=[{kind:'client',investmentPositions:[
    {platform:'iFAST',valuationStatus:'actual',currentValue:250000,valuationDate:'2026-10-09',valuationSource:'statement'},
    {platform:'iFAST',valuationStatus:'estimated',currentValue:400000,valuationDate:'2026-10-09',valuationSource:'estimate'},
    {platform:'Other',valuationStatus:'actual',currentValue:900000,valuationDate:'2026-10-09',valuationSource:'statement'}]}];
  assert.equal(productionMetrics(records,'2026-10').ifastAum,250000);
});
test('GI cases count separately with their own target',()=>{
  const rows=[{kind:'production',id:'g1',month:'2026-11',caseStatus:'ISSUED',productClass:'GI'},
    {kind:'production',id:'g2',month:'2026-11',caseStatus:'ACTIVE',productClass:'GI'},
    {kind:'production',id:'a1',month:'2026-11',caseStatus:'ISSUED',productClass:'AH'}];
  const m=productionMetrics(rows,'2026-11',{...DEFAULT_PRODUCTION_SETTINGS,giTarget:10});
  assert.equal(m.gi,2);assert.equal(m.ah,1);assert.equal(m.total,3);assert.equal(m.unclassified,0);assert.equal(m.targets.gi,10);
});
