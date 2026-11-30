// Redesigned appointment sheet: progressive disclosure must still save the same data.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,openPerson,ARTIFACTS,fillDateTime,nav} from './lib.mjs';
import {join} from 'node:path';

test('appointment sheet: primary fields, repeat disclosure, day picker, persistence',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Meeting Client'});
 await page.click('#cockpitMeeting');
 const form=page.locator('#meetingForm');
 await expect(form.locator('.appt-primary')).toBeVisible();
 await expect(form.locator('.appt-advanced')).toBeHidden();
 await expect(form.locator('.appt-more-body')).toBeHidden();
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(ARTIFACTS,'appointment-1440-collapsed.png')});
 await form.locator('[name=title]').fill('Synthetic annual review');
 // Date and time entry in DD/MM/YYYY; US order is rejected; ISO is stored.
 const dt=form.locator('.datetime-field:has([name=startsAt])');
 await dt.locator('.date-text').fill('10/19/2026');await dt.locator('.date-text').press('Tab');
 expect(await dt.locator('.date-text').evaluate(el=>el.validationMessage)).toContain('DD/MM/YYYY');
 await fillDateTime(form,'startsAt','2026-10-19T14:30');
 await expect(form.locator('[name=startsAt]')).toHaveValue('2026-10-19T14:30');await expect(dt.locator('.date-text')).toHaveValue('19/10/2026');
 await form.getByRole('button',{name:'45 min'}).click();
 await expect(form.locator('[name=durationMinutes]')).toHaveValue('45');
 await form.getByRole('radio',{name:'Online'}).click();
 await expect(form.locator('[name=locationCategory]')).toHaveValue('online');
 await form.getByRole('radio',{name:'Weekly'}).click();
 await expect(form.locator('.appt-advanced')).toBeVisible();
 await expect(form.locator('.day-picker-set')).toBeVisible();
 await form.getByRole('checkbox',{name:'Monday'}).check();await form.getByRole('checkbox',{name:'Wednesday'}).check();
 await form.locator('[name=repeatCount]').fill('4');
 await form.locator('summary:has-text("More options")').click();
 await form.locator('[name=reminderMinutesBefore]').selectOption('15');
 await page.screenshot({path:join(ARTIFACTS,'appointment-1440-expanded.png')});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(ARTIFACTS,'appointment-390.png')});
 const overflow=await page.evaluate(()=>document.querySelector('#sheet').scrollWidth-document.querySelector('#sheet').clientWidth);
 expect(overflow,'sheet has no horizontal overflow at 390px').toBeLessThanOrEqual(0);
 await page.setViewportSize({width:1440,height:900});
 await form.locator('button:has-text("Save appointment")').click();
 await expect(page.locator('#sheetBackdrop')).toBeHidden();
 // Reopen through a fresh page load to prove persistence.
 await page.reload();await unlock(page);
 await openPerson(page,'TEST / SYNTHETIC Meeting Client');
 for(const d of ['19/10/2026','21/10/2026','26/10/2026','28/10/2026'])await expect(page.locator('#main')).toContainText(d);
 await expect(page.locator('#main')).not.toContainText('02/11/2026');
 await nav(page,'planner');
 await page.locator('[data-occurrence]').first().click();
 // An event opens its own details first (owner UAT §3), then Edit opens the occurrence editor.
 await expect(page.locator('[data-meeting-details]')).toBeVisible();await page.click('#meetingEdit');
 await page.locator('button:has-text("Edit whole series")').click();
 const again=page.locator('#meetingForm');
 await expect(again.locator('[name=durationMinutes]')).toHaveValue('45');
 await expect(again.locator('[name=locationCategory]')).toHaveValue('online');
 await expect(again.locator('[name=repeatFrequency]')).toHaveValue('weekly');
 await expect(again.getByRole('checkbox',{name:'Monday'})).toBeChecked();
 await expect(again.getByRole('checkbox',{name:'Wednesday'})).toBeChecked();
 await expect(again.getByRole('checkbox',{name:'Tuesday'})).not.toBeChecked();
 await expect(again.locator('[name=repeatCount]')).toHaveValue('4');
 await expect(again.locator('[name=reminderMinutesBefore]')).toHaveValue('15');
 await expect(again.getByRole('radio',{name:'Weekly'})).toHaveAttribute('aria-checked','true');
 expect(errors).toEqual([]);
});

