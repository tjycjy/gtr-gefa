// Owner defects §1–3, 5, 7, 9: simplified policy entry, one Add Policy, view/archive/restore with audit,
// deselectable goal chips, no Client View step, duplicate sections hidden.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,addPolicy,tab,ARTIFACTS,clientAction,nav} from './lib.mjs';
import {join} from 'node:path';

const NAME='TEST / SYNTHETIC Three GLA';
test('policy manager: three GLA records, archive with confirmation, restore, coverage follows',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:NAME,facts:{income:['known',100000]}});
 await tab(page,'overview');
 await expect(page.locator('[data-add-policy]')).toHaveCount(0);
 await expect(page.locator('#addPolicy')).toHaveCount(1);
 // Ordinary entry no longer shows the removed fields.
 await page.click('#addPolicy');const form=page.locator('#policyForm');
 for(const name of ['categoryDetails','adviserRationale','acceptHighLoad','detail_payoutStructure'])await expect(form.locator(`[name=${name}]`)).toHaveCount(0);
 await expect(form.getByLabel('General notes')).toBeVisible();
 // Progressive disclosure: essentials first; optional sections collapsed; Other insurer only when needed.
 await expect(form.locator('[name=otherInsurer]')).toBeHidden();
 await form.locator('[name=insurer]').fill('Other / Overseas');await expect(form.locator('[name=otherInsurer]')).toBeVisible();
 await form.locator('[name=insurer]').fill('Great Eastern');await expect(form.locator('[name=otherInsurer]')).toBeHidden();
 await expect(form.locator('details[data-more=product] > summary')).toHaveText('Death / TPD details · optional');
 await expect(form.locator('[name=detail_deathBenefit]')).toBeHidden();
 await form.locator('[name=category]').selectOption('hospital');await expect(form.locator('details[data-more=product] > summary')).toHaveText('Hospital / Shield cover · hospital class, ward and rider');
 await expect(form.locator('[name=policyReference]')).toBeHidden();
 await page.click('#closePolicy');
 for(const [i,sa] of [[1,100000],[2,200000],[3,300000]].entries())await addPolicy(page,{category:'death',productName:`GLA entry ${sa[0]}`,premiumAmount:1000,sumAssured:sa[1]});
 const card=page.locator('#main .cockpit-side').first();
 await expect(page.locator('[data-wl-tile=life]')).toContainText('Short S$300,000');// death gap 900k − 600k cover
 // Archive needs two clicks.
 const row=page.locator('.policy-row.managed',{hasText:'GLA entry 1'});
 await row.locator('[data-policy-archive]').click();await expect(row.locator('[data-policy-archive]')).toHaveText('Confirm archive');
 await row.locator('[data-policy-archive]').click();
 await expect(page.locator('#toast')).toContainText('Policy archived');
 await expect(page.locator('[data-wl-tile=life]')).toContainText('Short S$400,000');// cover now 500k
 await expect(page.locator('.policy-archived summary')).toContainText('Archived policies (1)');
 await page.locator('.policy-archived summary').click();
 await page.locator('.policy-archived [data-policy-view]').click();
 const dlg=page.locator('dialog.policy-view');await expect(dlg).toContainText('archive (active → active)');await expect(dlg).toContainText('Contract statusactive');await dlg.locator('[data-close]').click();
 await page.setViewportSize({width:1440,height:900});await page.locator('#insurancePortfolio').scrollIntoViewIfNeeded();await page.screenshot({path:join(ARTIFACTS,'policy-manager-1440.png')});
 await page.locator('.policy-archived').evaluate(d=>d.open=true);
 await page.locator('[data-policy-restore]').click();
 await expect(page.locator('#toast')).toContainText('restored');
 await expect(page.locator('[data-wl-tile=life]')).toContainText('Short S$300,000');
 await expect(page.locator('.policy-archived')).toHaveCount(0);
 // Reload: state persisted.
 // A collapsed section still saves, and reopens when it holds data.
 await row.locator('[data-policy]').click();
 await form.locator('details[data-more=record]').evaluate(d=>d.open=true);await form.locator('[name=policyReference]').fill('SYN-001');
 await form.locator('details[data-more=product]').evaluate(d=>d.open=true);await form.locator('[name=detail_deathBenefit]').fill('100000');
 await form.locator('details[data-more=record]').evaluate(d=>d.open=false);await form.locator('details[data-more=product]').evaluate(d=>d.open=false);
 await form.locator('button:has-text("Save structured policy")').click();await expect(page.locator('#policyForm')).toHaveCount(0);
 await row.locator('[data-policy]').click();
 await expect(form.locator('details[data-more=record]')).toHaveAttribute('open','');await expect(form.locator('[name=policyReference]')).toHaveValue('SYN-001');
 await expect(form.locator('details[data-more=product]')).toHaveAttribute('open','');await expect(form.locator('[name=detail_deathBenefit]')).toHaveValue('100000');
 await page.click('#closePolicy');
 await page.reload();await unlock(page);
 await nav(page,'clients');await page.locator('#main [data-person]').first().click();await tab(page,'overview');
 await expect(page.locator('.policy-row.managed')).toHaveCount(3);
 // Editor: goal chips toggle and persist; Client View step and duplicate sections absent.
 await clientAction(page,'cockpitEdit');
 await expect(page.locator('[data-step=presentation]')).toBeHidden();
 await page.click('[data-step=family]');
 for(const n of ['outstandingFactFind','objections','existingPolicies'])await expect(page.locator(`#sheetBody [name=${n}]`)).toBeHidden();
 const chip=g=>page.locator(`[data-goal="${g}"]`);
 await chip('Retirement').click();await chip('Education').click();await chip('Retirement').click();
 await expect(chip('Retirement')).toHaveAttribute('aria-pressed','false');await expect(chip('Education')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#f_goals')).toHaveValue('Education');
 await page.locator('#sheet button:has-text("Save encrypted record")').click();
 await clientAction(page,'cockpitEdit');await page.click('[data-step=family]');
 await expect(chip('Education')).toHaveAttribute('aria-pressed','true');await expect(chip('Retirement')).toHaveAttribute('aria-pressed','false');
 expect(errors).toEqual([]);
});

