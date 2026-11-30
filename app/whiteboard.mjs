import {askConfirm} from './ui-enhance.mjs';
// Private, device-local presentation canvas. PDF bytes never leave this browser.
const $=(root,id)=>root.querySelector('#'+id);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function boardHistory(){return {strokes:[],redo:[]}}
export function commitStroke(history,stroke){if(!stroke?.points?.length)return history;return {strokes:[...history.strokes,stroke],redo:[]}}
export function undoStroke(history){if(!history.strokes.length)return history;return {strokes:history.strokes.slice(0,-1),redo:[history.strokes.at(-1),...history.redo]}}
export function redoStroke(history){if(!history.redo.length)return history;return {strokes:[...history.strokes,history.redo[0]],redo:history.redo.slice(1)}}
function drawStroke(context,stroke,width,height){
 const points=stroke.points;if(!points.length)return;context.save();context.lineCap='round';context.lineJoin='round';context.lineWidth=stroke.width*Math.min(width,height)/800;
 if(stroke.tool==='eraser')context.globalCompositeOperation='destination-out';else context.strokeStyle=stroke.color;
 const first=points[0],last=points.at(-1);context.beginPath();
 if(stroke.tool==='rect')context.rect(first.x*width,first.y*height,(last.x-first.x)*width,(last.y-first.y)*height);
 else if(stroke.tool==='ellipse'){const left=Math.min(first.x,last.x)*width,top=Math.min(first.y,last.y)*height,w=Math.abs(last.x-first.x)*width,h=Math.abs(last.y-first.y)*height;context.ellipse(left+w/2,top+h/2,Math.max(1,w/2),Math.max(1,h/2),0,0,Math.PI*2)}
 else {context.moveTo(first.x*width,first.y*height);for(const point of points.slice(1))context.lineTo(point.x*width,point.y*height);if(points.length===1)context.lineTo(first.x*width+.1,first.y*height+.1)}
 context.stroke();context.restore();
}
export function drawAnnotations(context,strokes,width,height){context.clearRect(0,0,width,height);for(const stroke of strokes)drawStroke(context,stroke,width,height)}
const download=(blob,name)=>{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)};
const fileStem=name=>String(name||'whiteboard').replace(/\.pdf$/i,'').replace(/[^a-z0-9._-]+/gi,'-').slice(0,90);

// Your own decks: put PDFs in decks/ and list them here, e.g. {file:'decks/my-deck.pdf',name:'My deck',category:'Start here',product:'Pitch'}.
// GE's official brochures and wordings come from the Library, not from here.
export const DECKS=Object.freeze([]);
let openDeck=null;  // {bytes,name,page} of the PDF on the board, kept while the app is open so a page redraw doesn't lose it
// Drawing is off until the owner picks a tool; tapping the active tool again turns it off (owner: "if not i will be drawing all over my deck").
export function pickTool(current,picked){return current===picked?null:picked}

