import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedQuote,isHospitalCash} from './published-rates.mjs';
import {policySplit} from './medisave.mjs';

test('GREAT Hospital Cash matches Great Eastern\'s own figure and the SupremeHealth discount table',()=>{
 const q=publishedQuote({productName:'GREAT Hospital Cash',anb:33});
 assert.deepEqual(q.options.map(o=>[o.label,o.annual]),[['Plan A',256.15],['Plan B',436],['Plan C',817.5],['Plan D',1178.56]]);  // GE: "S$256.15 per year" at 31–35
 assert.deepEqual(publishedQuote({productName:'GREAT Hospital Cash Plan B',anb:3,hasShield:true}).options,[{label:'Plan B',annual:392.4}]);  // PIP 388.80 at 8% GST
 assert.deepEqual(publishedQuote({productName:'GREAT Hospital Cash',anb:10}).options.map(o=>o.label),['Plan A','Plan B']);
 assert.equal(publishedQuote({productName:'GREAT Hospital Cash',anb:80}).options.length,0);
 assert.equal(publishedQuote({productName:'GREAT Hospital Cash'}),null);
});
test('GREAT Protector Active plans are flat; riders are named in the note',()=>{
 assert.deepEqual(publishedQuote({productName:'GREAT Protector Active',anb:40}).options.map(o=>o.annual),[325.99,529.72,865.89]);
 const elite=publishedQuote({productName:'Great Protector Active Elite'});
 assert.deepEqual(elite.options,[{label:'Elite',annual:865.89}]);assert.match(elite.notes[0],/S\$127\.53/);
 assert.equal(publishedQuote({productName:'GREAT Protector Active Lifestyle Rider'}),null);
 assert.equal(publishedQuote({productName:'GREAT Life Advantage 4',anb:30}),null);
});
test('a hospital cash plan is paid in cash, never MediSave',()=>{
 assert.ok(isHospitalCash('GREAT Hospital Cash'));
 assert.deepEqual(policySplit({category:'hospital',productName:'GREAT Hospital Cash'},256.15,{person:{birthday:'1993-01-01'},asOf:'2026-10-28'}),{medisave:0,cash:256.15,basis:null});
});
