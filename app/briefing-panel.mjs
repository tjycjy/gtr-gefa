// Home: "Who to contact this week". Ranked on this device from saved records; drafts are copied or opened in
// WhatsApp by the adviser, never sent by the app.
import {weeklyBriefing,briefingState,markBriefing} from './client-insights.mjs';
import {appendInteraction} from './relationship-contact.mjs';
import {adviserProfile} from './client-report.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LOG_TYPE={birthday:'Birthday greeting',festival:'WhatsApp / text',anniversary:'Policy review',followup:'General follow-up',contact:'WhatsApp / text',premium:'General follow-up',gap:'General follow-up'};
const ICON={data:'✎',birthday:'🎂',festival:'🏮',anniversary:'📅',followup:'↻',contact:'☎',premium:'$',gap:'◔'};
let showAll=false;

export function mountBriefing(root,{records,today,onSave,onSaveMany,onStatus}){
 const state=briefingState(records),adviser=adviserProfile(records)?.agentName||'';
 const items=weeklyBriefing(records,today,state,{adviser}),shown=showAll?items:items.slice(0,8);
 root.innerHTML=`<div class="home-card-head"><h3>Who to contact this week <b>${items.length}</b></h3><span class="fine">Worked out on this device from your records</span></div>
 ${items.length?`<div class="briefing-list">${shown.map((item,i)=>`<div class="briefing-item kind-${esc(item.kind)}" data-key="${esc(item.key)}"><span class="briefing-icon" aria-hidden="true">${ICON[item.kind]||'•'}</span><div class="briefing-text"${item.personId?` data-person="${esc(item.personId)}" role="button" tabindex="0"`:''}><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></div><div class="briefing-actions">${item.draft?`<button type="button" class="quiet small" data-draft="${i}">Message</button>`:''}${item.personId&&LOG_TYPE[item.kind]?`<button type="button" class="secondary small" data-logged="${i}" title="Log a contact with this client today and mark done">Contacted</button>`:''}${item.personId&&LOG_TYPE[item.kind]?'':`<button type="button" class="secondary small" data-done="${i}">Done</button>`}<button type="button" class="quiet small" data-snooze="${i}" title="Hide for 7 days">Later</button></div><div class="briefing-draft" hidden></div></div>`).join('')}</div>${items.length>8?`<button type="button" class="quiet" id="briefingMore">${showAll?'Show fewer':`Show all ${items.length}`}</button>`:''}`
 :'<p class="home-empty">Nothing to follow up this week. Birthdays, festivals, policy anniversaries, lapsed contact, premiums and coverage gaps will appear here.</p>'}`;
 const act=async(i,action)=>{try{await onSave(markBriefing(briefingState(records),shown[i].key,action,today));onStatus?.(action==='done'?'Marked done.':'Hidden for 7 days.')}catch(error){onStatus?.(error.message,true)}};
 root.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>act(Number(b.dataset.done),'done'));
 // Contacted: log today's contact on the client (counts for the 60-day check) and mark the item done, in one save.
 root.querySelectorAll('[data-logged]').forEach(b=>b.onclick=async()=>{const item=shown[Number(b.dataset.logged)],person=records.find(r=>r.id===item.personId);if(!person)return;try{const updated=appendInteraction(person,{date:today,type:LOG_TYPE[item.kind],outcome:item.title.split(' · ')[0],countsTowardContact:true});const state=markBriefing(briefingState(records),item.key,'done',today);await (onSaveMany?onSaveMany([updated,state]):onSave(updated).then(()=>onSave(state)));onStatus?.(`Contact with ${person.name} logged.`)}catch(error){onStatus?.(error.message,true)}});
 root.querySelectorAll('[data-snooze]').forEach(b=>b.onclick=()=>act(Number(b.dataset.snooze),'snooze'));
 root.querySelectorAll('[data-draft]').forEach(b=>b.onclick=()=>{
  const item=shown[Number(b.dataset.draft)],box=b.closest('.briefing-item').querySelector('.briefing-draft');
  if(!box.hidden){box.hidden=true;return}
  if(!item.draft){box.hidden=false;return}box.innerHTML=`${item.recipients?`<p class="fine">Send to: ${item.recipients.map(r=>esc(r.name)).join(', ')||'no clients yet'}. Replace {first name} for each.</p>`:''}<textarea rows="4" aria-label="Draft message">${esc(item.draft)}</textarea><div class="form-actions"><button type="button" class="secondary small" data-copy>Copy</button><a class="quiet small" data-wa target="_blank" rel="noopener">Open in WhatsApp</a></div>`;
  const area=box.querySelector('textarea'),wa=box.querySelector('[data-wa]'),sync=()=>{wa.href='https://wa.me/?text='+encodeURIComponent(area.value)};sync();area.oninput=sync;
  box.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(area.value);onStatus?.('Message copied.')}catch{area.select();onStatus?.('Select the text and copy it.',true)}};
  box.hidden=false;area.focus();
 });
 const more=root.querySelector('#briefingMore');if(more)more.onclick=()=>{showAll=!showAll;mountBriefing(root,{records,today,onSave,onSaveMany,onStatus})};
}
