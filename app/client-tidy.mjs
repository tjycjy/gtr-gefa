// One copy of each fact on the client page (owner's decisions, 17 Nov 2026). Layout only: existing
// sections and their handlers are moved or tucked behind a tap, never re-rendered or deleted.
import {CATEGORY_NAMES,GENERAL_CATEGORIES} from './products.mjs';
const byHeading=(root,re)=>[...root.querySelectorAll('section h3,section h2')].find(h=>re.test(h.textContent.trim()))?.closest('section');
const details=(cls,summary,open=false)=>{const d=document.createElement('details');d.className=cls;d.open=open;d.innerHTML=`<summary>${summary}</summary>`;return d};
// Whole-life tile → the detailed cover card(s) it summarises.
// Income protection (PayAssure) is shown with Long-term care / CareShield (owner, 19 Nov 2026); Retirement → Savings, Legacy → Legacy.
export const TILE_CARDS={hospital:['Hospital / Shield'],accident:['Accident'],long_term_care:['Long-term care'],life:['Death / TPD'],ci:['Critical illness','Early critical illness'],income_protection:['Long-term care'],retirement:['Savings'],legacy:['Legacy']};

export function tidyClientWorkspace(root){
 const head=root.querySelector('.cockpit-head'),ov=root.querySelector('#workspace-overview');
 if(!head||!ov||root.querySelector('.ct-more'))return;

 // 7. Header: Policies, + Meeting, Report; everything else in a ⋯ menu.
 const actions=head.querySelector('.form-actions');
 const menuIds=['cockpitEdit','cockpitFamily','cockpitBrief','cockpitLogContact','cockpitArchive','cockpitDelete'];
 const more=details('ct-more','<span aria-hidden="true">⋯</span><span class="sr-only">More actions</span>');
 const menu=document.createElement('div');menu.className='ct-menu';more.append(menu);
 // Archive/Delete were parked in the Report tab's "Relationship record" row; they belong in this menu.
 for(const id of menuIds){const b=root.querySelector('#'+id);if(b){b.className=id==='cockpitDelete'?'quiet danger':'quiet';menu.append(b)}}
 {const rec=root.querySelector('[data-record-actions]');if(rec&&!rec.children.length){rec.previousElementSibling?.matches('h4')&&rec.previousElementSibling.remove();rec.remove()}}
 menu.addEventListener('click',e=>{if(e.target.closest('button'))more.open=false});
 document.addEventListener('click',e=>{if(more.open&&!more.contains(e.target))more.open=false});
 actions?.append(more);

 // 2 + 4 + 5. The summary row repeated the death gap and net worth; its next action becomes one "Next step" card
 // holding contact logging and meetings.
 const summary=ov.querySelector('.cockpit-summary');
 const next=document.createElement('section');next.className='card wide ct-next';
 const action=summary?.querySelector('.action-text'),due=action?.nextElementSibling;
 next.innerHTML=`<div class="home-card-head"><h3>Next step</h3><span class="fine">${due?.textContent||''}</span></div><p class="ct-next-action">${action?.innerHTML||'Set a next step'}</p>`;
 const contact=byHeading(ov,/^Relationship contact/),meetings=byHeading(ov,/^Meetings and follow-through/);
 if(contact){const d=details('ct-sub','Log a contact');contact.classList.add('ct-inner');d.append(contact);next.append(d)}
 if(meetings){const n=meetings.querySelectorAll('.cockpit-meeting').length,d=details('ct-sub',`Meetings${n?` (${n})`:''}`);meetings.classList.add('ct-inner');d.append(meetings);next.append(d)}
 if(summary){summary.replaceWith(next)}else ov.append(next);

 // 1. The big cover cards become the detail behind the whole-life tiles.
 const layout=ov.querySelector('.cockpit-layout'),wl=ov.querySelector('.wl-panel');
 if(layout){
  const person=layout.querySelector('.cockpit-person');
  const cover=details('card wide ct-cover','Cover details · every policy, by need',!wl);
  layout.replaceWith(cover);cover.append(layout);
  if(person){person.classList.add('ct-person');cover.after(person)}
  // The cover card leaves the whole-life panel (step 8), so it listens itself; Retirement/Legacy tiles open the routes in Financial plan.
  const coverCard=wl?.querySelector('.wl-cover')||wl;
  if(wl)coverCard.addEventListener('click',e=>{const tile=e.target.closest('[data-wl-tile]');if(!tile)return;const titles=TILE_CARDS[tile.dataset.wlTile];
   if(!titles){const routes=root.querySelector('.wl-routes');root.querySelector('[data-workspace-tab=plan]')?.click();(routes||coverCard).scrollIntoView({behavior:'smooth',block:'start'});return}
   // Need cards may have moved into the Insurance portfolio (step 8); an empty need is hidden, so fall back to the portfolio.
   cover.open=true;const found=[...root.querySelectorAll('article.coverage-policy-card')].find(a=>titles.some(t=>(a.querySelector('.coverage-policy-heading')?.textContent||a.textContent).includes(t)));
   const card=found&&!found.hidden?found:null;
   (card||root.querySelector('.pf-empty-needs')||(cover.isConnected?cover:root.querySelector('#insurancePortfolio'))).scrollIntoView({behavior:'smooth',block:'center'});card?.classList.add('ct-flash');setTimeout(()=>card?.classList.remove('ct-flash'),1600)});
  if(wl)coverCard.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-wl-tile]')){e.preventDefault();e.target.click()}});
 }

 // 2. Death/CI targets live in the whole-life bars; the portfolio keeps premiums and policies.
 if(wl)[...(root.querySelector('#insurancePortfolio .advisory-metrics')?.children||[])].slice(0,2).forEach(el=>el.hidden=true);

 // 3. Financial plan: the older detailed retirement calculator is removed (owner, 19 Nov 2026). It edited the same
 // person.retirementPlan as Plan settings, which now sits in the Overview's Retirement card; saved figures stay.
 const retirement=byHeading(root.querySelector('#workspace-plan')||root,/^Retirement and CPF planning/);
 if(retirement&&wl)retirement.remove();

 // 6. One way into reports: the header Report button opens the Report tab, which now holds the whole-life report.
 const wlReport=wl?.querySelector('[data-wl-report]'),slot=root.querySelector('#workspace-report [data-client-actions]');
 if(wlReport&&slot){wlReport.className='primary';slot.prepend(wlReport)
  const card=slot.closest('section'),top=document.createElement('div'),more=details('ct-more-reports','More reports and exports');
  top.className='workspace-report-actions';top.append(wlReport);more.append(...[...card.children].slice(1));card.append(top,more)}

 // 8. One story, top to bottom (owner, 19 Nov 2026).
 if(wl)arrangeOverview(root,{head,ov,next});
}

