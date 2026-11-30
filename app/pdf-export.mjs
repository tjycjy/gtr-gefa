// Turns a report into a real PDF file and opens the share menu, because the iPad home-screen app ignores print().
export const IPAD_APP=typeof navigator!=='undefined'&&navigator.standalone===true;
const load=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>fail(Error('Could not load the PDF maker'));document.head.append(s)});
let ready=null;
const libs=()=>ready??=Promise.all([window.html2canvas||load('./vendor/html2canvas/html2canvas.min.js'),window.jspdf||load('./vendor/jspdf/jspdf.umd.min.js')]).catch(error=>{ready=null;throw error});
// A4 is 595×842 pt; a 36 pt (about 13 mm) margin on every side keeps content inside the printer's safe area.
const A4W=595.28,A4H=841.89,MARGIN=36,WIDTH=800,PAGE=Math.floor(WIDTH*(A4H-2*MARGIN)/(A4W-2*MARGIN)),FONT='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
export const pdfName=name=>String(name||'report').replace(/[\\/:*?"<>|]/g,'_').replace(/\.pdf$/i,'')+'.pdf';

// Waits for a step, but never forever: optional steps (fonts) carry on after the limit, required ones fail with the step's name.
const limit=(promise,ms,step,optional=false)=>Promise.race([promise,new Promise((done,fail)=>setTimeout(()=>optional?done():fail(Error('PDF stuck at '+step)),ms))]);

// Where each page ends: as low as possible without slicing through a box, row or line smaller than about half a page.
// Bigger boxes (a long table card) may break, but only between their rows. Falls back to a hard cut if nothing fits.
export function pageCuts(doc,total,page=PAGE){
 const boxes=[];
 for(const el of doc.body.querySelectorAll('*')){const r=el.getBoundingClientRect();if(r.height>0&&r.height<page*0.6)boxes.push([r.top,r.bottom])}
 const clear=y=>!boxes.some(([top,bottom])=>top<y-0.5&&bottom>y+0.5);
 const edges=[...new Set(boxes.flat().map(Math.ceil))].sort((a,b)=>b-a),cuts=[0];
 while(total-cuts.at(-1)>page){
  const start=cuts.at(-1),end=start+page;
  cuts.push(edges.find(y=>y<=end&&y>start+page*0.4&&clear(y))??end);
 }
 cuts.push(total);return cuts;
}

// Lays the report out at A4 width in a hidden frame and draws it one page at a time (iPad limits canvas size).
export async function htmlToPdf(html,name,progress=()=>{}){
 await limit(libs(),20000,'loading');
 const frame=document.createElement('iframe');frame.setAttribute('aria-hidden','true');
 frame.style.cssText=`position:fixed;left:-10000px;top:0;width:${WIDTH}px;height:${PAGE}px;border:0`;
 try{
  // Give the frame its report before it joins the page: Safari fires a "loaded" for the blank page first otherwise.
  await limit(new Promise(done=>{frame.onload=done;frame.srcdoc=html;document.body.append(frame)}),10000,'opening');
  const doc=frame.contentDocument,root=doc.documentElement;
  // Lay out in the same font the drawing uses (the app's), or words overlap and run together.
  const font=doc.createElement('link');font.rel='stylesheet';font.href=FONT;
  await limit(new Promise(done=>{font.onload=font.onerror=done;doc.head.append(font)}),4000,'font',true);
  await limit(Promise.all([400,500,600,700,800].map(w=>doc.fonts?.load(`${w} 16px "Plus Jakarta Sans"`))).catch(()=>{}),4000,'font',true);
  const total=Math.max(root.scrollHeight,doc.body?.scrollHeight||0),cuts=pageCuts(doc,total);
  const pdf=new window.jspdf.jsPDF({unit:'pt',format:'a4'}),cw=A4W-2*MARGIN;
  for(let i=0;i<cuts.length-1;i++){
   progress(i+1,cuts.length-1);
   const y=cuts[i],height=cuts[i+1]-y,canvas=await limit(window.html2canvas(root,{x:0,y,width:WIDTH,height,windowWidth:WIDTH,windowHeight:total,scale:2,backgroundColor:'#ffffff',logging:false,imageTimeout:5000}),30000,`page ${i+1}`);
   if(i)pdf.addPage();
   pdf.addImage(canvas.toDataURL('image/jpeg',0.92),'JPEG',MARGIN,MARGIN,cw,cw*height/WIDTH);
   canvas.width=canvas.height=0;// free the iPad's canvas memory before the next page
  }
  return new File([pdf.output('blob')],pdfName(name),{type:'application/pdf'});
 }finally{frame.remove()}
}

// A stand-alone copy of part of the live page (with the page's styles), for reports printed straight from a screen.
export const sectionHtml=(el,hideCss='')=>`<!doctype html><html><head>${[...document.querySelectorAll('link[rel=stylesheet],style')].map(n=>n.outerHTML).join('')}<style>body{background:#fff;margin:0;padding:24px}${hideCss}</style></head><body>${el.outerHTML}</body></html>`;

// Opens the share menu (Save to Files, Print, WhatsApp…) or downloads where sharing files is not available.
export async function shareFile(file){
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:file.name});return 'shared'}catch(error){if(error.name==='AbortError')return 'cancelled';if(error.name!=='NotAllowedError')throw error;return 'needs-tap'}}
 const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return 'downloaded';
}

// Wires one button: makes the PDF, shares it, and if the iPad says the tap expired, asks for one more tap.
export async function savePdfFromButton(button,html,name){
 const label=button.textContent;button.disabled=true;button.textContent='Making PDF…';
 try{
  const file=await htmlToPdf(html,name,(n,of)=>{button.textContent=`Making PDF… page ${n} of ${of}`});button.disabled=false;
  if(await shareFile(file)==='needs-tap'){button.textContent='PDF ready · tap to share';button.addEventListener('click',async event=>{event.stopImmediatePropagation();button.textContent=label;await shareFile(file)},{once:true,capture:true});return}
  button.textContent=label;
 }catch(error){button.disabled=false;button.textContent=`Could not make PDF (${error.message}) · try again`;setTimeout(()=>{button.textContent=label},10000);console.error(error)}
}
