// Builds dist/ (what goes online) from app/, leaving out the unit tests. Run: node build.mjs
import {cpSync,rmSync,writeFileSync} from 'node:fs';

rmSync('dist',{recursive:true,force:true});
cpSync('app','dist',{recursive:true,filter:src=>!src.endsWith('.test.mjs')});
// Only /api/* runs the server code; everything else is served as plain files (keeps Cloudflare's free limit untouched).
writeFileSync('dist/_routes.json',JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
console.log('dist/ ready');
