// Passkey-first unlock with a Chrome virtual authenticator (CTAP2, internal, user verification, PRF).
// Proves the enrol → reload → device unlock code path. It is NOT a physical Face ID / iPad test.
import {test,expect} from '@playwright/test';
import {PASSPHRASE,ARTIFACTS} from './lib.mjs';
import {join} from 'node:path';

// Since shell70 desktop browsers are offered "Trust this computer" instead; passkey unlock is the iPhone/iPad path.
test.use({userAgent:'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'});
test('device passkey enrolment and unlock; password stays available',async({page,context})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const cdp=await context.newCDPSession(page);
 await cdp.send('WebAuthn.enable');
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});
 await page.goto(process.env.ALFRED_HOSTED_URL||`http://localhost:${process.env.ALFRED_ACCEPT_PORT||51290}/`); // WebAuthn rejects IP addresses as RP IDs
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:join(ARTIFACTS,'lock-first-run-390.png'),fullPage:true});
 // First run on a new iPad is the sign-up page (30 Nov 2026): details + password, then quick unlock is offered.
 await expect(page.locator('#onboardForm')).toBeVisible();
 const f=page.locator('#onboardForm');
 // "I already have a password" by mistake: Back returns to the sign-up page (owner, 30 Nov 2026: "cant go back").
 await page.click('#onboardExisting');await expect(f).toBeHidden();
 await page.click('#onboardBack');await expect(f).toBeVisible();await expect(page.locator('#onboardBack')).toBeHidden();
 await f.locator('[name=preferredName]').fill('Synthetic Sam');await f.locator('[name=agentName]').fill('TEST / SYNTHETIC SAM TAN');
 await f.locator('[name=rnfNumber]').fill('SYN0001');await f.locator('[name=agency]').fill('Synthetic Agency');
 await f.locator('[name=phone]').fill('80000000');await f.locator('[name=email]').fill('sam@example.test');
 // The sign-up form is taller than the screen: the lock screen must scroll (owner, 30 Nov 2026: "cannot scroll").
 expect(await page.locator('#lockScreen').evaluate(el=>getComputedStyle(el).overflowY)).toBe('auto');
 // A short password gets a clear message above the button, and Enter submits the form.
 await f.locator('[name=passphrase]').fill('short1');await f.locator('[name=confirm]').fill('short1');await f.locator('[name=confirm]').press('Enter');
 await expect(f.locator('[data-onboard-error]')).toContainText('has 6 characters');
 await f.locator('[name=passphrase]').fill(PASSPHRASE);await f.locator('[name=confirm]').fill(PASSPHRASE+'x');
 await f.locator('button[type=submit]').click();await expect(f.locator('[data-onboard-error]')).toContainText('passwords are different');
 await f.locator('[name=confirm]').fill(PASSPHRASE);await f.locator('button[type=submit]').click();
 await expect(page.locator('#pageTitle')).toHaveText(/Good to see you/);
 await page.locator('#enrollNow').click();
 await expect(page.locator('#toast')).toContainText(/device unlock|Device unlock|set up|ready/i);
 await page.reload();
 await expect(page.locator('#lockGreet')).toHaveText(/, Synthetic Sam$/);
 await expect(page.locator('#onboardForm')).toBeHidden();
 await expect(page.locator('#deviceUnlockBox')).toBeVisible();
 await expect(page.locator('#recoveryUnlock')).toBeAttached();
 await page.screenshot({path:join(ARTIFACTS,'lock-device-390.png')});
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(ARTIFACTS,'lock-device-1440.png')});
 await page.click('#deviceUnlockButton');
 await expect(page.locator('#pageTitle')).toHaveText(/Good to see you/);
 // Recovery password still works after enrolment.
 await page.click('#lock');
 await page.locator('#recoveryUnlock summary').click();
 await page.fill('#vaultPhrase',PASSPHRASE);await page.locator('#unlockForm button').first().click();
 await expect(page.locator('#pageTitle')).toHaveText(/Good to see you/);
 expect(errors).toEqual([]);
});
