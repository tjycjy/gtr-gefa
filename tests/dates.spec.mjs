// Owner defect §4: DD/MM/YYYY entry and display everywhere; ISO storage unchanged; never MM/DD.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,addPolicy,tab,fillDate,ARTIFACTS,nav} from './lib.mjs';
import {join} from 'node:path';

test('DD/MM/YYYY entry, picker, validation, persistence and display',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Dates',facts:{income:['known',90000]}});
 await addPolicy(page,{category:'death',productName:'Date check plan',premiumAmount:1200,sumAssured:100000,firstPaymentDate:'2026-01-05',premiumDueDate:'2027-01-05'});
 const row=page.locator('.policy-row.managed',{hasText:'Date check plan'});
 await row.locator('[data-policy]').click();
 const form=page.locator('#policyForm');
 const due=form.locator('.date-field:has([name=premiumDueDate]) .date-text');
 // Stored ISO round-trips into the DD/MM/YYYY field; the hidden native input keeps ISO.
 await expect(due).toHaveValue('05/01/2027');
 await expect(form.locator('[name=premiumDueDate]')).toHaveValue('2027-01-05');
 // 05/01 is 5 January, never May 1. US order and impossible dates are rejected.
 for(const bad of ['01/13/2027','31/02/2027','2027-01-05']){
  await due.fill(bad);await due.press('Tab');
  expect(await due.evaluate(el=>el.validationMessage)).toContain('DD/MM/YYYY');
 }
 await fillDate(form,'premiumDueDate','2028-02-29');
 await expect(form.locator('[name=premiumDueDate]')).toHaveValue('2028-02-29');
 expect(await due.evaluate(el=>el.validationMessage)).toBe('');
 // Calendar button opens the native picker without errors; programmatic sets resync the text.
 await form.locator('.date-field:has([name=premiumDueDate]) .date-pick').click();await page.keyboard.press('Escape');
 await form.locator('[name=premiumDueDate]').evaluate(el=>{el.value='2028-03-01'});
 await expect(due).toHaveValue('01/03/2028');
 await fillDate(form,'premiumDueDate','2028-02-29');
 await form.locator('button:has-text("Save structured policy")').click();
 await expect(page.locator('#policyForm')).toHaveCount(0);
 // Display after save and after reload is DD/MM/YYYY; no ISO dates or month names leak into the row.
 const check=async()=>{const text=await page.locator('.policy-row.managed',{hasText:'Date check plan'}).innerText();
  expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);expect(text).not.toMatch(/\b(Jan|Feb|Mar)\b/);};
 await check();
 await page.reload();await unlock(page);
 await nav(page,'clients');await page.locator('#main [data-person]').first().click();await tab(page,'overview');
 await check();
 await page.locator('.policy-row.managed',{hasText:'Date check plan'}).locator('[data-policy-view]').click();
 const view=page.locator('dialog.policy-view');await expect(view).toContainText('29/02/2028');await expect(view).not.toContainText('2028-02-29');
 await view.locator('[data-close]').click();
 await page.setViewportSize({width:390,height:844});await page.click('#addPolicy');
 const dates=page.locator('#policyForm .date-field').first();await dates.scrollIntoViewIfNeeded();
 const box=await dates.boundingBox();expect(box.x+box.width).toBeLessThanOrEqual(390);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.locator('#policyForm').screenshot({path:join(ARTIFACTS,'dates-policy-form-390.png')});
 expect(errors).toEqual([]);
});
