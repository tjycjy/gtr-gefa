import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumObligation,clientPremiumSummary} from './premium-obligations.mjs';
const base={status:'active',premiumType:'regular',premiumFrequency:'monthly',premiumAmount:100,firstPaymentDate:'2026-01-31'};
test('monthly policy rolls civil dates without drift and keeps indefinite total unknown',()=>{
 const result=premiumObligation(base,'2026-02-01');
 assert.equal(result.annualized,1200);assert.equal(result.monthlyEquivalent,100);
 assert.equal(result.nextDate,'2026-02-28');assert.equal(result.totalRemaining,null);
 assert.equal(result.dueThisYear,1100);
});
test('limited pay stops after exact term and excludes expired obligation',()=>{
 const policy={...base,premiumType:'limited',paymentTermYears:1};
 const current=premiumObligation(policy,'2026-10-10');
 assert.equal(current.endDate,'2026-12-31');assert.equal(current.totalRemaining,300);
 assert.equal(current.dueThisYear,300);assert.equal(premiumObligation(policy,'2027-01-01').annualized,0);
});
test('remaining installment count begins at next due date',()=>{
 const result=premiumObligation({...base,premiumType:'limited',premiumDueDate:'2026-11-15',remainingInstallments:2},'2026-10-10');
 assert.equal(result.nextDate,'2026-11-15');assert.equal(result.endDate,'2026-12-15');assert.equal(result.totalRemaining,200);
});
test('single premium is due once and never counted as recurring',()=>{
 const single={status:'active',premiumType:'single',premiumAmount:10000,paymentDate:'2026-11-01'};
 const now=premiumObligation(single,'2026-10-10');assert.equal(now.annualized,0);assert.equal(now.monthlyEquivalent,0);assert.equal(now.dueThisYear,10000);assert.equal(now.totalRemaining,10000);
 const later=premiumObligation(single,'2026-11-02');assert.equal(later.nextDate,null);assert.equal(later.totalRemaining,0);
});
test('unknown active premium remains unknown and no contribution is counted twice',()=>{
 const summary=clientPremiumSummary([base,{...base,premiumAmount:null},{status:'active',premiumType:'single',premiumAmount:5000,paymentDate:'2026-11-01'}],'2026-10-10');
 assert.equal(summary.annualized,null);assert.equal(summary.dueThisYear,null);assert.equal(summary.hasUnknownPremium,true);
 const known=clientPremiumSummary([base,{status:'active',premiumType:'single',premiumAmount:5000,paymentDate:'2026-11-01'}],'2026-10-10');
 assert.equal(known.annualized,1200);assert.equal(known.dueThisYear,5300);
});
