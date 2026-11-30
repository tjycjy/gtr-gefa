import {formatDate,localiseDatesInText} from './dates.mjs';
// Groups the rendered client workspace into five workflow tabs. Layout only: existing sections
// (and their handlers) are moved, never re-rendered, and no record is read or written.
export const WORKSPACE_TABS=[['overview','Overview','Overview'],['factfind','Fact-find','Fact-find'],['plan','Financial plan','Plan'],['calculators','Calculators','Calculate'],['report','Report','Report']];
const CALCULATOR_TOOLS=new Set(['compound','time','roi','tax','cpf','salary','retirement','goal','premium']);
// Remembered per client for this session, so a save (which re-renders) keeps the adviser in place.
let remembered={};
const KEY='alfred-workspace-tab';
const readTab=personId=>{try{remembered={...JSON.parse(sessionStorage.getItem(KEY)||'{}'),...remembered}}catch{}return remembered[personId]||'overview'};
const writeTab=(personId,id)=>{remembered={...remembered,[personId]:id};try{sessionStorage.setItem(KEY,JSON.stringify(remembered))}catch{}};
// Entering a workspace from elsewhere (planner events, lists) starts on a chosen tab, not the last-used one.
export const openWorkspaceTab=(personId,id='overview')=>{readTab(personId);writeTab(personId,id)};

