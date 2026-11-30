// Owner UAT §5: commission forecasting by premium frequency and policy year, a payment-run calendar with
// working-day adjustment, and forecast / collected / recognised / paid / adjustments kept apart.
// Rates are the owner's illustrative 48% / 15% / 5% assumption, entered as an adviser assumption (not GEFA).
import {test,expect} from '@playwright/test';
import {unlock,createPerson,fillDate,writeEvidence,ARTIFACTS,nav} from './lib.mjs';
import {join} from 'node:path';

const CLIENT='TEST / SYNTHETIC Commission Client';
test('commission forecast: monthly vs annual, policy-year rates, collected vs unpaid, runs, statements',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-10-14T10:00:00+08:00'));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:CLIENT});
 const open=async()=>{await nav(page,'tools');await page.click('[data-page=commission]');await expect(page.locator('#commissionForecast')).toBeVisible()};
 await open();
 const panel=page.locator('#commissionForecast');
 // Schedule: adviser assumption, by policy year.
 await panel.locator('#commissionSetupOpen').click();
 const setup=page.locator('#commissionSetup'),sf=setup.locator('#scheduleForm');
 await sf.locator('[name=label]').fill('SYNTHETIC illustrative schedule');await sf.locator('[name=channel]').selectOption('assumption');
 await sf.locator('[name=pct0]').fill('48');
 await sf.locator('[name=from1]').fill('2');await sf.locator('[name=to1]').fill('2');await sf.locator('[name=pct1]').fill('15');
 await sf.locator('[name=from2]').fill('3');await sf.locator('[name=pct2]').fill('5');
 await sf.locator('button:has-text("Save schedule")').click();
 await expect(page.locator('#toast')).toContainText('Encrypted');
 // A GEFA schedule cannot be saved without its document.
 await panel.locator('#commissionSetupOpen').click();
 await sf.locator('[name=label]').fill('x');await sf.locator('[name=channel]').selectOption('GEFA');await sf.locator('[name=pct0]').fill('40');
 await sf.locator('button:has-text("Save schedule")').click();await expect(sf.locator('[data-error]')).toContainText('document name and date');
 await setup.locator('[data-close]').click();
 // Cases: annual, monthly, two-monthly (all new, first premium 20/10/2026) and a monthly case in its second year.
 const addCase=async({title,frequency,premium,start})=>{
  await page.locator('.section-head [data-new=production]').click();
  const f=page.locator('#productionForm');
  await f.locator('[name=title]').fill(title);await f.locator('[name=caseStatus]').selectOption('ISSUED');await f.locator('[name=month]').fill(start.slice(0,7));
  await f.locator('[name=scheduleId]').selectOption({label:'SYNTHETIC illustrative schedule · adviser assumption'});await f.locator('[name=forecastFrequency]').selectOption(frequency);
  await f.locator('[name=instalmentPremium]').fill(String(premium));await fillDate(f,'policyStartDate',start);await f.locator('[name=premiumTermYears]').fill('10');
  await f.locator('button:has-text("Save private case")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 };
 await addCase({title:'SYNTHETIC annual case',frequency:'annual',premium:12000,start:'2026-10-20'});
 await addCase({title:'SYNTHETIC monthly case',frequency:'monthly',premium:1000,start:'2026-10-20'});
 await addCase({title:'SYNTHETIC two-monthly case',frequency:'bimonthly',premium:2000,start:'2026-10-20'});
 await addCase({title:'SYNTHETIC year-two case',frequency:'monthly',premium:500,start:'2025-11-05'});
 const monthRow=m=>page.locator('#commissionMonthly tbody tr',{hasText:m});
 // Run date: 25/10/2026 is a Sunday. Convention not confirmed → nominal date with a flag.
 await expect(panel.locator('.commission-kpis')).toContainText('25/10/2026');
 await expect(panel.locator('.commission-calendar')).toContainText('working-day convention is not confirmed');
 // Set the convention to next working day → 26/10/2026.
 await panel.locator('#commissionSetupOpen').click();
 await setup.locator('#runsForm [name=adjustment]').selectOption('next_working_day');await setup.locator('#runsForm button:has-text("Save payment runs")').click();
 await expect(panel.locator('.commission-kpis')).toContainText('26/10/2026');
 // Annual S$12,000 → S$5,760 once; monthly S$1,000 → S$480 each; two-monthly S$2,000 → S$960 each.
 const cal=panel.locator('.commission-calendar');
 const inst=(title,due)=>cal.locator('tr',{hasText:title}).filter({hasText:due});
 await expect(inst('SYNTHETIC annual case','20/10/2026')).toContainText('S$5,760');
 await expect(inst('SYNTHETIC monthly case','20/10/2026')).toContainText('S$480');await expect(inst('SYNTHETIC monthly case','20/11/2026')).toContainText('S$480');
 await expect(inst('SYNTHETIC two-monthly case','20/12/2026')).toContainText('S$960');await expect(cal.locator('tr',{hasText:'SYNTHETIC two-monthly case'}).filter({hasText:'20/11/2026'})).toHaveCount(0);
 // Policy year 2 (from 05/11/2026) uses the 15% rate; the 05/10/2026 instalment is unpaid and overdue.
 await expect(inst('SYNTHETIC year-two case','05/11/2026')).toContainText('2 · renewal');await expect(inst('SYNTHETIC year-two case','05/11/2026')).toContainText('15%');await expect(inst('SYNTHETIC year-two case','05/11/2026')).toContainText('S$75');
 await expect(inst('SYNTHETIC year-two case','05/10/2026')).toContainText('Overdue · not collected');
 // October: forecast 5,760 + 480 + 960 = 7,200 in the 26/10 run.
 await expect(monthRow('Oct 26')).toContainText('S$7,200');
 await expect(panel.locator('.commission-kpis')).toContainText('S$7,200');
 // Mark the overdue instalment collected → collected, awaiting statement (not recognised).
 await cal.evaluate(d=>d.open=true);// the calendar is folded since 17 Nov
 await inst('SYNTHETIC year-two case','05/10/2026').locator('[data-collect]').click();
 const cf=inst('SYNTHETIC year-two case','05/10/2026').locator('.collect-form');await fillDate(cf,'collectedOn','2026-10-06');await cf.locator('button:has-text("Save")').click();
 await expect(inst('SYNTHETIC year-two case','05/10/2026')).toContainText('Collected · awaiting statement');
 await expect(monthRow('Oct 26')).toContainText('S$500');// column 2: premium collected
 await expect(panel.locator('.earn-card.tone-recognised')).toContainText('S$0');
 // Official statement line for the annual case: recognised and paid appear in their own columns; forecast unchanged.
 await panel.locator('#statementLineOpen').click();
 const sl=page.locator('#statementLineForm');await sl.locator('[name=caseId]').selectOption({label:`SYNTHETIC annual case · ${CLIENT}`});
 await fillDate(sl,'statementDate','2026-10-31');await sl.locator('[name=source]').fill('TEST / SYNTHETIC GE statement Oct 2026');
 await sl.locator('[name=recognisedFyc]').fill('5000');await sl.locator('[name=paidCommission]').fill('4500');await sl.locator('[name=adjustment]').fill('-100');
 await sl.locator('button:has-text("Save statement line")').click();
 const oct=monthRow('Oct 26');
 await expect(oct.locator('td').nth(3)).toHaveText('S$7,200');await expect(oct.locator('td').nth(4)).toHaveText('S$5,000');await expect(oct.locator('td').nth(5)).toHaveText('S$4,500');await expect(oct.locator('td').nth(6)).toHaveText('-S$100');
 await expect(panel.locator('.earn-card.tone-recognised')).toContainText('S$5,000');await expect(panel.locator('.earn-card.tone-paid')).toContainText('S$4,500');
 await expect(panel).toContainText('not a verified GEFA schedule');
 for(const [w,h] of [[1440,900],[834,1194],[390,844]]){await page.setViewportSize({width:w,height:h});await panel.screenshot({path:join(ARTIFACTS,`commission-${w}.png`)});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),`no page overflow at ${w}`).toBeLessThanOrEqual(0)}
 await page.setViewportSize({width:1280,height:900});
 // Correcting a statement line voids it with a reason (kept in history).
 await panel.locator('summary:has-text("Case statement lines")').click();
 await panel.locator('[data-void-line]').click();const vf=panel.locator('.list-row form');await vf.locator('[name=reason]').fill('Keyed against the wrong case');await vf.locator('button:has-text("Void line")').click();
 await expect(monthRow('Oct 26').locator('td').nth(4)).toHaveText('—');
 await panel.locator('summary:has-text("Case statement lines")').click();await expect(panel.locator('.list-row.voided')).toContainText('Keyed against the wrong case');
 // Scenario assumptions change forecasts only.
 await panel.locator('#commissionSetupOpen').click();await setup.locator('#scenarioForm [name=persistencyPercent]').fill('50');await setup.locator('#scenarioForm button').click();
 await expect(monthRow('Oct 26').locator('td').nth(3)).toHaveText('S$3,600');
 await expect(panel.locator('.earn-card.tone-paid')).toContainText('S$0');
 writeEvidence('commission-monthly.txt',await page.locator('#commissionMonthly').innerText());
 expect(errors).toEqual([]);
});
