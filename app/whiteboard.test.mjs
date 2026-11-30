import test from 'node:test';
import assert from 'node:assert/strict';
import {boardHistory,commitStroke,undoStroke,redoStroke} from './whiteboard.mjs';

test('strokes undo and redo without losing their original order',()=>{
 const a={tool:'pen',points:[{x:.1,y:.2}]},b={tool:'rect',points:[{x:.2,y:.3},{x:.8,y:.9}]};
 let history=commitStroke(commitStroke(boardHistory(),a),b);
 history=undoStroke(history);assert.deepEqual(history.strokes,[a]);
 history=redoStroke(history);assert.deepEqual(history.strokes,[a,b]);
});
test('a new edit clears redo and leaves existing strokes intact',()=>{
 const a={points:[{x:0,y:0}]},b={points:[{x:1,y:1}]},c={points:[{x:.5,y:.5}]};
 const history=commitStroke(undoStroke(commitStroke(commitStroke(boardHistory(),a),b)),c);
 assert.deepEqual(history.strokes,[a,c]);assert.deepEqual(history.redo,[]);
});

test('every listed deck file exists in decks/',async()=>{
 const {DECKS}=await import('./whiteboard.mjs');const {existsSync}=await import('node:fs');
 const here=new URL('.',import.meta.url).pathname;
 for(const d of DECKS){assert.ok(existsSync(here+d.file),d.file+' missing');assert.ok(d.file.startsWith('decks/')&&d.file.endsWith('.pdf'))}
});

test('drawing starts off; tapping the active tool again turns it off',async()=>{
 const {pickTool}=await import('./whiteboard.mjs');
 assert.equal(pickTool(null,'pen'),'pen');
 assert.equal(pickTool('pen','pen'),null);
 assert.equal(pickTool('pen','eraser'),'eraser');
});

test('library filter: words, category, type, hide internal; brochures first within a product',async()=>{
 const {filterDocs,docSize}=await import('./whiteboard.mjs');
 const docs=[
  {id:'1',title:'Training Slides - GREAT CareShield Supreme',top:'Life',family:'Health Protection',product:'GREAT CareShield',type:'Training & product pack',internal:true},
  {id:'2',title:'GREAT CareShield English Brochure',top:'Life',family:'Health Protection',product:'GREAT CareShield',type:'Brochure',internal:false},
  {id:'3',title:'Maid Insurance Brochure',top:'General insurance',family:'GEG - Can sell now',product:'GREAT Maid Protect',type:'Brochure',internal:false}];
 assert.deepEqual(filterDocs(docs,{q:'careshield'}).map(d=>d.id),['2','1']);
 assert.deepEqual(filterDocs(docs,{q:'careshield',hideInternal:true}).map(d=>d.id),['2']);
 assert.deepEqual(filterDocs(docs,{type:'Brochure'}).map(d=>d.id),['3','2']);
 assert.deepEqual(filterDocs(docs,{top:'General insurance'}).map(d=>d.id),['3']);
 assert.deepEqual(filterDocs(docs,{q:'maid brochure'}).map(d=>d.id),['3']);
 assert.equal(filterDocs(docs,{q:'nothing here'}).length,0);
 assert.equal(docSize(1391448),'1.3 MB');assert.equal(docSize(2048),'2 KB');
});

test('zoom steps stop at the ends, and big pages never exceed the iPad canvas limit',async()=>{
 const {zoomStep,renderScale}=await import('./whiteboard.mjs');
 assert.equal(zoomStep(1,1),1.5);assert.equal(zoomStep(3,1),3);assert.equal(zoomStep(0.5,-1),0.5);assert.equal(zoomStep(1.5,-1),1);
 const a4=[595.276,841.89];
 assert.ok(Math.abs(renderScale(...a4,1)-1200/595.276)<1e-9);
 const s=renderScale(...a4,3);assert.ok(a4[0]*s*a4[1]*s<=9e6+1,'capped');
});

test('library groups by need-based category; my explainers come first and have their own chip',async()=>{
 const {filterDocs,MY_DECKS}=await import('./whiteboard.mjs');
 const order=['Long-term care & disability','Life protection','GI · Maid'];
 const docs=[
  {id:'a',title:'GREAT Term 2 Brochure',top:'Life',product:'GREAT Term 2',category:'Life protection',type:'Brochure'},
  {id:'b',title:'GREAT CareShield English Brochure',top:'Life',product:'GREAT CareShield',category:'Long-term care & disability',type:'Brochure'},
  {id:'c',title:'Sample Product Summary for GREAT CareShield',top:'Life',product:'GREAT CareShield',category:'Long-term care & disability',type:'Product summary & illustration'},
  {id:'m',title:'CareShield · My explainer',mine:true,top:'Life',product:'GREAT CareShield',category:'Long-term care & disability',type:'My explainer'}];
 assert.deepEqual(filterDocs(docs,{},order).map(d=>d.id),['m','b','c','a']);
 assert.deepEqual(filterDocs(docs,{category:'Life protection'},order).map(d=>d.id),['a']);
 assert.deepEqual(filterDocs(docs,{category:MY_DECKS},order).map(d=>d.id),['m']);
 assert.deepEqual(filterDocs(docs,{category:'Long-term care & disability',type:'Product summary & illustration'},order).map(d=>d.id),['c']);
 assert.deepEqual(filterDocs(docs,{q:'long-term'},order).map(d=>d.id),['m','b','c']);
});
