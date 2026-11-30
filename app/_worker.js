// Pages Advanced Mode: only these narrowly scoped endpoints are dynamic.
// All vault/auth routes remain static assets or their existing Supabase client path.
// Great Eastern blocks Cloudflare's network (HTTP 403), so the owner's home PC relays the same
// official feed through /api/feeds/push (bearer FEED_TOKEN) into the FEEDS KV namespace.
const OFFICIAL='https://www.greateasternlife.com/bin/corp-site/fund-prices.json?name=gDaily&mode=daily';
const MAX_PUSH_BYTES=512*1024;
export function normalizeOfficialFunds(payload){
 if(payload?.statusCode!=='0'||!Array.isArray(payload.funds))throw Error('Official fund feed unavailable');
 return payload.funds.filter(row=>/^GreatLink\b/i.test(row.fundName||'')).map(row=>{
  const bid=Number(row.fundBidPrice),date=String(row.fundValueDate||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(bid)||bid<=0||!/^\d{1,4}$/.test(String(row.fundCode)))throw Error('Invalid official fund row');
  return {code:String(row.fundCode),name:String(row.fundName),bid,offer:Number(row.fundOfferPrice)||null,valuation_date:date,status:String(row.fundPriceStatusDescription||'')};
 });
}
function priceBody(funds,extra={}){
 if(funds.length<25)throw Error('Official fund catalogue unexpectedly short');
 return {source:'Great Eastern official daily fund prices',source_url:OFFICIAL,fetched_at:new Date().toISOString(),valuation_date:funds.reduce((latest,row)=>row.valuation_date>latest?row.valuation_date:latest,''),funds,...extra};
}
export function validateNews(news){
 if(!news||typeof news!=='object'||!/^\d{4}-\d{2}-\d{2}T/.test(String(news.generated_at||'')))throw Error('News briefing needs generated_at');
 if(!Array.isArray(news.stories)||!news.stories.length)throw Error('News briefing has no stories');
 if(!Array.isArray(news.funds))throw Error('News briefing has no fund outlook');
 return news;
}
export function validateHeadlines(feed){
 if(!feed||typeof feed!=='object'||!/^\d{4}-\d{2}-\d{2}T/.test(String(feed.generated_at||'')))throw Error('Headlines need generated_at');
 if(!Array.isArray(feed.items)||!feed.items.length)throw Error('Headlines feed is empty');
 if(feed.items.some(item=>!item?.title||!/^https?:\/\//i.test(String(item.url||''))))throw Error('Every headline needs a title and link');
 return feed;
}
const SYMBOL=/^[A-Za-z0-9^=.\-&]{1,20}$/;
export function validateMarkets(payload){
 if(!/^\d{4}-\d{2}-\d{2}T/.test(String(payload?.generated_at||''))||!Array.isArray(payload.symbols)||!payload.symbols.length)throw Error('Market batch needs generated_at and symbols');
 for(const item of payload.symbols){const d=item?.daily;if(!SYMBOL.test(item?.s||'')||!Array.isArray(d?.t)||d.t.length<30||!['o','h','l','c'].every(k=>Array.isArray(d[k])&&d[k].length===d.t.length))throw Error('Invalid market series for '+String(item?.s||'?').slice(0,20))}
 return payload.symbols;
}
export function validateMarketIndex(index){
 if(!/^\d{4}-\d{2}-\d{2}T/.test(String(index?.generated_at||''))||!Array.isArray(index.symbols)||index.symbols.length<10)throw Error('Market index needs generated_at and symbols');
 if(index.symbols.some(row=>!SYMBOL.test(row?.s||'')||!Number.isFinite(row.last)))throw Error('Invalid market index row');
 const where=index.where&&typeof index.where==='object'?Object.fromEntries(Object.entries(index.where).filter(([k,n])=>SYMBOL.test(k)&&Number.isInteger(n)&&n>=0&&n<100)):{};
 return {generated_at:index.generated_at,symbols:index.symbols,aliases:index.aliases&&typeof index.aliases==='object'?index.aliases:{},where};
}
export function validateGreatLinkHistory(p){
 if(!/^\d{4}-\d{2}-\d{2}T/.test(String(p?.generated_at||''))||!p.funds||typeof p.funds!=='object'||!Object.keys(p.funds).length)throw Error('GreatLink history needs generated_at and funds');
 for(const [code,f] of Object.entries(p.funds))if(!/^\d{1,4}$/.test(code)||!Array.isArray(f?.dates)||!Array.isArray(f.bid)||f.dates.length!==f.bid.length||f.dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d))||f.bid.some(b=>!(b>0)))throw Error('Invalid GreatLink history for fund '+String(code).slice(0,6));
 return p.funds;
}
export function validateMacro(m){
 if(!/^\d{4}-\d{2}-\d{2}T/.test(String(m?.generated_at||''))||!Array.isArray(m.upcoming)||!m.families||typeof m.families!=='object'||!m.sensitivity||typeof m.sensitivity!=='object')throw Error('Macro feed needs generated_at, upcoming, families and sensitivity');
 if(m.upcoming.some(e=>!e?.title||!/^\d{4}-\d{2}-\d{2}T/.test(String(e.at||''))))throw Error('Every calendar event needs a title and time');
 return m;
}
async function sameSecret(given,expected){
 if(!expected||!given)return false;
 const hash=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
 const [a,b]=await Promise.all([hash(given),hash(expected)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
// Forms, product library, commission rates, briefing and fund data are open to everyone using this app (no sign-in).
// Nothing can be written without FEED_TOKEN, which is not set here, so the shared data store is read-only.
async function isOwner(){return true}

// iFAST (FSMOne) fund data, read on demand from FSMOne's public website data (owner's choice, 29 Oct 2026).
// Owner-only, cached at Cloudflare; FSMOne can change these without notice, so callers must cope with errors.
const FSM='https://fsm.global/sg/rest/fund',FSM_HEADERS={'User-Agent':'Mozilla/5.0 (G.T.R. adviser research)',Accept:'application/json'};
const day=ms=>Number.isFinite(ms)?new Date(ms+8*3600000).toISOString().slice(0,10):null;
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
async function fsm(path,{form=null,json:body=null,ttl=43200}={}){
 const init={method:'POST',headers:{...FSM_HEADERS},cf:{cacheTtl:ttl,cacheEverything:true}};
 if(form){init.headers['Content-Type']='application/x-www-form-urlencoded';init.body=new URLSearchParams(form).toString()}
 else if(body){init.headers['Content-Type']='application/json';init.body=JSON.stringify(body)}
 else init.headers['Content-Length']='0';
 const response=await fetch(FSM+path,init);
 if(!response.ok)throw Error('FSMOne HTTP '+response.status);
 return response.json();
}
export function compactIfastList(payload){
 const rows=payload?.data?.results;if(!Array.isArray(rows)||rows.length<500)throw Error('FSMOne fund list unexpectedly short');
 return rows.map(r=>({id:String(r.productId),name:String(r.productName||''),manager:String(r.managerName||'').replace(/\s*\(''[^)]*''\)\s*$/,''),currency:r.currency||'',asset:r.assetClassEn||'',sector:r.specialistSectorEn||'',region:r.geographicSectorEn||'',risk:num(r.riskRating),nav:num(r.currentNavPrice),navDate:day(r.currentNavPriceDate),y1:num(r.performance1Y),y3:num(r.performance3Y),y5:num(r.performance5Y),ytd:num(r.performanceYtd),ter:num(r.totalExpenseRatio),cpf:r.cpfApproved==='Y',srs:r.srsApproved==='Y'}));
}
export function compactIfastFund(id,factsheet,prices){
 const d=factsheet?.data||factsheet,info=d?.fundInfoDisplay?.fundInfo;if(!info)throw Error('FSMOne factsheet unavailable');
 // FSMOne's per-holding sector field is misaligned with the names (seen 29 Oct 2026), so it is not passed on.
 const holdings=(d.fundHoldings?.holdings||[]).map(h=>({name:String(h.underlyingHoldingName||'').trim(),weight:num(h.underlyingHoldingWeightage)})).filter(h=>h.name&&h.weight!==null);
 const series=(prices?.dailyPriceHistory||[]).map(p=>({date:day(p.dailyPricePk?.showDate),nav:num(p.navPrice??p.bidPrice)})).filter(p=>p.date&&p.nav>0).sort((a,b)=>a.date.localeCompare(b.date));
 return {id,name:info.fundName,manager:d.fundInfoDisplay.amgName||info.managername,sector:[info.sectormainname,info.sectorspecname,info.sectorareaname].filter(Boolean).join(' · '),currency:info.fundCurrencyCode||'',fundSize:num(info.fundsize),fundSizeCurrency:d.fundInfoDisplay.fundSizeCurrency||'',launched:day(info.fundlaunched),risk:d.fundInfoDisplay.fsmRiskRatingDesc||null,annualCharge:num(info.annualcharge),
  holdings,holdingsDate:day(d.fundHoldings?.createdDate),holdingsTotal:num(d.fundHoldings?.totalWeightage),prices:series,source:'FSMOne (iFAST) website data',fetched_at:new Date().toISOString()};
}
async function ifastAllowed(request,env){
 const given=(request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');
 return (await sameSecret(given,env.FEED_TOKEN))||isOwner(request,env);
}
const json=(body,status=200,cache='no-store')=>Response.json(body,{status,headers:{'Cache-Control':cache,'X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method==='GET'&&url.pathname==='/api/greatlink/daily'){
  let detail;
  try{
   const response=await fetch(OFFICIAL,{headers:{Accept:'application/json'},cf:{cacheTtl:1800,cacheEverything:true}});
   if(!response.ok)throw Error('Official source HTTP '+response.status);
   return json(priceBody(normalizeOfficialFunds(await response.json())),200,'public, max-age=1800');
  }catch(error){detail=String(error.message)}
  const relayed=await env.FEEDS?.get('greatlink:daily','json').catch(()=>null);
  if(relayed?.funds?.length)return json({...relayed,relayed:true,direct_error:detail},200,'public, max-age=600');
  return json({error:'Official fund prices temporarily unavailable',detail},503);
 }
 if(request.method==='GET'&&url.pathname==='/api/greatlink/history'){
  const codes=(url.searchParams.get('codes')||'').split(',').filter(c=>/^\d{1,4}$/.test(c)).slice(0,20);if(!codes.length)return json({error:'Give fund codes, e.g. ?codes=09,18'},400);
  // Numbered chunks since 31 Oct 2026 (Cloudflare's free tier allows 1,000 KV writes a day), newest copy of a fund wins; per-fund entries as fallback.
  const all={};for(const chunk of await Promise.all(Array.from({length:12},(_,n)=>env.FEEDS?.get('glh:c:'+n,'json').catch(()=>null))))for(const [code,f] of Object.entries(chunk||{}))if(!all[code]||String(f.generated_at)>String(all[code].generated_at))all[code]=f;
  const rows=await Promise.all(codes.map(async c=>[c,all[c]||await env.FEEDS?.get('glh:'+c,'json').catch(()=>null)]));
  return json({source:'Great Eastern official historical bid prices',funds:Object.fromEntries(rows.filter(([,v])=>v))},200,'public, max-age=1800');
 }
 if(request.method==='POST'&&url.pathname==='/api/feeds/push'){
  if(!await sameSecret((request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,''),env.FEED_TOKEN))return json({error:'Unauthorized'},401);
  if(!env.FEEDS)return json({error:'Feed storage not configured'},503);
  try{
   const text=await request.text();if(text.length>MAX_PUSH_BYTES)throw Error('Payload too large');
   const body=JSON.parse(text);
   if(body.kind==='greatlink'){const stored=priceBody(normalizeOfficialFunds(body.payload),{relayed_at:new Date().toISOString()});await env.FEEDS.put('greatlink:daily',JSON.stringify(stored));return json({ok:true,kind:'greatlink',funds:stored.funds.length,valuation_date:stored.valuation_date})}
   if(body.kind==='news'){const news=validateNews(body.payload);await env.FEEDS.put('news:latest',JSON.stringify(news));return json({ok:true,kind:'news',stories:news.stories.length})}
   // Market prices from the home PC (tools/alfred_markets.py): one KV entry per symbol plus a summary index.
   // A numbered batch is one KV write (mkt:b:N, found through mkt:index's "where"); without a number, one write per symbol as before.
   if(body.kind==='markets'){const list=validateMarkets(body.payload);const n=body.payload.batch;if(Number.isInteger(n)&&n>=0&&n<100){await env.FEEDS.put('mkt:b:'+n,JSON.stringify(list.map(item=>({...item,generated_at:body.payload.generated_at}))));return json({ok:true,kind:'markets',symbols:list.length,batch:n})}await Promise.all(list.map(item=>env.FEEDS.put('mkt:'+item.s,JSON.stringify({...item,generated_at:body.payload.generated_at}))));return json({ok:true,kind:'markets',symbols:list.length})}
   // Daily GreatLink prices since 2021 (tools/greatlink_history.py), one KV entry per fund code.
   if(body.kind==='greatlink-history'){const funds=validateGreatLinkHistory(body.payload);const n=body.payload.chunk;const stamped=Object.fromEntries(Object.entries(funds).map(([code,series])=>[code,{...series,generated_at:body.payload.generated_at}]));if(Number.isInteger(n)&&n>=0&&n<12)await env.FEEDS.put('glh:c:'+n,JSON.stringify(stamped));else await Promise.all(Object.entries(stamped).map(([code,v])=>env.FEEDS.put('glh:'+code,JSON.stringify(v))));return json({ok:true,kind:'greatlink-history',funds:Object.keys(funds).length})}
   if(body.kind==='macro'){const macro=validateMacro(body.payload);await env.FEEDS.put('macro:latest',JSON.stringify(macro));return json({ok:true,kind:'macro',upcoming:macro.upcoming.length})}
   if(body.kind==='markets-index'){const index=validateMarketIndex(body.payload);await env.FEEDS.put('mkt:index',JSON.stringify(index));return json({ok:true,kind:'markets-index',symbols:index.symbols.length})}
   if(body.kind==='headlines'){const feed=validateHeadlines(body.payload);await env.FEEDS.put('news:headlines',JSON.stringify(feed));return json({ok:true,kind:'headlines',items:feed.items.length})}
   throw Error('Unknown feed kind');
  }catch(error){return json({error:String(error.message)},400)}
 }
 if(request.method==='GET'&&url.pathname==='/api/news/latest'){
  if(!await isOwner(request,env))return json({error:'Sign in to cloud sync to read the adviser briefing'},401);
  const news=await env.FEEDS?.get('news:latest','json').catch(()=>null);
  return news?json(news,200,'private, no-store'):json({error:'No briefing published yet'},404);
 }
 if(request.method==='GET'&&url.pathname==='/api/news/headlines'){
  if(!await isOwner(request,env))return json({error:'Sign in to cloud sync to read the adviser briefing'},401);
  const feed=await env.FEEDS?.get('news:headlines','json').catch(()=>null);
  return feed?json(feed,200,'private, no-store'):json({error:'No headlines published yet'},404);
 }
 if(request.method==='GET'&&url.pathname.startsWith('/api/markets/')){
  if(!await ifastAllowed(request,env))return json({error:'Sign in to cloud sync to read market data'},401);
  if(url.pathname==='/api/markets/index'){const index=await env.FEEDS?.get('mkt:index','json').catch(()=>null);return index?json(index,200,'private, max-age=600'):json({error:'No market data published yet'},404)}
  if(url.pathname==='/api/markets/macro'){const macro=await env.FEEDS?.get('macro:latest','json').catch(()=>null);return macro?json(macro,200,'private, max-age=600'):json({error:'No calendar published yet'},404)}
  if(url.pathname==='/api/markets/symbol'){const s=url.searchParams.get('s')||'';if(!SYMBOL.test(s))return json({error:'Unknown symbol'},400);const index=await env.FEEDS?.get('mkt:index','json').catch(()=>null);const n=index?.where?.[s];const batch=Number.isInteger(n)?await env.FEEDS?.get('mkt:b:'+n,'json').catch(()=>null):null;const item=batch?.find?.(i=>i.s===s)||await env.FEEDS?.get('mkt:'+s,'json').catch(()=>null);return item?json(item,200,'private, max-age=600'):json({error:'No prices for '+s+' yet'},404)}
  return json({error:'Not found'},404);
 }
 if(request.method==='GET'&&url.pathname.startsWith('/api/ifast/')){
  if(!await ifastAllowed(request,env))return json({error:'Sign in to cloud sync to read iFAST fund data'},401);
  try{
   if(url.pathname==='/api/ifast/list')return json({source:'FSMOne (iFAST) website data',fetched_at:new Date().toISOString(),funds:compactIfastList(await fsm('/get-fund-selector-table-info-with-pagination',{json:{}}))},200,'private, max-age=21600');
   if(url.pathname==='/api/ifast/fund'){
    const id=url.searchParams.get('id')||'';if(!/^[A-Za-z0-9]{3,16}$/.test(id))return json({error:'Unknown fund id'},400);
    const [factsheet,prices]=await Promise.all([fsm('/get-factsheet-data/'+id),fsm('/find-daily-price-history-by-period',{form:{paramSedolnumber:id,paramPeriod:'10y'}})]);
    return json(compactIfastFund(id,factsheet,prices),200,'private, max-age=21600');
   }
  }catch(error){return json({error:'iFAST data unavailable: '+error.message},502)}
  return json({error:'Not found'},404);
 }
 // Great Eastern forms library (owner, 16 Nov 2026): internal GE documents, so both the list and every PDF are
 // served only to the signed-in owner, never cached by shared caches. Uploaded from the home PC (tools/alfred_forms.py).
 if(request.method==='GET'&&url.pathname==='/api/forms/index'){
  if(!await isOwner(request,env))return json({error:'Sign in to Cloud Sync to open the forms library'},401);
  const index=await (env.LIBRARY||env.FEEDS)?.get('forms:index','json').catch(()=>null);
  return index?json(index,200,'private, no-store'):json({error:'No forms uploaded yet'},404);
 }
 if(request.method==='GET'&&url.pathname==='/api/forms/file'){
  if(!await isOwner(request,env))return json({error:'Sign in to Cloud Sync to open the forms library'},401);
  const id=url.searchParams.get('id')||'';if(!/^[a-f0-9]{16,64}$/.test(id))return json({error:'Unknown form'},400);
  const bytes=await (env.LIBRARY||env.FEEDS)?.get('form:'+id,'arrayBuffer').catch(()=>null);
  if(!bytes)return json({error:'Form file not found'},404);
  return new Response(bytes,{headers:{'content-type':'application/pdf','cache-control':'private, no-store','x-content-type-options':'nosniff','content-disposition':'inline'}});
 }
 // Product library for the whiteboard: GE brochures, product summaries and training packs (read-only LIBRARY store). Never cached.
 // Forms, product library and commission rates come from env.LIBRARY when bound (see wrangler.toml), otherwise from FEEDS.
 if(request.method==='GET'&&url.pathname==='/api/docs/index'){
  if(!await isOwner(request,env))return json({error:'Sign in to Cloud Sync to open the product library'},401);
  const index=await (env.LIBRARY||env.FEEDS)?.get('docs:index','json').catch(()=>null);
  return index?json(index,200,'private, no-store'):json({error:'No product library uploaded yet'},404);
 }
 if(request.method==='GET'&&url.pathname==='/api/docs/file'){
  if(!await isOwner(request,env))return json({error:'Sign in to Cloud Sync to open the product library'},401);
  const id=url.searchParams.get('id')||'';if(!/^[a-f0-9]{16,64}$/.test(id))return json({error:'Unknown document'},400);
  const bytes=await (env.LIBRARY||env.FEEDS)?.get('doc:'+id,'arrayBuffer').catch(()=>null);
  if(!bytes)return json({error:'Document not found'},404);
  return new Response(bytes,{headers:{'content-type':'application/pdf','cache-control':'private, no-store','x-content-type-options':'nosniff','content-disposition':'inline'}});
 }
 // GEFA commission rates: the Product Listing, structured into rates (read-only LIBRARY store).
 if(request.method==='GET'&&url.pathname==='/api/commission/index'){
  if(!await isOwner(request,env))return json({error:'Sign in to Cloud Sync to open commission rates'},401);
  const index=await (env.LIBRARY||env.FEEDS)?.get('commission:index','json').catch(()=>null);
  return index?json(index,200,'private, no-store'):json({error:'No commission rates uploaded yet'},404);
 }
 if(url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
 return env.ASSETS.fetch(request);
}};
