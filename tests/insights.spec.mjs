// Weekly briefing, meeting brief, optional AI (mocked; no real API call) and the anonymised export.
import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {unlock,createPerson,openPerson,addPolicy,nav,tab,fillDate,fillDateTime,ARTIFACTS,clientAction,showHomeWidget} from './lib.mjs';

test('briefing, meeting brief, de-identified AI chat and anonymised export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const name='TEST / SYNTHETIC Briefing Client';
 await createPerson(page,{kind:'client',name});
 await addPolicy(page,{category:'death',productName:'Synthetic Term Plan',premiumAmount:600,sumAssured:200000});
 // 1. Home: who to contact this week.
 await nav(page,'home');await showHomeWidget(page,'briefing');
 const item=page.locator('#homeBriefing .briefing-item',{hasText:`Coverage gaps · ${name}`});
 await expect(item).toContainText('No hospital (Shield) plan recorded');
 await item.locator('[data-draft]').click();await expect(item.locator('textarea')).toHaveValue(/^Hi TEST!/);
 await expect(item.locator('[data-wa]')).toHaveAttribute('href',/^https:\/\/wa\.me\/\?text=/);
 await page.screenshot({path:join(ARTIFACTS,'home-briefing.png')});
 await item.locator('[data-snooze]').click();// client rows offer Contacted or Later (Done is for rows without a client)
 await expect(page.locator('#homeBriefing .briefing-item',{hasText:`Coverage gaps · ${name}`})).toHaveCount(0);
 // 2. Meeting brief.
 await openPerson(page,name);await clientAction(page,'cockpitBrief');
 const brief=page.locator('.brief-dialog');
 await expect(brief).toContainText('Talking points');await expect(brief).toContainText('No hospital (Shield) plan recorded');await expect(brief).toContainText('Synthetic Term Plan');
 await page.screenshot({path:join(ARTIFACTS,'meeting-brief.png')});
 await brief.locator('[data-close]').click();await expect(brief).toHaveCount(0);
 // 3. AI chat: off by default; turned on with a key; the request carries no name.
 await nav(page,'alfred');
 await expect(page.locator('.ai-card')).toContainText('Off.');
 await page.locator('#aiSettingsBox summary').click();
 const form=page.locator('#aiSettingsForm');
 await form.locator('[name=enabled]').check();await form.locator('[name=apiKey]').fill('sk-ant-synthetic');
 await form.locator('button:has-text("Save AI settings")').click();await expect(page.locator('#toast')).toContainText('firm allows');
 await form.locator('[name=consent]').check();await form.locator('button:has-text("Save AI settings")').click();
 await expect(page.locator('.ai-card')).toContainText('On ·');
 let sent='';
 await page.route('https://api.anthropic.com/v1/messages',async route=>{sent=route.request().postData()||'';await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({content:[{type:'text',text:'Client A has S$200,000 death cover and no hospital plan.'}]})})});
 await page.fill('#chatForm textarea','What should I raise with Briefing Client?');await page.click('#chatForm button');
 await expect(page.locator('#chatLog')).toContainText(`${name} has S$200,000 death cover and no hospital plan.`);
 await expect(page.locator('#chatLog')).toContainText('de-identified data only');
 expect(sent).toContain('Client A');expect(sent).not.toContain('Briefing');expect(sent).not.toContain('SYNTHETIC');
 // 4. Anonymised export.
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('#anonExport')]);
 const file=readFileSync(await download.path(),'utf8');
 expect(file).toContain('ALFRED-ANONYMISED-BOOK-V1');expect(file).not.toContain('Briefing');expect(file).toContain('Synthetic Term Plan');
 expect(errors).toEqual([]);
});

