// Owner UAT §1–3: delete/restore policies and clients, global Add Lead removed, planner events open their details.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,openPerson,addPolicy,nav,tab,fillDateTime,openHousehold,pickPerson,setMember,ARTIFACTS,clientAction,clientsFilter} from './lib.mjs';
import {join} from 'node:path';

const S='TEST / SYNTHETIC ';
const gla=n=>({category:'death',productName:`GREAT Life Advantage 4 · entry ${n}`,premiumAmount:2400,sumAssured:200000,details:{deathBenefit:200000}});

test('header: no global Add Lead; Prospect and Client creation live in Relationships',async({page})=>{
 await page.goto('/');await unlock(page);
 await expect(page.locator('#quickAdd')).toHaveCount(0);
 await expect(page.locator('header, .topbar').getByRole('button',{name:/add lead/i})).toHaveCount(0);
 await nav(page,'clients');
 const head=page.locator('#main .section-head .form-actions');
 await expect(head.getByRole('button',{name:'+ Prospect'})).toBeVisible();await expect(head.getByRole('button',{name:'+ Client'})).toBeVisible();
 // Home keeps a "New client" shortcut (owner's pick, 17 Nov 2026); Planner and Tools have no create buttons.
 for(const p of ['planner','tools'])(await nav(page,p),await expect(page.locator('#main [data-new=lead], #main [data-new=client]')).toHaveCount(0));
});

test('policies: delete one of three GLA entries with a reason, restore it, erase another',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:S+'GLA Owner',facts:{income:['known',100000]}});
 for(const n of [1,2,3])await addPolicy(page,gla(n));
 const mgr=page.locator('#insurancePortfolio');// rows now sit in per-need blocks (19 Nov)
 const row=n=>mgr.locator('.policy-row',{hasText:`entry ${n}`}).first();
 // Delete entry 2: needs a reason, then it leaves the active list and cover.
 await row(2).locator('[data-policy-delete]').click();
 await row(2).locator('.policy-delete-form [type=submit]').click();
 await expect(row(2).locator('.policy-delete-form')).toBeVisible();// required reason blocks submission
 await row(2).locator('[name=reason]').fill('Duplicate GLA entry');await row(2).locator('.policy-delete-form [type=submit]').click();
 await expect(page.locator('#toast')).toContainText('Recently deleted policies');
 await expect(mgr.locator('.pf-rows > .policy-row')).toHaveCount(2);
 await expect(page.locator('#insurancePortfolio')).toContainText('Recorded active cover S$400,000');
 const bin=mgr.locator('details.policy-deleted');await bin.locator('summary').click();
 await expect(bin).toContainText('entry 2');await expect(bin).toContainText('Duplicate GLA entry');
 await page.screenshot({path:join(ARTIFACTS,'lifecycle-policy-deleted.png')});
 // Restore it.
 await bin.locator('[data-policy-undelete]').click();
 await expect(mgr.locator('.pf-rows > .policy-row')).toHaveCount(3);await expect(page.locator('#insurancePortfolio')).toContainText('Recorded active cover S$600,000');
 // Delete entry 3 and erase it permanently (two clicks).
 await row(3).locator('[data-policy-delete]').click();await row(3).locator('[name=reason]').fill('Entered by mistake');await row(3).locator('.policy-delete-form [type=submit]').click();
 await mgr.locator('details.policy-deleted summary').click();
 const erase=mgr.locator('[data-policy-erase]');await erase.click();await expect(erase).toHaveText(/Confirm: erase permanently/);await erase.click();
 await expect(page.locator('#toast')).toContainText('Policy erased');
 await expect(page.locator('#main')).not.toContainText('entry 3');
 // Survives reload; archive remains separate from delete.
 await page.reload();await unlock(page);await openPerson(page,S+'GLA Owner');await tab(page,'overview');
 await expect(mgr.locator('.pf-rows > .policy-row')).toHaveCount(2);await expect(page.locator('details.policy-deleted')).toHaveCount(0);
 await row(1).locator('[data-policy-archive]').click();await row(1).locator('[data-policy-archive]').click();
 await expect(mgr.locator('details.policy-archived:not(.policy-deleted)')).toContainText('Archived policies (1)');
 expect(errors).toEqual([]);
});

