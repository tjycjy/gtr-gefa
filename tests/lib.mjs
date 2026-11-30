// Shared helpers for the G.T.R. V2 synthetic acceptance journey.
// All data is invented. The app runs with its offline placeholder config (no cloud).
import {expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

export const PASSPHRASE='synthetic acceptance passphrase 2026';
export const ARTIFACTS=join(import.meta.dirname,'artifacts');
mkdirSync(ARTIFACTS,{recursive:true});

export const money=n=>`S$${Number(n).toLocaleString('en-SG',{maximumFractionDigits:2})}`;
export const parseMoney=text=>{const m=String(text).match(/-?S\$-?[\d,]+(?:\.\d+)?/);return m?Number(m[0].replace(/[S$,]/g,'')):null};

export async function unlock(page){
 // A fresh test vault opens on the sign-up page (30 Nov 2026); these journeys use the passphrase path instead.
 await page.locator('#onboardForm:visible, #recoveryEntry:visible').first().waitFor();
 if(await page.locator('#onboardForm').isVisible())await page.click('#onboardExisting');
 await page.click('#recoveryEntry');
 await page.fill('#vaultPhrase',PASSPHRASE);
 await page.locator('#unlockForm button').first().click();
 await expect(page.locator('#pageTitle')).toHaveText(/Good to see you/);
 // After unlock G.T.R. may offer device unlock (#enrollLater) or, on desktop, "Trust this computer" (#trustLater).
 const later=page.locator('#enrollLater, #trustLater');
 if(await later.first().waitFor({state:'visible',timeout:4000}).then(()=>true,()=>false))await later.first().click();
 await expect(page.locator('#sheetBackdrop')).toBeHidden();
}
export async function toast(page,pattern){await expect(page.locator('#toast')).toContainText(pattern)}

// Bottom tabs are Home, Clients, News, Funds, Calendar. Other pages are reached the way the owner does:
// Ask G.T.R. = the floating ✦ button, Tools = "All tools" on Home, Settings = the gear in the top bar.
export async function nav(page,name){
 const tab=page.locator(`#bottomNav [data-page=${name}]`);if(await tab.count()){await tab.click();return}
 const other=page.locator(`[data-page=${name}]:visible`).first();if(await other.count()){await other.click();return}
 if(name==='tools'){await page.click('#bottomNav [data-page=home]');await page.locator('[data-page=tools]:visible').first().click();return}
 if(name==='settings'){await page.click('#settings');return}
 throw Error(`No way to open "${name}" from the visible screen`);
}

// Create a lead/client through the stepped editor. facts: {key:[state,amount]} using editor field prefixes.
export async function createPerson(page,{kind,name,profile={},family={},facts={},fields={}}){
 await nav(page,'clients');
 await page.click(`[data-new=${kind}]`);
 await page.fill('#f_name',name);
 if(Object.keys(profile).length){await page.click('[data-step=profile]');for(const [k,v] of Object.entries(profile))await fill(page,`#f_${k}`,v)}
 if(Object.keys(family).length){await page.click('[data-step=family]');for(const [k,v] of Object.entries(family))await fill(page,`#f_${k}`,v)}
 await page.click('[data-step=finances]');
 await page.locator('#sheetBody details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
 for(const [k,[state,amount]] of Object.entries(facts)){
  await page.selectOption(`#f_${k}State`,state);
  if(amount!==undefined)await page.fill(`#f_${k}Amount`,String(amount));
 }
 for(const [k,v] of Object.entries(fields))await fill(page,`#f_${k}`,v);
 await page.locator('#sheet button:has-text("Save encrypted record")').click();
 await expect(page.locator('#main h2').first()).toHaveText(name);
}
async function fill(page,selector,value){
 const tag=await page.locator(selector).evaluate(el=>el.tagName);
 if(tag==='SELECT')await page.selectOption(selector,value);else await page.fill(selector,String(value));
}

export async function openPerson(page,name){
 await nav(page,'clients');
 await page.fill('#relationshipSearch',name);
 // Since the Clients redesign the whole card is the button (article.relationship-card[data-person]); archived cards keep an inner button.
 await page.locator('#main [data-person]').filter({hasText:name}).first().click();
 await expect(page.locator('#main h2').first()).toHaveText(name);
}

// Dates are typed as a Singapore user would: DD/MM/YYYY into the visible field beside the hidden ISO input.
export const dmy=iso=>`${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`;
export async function fillDate(scope,name,iso){
 const text=scope.locator(`.date-field:has([name=${name}]) .date-text`);
 await text.fill(iso?dmy(iso):'');await text.press('Tab');
}
export async function fillDateTime(scope,name,local){// local = 'YYYY-MM-DDTHH:MM'
 const field=scope.locator(`.datetime-field:has([name=${name}])`);
 await field.locator('.date-time').fill(local.slice(11,16));await field.locator('.date-text').fill(dmy(local.slice(0,10)));await field.locator('.date-text').press('Tab');
}
export async function addPolicy(page,{category,insurer='Great Eastern',productName,premiumType='regular',premiumFrequency='annual',premiumAmount,firstPaymentDate='2026-01-15',premiumDueDate='2027-01-15',paymentEndDate,sumAssured,soldBy,details={}}){
 await tab(page,'overview');
 // One Add Policy action (Insurance Portfolio); the category is chosen in the form.
 await page.click('#addPolicy');
 const form=page.locator('#policyForm');
 await form.locator('[name=category]').selectOption(category);
 await form.locator('[name=insurer]').fill(insurer);
 await form.locator('[name=productName]').fill(productName);
 await form.locator('[name=premiumType]').selectOption(premiumType);
 if(premiumType!=='single')await form.locator('[name=premiumFrequency]').selectOption(premiumFrequency);
 const soft=async(name,value)=>{if(value===undefined)return;const text=form.locator(`.date-field:has([name=${name}]) .date-text`);if(await text.isVisible())await fillDate(form,name,value)};
 await soft('firstPaymentDate',firstPaymentDate);await soft('premiumDueDate',premiumDueDate);await soft('paymentEndDate',paymentEndDate);
 if(premiumAmount!==undefined)await form.locator('[name=premiumAmount]').fill(String(premiumAmount));
 if(soldBy)await form.locator('[name=soldBy]').selectOption(soldBy);
 if(sumAssured!==undefined)await form.locator('[name=sumAssured]').fill(String(sumAssured));
 if(Object.keys(details).length)await form.locator('details[data-more=product]').evaluate(d=>d.open=true);
 for(const [k,v] of Object.entries(details))await form.locator(`[name=detail_${k}]`).fill(String(v));
 await form.locator('button:has-text("Save structured policy")').click();
 await expect(page.locator('#policyForm')).toHaveCount(0);
 await expect(page.locator('#main')).toContainText(productName);
}

export function writeEvidence(name,data){writeFileSync(join(ARTIFACTS,name),typeof data==='string'?data:JSON.stringify(data,null,1))}

// Client workspace tabs: Overview, Fact-find, Financial plan, Calculators, Report.
export async function tab(page,id){const button=page.locator(`[data-workspace-tab=${id}]`);if(await button.count())await button.click()}
// The household editor is a <details>; saving re-renders it collapsed.
export async function openHousehold(page){
 await tab(page,'plan');
 await page.locator('#householdEditor').evaluate(el=>{if(el.tagName==='DETAILS')el.open=true;else el.closest('details')&&(el.closest('details').open=true)});
 // Optional sections inside it (past-relationship dates, shared items, add dependant) are collapsed by default.
 await page.locator('#householdEditor details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
}
// Person pickers label dependants "Name · dependant only".
export async function pickPerson(select,name){
 const value=await select.evaluate((el,name)=>[...el.options].find(o=>o.text===name||o.text.startsWith(name+' ·'))?.value,name);
 if(!value)throw Error(`No picker option for ${name}`);
 await select.selectOption(value);
}

// Clients filters: All, Prospects, Clients, Due follow-up show; Recent meetings, Archived and Recently deleted are behind "More ▾".
export async function clientsFilter(page,key){
 const chip=page.locator(`[data-filter=${key}]`);
 if(!await chip.isVisible())await page.click('[data-rel-more]');
 await chip.click();
}
// Home's older widgets (briefing, dashboard) sit in the closed "More on your day" section (#homeMore).
export async function openHomeMore(page){const more=page.locator('#homeMore');if(await more.count()&&!await more.evaluate(d=>d.open))await more.locator(':scope > summary').click()}
// Home widgets hidden by default since the 17 Nov tidy (e.g. 'briefing' = Who to contact this week) are shown via Edit Dashboard.
export async function showHomeWidget(page,key){
 await openHomeMore(page);const section=page.locator(`[data-widget="${key}"], [data-dashboard-widget="${key}"]`).first();
 if(await section.count()&&await section.isVisible())return;
 const edit=page.locator('#editDashboard');
 await edit.click();await expect(edit).toHaveText('Done editing');await page.click(`[data-widget-toggle="${key}"]`);
 await openHomeMore(page);await page.locator('#editDashboard').click();await expect(page.locator('#editDashboard')).toHaveText(/Edit Dashboard/);
 await openHomeMore(page);await expect(section).toBeVisible();
}
// Client header actions other than Policies / + Meeting / Report live in the ⋯ menu (client-tidy.mjs): open it when needed.
export async function clientAction(page,id){
 const button=page.locator('#'+id);
 if(!await button.isVisible()){const more=page.locator('.cockpit-head .ct-more');if(await more.count()&&!await more.evaluate(d=>d.open))await more.locator('summary').click()}
 await button.click();
}
// A household row: the first row is the client themself, fixed by the app (no picker, role "self"), so it is only checked.
export async function setMember(row,name,role){
 if(await row.evaluate(r=>r.classList.contains('household-self'))){if(role!=='self')throw Error(`Row is the client, not ${name}`);return}
 await pickPerson(row.locator('[name=personId]'),name);await row.locator('[name=role]').selectOption(role);
}

// Read the srcdoc HTML of the most recent report preview dialog, then close it.
// Click a button that may sit inside folded sections (e.g. the Report tab's "More reports and exports").
export async function unfoldClick(page,selector){
 await page.locator(selector).evaluate(el=>{for(let d=el.closest('details');d;d=d.parentElement?.closest('details'))d.open=true});
 await page.click(selector);
}
export async function previewHTML(page,trigger){
 // Report-tab extras sit in the folded "More reports and exports" (17 Nov): unfold whatever holds the button.
 await page.locator(trigger).evaluate(el=>{for(let d=el.closest('details');d;d=d.parentElement?.closest('details'))d.open=true});
 await page.click(trigger);
 const dialog=page.locator('dialog[open]').last();
 await expect(dialog.locator('iframe')).toBeAttached();
 const html=await dialog.locator('iframe').getAttribute('srcdoc');
 return {dialog,html};
}
export async function download(page,trigger,name){
 const [file]=await Promise.all([page.waitForEvent('download'),typeof trigger==='string'?page.click(trigger):trigger.click()]);
 const path=join(ARTIFACTS,name||file.suggestedFilename());await file.saveAs(path);
 return {path,filename:file.suggestedFilename()};
}
