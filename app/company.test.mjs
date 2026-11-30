import test from 'node:test';
import assert from 'node:assert/strict';
import {isCompany,companyGaps,companyOverviewHTML} from './company.mjs';
import {catalogueProduct,GE_PRODUCTS,isGeneral} from './products.mjs';
import {pastPremiums} from './auto-fill.mjs';
import {recordIssues} from './record-checks.mjs';
import {clientProfile,weeklyBriefing} from './client-insights.mjs';
import {validatePolicy,advisoryRules} from './advisory-rules.mjs';

const co={id:'co',kind:'client',entityType:'company',name:'TEST / SYNTHETIC Pte Ltd',industry:'F&B',employeeCount:12,policies:[
 {id:'w',status:'active',category:'wica',insurer:'Great Eastern',productName:'Work Injury Compensation',premiumType:'regular',premiumFrequency:'annual',premiumAmount:1800,startDate:'2025-11-15',premiumDueDate:'2026-11-15'},
 {id:'g',status:'active',category:'group_health',insurer:'Great Eastern',productName:'Group Hospital & Surgical',premiumType:'regular',premiumFrequency:'annual',premiumAmount:9600,startDate:'2026-02-01'}]};
test('catalogue has every Great Eastern line and general insurance categories validate',()=>{
 assert.ok(GE_PRODUCTS.length>70);assert.equal(catalogueProduct('GREAT SupremeHealth'),null,'a plan name needs its ward class');
 assert.equal(catalogueProduct('Great Supreme Health A Plus').category,'hospital');assert.equal(catalogueProduct('Great Invest Advantage (SP)').category,'investment');
 assert.ok(isGeneral('wica')&&isGeneral('travel')&&!isGeneral('death'));
 const row=validatePolicy({...co.policies[0]},co,advisoryRules([],co));assert.equal(row.category,'wica');
});
test('a company gets business covers to discuss, no personal record prompts, and renewals a month ahead',()=>{
 assert.ok(isCompany(co));
 assert.deepEqual(companyGaps(co),['No group term / CI recorded','No public liability recorded','No business / property recorded','No group personal accident recorded']);
 assert.equal(recordIssues(co,'2026-10-28').length,0,'no birthday, income or occupation prompts for a company');
 const prof=clientProfile(co,[co],'2026-10-28');assert.equal(prof.entityType,'company');assert.match(prof.gaps.join(),/public liability/);
 const html=companyOverviewHTML(co,'2026-10-28');assert.match(html,/S\$11,400/);assert.match(html,/15\/11\/2026/);assert.match(html,/12 employees/);assert.match(html,/data-company-cover="liability"/);
 const items=weeklyBriefing([co],'2026-10-28');assert.ok(items.some(i=>i.title==='Renewal due · TEST / SYNTHETIC Pte Ltd'),'WICA renewal on 15 Nov shows on 28 Oct');
});
test('premiums from the book: same product, most recent first, with the client age',()=>{
 const records=[{id:'a',kind:'client',birthday:'1999-06-15',policies:[{id:'1',productName:'Great Protector Active Classic',premiumAmount:45.46,premiumFrequency:'monthly',startDate:'2026-01-01'}]},
  {id:'b',kind:'client',birthday:'1980-01-01',policies:[{id:'2',productName:'great protector active classic',premiumAmount:45.46,premiumFrequency:'monthly',startDate:'2025-01-01'},{id:'3',productName:'Pay Assure',premiumAmount:449,premiumFrequency:'annual'}]},co];
 const past=pastPremiums(records,'Great Protector Active Classic',{today:'2026-10-28'});
 assert.equal(past.length,1,'the same premium is listed once');assert.equal(past[0].amount,45.46);assert.equal(past[0].age,27);
 assert.equal(pastPremiums(records,'Great Protector Active Classic',{today:'2026-10-28',excludePolicyId:'1'})[0].age,46);
 assert.equal(pastPremiums(records,'Work Injury Compensation',{today:'2026-10-28'})[0].company,true);
 assert.deepEqual(pastPremiums(records,'Unknown plan',{today:'2026-10-28'}),[]);
});