test('clients: archive and restore from Relationships; delete an erroneous client safely, restore, erase',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const keep=S+'Keep Spouse',wrong=S+'Wrong Entry',arch=S+'Archive Me';
 for(const name of [keep,wrong,arch])await createPerson(page,{kind:'client',name,facts:{income:['known',50000]}});
 // Archive → Archived filter shows Restore; restore puts it back.
 await openPerson(page,arch);await tab(page,'report');await clientAction(page,'cockpitArchive');await clientAction(page,'cockpitArchive');
 await nav(page,'clients');await expect(page.locator('#relationshipRows')).not.toContainText(arch);
 await clientsFilter(page,'archived');const card=page.locator('.relationship-card',{hasText:arch});
 await expect(card.getByRole('button',{name:'Restore to active'})).toBeVisible();
 await page.screenshot({path:join(ARTIFACTS,'lifecycle-archived-restore.png')});
 await card.getByRole('button',{name:'Restore to active'}).click();await expect(page.locator('#toast')).toContainText('restored');
 await clientsFilter(page,'all');await expect(page.locator('#relationshipRows')).toContainText(arch);
 // Wrong Entry: a meeting, a household link with Keep Spouse, and a policy on Keep Spouse naming them.
 await openPerson(page,wrong);await page.click('#cockpitMeeting');
 const form=page.locator('#meetingForm');await form.locator('[name=title]').fill('Synthetic meeting to cascade');await fillDateTime(form,'startsAt','2026-11-20T10:00');
 await form.locator('button:has-text("Save appointment")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 await openPerson(page,keep);await openHousehold(page);await page.fill('[name=householdName]',S+'Delete test household');
 const rows=page.locator('#householdMembers > *');await setMember(rows.nth(0),keep,'self');
 if(await rows.count()<2)await page.click('#addHouseholdMember');await setMember(rows.nth(1),wrong,'spouse');
 await page.locator('#householdForm [type=submit]').click();await expect(page.locator('#toast')).toContainText('Household saved');
 await addPolicy(page,{category:'death',productName:'Synthetic policy kept by spouse',premiumAmount:500,sumAssured:100000});
 // Delete: impact shown, reason required, second confirmation.
 await openPerson(page,wrong);await tab(page,'report');await clientAction(page,'cockpitDelete');
 const sheet=page.locator('#deletePersonForm');
 await expect(sheet).toContainText('1 meeting(s)');await expect(sheet).toContainText('Household');await expect(sheet).toContainText('deleted with this record');
 await page.screenshot({path:join(ARTIFACTS,'lifecycle-delete-client.png')});
 await sheet.locator('[name=reason]').fill('Created by mistake (duplicate)');await page.click('#confirmDeletePerson');
 // 17 Nov 2026: the sheet itself is the confirmation (Keep / Move to Recently deleted), no second tap.
 await expect(page.locator('#toast')).toContainText('Recently deleted');
 await expect(page.locator('#relationshipRows')).toContainText(wrong);// Recently deleted view
 await clientsFilter(page,'all');await expect(page.locator('#relationshipRows')).not.toContainText(wrong);
 await nav(page,'planner');await expect(page.locator('#main')).not.toContainText('Synthetic meeting to cascade');
 // The other person's record is intact.
 await openPerson(page,keep);await expect(page.locator('#main')).toContainText('Synthetic policy kept by spouse');
 // Restore: the record, the meeting and the household come back.
 await nav(page,'clients');await clientsFilter(page,'deleted');
 await page.locator('.relationship-card',{hasText:wrong}).getByRole('button',{name:'Restore'}).click();await expect(page.locator('#toast')).toContainText('restored with 2 linked record');
 await nav(page,'planner');await expect(page.locator('#main')).toContainText('Synthetic meeting to cascade');
 await openPerson(page,keep);await expect(page.locator('#cockpitFamily')).toBeAttached();
 // Delete again and erase permanently: only a tombstone remains; still nothing of Keep Spouse's changes.
 await openPerson(page,wrong);await tab(page,'report');await clientAction(page,'cockpitDelete');await page.locator('#deletePersonForm [name=reason]').fill('Duplicate');await page.click('#confirmDeletePerson');// one step since 17 Nov
 const erase=page.locator('.relationship-card',{hasText:wrong}).locator('[data-erase-deleted]');await erase.click();await expect(erase).toContainText('cannot be undone');await erase.click();
 await expect(page.locator('#toast')).toContainText('Erased');await expect(page.locator('#relationshipRows')).not.toContainText(wrong);
 await page.reload();await unlock(page);
 const stored=await page.evaluate(async()=>{const db=await new Promise(r=>{const q=indexedDB.open('alfred-v1-private');q.onsuccess=()=>r(q.result)});return new Promise(r=>{const q=db.transaction('records').objectStore('records').getAll();q.onsuccess=()=>r(q.result.length)})});
 expect(stored).toBeGreaterThan(0);
 await openPerson(page,keep);await expect(page.locator('#main')).toContainText('Synthetic policy kept by spouse');
 expect(errors).toEqual([]);
});