// One portfolio, by need (owner, 19 Nov 2026): Death / TPD, Critical illness, Early critical illness, Accident,
// Hospital / Shield, Long-term care, Savings, Investment, Legacy, each its own box ("Not covered" when empty) with the
// full policy rows (View / Edit / Archive / Delete) underneath. Income protection (PayAssure) policies sit with Long-term care.
// Whole life / IUL / legacy plans sit under Legacy (still a link under the cover they count toward). Savings and
// Investment take the recorded amounts from Wealth and goals. General insurance gets its own card, grouped by type.
// Each box has data-need for the proposals (client-proposal.mjs). A policy not counted (status not "active") is filed
// by category with a note. Layout only: rows and buttons move with their handlers.
export const PORTFOLIO_NEEDS=[['death','Death / TPD','D'],['ci','Critical illness','C'],['eci','Early critical illness','E'],['accident','Accident','A'],
 ['hospital','Hospital / Shield','H'],['ltc','Long-term care','L'],['savings','Savings','S'],['investment','Investment','I'],['legacy','Legacy','G']];
const CARD_NEED={'Death / TPD':'death','Critical illness':'ci','Early critical illness':'eci','Accident':'accident','Hospital / Shield':'hospital','Long-term care':'ltc','Income protection':'ltc'};
const CATEGORY_NEED={death:'death',ci:'ci',eci:'eci',income_protection:'ltc',accident:'accident',hospital:'hospital',long_term_care:'ltc',savings:'savings',investment:'investment'};
const LEGACY_RE=/IUL|universal life|legacy|whole ?life/i;
const categoryOf=row=>{const t=row.textContent;return Object.keys(CATEGORY_NAMES).find(k=>t.includes(CATEGORY_NAMES[k]+' ·'))};
const needBox=(key,title,letter,cls='')=>{const a=document.createElement('article');a.className=`card coverage-policy-card pf-need ${cls}`;a.dataset.need=key;
 a.innerHTML=`<div class="coverage-policy-heading"><span class="module-icon" aria-hidden="true">${letter}</span><div><h4>${escT(title)}</h4><small></small></div></div><strong class="coverage-policy-total"></strong><div class="pf-rows"></div><div class="pf-proposals"></div>`;return a};
