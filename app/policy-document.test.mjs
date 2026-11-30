import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePolicySchedule,policyFromSchedule,catalogueName} from './policy-document.mjs';
import {validateRecord} from './core.mjs';

// Cells as pdf.js gives them for GE's GREAT Term 2 specimen schedule (text, x).
const row=(...c)=>c.map(([s,x])=>({s,x,w:s.length*5}));
const GT2=[row(['THE SCHEDULE',245]),row(['POLICY NO:',72],['001234567-8',130],['PROPOSAL NO:',200],['ICC/01236/09',280]),row(['POLICYHOLDER & LIFE ASSURED:',72],['S1234567A',459]),row(['MR TAN AH KOW',72]),
 row(['TYPE OF PLAN',72]),row(['50 YEARS GREAT TERM 2',72]),row(['THIS IS A NON PARTICIPATING POLICY.',72]),
 row(['BASIC SUM ASSURED',72],['CURRENCY',177],['AGE NEXT BIRTHDAY',291],['DATE OF COMMENCEMENT',429]),row(['$1,000,000',72],['SINGAPORE DOLLAR',177],['35',291],['01/02/2026',429]),
 row(['BASIC LIFE PREMIUM',72]),row(['$2,208.90 PAYABLE YEARLY FROM THE DATE OF COMMENCEMENT FOR 50 YEARS OR UNTIL THE DEATH OF THE',72]),
 row(['DATE OF PROPOSAL',72],['DATE OF EXPIRY',177]),row(['01/02/2026',72],['31/01/2076',177]),row(['DATE OF ISSUE OF POLICY',72]),row(['01/02/2026',72]),
 row(['SCHEDULE OF SUPPLEMENTARY BENEFITS',196]),row(['SUPPLEMENTARY BENEFITS',89],['DATE OF EXPIRY',232],['AMOUNT OFBENEFITS',320],['PREMIUM',401],['ANNEXUREREF. NO.',478]),
 row(['TPD BENEFIT RIDER 2',103],['31/01/2076',245],['1,000,000',326],['240.00',407],['T1054',489]),row(['45 YEAR PREMIUM WAIVER',44],['31/01/2076',245],['$1,052',351],['$269.05',419],['T1018',489]),
 row(['ENHANCED (PMA-CI)',44]),row(['RIDER',44]),row(['SPECIAL PROVISIONS / ENDORSEMENTS',204])];

test('a GE policy schedule fills the policy fields',()=>{
 const s=parsePolicySchedule(GT2);
 assert.equal(s.policyReference,'001234567-8');assert.equal(s.productName,'GREAT Term 2');assert.equal(s.holderName,'TAN AH KOW');
 assert.equal(s.sumAssured,1000000);assert.equal(s.premiumAmount,2208.9);assert.equal(s.premiumFrequency,'annual');assert.equal(s.paymentTermYears,50);
 assert.equal(s.startDate,'2026-02-01');assert.equal(s.coverageExpiry,'2076-01-31');assert.equal(s.found,5);
 assert.deepEqual(s.riders.map(r=>[r.name,r.sumAssured,r.premium]),[['TPD Benefit Rider 2',1000000,240],['Premium Waiver Enhanced (Pma-CI) Rider',1052,269.05]]);
 const p=policyFromSchedule(s);assert.equal(p.premiumType,'limited');assert.equal(p.paymentTermYears,50);assert.equal(p.soldBy,'me');assert.equal(p.detailFacts.coverageExpiry,'2076-01-31');
 assert.match(p.notes,/TPD Benefit Rider 2 S\$1,000,000/);
});
test('plan lines map to catalogue names; unknown ones are tidied',()=>{
 assert.equal(catalogueName('45 YEARS GREAT CRITICAL COVER: COMPLETE'),'GREAT Critical Cover: Complete');
 assert.equal(catalogueName('PRESTIGE LIFE REWARDS 5A (SGD)'),'Prestige Life Rewards 5A');
});
test('a non-schedule document finds nothing',()=>{assert.equal(parsePolicySchedule([row(['Dear customer, thank you',10])]).found,0)});
