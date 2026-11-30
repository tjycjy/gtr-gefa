// Owner defect §6: extended roles with a custom label, reciprocal relationships, View Family
// (tree, combined finances, coverage, gaps, goals, timeline), unlink keeps both records.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,openPerson,openHousehold,pickPerson,setMember,tab,fillDate,ARTIFACTS,clientAction} from './lib.mjs';
import {join} from 'node:path';

const P='TEST / SYNTHETIC ';
test('family linking, View Family and unlink',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await unlock(page);
 const people=[['Fam Self',90000],['Fam Spouse',60000],['Fam Child',0],['Fam Grandma',0],['Fam Godmother',0],['Fam Former',50000]];
 for(const [name,income] of people)await createPerson(page,{kind:'client',name:P+name,facts:{income:['known',income]}});
 await openPerson(page,P+'Fam Self');
 await expect(page.locator('#cockpitFamily')).toHaveCount(0);// no household yet
 await openHousehold(page);
 await page.fill('[name=householdName]',P+'Family');
 const members=page.locator('#householdMembers');
 const links=[['Fam Self','self'],['Fam Spouse','spouse'],['Fam Child','child'],['Fam Grandma','parent'],['Fam Godmother','other'],['Fam Former','spouse']];
 for(let i=0;i<links.length;i++){
  if(i>=await members.locator(':scope > *').count())await page.click('#addHouseholdMember');
  const row=members.locator(':scope > *').nth(i);
  await setMember(row,P+links[i][0],links[i][1]);
 }
 // Simple rows: dates are tucked away and support amounts show only for a dependant.
 await expect(members.locator(':scope > *').nth(5).locator('[name=since]')).toBeHidden();
 await expect(members.locator(':scope > *').nth(1).locator('[name=annualSupportNeed]')).toBeHidden();
 await expect(members.locator(':scope > *').nth(2).locator('[name=annualSupportNeed]')).toBeVisible();
 await page.screenshot({path:join(ARTIFACTS,'household-simple.png'),fullPage:false});
 const other=members.locator(':scope > *').nth(4);
 await expect(other.locator('[name=roleLabel]')).toBeVisible();await other.locator('[name=roleLabel]').fill('Godmother');
 await expect(members.locator(':scope > *').nth(2).locator('[name=roleLabel]')).toBeHidden();
 await expect(members.locator(':scope > *').nth(1).locator('[name=role] option',{hasText:'Grandparent'})).toHaveCount(1);
 // Two current spouses save, with a non-blocking note.
 await page.locator('#householdForm [type=submit]').click();
 await expect(page.locator('#toast')).toContainText('2 current spouses or partners');
 // Mark the earlier marriage as former, with dates; an end before the start is refused.
 await openHousehold(page);
 const former=members.locator(':scope > *').nth(5);
 await former.locator('[name=relStatus]').selectOption('former');
 await fillDate(former,'since','2010-03-01');await fillDate(former,'until','2009-01-01');
 await page.locator('#householdForm [type=submit]').click();await expect(page.locator('#householdMessage')).toContainText('end before it starts');
 await fillDate(former,'until','2015-06-30');
 await page.locator('#householdForm [type=submit]').click();
 await expect(page.locator('#toast')).toHaveText(/Household saved in the encrypted vault\.$/);
 // View Family from the child's workspace: relationships are reciprocal.
 await openPerson(page,P+'Fam Child');
 await clientAction(page,'cockpitFamily');
 const dlg=page.locator('dialog.family-view');await expect(dlg).toBeVisible();
 const node=n=>dlg.locator('.family-node',{hasText:n});
 await expect(node('Fam Self')).toContainText('Parent');await expect(node('Fam Spouse')).toContainText('Parent');
 await expect(node('Fam Grandma')).toContainText('Grandparent');await expect(node('Fam Child')).toContainText('You are viewing');
 await expect(dlg.locator('.family-gen').first()).toContainText('Grandparents');
 await expect(node('Fam Former')).toContainText('Related through a former relationship');await expect(node('Fam Former')).toContainText('ended 30/06/2015 · not in combined finances');
 await expect(dlg).toContainText('ANNUAL INCOME');await expect(dlg).toContainText('S$150,000');// 90k + 60k, child and grandparent not double counted as earners? (grandparent income 0)
 await expect(dlg.locator('.family-table')).toContainText('Household');
 await expect(dlg).toContainText('Not included in any client report');
 for(const w of [1280,390]){await page.setViewportSize({width:w,height:900});await dlg.screenshot({path:join(ARTIFACTS,`view-family-${w}.png`)})}
 expect(await dlg.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
 await page.setViewportSize({width:1280,height:900});
 // Open the grandparent's workspace from the tree; from there the child is a grandchild.
 await node('Fam Grandma').click();
 await expect(page.locator('#main h2').first()).toHaveText(P+'Fam Grandma');
 await clientAction(page,'cockpitFamily');await expect(node('Fam Child')).toContainText('Grandchild');await expect(node('Fam Self')).toContainText('Child');
 await expect(node('Fam Godmother')).toContainText('Family member');
 // Household timeline shortcut.
 await dlg.locator('[data-family-timeline]').click();
 await expect(page.locator('[data-workspace-tab=plan]')).toHaveAttribute('aria-selected','true');await expect(page.locator('[data-timeline-panel]')).toBeInViewport();
 await expect(page.locator('[data-tl-age-note]')).toContainText('Fam Self');await expect(page.locator('[data-tl-age-note]')).not.toContainText('Fam Child');await expect(page.locator('[data-tl-age-note]')).not.toContainText('Fam Former');
 // Unlink the godmother: both records kept.
 await openPerson(page,P+'Fam Self');await openHousehold(page);
 await members.locator(':scope > *').filter({has:page.locator('[name=personId] option:checked',{hasText:'Fam Godmother'})}).locator('[data-remove-member]').click();
 await page.locator('#householdForm [type=submit]').click();await expect(page.locator('#toast')).toContainText('Household saved');
 await openPerson(page,P+'Fam Godmother');await expect(page.locator('#cockpitFamily')).toHaveCount(0);
 await openPerson(page,P+'Fam Self');await clientAction(page,'cockpitFamily');await expect(node('Fam Godmother')).toHaveCount(0);await expect(dlg).toContainText('5 linked people');
 expect(errors).toEqual([]);
});
