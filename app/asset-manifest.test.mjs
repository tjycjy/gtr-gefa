import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const read=name=>readFileSync(join(here,name),'utf8');
// Every module reachable from app.mjs must be precached offline (sw.js ASSETS), and every listed file must exist.
function reachable(entry){const seen=new Set(),stack=[entry];while(stack.length){const f=stack.pop();if(seen.has(f))continue;seen.add(f);for(const m of read(f).matchAll(/(?:import|from)\s*['"]\.\/([\w.-]+\.mjs)['"]/g))stack.push(m[1])}return seen}
test('every reachable module and stylesheet is in the service worker, and every listed file exists',()=>{
 const sw=read('sw.js'),styles=[...read('index.html').matchAll(/href="\.\/([\w.-]+\.css)"/g)].map(m=>m[1]);
 for(const name of [...reachable('app.mjs'),...styles])assert.ok(sw.includes(`'./${name}'`),`${name} missing from sw.js ASSETS`);
 const listed=[...sw.match(/ASSETS=\[([^\]]*)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map(m=>m[1]).filter(Boolean);
 for(const name of listed)assert.ok(existsSync(join(here,name)),`sw.js lists ${name}, which does not exist`);
});
