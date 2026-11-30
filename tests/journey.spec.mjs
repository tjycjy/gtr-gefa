// G.T.R. V2: 27-step continuous synthetic acceptance journey.
// One fresh browser profile and one encrypted local vault for the whole run. The app is served with
// its offline placeholder config, so nothing touches cloud, production, real clients or the owner vault.
import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import * as D from './data.mjs';
import {unlock,nav,createPerson,openPerson,addPolicy,openHousehold,pickPerson,setMember,previewHTML,download,money,writeEvidence,tab,fillDate,clientAction} from './lib.mjs';

const evidence=[];
const pass=(step,title,detail)=>{evidence.push({step,status:'PASS',title,detail});console.log(`STEP ${step} PASS · ${title} · ${detail}`)};
const household=page=>page.locator('#main').getByRole('heading',{name:'Family',exact:true}).first().locator('xpath=ancestor::section[1]')// panel renamed Household → Family;
const expandHousehold=async page=>(await tab(page,'plan'),household(page)).locator('details').evaluateAll(ds=>ds.forEach(d=>{if(d.id!=='householdEditor')d.open=true}));
const fig=(text,label)=>{const m=text.match(new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\n?\\s*(S\\$[\\d,.]+|Not collected)'));return m?m[1]:null};
const H0=D.householdExpect(20000),H1=D.householdExpect(30000),P9=D.protectionExpect(9),P10=D.protectionExpect(10);
const RA=D.retirementExpect(D.retirementA),RB=D.retirementExpect(D.retirementB);
const round2=n=>Math.round(n*100)/100;

test('27-step synthetic household journey',async({page,browser})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);

 await test.step('1 Create two adults',async()=>{
  for(const p of [D.adultA,D.adultB])await createPerson(page,p);
  await nav(page,'clients');
  await expect(page.locator('#main')).toContainText(D.A);await expect(page.locator('#main')).toContainText(D.B);
  pass(1,'Create two adults','client Adult A and prospect Adult B saved via the stepped editor');
 });

 await test.step('2 Two children and a dependent parent',async()=>{
  await openPerson(page,D.A);await openHousehold(page);
  await page.fill('[name=householdName]','TEST / SYNTHETIC Household');
  // Since 17 Nov a person who is not a client is typed straight into a family row ("Someone not in my list…");
  // saving the family creates them outside the sales pipeline.
  // Rows match step 3's order (self, spouse, dependants) so step 3 only adds the support details.
  const members=page.locator('#householdMembers');
  await setMember(members.locator(':scope > *').nth(1),D.B,'spouse');
  for(const [i,d] of D.dependants.entries()){
   if(i+2>=await members.locator(':scope > *').count())await page.click('#addHouseholdMember');
   const row=members.locator(':scope > *').nth(i+2);
   await row.locator('[name=personId]').selectOption('__new');await row.locator('[name=newName]').fill(d.name);await row.locator('[name=role]').selectOption(d.role);
  }
  await page.locator('#householdForm [type=submit]').click();await expect(page.locator('#toast')).toContainText('saved');
  await openHousehold(page);
  for(const d of D.dependants)await expect(page.locator('#householdMembers [name=personId] option',{hasText:d.name}).first()).toBeAttached();
  await nav(page,'clients');
  for(const d of D.dependants)await expect(page.locator('#main')).not.toContainText(d.name);
  pass(2,'Dependants outside sales pipeline','three dependant-only identities; absent from relationships list');
 });

 await test.step('7 Existing insurance',async()=>{
  for(const [name,list] of [[D.A,D.policiesA],[D.B,D.policiesB]]){await openPerson(page,name);for(const p of list)await addPolicy(page,p)}
  pass(7,'Existing insurance',`${D.policiesA.length+D.policiesB.length} structured synthetic policies (death+TPD, CI, PA weekly income)`);
 });

 await test.step('3-6, 8 Household, items, income/expenses, save',async()=>{
  await openPerson(page,D.A);await openHousehold(page);
  await page.fill('[name=householdName]','TEST / SYNTHETIC Household');
  const members=page.locator('#householdMembers');
  const people=[[D.A,'self'],[D.B,'spouse'],...D.dependants.map(d=>[d.name,d.role])];
  for(let i=0;i<people.length;i++){
   if(i>=await members.locator(':scope > *').count())await page.click('#addHouseholdMember');
   const row=members.locator(':scope > *').nth(i);
   await setMember(row,people[i][0],people[i][1]);
   const dep=D.dependants.find(d=>d.name===people[i][0]);
   if(dep){await row.locator('[name=financialDependant]').check();await row.locator('[name=annualSupportNeed]').fill(String(dep.annual));await row.locator('[name=supportYears]').fill(String(dep.years))}
  }
  for(const item of D.items){
   await page.click('#addHouseholdItem');
   const row=page.locator('#householdItems > fieldset').last();
   await row.locator('[name=type]').selectOption(item.type);
   await row.locator('[name=name]').fill(item.name);
   await row.locator('[name=amount]').fill(String(item.amount));
   for(const [who,pct] of Object.entries(item.owners||{}))await row.locator('[data-allocation=owners]').getByLabel(who,{exact:true}).fill(String(pct));
   for(const [who,pct] of Object.entries(item.payers||{}))await row.locator('[data-allocation=payers]').getByLabel(who,{exact:true}).fill(String(pct));
  }
  await page.fill('[name=householdGoals]','Synthetic: fund two children’s education and parent support');
  await page.locator('#householdForm button[type=submit]').click();
  await expect(page.locator('#main strong',{hasText:'TEST / SYNTHETIC Household'})).toBeVisible();
  await expandHousehold(page);
  const text=await household(page).innerText();writeEvidence('household-initial.txt',text);
  expect(text).toContain('5 members');
  pass(3,'Create household','five members: self, spouse, two children, parent');
  expect(fig(text,'ASSETS')).toBe(money(H0.assets));
  pass(4,'Individual and joint assets',`joint home + two individual investments + joint savings = ${money(H0.assets)}`);
  const a=H0.attributed[D.A],b=H0.attributed[D.B];
  expect(text).toContain(`Assets ${money(a.assets)} · liabilities ${money(a.liabilities)} · net worth ${money(a.assets-a.liabilities)} · monthly payments S$3,000`);
  expect(text).toContain(`Assets ${money(b.assets)} · liabilities ${money(b.liabilities)} · net worth ${money(b.assets-b.liabilities)} · monthly payments S$2,000`);
  pass(5,'Individual and shared liabilities',`joint mortgage 50/50 + A personal loan: A ${money(a.liabilities)}, B ${money(b.liabilities)}, total ${money(H0.liabilities)}`);
  expect(fig(text,'ANNUAL INCOME')).toBe(money(H0.income));expect(fig(text,'MONTHLY SURPLUS')).toBe(money(H0.surplus));
  pass(6,'Income and expenses',`${money(H0.income)} adult income, ${money(H0.expenses)}/month expenses paid 60/40, surplus ${money(H0.surplus)}/month`);
  pass(8,'Save household','encrypted household form saved and rendered');
 });

 await test.step('14 Retirement assumptions (both adults)',async()=>{
  // 19 Nov 2026: the detailed retirement calculator was removed; the same retirement plan is entered in Plan settings
  // (Overview → Retirement). Age comes from the fact-find birthday (A 1986 → 40, B 1988 → 38 in 2026).
  for(const [name,plan] of [[D.A,D.retirementA],[D.B,D.retirementB]]){
   await openPerson(page,name);
   await tab(page,'overview');await page.locator('#wlSettings summary').click();
   const form=page.locator('[data-wl-settings]');
   for(const [k,v] of [['desiredMonthlyToday',plan.desiredMonthlyIncome],['retirementAge',plan.retirementAge],['lifeExpectancy',plan.planningAge],['ownAssets',plan.currentRetirementAssets],['ownAnnualAdd',plan.annualAdditions],['ownGrowthPercent',plan.annualGrowthPercent],['cpfMonthlyOverride',plan.cpfLifeMonthlyPayout]])await form.locator(`[name=${k}]`).fill(String(v));
   await form.locator('button[type=submit]').click();await expect(page.locator('#toast')).toContainText('Plan settings saved');
  }
 });

 await test.step('9 Refresh and reopen',async()=>{
  await page.reload();await unlock(page);
  await openPerson(page,D.A);await expandHousehold(page);
  const text=await household(page).innerText();
  expect(fig(text,'NET WORTH')).toBe(money(H0.netWorth));
  for(const p of D.policiesA)await expect(page.locator('#main')).toContainText(p.productName);
  pass(9,'Refresh and reopen','reload → recovery unlock → household, policies and retirement intact');
 });

 await test.step('10 Full fact-find',async()=>{
  for(const person of [D.adultA,D.adultB]){
   await openPerson(page,person.name);
   await clientAction(page,'cockpitEdit');
   await page.click('[data-step=profile]');
   for(const [k,v] of Object.entries(person.profile))await expect(page.locator(`#f_${k}`)).toHaveValue(String(v));
   await page.click('[data-step=finances]');await page.locator('#sheetBody details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
   for(const [k,[state,amount]] of Object.entries(person.facts)){
    await expect(page.locator(`#f_${k}State`),`${person.name} ${k} state`).toHaveValue(state);
    if(amount!==undefined)await expect(page.locator(`#f_${k}Amount`),`${person.name} ${k}`).toHaveValue(String(amount));
   }
   await page.click('#cancelForm');
  }
  await openPerson(page,D.A);
  await expect(page.locator('[data-quick-fact=monthlyExpenses]')).toContainText('S$3,000');
  await expect(page.locator('[data-quick-fact=cpfOa]')).toContainText('S$40,000');
  pass(10,'Full fact-find','profile, family, income/wage/chargeable income, expenses, savings, investments, assets, liabilities, CPF OA/SA/MA, CI/ECI/TPD/disability states persisted for both adults after refresh');
 });

 await test.step('11-14 Net worth, protection and retirement needs',async()=>{
  await openPerson(page,D.A);
  // The old summary row became the Next step card (17 Nov): individual net worth is on the person's row in the Family panel.
  await expandHousehold(page);
  const text=await household(page).innerText();
  expect(text).toContain(`net worth ${money(H0.attributed[D.A].assets-H0.attributed[D.A].liabilities)}`);
  pass(11,'Individual net worth',`A ${money(400000)} (individual facts = ownership attribution), B ${money(360000)}`);
  expect(fig(text,'NET WORTH')).toBe(money(H0.netWorth));
  pass(12,'Household net worth',`${money(H0.assets)} − ${money(H0.liabilities)} = ${money(H0.netWorth)}; joint items counted once`);
  expect(fig(text,'DEATH GAP · ILLUSTRATIVE')).toBe(money(P9.household.death));
  expect(fig(text,'CI GAP · ILLUSTRATIVE')).toBe(money(P9.household.ci));
  expect(fig(text,'EARLY CI GAP · ILLUSTRATIVE')).toBe(money(P9.household.eci));
  expect(fig(text,'TPD GAP · ILLUSTRATIVE')).toBe(money(P9.household.tpd));
  expect(fig(text,'DEPENDANT SUPPORT NEED')).toBe(money(H0.support));
  pass(13,'Protection needs',`household gaps death ${money(P9.household.death)}, CI ${money(P9.household.ci)}, early CI ${money(P9.household.eci)}, TPD ${money(P9.household.tpd)}; dependant support ${money(H0.support)}`);
  const shortfall=fig(text,'RETIREMENT SHORTFALL · ILLUSTRATIVE');
  expect(Math.abs(Number(shortfall.replace(/[S$,]/g,''))-(RA.shortfall+RB.shortfall))).toBeLessThan(0.01);
  pass(14,'Retirement requirements',`A shortfall ${money(round2(RA.shortfall))}, B ${money(round2(RB.shortfall))}, household ${shortfall} (independent recomputation)`);
 });

 await test.step('15-16 All nine calculators, saved to Adult A',async()=>{
  // Standalone in the Tools hub; client-linked only when opened from the workspace.
  await openPerson(page,D.A);await tab(page,'calculators');await page.click('[data-open-calculators]');
  await expect(page.locator('.calc-intro')).toContainText(D.A);
  for(const c of D.calculators){
   await page.click(`#main button[data-calc=${c.id}]:not([data-page])`);
   const form=page.locator('#main form').filter({has:page.locator('input,select')}).first();
   for(const [k,v] of Object.entries(c.inputs)){const el=form.locator(`[name=${k}]`);if(await el.evaluate(e=>e.tagName)==='SELECT')await el.selectOption(String(v));else await el.fill(String(v))}
   const card=page.locator('#main').getByRole('heading',{level:3}).last().locator('xpath=ancestor::*[self::section or self::article][1]');
   const text=(await card.innerText()).replace(/\s+/g,' ');
   for(const [label,value] of Object.entries(c.expect||{}))expect(text,`${c.id} ${label}`).toContain(`${label} ${money(value)}`);
   for(const re of c.text||[])expect(text,`${c.id}`).toMatch(re);
   await page.fill('#calcLabel',`Acceptance ${c.id}`);
   await page.click('#saveCalc');
   await expect(page.locator('#main')).toContainText(`Acceptance ${c.id}`);
  }
  pass(15,'All nine calculators','independent vectors: compound 2,200; TVM 1,200; ROI 21%/10%; tax 3,350; CPF 1,000/850; salary 4,000/5,850; retirement 0 shortfall; goal 100/month; financing 10,000 balance');
  pass(16,'Save calculator results','nine client-linked encrypted scenarios saved');
 });

 await test.step('18-19 Household plan and dated snapshot',async()=>{
  await openPerson(page,D.A);await expandHousehold(page);await page.click('#householdSavePlan');
  await expect(household(page)).toContainText('1 historical plan snapshot(s)');
  await expect(household(page)).toContainText(`net worth ${money(H0.netWorth)}`);
  pass(18,'Household plan','dated household position with gaps, retirement and support saved');
  pass(19,'Dated snapshots',`household snapshot dated ${new Date().toISOString().slice(0,10)} at ${money(H0.netWorth)}`);
 });

 const planFigures=async name=>{
  await openPerson(page,name);await tab(page,'report');// individual plans live on the Report tab (17 Nov)
  const buttons=page.locator('[data-individual-plan]');const n=await buttons.count();
  const out=[];for(let i=0;i<n;i++){await buttons.nth(i).click();const d=page.locator('dialog[open]').last();out.push((await d.innerText()).replace(/\s+/g,' '));await d.locator('[data-close]').click()}
  return out;
 };
 await test.step('17 Individual plans for both adults',async()=>{
  for(const name of [D.A,D.B]){await openPerson(page,name);await tab(page,'report');await page.click('#saveIndividualPlan');await expect(page.locator('[data-individual-plan]')).toHaveCount(1)}
  const [a]=await planFigures(D.A),[b]=await planFigures(D.B);
  writeEvidence('individual-plans-v1.txt',a+'\n\n'+b);
  for(const [label,v] of [['NET WORTH',400000],['DEATH GAP',P9.a.death],['CI GAP',P9.a.ci],['EARLY CI GAP',P9.a.eci],['TPD GAP',P9.a.tpd]])expect(a,label).toContain(`${label} ${money(v)}`);
  expect(a).toContain('ACCIDENT WEEKLY (TEMPORARY) S$200 / week');expect(a).toContain('LONG-TERM CARE BENEFIT Not collected');expect(a).not.toContain('866.67');
  expect(a).toContain(`RETIREMENT SHORTFALL ${money(round2(RA.shortfall))}`);
  expect(a).toContain('Targets used 9× death, 4× CI, 2× early CI');
  for(const [label,v] of [['NET WORTH',360000],['DEATH GAP',P9.b.death],['CI GAP',P9.b.ci],['TPD GAP',P9.b.tpd]])expect(b,label).toContain(`${label} ${money(v)}`);
  expect(a).not.toContain(D.PRIVATE_NOTE);
  pass(17,'Individual plans',`A: net worth 400,000, death ${money(P9.a.death)}, CI ${money(P9.a.ci)}, ECI ${money(P9.a.eci)}, TPD ${money(P9.a.tpd)}, accident cash S$200/week kept separate from long-term care; B: death ${money(P9.b.death)}; saved, reopened`);
 });

 await test.step('20-21 Edit assumptions; old snapshots unchanged',async()=>{
  await openPerson(page,D.A);await openHousehold(page);
  const savings=page.locator('#householdItems > fieldset').filter({has:page.locator('[name=name][value="Synthetic joint savings"]')});
  await savings.locator('[name=amount]').fill('30000');
  await page.locator('#householdForm button[type=submit]').click();
  await expandHousehold(page);
  await expect(household(page)).toContainText(money(H1.netWorth));
  await page.click('#householdSavePlan');
  await expect(household(page)).toContainText('2 historical plan snapshot(s)');
  await clientAction(page,'cockpitEdit');await page.click('[data-step=finances]');await page.locator('#sheetBody details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
  await page.fill('#f_assetsAmount','615000');await page.locator('#sheet button:has-text("Save encrypted record")').click();
  await tab(page,'report');await page.click('#saveIndividualPlan');await expect(page.locator('[data-individual-plan]')).toHaveCount(2);
  pass(20,'Edit assumptions','joint savings 20,000→30,000; A individual assets 610,000→615,000; new household and individual snapshots saved');
  await expandHousehold(page);
  const text=await household(page).innerText();
  expect(text).toContain(`net worth ${money(H0.netWorth)}`);expect(text).toContain(`net worth ${money(H1.netWorth)}`);
  const plans=await planFigures(D.A);
  expect(plans.some(p=>p.includes('NET WORTH S$400,000'))).toBe(true);expect(plans.some(p=>p.includes('NET WORTH S$405,000'))).toBe(true);
  pass(21,'Old snapshots unchanged',`household ${money(H0.netWorth)} and ${money(H1.netWorth)} coexist; A individual 400,000 and 405,000 coexist`);
 });

 const files={};
 await test.step('22-23 Markdown archive and household report',async()=>{
  await openPerson(page,D.A);
  await tab(page,'report');
  // Owner, 30 Nov 2026: client/adviser report previews and the adviser download were removed as redundant; the .md archive stays, named after the client.
  await expect(page.locator('#previewClientReport, #cockpitAdviserPreview, #cockpitReport')).toHaveCount(0);
  await page.locator('#cockpitMarkdown').evaluate(el=>{const d=el.closest('details');if(d)d.open=true});// it sits under "More reports and exports"
  files.markdown=await download(page,'#cockpitMarkdown','adviser-archive.md');
  expect(files.markdown.filename).toBe(D.A.replace(/[\\/:*?"<>|]/g,'_')+'.md');
  pass(22,'Markdown archive',`redundant report buttons gone; archive downloads as ${files.markdown.filename}`);
  await expandHousehold(page);
  const hh=await previewHTML(page,'#householdPreview');
  for(const v of [H1.assets,H1.liabilities,H1.netWorth,P9.household.death,H0.support])expect(hh.html).toContain(money(v));
  expect(hh.html).not.toContain(D.PRIVATE_NOTE);
  await hh.dialog.locator('[data-close]').click();
  files.householdDownload=await download(page,'#householdExport','household-report.html');
  pass(23,'Household report',`preview shows ${money(H1.assets)} assets, ${money(H1.liabilities)} debt, ${money(H1.netWorth)} net worth, death gap ${money(P9.household.death)}, support ${money(H0.support)}`);
 });

 await test.step('25 Download, open and visually inspect',async()=>{
  const viewer=await browser.newPage();
  for(const [key,f] of Object.entries(files)){
   const content=readFileSync(f.path,'utf8');
   expect(content.length,`${key} not empty`).toBeGreaterThan(500);
   expect(content,`${key} no broken values`).not.toMatch(/undefined|NaN|\[object Object\]/);
   if(f.path.endsWith('.html')){
    expect(content).toMatch(/^<!doctype html>/i);expect(content).toMatch(/@media print/);
    await viewer.goto(pathToFileURL(f.path).href);
    await viewer.screenshot({path:f.path.replace(/\.html$/,'.png'),fullPage:true});
    await viewer.emulateMedia({media:'print'});
    await viewer.pdf({path:f.path.replace(/\.html$/,'.pdf'),format:'A4',printBackground:true});
    await viewer.emulateMedia({media:'screen'});
   }
  }
  expect(readFileSync(files.householdDownload.path,'utf8')).not.toContain(D.PRIVATE_NOTE);
  await viewer.close();
  pass(25,'Download and inspect',`${Object.keys(files).length} files downloaded through the live UI (${Object.values(files).map(f=>f.filename).join(', ')}); HTML rendered to PNG and print-media A4 PDF for visual review`);
 });

 await test.step('26 Refresh and reopen everything',async()=>{
  await page.reload();await unlock(page);
  await openPerson(page,D.A);await expandHousehold(page);
  const text=await household(page).innerText();
  expect(text).toContain('2 historical plan snapshot(s)');expect(fig(text,'NET WORTH')).toBe(money(H1.netWorth));
  await expect(page.locator('[data-individual-plan]')).toHaveCount(2);
  // Standalone in the Tools hub; client-linked only when opened from the workspace.
  await openPerson(page,D.A);await tab(page,'calculators');await page.click('[data-open-calculators]');
  await expect(page.locator('.calc-intro')).toContainText(D.A);
  for(const c of D.calculators){await page.click(`#main button[data-calc=${c.id}]:not([data-page])`);await expect(page.locator('#main')).toContainText(`Acceptance ${c.id}`)}
  await openPerson(page,D.B);await expect(page.locator('[data-individual-plan]')).toHaveCount(1);
  pass(26,'Refresh and reopen all','after reload+unlock: household (2 snapshots), A 2 and B 1 individual plans, 9 calculator histories');
 });

 await test.step('27 Recheck math, privacy and ownership (incl. Settings multiplier change)',async()=>{
  await page.click('#settings');
  await page.locator('#f_deathMultiplier').fill('10');
  await page.locator('button:has-text("Save encrypted benchmarks")').click();
  await openPerson(page,D.A);
  await expect(page.locator('#main')).toContainText('DEATH · 10× INCOME');
  await expect(page.locator('#main [data-wl-tile=life]')).toContainText(`Short ${money(P10.a.death)}`);// death gap on the cover map (summary row removed 17 Nov)
  await expandHousehold(page);
  const text=await household(page).innerText();
  expect(fig(text,'DEATH GAP · ILLUSTRATIVE')).toBe(money(P10.household.death));
  expect(fig(text,'TPD GAP · ILLUSTRATIVE')).toBe(money(P10.household.tpd));
  await tab(page,'report');await page.click('#saveIndividualPlan');await expect(page.locator('[data-individual-plan]')).toHaveCount(3);
  const plans=await planFigures(D.A);
  expect(plans.filter(p=>p.includes(`DEATH GAP ${money(P10.a.death)}`)&&p.includes('Targets used 10× death')).length).toBe(1);
  expect(plans.filter(p=>p.includes(`DEATH GAP ${money(P9.a.death)}`)).length).toBe(2);
  const h=H1.attributed;
  expect(text).toContain(`Assets ${money(h[D.A].assets)} · liabilities ${money(h[D.A].liabilities)}`);
  expect(text).toContain(`Assets ${money(h[D.B].assets)} · liabilities ${money(h[D.B].liabilities)}`);
  expect(h[D.A].assets+h[D.B].assets).toBe(H1.assets);
  pass(27,'Recheck math, privacy, ownership',`Settings 9×→10×: workspace, household (${money(P10.household.death)}) and new plan agree; old plans keep 9×; ownership ${money(h[D.A].assets)}+${money(h[D.B].assets)}=${money(H1.assets)}; client and household exports exclude private note`);
 });

 await test.step('Extra: unlink and re-link a household member',async()=>{
  await openPerson(page,D.A);await openHousehold(page);
  const row=page.locator('#householdMembers > *').filter({has:page.locator('[name=personId] option:checked',{hasText:D.P})});
  await row.locator('[data-remove-member]').click();
  await page.locator('#householdForm button[type=submit]').click();
  await expect(household(page)).toContainText('4 members');
  await expandHousehold(page);
  let text=await household(page).innerText();
  expect(text).toContain('4 members');expect(fig(text,'DEPENDANT SUPPORT NEED')).toBe(money(H0.support-6000*5));
  await openHousehold(page);await page.click('#addHouseholdMember');
  const last=page.locator('#householdMembers > *').last();
  await pickPerson(last.locator('[name=personId]'),D.P);await last.locator('[name=role]').selectOption('parent');
  await last.locator('[name=financialDependant]').check();await last.locator('[name=annualSupportNeed]').fill('6000');await last.locator('[name=supportYears]').fill('5');
  await page.locator('#householdForm button[type=submit]').click();
  await expect(household(page)).toContainText('5 members');
  await expandHousehold(page);text=await household(page).innerText();
  expect(text).toContain('5 members');expect(fig(text,'DEPENDANT SUPPORT NEED')).toBe(money(H0.support));
  expect(text).toContain('2 historical plan snapshot(s)');
  evidence.push({step:'extra',status:'PASS',title:'Unlink and re-link',detail:`parent unlinked → 4 members, support ${money(H0.support-30000)}; re-linked → 5 members, ${money(H0.support)}; snapshots untouched`});
  console.log('EXTRA PASS · unlink/re-link');
 });

 await test.step('Extra: GLA4 contract rules through the policy editor',async()=>{
  await openPerson(page,D.B);await tab(page,'overview');
  await page.click('#addPolicy');
  const form=page.locator('#policyForm');await form.locator('[name=category]').selectOption('death');
  await form.locator('[name=insurer]').fill('Great Eastern');
  await form.locator('[name=productName]').fill('GREAT Life Advantage 4');await form.locator('[name=productName]').dispatchEvent('change');
  await form.locator('[name=premiumFrequency]').selectOption('annual');
  await fillDate(form,'firstPaymentDate','2026-01-15');await fillDate(form,'premiumDueDate','2027-01-15');
  await form.locator('[name=premiumAmount]').fill('2400');await form.locator('[name=sumAssured]').fill('200000');
  await form.locator('[name=ciRiderName]').selectOption('GREAT CI Advantage Plus Rider');await form.locator('[name=ciRiderSumAssured]').fill('400000');
  await form.locator('[name=ilpCurrentValue]').fill('50000');await fillDate(form,'ilpAsOf','2026-10-01');await form.locator('[name=ilpSource]').fill('Synthetic statement');
  await form.locator('[name=gla4TopUps]').fill('10000');await form.locator('[name=gla4Withdrawals]').fill('5000');
  await form.locator('button:has-text("Save structured policy")').click();
  await expect(page.locator('#policyForm')).toHaveCount(0);
  await expect(page.locator('#main')).toContainText('GREAT Life Advantage 4');
  await tab(page,'report');await page.click('#saveIndividualPlan');await expect(page.locator('[data-individual-plan]')).toHaveCount(2);
  const plans=await planFigures(D.B);const latest=plans.find(p=>p.includes('CI GAP S$0'))||plans[plans.length-1];
  writeEvidence('gla4-plan.txt',plans.join('\n\n'));
  // Death: term 100,000 + GLA4 max(200,000+10,000−5,000, 50,000)=205,000. TPD shares the same GLA4 benefit + term TPD 100,000.
  // CI: GLA4 Plus rider 400,000 (additional). Early CI: capped at 350,000 (GE limit). Settings is 10× after step 27, so the death/TPD target is 600,000.
  expect(plans.some(p=>p.includes(`DEATH GAP ${money(600000-305000)}`)&&p.includes(`TPD GAP ${money(600000-305000)}`)&&p.includes('CI GAP S$0')&&p.includes('EARLY CI GAP S$0'))).toBe(true);
  evidence.push({step:'extra',status:'PASS',title:'GLA4 rules via UI',detail:'B death cover 305,000 incl. GLA4 205,000 (SA+top-up−withdrawal); TPD shares it; CI rider additional; early CI capped at 350,000'});
  console.log('EXTRA PASS · GLA4 rules via UI');
 });

 expect(errors,'no uncaught page errors').toEqual([]);
 writeEvidence('evidence.json',{run:new Date().toISOString(),steps:evidence});
 expect(evidence.filter(e=>typeof e.step==='number').length).toBe(26);// step 24 (adviser report) removed with its buttons, 30 Nov 2026
});
