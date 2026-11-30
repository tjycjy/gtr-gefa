// Owner defect §12: FYC/FYP goals with monthly goal-vs-actual charts, Home access, PB2/PB3/Convention award types.
import {test,expect} from '@playwright/test';
import {unlock,fillDate,ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';

test('sales goals: set, compare against statements, open from Home; extra award types',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const year=await page.evaluate(()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'}).slice(0,4));
 // Since 17 Nov goals live on Earnings only; Home's green commission card has the "Earnings" door.
 await page.locator('.fh-month [data-page=commission]').first().click();
 const card=page.locator('#salesGoalsCard');await expect(card).toContainText(`Sales goals · ${year}`);
 // A statement for January.
 await page.click('#openReconcile');const sheet=page.locator('#reconcileSheet');
 await sheet.locator('#gePeriod').fill(`${year}-01`);await sheet.locator('#gePeriod').dispatchEvent('change');
 await sheet.locator('[name=source]').fill('TEST / SYNTHETIC statement Jan');await fillDate(sheet,'sourceDate',`${year}-02-05`);
 await sheet.locator('[name=fyc]').fill('9000');await sheet.locator('[name=fyp]').fill('30000');await sheet.locator('[name=paidCommission]').fill('8000');
 await sheet.locator('button:has-text("Save statement figures")').click();await expect(page.locator('.earn-card.recognised')).toContainText('S$9,000');
 // Goals: annual FYC 120k, FYP 400k, March FYC set explicitly.
 await card.locator('#editSalesGoals').click();const form=card.locator('#salesGoalsForm');
 await form.locator('[name=annualFyc]').fill('120000');await form.locator('[name=annualFyp]').fill('400000');
 await form.locator('summary').click();await form.locator('[name=fyc3]').fill('20000');
 await form.locator('button.primary').click();
 await expect(card.locator('.production-goal').first()).toContainText('S$9,000 / S$120,000 · 7.5%');
 await expect(card.locator('.production-goal').nth(1)).toContainText('S$30,000 / S$400,000 · 7.5%');
 const fyc=card.locator('.goal-chart').first();
 await expect(fyc.locator('.goal-col').nth(0)).toHaveAttribute('title','Jan: S$9,000 of S$10,000 (even phasing)');
 await expect(fyc.locator('.goal-col').nth(2)).toHaveAttribute('title','Mar: — of S$20,000');
 await expect(fyc.locator('.goal-mark').nth(2)).not.toHaveClass(/phased/);
 for(const w of [1440,390]){await page.setViewportSize({width:w,height:900});await card.screenshot({path:join(ARTIFACTS,`sales-goals-${w}.png`)});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(w)}
 await page.setViewportSize({width:1280,height:900});
 // Award types include PB2, PB3 and Convention (thresholds still adviser-entered with a source).
 await page.click('#addAward');const award=page.locator('#awardForm [name=award]');
 for(const a of ['MDRT','GELAC','Dragon Award','PB2','PB3','Convention'])await expect(award.locator('option',{hasText:a})).toHaveCount(1);
 // Goals persist after reload (shown on Earnings).
 await page.reload();await unlock(page);await page.locator('.fh-month [data-page=commission]').first().click();
 await expect(page.locator('#salesGoalsCard .production-goal').first()).toContainText('S$9,000 / S$120,000 · 7.5%');
 expect(errors).toEqual([]);
});
