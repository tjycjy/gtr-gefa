import test from 'node:test';
import assert from 'node:assert/strict';
import {ADVISER_PROFILE_ID,adviserProfile,reportModel,clientReportHTML,adviserOnlyReportHTML,clientMarkdown,clientFacingReportData,clientFacingReportHTML,createClientReportSnapshot} from './client-report.mjs';
import {cockpitModules} from './client-cockpit.mjs';

const known=value=>({state:'known',value});
const base={id:'synthetic-client',kind:'client',name:'TEST / SYNTHETIC Client',stage:'REVIEW',annualIncome:known(120000),existingCover:known(250000),monthlyExpenses:known(4500),assets:known(450000),liabilities:known(100000),investments:known(75000),investmentCost:known(60000),privateNotes:'ADVISER ONLY'};

test('cockpit exposes exactly nine coverage and wealth modules',()=>{
 assert.deepEqual(cockpitModules.map(row=>row.id),['death','ci','eci','ltc','ip','accident','shield','savings','investments']);
});

test('report uses only recorded numbers and separates printable and private archives',()=>{
 const model=reportModel(base,[{kind:'meeting',clientId:base.id,title:'Synthetic review',startsAt:'2026-10-09',notes:'ADVISER MEETING NOTE'}],{agentName:'TEST / SYNTHETIC Adviser',rnfNumber:'TEST-RNF'},'2026-10-09T10:00:00Z');
 assert.equal(model.financial.netWorth,350000);
 assert.equal(model.death.shortfall,830000);
 const html=clientReportHTML(model),markdown=clientMarkdown(model);
 assert.match(html,/S\$350,000/);
 assert.match(html,/S\$830,000/);
 assert.match(html,/S\$15,000/);
 assert.match(html,/TEST-RNF/);
 assert.doesNotMatch(html,/ADVISER ONLY|ADVISER MEETING NOTE/);
 assert.match(markdown,/ADVISER ONLY/);
 assert.match(markdown,/ADVISER MEETING NOTE/);
 assert.match(markdown,/unencrypted after download/);
});

test('missing and undisclosed financial facts never become invented zeroes',()=>{
 const model=reportModel({...base,annualIncome:{state:'declined',value:null},assets:{state:'not_collected',value:null},liabilities:{state:'known',value:100000},investmentCost:{state:'not_collected',value:null}},[],{});
 const html=clientReportHTML(model);
 assert.equal(model.financial.netWorth,null);
 assert.equal(model.death.shortfall,null);
 assert.match(html,/Missing or undisclosed values remain unknown/);
 assert.match(html,/Needs a recorded amount|Not collected/);
 assert.doesNotMatch(html,/NaN|Infinity/);
});

test('report escapes saved client and adviser text before generating HTML',()=>{
 const model=reportModel({...base,name:'<img src=x onerror=alert(1)>',goals:'<script>bad()</script>'},[],{agentName:'<svg onload=alert(1)>',displayPicture:'javascript:alert(1)'});
 const html=clientReportHTML(model);
 assert.match(html,/&lt;img/);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;svg/);
 assert.doesNotMatch(html,/<img src=x|<script>|<svg onload|javascript:/);
});

test('branding selector accepts only the exact encrypted profile record',()=>{
 const desired={id:ADVISER_PROFILE_ID,kind:'form',category:'adviser_branding',agentName:'TEST / SYNTHETIC Adviser'};
 assert.equal(adviserProfile([{...desired,id:'other'},desired]),desired);
 assert.equal(adviserProfile([{...desired,kind:'client'}]),null);
});

test('approved branding appears in report while unsafe image URLs are rejected',()=>{
 const tinyPng='data:image/png;base64,iVBORw0KGgo=';
 const html=clientReportHTML(reportModel(base,[],{agentName:'TEST / SYNTHETIC Adviser',contactDetails:'TEST office',namecard:tinyPng,displayPicture:'javascript:alert(1)'}));
 assert.match(html,/TEST office/);
 assert.match(html,/alt="Adviser namecard"/);
 assert.doesNotMatch(html,/javascript:alert/);
});

