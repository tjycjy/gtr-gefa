// Import GE statement: a synthetic statement PDF is read in the browser, previewed, saved to the vault, and feeds
// the GE scorecard, the Fees tab and the existing reconciliation. A statement that does not add up is refused.
import {test,expect} from '@playwright/test';
import {unlock,ARTIFACTS,createPerson,nav} from './lib.mjs';
import {join} from 'node:path';
import {writeFileSync} from 'node:fs';
import {PDFDocument,StandardFonts} from '../app/vendor/pdf-lib/pdf-lib.esm.js';

const S='SGD';
const rows=total=>[
 ["REPRESENTATIVE'S DETAILED COMMISSION STATEMENT SEP-2026"],['Summary of Payments'],
 ['Brought forward from period ended: AUG-2026',S,'0.00'],['Life Commission',S,'1,060.00'],['Accident & Hospital Rider Commission',S,'0.00'],
 ['Standalone Accident & Health Commission',S,'40.00'],['Miscellaneous Items',S,'-48.00'],['Miscellaneous Taxable',S,'500.00'],['Total',S,total],
 ['Amount Payable On 25-SEP-26','GIRO','1,552.00'],
 ['STATEMENT FOR PERIOD ENDED: SEP-2026'],
 ['Life Commission'],
 ['Single Premium Commission','23/09/26','22/09/26','SEP-2026','0200000001','10162-FS','20,000.00','0.5000','100.00'],
 ['First Year Commission On','04/09/26','03/09/26','SEP-2026','0200000002','10040-FA','2,000.00','48.0000','960.00'],
 ['Net total','1,060.00','0.00'],
 ['Standalone Accident & Health'],
 ['Health First Year','04/09/26','03/09/26','SEP-2026','0200000006','M401G1','200.00','20.0000','40.00'],
 ['Net total','40.00','0.00'],
 ['Miscellaneous Items'],['OCBC_IPP','31/08/26','10001','Ocbc_Ipp Mdr For','-48.00','-48.00'],['Ipp For July 2026'],['Net total','-48.00'],
 ['Miscellaneous Taxable'],['RECRTM','19/09/26','10002','Recrtm Startup','500.00','500.00'],['Net total','500.00'],
 ['Amount Payable On 25-SEP-26','80000000','GIRO','1,552.00'],['Balance for period ended: SEP-2026','0.00'],
];
async function statementPdf(name,total){
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),page=doc.addPage([1190,842]);
 rows(total).forEach((row,r)=>row.forEach((cell,c)=>page.drawText(cell,{x:30+(c===0?0:170+(c-1)*115),y:810-r*20,size:8,font})));
 const path=join(ARTIFACTS,name);writeFileSync(path,await doc.save());return path;
}

test('import GE statement PDF, scorecard and Fees tab',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const good=await statementPdf('synthetic-ge-sep.pdf','1,552.00'),bad=await statementPdf('synthetic-ge-bad.pdf','1,600.00');
 await page.goto('/');await unlock(page);
 await nav(page,'tools');await page.click('[data-page=commission]');
 await expect(page.locator('#geScorecard')).toContainText('Import a GE statement');
 await page.click('#openGeImport');
 const sheet=page.locator('#geImportSheet');await expect(sheet).toBeVisible();
 await sheet.locator('#geImportFiles').setInputFiles([good,bad]);
 await expect(sheet.locator('#geImportStatus')).toContainText('1 of 2 ready to save');
 await expect(sheet.locator('.ge-preview').first()).toContainText('Matches GE totals');
 await expect(sheet.locator('.ge-preview.bad')).toContainText('Statement total');
 await expect(sheet.locator('.ge-preview').first()).toContainText('S$1,000.00');
 await expect(sheet.locator('.ge-preview').first()).toContainText('1,870');// 960×1.75 + 40×2.25 + 100×1
 await page.screenshot({path:join(ARTIFACTS,'ge-import-preview.png')});
 await sheet.locator('#geImportSave').click();
 await expect(sheet).toBeHidden();
 const card=page.locator('#geScorecard');
 await expect(card).toContainText('S$1,000.00');await expect(card).toContainText('S$1,100.00');await expect(card).toContainText('1,870');
 await expect(card).toContainText('S$500.00');
 await expect(page.locator('.earn-card.recognised')).toContainText('S$1,000');
 await page.click('[data-earn-tab=fees]');
 const fees=page.locator('#geFeesTab');await expect(fees).toBeVisible();await expect(page.locator('.earn-summary')).toBeHidden();
 await expect(fees).toContainText('Ocbc_Ipp Mdr For Ipp For July 2026');await expect(fees).toContainText('-S$48.00');await expect(fees).toContainText('S$1,552.00');
 for(const [w,h] of [[1440,900],[390,844]]){await page.setViewportSize({width:w,height:h});await page.screenshot({path:join(ARTIFACTS,`ge-fees-${w}.png`)});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),`no overflow at ${w}`).toBeLessThanOrEqual(0)}
 await page.click('[data-earn-tab=earnings]');await expect(fees).toBeHidden();
 // Re-import replaces the month; the earlier figures stay in the correction history only when they changed.
 await page.click('#openGeImport');await sheet.locator('#geImportFiles').setInputFiles([good]);
 await expect(sheet.locator('.ge-preview')).toContainText('already in your vault');
 await sheet.locator('#geImportSave').click();await expect(sheet).toBeHidden();
 await page.reload();await unlock(page);await nav(page,'tools');await page.click('[data-page=commission]');
 await expect(page.locator('#geScorecard')).toContainText('1,870');
 expect(errors).toEqual([]);
});

test('statement months show in the commission table and statement policies become forecast cases',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const good=await statementPdf('synthetic-ge-sep-cases.pdf','1,552.00');
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:'TEST / SYNTHETIC Statement owner'});
 await nav(page,'tools');await page.click('[data-page=commission]');
 await expect(page.locator('#statementCasesOpen')).toHaveCount(0);
 await page.click('#openGeImport');const sheet=page.locator('#geImportSheet');
 await sheet.locator('#geImportFiles').setInputFiles([good]);await sheet.locator('#geImportSave').click();await expect(sheet).toBeHidden();
 const table=page.locator('#commissionMonthly');
 await expect(table.locator('tr.past-month').first()).toContainText('Sept 26');
 await expect(table.locator('tr.past-month').first()).toContainText('S$1,000');
 await expect(page.locator('#commissionForecast h3').first()).toContainText('Sept 26 to');
 await page.click('#statementCasesOpen');
 const dialog=page.locator('#statementCases');await expect(dialog).toBeVisible();
 await expect(dialog.locator('tbody tr')).toHaveCount(2);// the single-premium policy is not forecast
 await expect(dialog).toContainText('48%');
 await dialog.locator('button.primary').click();
 await expect(dialog.locator('[data-error]')).toContainText('Choose the client');
 for(const select of await dialog.locator('select[name^=client]').all())await select.selectOption({label:'TEST / SYNTHETIC Statement owner'});
 await page.screenshot({path:join(ARTIFACTS,'statement-cases.png')});
 await dialog.locator('button.primary').click();
 await expect(page.locator('#statementCasesOpen')).toHaveCount(0);
 await expect(page.locator('.earn-card.tone-cases')).toContainText('2');
 await expect(page.locator('#commissionForecast')).toContainText('first-year rate from GE statement');
 expect(errors).toEqual([]);
});
