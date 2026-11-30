// Exploration helper: fresh vault, then run steps from argv file. Not part of the acceptance run.
import {open,dump,BASE} from './explore-lib.mjs';
export async function session(){const s=await open();const {page}=s;await page.goto(BASE);await page.click('#recoveryEntry');await page.fill('#vaultPhrase','synthetic acceptance passphrase 2026');await page.locator('#unlockForm button').first().click();await page.waitForSelector('#pageTitle:has-text("Good to see you")');await page.click('#enrollLater').catch(()=>{});return {...s,dump:(sc)=>dump(page,sc)}}
