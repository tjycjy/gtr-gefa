import test from 'node:test';
import assert from 'node:assert/strict';
import {productDefaults,nextDueDate,paymentEndFor,policyAutofill,meetingTitle,reviewDueAfter,caseFromPolicy} from './auto-fill.mjs';

test('insurer and category from the product names in the book',()=>{
 for(const [name,insurer,category] of [['GREAT Life Advantage 4','Great Eastern','death'],['Great Supreme Health A Plus','Great Eastern','hospital'],['Great CareShield Supreme','Great Eastern','long_term_care'],
  ['Pay Assure','Great Eastern','income_protection'],['Great Protector Active Classic','Great Eastern','accident'],['Great Accident Care II','Great Eastern','accident'],['Great Golden Protector Plan B','Great Eastern','accident'],
  ['My Protector','Great Eastern','death'],['Great Invest Advantage (SP)','Great Eastern','investment'],['Dependants Protection Scheme (DPS)','Great Eastern','death'],['AIA HEALTHSHIELD GOLD MAX','AIA','hospital'],['PRUShield Premier','Prudential','hospital']])
  assert.deepEqual({...productDefaults(name),payment:undefined},{insurer,category,payment:undefined},name);
 assert.deepEqual(productDefaults('Something unknown'),{insurer:null,category:null,payment:null});
 assert.deepEqual(productDefaults(''),{insurer:null,category:null,payment:null});
 // The Great Eastern catalogue and general insurance from any insurer.
 assert.deepEqual(productDefaults('GREAT TravelCare'),{insurer:'Great Eastern',category:'travel',payment:'single'});
 assert.deepEqual(productDefaults('great maid protect'),{insurer:'Great Eastern',category:'maid',payment:'annual'});
 assert.deepEqual(productDefaults('BizSupreme Office Package'),{insurer:'Great Eastern',category:'business',payment:'annual'});
 assert.deepEqual(productDefaults('GREAT Term 2'),{insurer:'Great Eastern',category:'death',payment:null});
 for(const [name,category] of [['Work Injury Compensation','wica'],['Group Hospital & Surgical','group_health'],['Group Term Life','group_life'],['Happy Tails Pet Insurance','pet'],['Etiqa Car Insurance','motor'],['Allianz Travel Plan','travel'],['MSIG Public Liability','liability']])
  assert.equal(productDefaults(name).category,category,name);
});
test('next premium date steps from the first payment by frequency',()=>{
 assert.equal(nextDueDate('2026-01-15','monthly','2026-10-28'),'2026-11-15');
 assert.equal(nextDueDate('2026-01-15','annual','2026-10-28'),'2027-01-15');
 assert.equal(nextDueDate('2018-03-01','annual','2026-10-28'),'2027-03-01');
 assert.equal(nextDueDate('2026-10-28','monthly','2026-10-28'),'2026-10-28');
 assert.equal(nextDueDate('2027-02-01','quarterly','2026-10-28'),'2027-02-01','a future start is the first due date');
 assert.equal(nextDueDate('2026-01-31','monthly','2026-02-10'),'2026-02-28','month ends are kept');
 assert.equal(nextDueDate('2025-08-10','half_yearly','2026-10-28'),'2027-02-10');
 assert.equal(nextDueDate('','monthly','2026-10-28'),null);assert.equal(nextDueDate('2026-01-15','',  '2026-10-28'),null);
});
test('policy autofill fills only empty fields and keeps what was typed',()=>{
 const {policy,filled}=policyAutofill({productName:'Great Supreme Health A Plus',startDate:'2026-01-15',premiumFrequency:'monthly',premiumType:'regular'},{today:'2026-10-28',personName:'Test Client'});
 assert.equal(policy.insurer,'Great Eastern');assert.equal(policy.firstPaymentDate,'2026-01-15');assert.equal(policy.premiumDueDate,'2026-11-15');assert.equal(policy.payer,'Test Client');
 assert.deepEqual(filled.sort(),['firstPaymentDate','insurer','payer','premiumDueDate']);
 const kept=policyAutofill({insurer:'AIA',startDate:'2026-01-15',premiumFrequency:'annual',premiumDueDate:'2026-12-01',payer:'Parent'},{today:'2026-10-28',personName:'Child'}).policy;
 assert.equal(kept.insurer,'AIA');assert.equal(kept.premiumDueDate,'2026-12-01');assert.equal(kept.payer,'Parent');
 const single=policyAutofill({premiumType:'single',startDate:'2026-03-01'},{today:'2026-10-28'}).policy;
 assert.equal(single.paymentDate,'2026-03-01');assert.equal(single.premiumDueDate,undefined);
 const limited=policyAutofill({premiumType:'limited',startDate:'2020-05-01',premiumFrequency:'annual',paymentTermYears:5},{today:'2026-10-28'}).policy;
 assert.equal(limited.paymentEndDate,'2025-04-30');assert.equal(limited.premiumDueDate,undefined,'no next due date after premiums have ended');
 assert.equal(paymentEndFor('2026-01-15',10),'2036-01-14');
 assert.deepEqual(policyAutofill({},{today:'2026-10-28'}).filled,[]);
});
test('meeting title, next review and a production case from its policy',()=>{
 assert.equal(meetingTitle('client_review','Fionella Foo'),'Review · Fionella');assert.equal(meetingTitle('fact_find','Ann'),'Fact-find · Ann');assert.equal(meetingTitle('other',''),'');
 assert.equal(reviewDueAfter({status:'Completed',category:'client_review',startsAt:'2026-10-28T10:00'},{}),'2027-10-28');
 assert.equal(reviewDueAfter({status:'Planned',category:'client_review',startsAt:'2026-10-28T10:00'},{}),null);
 assert.equal(reviewDueAfter({status:'Completed',category:'other',startsAt:'2026-10-28T10:00'},{}),null);
 assert.equal(reviewDueAfter({status:'Completed',category:'client_review',startsAt:'2026-10-28T10:00'},{reviewDue:'2028-01-01'}),null,'a later review already set is kept');
 assert.deepEqual(caseFromPolicy({productName:'GREAT Life Advantage 4',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:200}),{productName:'GREAT Life Advantage 4',premiumBasis:'regular',paymentTermYears:'',fyp:2400});
 assert.equal(caseFromPolicy({premiumType:'single',premiumAmount:19000}).fyp,19000);
 assert.equal(caseFromPolicy({premiumType:'limited',premiumFrequency:'annual',premiumAmount:3000,paymentTermYears:10}).paymentTermYears,10);
});
