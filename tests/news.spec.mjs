// News tab: signed-out message, owner-authorised briefing, filters, fund drill-down, and the
// six-destination bottom bar at desktop, iPad and phone widths. The briefing is synthetic
// (news-fixture.json: invented stories, projections computed by tools/alfred_feeds.py).
import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {unlock,nav,ARTIFACTS} from './lib.mjs';

const BRIEFING=JSON.parse(readFileSync(join(import.meta.dirname,'news-fixture.json'),'utf8'));
const HEADLINES={generated_at:'2026-10-21T07:30:00+08:00',errors:[],items:Array.from({length:26},(_,i)=>({title:`TEST / SYNTHETIC headline ${i+1}`,url:`https://example.com/h${i+1}`,source:i%2?'Synthetic World Wire':'Synthetic SG Daily',region:i%2?'world':'singapore',published:'2026-10-21T07:00+08:00',summary:i===0?'Synthetic summary line.':'',
 relevant:i!==25,themes:i===0?['Singapore stocks']:i%2?['technology']:[],funds:i===0?['18','02']:i%2?['09']:[]}))};

// The news feeds are open to everyone using the app (no sign-in), so the fake server always answers.
async function fakeCloud(page,seen){
 const json=(route,status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 // context.route also catches requests the app's offline worker makes on the page's behalf.
 await page.context().route('**/api/news/latest',route=>{seen.push(route.request().headers().authorization);return json(route,200,BRIEFING)});
 await page.context().route('**/api/news/headlines',route=>{seen.push(route.request().headers().authorization);return json(route,200,HEADLINES)});
}
async function noOverflow(page){expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(0)}

test('News tab shows daily headlines and the monthly owner briefing, filters stories and explains each fund view',async({page})=>{
 const errors=[],seen=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-10-21T09:00:00+08:00'));
 await fakeCloud(page,seen);
 await page.goto('/');await unlock(page);
 await expect(page.locator('#bottomNav .nav-button span:last-child')).toHaveText(['Home','Clients','News','Funds','Calendar']);// five tabs since 17 Nov 2026

 await nav(page,'news');
 await expect(page.locator('#pageTitle')).toHaveText('News');
 await expect(page.locator('.news-desk h2')).toHaveText(BRIEFING.headline);
 expect(seen.length).toBeGreaterThan(0);
 await expect(page.locator('.news-ticker [role=listitem]')).toHaveCount(BRIEFING.market_snapshot.length);
 await expect(page.locator('.news-headline-list li')).toHaveCount(20);
 await expect(page.locator('#newsShowHidden')).toHaveText('Show 1 not market-related');
 await expect(page.locator('.news-headline-list li').first()).toContainText('Synthetic summary line.');
 await expect(page.locator('.news-headline-list a').first()).toHaveAttribute('rel','noopener noreferrer');
 await page.click('[data-hregion=world]');
 await expect(page.locator('.news-headline-list li')).toHaveCount(12);
 await page.click('[data-hregion=all]');
 await page.locator('.news-themes [data-theme="Singapore stocks"]').first().click();
 await expect(page.locator('.news-headline-list li')).toHaveCount(1);
 await page.click('.news-pills [data-theme=""]');
 await page.click('#newsMoreHeadlines');
 await expect(page.locator('.news-headline-list li')).toHaveCount(25);
 await page.click('#newsShowHidden');
 await expect(page.locator('.news-headline-list li')).toHaveCount(26);
 await expect(page.locator('.fund-warning')).toHaveCount(0);
 await expect(page.locator('.news-story')).toHaveCount(2);
 await page.click('[data-region=singapore]');
 await expect(page.locator('.news-story')).toHaveCount(1);
 await expect(page.locator('.news-story h3')).toContainText('Singapore policy');
 await expect(page.locator('.news-story a')).toHaveAttribute('rel','noopener noreferrer');

 await expect(page.locator('.news-fund-row')).toHaveCount(40);
 await expect(page.locator('.news-fund-row').first()).toContainText('Asia Pacific Equity');
 await page.click('[data-stance=positive]');
 await expect(page.locator('.news-fund-row')).toHaveCount(1);
 await page.locator('.news-fund-row').first().click();
 await expect(page.locator('.news-fund-detail')).toContainText('Synthetic rationale linked to s1.');
 await expect(page.locator('.news-fund-today li')).toHaveCount(1);
 await expect(page.locator('.news-fund-today')).toContainText('TEST / SYNTHETIC headline 1');
 await expect(page.locator('.news-fund-detail')).toContainText('Driven by: TEST / SYNTHETIC: Central bank holds rates');
 await page.click('[data-stance=all]');
 await page.fill('#newsFundSearch','gold');
 await expect(page.locator('.news-fund-row')).toHaveCount(1);
 await expect(page.locator('.news-fund-row')).toContainText('Too new');
 await page.fill('#newsFundSearch','');
 await page.screenshot({path:join(ARTIFACTS,'news-desktop.png'),fullPage:true});
 await noOverflow(page);

 for(const [name,width,height] of [['ipad',834,1112],['phone',390,844]]){
  await page.setViewportSize({width,height});
  await page.click('[data-region=all]');
  await noOverflow(page);
  const labels=await page.locator('#bottomNav .nav-button').evaluateAll(buttons=>buttons.map(b=>{const label=b.querySelector('span:last-child');return label.scrollWidth<=b.clientWidth+1}));
  expect(labels,`${name} nav labels fit`).toEqual(Array(5).fill(true));
  await page.screenshot({path:join(ARTIFACTS,`news-${name}.png`)});
 }

 await page.clock.setFixedTime(new Date('2026-10-23T09:00:00+08:00'));
 await page.click('#newsReload');
 await expect(page.locator('.fund-warning')).toHaveCount(1);
 await expect(page.locator('.fund-warning')).toContainText('headlines are 50 hours old');
 await page.clock.setFixedTime(new Date('2026-11-28T09:00:00+08:00'));
 await page.click('#newsReload');
 await expect(page.locator('.fund-warning').nth(1)).toContainText('monthly briefing is 38 days old');
 expect(errors).toEqual([]);
});
