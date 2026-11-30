// Owner defect §11: ILP fund allocation (1–10 funds, 100%), transactions, dated prices, performance.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,addPolicy,tab,fillDate,ARTIFACTS,nav} from './lib.mjs';
import {join} from 'node:path';

const A='GreatLink Cash Fund',B='GreatLink ASEAN Growth Fund';
test('ILP fund tracking: allocation, transactions, prices, value and account value',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC ILP',facts:{income:['known',90000]}});
 await addPolicy(page,{category:'death',productName:'Synthetic ILP plan',premiumAmount:2400,sumAssured:200000});
 const row=page.locator('.policy-row.managed',{hasText:'Synthetic ILP plan'});
 await row.locator('[data-policy-funds]').click();
 const dlg=page.locator('dialog.fund-tracker');await expect(dlg).toBeVisible();
 // Allocation must total 100%.
 const rows=dlg.locator('[data-alloc-rows] > *');
 await rows.nth(0).locator('[name=fund]').fill(A);await rows.nth(0).locator('[name=percent]').fill('60');
 await dlg.locator('[data-alloc-add]').click();await rows.nth(1).locator('[name=fund]').fill(B);await rows.nth(1).locator('[name=percent]').fill('30');
 await expect(dlg.locator('[data-alloc-total]')).toHaveText('Total 90% of 100%');
 await dlg.locator('[data-alloc] button.primary').click();await expect(dlg.locator('[data-alloc] [data-error]')).toContainText('total 100%');
 await rows.nth(1).locator('[name=percent]').fill('40');await dlg.locator('[data-alloc] button.primary').click();
 await expect(dlg.locator('summary',{hasText:/funds?\b/}).first()).toContainText('2 funds');// "Premium & bonuses" now comes first
 // Transactions from a synthetic statement.
 const tx=dlg.locator('[data-tx]');
 const addTx=async(date,type,fund,units,price)=>{await dlg.locator('summary',{hasText:'Transactions'}).evaluate(s=>s.parentElement.open=true);await fillDate(tx,'date',date);await tx.locator('[name=type]').selectOption(type);await tx.locator('[name=fund]').fill(fund);await tx.locator('[name=units]').fill(String(units));await tx.locator('[name=unitPrice]').fill(String(price));await tx.locator('[name=source]').fill('TEST / SYNTHETIC statement');await tx.locator('button.primary').click();await expect(page.locator('#toast')).toContainText('recorded')};
 await addTx('2025-10-01','premium',A,1000,1.44);await addTx('2025-10-01','premium',B,200,3.2);
 await expect(dlg.locator('.cockpit-facts')).toContainText('S$2,080.00');// 1,440 + 640 invested
 // No price recorded yet for either fund → value stays unknown (never invented).
 await expect(dlg.locator('.warning-inline')).toContainText('No recorded price');
 // Add the dated GreatLink catalogue bid prices (07/10/2026).
 await dlg.locator('summary',{hasText:'Prices'}).evaluate(s=>s.parentElement.open=true);
 await dlg.locator('[data-import-prices]').click();await expect(page.locator('#toast')).toContainText('2 catalogue price(s) added');
 const value=1000*1.515+200*3.653;// 2,245.60
 await expect(dlg.locator('.cockpit-facts')).toContainText('S$2,245.60');await expect(dlg.locator('.cockpit-facts')).toContainText('07/10/2026');
 await expect(dlg.locator('.cockpit-facts')).toContainText('S$165.60');// gain
 await expect(dlg.locator('.warning-inline')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await dlg.screenshot({path:join(ARTIFACTS,'ilp-funds-390.png')});
 expect(await dlg.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);await page.setViewportSize({width:1280,height:900});
 await dlg.locator('[data-use-value]').click();await expect(dlg.locator('[data-use-value]')).toContainText('Confirm: replace recorded account value with S$2,245.60 as at 07/10/2026');
 await expect(dlg).toContainText('Account value now: Unknown');// not changed by the first click
 await dlg.locator('[data-use-value]').click();await expect(page.locator('#toast')).toContainText('account value updated');
 await dlg.locator('summary',{hasText:'Change history'}).click();await expect(dlg.locator('details',{hasText:'Change history'})).toContainText('account value adopted · was Unknown');
 await expect(dlg).toContainText('Account value now: S$2,245.60 · 07/10/2026');
 await dlg.locator('[data-close]').click();
 // Persisted after reload.
 await page.reload();await unlock(page);
 await nav(page,'clients');await page.locator('#main [data-person]').first().click();await tab(page,'overview');
 await page.locator('.policy-row.managed',{hasText:'Synthetic ILP plan'}).locator('[data-policy-funds]').click();
 await expect(dlg.locator('.cockpit-facts')).toContainText('S$2,245.60');
 expect(value).toBeCloseTo(2245.6,2);expect(errors).toEqual([]);
});
