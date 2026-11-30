import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePremiumBands,projectPremiums,createPremiumPlan} from './premium-projector.mjs';

test('premium projection uses only entered age bands and splits cash from capped MediSave',()=>{
 const bands=parsePremiumBands('from,to,base,rider,medisave\n35,36,500,200,300\n37,37,700,300,400');
 const result=projectPremiums({bands,startAge:35,endAge:37,increasePercent:0});
 assert.deepEqual(result.rows.map(row=>[row.age,row.medisave,row.cash,row.total,row.cumulative]),[[35,300,400,700,700],[36,300,400,700,1400],[37,400,600,1000,2400]]);
 assert.equal(projectPremiums({bands,startAge:35,endAge:35,foreigner:true}).rows[0].cash,700);
});
test('premium projection rejects gaps, overlap, missing rates and misleading blank amounts',()=>{
 assert.throws(()=>parsePremiumBands('35,40,500,200,300\n40,45,800,300,600'),/overlap/);
 assert.throws(()=>parsePremiumBands('35,40,,200,300'),/Base premium/);
 const bands=parsePremiumBands('35,40,500,200,300');
 assert.throws(()=>projectPremiums({bands,startAge:35,endAge:45}),/covers age 41/);
 assert.throws(()=>projectPremiums({bands,startAge:35,endAge:40,increasePercent:101}),/Annual increase/);
});
test('premium projection can be saved as a client-linked, review-required encrypted plan',()=>{
 const inputs={source:'TEST / SYNTHETIC table, 2026-10-09',bands:'35,35,500,200,300',startAge:35,endAge:35};
 const result=projectPremiums({bands:parsePremiumBands(inputs.bands),startAge:35,endAge:35});
 const plan=createPremiumPlan({clientId:'synthetic-client',inputs,result,id:'synthetic-plan',now:'2026-10-09T00:00:00Z'});
 assert.equal(plan.kind,'plan');assert.equal(plan.tool,'premium-projector');assert.equal(plan.clientId,'synthetic-client');assert.equal(plan.result.rows[0].cash,400);
 assert.equal(plan.adviserReviewRequired,true);assert.throws(()=>createPremiumPlan({clientId:'',inputs,result}),/Choose a client/);
});