test('check my records and one-tap contact logging',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const name='TEST / SYNTHETIC Records Client';
 await createPerson(page,{kind:'client',name});
 await addPolicy(page,{category:'hospital',productName:'Synthetic Shield Plan',premiumFrequency:'monthly',premiumAmount:792.24});
 await expect(page.locator('#toast')).toContainText('Please check: Hospital plan premium is S$792 a month');
 const check=page.locator('#recordCheck');
 await expect(check).toContainText('Shield premiums are usually quoted per year');await expect(check).toContainText('Annual income is not recorded');
 // Start date is asked only for plans the adviser sold, not for a plan the client already had.
 await expect(check).toContainText('Start date is not recorded');
 await addPolicy(page,{category:'long_term_care',productName:'Synthetic Care Plan',premiumAmount:600,soldBy:'other'});
 await expect(page.locator('#recordCheck li',{hasText:'Synthetic Care Plan'})).toHaveCount(0);
 await expect(page.locator('#recordCheck li',{hasText:'Start date'})).toHaveCount(1);
 await page.screenshot({path:join(ARTIFACTS,'record-check.png')});
 // Contacted today from the client page counts for the 60-day check.
 await clientAction(page,'cockpitLogContact');await expect(page.locator('#toast')).toContainText('Contact logged');
 // Home: records to check, and Contacted on a briefing item logs the contact and clears it.
 await nav(page,'home');await showHomeWidget(page,'briefing');
 await expect(page.locator('#homeBriefing .briefing-item',{hasText:`Records to check · ${name}`})).toContainText('Hospital plan premium');
 const gap=page.locator('#homeBriefing .briefing-item',{hasText:`Coverage gaps · ${name}`});
 await gap.locator('[data-logged]').click();await expect(page.locator('#toast')).toContainText(`Contact with ${name} logged`);
 await expect(page.locator('#homeBriefing .briefing-item',{hasText:`Coverage gaps · ${name}`})).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('auto-fill: insurer, category and payment dates from the product and start date; meeting title and next review',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const name='TEST / SYNTHETIC Autofill Client';
 await createPerson(page,{kind:'client',name});
 await tab(page,'overview');await page.click('#addPolicy');
 const form=page.locator('#policyForm');
 await form.locator('[name=productName]').fill('Great Supreme Health A Plus');await form.locator('[name=productName]').press('Tab');
 await expect(form.locator('[name=insurer]')).toHaveValue('Great Eastern');
 await expect(form.locator('[name=category]')).toHaveValue('hospital');
 await form.locator('[name=premiumFrequency]').selectOption('monthly');
 await fillDate(form,'startDate','2030-03-01');
 await expect(form.locator('[name=firstPaymentDate]')).toHaveValue('2030-03-01');
 await expect(form.locator('[name=premiumDueDate]')).toHaveValue('2030-03-01');
 await expect(form.locator('label.auto-filled:has([name=premiumDueDate])')).toHaveCount(1);
 // Typing over an auto-filled date keeps the adviser's value when the start date changes.
 await fillDate(form,'premiumDueDate','2030-05-01');await fillDate(form,'startDate','2030-04-01');
 await expect(form.locator('[name=premiumDueDate]')).toHaveValue('2030-05-01');
 await expect(form.locator('[name=firstPaymentDate]')).toHaveValue('2030-04-01');
 await form.locator('[name=premiumAmount]').fill('45');
 await form.locator('button.primary',{hasText:/save/i}).first().click();
 await expect(page.locator('#toast')).toContainText(/saved/i);
 // Meeting: the title comes from the client; a completed review sets the next review a year later.
 await page.click('#cockpitMeeting');const f=page.locator('#meetingForm');
 await expect(f.locator('[name=title]')).toHaveValue('Review · TEST');
 await fillDateTime(f,'startsAt','2026-10-14T15:00');await f.locator('summary',{hasText:'More options'}).click();await f.locator('[name=status]').selectOption('Completed');
 await f.locator('button:has-text("Save appointment")').click();
 await expect(page.locator('#toast')).toContainText('Next review for TEST / SYNTHETIC Autofill Client set for 14/10/2027');
 expect(errors).toEqual([]);
});

test('premium help: published Shield premium for the client age, and only the cash part counts',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 // Born mid-1999: age next birthday 26–30 until 2029, where A Plus is S$103.55 and MediShield Life S$295.
 const name='TEST / SYNTHETIC Premium Help Client';
 await createPerson(page,{kind:'client',name,profile:{birthday:'1999-06-15'}});
 await tab(page,'overview');await page.click('#addPolicy');
 const form=page.locator('#policyForm');
 await form.locator('[name=productName]').fill('Great Supreme Health A Plus');await form.locator('[name=productName]').press('Tab');
 const help=page.locator('#premiumHelp');
 await expect(help).toContainText('S$398.55 a year');await expect(help).toContainText('S$398.55 MediSave, S$0 cash');
 await expect(form.locator('[name=detail_wardType]')).toHaveValue('A');
 await page.screenshot({path:join(ARTIFACTS,'premium-help.png')});
 await help.locator('#useShieldQuote').click();
 await expect(form.locator('[name=premiumAmount]')).toHaveValue('398.55');await expect(form.locator('[name=premiumFrequency]')).toHaveValue('annual');
 await expect(help.locator('.premium-split')).toContainText('S$398.55');
 await form.locator('button.primary',{hasText:/save/i}).first().click();await expect(page.locator('#toast')).toContainText(/saved/i);
 // The portfolio shows the cash premium (S$0) with the MediSave part beside it.
 const metric=page.locator('.advisory-metrics div',{hasText:'RECURRING PREMIUMS · CASH'});
 await expect(metric).toContainText('S$0 / year');await expect(metric).toContainText('plus S$398.55 / year from MediSave');
 expect(errors).toEqual([]);
});