// ── Product library (owner, 21 Nov 2026: "load all the brochure ... categorise them ... have a filter", ~800 PDFs) ──
// docs come from /api/docs/index (tools/alfred_docs.py): {id,title,top,family,product,type,internal,size,date}.
const TYPE_ORDER=['Brochure','Product summary & illustration','Premium rates','Policy contract & wording','FAQ & guide','Marketing template','Underwriting & forms','Training & product pack','Notice & launch','Other'];
// category: one of the need-based categories (Long-term care, Life protection…), or MY_DECKS for the owner's own explainers.
export const MY_DECKS='My decks';
export function filterDocs(docs,{q='',top='',family='',category='',product='',type='',hideInternal=false}={},order=[]){
 const words=String(q).toLowerCase().split(/\s+/).filter(Boolean),rank=t=>{const i=TYPE_ORDER.indexOf(t);return i<0?99:i},cat=c=>{const i=order.indexOf(c);return i<0?99:i};
 return (docs||[]).filter(d=>(!top||d.top===top)&&(!family||d.family===family)&&(!category||(category===MY_DECKS?d.mine:d.category===category))&&(!product||d.product===product)&&(!type||d.type===type)&&(!hideInternal||!d.internal)&&
  words.every(w=>`${d.title} ${d.product} ${d.family} ${d.category||''} ${d.type} ${d.top}`.toLowerCase().includes(w)))
  .sort((a,b)=>Number(!!b.mine)-Number(!!a.mine)||cat(a.category)-cat(b.category)||String(a.top).localeCompare(b.top)||String(a.product).localeCompare(b.product)||rank(a.type)-rank(b.type)||a.title.localeCompare(b.title));
}
export const docSize=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round(bytes/1024))+' KB';
// ── Zoom: drawings are stored as 0–1 positions, so they stay in place at any zoom; the page is re-rendered sharp for each zoom ──
export const ZOOMS=[0.5,0.75,1,1.5,2,3];
export function zoomStep(zoom,dir){const i=ZOOMS.indexOf(zoom),at=i<0?ZOOMS.indexOf(1):i;return ZOOMS[clamp(at+dir,0,ZOOMS.length-1)]}
// Canvas scale for a PDF page: ~1200px wide per 100% zoom, capped at 9 million pixels (iPad Safari refuses bigger canvases).
export function renderScale(width,height,zoom=1){const want=1200*zoom/width,cap=Math.sqrt(9e6/(width*height));return Math.max(0.25,Math.min(want,cap))}
let docIndex=null;  // the library list, fetched once per app session

