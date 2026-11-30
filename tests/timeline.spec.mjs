// Life & retirement timeline through the real UI: slider, milestones, CPF LIFE estimate, couple view,
// saved scenario and comparison. Synthetic data only.
import {test,expect} from '@playwright/test';
import * as D from './data.mjs';
import {unlock,createPerson,openPerson,openHousehold,pickPerson,setMember,tab,ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';

test('timeline: slider, milestones, CPF LIFE estimate, couple view, saved comparison',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 for(const p of [D.adultA,D.adultB])await createPerson(page,p);
 await openPerson(page,D.A);await openHousehold(page);
 await page.fill('[name=householdName]','TEST / SYNTHETIC Couple');
 const rows=page.locator('#householdMembers > *');
 await setMember(rows.nth(0),D.A,'self');
 await setMember(rows.nth(1),D.B,'spouse');
 await page.locator('#householdForm button[type=submit]').click();
 await expect(page.locator('#main strong',{hasText:'TEST / SYNTHETIC Couple'})).toBeAttached();
 await tab(page,'plan');
 const panel=page.locator('.timeline-panel');
 await expect(panel).toBeVisible();
 await expect(panel.locator('.tl-chart')).toBeVisible();
 const slider=panel.locator('[data-tl-age]');
 // Adult A born 14 Mar 1986: age 40 on 13 Oct 2026; turns 55 in 2041 (sums not yet announced).
 await expect(slider).toHaveAttribute('min','40');
 await slider.fill('55');
 await expect(panel.locator('[data-tl-caption]')).toContainText('Age 55 · 2041');
 await expect(panel).toContainText('Not yet announced');
 await expect(panel.locator('.tl-events')).toContainText('Turns 55');
 // CPF LIFE estimate entered by the adviser appears from 65 only.
 await panel.locator('summary:has-text("Assumptions")').click();
 await panel.locator('[name=cpfLifeMonthly]').fill('1780');await panel.locator('[name=cpfLifeMonthly]').dispatchEvent('change');
 await panel.locator('[data-tl-age]').fill('64');
 await expect(panel.locator('.tl-readout')).toContainText('From 65');
 await panel.locator('[data-tl-age]').fill('66');
 await expect(panel.locator('.tl-readout')).toContainText('S$21,360');
 // Couple view adds Adult B by calendar year.
 await panel.getByRole('radio',{name:'Couple'}).click();
 await expect(panel.locator('.tl-readout')).toContainText('Household income');
 await expect(panel.locator('[data-tl-caption]')).toContainText('Adult B');
 for(const [w,h] of [[1440,900],[834,1194],[390,844]]){await page.setViewportSize({width:w,height:h});await panel.scrollIntoViewIfNeeded();await page.screenshot({path:join(ARTIFACTS,`timeline-${w}.png`)});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),`no overflow at ${w}`).toBeLessThanOrEqual(0)}
 await page.setViewportSize({width:1440,height:900});
 // Save, reload and compare.
 await panel.locator('[data-tl-save]').click();
 await expect(page.locator('#toast')).toContainText('Timeline scenario saved');
 await page.reload();await unlock(page);await openPerson(page,D.A);await tab(page,'plan');
 const again=page.locator('.timeline-panel');
 await again.locator('[data-tl-compare]').selectOption({index:1});
 await expect(again.locator('.tl-line.compare')).toBeAttached();
 await expect(again.locator('.tl-legend')).toContainText('timeline');
 expect(errors).toEqual([]);
});
