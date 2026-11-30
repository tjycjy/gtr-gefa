import test from 'node:test';
import assert from 'node:assert/strict';
import {clientReportArtifact,adviserReportArtifact,householdReportArtifact} from './report-artifacts.mjs';
import {reportModel,clientFacingReportData} from './client-report.mjs';
import {householdReportHTML} from './household-panel.mjs';
import {validateHousehold,householdSnapshot} from './household.mjs';

const fact=value=>({state:'known',value});
test('exact UI report artifacts carry HTML MIME, safe filenames, printable content and separated privacy',()=>{
 const person={id:'synthetic-client',kind:'client',name:'TEST / SYNTHETIC Client',annualIncome:fact(120000),monthlyExpenses:fact(3000),assets:fact(615000),liabilities:fact(210000),privateNotes:'PRIVATE ADVISER SECRET',clientSafeGoals:'Synthetic family review'};
 const partner={id:'synthetic-partner',kind:'client',name:'TEST / SYNTHETIC Partner',annualIncome:fact(60000),monthlyExpenses:fact(2000),assets:fact(565000),liabilities:fact(200000)};
 const data=clientFacingReportData(person,[],'2026-10-12T00:00:00Z');
 const client=clientReportArtifact(data),adviser=adviserReportArtifact(reportModel(person,[],{},'2026-10-12T00:00:00Z'));
 const household=validateHousehold({id:'family-12345678',name:'TEST / SYNTHETIC Family',members:[{personId:person.id,role:'self'},{personId:partner.id,role:'spouse'}]},[person,partner]);
 const privateHousehold=householdReportArtifact(household,householdReportHTML(household,householdSnapshot(household,[person,partner])));
 for(const artifact of [client,adviser,privateHousehold]){
  assert.equal(artifact.mime,'text/html');assert.match(artifact.filename,/^alfred-[a-z0-9-]+\.html$/);
  assert.match(artifact.content,/^<!doctype html>/);assert.match(artifact.content,/@media print/);
  assert.equal(new Blob([artifact.content],{type:artifact.mime}).type,'text/html');
  assert.doesNotMatch(artifact.content,/undefined|NaN|Infinity/);
 }
 assert.equal(client.filename,'alfred-client-report-2026-10-12.html');
 assert.equal(adviser.filename,'alfred-adviser-only-syntheti.html');
 assert.equal(privateHousehold.filename,'alfred-household-family-1.html');
 assert.doesNotMatch(client.content,/PRIVATE ADVISER SECRET|synthetic-partner/);
 assert.match(adviser.content,/PRIVATE ADVISER SECRET|PRIVATE · NOT FOR CLIENT DISTRIBUTION/);
 assert.doesNotMatch(privateHousehold.content,/PRIVATE ADVISER SECRET/);
});