test('planner: events open their own details for one-off, recurring, rescheduled and cancelled meetings, never a calculator',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Meetings on the 3rd, 5th and 8th must be upcoming in this month's list: pin today to 1 Nov 2026.
 await page.clock.setFixedTime(new Date('2026-11-01T09:00:00+08:00'));
 await page.goto('/');await unlock(page);
 const name=S+'Planner Client';await createPerson(page,{kind:'client',name});
 // Leave this client's workspace on the Calculators tab: the old bug reopened it there from a planner event.
 await tab(page,'calculators');
 const month='2026-11',d=n=>`${month}-${String(n).padStart(2,'0')}`;
 const add=async(title,day,{weekly=false,location}={})=>{await openPerson(page,name);await page.click('#cockpitMeeting');const f=page.locator('#meetingForm');await f.locator('[name=title]').fill(title);await fillDateTime(f,'startsAt',`${d(day)}T10:00`);if(location){await f.locator('summary:has-text("More options")').click().catch(()=>{});await f.locator('[name=locationDetail]').fill(location)}if(weekly){await f.getByRole('radio',{name:'Weekly'}).click();await f.locator('[name=repeatCount]').fill('3')}await f.locator('button:has-text("Save appointment")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden()};
 await add('Synthetic one-off review',3,{location:'Synthetic café, Raffles Place'});await add('Synthetic weekly check-in',5,{weekly:true});await add('Synthetic meeting to cancel',8);
 await nav(page,'planner');
 const event=title=>page.locator('#plannerCalendar .calendar-agenda .cal-list-row',{hasText:title}).first().locator('button');
 // One-off.
 await event('Synthetic one-off review').click();
 const details=page.locator('[data-meeting-details]');await expect(details).toBeVisible();
 await expect(page.locator('#sheetTitle')).toHaveText('Synthetic one-off review');
 for(const label of ['Client','Date & time','Location','Status','Reminder','Recurrence','Notes','Agenda / questions'])await expect(details).toContainText(label);
 await expect(details).toContainText('Synthetic café, Raffles Place');await expect(details).toContainText('Does not repeat');
 for(const b of ['Edit','Reschedule','Cancel meeting','Delete'])await expect(details.getByRole('button',{name:b,exact:true})).toBeVisible();
 await page.screenshot({path:join(ARTIFACTS,'planner-event-details.png')});
 expect(await page.locator('#pageTitle').textContent()).toBe('Planner');
 // The client link opens the workspace on Overview, not the remembered Calculators tab.
 await details.locator('[data-person]').click();
 await expect(page.locator('[data-workspace-tab=overview]')).toHaveAttribute('aria-selected','true');await expect(page.locator('.calc-list')).toBeHidden();
 // Recurring: details name the occurrence; reschedule one occurrence.
 await nav(page,'planner');await page.locator('#plannerCalendar .calendar-event[data-occurrence]').first().click();
 await expect(details).toContainText('Every week');await expect(details).not.toContainText('Delete');
 await page.click('#meetingReschedule');await expect(page.locator('#occurrenceForm')).toBeVisible();
 await fillDateTime(page.locator('#occurrenceForm'),'startsAt',`${d(6)}T15:00`);await page.locator('#occurrenceForm button:has-text("Save this occurrence")').click();await expect(page.locator('#sheetBackdrop')).toBeHidden();
 await page.locator(`#plannerCalendar .calendar-event[data-occurrence="${d(5)}"]`).click();
 await expect(details).toContainText('Rescheduled from');await expect(details).toContainText(`06/${month.slice(5)}/${month.slice(0,4)}, 15:00`);
 await page.click('#sheetClose').catch(()=>page.keyboard.press('Escape'));
 // Cancel a one-off meeting from its details (two clicks); it leaves the calendar but stays in history.
 await event('Synthetic meeting to cancel').click();await page.click('#meetingCancel');await page.click('#meetingCancel');
 await expect(page.locator('#toast')).toContainText('Meeting cancelled');
 await expect(page.locator('#plannerCalendar')).not.toContainText('Synthetic meeting to cancel');
 await page.locator('[data-page=meetings]').first().click();
 const listed=page.locator('#main .list-row',{hasText:'Synthetic meeting to cancel'});await expect(listed).toContainText('Cancelled');
 await listed.locator('[data-meeting]').click();await expect(details).toContainText('Cancelled');await expect(page.locator('#meetingCancel')).toHaveCount(0);await page.click('#sheetClose');
 // No event control anywhere in the planner points at a calculator.
 await nav(page,'planner');
 expect(await page.locator('#plannerCalendar [data-page=calculators], .planner-agenda [data-page=calculators], #plannerCalendar [data-calc]').count()).toBe(0);
 expect(errors).toEqual([]);
});
