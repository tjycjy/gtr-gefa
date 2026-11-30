// Owner decision 14 Oct 2026: configurable premium follow-up (servicing reminder, not a lapse rule) and
// GELS schedule / GEFA equivalence owner-confirmed rates, imported from a private file. Synthetic data only.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,openPerson,addPolicy,nav,fillDate,ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';

const CLIENT='TEST / SYNTHETIC Premium Client';
test('premium follow-up: overdue days, reminders, mark paid, configurable window; GELS/GEFA equivalence import',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-10-14T10:00:00+08:00'));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:CLIENT});
 await addPolicy(page,{category:'accident',productName:'SYNTHETIC Accident Plan',premiumFrequency:'monthly',premiumAmount:120,firstPaymentDate:'2026-06-20',premiumDueDate:'2026-07-20',sumAssured:100000});
 await nav(page,'planner');
 const card=page.locator('#plannerPremiums');
 await expect(card).toContainText('not a policy grace period or a lapse rule');
 // 20/07 (86 days), 20/08 (55), 20/09 (24) unpaid; 20/10 upcoming in 6 days; 20/06 is outside the 90-day window.
 const row=due=>card.locator('.premium-row',{hasText:`Due ${due}`});
 await expect(row('20/07/2026')).toContainText('86 days overdue');await expect(row('20/08/2026')).toContainText('55 days overdue');await expect(row('20/09/2026')).toContainText('24 days overdue');
 await expect(row('20/10/2026')).toContainText('In 6 days');await expect(row('20/06/2026')).toHaveCount(0);
 await expect(card.locator('.premium-summary')).toContainText('CLIENTS TO FOLLOW UP1');
 await expect(card).toContainText(`${CLIENT} (3 unpaid, 86 days)`);
 await page.screenshot({path:join(ARTIFACTS,'premium-followup-1280.png'),fullPage:false});
 // Remind me → a follow-up task due today, linked to the client; the button then disappears.
 await row('20/09/2026').locator('[data-remind]').click();
 await expect(page.locator('#plannerTasks')).toContainText('Follow up premium · SYNTHETIC Accident Plan · due 20/09/2026');
 await expect(row('20/09/2026')).toContainText('follow-up task on 14/10/2026');await expect(row('20/09/2026').locator('[data-remind]')).toHaveCount(0);
 // Mark paid (append-only).
 await row('20/08/2026').locator('[data-mark-paid]').click();const f=row('20/08/2026').locator('.collect-form');await fillDate(f,'paidOn','2026-08-22');await f.locator('button:has-text("Save")').click();
 await expect(card.locator('.premium-summary')).toContainText('OVERDUE2');await expect(card.locator('details')).toContainText('Paid 22/08/2026');
 // Configurable window: 30 days leaves only 20/09 overdue.
 await card.locator('#servicingSettingsToggle').click();await card.locator('[name=monitorDays]').fill('30');await card.locator('#servicingSettings button').click();
 await expect(card).toContainText('last 30 days');await expect(row('20/07/2026')).toHaveCount(0);await expect(card.locator('.premium-summary')).toContainText('OVERDUE1');
 // Home summary.
 await nav(page,'home');await expect(page.locator('.home-premium-watch')).toContainText('1 premium(s) unpaid');
 // Equivalence schedule import (synthetic file; real rates stay in the owner's private file).
 await nav(page,'tools');await page.click('[data-page=commission]');
 await page.locator('#commissionSetupOpen').click();
 const file={format:'ALFRED-COMMISSION-SCHEDULES-V1',schedules:[{label:'SYNTHETIC Accident Plan schedule',channel:'GELS_GEFA_EQ',product:'SYNTHETIC Accident Plan',term:'Regular',source:'Synthetic GELS listing',sourceDate:'2026-06-09',page:'Table C',rates:[{fromYear:1,percent:20}],beyondTable:'Payable throughout the premium term.'}]};
 await page.locator('#scheduleImport').setInputFiles({name:'synthetic-schedules.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await expect(page.locator('#toast')).toContainText('Encrypted');
 await page.locator('#commissionSetupOpen').click();
 await expect(page.locator('#commissionSetup')).toContainText('GELS schedule / GEFA equivalence owner-confirmed');await expect(page.locator('#commissionSetup')).toContainText('Payable throughout the premium term.');
 await page.locator('#scheduleImport').setInputFiles({name:'synthetic-schedules.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await expect(page.locator('#scheduleImportStatus')).toContainText('No new schedules');
 await page.locator('#commissionSetup [data-close]').click();
 // A case linked to the policy uses the schedule; premiums marked paid on the policy count as collected.
 await page.locator('.section-head [data-new=production]').click();const pf=page.locator('#productionForm');
 await pf.locator('[name=clientId]').selectOption({label:CLIENT});await pf.locator('[name=title]').fill('SYNTHETIC accident case');await pf.locator('[name=caseStatus]').selectOption('ISSUED');await pf.locator('[name=month]').fill('2026-06');
 await pf.locator('[name=policyId]').selectOption({index:1});await pf.locator('[name=scheduleId]').selectOption({label:'SYNTHETIC Accident Plan schedule · GELS schedule / GEFA equivalence owner-confirmed'});
 await pf.locator('button:has-text("Save private case")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 const panel=page.locator('#commissionForecast');
 await expect(panel).toContainText('GELS schedule / GEFA equivalence owner-confirmed');await expect(panel).toContainText('not independently verified GEFA documentation');await expect(panel).toContainText('Payment dates are provisional');
 const inst=due=>panel.locator('.commission-calendar tr',{hasText:'SYNTHETIC accident case'}).filter({hasText:due});
 await expect(inst('20/08/2026')).toContainText('Collected · awaiting statement');await expect(inst('20/10/2026')).toContainText('S$24');await expect(inst('20/10/2026')).toContainText('20%');
 await panel.screenshot({path:join(ARTIFACTS,'commission-equivalence-1280.png')});
 expect(errors).toEqual([]);
});
