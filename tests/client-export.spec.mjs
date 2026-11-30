// Owner, 30 Nov 2026: Clients → Export all clients makes one zip (a .md per client + data file); Import clients brings it
// back into another vault and skips clients that are already there. All data is synthetic.
import {test,expect} from '@playwright/test';
import {unlock,createPerson,addPolicy,nav,openPerson} from './lib.mjs';
import {ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const A='TEST / SYNTHETIC Export Amy',B='TEST / SYNTHETIC Export Ben';
const captureShare=()=>{window.__shared=[];navigator.canShare=()=>true;navigator.share=async d=>{window.__shared.push(d.files[0])}};

test('export all clients to a zip and import them into another vault',async({browser})=>{
 const first=await browser.newContext(),page=await first.newPage();await page.addInitScript(captureShare);
 await page.goto('/');await unlock(page);
 await createPerson(page,{kind:'client',name:A,profile:{birthday:'1990-01-15'}});
 await addPolicy(page,{category:'hospital',productName:'SYNTHETIC Export Shield',premiumAmount:500});
 await createPerson(page,{kind:'lead',name:B});
 await nav(page,'clients');await page.click('#exportClients');
 await expect.poll(()=>page.evaluate(()=>window.__shared.length)).toBe(1);
 const zip=join(ARTIFACTS,'client-export.zip');
 const info=await page.evaluate(async()=>{const f=window.__shared[0];return {name:f.name,type:f.type,bytes:[...new Uint8Array(await f.arrayBuffer())]}});
 writeFileSync(zip,Buffer.from(info.bytes));
 expect(info.name).toMatch(/^G\.T\.R\. clients \d{4}-\d{2}-\d{2}\.zip$/);
 const list=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n').map(n=>n.split('/').pop()).sort();
 expect(list).toEqual(['TEST _ SYNTHETIC Export Amy.md','TEST _ SYNTHETIC Export Ben.md','alfred-import-data.json']);
 const data=JSON.parse(execFileSync('unzip',['-p',zip,'*/alfred-import-data.json'],{encoding:'utf8'}));
 expect(data.records.every(r=>r.kind!=='form')).toBe(true);// no settings leave the app
 // Importing into the same vault adds nothing.
 await page.setInputFiles('#importClients',zip);
 await expect(page.locator('#toast')).toContainText('0 clients imported; 2 already in G.T.R. were skipped');
 await first.close();

 // A fresh vault (another iPad / a colleague) gets both clients back, with the policy.
 const second=await browser.newContext(),fresh=await second.newPage();
 await fresh.goto('/');await unlock(fresh);await nav(fresh,'clients');
 await fresh.setInputFiles('#importClients',zip);
 await expect(fresh.locator('#toast')).toContainText('2 clients imported; 0 already in G.T.R. were skipped');
 await expect(fresh.locator('#relationshipRows')).toContainText(A);await expect(fresh.locator('#relationshipRows')).toContainText(B);
 await openPerson(fresh,A);await expect(fresh.locator('#main')).toContainText('SYNTHETIC Export Shield');
 await second.close();
});
