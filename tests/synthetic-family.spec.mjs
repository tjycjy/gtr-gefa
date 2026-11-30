// Owner UAT §4: a clearly fictional Tan family in a disposable browser vault (offline config, no cloud).
// Demonstrates linking, the family tree, Individual/Couple/Household views, combined income, shared items
// counted once, unlinking with both records intact, and restoring the link. Screenshots: artifacts/family-demo-*.png.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,openPerson,openHousehold,pickPerson,setMember,tab,addPolicy,writeEvidence,ARTIFACTS,clientAction} from './lib.mjs';
import {join} from 'node:path';

const S='TEST / SYNTHETIC ',DAN=S+'Daniel Tan',MIC=S+'Michelle Tan',ETH=S+'Ethan Tan',CHL=S+'Chloe Tan',ALI=S+'Alice Tan';
const people=[
 {kind:'client',name:DAN,profile:{birthday:'1986-05-20',occupation:'Synthetic project manager'},family:{goals:'Synthetic: retire at 62; fund both children’s university'},facts:{income:['known',120000],expenses:['known',2500],savings:['known',30000],investments:['known',60000],cpfOa:['known',80000],cpfSa:['known',40000],cpfMa:['known',35000]}},
 {kind:'client',name:MIC,profile:{birthday:'1988-03-02',occupation:'Synthetic pharmacist'},family:{goals:'Synthetic: part-time from 55; education fund'},facts:{income:['known',84000],expenses:['known',2000],savings:['known',40000],cpfOa:['known',50000],cpfSa:['known',25000],cpfMa:['known',28000]}},
 {kind:'client',name:ETH,profile:{birthday:'2016-06-01'},family:{goals:'Synthetic: university in 2034 (S$120,000 estimate)'},facts:{income:['known',0]}},
 {kind:'client',name:CHL,profile:{birthday:'2019-04-15'},family:{goals:'Synthetic: university in 2037 (S$120,000 estimate)'},facts:{income:['known',0]}},
 {kind:'client',name:ALI,profile:{birthday:'1958-02-10',occupation:'Synthetic retiree'},family:{goals:'Synthetic: healthcare and long-term care costs'},facts:{income:['known',0],savings:['known',80000]}},
];
const policies={[DAN]:[{category:'death',productName:'SYNTHETIC Term Life (Daniel)',premiumAmount:1200,sumAssured:500000,details:{deathBenefit:500000,tpdBenefit:500000}},{category:'ci',productName:'SYNTHETIC CI (Daniel)',premiumAmount:1500,sumAssured:100000,details:{ciBenefit:100000}}],
 [MIC]:[{category:'death',productName:'SYNTHETIC Whole Life (Michelle)',premiumAmount:2400,sumAssured:150000,details:{deathBenefit:150000}},{category:'ci',productName:'SYNTHETIC CI (Michelle)',premiumAmount:800,sumAssured:50000,details:{ciBenefit:50000}}],
 [ALI]:[{category:'hospital',productName:'SYNTHETIC Shield plan (Alice)',premiumAmount:1900}]};
// Shared items: one property and one housing loan, each owned 50/50, so each is counted once.
const items=[
 {type:'asset',name:'SYNTHETIC shared condo (joint)',amount:900000,owners:{[DAN]:50,[MIC]:50}},
 {type:'asset',name:'SYNTHETIC Daniel investments',amount:60000,owners:{[DAN]:100}},
 {type:'asset',name:'SYNTHETIC Michelle savings',amount:40000,owners:{[MIC]:100}},
 {type:'asset',name:'SYNTHETIC Alice savings',amount:80000,owners:{[ALI]:100}},
 {type:'liability',name:'SYNTHETIC joint housing loan',amount:450000,owners:{[DAN]:50,[MIC]:50}},
 {type:'expense',name:'SYNTHETIC household expenses',amount:6000,owners:{[DAN]:50,[MIC]:50},payers:{[DAN]:60,[MIC]:40}},
];
const household=page=>page.locator('#main').getByRole('heading',{name:'Family',exact:true}).first().locator('xpath=ancestor::section[1]');
const expand=async page=>{await tab(page,'plan');await household(page).locator('details').evaluateAll(ds=>ds.forEach(d=>{if(d.id!=='householdEditor')d.open=true}))};
const fig=(text,label)=>{const m=text.match(new RegExp(label+'\\s*\\n?\\s*(S\\$[\\d,.]+|Not collected)'));return m?m[1]:null};
const shot=async(page,name,target=page)=>{await target.screenshot({path:join(ARTIFACTS,`family-demo-${name}.png`)})};
const members=page=>page.locator('#householdMembers');
async function setMembers(page,list){
 await openPerson(page,DAN);await openHousehold(page);
 const rows=members(page).locator(':scope > *');
 for(let i=0;i<list.length;i++){
  if(i>=await rows.count())await page.click('#addHouseholdMember');
  const row=rows.nth(i);await setMember(row,list[i][0],list[i][1]);
  if(list[i][2]){await row.locator('[name=financialDependant]').check();await row.locator('[name=annualSupportNeed]').fill(String(list[i][2]));await row.locator('[name=supportYears]').fill(String(list[i][3]))}
 }
}
const save=async page=>{await page.evaluate(()=>{document.querySelector('#toast').textContent=''});await page.locator('#householdForm [type=submit]').click();await expect(page.locator('#toast')).toContainText('Household saved',{timeout:4000}).catch(async e=>{throw Error('Household not saved: '+await page.locator('#householdMessage').innerText())})};

