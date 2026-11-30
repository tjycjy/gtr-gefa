import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAsset,validateDistribution,assetSnapshot} from './asset-ledger.mjs';

const base={id:'a',type:'ETF',name:'Synthetic ETF',custodian:'Test platform',currentValue:'1200',costBasis:'1000',contributionAmount:'100',contributionFrequency:'Monthly',distributionDate:'2026-10-01',distributionHandling:'Reinvest',lastDistribution:'10',asOf:'2026-10-10',sourceStatus:'Statement checked',notes:'Test'};
test('asset records normalize exact sourced fields',()=>{
 const row=validateAsset(base);
 assert.equal(row.currentValue,1200);assert.equal(row.costBasis,1000);assert.equal(row.distributionHandling,'Reinvest');assert.equal(row.asOf,'2026-10-10');
});
test('asset valuations require dates and never turn unknown into zero',()=>{
 assert.throws(()=>validateAsset({...base,asOf:''}),/Date the current valuation/);
 assert.throws(()=>validateAsset({...base,currentValue:'-1'}),/nonnegative/);
 const row=validateAsset({...base,currentValue:'',costBasis:''});
 assert.equal(row.currentValue,null);assert.equal(assetSnapshot([row]).totalValue,null);
});
test('asset snapshot uses paired gain and does not imply unknown basis',()=>{
 const first=validateAsset(base),second=validateAsset({...base,id:'b',name:'Synthetic gold',type:'Gold',currentValue:'500',costBasis:''});
 const view=assetSnapshot([first,second]);
 assert.equal(view.totalValue,1700);assert.equal(view.pairedGain,200);assert.equal(view.pairedCount,1);assert.equal(view.byType.Gold,500);
});
test('cash and reinvested distributions never inflate holding value or double count',()=>{
 const input=(id,handling,status,currency='SGD')=>({id,grossAmount:'25',paymentDate:'2026-10-10',currency,handling,status,frequency:'Quarterly',source:'Synthetic issuer statement'});
 const row=validateAsset({...base,distributions:[input('cash','Cash','Confirmed'),input('reinvest','Reinvested','Confirmed'),input('future','Cash','Projected'),input('foreign','Cash','Confirmed','USD')]});
 const view=assetSnapshot([row]);
 assert.equal(view.totalValue,1200);assert.equal(view.pairedGain,200);assert.equal(view.distributionCount,4);assert.equal(view.confirmedCashSgd,25);
 assert.throws(()=>validateDistribution({...input('bad','Cash','Confirmed'),currency:'INVALID'}),/currency/);
});