function mergePortfolio(portfolio,coverDetails,{wealth=null,invest=null}={}){
 const list=portfolio.querySelector('.policy-list.policy-manager'),cards=[...coverDetails.querySelectorAll('article.coverage-policy-card')];
 if(!list||!cards.length)return {merged:false};
 const rows=new Map([...list.querySelectorAll(':scope > .policy-row')].map(r=>[r.querySelector('[data-policy-view]')?.dataset.policyView,r]).filter(([id])=>id));
 const placed=new Set(),blocks=new Map(),put=(key,id,row,note)=>{placed.add(id);blocks.get(key).querySelector('.pf-rows').append(row);if(note){const n=document.createElement('small');n.className='pf-note';n.textContent=note;(row.firstElementChild||row).append(n)}};
 // Boxes in the owner's order; the existing cover cards keep their headline (cover amount / ward).
 for(const [key,title,letter] of PORTFOLIO_NEEDS){
  const card=cards.find(c=>CARD_NEED[c.querySelector('h4')?.textContent.trim()]===key&&c.querySelector('h4').textContent.trim()!=='Income protection');
  let box;if(card){card.classList.add('pf-need');card.dataset.need=key;card.insertAdjacentHTML('beforeend','<div class="pf-rows"></div><div class="pf-proposals"></div>');box=card}else box=needBox(key,title,letter);
  blocks.set(key,box);
 }
 // Legacy plans first (whole life / IUL), so they sit under Legacy and stay a link under Death / CI.
 for(const [id,row] of rows)if(LEGACY_RE.test(row.querySelector('strong')?.textContent||''))put('legacy',id,row);
 for(const card of cards){const key=CARD_NEED[card.querySelector('h4')?.textContent.trim()];if(!key)continue;
  for(const link of card.querySelectorAll('.coverage-policy-list [data-policy]')){const id=link.dataset.policy,row=rows.get(id);if(row&&!placed.has(id)){put(key,id,row);link.hidden=true}}}
 // Income protection: its policies now sit with Long-term care (CareShield); the separate box goes, but a recorded benefit or an
 // adviser-set replacement target stays as one line in the Long-term care box.
 {const ip=cards.find(c=>c.querySelector('h4')?.textContent.trim()==='Income protection');
  if(ip){const total=ip.querySelector('.coverage-policy-total')?.textContent.trim()||'',target=[...ip.querySelectorAll(':scope > small')].map(s=>s.textContent.trim()).find(t=>/^Target/.test(t))||'';
   if(!/^Not collected$/.test(total)||!/^Target not set/.test(target)){const line=document.createElement('p');line.className='pf-ip';line.innerHTML=`<b>Income protection</b> · ${escT(total)}${target?` · ${escT(target)}`:''}`;blocks.get('ltc').querySelector('.pf-rows').before(line)}
   ip.remove()}}
 // The rest by category; life-need rows that were not counted get a note.
 const giRows=new Map(),other=[];
 for(const [id,row] of rows){if(placed.has(id))continue;const cat=categoryOf(row),key=CATEGORY_NEED[cat];
  if(key)put(key,id,row,['savings','investment'].includes(key)?null:'Not counted in the cover above: the status is not “active”. Edit the policy to set it.');
  else if(GENERAL_CATEGORIES.includes(cat)){placed.add(id);(giRows.get(cat)||giRows.set(cat,[]).get(cat)).push(row)}
  else other.push([id,row]);
 }
 // Savings / Investment: the recorded amounts from Wealth and goals (tap to update), investment cost and gain, ILP funds.
 const wealthTile=k=>wealth?.querySelector(`[data-module="${k}"]`);
 const fill=(key,tile,extra=[])=>{const box=blocks.get(key);if(!tile&&!extra.length)return;const holder=document.createElement('div');holder.className='pf-facts';if(tile)holder.append(tile);holder.append(...extra.filter(Boolean));box.querySelector('.pf-rows').before(holder)};
 fill('savings',wealthTile('savings'));
 const facts=[...(wealth?.querySelectorAll('.cockpit-facts > div')||[])].filter(d=>/INVESTMENT COST|GAIN/.test(d.textContent));
 fill('investment',wealthTile('investments'),[...facts,invest]);
 // Headlines for the new boxes; any box with nothing in it says "Not covered".
 const legacyRows=blocks.get('legacy').querySelectorAll('.pf-rows > .policy-row').length;
 const setTotal=(key,text)=>{const t=blocks.get(key).querySelector('.coverage-policy-total');if(t)t.textContent=text};
 for(const key of ['savings','investment']){const v=blocks.get(key).querySelector('.pf-facts .cockpit-module strong')?.textContent.trim(),n=blocks.get(key).querySelectorAll('.pf-rows > .policy-row').length;
  setTotal(key,v&&!/^(—|Not collected)$/.test(v)?v:n?`${n} plan${n>1?'s':''}`:'Not covered');blocks.get(key).querySelector('.coverage-policy-heading small').textContent=key==='savings'?'Cash savings and savings plans':'Investments and investment-linked plans'}
 setTotal('legacy',legacyRows?`${legacyRows} plan${legacyRows>1?'s':''}`:'Not covered');blocks.get('legacy').querySelector('.coverage-policy-heading small').textContent='Whole life, IUL and legacy plans';
 for(const box of blocks.values()){const total=box.querySelector('.coverage-policy-total'),empty=!box.querySelector('.pf-rows > *')&&!/^S\$/.test(total?.textContent.trim()||'');
  if(empty){box.classList.add('pf-empty');if(total&&/^(Not collected|—|)$/.test(total.textContent.trim()))total.textContent='Not covered';
   for(const s of box.querySelectorAll(':scope > small'))if(/^Active policy ledger cover|^No hospital plan recorded|^Separate manual estimate/.test(s.textContent.trim()))s.hidden=true}}
 const needs=document.createElement('div');needs.className='pf-needs';needs.append(...blocks.values());
 if(other.length){const box=needBox('other','Other policies','+','pf-other');box.querySelector('.coverage-policy-heading small').textContent='Not matched to a need';box.querySelector('.pf-proposals').remove();box.querySelector('.pf-rows').append(...other.map(([,r])=>r));needs.append(box)}
 // Archived / recently deleted policies (and anything else in the old list) stay, after the needs.
 const keep=[...list.children].filter(c=>!c.matches('.policy-row'));
 list.replaceWith(needs);needs.after(...keep);coverDetails.remove();
 const head=portfolio.querySelector('.home-card-head p.fine');if(head)head.textContent='Premiums, then every policy and proposal grouped by need.';
 // General insurance: its own card, one box per type (travel, car, home, helper, pet, business…).
 const gi=document.createElement('section');gi.className='card wide gi-portfolio';gi.id='giPortfolio';
 gi.innerHTML=`<div class="home-card-head"><div><h3>General insurance</h3><p class="fine">Travel, car, home, helper, pet and business cover.</p></div></div><div class="pf-needs"></div>${giRows.size?'':'<p class="fine gi-none">No general insurance recorded yet.</p>'}`;
 const giList=gi.querySelector('.pf-needs');
 for(const [cat,list2] of giRows){const box=needBox('gi:'+cat,CATEGORY_NAMES[cat]||cat,'•');box.querySelector('.pf-proposals').remove();box.querySelector('.coverage-policy-heading small').textContent=`${list2.length} polic${list2.length>1?'ies':'y'}`;box.querySelector('.pf-rows').append(...list2);giList.append(box)}
 const giProp=document.createElement('div');giProp.className='gi-proposals';giProp.dataset.need='gi';giProp.innerHTML='<div class="pf-proposals"></div>';giList.append(giProp);
 return {merged:true,gi};
}