test('synthetic Tan family: link, view, switch, aggregate once, unlink, restore',async({page})=>{
 test.setTimeout(600_000);
 const errors=[],evidence=[];page.on('pageerror',e=>errors.push(e.message));
 const pass=(n,t,d)=>{evidence.push({step:n,title:t,detail:d});console.log(`STEP ${n} PASS · ${t} · ${d}`)};
 await page.goto('/');await unlock(page);
 for(const p of people)await createPerson(page,p);
 for(const [name,list] of Object.entries(policies)){await openPerson(page,name);for(const p of list)await addPolicy(page,p)}

 // 1. Husband and wife.
 await setMembers(page,[[DAN,'self'],[MIC,'spouse']]);
 await page.fill('[name=householdName]',S+'Tan family');
 await save(page);
 await openPerson(page,MIC);await clientAction(page,'cockpitFamily');
 await expect(page.locator('dialog.family-view .family-node',{hasText:'Daniel Tan'})).toContainText('Spouse');
 await page.keyboard.press('Escape');
 pass(1,'Link husband and wife','Daniel = reference person, Michelle = spouse; from Michelle’s view Daniel shows as Spouse');

 // 2–3. Both children, then the grandmother; household items.
 await setMembers(page,[[DAN,'self'],[MIC,'spouse'],[ETH,'child',15000,11],[CHL,'child',15000,14]]);await save(page);
 pass(2,'Link both children','Ethan and Chloe as children, each a financial dependant with an education support need');
 await setMembers(page,[[DAN,'self'],[MIC,'spouse'],[ETH,'child',15000,11],[CHL,'child',15000,14],[ALI,'parent',12000,15]]);
 for(const item of items){
  await page.click('#addHouseholdItem');const row=page.locator('#householdItems > fieldset').last();
  await row.locator('[name=type]').selectOption(item.type);await row.locator('[name=name]').fill(item.name);await row.locator('[name=amount]').fill(String(item.amount));
  for(const [who,pct] of Object.entries(item.owners||{}))await row.locator('[data-allocation=owners]').getByLabel(who,{exact:true}).fill(String(pct));
  for(const [who,pct] of Object.entries(item.payers||{}))await row.locator('[data-allocation=payers]').getByLabel(who,{exact:true}).fill(String(pct));
 }
 await page.fill('[name=householdGoals]','Synthetic: university for Ethan (2034) and Chloe (2037); Alice’s care; retire at 62/55');
 await save(page);
 pass(3,'Link grandmother','Alice as Daniel’s parent (Ethan and Chloe’s grandmother), dependant 15 years');

 // 4. Family tree from Ethan's view.
 await openPerson(page,ETH);await clientAction(page,'cockpitFamily');
 const dlg=page.locator('dialog.family-view'),node=n=>dlg.locator('.family-node',{hasText:n});
 await expect(node('Daniel Tan')).toContainText('Parent');await expect(node('Michelle Tan')).toContainText('Parent');
 await expect(node('Alice Tan')).toContainText('Grandparent');await expect(node('Chloe Tan')).toContainText('Sibling');
 await expect(dlg).toContainText('5 linked people');
 for(const w of [1280,834,390]){await page.setViewportSize({width:w,height:w===390?844:900});await shot(page,`tree-${w}`,dlg)}
 await page.setViewportSize({width:1280,height:900});
 // 6. Combined income: Daniel 120,000 + Michelle 84,000 (children and Alice earn nothing).
 await expect(dlg).toContainText('S$204,000');
 await page.keyboard.press('Escape');
 pass(4,'View the family tree','From Ethan: Daniel and Michelle = Parent, Alice = Grandparent, Chloe = Sibling');

 // 5. Individual / Couple / Household views on Daniel's timeline.
 await openPerson(page,DAN);await tab(page,'plan');
 const panel=page.locator('.timeline-panel');await expect(panel).toBeVisible();
 for(const mode of ['Individual','Couple','Household']){
  await panel.getByRole('radio',{name:mode}).click();await expect(panel.getByRole('radio',{name:mode})).toBeChecked();
  await panel.scrollIntoViewIfNeeded();await shot(page,`timeline-${mode.toLowerCase()}`,panel);
 }
 await expect(panel.locator('.tl-readout')).toContainText('Household income');
 pass(5,'Switch Individual / Couple / Household','timeline mode switch on Daniel’s plan; screenshots of each');

 // 6–7. Household position: combined income; shared condo and loan counted once.
 await expand(page);
 const text=await household(page).innerText();writeEvidence('family-demo-household.txt',text);
 expect(fig(text,'ANNUAL INCOME')).toBe('S$204,000');
 expect(fig(text,'ASSETS')).toBe('S$1,080,000');// 900k condo once + 60k + 40k + 80k, not 1.98M
 expect(fig(text,'NET WORTH')).toBe('S$630,000');// 1,080,000 − joint housing loan 450,000 counted once
 expect(text).toContain('Assets S$510,000 · liabilities S$225,000');// Daniel: half the condo + own investments; half the loan
 expect(text).toContain('Assets S$490,000 · liabilities S$225,000');// Michelle
 await household(page).scrollIntoViewIfNeeded();await shot(page,'household-position',household(page));
 pass(6,'Calculate combined income','S$120,000 + S$84,000 = S$204,000 a year');
 pass(7,'Shared assets and liabilities counted once','assets S$1,080,000 (condo once), loan S$450,000 once; Daniel and Michelle each own 50%');

 // 8. Unlink Alice.
 await openHousehold(page);
 await members(page).locator(':scope > *').filter({has:page.locator('[name=personId] option:checked',{hasText:'Alice Tan'})}).locator('[data-remove-member]').click();
 await page.locator('#householdItems > fieldset').filter({has:page.locator('[name=name][value*="Alice savings"]')}).locator('[data-remove-item]').click().catch(()=>{});
 // The Alice savings item was owned by Alice; remove it with her (items must belong to current members).
 for(const row of await page.locator('#householdItems > fieldset').all())if((await row.locator('[name=name]').inputValue()).includes('Alice'))await row.locator('[data-remove-item]').click();
 await save(page);
 await openPerson(page,DAN);await clientAction(page,'cockpitFamily');
 await expect(dlg).toContainText('4 linked people');await expect(node('Alice Tan')).toHaveCount(0);await shot(page,'after-unlink',dlg);await page.keyboard.press('Escape');
 pass(8,'Unlink a member','Alice removed from the household; tree shows 4 people');

 // 9. Both records intact.
 await openPerson(page,ALI);
 await expect(page.locator('#main')).toContainText('SYNTHETIC Shield plan (Alice)');await expect(page.locator('#cockpitFamily')).toHaveCount(0);
 await openPerson(page,DAN);await expect(page.locator('#main')).toContainText('SYNTHETIC Term Life (Daniel)');
 pass(9,'Both records intact','Alice’s record and Shield policy remain; Daniel’s record and policies remain');

 // 10. Restore the relationship.
 await setMembers(page,[[DAN,'self'],[MIC,'spouse'],[ETH,'child',15000,11],[CHL,'child',15000,14],[ALI,'parent',12000,15]]);await save(page);
 await openPerson(page,ETH);await clientAction(page,'cockpitFamily');await expect(dlg).toContainText('5 linked people');await expect(node('Alice Tan')).toContainText('Grandparent');
 await shot(page,'restored',dlg);await page.keyboard.press('Escape');
 pass(10,'Restore the relationship','Alice re-linked as Daniel’s parent; Ethan sees Grandparent again');

 // Different protection shortfalls per adult (illustrative, practice benchmarks).
 await openPerson(page,DAN);await expand(page);
 const after=await household(page).innerText();writeEvidence('family-demo-household-restored.txt',after);
 expect(after).toContain('Daniel Tan');expect(after).toContain('Michelle Tan');
 writeEvidence('family-demo-evidence.json',evidence);
 expect(errors).toEqual([]);
});
