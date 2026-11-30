import test from 'node:test';
import assert from 'node:assert/strict';
import {exportRecords,markdownNames,importPlan,zipFiles,unzipFiles,readExport,EXPORT_FORMAT,DATA_FILE} from './client-export.mjs';

const records=[
 {id:'p1',kind:'client',name:'TEST / SYNTHETIC Amy',stage:'CLIENT'},
 {id:'p2',kind:'lead',name:'TEST / SYNTHETIC Ben',stage:'NEW_LEAD'},
 {id:'m1',kind:'meeting',clientId:'p1',startsAt:'2026-12-01T09:00',status:'Planned'},
 {id:'t1',kind:'task',clientId:'p2',title:'Call Ben',dueDate:'2026-12-02',status:'OPEN'},
 {id:'ai',kind:'form',category:'ai_settings',apiKey:'secret-key'},
 {id:'t2',kind:'task',clientId:null,title:'Own errand',dueDate:'2026-12-03',status:'OPEN'},
];

test('export takes people and their linked records, never settings',()=>{
 const ids=exportRecords(records).map(r=>r.id);
 assert.deepEqual(ids.sort(),['m1','p1','p2','t1']);
 assert.ok(!JSON.stringify(exportRecords(records)).includes('secret-key'));
});

test('markdown files are named after the client, repeats numbered',()=>{
 assert.deepEqual(markdownNames([{name:'TEST / SYNTHETIC Amy'},{name:'Amy Tan'},{name:'amy tan'}]),['TEST _ SYNTHETIC Amy.md','Amy Tan.md','amy tan (2).md']);
});

test('import adds new clients and skips existing ones with their records',()=>{
 const payload={format:EXPORT_FORMAT,records:exportRecords(records)};
 const plan=importPlan(payload,[{id:'p1',kind:'client',name:'Amy'}]);
 assert.deepEqual(plan.add.map(r=>r.id).sort(),['p2','t1']);
 assert.deepEqual(plan.skipped.map(r=>r.id).sort(),['m1','p1']);
 assert.equal(plan.newPeople,1);assert.equal(plan.skippedPeople,1);
 assert.throws(()=>importPlan({records:[]},[]),/not an G.T.R. client export/);
});

test('zip round trip keeps names and content, and the data file can be read back',async()=>{
 const data=JSON.stringify({format:EXPORT_FORMAT,records:exportRecords(records)});
 const zip=zipFiles([{name:'Clients/Amy Tan.md',content:'# Amy Tan\nTé ✓'},{name:'Clients/'+DATA_FILE,content:data}]);
 const files=await unzipFiles(await zip.arrayBuffer());
 assert.equal(new TextDecoder().decode(files['Clients/Amy Tan.md']),'# Amy Tan\nTé ✓');
 const back=await readExport(new File([zip],'Clients.zip'));
 assert.equal(back.records.length,4);
});