test('premium help: published Hospital Cash and Protector Active premiums, paid in cash',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 // Born mid-1999: age next birthday 19–30 band; Hospital Cash Plan A S$210.60 at 8% GST = S$212.55 at 9%.
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Rough Cost Client',profile:{birthday:'1999-06-15'}});
 await tab(page,'overview');await page.click('#addPolicy');
 let form=page.locator('#policyForm');const help=page.locator('#premiumHelp');
 await form.locator('[name=productName]').fill('GREAT Hospital Cash');await form.locator('[name=productName]').press('Tab');
 await expect(help).toContainText('Plan A · S$212.55 a year');await expect(help).toContainText('Plan D · S$978.28 a year');
 await expect(help).not.toContainText('MediShield Life included');
 await help.locator('[data-published]',{hasText:'Plan A'}).click();
 await expect(form.locator('[name=premiumAmount]')).toHaveValue('212.55');await expect(form.locator('[name=premiumFrequency]')).toHaveValue('annual');
 await expect(help.locator('.premium-split')).toHaveCount(0);
 await form.locator('button.primary',{hasText:/save/i}).first().click();await expect(page.locator('#toast')).toContainText(/saved/i);
 await expect(page.locator('.advisory-metrics div',{hasText:'RECURRING PREMIUMS · CASH'})).toContainText('S$212.55 / year');
 await page.click('#addPolicy');form=page.locator('#policyForm');
 await form.locator('[name=productName]').fill('Great Protector Active Elite');await form.locator('[name=productName]').press('Tab');
 await expect(help).toContainText('Elite · S$865.89 a year');await expect(help).toContainText('S$127.53');
 await page.screenshot({path:join(ARTIFACTS,'premium-help-published.png')});
 await help.locator('[data-published]').first().click();await expect(form.locator('[name=premiumAmount]')).toHaveValue('865.89');
 expect(errors).toEqual([]);
});

test('company client with business covers, and general insurance for an individual',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await nav(page,'clients');await page.click('[data-new=client]');
 await page.click('[data-entity=company]');
 await page.fill('#f_name','TEST / SYNTHETIC Eatery Pte Ltd');await page.fill('#f_industry','F&B');await page.fill('#f_employeeCount','12');await page.fill('#f_contactPerson','Synthetic HR');
 await expect(page.locator('[data-step=finances]')).toBeHidden();
 await page.locator('#sheet button:has-text("Save encrypted record")').click();
 await expect(page.locator('#main h2').first()).toHaveText('TEST / SYNTHETIC Eatery Pte Ltd');
 await expect(page.locator('.company-covers')).toContainText('Contact: Synthetic HR');
 await expect(page.locator('[data-workspace-tab=factfind]')).toHaveCount(0);
 await expect(page.locator('[data-company-cover=wica]')).toContainText('Not recorded with you');
 // WICA from the catalogue: category, insurer and a yearly premium fill in by themselves.
 await page.click('#addPolicy');const form=page.locator('#policyForm');
 await form.locator('[name=productName]').fill('Work Injury Compensation');await form.locator('[name=productName]').press('Tab');
 await expect(form.locator('[name=category]')).toHaveValue('wica');await expect(form.locator('[name=insurer]')).toHaveValue('Great Eastern');
 await expect(form.locator('[name=premiumFrequency]')).toHaveValue('annual');
 await fillDate(form,'startDate','2030-01-10');await form.locator('[name=premiumAmount]').fill('1800');
 await form.locator('button.primary',{hasText:/save/i}).first().click();await expect(page.locator('#toast')).toContainText(/saved/i);
 await expect(page.locator('[data-company-cover=wica]')).toContainText('Work Injury Compensation');
 await expect(page.locator('[data-company-cover=wica]')).toContainText('renews 10/01/2030');
 await page.screenshot({path:join(ARTIFACTS,'company-client.png'),fullPage:true});
 // An individual who only buys travel insurance: a single premium.
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Traveller'});
 await tab(page,'overview');await page.click('#addPolicy');const travel=page.locator('#policyForm');
 await travel.locator('[name=productName]').fill('GREAT TravelCare');await travel.locator('[name=productName]').press('Tab');
 await expect(travel.locator('[name=category]')).toHaveValue('travel');await expect(travel.locator('[name=premiumType]')).toHaveValue('single');
 await travel.locator('[name=detail_tripType]').selectOption('Single trip');
 await travel.locator('[name=premiumAmount]').fill('93');
 await travel.locator('button.primary',{hasText:/save/i}).first().click();await expect(page.locator('#toast')).toContainText(/saved/i);
 await expect(page.locator('#giPortfolio')).toContainText('GREAT TravelCare');// general insurance has its own card (19 Nov)
 // The next traveller gets the premium from the book as a suggestion.
 await page.click('#addPolicy');const next=page.locator('#policyForm');
 await next.locator('[name=productName]').fill('GREAT TravelCare');await next.locator('[name=productName]').press('Tab');
 await next.locator('[data-book-premium="0"]').click();await expect(next.locator('[name=premiumAmount]')).toHaveValue('93');
 expect(errors).toEqual([]);
});
