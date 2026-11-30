// Export every client as one zip (a readable .md per client + one data file) and import it back, skipping clients already here.
// Only people and the records linked to them leave the app: settings (AI key, commission setup, sync state) never do.
import {validateRecord} from './core.mjs';

export const EXPORT_FORMAT='ALFRED-CLIENTS-V1',DATA_FILE='alfred-import-data.json';
const PEOPLE=['lead','client'];

// People plus every record that points at one of them through clientId (meetings, plans, production cases, tasks).
export function exportRecords(records){
 const people=records.filter(row=>PEOPLE.includes(row.kind)),ids=new Set(people.map(row=>row.id));
 return [...people,...records.filter(row=>!PEOPLE.includes(row.kind)&&ids.has(row.clientId))];
}

export const safeName=name=>String(name||'Client').replace(/[\\/:*?"<>|]/g,'_').trim()||'Client';

// One file name per person; repeated names get " (2)", " (3)".
export function markdownNames(people){
 const seen=new Map();
 return people.map(person=>{const base=safeName(person.name),n=(seen.get(base.toLowerCase())||0)+1;seen.set(base.toLowerCase(),n);return n>1?`${base} (${n}).md`:`${base}.md`});
}

// Which imported records are new. A record is skipped when its id is already in G.T.R.; records for a skipped
// person are skipped with it, so nothing ends up pointing at the wrong client.
export function importPlan(payload,existingRecords){
 if(payload?.format!==EXPORT_FORMAT||!Array.isArray(payload.records))throw Error('This is not an G.T.R. client export');
 const have=new Set(existingRecords.map(row=>row.id)),add=[],skipped=[],invalid=[];
 const people=payload.records.filter(row=>PEOPLE.includes(row?.kind)),skippedPeople=new Set(people.filter(row=>have.has(row.id)).map(row=>row.id));
 for(const row of payload.records){
  if(have.has(row?.id)||skippedPeople.has(row?.clientId)){skipped.push(row);continue}
  try{add.push(validateRecord(row))}catch{invalid.push(row)}
 }
 return {add,skipped,invalid,newPeople:add.filter(row=>PEOPLE.includes(row.kind)).length,skippedPeople:skippedPeople.size};
}

// ---- Minimal zip (stored, no compression): readable by the iPad Files app, Windows and macOS. ----
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=bytes=>{let c=0xFFFFFFFF;for(const b of bytes)c=CRC[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};

export function zipFiles(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 for(const {name,content} of files){
  const nameBytes=enc.encode(name),data=typeof content==='string'?enc.encode(content):content,crc=crc32(data);
  const local=new DataView(new ArrayBuffer(30));
  local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);local.setUint16(6,0x0800,true);// UTF-8 names
  local.setUint32(14,crc,true);local.setUint32(18,data.length,true);local.setUint32(22,data.length,true);local.setUint16(26,nameBytes.length,true);
  parts.push(new Uint8Array(local.buffer),nameBytes,data);
  const entry=new DataView(new ArrayBuffer(46));
  entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);entry.setUint16(6,20,true);entry.setUint16(8,0x0800,true);
  entry.setUint32(16,crc,true);entry.setUint32(20,data.length,true);entry.setUint32(24,data.length,true);entry.setUint16(28,nameBytes.length,true);entry.setUint32(42,offset,true);
  central.push(new Uint8Array(entry.buffer),nameBytes);
  offset+=30+nameBytes.length+data.length;
 }
 const size=central.reduce((sum,part)=>sum+part.length,0),end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
 return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:'application/zip'});
}

// Reads the zip's file list; handles stored files and, if the zip was re-packed by another app, deflated ones.
export async function unzipFiles(buffer){
 const view=new DataView(buffer),bytes=new Uint8Array(buffer),dec=new TextDecoder();
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break}
 if(end<0)throw Error('This file is not a zip');
 const count=view.getUint16(end+10,true),out={};let p=view.getUint32(end+16,true);
 for(let n=0;n<count;n++){
  const method=view.getUint16(p+10,true),size=view.getUint32(p+20,true),nameLength=view.getUint16(p+28,true),extra=view.getUint16(p+30,true),comment=view.getUint16(p+32,true),at=view.getUint32(p+42,true);
  const name=dec.decode(bytes.subarray(p+46,p+46+nameLength)),start=at+30+view.getUint16(at+26,true)+view.getUint16(at+28,true),raw=bytes.subarray(start,start+size);
  if(method===0)out[name]=raw;
  else if(method===8)out[name]=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  p+=46+nameLength+extra+comment;
 }
 return out;
}

// The data file inside an export zip, or a bare data file chosen on its own.
export async function readExport(file){
 if(/\.json$/i.test(file.name))return JSON.parse(await file.text());
 const files=await unzipFiles(await file.arrayBuffer()),key=Object.keys(files).find(name=>name.split('/').pop()===DATA_FILE);
 if(!key)throw Error(`No ${DATA_FILE} in this zip`);
 return JSON.parse(new TextDecoder().decode(files[key]));
}
