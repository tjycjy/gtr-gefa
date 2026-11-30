// Minimal static server for the app/ folder on loopback only. No dependencies.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize,resolve} from 'node:path';
const ROOT=resolve(process.env.ALFRED_ROOT||resolve(import.meta.dirname,'../app')),PORT=Number(process.env.ALFRED_ACCEPT_PORT||51290);
const TYPES={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
createServer(async(req,res)=>{
 const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^([/\\])+/,'')||'index.html';
 const file=join(ROOT,path.endsWith('/')?path+'index.html':path);
 if(!file.startsWith(ROOT)||/\.test\.mjs$|\.sql/.test(file)){res.writeHead(404).end();return}
 try{const body=await readFile(file);res.writeHead(200,{'content-type':TYPES[extname(file)]||'application/octet-stream','cache-control':'no-cache'}).end(body)}
 catch{res.writeHead(404).end()}
}).listen(PORT,'127.0.0.1',()=>console.log(`alfred acceptance server http://127.0.0.1:${PORT}/`));
