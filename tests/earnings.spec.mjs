// Performance & Earnings dashboard: forecast, recognised and paid stay distinct; reconciliation
// lives in its own sheet; corrections need a reason and keep audit history.
import {test,expect} from '@playwright/test';
import {unlock,ARTIFACTS,fillDate,nav} from './lib.mjs';
import {join} from 'node:path';

test('earnings dashboard and GE reconciliation sheet',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const open=async()=>{await nav(page,'tools');await page.click('[data-page=commission]');await expect(page.locator('.earn-summary')).toBeVisible()};
 await open();
 const card=cls=>page.locator(`.earn-card.${cls}`);
 await expect(card('recognised')).toContainText('Not recorded');
 await expect(page.locator('#geActualForm')).toBeHidden();
 await page.click('#openReconcile');
 const sheet=page.locator('#reconcileSheet');await expect(sheet).toBeVisible();
 await sheet.locator('#gePeriod').fill('2026-10');await sheet.locator('#gePeriod').dispatchEvent('change');
 await expect(sheet.locator('[name=correctionReason]')).toHaveCount(0);
 await sheet.locator('[name=source]').fill('TEST / SYNTHETIC statement Oct');await fillDate(sheet,'sourceDate','2026-10-08');
 await sheet.locator('[name=fyc]').fill('3920');await sheet.locator('[name=fyp]').fill('19600');await sheet.locator('[name=paidCommission]').fill('3610');
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(ARTIFACTS,'earnings-sheet-1440.png')});
 await sheet.locator('button:has-text("Save statement figures")').click();
 await expect(card('recognised')).toContainText('S$3,920');
 await expect(card('paid')).toContainText('S$3,610');
 await expect(card('forecast')).toContainText('S$0');
 await expect(card('paid')).toContainText('From GE statements');
 // Correction path.
 await page.click('#openReconcile');await sheet.locator('#gePeriod').fill('2026-10');await sheet.locator('#gePeriod').dispatchEvent('change');
 await expect(sheet.locator('[name=fyc]')).toHaveValue('3920');
 await sheet.locator('[name=fyc]').fill('4000');
 await sheet.locator('[name=correctionReason]').evaluate(el=>el.removeAttribute('required'));
 await sheet.locator('button:has-text("Save correction")').click();
 await expect(sheet.locator('#geActualStatus')).not.toBeEmpty();
 await sheet.locator('[name=correctionReason]').fill('Synthetic corrected statement');
 await sheet.locator('button:has-text("Save correction")').click();
 await expect(card('recognised')).toContainText('S$4,000');
 // Goal progress uses paid only.
 await page.click('#editGoals');await page.locator('#earningsSettings [name=annualGoal]').fill('60000');
 await page.locator('#earningsSettings button[type=submit]').click();
 await expect(page.locator('.earn-target').first()).toContainText('S$3,610 / S$60,000');
 // Award criteria from an official schedule; progress from recognised statement totals.
 await page.click('#addAward');const aw=page.locator('#awardForm');
 await aw.locator('[name=award]').selectOption('MDRT');await aw.locator('[name=measure]').selectOption('recognised_fyc');await aw.locator('[name=threshold]').fill('80000');
 await aw.locator('[name=source]').evaluate(el=>el.removeAttribute('required'));await aw.locator('button[type=submit]').click();await expect(page.locator('#awardStatus')).toContainText('official schedule');
 await aw.locator('[name=source]').fill('TEST / SYNTHETIC MDRT schedule 2026');await aw.locator('button[type=submit]').click();
 await expect(page.locator('#awardsCard')).toContainText('MDRT · 2026');await expect(page.locator('#awardsCard')).toContainText('5%');
 await page.reload();await unlock(page);await open();
 await expect(card('recognised')).toContainText('S$4,000');
 await page.click('#openReconcile');await expect(sheet).toContainText('1 correction(s) kept in history');await page.click('#closeReconcile');
 for(const [w,h] of [[1440,900],[834,1194],[390,844]]){await page.setViewportSize({width:w,height:h});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:join(ARTIFACTS,`earnings-${w}.png`),fullPage:w===1440});
  const wide=await page.evaluate(()=>{const vw=document.documentElement.clientWidth;return [...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>vw+1&&getComputedStyle(el).position!=='fixed').slice(-3).map(el=>`${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)}`)});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),`no overflow at ${w}: ${wide.join(' | ')}`).toBeLessThanOrEqual(0)}
 expect(errors).toEqual([]);
});
