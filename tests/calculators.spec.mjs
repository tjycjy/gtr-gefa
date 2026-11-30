// Owner defect §10: standalone calculator hub, Shield Premium Projector as calculator 10,
// Singapore Property Investment Calculator as calculator 11.
import {test,expect} from '@playwright/test';
import {unlock,nav,createPerson,tab,ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';

test('tools hub is standalone; property calculator matches IRAS/MAS hand calculations',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Calc client',facts:{income:['known',120000]}});
 await nav(page,'tools');
 await expect(page.locator('#main [data-page=premiumprojector]')).toHaveCount(0);
 const tiles=page.locator('#main .tool-tile[data-page=calculators]');await expect(tiles).toHaveCount(11);
 await expect(tiles.nth(9)).toContainText('Shield Premium Projector');await expect(tiles.nth(10)).toContainText('Property Investment');
 await tiles.nth(0).click();
 // Every one of the 11 calculators opens standalone and produces a result without an error.
 for(const id of ['compound','time','roi','tax','cpf','salary','retirement','goal','premium','shield','property']){
  await page.click(`#main button[data-calc=${id}]:not([data-page])`);
  if(id==='shield'){await expect(page.locator('#calcPanel')).toContainText('Shield Premium Projector');await expect(page.locator('#calcPanel')).toContainText('S$');continue}
  await expect(page.locator('#calcOutput .calc-results')).toBeVisible();await expect(page.locator('#calcOutput .calc-error')).toHaveCount(0);
 }
 await page.click('#main button[data-calc=compound]:not([data-page])');
 // Standalone: no client selection, loading or saving.
 await expect(page.locator('.calc-intro')).toContainText('Standalone');
 for(const sel of ['#calcClient','#saveCalc','#prefillCalc','#calcHistory'])await expect(page.locator(sel)).toHaveCount(0);
 // Calculator 10 inside the studio.
 await page.click('#main button[data-calc=shield]:not([data-page])');
 await expect(page.locator('#calcPanel')).toContainText('Shield Premium Projector');await expect(page.locator('#shieldClient')).toHaveCount(0);
 // Calculator 11: S$1.5M, 2nd property, Singapore citizen, 75% requested with one outstanding loan → LTV 45%.
 await page.click('#main button[data-calc=property]:not([data-page])');
 const form=page.locator('#calcForm');
 await form.locator('[name=price]').fill('1500000');await form.locator('[name=propertyCount]').selectOption('2');await form.locator('[name=outstandingLoans]').selectOption('1');
 await form.locator('[name=holdYears]').fill('3');
 const out=page.locator('#calcOutput');
 await expect(out).toContainText("Buyer's stamp duty (BSD)S$44,600");// 1,800+3,600+19,200+20,000 on 1.5M
 await expect(out).toContainText('Additional BSD (ABSD)S$300,000');// 20%
 await expect(out).toContainText('S$675,000 · 45%');// loan capped at the 45% limit
 await expect(out).toContainText('(8%)');// SSD within 3 years for acquisitions from 4 Jul 2025
 await expect(out).toContainText('IRAS');await expect(out).toContainText('MAS');
 // Unsupported areas are labelled, not silently assumed.
 const limits=out.locator('.prop-limits');for(const t of ['CPF usage','MSR','HDB concessionary loan','TDSR'])await expect(limits).toContainText(t);
 await expect(limits.locator('tr',{hasText:'CPF usage'})).toContainText('not modelled');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await out.screenshot({path:join(ARTIFACTS,'property-calculator-390.png')});
 await page.setViewportSize({width:1280,height:900});
 // From a client workspace the studio is linked to that client only and can save.
 await nav(page,'clients');await page.locator('#main [data-person]').first().click();
 await tab(page,'calculators');await page.click('[data-open-calculators]');
 await expect(page.locator('.calc-intro')).toContainText('Calc client');
 await page.click('#main button[data-calc=property]:not([data-page])');
 await page.fill('#calcLabel','Property scenario A');await page.click('#saveCalc');
 await expect(page.locator('#calcHistory')).toContainText('Property scenario A');
 // Back to the hub: standalone again.
 await nav(page,'tools');await tiles.nth(10).click();await expect(page.locator('#saveCalc')).toHaveCount(0);
 expect(errors).toEqual([]);
});