test('client-facing report uses explicit facts and excludes private adviser/other-client data',()=>{
 const person={...base,clientSafeGoals:'Synthetic education goal',clientSafeAssumptions:'2% inflation entered by adviser',clientSafeNextReview:'Discuss with adviser',expectedCommission:987654,internalSalesTarget:'TOP SECRET TARGET'};
 const records=[{id:'plan-private-id',kind:'plan',clientId:base.id,tool:'compound',label:'TEST / SYNTHETIC savings',createdAt:'2026-10-12T01:00:00Z',result:{value:12345,secret:'DO NOT EXPORT'}},{id:'other-plan',kind:'plan',clientId:'other-client',tool:'compound',label:'OTHER CLIENT SECRET',result:{value:999}}];
 const data=clientFacingReportData(person,records,'2026-10-12T02:00:00Z'),html=clientFacingReportHTML(data);
 assert.equal(data.financial.netWorth,350000);assert.equal(data.plans.length,1);assert.equal(data.plans[0].figures[0].value,12345);
 assert.match(html,/S\$350,000|Synthetic education goal|TEST \/ SYNTHETIC savings/);
 assert.doesNotMatch(JSON.stringify(data)+html,/ADVISER ONLY|987654|TOP SECRET TARGET|OTHER CLIENT SECRET|plan-private-id|other-plan|DO NOT EXPORT|synthetic-client/);
});

test('dated client-facing report snapshot preserves its original figures after facts change',()=>{
 const snapshot=createClientReportSnapshot({person:base,records:[],at:'2026-10-12T02:00:00Z',id:'report-1'});
 assert.equal(snapshot.tool,'client-report-snapshot');assert.equal(snapshot.result.data.financial.netWorth,350000);
 const changed=clientFacingReportData({...base,assets:known(500000)},[],'2026-10-13T02:00:00Z');
 assert.equal(changed.financial.netWorth,400000);assert.equal(snapshot.result.data.financial.netWorth,350000);
 assert.match(clientFacingReportHTML(snapshot.result.data),/S\$350,000/);
 assert.throws(()=>clientFacingReportHTML({name:'x'}),/Unsupported/);
});
test('client report formats rate and age units and includes financing without arbitrary result fields',()=>{
 const records=[
  {kind:'plan',clientId:base.id,tool:'roi',label:'Return',createdAt:'2026-10-12T01:00:00Z',result:{profit:3000,totalPercent:30,annualizedPercent:9.14,internalDebug:999999}},
  {kind:'plan',clientId:base.id,tool:'retirement',label:'Retirement',createdAt:'2026-10-12T02:00:00Z',result:{capitalAtRetirement:100000,depletionAge:81,shortfall:50000}},
  {kind:'plan',clientId:base.id,tool:'premium',label:'Financing',createdAt:'2026-10-12T03:00:00Z',result:{base:{endBalance:90000,endDebt:20000,netEquity:70000,interestAccrued:2000,cashPremiumTotal:4000,financedPremiumTotal:4000},downside:{netEquity:10000},debug:{privateValue:888888}}}
 ];
 const data=clientFacingReportData(base,records),html=clientFacingReportHTML(data);
 assert.match(html,/Total return<\/th><td>30%/);assert.match(html,/Annualised return<\/th><td>9.14%/);
 assert.match(html,/Depletion age<\/th><td>81<\/td>/);assert.doesNotMatch(html,/S\$81/);
 assert.match(html,/Base loan debt<\/th><td>S\$20,000/);assert.match(html,/Downside net equity<\/th><td>S\$10,000/);
 assert.doesNotMatch(JSON.stringify(data)+html,/999999|888888|internalDebug|privateValue/);
});
test('adviser-only export includes servicing gaps and private notes while client projection excludes them',()=>{
 const model=reportModel({...base,cpfOa:{state:'not_collected',value:null},nextAction:'Review synthetic policy'},[{kind:'production',clientId:base.id,id:'production-test'}],{});
 const privateHTML=adviserOnlyReportHTML(model),clientHTML=clientFacingReportHTML(clientFacingReportData(model.person,[]));
 assert.match(privateHTML,/PRIVATE · NOT FOR CLIENT DISTRIBUTION/);
 assert.match(privateHTML,/ADVISER ONLY/);assert.match(privateHTML,/CPF OA/);assert.match(privateHTML,/Review synthetic policy/);assert.match(privateHTML,/1 client-linked production record/);
 assert.doesNotMatch(clientHTML,/ADVISER ONLY|production-test|Review synthetic policy/);
});