// 19 Nov 2026: income protection shows under Critical illness (owner); its benefit and target stay as one line there.
test('income protection sits with long-term care with an adviser-set target and no default',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Income protection',facts:{income:['known',120000]}});
 await tab(page,'overview');
 const card=page.locator('#insurancePortfolio [data-need=ltc] .pf-ip');
 await expect(card).toHaveCount(0);// nothing recorded and no target: no extra line
 await addPolicy(page,{category:'income_protection',productName:'Synthetic disability income plan',premiumAmount:900,details:{monthlyBenefit:4000,waitingPeriod:'90 days'}});
 await expect(page.locator('#insurancePortfolio [data-need=ltc]')).toContainText('Synthetic disability income plan');
 await expect(card).toContainText('S$4,000 / month');await expect(card).toContainText('Target not set');
 // Not mixed into long-term care or accident cover.
 await expect(page.locator('.coverage-policy-card').filter({has:page.locator('h4',{hasText:/^Long-term care$/})})).toContainText('0 active recorded policies');
 await clientAction(page,'cockpitEdit');await page.click('[data-step=finances]');
 await page.locator('[data-fact-group=Protection] [name=incomeProtectionTargetPercent]').fill('60');
 await page.locator('#sheet button:has-text("Save encrypted record")').click();
 await tab(page,'overview');
 await expect(card).toContainText('Target 60% of monthly income = S$6,000 / month · gap S$2,000 / month');
 expect(errors).toEqual([]);
});

test('riders on a policy: multi-stage CI counts toward CI and early CI, accidental death toward Accident only',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Rider holder'});
 await tab(page,'overview');await page.click('#addPolicy');
 const form=page.locator('#policyForm');
 await form.locator('[name=category]').selectOption('death');await form.locator('[name=insurer]').fill('Great Eastern');
 await form.locator('[name=productName]').fill('Great Life Advantage 4');// typed in mixed case
 await expect(form.locator('#gla4Composite')).toBeVisible();
 await form.locator('[name=premiumFrequency]').selectOption('monthly');await form.locator('[name=premiumAmount]').fill('208.4');await form.locator('[name=sumAssured]').fill('100000');
 await form.locator('#policyRiders summary').click();
 await form.locator('#addRider').click();
 await form.locator('[name=riderName0]').fill('GREAT CI Advantage Plus Rider');await form.locator('[name=riderCovers0]').selectOption('ci_eci');await form.locator('[name=riderSum0]').fill('50000');
 await form.locator('#addRider').click();
 await form.locator('[name=riderName1]').fill('Accident Care Plus II Rider');await form.locator('[name=riderCovers1]').selectOption('accident');await form.locator('[name=riderSum1]').fill('100000');
 await form.locator('#addRider').click();
 await form.locator('[name=riderName2]').fill('Synthetic Hospital Income Rider');await form.locator('[name=riderCovers2]').selectOption('hospital_income');await form.locator('[name=riderSum2]').fill('200');
 await page.screenshot({path:join(ARTIFACTS,'policy-riders.png')});
 await form.locator('button:has-text("Save structured policy")').click();
 await expect(page.locator('#policyForm')).toHaveCount(0);
 const card=title=>page.locator('.coverage-policy-card').filter({has:page.locator('h4',{hasText:new RegExp(`^${title}$`)})});
 await expect(card('Death / TPD')).toContainText('S$100,000');
 await expect(card('Critical illness')).toContainText('S$50,000');
 await expect(card('Early critical illness')).toContainText('S$50,000');
 await expect(card('Accident')).toContainText('S$100,000');
 await expect(card('Hospital / Shield').locator('.coverage-policy-total')).toHaveText('S$200 / day');
 await expect(card('Hospital / Shield')).toContainText('Synthetic Hospital Income Rider');
 expect(errors).toEqual([]);
});

test('hospital plan: no sum assured, card shows hospital class and ward',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Shield holder'});
 await tab(page,'overview');await page.click('#addPolicy');
 const form=page.locator('#policyForm');
 await form.locator('[name=category]').selectOption('hospital');await form.locator('[name=insurer]').fill('AIA');
 await form.locator('[name=productName]').fill('Synthetic Shield Plan');
 await expect(form.locator('label:has([name=sumAssured])')).toBeHidden();
 await expect(form.locator('[name=detail_hospitalClass]')).toBeVisible();
 await form.locator('[name=premiumAmount]').fill('900');
 await form.locator('[name=detail_hospitalClass]').selectOption('Private');await form.locator('[name=detail_rider]').selectOption('Yes');await form.locator('[name=detail_riderName]').fill('Synthetic Max VitalCare');
 await page.screenshot({path:join(ARTIFACTS,'policy-hospital.png')});
 await form.locator('button:has-text("Save structured policy")').click();
 await expect(page.locator('#policyForm')).toHaveCount(0);
 const card=page.locator('.coverage-policy-card').filter({has:page.locator('h4',{hasText:/^Hospital \/ Shield$/})});
 await expect(card.locator('.coverage-policy-total')).toHaveText('Private hospital');
 await expect(card).toContainText('Synthetic Max VitalCare');await expect(card).not.toContainText('amounts unknown');
 expect(errors).toEqual([]);
});