const heading=el=>el.querySelector('h2,h3')?.textContent.trim()||'';
export function tabFor(el){
 if(el.matches('.cockpit-summary,.cockpit-layout,#insurancePortfolio'))return 'overview';
 if(el.id==='householdPanel')return 'plan';
 const h=heading(el);
 if(/^(Wealth and goals|Meetings and follow-through|Relationship contact)/.test(h))return 'overview';
 if(/^(Financial life snapshot|Estate readiness|Assets and holdings)/.test(h))return 'factfind';
 if(/^(Retirement and CPF planning|Life & retirement timeline|Suitability|Household)/.test(h))return 'plan';
 if(/^(Client report history|Individual financial plan)/.test(h))return 'report';
 return 'overview';
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function applyWorkspaceTabs(root,{person,records=[],onCalculators}={}){
 const head=root.querySelector('.cockpit-head');if(!head||root.querySelector('.workspace-tabs'))return;
 // A company has no personal fact-find, financial plan or calculators (company.mjs).
 const hiddenTabs=new Set(person?.entityType==='company'?['factfind','plan','calculators']:[]);
 const sections=[...root.children].filter(el=>el!==head&&el.id!=='cockpitQuick');
 const lower=root.querySelector('.cockpit-lower');
 const items=[];for(const el of sections){if(el===lower)items.push(...lower.children);else items.push(el)}
 const panels=Object.fromEntries(WORKSPACE_TABS.map(([id])=>{const panel=document.createElement('div');panel.className='workspace-panel';panel.id=`workspace-${id}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',`workspace-tab-${id}`);panel.tabIndex=-1;return [id,panel]}));
 for(const el of items){const id=tabFor(el);if(el.matches('.cockpit-summary,.cockpit-layout,#insurancePortfolio,#householdPanel'))el.classList.add('wide');panels[id].append(el)}
 lower?.remove();

 // Fact-find: one clear entry point to the full editor.
 const edit=head.querySelector('#cockpitEdit');
 const factIntro=document.createElement('section');factIntro.className='card wide workspace-actions';
 factIntro.innerHTML='<div class="home-card-head"><div><h3>Fact-find</h3><p class="fine">Tap any recorded fact to update it, or open the full fact-find for profile, family, income, CPF and protection details.</p></div></div><div class="form-actions"><button type="button" class="primary" data-open-factfind>Open full fact-find</button></div>';
 factIntro.querySelector('[data-open-factfind]').onclick=()=>edit?.click();
 panels.factfind.prepend(factIntro);

 // Calculators: client-linked scenarios and a shortcut into the planning studio.
 const plans=records.filter(row=>row.kind==='plan'&&row.clientId===person?.id&&CALCULATOR_TOOLS.has(row.tool)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 const calc=document.createElement('section');calc.className='card wide';
 calc.innerHTML=`<div class="home-card-head"><div><h3>Saved calculations</h3><p class="fine">${plans.length} client-linked scenario(s). Each keeps its own inputs and date.</p></div><button type="button" class="primary" data-open-calculators>Open planning studio</button></div>${plans.length?`<div class="list">${plans.slice(0,12).map(row=>`<div class="list-row"><div><strong>${esc(localiseDatesInText(row.label||row.tool))}</strong><small>${esc(formatDate(row.createdAt))}</small></div></div>`).join('')}</div>`:'<p class="empty">No saved calculations for this client yet.</p>'}`;
 calc.querySelector('[data-open-calculators]').onclick=()=>onCalculators?.(person?.id);
 panels.calculators.append(calc);

 // Report: gather the report and export actions from the header into one card.
 const reportCard=document.createElement('section');reportCard.className='card wide';
 reportCard.innerHTML='<div class="home-card-head"><div><h3>Reports and exports</h3><p class="fine">The Markdown archive is private: keep it in your client folder.</p></div></div><div class="workspace-report-actions" data-client-actions></div><h4 style="margin:18px 0 8px">Private archive</h4><div class="workspace-report-actions" data-adviser-actions></div><h4 style="margin:18px 0 8px">Relationship record</h4><div class="workspace-report-actions" data-record-actions></div>';
 const move=(sel,slot)=>{const el=root.querySelector(sel);if(el)reportCard.querySelector(slot).append(el)};
 move('#cockpitMarkdown','[data-adviser-actions]');
 move('#cockpitArchive','[data-record-actions]');move('#cockpitDelete','[data-record-actions]');
 panels.report.prepend(reportCard);
 const reportShortcut=document.createElement('button');reportShortcut.type='button';reportShortcut.className='primary';reportShortcut.textContent='Report';
 head.querySelector('.form-actions')?.append(reportShortcut);

 // Tab bar (ARIA tabs pattern with arrow-key navigation).
 const bar=document.createElement('div');bar.className='workspace-tabs';
 bar.innerHTML=`<div class="segmented" role="tablist" aria-label="Client workflow">${WORKSPACE_TABS.filter(([id])=>!hiddenTabs.has(id)).map(([id,label,short])=>`<button type="button" role="tab" id="workspace-tab-${id}" aria-controls="workspace-${id}" data-workspace-tab="${id}" aria-label="${label}"><span class="tab-long">${label}</span><span class="tab-short" aria-hidden="true">${short}</span></button>`).join('')}</div>`;
 const tabs=[...bar.querySelectorAll('[role=tab]')];
 const show=(id,{focus=false}={})=>{if(!panels[id]||hiddenTabs.has(id))id='overview';writeTab(person?.id||'',id);for(const tab of tabs){const on=tab.dataset.workspaceTab===id;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;if(on&&focus)tab.focus()}for(const [key,panel] of Object.entries(panels))panel.hidden=key!==id};
 bar.addEventListener('click',event=>{const tab=event.target.closest('[role=tab]');if(tab)show(tab.dataset.workspaceTab)});
 bar.addEventListener('keydown',event=>{const i=tabs.indexOf(document.activeElement);if(i<0)return;const next={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[event.key];if(next===undefined)return;event.preventDefault();show(tabs[(next+tabs.length)%tabs.length].dataset.workspaceTab,{focus:true})});
 reportShortcut.onclick=()=>{show('report');bar.scrollIntoView({block:'start',behavior:'smooth'})};
 const quick=root.querySelector('#cockpitQuick');
 head.after(bar);(quick||bar).after(...Object.values(panels));
 if(quick)bar.after(quick);
 // Jumps from overview cards into hidden panels switch tabs first.
 root.querySelector('#openInsurance')?.addEventListener('click',()=>show('overview'),{capture:true});
 show(readTab(person?.id||''));
 return {show};
}
