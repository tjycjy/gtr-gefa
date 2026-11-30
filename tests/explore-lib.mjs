import {chromium} from '@playwright/test';
export const BASE='http://127.0.0.1:51290/';
export async function dump(page,scope='body'){
 return page.evaluate(scope=>{
  const root=document.querySelector(scope)||document.body,out=[];
  const vis=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'};
  for(const el of root.querySelectorAll('h1,h2,h3,h4,button,a,input,select,textarea,summary,[role=status]')){
   if(!vis(el))continue;const t=el.tagName.toLowerCase();
   const label=el.labels?.[0]?.innerText?.split('\n')[0]||el.getAttribute('aria-label')||'';
   if(t==='input'||t==='select'||t==='textarea')out.push(`${t}[name=${el.name||''}${el.id?' #'+el.id:''} type=${el.type||''}] "${label.trim().slice(0,50)}" =${String(el.value).slice(0,30)}`);
   else out.push(`${t}${el.id?'#'+el.id:''}${el.dataset&&Object.keys(el.dataset).length?' '+JSON.stringify(el.dataset).slice(0,60):''} "${el.innerText.trim().replace(/\s+/g,' ').slice(0,70)}"`);
  }
  return out.join('\n');
 },scope);
}
export async function open(){const browser=await chromium.launch();const context=await browser.newContext({acceptDownloads:true,viewport:{width:1280,height:900}});const page=await context.newPage();page.setDefaultTimeout(6000);page.on('pageerror',e=>console.log('PAGEERROR',e.message));page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text())});return {browser,context,page}}