test('appointment without a client: team meeting or exam',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await nav(page,'planner');await page.click('[data-new=meeting]');
 const form=page.locator('#meetingForm');
 await expect(form.locator('[name=clientId]')).toHaveValue('');
 await form.locator('[name=title]').fill('Synthetic Monday team meeting');
 await fillDateTime(form,'startsAt','2026-10-30T09:00');
 await form.locator('button:has-text("Save appointment")').click();
 await expect(page.locator('#sheetBackdrop')).toBeHidden();
 await expect(page.locator('#main')).toContainText('Synthetic Monday team meeting');await expect(page.locator('#main')).toContainText('Own appointment');
 // Its details say there is no client instead of "Client record not found".
 await page.locator('#main button:has-text("Details")').first().click();
 await expect(page.locator('[data-meeting-details]')).toContainText('No client · own appointment');
 expect(errors).toEqual([]);
});

test('calendar: Singapore holidays and festivals, one line per entry, holiday clash flagged',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The month list starts from today in the current month, so pin "today" before the 9 Nov holiday clash.
 await page.clock.setFixedTime(new Date('2026-11-02T09:00:00+08:00'));
 await page.goto('/');await unlock(page);
 await nav(page,'planner');await page.click('[data-new=meeting]');
 const form=page.locator('#meetingForm');
 await form.locator('[name=title]').fill('Synthetic weekly meeting');
 await fillDateTime(form,'startsAt','2026-11-02T10:00');
 await form.getByRole('radio',{name:'Weekly'}).click();await form.getByRole('checkbox',{name:'Monday'}).check();
 await form.locator('button:has-text("Save appointment")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 const cal=page.locator('#plannerCalendar');
 await cal.locator('#calendarMonth').fill('2026-11');await cal.locator('#calendarMonth').dispatchEvent('change');
 const nov9=cal.locator('.calendar-day.is-holiday',{hasText:'Deepavali (in lieu)'});
 await expect(nov9).toContainText('10:00 Synthetic weekly meeting');
 await expect(cal.locator('.calendar-agenda')).toContainText('On a public holiday · still on?');
 await cal.locator('#calendarMonth').fill('2026-10');await cal.locator('#calendarMonth').dispatchEvent('change');
 await expect(cal).toContainText('Halloween');
 await cal.locator('#calendarMonth').fill('2026-09');await cal.locator('#calendarMonth').dispatchEvent('change');
 await expect(cal).toContainText('Mid-Autumn Festival');
 await cal.locator('#calendarMonth').fill('2026-11');await cal.locator('#calendarMonth').dispatchEvent('change');
 await page.setViewportSize({width:1440,height:1000});await cal.scrollIntoViewIfNeeded();await page.screenshot({path:join(ARTIFACTS,'calendar-festivals.png'),fullPage:true});
 expect(errors).toEqual([]);
});

// The year countdown moved from the Planner into Home's green card (17 Nov 2026).
test('home shows days left in the year',async({page})=>{
 await page.goto('/');await unlock(page);await nav(page,'home');
 const sg=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore'}).format(new Date()),y=Number(sg.slice(0,4));
 const left=(Date.UTC(y+1,0,1)-Date.UTC(y,Number(sg.slice(5,7))-1,Number(sg.slice(8,10))))/86400000;
 const card=page.locator('.fh-year');
 await expect(card).toContainText(`${left} ${left===1?'day':'days'} left in ${y}`);await expect(card.locator('b')).toHaveText(String(left));
});

test('planner meeting count covers the next 7 days, not a whole weekly series',async({page})=>{
 await page.goto('/');await unlock(page);
 await nav(page,'planner');await page.click('[data-new=meeting]');
 const form=page.locator('#meetingForm'),sg=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore'}).format(new Date());
 await form.locator('[name=title]').fill('Synthetic weekly stand-up');await fillDateTime(form,'startsAt',`${sg}T23:30`);
 await form.getByRole('radio',{name:'Weekly'}).click();
 await form.locator('button:has-text("Save appointment")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 const card=page.locator('.planner-summary .card').first();
 await expect(card).toContainText('MEETINGS · NEXT 7 DAYS');await expect(card.locator('strong')).toHaveText('1');await expect(card).toContainText('0 with clients · 1 own');
});
