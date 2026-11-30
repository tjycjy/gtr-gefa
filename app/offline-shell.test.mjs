import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('V2 offline shell precaches every direct application import',()=>{
 const app=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
 const worker=readFileSync(new URL('./sw.js',import.meta.url),'utf8');
 for(const module of [...app.matchAll(/from '\.\/([^']+\.mjs)'/g)].map(match=>match[1])){
  assert.ok(worker.includes(`'./${module}'`),`${module} missing from offline precache`);
 }
});
test('online shell revalidates assets before using offline copies',()=>{
 const worker=readFileSync(new URL('./sw.js',import.meta.url),'utf8');
 assert.match(worker,/fetch\(request,\{cache:'no-cache'\}\)/);
 assert.match(worker,/caches\.match\(request\)/);
});
