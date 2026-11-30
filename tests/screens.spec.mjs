// Visual review pass: seeds a small synthetic dataset, then captures primary screens at the six
// acceptance widths and reports any horizontal overflow. Run: npx playwright test screens.spec.mjs
import {test,expect} from '@playwright/test';
import * as D from './data.mjs';
import {unlock,nav,createPerson,openPerson,addPolicy,tab,ARTIFACTS,clientAction} from './lib.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const WIDTHS=(process.env.WIDTHS||'1440x900,1024x768,834x1194,768x1024,390x844,375x812').split(',').map(s=>s.split('x').map(Number));
const OUT=join(ARTIFACTS,'screens');mkdirSync(OUT,{recursive:true});
const SCREENS=(process.env.SCREENS||'home,workspace').split(',');

test('primary screens at six widths',async({page})=>{
 await page.goto('/');await unlock(page);
 await createPerson(page,D.adultA);for(const p of D.policiesA)await addPolicy(page,p);
 const overflow=[];
 for(const [w,h] of WIDTHS){
  await page.setViewportSize({width:w,height:h});
  for(const name of SCREENS){
   if(name==='home')await nav(page,'home');
   if(name==='workspace')await openPerson(page,D.A);
   if(name==='plan'){await openPerson(page,D.A);await tab(page,'plan')}
   if(name==='editor'){await openPerson(page,D.A);await clientAction(page,'cockpitEdit');await page.click('[data-step=finances]');await page.locator('#sheetBody details').evaluateAll(ds=>ds.forEach(d=>d.open=true))}
   if(['clients','planner','tools','alfred'].includes(name))await nav(page,name);
   if(['calendar','tasks','meetings'].includes(name)){await nav(page,'planner');const b=page.locator(`#main [data-page=${name}]`).first();if(await b.count())await b.click();else await page.evaluate(n=>document.querySelector(`[data-page=${n}]`)?.click(),name)}
   if(name==='settings')await page.click('#settings');
   if(name==='calculator'){await nav(page,'tools');await page.click('[data-page=calculators][data-calc=retirement]')}
   await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(300);
   const wide=await page.evaluate(()=>{const vw=document.documentElement.clientWidth;return [...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();if(!(r.width>0&&r.right>vw+1&&getComputedStyle(el).position!=='fixed'))return false;for(let a=el.parentElement;a;a=a.parentElement){const o=getComputedStyle(a).overflowX;if(o==='auto'||o==='scroll'||o==='hidden')return a.getBoundingClientRect().right>vw+1}return true}).slice(0,8).map(el=>`${el.tagName.toLowerCase()}${el.id?'#'+el.id:''}.${[...el.classList].join('.')} right=${Math.round(el.getBoundingClientRect().right)}`)});
   const scrollW=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   if(scrollW>0||wide.length)overflow.push({screen:name,width:w,scrollW,wide});
   await page.screenshot({path:join(OUT,`${name}-${w}.png`),fullPage:false});
   if(name==='editor')await page.click('#cancelForm');
  }
 }
 writeFileSync(join(OUT,'overflow.json'),JSON.stringify(overflow,null,1));
 console.log('OVERFLOW',JSON.stringify(overflow.map(o=>`${o.screen}@${o.width}:+${o.scrollW}px ${o.wide[0]||''}`)));
});