// Overview: who they are (header) → Next up → Protection → Proposal → Money & goals → one retirement line.
// The retirement maths (gap, CPF sums, product routes, strategy switches, plan settings) moves to Financial plan.
// Layout only: cards are moved with their handlers; nothing is re-rendered or removed.
const escT=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function arrangeOverview(root,{head,ov,next}){
 const plan=root.querySelector('#workspace-plan'),q=sel=>ov.querySelector(sel);
 const el=(cls,label)=>{const d=document.createElement('div');d.className=cls;if(label)d.innerHTML=`<p class="tool-section-label ct-section-label">${label}</p>`;return d};
 const put=(box,...items)=>{for(const x of items)if(x)box.append(x);return box};
 const pair=(...items)=>{const live=items.filter(Boolean);return live.length>1?put(el('ct-pair'),...live):live[0]||null};

 // Who they are: occupation, family and key goal go into the header; the two small cards are dropped.
 const person=q('.ct-person'),sub=head.querySelector('p');
 if(person&&sub){const facts=[person.querySelector(':scope>p')?.textContent.trim(),...[...person.querySelectorAll('.cockpit-person-facts span')].map(s=>s.textContent.trim())]
   .filter(t=>t&&!/^(Occupation not recorded|Family: To discuss|Key goal: To discuss)$/.test(t));
  if(facts.length){const chips=document.createElement('span');chips.className='ct-facts';chips.innerHTML=facts.map(t=>`<span>${escT(t)}</span>`).join('');sub.append(chips)}}

 const cover=q('.wl-cover'),ask=q('.ld-ask'),goals=q('.ld-goals'),items=q('.ld-items'),proposal=q('.ct-proposal'),records=q('#recordCheck'),
  portfolio=q('#insurancePortfolio'),coverDetails=q('details.ct-cover'),wealth=q('.cockpit-wealth')?.closest('section'),invest=q('#cockpitInvest'),
  retire=byHeading(ov,/^Retirement gap/),cpf=byHeading(ov,/^CPF retirement sums/),strategy=byHeading(ov,/^Strategy switches/),routes=q('.wl-routes'),settings=q('#wlSettings');

 // Insurance portfolio + Cover details become one card, by need (owner, 19 Nov 2026).
 // Savings / Investment from Wealth and goals move into it; the emptied Wealth card goes (the goal is in the header).
 const {merged=false,gi=null}=portfolio&&coverDetails?mergePortfolio(portfolio,coverDetails,{wealth,invest}):{};
 if(merged)wealth?.remove();
 // Owner, 19 Nov 2026: Product routes are replaced by the proposals in each need (the card is no longer shown; saved
 // routes stay in the record). Strategy switches sit at the end of the Insurance portfolio.
 routes?.remove();
 if(strategy){strategy.classList.add('pf-strategy');if(merged)portfolio.append(strategy)}

 // Retirement headline for the Overview line, read before the card moves.
 const gap=retire?.querySelector('.wl-head b')?.textContent.trim();
 // Owner, 19 Nov 2026: the Retirement gap and CPF sums cards are removed from Financial plan (Overview shows the gap);
 // Plan settings (dream income, retire age, inflation, growth, CPF) fold into the Overview's Retirement card.
 retire?.remove();cpf?.remove();
 if(plan&&!merged&&strategy)plan.prepend(strategy);
 // Owner, 20 Nov 2026: the Retirement card joins the Goals card; Plan settings sit under the goal rows
 // (the Retirement row's Edit opens them). Without a Goals card it stays a card of its own.
 let line=null;
 if(goals&&settings)goals.querySelector('.ld-goal-list').after(settings);
 else{line=document.createElement('section');line.className='card wide ct-retire';
  line.innerHTML=`<div class="ct-retire-head"><h3>Retirement</h3><p class="fine">${gap?escT(gap)+' at retirement':'Set their dream income in Plan settings to see the retirement gap.'}</p></div>`;
  if(settings)line.append(settings)}

 const side=merged?el('ct-stack'):put(el('ct-stack'),wealth,invest);
 const money=pair(goals,side.children.length>1?side:side.firstElementChild);
 const sections=[
  // Next step is short and Check these records can be long: stacked together they balance Ask next time.
  put(el('ct-section ct-s-next','Next up'),pair(records?put(el('ct-stack'),next,records):next,ask)),
  // Proposals live inside the portfolio boxes now (client-proposal.mjs); the separate Proposal box is not used.
  put(el('ct-section ct-s-protect','Protection'),cover,items,portfolio,gi,merged?null:coverDetails),
  merged?null:proposal,
  money?put(el('ct-section ct-s-money',merged?'Goals':'Money & goals'),money):null,
  line].filter(Boolean);
 // Anything not placed above (a section added later, a company's extra cards) stays, after the story.
 const host=q('.wl-host');
 const rest=[...ov.children].filter(c=>c!==host&&c!==person);
 host?.remove();person?.remove();
 ov.classList.add('ct-story');ov.replaceChildren(...sections,...rest);
}