export async function mountWhiteboard(root,vault,{getToken=null}={}){
 root.innerHTML=`<div class="section-head"><div><h2>Presentation whiteboard</h2><p>Draw with Apple Pencil, touch or mouse. Notes stay encrypted on this device.</p></div></div><section class="card wb-workspace"><div class="wb-toolbar" role="toolbar" aria-label="Whiteboard tools"><button data-tool="pen" class="secondary" aria-pressed="false">Pen</button><button data-tool="eraser" class="secondary">Eraser</button><button data-tool="line" class="secondary">Line</button><button data-tool="rect" class="secondary">Rectangle</button><button data-tool="ellipse" class="secondary">Ellipse</button><label>Color <input id="wbColor" type="color" value="#5543a6"></label><label>Width <input id="wbWidth" type="range" min="2" max="24" value="5"></label><button id="wbUndo" class="quiet">Undo</button><button id="wbRedo" class="quiet">Redo</button></div><div class="wb-toolbar"><button id="wbLibBtn" class="secondary" aria-expanded="false">📚 Library</button><label class="secondary wb-file">Open PDF <input id="wbPdf" type="file" accept="application/pdf,.pdf"></label><button id="wbBlank" class="quiet">Blank canvas</button><span id="wbPage" class="pill">Blank canvas</span><button id="wbClear" class="quiet">Clear page</button><button id="wbPng" class="secondary">Export PNG</button><button id="wbExportPdf" class="primary" disabled>Export annotated PDF</button></div><div class="wb-toolbar wb-view"><button id="wbZoomOut" class="quiet" aria-label="Zoom out">−</button><button id="wbZoomFit" class="quiet" aria-label="Fit to width">Fit · 100%</button><button id="wbZoomIn" class="quiet" aria-label="Zoom in">+</button><button id="wbFull" class="secondary">⛶ Full screen</button></div>
<div id="wbLib" class="wb-lib" hidden><div class="wb-lib-bar"><input id="wbLibQ" type="search" placeholder="Search: careshield, GLA4 wording, maid…" aria-label="Search the library"><select id="wbLibFamily" aria-label="Product"><option value="">All products</option></select><select id="wbLibType" aria-label="Type"><option value="">All types</option></select><button id="wbLibClose" class="quiet">Close</button></div><div class="wb-lib-chips" id="wbLibTop"></div><p id="wbLibCount" class="fine"></p><div id="wbLibList" class="wb-lib-list"></div></div>
<div class="wb-stage"><div class="wb-arrows" aria-hidden="false"><div class="wb-arrow-col"><button id="wbSidePrev" class="wb-arrow" aria-label="Previous page" hidden>‹</button></div><div class="wb-arrow-col right"><button id="wbSideNext" class="wb-arrow" aria-label="Next page" hidden>›</button></div></div><div class="wb-scroll"><div class="wb-surface"><canvas id="wbBase" aria-hidden="true"></canvas><canvas id="wbInk" aria-label="Draw on whiteboard"></canvas></div></div></div><p id="wbStatus" class="fine" role="status">Opening encrypted drawing…</p></section>`;
 const base=$(root,'wbBase'),ink=$(root,'wbInk'),context=ink.getContext('2d'),surface=root.querySelector('.wb-surface');
 let zoom=1,tool=null,pdf=null,pdfBytes=null,pdfName='',hash='',page=0,history=boardHistory(),active=null,writeChain=Promise.resolve();
 const draftKey=()=>hash?'whiteboard:pdf:'+hash:'whiteboard:blank';
 const status=text=>{$(root,'wbStatus').textContent=text};
 const dimensions=(width,height)=>{base.width=ink.width=width;base.height=ink.height=height;surface.style.aspectRatio=`${width} / ${height}`;drawAnnotations(context,history.strokes,width,height)};
 const redraw=(preview=null)=>drawAnnotations(context,preview?[...history.strokes,preview]:history.strokes,ink.width,ink.height);
 async function store(key,pageNumber,strokes,name){const previous=await vault.privateDraft(key);await vault.savePrivateDraft(key,{schemaVersion:1,pages:{...previous?.pages,[pageNumber]:strokes},documentName:name||null});status('Drawing saved in the encrypted vault on this device.')}
 function queueSave(){const key=draftKey(),pageNumber=page,strokes=history.strokes,name=pdfName;writeChain=writeChain.then(()=>store(key,pageNumber,strokes,name)).catch(error=>status('Could not save drawing: '+error.message))}
 async function loadPage(number){await writeChain;if(pdf){const selected=await pdf.getPage(number),viewport=selected.getViewport({scale:1}),scale=renderScale(viewport.width,viewport.height,zoom),view=selected.getViewport({scale});dimensions(Math.round(view.width),Math.round(view.height));await selected.render({canvasContext:base.getContext('2d'),viewport:view}).promise}else{dimensions(1200,800);const c=base.getContext('2d');c.fillStyle='#fffdfa';c.fillRect(0,0,base.width,base.height)}page=number;if(pdf&&openDeck)openDeck.page=number;const saved=await vault.privateDraft(draftKey());history={strokes:Array.isArray(saved?.pages?.[page])?saved.pages[page]:[],redo:[]};redraw();$(root,'wbPage').textContent=pdf?`Page ${page} of ${pdf.numPages} · ${pdfName}`:'Blank canvas';$(root,'wbSidePrev').hidden=!pdf||page<=1;$(root,'wbSideNext').hidden=!pdf||page>=pdf.numPages;$(root,'wbExportPdf').disabled=!pdf;status(pdf?'PDF opened locally. Annotations are encrypted here; reopen this PDF after refresh.':'Blank drawing stored locally and encrypted.')}
 const point=event=>{const box=ink.getBoundingClientRect();return {x:clamp((event.clientX-box.left)/box.width,0,1),y:clamp((event.clientY-box.top)/box.height,0,1)}};
 ink.onpointerdown=event=>{if(!tool||event.button!==0&&event.pointerType==='mouse')return;ink.setPointerCapture(event.pointerId);active={tool,color:$(root,'wbColor').value,width:Number($(root,'wbWidth').value),points:[point(event)]};event.preventDefault()};
 ink.onpointermove=event=>{if(!active)return;const next=point(event);if(['pen','eraser'].includes(active.tool)){if(active.points.length<5000)active.points.push(next)}else active.points=[active.points[0],next];redraw(active);event.preventDefault()};
 ink.onpointerup=event=>{if(!active)return;if(active.points.length===1)active.points.push(point(event));history=commitStroke(history,active);active=null;redraw();queueSave();event.preventDefault()};
 ink.onpointercancel=()=>{active=null;redraw()};
 const showTool=()=>{for(const item of root.querySelectorAll('[data-tool]'))item.setAttribute('aria-pressed',String(item.dataset.tool===tool));ink.style.pointerEvents=tool?'auto':'none';ink.style.touchAction=tool?'none':'auto';ink.style.cursor=tool?'crosshair':'default'};
 for(const button of root.querySelectorAll('[data-tool]'))button.onclick=()=>{tool=pickTool(tool,button.dataset.tool);showTool();status(tool?`${button.textContent} on. Tap ${button.textContent} again to stop drawing.`:'Drawing off. Touching the slide won\'t draw.')};
 showTool();
 $(root,'wbUndo').onclick=()=>{history=undoStroke(history);redraw();queueSave()};$(root,'wbRedo').onclick=()=>{history=redoStroke(history);redraw();queueSave()};
 $(root,'wbClear').onclick=async()=>{if(history.strokes.length&&await askConfirm({title:'Clear your drawing on this page?',text:"You can't undo this.",keep:'Keep drawing',go:'Clear page'})){history=boardHistory();redraw();queueSave()}};
 // Page turns show at once ("Opening page 3…") and extra taps wait their turn instead of piling up (owner: "i cannot click next").
 let turning=false;
 const turn=async delta=>{if(!pdf||turning)return;const next=page+delta;if(next<1||next>pdf.numPages)return;turning=true;$(root,'wbPage').textContent=`Opening page ${next} of ${pdf.numPages}…`;try{await loadPage(next)}catch(error){status(error.message)}finally{turning=false}};
 $(root,'wbSidePrev').onclick=()=>turn(-1);$(root,'wbSideNext').onclick=()=>turn(1);
 // ← → keys turn pages on a laptop (not while typing in the library search)
 const board=root.querySelector('.wb-workspace');  // replaced on every visit, so an old visit's listener removes itself
 const onKey=event=>{if(!board.isConnected){document.removeEventListener('keydown',onKey);return}if(/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)||event.target.isContentEditable)return;if(event.key==='ArrowRight'||event.key==='PageDown'){turn(1);event.preventDefault()}else if(event.key==='ArrowLeft'||event.key==='PageUp'){turn(-1);event.preventDefault()}};document.addEventListener('keydown',onKey);
 $(root,'wbBlank').onclick=async()=>{await writeChain;pdf=null;pdfBytes=null;pdfName='';hash='';openDeck=null;loadPage(0).catch(error=>status(error.message))};
 async function openBytes(bytes,name,startPage=1){try{await writeChain;status('Opening PDF locally…');const digest=await crypto.subtle.digest('SHA-256',bytes);hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');pdfBytes=bytes;pdfName=name;const pdfjs=await import('./vendor/pdfjs/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.mjs';pdf=await pdfjs.getDocument({data:bytes.slice(),useSystemFonts:true}).promise;openDeck={bytes,name,page:1};await loadPage(Math.min(Math.max(1,startPage),pdf.numPages))}catch(error){pdf=null;pdfBytes=null;hash='';openDeck=null;status('PDF could not be opened locally: '+error.message)}}
 $(root,'wbPdf').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name)||file.size>30_000_000){status('Choose a PDF smaller than 30 MB.');return}await openBytes(new Uint8Array(await file.arrayBuffer()),file.name)};
 // Built-in sales decks (21 Nov 2026): one tap opens the deck as pages to draw on; the same drawing comes back when the deck is reopened.
 let deckPick=0;  // the latest pick wins, even if an earlier, bigger file finishes downloading later
 async function openFrom(url,name,headers={}){const mine=++deckPick;try{status('Opening '+name+'…');const response=await fetch(url,{cache:'no-store',headers});if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||'HTTP '+response.status)}const bytes=await response.arrayBuffer();if(mine!==deckPick)return;await openBytes(new Uint8Array(bytes),name+'.pdf')}catch(error){status('Could not open '+name+': '+error.message)}}
 // Library panel: my explainers (built into the app) on top, then the GE product library (owner-only, from /api/docs).
 const lib=$(root,'wbLib'),filt={q:'',category:'',product:'',type:''};let shown=60;
 const mine=()=>DECKS.map(d=>({id:'deck:'+d.file,file:d.file,title:d.name,mine:true,top:'Life',family:'',category:d.category||'',product:d.product||'',type:'My explainer',internal:false,size:0}));
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const opt=(v,label,sel)=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(label)}</option>`;
 function drawLib(){
  const all=[...mine(),...(docIndex?.docs||[])],order=docIndex?.categories||[],inCat=all.filter(d=>!filt.category||(filt.category===MY_DECKS?d.mine:d.category===filt.category));
  const cats=order.filter(c=>all.some(d=>d.category===c)),products=[...new Set(inCat.map(d=>d.product).filter(Boolean))].sort(),types=[...new Set(all.map(d=>d.type))].sort((a,b)=>TYPE_ORDER.indexOf(a)-TYPE_ORDER.indexOf(b));
  $(root,'wbLibTop').innerHTML=['',...(DECKS.length?[MY_DECKS]:[]),...cats].map(c=>`<button type="button" class="chip${filt.category===c?' active':''}${c===MY_DECKS?' mine':''}" data-cat="${esc(c)}">${esc(c||'All')} <small>${all.filter(d=>!c||(c===MY_DECKS?d.mine:d.category===c)).length}</small></button>`).join('');
  if(!products.includes(filt.product))filt.product='';
  $(root,'wbLibFamily').innerHTML=opt('','All products',filt.product)+products.map(p=>opt(p,p,filt.product)).join('');
  $(root,'wbLibType').innerHTML=opt('','All types',filt.type)+types.map(t=>opt(t,t,filt.type)).join('');
  const rows=filterDocs(all,filt,order).slice(0,shown);let last='';
  const total=filterDocs(all,filt,order).length;
  $(root,'wbLibCount').textContent=`${total} document${total===1?'':'s'}`+(docIndex?'':getToken?' · loading the GE library…':'')+(docIndex?.error?` · GE library: ${docIndex.error}`:'');
  $(root,'wbLibList').innerHTML=rows.map(d=>{const head=d.mine?MY_DECKS:`${d.category} › ${d.product}`,h=head!==last?`<div class="wb-group">${esc(head)}</div>`:'';last=head;
   return h+`<button type="button" class="wb-doc" data-doc="${esc(d.id)}"><b>${esc(d.title)}</b><small>${esc(d.type)}${d.size?' · '+docSize(d.size):''}${d.top==='General insurance'?' · '+esc(d.family):''}</small>${d.withdrawn?`<span class="wb-internal" title="GE withdrew this plan">Withdrawn ${esc(d.withdrawn)}</span>`:d.internal?'<span class="wb-internal" title="GE internal document: not for clients">Internal</span>':''}</button>`}).join('')+(total>shown?`<button type="button" class="quiet wb-more" data-more>Show ${Math.min(60,total-shown)} more</button>`:'');
 }
 async function loadIndex(){if(docIndex||!getToken)return;try{const token=await getToken();const r=await fetch('./api/docs/index',{cache:'no-store',headers:{Authorization:'Bearer '+token}});const body=await r.json().catch(()=>({}));docIndex=r.ok?body:{docs:[],error:body.error||'HTTP '+r.status}}catch(error){docIndex={docs:[],error:error.message}}if(!lib.hidden)drawLib();if(docIndex?.error)docIndex=Object.assign({},docIndex,{retry:true})}
 const toggleLib=open=>{lib.hidden=!open;$(root,'wbLibBtn').setAttribute('aria-expanded',String(open));if(open){if(docIndex?.retry)docIndex=null;drawLib();loadIndex();$(root,'wbLibQ').focus()}};
 $(root,'wbLibBtn').onclick=()=>toggleLib(lib.hidden);$(root,'wbLibClose').onclick=()=>toggleLib(false);
 $(root,'wbLibQ').oninput=event=>{filt.q=event.target.value;shown=60;drawLib()};
 $(root,'wbLibFamily').onchange=event=>{filt.product=event.target.value;shown=60;drawLib()};
 $(root,'wbLibType').onchange=event=>{filt.type=event.target.value;shown=60;drawLib()};
 lib.onclick=async event=>{const cat=event.target.closest('[data-cat]');if(cat){filt.category=cat.dataset.cat;filt.product='';shown=60;drawLib();return}if(event.target.closest('[data-more]')){shown+=60;drawLib();return}
  const pick=event.target.closest('[data-doc]');if(!pick)return;const id=pick.dataset.doc;toggleLib(false);
  if(id.startsWith('deck:')){const d=DECKS.find(x=>'deck:'+x.file===id);if(d)await openFrom(d.file,d.name);return}
  const doc=docIndex?.docs?.find(x=>x.id===id);if(!doc)return;try{const token=await getToken();await openFrom('./api/docs/file?id='+encodeURIComponent(id),doc.title,{Authorization:'Bearer '+token})}catch(error){status('Could not open '+doc.title+': '+error.message)}};
 // Zoom and full screen (owner: "the official pdf is very hard to read because it is in portrait")
 const showZoom=()=>{surface.style.width=(zoom*100)+'%';$(root,'wbZoomFit').textContent=zoom===1?'Fit · 100%':`Fit · ${Math.round(zoom*100)}%`;$(root,'wbZoomOut').disabled=zoom===ZOOMS[0];$(root,'wbZoomIn').disabled=zoom===ZOOMS.at(-1)};
 const setZoom=async next=>{if(next===zoom)return;zoom=next;showZoom();if(pdf&&!turning){turning=true;try{await loadPage(page)}finally{turning=false}}};
 $(root,'wbZoomIn').onclick=()=>setZoom(zoomStep(zoom,1));$(root,'wbZoomOut').onclick=()=>setZoom(zoomStep(zoom,-1));$(root,'wbZoomFit').onclick=()=>setZoom(1);
 const workspace=root.querySelector('.wb-workspace');
 const setFull=on=>{workspace.classList.toggle('wb-full',on);document.body.classList.toggle('wb-fullscreen',on);$(root,'wbFull').textContent=on?'✕ Exit full screen':'⛶ Full screen';
  try{if(on&&!document.fullscreenElement)(workspace.requestFullscreen||workspace.webkitRequestFullscreen)?.call(workspace)?.catch?.(()=>{});else if(!on&&document.fullscreenElement)document.exitFullscreen?.().catch?.(()=>{})}catch{}};
 $(root,'wbFull').onclick=()=>setFull(!workspace.classList.contains('wb-full'));
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&workspace.isConnected&&workspace.classList.contains('wb-full'))setFull(false)});
 showZoom();
 $(root,'wbPng').onclick=()=>{const out=document.createElement('canvas');out.width=ink.width;out.height=ink.height;const c=out.getContext('2d');c.drawImage(base,0,0);c.drawImage(ink,0,0);out.toBlob(blob=>blob&&download(blob,fileStem(pdfName||'whiteboard')+'-page-'+page+'.png'),'image/png')};
 $(root,'wbExportPdf').onclick=async()=>{if(!pdfBytes)return;try{status('Preparing annotated PDF on this device…');queueSave();await writeChain;const {PDFDocument}=await import('./vendor/pdf-lib/pdf-lib.esm.js'),output=await PDFDocument.load(pdfBytes),pages=output.getPages(),saved=await vault.privateDraft(draftKey());for(let n=1;n<=pages.length;n++){const strokes=saved?.pages?.[n];if(!strokes?.length)continue;const pageObject=pages[n-1],canvas=document.createElement('canvas');canvas.width=Math.round(pageObject.getWidth()*2);canvas.height=Math.round(pageObject.getHeight()*2);drawAnnotations(canvas.getContext('2d'),strokes,canvas.width,canvas.height);const image=await output.embedPng(canvas.toDataURL('image/png'));pageObject.drawImage(image,{x:0,y:0,width:pageObject.getWidth(),height:pageObject.getHeight()})}download(new Blob([await output.save()],{type:'application/pdf'}),fileStem(pdfName)+'-annotated.pdf');status('Annotated PDF exported. Original PDF remains unchanged.')}catch(error){status('Annotated PDF export failed: '+error.message)}};
 // The app can redraw this page (e.g. after a sync): reopen the PDF that was open, on the same page, instead of a blank canvas.
 if(openDeck)await openBytes(openDeck.bytes,openDeck.name,openDeck.page);else await loadPage(0);
}
