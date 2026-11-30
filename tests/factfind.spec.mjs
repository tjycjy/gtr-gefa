// Owner defect §8: Financial facts step grouped in interview order; no field removed.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,ARTIFACTS,clientAction} from './lib.mjs';
import {join} from 'node:path';

test('fact-find groups follow income → expenses → assets → CPF → investment goals → protection',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Fact order',facts:{income:['known',80000]}});
 await clientAction(page,'cockpitEdit');await page.click('[data-step=finances]');
 const legends=await page.locator('[data-panel=finances] .fact-group legend').allInnerTexts();
 expect(legends.map(t=>t.replace(/^\d+\s*/,''))).toEqual(['Income','Expenses','Assets & liabilities','CPF & retirement','Investment goals','Protection','Notes & documents']);
 const group=g=>page.locator(`[data-fact-group="${g}"]`);
 for(const [g,names] of Object.entries({'Income':['incomeAmount','grossSalaryAmount'],'Expenses':['expensesAmount'],'Assets & liabilities':['savingsAmount','liabilitiesAmount'],'CPF & retirement':['cpfOaAmount','retirement'],'Investment goals':['goalTargetAmount','investmentCostAmount'],'Protection':['coverAmount','ciCoverAmount','deathMultiplier']}))
  for(const n of names)await expect(group(g).locator(`[name=${n}]`)).toHaveCount(1);
 await expect(page.locator('[data-panel=finances] details')).toHaveCount(0);
 // Income saved earlier is still there; a value entered in a regrouped field persists.
 await expect(group('Income').locator('[name=incomeAmount]')).toHaveValue('80000');
 await group('Expenses').locator('[name=expensesState]').selectOption('known');await group('Expenses').locator('[name=expensesAmount]').fill('3500');
 await page.setViewportSize({width:390,height:844});await group('Income').screenshot({path:join(ARTIFACTS,'factfind-income-390.png')});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await page.locator('#sheet button:has-text("Save encrypted record")').click();
 await clientAction(page,'cockpitEdit');await page.click('[data-step=finances]');
 await expect(group('Expenses').locator('[name=expensesAmount]')).toHaveValue('3500');
 expect(errors).toEqual([]);
});
