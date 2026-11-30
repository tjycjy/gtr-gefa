import {enhanceAppointmentForm} from './appointment-sheet.mjs';
import {formatDate,parseDisplayDate,typeDisplayDate} from './dates.mjs';
// Progressive enhancement for rendered forms. Display only: inputs keep their names, types,
// values and native validation; nothing here reads or writes records.
const MONEY=/S\$|amount|income|premium|value|cost|balance|capital|target|payout|assets?\b|liabilit|expenses?|wage|salary|deposit|contribution|saving|sum assured|benefit|fyp|fyc|commission|production|adjustment|clawback|price|loan|repayment|aum|reimbursement|deductible|co-payment|cash/i;
const NOT_MONEY=/%|percent|rate|age\b|ages\b|years?\b|months?\b|weeks?\b|days?\b|multipl|count|number of|installments|period|frequency|ratio|units?\b/i;
const PERCENT=/%|percent|\brate\b|growth|return|inflation|\bfee\b/i;

export function labelText(input){
 const label=input.closest('label');
 const text=label?[...label.childNodes].filter(node=>node.nodeType===3||(node.nodeType===1&&!node.matches('input,select,textarea,.affix-field'))).map(node=>node.textContent).join(' '):'';
 return `${text} ${input.getAttribute('aria-label')||''}`.replace(/\s+/g,' ').trim();
}
export function affixFor(input){
 if(input.type!=='number'||input.dataset.affix==='none')return null;
 const text=labelText(input)||input.name||'';
 if(PERCENT.test(text)&&!/S\$/.test(text))return {suffix:'%'};
 if(MONEY.test(text)&&!NOT_MONEY.test(text.replace(/\(S\$[^)]*\)/,'')))return {prefix:'S$'};
 if(/S\$/.test(text))return {prefix:'S$'};
 return null;
}
// DD/MM/YYYY entry for native date inputs. The native input keeps its name and ISO value (it is what
// forms submit) and becomes the calendar picker; the visible text field is never submitted.
const nativeValue=globalThis.HTMLInputElement?Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value'):null;
export function enhanceDateInput(input){
 if(input.dataset.dmy)return;input.dataset.dmy='1';
 const wrap=document.createElement('span');wrap.className='date-field';
 const text=document.createElement('input');text.type='text';text.className='date-text';text.inputMode='numeric';text.placeholder='DD/MM/YYYY';text.autocomplete='off';
 text.setAttribute('aria-label',`${labelText(input)||input.name||'Date'} (DD/MM/YYYY)`);
 if(input.required){text.required=true;input.required=false;input.dataset.required='1'}
 if(input.disabled)text.disabled=true;
 const pick=document.createElement('button');pick.type='button';pick.className='date-pick';pick.setAttribute('aria-label','Open calendar');pick.textContent='📅';
 input.before(wrap);wrap.append(text,pick,input);input.classList.add('date-native');input.tabIndex=-1;input.setAttribute('aria-hidden','true');
 const show=()=>{text.value=formatDate(nativeValue.get.call(input));text.setCustomValidity('')};
 Object.defineProperty(input,'value',{configurable:true,get(){return nativeValue.get.call(this)},set(v){nativeValue.set.call(this,v);show()}});
 show();
 const commit=()=>{
  const raw=text.value.trim();
  if(!raw){nativeValue.set.call(input,'');text.setCustomValidity('')}
  else{const iso=parseDisplayDate(raw);if(!iso){text.setCustomValidity('Enter the date as DD/MM/YYYY, for example 13/10/2026.');return}
   if((input.min&&iso<input.min)||(input.max&&iso>input.max)){text.setCustomValidity(`Date must be between ${formatDate(input.min,'any')} and ${formatDate(input.max,'any')}.`);return}
   nativeValue.set.call(input,iso);text.value=formatDate(iso);text.setCustomValidity('')}
  input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 text.addEventListener('change',commit);
 text.addEventListener('input',()=>{text.value=typeDisplayDate(text.value);text.setCustomValidity('')});
 input.addEventListener('change',e=>{if(e.isTrusted)show()});
 pick.addEventListener('click',()=>{try{input.showPicker()}catch{text.focus()}});
}
// Same for date-and-time fields: DD/MM/YYYY text + time box over the native datetime-local input,
// which keeps its name and its YYYY-MM-DDTHH:MM value.
export function enhanceDateTimeInput(input){
 if(input.dataset.dmy)return;input.dataset.dmy='1';
 const wrap=document.createElement('span');wrap.className='date-field datetime-field';
 const text=document.createElement('input');text.type='text';text.className='date-text';text.inputMode='numeric';text.placeholder='DD/MM/YYYY';text.autocomplete='off';
 const name=labelText(input)||input.name||'Date and time';text.setAttribute('aria-label',`${name} · date (DD/MM/YYYY)`);
 const time=document.createElement('input');time.type='time';time.className='date-time';time.setAttribute('aria-label',`${name} · time`);
 if(input.required){text.required=true;time.required=true;input.required=false;input.dataset.required='1'}
 const pick=document.createElement('button');pick.type='button';pick.className='date-pick';pick.setAttribute('aria-label','Open calendar');pick.textContent='📅';
 input.before(wrap);wrap.append(text,pick,time,input);input.classList.add('date-native');input.tabIndex=-1;input.setAttribute('aria-hidden','true');
 const show=()=>{const v=nativeValue.get.call(input)||'';text.value=v?formatDate(v.slice(0,10)):'';time.value=v.slice(11,16);text.setCustomValidity('')};
 Object.defineProperty(input,'value',{configurable:true,get(){return nativeValue.get.call(this)},set(v){nativeValue.set.call(this,v);show()}});
 show();
 const commit=()=>{
  const raw=text.value.trim();
  if(!raw&&!time.value){nativeValue.set.call(input,'');text.setCustomValidity('')}
  else{const iso=parseDisplayDate(raw);if(!iso){text.setCustomValidity('Enter the date as DD/MM/YYYY, for example 13/10/2026.');return}
   text.setCustomValidity('');text.value=formatDate(iso);if(!time.value)return;nativeValue.set.call(input,`${iso}T${time.value}`)}
  input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 text.addEventListener('change',commit);time.addEventListener('change',commit);text.addEventListener('input',()=>{text.value=typeDisplayDate(text.value);text.setCustomValidity('')});
 input.addEventListener('change',e=>{if(e.isTrusted)show()});
 pick.addEventListener('click',()=>{try{input.showPicker()}catch{text.focus()}});
}
export function enhanceControls(root=document){
 for(const input of root.querySelectorAll('input[type=datetime-local]:not([data-dmy])'))enhanceDateTimeInput(input);
 for(const input of root.querySelectorAll('input[type=date]:not([data-dmy])'))enhanceDateInput(input);
 for(const form of root.querySelectorAll('form:has([name=repeatFrequency])'))enhanceAppointmentForm(form);
 for(const input of root.querySelectorAll('input[type=number]')){
  if(!input.hasAttribute('inputmode'))input.setAttribute('inputmode','decimal');
  if(input.parentElement?.classList.contains('affix-field')||input.closest('.day-picker,[data-allocation]'))continue;
  const affix=affixFor(input);if(!affix)continue;
  const wrap=document.createElement('span');wrap.className='affix-field';
  input.before(wrap);wrap.append(input);
  const tag=document.createElement('span');tag.className=affix.prefix?'affix':'affix suffix';tag.setAttribute('aria-hidden','true');tag.textContent=affix.prefix||affix.suffix;
  affix.prefix?wrap.prepend(tag):wrap.append(tag);
 }
}
let queued=false;
export function observeControls(target=document.body){
 const run=()=>{queued=false;enhanceControls(target)};
 new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(run)}}).observe(target,{childList:true,subtree:true});
 run();
}

// In-app confirm (17 Nov 2026, replaces native confirm()): the title asks the real question, one line says what
// happens, and the buttons name what they do. Resolves true only for the action button.
export function askConfirm({title,text='',keep='Keep',go,danger=true}){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='ask-dialog';
  const h=document.createElement('h3'),p=document.createElement('p'),row=document.createElement('div'),k=document.createElement('button'),g=document.createElement('button');
  h.textContent=title;p.textContent=text;p.hidden=!text;row.className='ask-actions';
  k.type='button';k.className='secondary';k.textContent=keep;g.type='button';g.className=danger?'danger':'primary';g.textContent=go;
  row.append(k,g);d.append(h,p,row);document.body.append(d);
  let answer=false;k.onclick=()=>d.close();g.onclick=()=>{answer=true;d.close()};
  d.addEventListener('close',()=>{d.remove();resolve(answer)});d.showModal();k.focus();
 });
}
