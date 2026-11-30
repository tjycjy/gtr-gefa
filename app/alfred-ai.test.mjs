import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAiSettings,aiReady,askClaude,aiPayload,anonymisedExport,aiSettings} from './alfred-ai.mjs';

const A={id:'a',kind:'client',name:'TEST / SYNTHETIC Mei Ling Tan',createdAt:'2026-01-01',birthday:'1990-10-29',contact:'S1234567D 91234567',policies:[{id:'p1',status:'active',category:'death',productName:'Synthetic Life',sumAssured:300000,premiumAmount:200,premiumFrequency:'monthly',policyReference:'0012345678',notes:'Mei Ling worried about job'}]};
const records=[A];

test('AI stays off until a key and the firm-rules confirmation are given',()=>{
 assert.equal(aiReady(aiSettings([])),false);
 assert.throws(()=>validateAiSettings({enabled:true,apiKey:'nope',consent:true}),/sk-/);
 assert.throws(()=>validateAiSettings({enabled:true,apiKey:'sk-ant-x',consent:false}),/firm allows/);
 const s=validateAiSettings({enabled:true,apiKey:'sk-ant-x',consent:true,model:'bogus'});assert.ok(aiReady(s));assert.equal(s.model,'claude-sonnet-5-5');
 assert.equal(validateAiSettings({enabled:true,apiKey:'',consent:true},s).apiKey,'sk-ant-x');// blank keeps the saved key
});

test('only de-identified data is sent; names come back in the answer',async()=>{
 const settings=validateAiSettings({enabled:true,apiKey:'sk-ant-x',consent:true});let sent;
 const fetchImpl=async(url,init)=>{sent={url,init};return {ok:true,status:200,json:async()=>({content:[{type:'text',text:'Client A has no hospital plan. Draft: Hi {first name}, shall we review?'}],usage:{input_tokens:1}})}};
 const out=await askClaude({question:'What should I discuss with Mei Ling? Her number is 9123 4567',history:[],records,today:'2026-10-27',settings,fetchImpl});
 const body=sent.init.body;
 assert.equal(sent.url,'https://api.anthropic.com/v1/messages');assert.equal(sent.init.headers['x-api-key'],'sk-ant-x');
 for(const secret of ['Mei','Tan','S1234567D','91234567','9123 4567','0012345678','worried','1990-10-29'])assert.ok(!body.includes(secret),secret);
 assert.match(JSON.parse(body).messages[0].content,/What should I discuss with Client A\? Her number is \[phone\]/);
 assert.equal(out.text,'TEST / SYNTHETIC Mei Ling Tan has no hospital plan. Draft: Hi TEST, shall we review?');
 const fail=async()=>({ok:false,status:401,json:async()=>({})});
 await assert.rejects(askClaude({question:'x',records,today:'2026-10-27',settings,fetchImpl:fail}),/API key was rejected/);
});

test('anonymised export has no identities and no token map',()=>{
 const json=anonymisedExport(records,'2026-10-27');
 assert.ok(!/Mei|0012345678|S1234567D|worried/.test(json));assert.match(json,/ALFRED-ANONYMISED-BOOK-V1/);assert.match(json,/"token": "Client A"/);
 assert.equal(aiPayload({question:'q',records,today:'2026-10-27',settings:aiSettings([])}).body.messages.length,1);
});
