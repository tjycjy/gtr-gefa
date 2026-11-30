// Adviser news desk, served to the signed-in owner by the worker. The home PC (tools/alfred_feeds.py)
// pushes free RSS headlines twice a day and a Claude-written briefing with fund views once a month.
// Read-only. "Who to reach out to" (5 Nov 2026) counts the owner's clients in each group Haiku put on a headline, on this
// device, from the client list the app passes in (audiences.mjs); nothing about clients is sent anywhere.
import {formatDateTime} from './dates.mjs';
import {reachOut} from './audiences.mjs';
import {impactMarkup} from './markets.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const HORIZONS=[['6m','6 months'],['1y','1 year'],['2y','2 years'],['5y','5 years'],['10y','10 years']];
const STANCE={positive:'Positive',neutral:'Neutral',negative:'Negative'};
export const STALE_HOURS=35*24,HEADLINES_STALE_HOURS=30,HEADLINES_SHOWN=20;
export const percent=value=>value===null||value===undefined||!Number.isFinite(value)?'—':`${value>=0?'+':''}${(value*100).toFixed(1)}%`;
export function briefingAge(generatedAt,now=Date.now(),limit=STALE_HOURS){const hours=(now-Date.parse(generatedAt))/3600000;return {hours,stale:!(hours<limit)}}
export function filterStories(stories,region){return region==='all'?stories:stories.filter(story=>story.region===region)}
// Untagged headlines (tagging skipped or failed) count as relevant, so nothing silently disappears.
export function visibleHeadlines(items,{region='all',theme='',showHidden=false}={}){
 return filterStories(items,region).filter(item=>(showHidden||item.relevant!==false)&&(!theme||(item.themes||[]).includes(theme)));
}
const sameCode=(a,b)=>String(Number(a))===String(Number(b));
export function headlinesForFund(items,code){return (items||[]).filter(item=>item.relevant!==false&&(item.funds||[]).some(other=>sameCode(other,code)))}
export function fundRows(funds,{stance='all',category='All',search=''}={}){
 const query=search.trim().toLowerCase(),order={negative:0,positive:1,neutral:2};
 return funds.filter(fund=>(stance==='all'||fund.stance===stance)&&(category==='All'||fund.category===category)&&(!query||fund.name.toLowerCase().includes(query)))
  .sort((a,b)=>order[a.stance]-order[b.stance]||Math.abs(b.tilt_pct)-Math.abs(a.tilt_pct)||a.name.localeCompare(b.name));
}
const shortName=name=>String(name||'').replace(/^GreatLink /i,'').replace(/ Fund$/i,'');
const host=url=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return 'source'}};
const safeUrl=url=>/^https?:\/\//i.test(url||'')?url:'#';
const tilt=value=>`${value>0?'+':''}${Number(value||0).toFixed(1)} pts`;
const band=b=>b?`<span class="news-band"><i class="fund-down">${percent(b.bear)}</i><b>${percent(b.base)}</b><i class="fund-up">${percent(b.bull)}</i></span>`:'—';

const sgToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const reachChips=groups=>groups.length?`<div class="news-reach"><span>📣 Reach out:</span>${groups.map(g=>`<button type="button" data-reach="${esc(g.key)}">${g.emoji} ${esc(g.label)} <small>${g.people.length}</small></button>`).join('')}</div>`:'';
export async function mountNews(root,{getToken,people=()=>[],openGroup=()=>{}}){
 const state={region:'all',hregion:'all',theme:'',showHidden:false,allHeadlines:false,stance:'all',category:'All',search:'',open:null,news:null,headlines:null,headlinesError:''};
 root.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading the adviser briefing…</span><i></i><i></i><i></i></div>';
 async function load(){
  let token;try{token=await getToken()}catch(error){return {error:'Sign in to Cloud Sync in Settings to read the adviser briefing. '+error.message}}
  const get=async path=>{try{const response=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+token}});const body=await response.json().catch(()=>({}));
   if(response.status===404)return {};if(!response.ok)throw Error(body.error||`HTTP ${response.status}`);return {body}}catch(error){return {error:error.message}}};
  const [news,headlines,index,macro]=await Promise.all([get('./api/news/latest'),get('./api/news/headlines'),get('./api/markets/index'),get('./api/markets/macro')]);
  if(news.error&&headlines.error)return {error:'The briefing could not be loaded: '+news.error};
  return {news:news.body||null,headlines:headlines.body||null,headlinesError:headlines.error||'',newsError:news.error||'',market:{index:index.body||null,macro:macro.body||null}};
 }
 function storyCard(story){
  return `<article class="card news-story impact-${esc(story.impact)}"><div class="news-story-meta"><span class="news-chip ${story.region==='singapore'?'sg':''}">${story.region==='singapore'?'Singapore':'World'}</span><span class="news-chip">${esc(story.category)}</span><span class="news-impact">${esc(story.impact)} impact</span></div><h3>${esc(story.title)}</h3><p>${esc(story.summary)}</p><div class="news-why"><strong>Why it matters to you</strong><p>${esc(story.why_it_matters)}</p></div><p class="news-opener"><strong>Opener:</strong> ${esc(story.client_talking_point)}</p><div class="news-sources">${(story.sources||[]).map(source=>`<a href="${esc(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">${esc(source.name||host(source.url))} ↗</a>`).join('')}${story.published?`<span class="fine">${esc(story.published)}</span>`:''}</div></article>`;
 }
 function fundDetail(fund,stories){
  const linked=(fund.story_ids||[]).map(id=>stories.find(story=>story.id===id)).filter(Boolean);
  const today=headlinesForFund(state.headlines?.items,fund.code).slice(0,5);
  return `<tr class="news-fund-detail"><td colspan="7">${today.length?`<div class="news-fund-today"><strong>Today's headlines on this fund's markets</strong><ul>${today.map(item=>`<li><a href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a> <small>${esc(item.source)}</small></li>`).join('')}</ul></div>`:''}<p><strong>${esc(STANCE[fund.stance])} · ${tilt(fund.tilt_pct)} on the next 12 months.</strong> ${esc(fund.rationale)}</p>${linked.length?`<p class="fine">Driven by: ${linked.map(story=>esc(story.title)).join(' · ')}</p>`:''}<p class="fine">${esc(fund.basis)}${fund.drift!==null?` · long-run drift ${percent(fund.drift)} a year, volatility ${percent(fund.volatility)}`:''} · bid ${Number(fund.bid).toFixed(3)} on ${esc(fund.valuation_date)}</p></td></tr>`;
 }
 function fundTable(news){
  const rows=fundRows(news.funds,state),categories=['All',...new Set(news.funds.map(fund=>fund.category))];
  return `<section class="card news-funds"><div class="home-card-head"><div><span class="eyebrow">GE FUND IMPACT</span><h3>How this month's news affects GreatLink funds</h3></div></div>
   <div class="news-filters"><input id="newsFundSearch" type="search" placeholder="Search fund" value="${esc(state.search)}" aria-label="Search fund"><div class="news-pills">${['all','negative','positive','neutral'].map(key=>`<button type="button" class="${state.stance===key?'active':''}" data-stance="${key}">${key==='all'?'All views':STANCE[key]}</button>`).join('')}</div><div class="news-pills">${categories.map(key=>`<button type="button" class="${state.category===key?'active':''}" data-fundcat="${esc(key)}">${esc(key)}</button>`).join('')}</div></div>
   <p class="fine">Each cell shows bear / <b>base</b> / bull total return. Tap a fund for the analyst's reasoning.</p>
   <div class="table-wrap"><table class="data-table news-fund-table"><thead><tr><th>Fund</th><th>View</th>${HORIZONS.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${rows.map(fund=>`<tr class="news-fund-row ${state.open===fund.code?'open':''}" data-newsfund="${esc(fund.code)}"><td><button type="button" class="fund-select">${esc(shortName(fund.name))}</button><small>${esc(fund.category)}</small></td><td><span class="news-stance ${esc(fund.stance)}">${esc(STANCE[fund.stance])}</span><small>${tilt(fund.tilt_pct)}</small></td>${HORIZONS.map(([key])=>`<td>${fund.projections?band(fund.projections[key]):'<span class="fine">Too new</span>'}</td>`).join('')}</tr>${state.open===fund.code?fundDetail(fund,news.stories):''}`).join('')||'<tr><td colspan="7" class="muted">No fund matches.</td></tr>'}</tbody></table></div>
   <p class="fine news-method">${esc(news.method)}</p></section>`;
 }
 function headlineCard(){
  const feed=state.headlines;
  const head=`<div class="home-card-head"><div><span class="eyebrow">HEADLINES · UPDATED DAILY</span><h3>What's moving now</h3></div><div class="fund-refresh-actions"><button class="secondary" id="newsReload" type="button">Reload</button></div></div>`;
  if(!feed)return `<section class="card news-headlines">${head}<p class="muted">${state.headlinesError?esc('Headlines could not be loaded: '+state.headlinesError):'No headlines yet. They are collected at 7:30 am and 5:30 pm.'}</p></section>`;
  const view={region:state.hregion,theme:state.theme,showHidden:state.showHidden},age=briefingAge(feed.generated_at,Date.now(),HEADLINES_STALE_HOURS);
  const items=visibleHeadlines(feed.items,view),shown=state.allHeadlines?items:items.slice(0,HEADLINES_SHOWN),hidden=feed.items.filter(item=>item.relevant===false).length;
  return `<section class="card news-headlines">${head}
   <p class="fine">Collected ${esc(formatDateTime(feed.generated_at))} from publishers' public news feeds${feed.tagging?'. Themes and fund links are tagged by Claude Haiku; tap a theme to filter':''}. The full analysis below is written once a month.</p>
   ${age.stale?`<p class="fund-warning" role="status">These headlines are ${Math.round(age.hours)} hours old. They normally refresh at 7:30 am and 5:30 pm.</p>`:''}
   <div class="news-pills">${[['all','All'],['world','World'],['singapore','Singapore']].map(([key,label])=>`<button type="button" class="${state.hregion===key?'active':''}" data-hregion="${key}">${label} <small>${visibleHeadlines(feed.items,{...view,region:key}).length}</small></button>`).join('')}${state.theme?`<button type="button" class="active" data-theme="">${esc(state.theme)} ✕</button>`:''}${hidden?`<button type="button" class="${state.showHidden?'active':''}" id="newsShowHidden">${state.showHidden?'Hide':'Show'} ${hidden} not market-related</button>`:''}</div>
   <ul class="news-headline-list">${shown.map(item=>`<li><a href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a><small><span class="news-chip ${item.region==='singapore'?'sg':''}">${item.region==='singapore'?'SG':'World'}</span> ${esc(item.source)} · ${esc(formatDateTime(item.published))}</small>${item.summary?`<p>${esc(item.summary)}</p>`:''}${reachChips(reachOut(item,people(),sgToday()))}${(item.themes||[]).length?`<div class="news-themes">${item.themes.map(theme=>`<button type="button" data-theme="${esc(theme)}">${esc(theme)}</button>`).join('')}</div>${impactMarkup(item.themes,state.market)}`:''}</li>`).join('')||'<li class="muted">No headlines in this view.</li>'}</ul>
   ${items.length>shown.length?`<button type="button" class="secondary" id="newsMoreHeadlines">Show all ${items.length} headlines</button>`:''}
  </section>`;
 }
 function reachCard(){  // every headline (market-related or not) that touches a group you have clients in
  const items=(state.headlines?.items||[]).map(item=>({item,groups:reachOut(item,people(),sgToday())})).filter(x=>x.groups.length);
  if(!items.length)return '';
  return `<section class="card news-reach-card"><span class="eyebrow">WHO TO REACH OUT TO · FROM TODAY'S NEWS</span><h3>${items.length} ${items.length===1?'story affects':'stories affect'} your clients</h3>
   <ul class="news-headline-list">${items.slice(0,8).map(({item,groups})=>`<li><a href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a><small>${esc(item.source)} · ${esc(formatDateTime(item.published))}</small>${reachChips(groups)}</li>`).join('')}</ul>
   <p class="fine">Groups are suggested by Claude Haiku from the public headline only; your clients are matched on this device.</p></section>`;
 }
 function briefingSection(){
  const news=state.news;
  if(!news)return `<div class="card"><span class="eyebrow">MONTHLY ADVISER BRIEFING</span><h3>No monthly briefing yet</h3><p class="muted">${state.newsError?esc('The briefing could not be loaded: '+state.newsError):'A new one is written on the 1st of each month:the month\'s key stories, why they matter, and a view on every GreatLink fund.'}</p></div>`;
  const age=briefingAge(news.generated_at),stories=filterStories(news.stories,state.region);
  return `
   <div class="section-head"><div><span class="eyebrow">MONTHLY ADVISER BRIEFING · NOT FOR CLIENTS</span><h2>${esc(news.headline)}</h2><p>Written ${esc(formatDateTime(news.generated_at))} from sourced reporting. A new one is written on the 1st of each month.</p></div></div>
   ${age.stale?`<p class="fund-warning" role="status">This monthly briefing is ${Math.round(age.hours/24)} days old. A new one is normally written on the 1st of each month.</p>`:''}
   ${news.market_snapshot?.length?`<div class="news-ticker" role="list">${news.market_snapshot.map(item=>`<div role="listitem" title="${esc(item.source)} · ${esc(item.as_of)}"><small>${esc(item.label)}</small><strong>${esc(item.value)}</strong><span class="${/^[-−–]/.test(String(item.change).trim())?'fund-down':'fund-up'}">${esc(item.change)}</span></div>`).join('')}</div>`:''}
   <section class="card news-summary"><p>${esc(news.summary)}</p></section>
   <div class="news-grid"><div>
    <div class="news-pills news-regions">${[['all','All'],['world','World'],['singapore','Singapore']].map(([key,label])=>`<button type="button" class="${state.region===key?'active':''}" data-region="${key}">${label} <small>${filterStories(news.stories,key).length}</small></button>`).join('')}</div>
    ${stories.map(storyCard).join('')||'<div class="home-empty">No stories in this view.</div>'}
   </div><aside>
    <section class="card"><span class="eyebrow">THIS WEEK</span><h3>Talking points</h3><ol class="news-points">${(news.talking_points||[]).map(point=>`<li>${esc(point)}</li>`).join('')}</ol></section>
    ${news.watchlist?.length?`<section class="card"><span class="eyebrow">COMING UP</span><h3>Watchlist</h3><ul class="news-watch">${news.watchlist.map(item=>`<li><strong>${esc(item.date)}</strong><span>${esc(item.event)}</span></li>`).join('')}</ul></section>`:''}
   </aside></div>
   ${fundTable(news)}`;
 }
 function render(){
  root.innerHTML=`<div class="news-desk">${reachCard()}${headlineCard()}${briefingSection()}</div>`;
  bind();
 }
 function bind(){
  root.querySelector('#newsReload').onclick=start;
  root.querySelectorAll('[data-reach]').forEach(button=>button.onclick=()=>openGroup(button.dataset.reach));
  root.querySelectorAll('[data-hregion]').forEach(button=>button.onclick=()=>{state.hregion=button.dataset.hregion;render()});
  root.querySelectorAll('[data-theme]').forEach(button=>button.onclick=()=>{state.theme=button.dataset.theme;render()});
  const hiddenToggle=root.querySelector('#newsShowHidden');if(hiddenToggle)hiddenToggle.onclick=()=>{state.showHidden=!state.showHidden;render()};
  const more=root.querySelector('#newsMoreHeadlines');if(more)more.onclick=()=>{state.allHeadlines=true;render()};
  root.querySelectorAll('[data-region]').forEach(button=>button.onclick=()=>{state.region=button.dataset.region;render()});
  root.querySelectorAll('[data-stance]').forEach(button=>button.onclick=()=>{state.stance=button.dataset.stance;render()});
  root.querySelectorAll('[data-fundcat]').forEach(button=>button.onclick=()=>{state.category=button.dataset.fundcat;render()});
  root.querySelectorAll('[data-newsfund]').forEach(row=>row.onclick=()=>{state.open=state.open===row.dataset.newsfund?null:row.dataset.newsfund;render()});
  const search=root.querySelector('#newsFundSearch');if(search)search.oninput=()=>{state.search=search.value;const at=search.selectionStart;render();const next=root.querySelector('#newsFundSearch');next.focus();next.setSelectionRange(at,at)};
 }
 async function start(){
  root.innerHTML='<div class="card skel" aria-busy="true"><span class="sr-only">Loading the adviser briefing…</span><i></i><i></i><i></i></div>';
  const result=await load();
  if(result.error){root.innerHTML=`<div class="card error" role="alert">${esc(result.error)}</div>`;return}
  Object.assign(state,{news:result.news,headlines:result.headlines,headlinesError:result.headlinesError,newsError:result.newsError,market:result.market});render();
 }
 await start();
}
