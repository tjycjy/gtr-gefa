import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPayload,runReview,fundFacts,reviewSchema,VERDICTS} from './fund-review.mjs';
import {themesFor} from './markets.mjs';

const settings={enabled:true,consent:true,apiKey:'sk-test',model:'claude-sonnet-5-5'};
const records=[{id:'p1',kind:'client',name:'Tan Mei Ling',birthday:'1985-04-02',phone:'91234567',policies:[]},{id:'s1',tool:'suitability-review',clientId:'p1',createdAt:'2026-05-01T00:00:00Z',inputs:{riskProfile:'Balanced',priorities:['retirement'],premiumBudgetMonthly:500,objectives:'Tan Mei Ling wants to retire at 60, call 91234567'}}];
const fund=fundFacts({kind:'iFAST unit trust',name:'Global Tech Fund',returns:{y1:0.2},holdings:[{name:'Nvidia',weight:9}]});

test('the payload is de-identified: no client name, phone or NRIC leaves the device',()=>{
 const {body,facts,token}=reviewPayload({fund,client:records[0],records,today:'2026-10-29',extra:{horizonYears:10},settings});
 const sent=JSON.stringify(body);
 assert.equal(token,'Client A');assert.doesNotMatch(sent,/Tan Mei Ling|91234567/);
 assert.equal(facts.client.latestSuitabilityReview.riskProfile,'Balanced');assert.match(facts.client.latestSuitabilityReview.objectives,/Client A wants to retire/);
 assert.equal(facts.client.adviserInputs.horizonYears,10);assert.equal(body.model,'claude-sonnet-5-5');
 assert.deepEqual(body.output_config.format.schema.properties.verdict.enum,VERDICTS);
 assert.equal(reviewPayload({fund,records,today:'2026-10-29',settings}).facts.client,null);
});
test('the review comes back with the real name restored on the device',async()=>{
 const answer={outlook_6m:'Trend is up.',stance:'Positive',drivers:['AI demand'],risks:['Concentration'],watch:['US CPI'],client_fit:'Client A is Balanced; a 10% slice may fit.',verdict:'Consider with caution',talking_points:['Explain volatility to Client A']};
 const fetchImpl=async(url,init)=>{assert.doesNotMatch(init.body,/Tan Mei Ling/);return {ok:true,json:async()=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(answer)}],usage:{input_tokens:10,output_tokens:5}})}};
 const r=await runReview({fund,client:records[0],records,today:'2026-10-29',settings,fetchImpl});
 assert.match(r.review.client_fit,/Tan Mei Ling is Balanced/);assert.match(r.review.talking_points[0],/Tan Mei Ling/);
 await assert.rejects(runReview({fund,records,today:'2026-10-29',settings:{...settings,enabled:false},fetchImpl}),/AI is off/);
 await assert.rejects(runReview({fund,records,today:'2026-10-29',settings,fetchImpl:async()=>({ok:false,status:401,json:async()=>({})})}),/rejected/);
});
test('schema and theme guessing',()=>{
 assert.ok(reviewSchema().required.includes('client_fit'));
 assert.deepEqual(themesFor('GreatLink Global Technology Fund Nvidia'),['technology']);
 assert.ok(themesFor('GreatLink Lion India Fund').includes('India'));
});
