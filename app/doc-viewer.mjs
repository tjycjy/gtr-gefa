// Shows a report or PDF inside the app with Back, Print and Share, so the iPad home-screen app never opens a window it cannot leave.
import {IPAD_APP,savePdfFromButton,shareFile,pdfName} from './pdf-export.mjs';
export function openDocument({html,blob,name='document',title='Document',autoPrint=false}){
 const dialog=document.createElement('dialog');dialog.className='doc-viewer';
 dialog.innerHTML=`<div class="doc-viewer-bar"><button type="button" class="secondary small" data-close>← Back</button><strong></strong><button type="button" class="quiet small" data-share>${blob?'Share / Save':'Save PDF'}</button>${IPAD_APP?'':'<button type="button" class="quiet small" data-print>Print</button>'}</div><iframe></iframe>`;
 dialog.querySelector('strong').textContent=title;
 const frame=dialog.querySelector('iframe');frame.title=title;
 const url=blob?URL.createObjectURL(blob):null;
 if(blob)frame.src=url;else{frame.setAttribute('sandbox','allow-same-origin allow-modals');frame.srcdoc=html}
 const print=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{window.print()}};
 if(autoPrint&&!IPAD_APP)frame.addEventListener('load',()=>setTimeout(print,300),{once:true});
 dialog.querySelector('[data-print]')?.addEventListener('click',print);
 const share=dialog.querySelector('[data-share]');
 share.onclick=()=>blob?shareFile(new File([blob],pdfName(name),{type:'application/pdf'})):savePdfFromButton(share,html,name);
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();if(url)URL.revokeObjectURL(url)});
 document.body.append(dialog);dialog.showModal();
 return dialog;
}
