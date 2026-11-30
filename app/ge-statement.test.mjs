import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGeStatement,pdfRows,geStatementRecord,geScorecard,gelacType} from './ge-statement.mjs';
import {geReconciliationSnapshot} from './ge-reconciliation.mjs';

// TEST / SYNTHETIC statement shaped like a GE detailed commission statement. Policy numbers are made up.
const S='SGD';
const statement=({life='1,226.00',rider='12.00',ah='60.00',fees='-48.00',bonus='500.00',total='1,750.00',bf='0.00',pays=[['25-SEP-26','1,700.00'],['12-OCT-26','50.00']],balance='0.00',extraLife=[],extraSummary=[]}={})=>[
 ['MB0000','9999999','GELS','TAGT'],
 ["REPRESENTATIVE'S DETAILED COMMISSION STATEMENT SEP-2026"],
 ['Summary of Payments'],
 ['Brought forward from period ended: AUG-2026',S,bf],
 ['Life Commission',S,life],['Accident & Hospital Rider Commission',S,rider],['Standalone Accident & Health Commission',S,ah],
 ['Retention Bonus',S,'0.00'],...extraSummary,['Miscellaneous Items',S,fees],['Miscellaneous Taxable',S,bonus],['Total',S,total],
 ['Summary of Balanced Scorecard Adjustments'],['Life Commission',S,'0.00'],['Total','0.00'],
 ...pays.map(([d,a])=>[`Amount Payable On ${d}`,'GIRO',a]),
 ['Page 1 of 3'],
 ['STATEMENT FOR PERIOD ENDED: SEP-2026'],
 ['Brought forward from period ended: AUG-2026',bf],
 ['Life Commission'],
 ['Single Premium Commission','23/09/26','22/09/26','SEP-2026','0200000001','10162-FS','20,000.00','0.5000','100.00'],
 ['First Year Commission On','04/09/26','03/09/26','SEP-2026','0200000002','10040-FA','2,000.00','48.0000','960.00'],
 ['04/09/26','03/09/26','SEP-2026','0200000003','T9999','300.00','22.0000','66.00'],
 ['26/09/26','25/09/26','SEP-2026','0200000004','10040-FA','125.00','40.0000','50.00'],
 ['26/09/26','25/09/26','SEP-2026','0200000004','10040-FA','125.00','40.0000','50.00'],
 ...extraLife,
 ['New Business'],['Net total',life,'0.00'],
 ['Great Eastern Financial Advisers Private Limited','1 Pickering Street #01-01 Great Eastern'],['Tel (65) 6248 2121 Fax (65) 6327 3073'],['IAC NO : 9999999'],
 ['Accident & Hospital Rider Commission'],
 ['Accident Rider First Year','26/09/26','25/09/26','SEP-2026','0200000004','A1000','20.00','30.0000','6.00'],
 ['26/09/26','25/09/26','SEP-2026','0200000004','A1000','20.00','30.0000','6.00'],
 ['Standalone Accident & Health'],['Commission'],
 ['Accident First Year','28/09/26','21/06/26 SEP-2026','0200000005','M48A1','100.00','20.0000','20.00'],
 ['Health First Year','04/09/26','03/09/26','SEP-2026','0200000006','M401G1','200.00','20.0000','40.00'],
 ['Net total',ah,'0.00'],
 ['Miscellaneous Items'],['OCBC_IPP','31/08/26','10001','Ocbc_Ipp Mdr For',fees,fees],['Ipp For July 2026'],['Net total',fees],
 ['Miscellaneous Taxable'],['RECRTM','19/09/26','10002','Recrtm Startup',bonus,bonus],['Net total',bonus],
 ['LESS : Retained Amount','0.00'],
 ...pays.map(([d,a],i)=>[`Amount Payable On ${d}`,String(80000000+i),'GIRO',a]),
 ['Balance for period ended: SEP-2026',balance],
];

test('reads every section and matches GE totals',()=>{
 const p=parseGeStatement(statement());
 assert.equal(p.ok,true,p.problems.join('\n'));
 assert.equal(p.period,'2026-09');
 assert.equal(p.periodEnd,'2026-09-30');
 assert.deepEqual(p.commission,{life:1226,rider:12,ah:60,total:1298});
 assert.equal(p.singlePremiumFyc,100);
 assert.equal(p.fyc,1198,'FYC excludes single premium, like the GE app Field Force figure');
 assert.equal(p.dragonFyc,1298);
 assert.equal(p.bonusTotal,500);
 assert.equal(p.feesTotal,-48);
 assert.equal(p.fees[0].description,'Ocbc_Ipp Mdr For Ipp For July 2026');
 assert.deepEqual(p.payments,[{date:'2026-09-25',amount:1700},{date:'2026-10-12',amount:50}],'payments printed twice are counted once');
 assert.equal(p.lines.length,9);
 assert.equal(p.pairedLines,2,'first two monthly premiums are kept and labelled');
 assert.equal(p.lines[3].label,'First Year Commission On','continuation lines inherit their label');
 assert.equal(p.lines[7].issueDate,'2026-06-21');
 assert.deepEqual(p.production,{life:2550,ah:340,single:20000});
});

test('GELAC credits use the factor table and known plan types',()=>{
 const p=parseGeStatement(statement());
 // SP ILP 100×1, GLA4 ILP (960+50+50)×1.75, unknown regular plan 66×1.5, A&H (12+60)×2.25
 assert.deepEqual(p.gelac.byType,{sp_ilp:100,regular_ilp:1855,regular_non_ilp:99,ah:162});
 assert.equal(p.gelac.total,2216);
 assert.equal(gelacType({section:'life',single:true,plan:'X'}),'sp_non_ilp');
 assert.equal(gelacType({section:'rider',plan:'A1000'}),'ah');
});

test('anything that does not add up blocks the save',()=>{
 const wrong=parseGeStatement(statement({total:'1,760.00'}));
 assert.equal(wrong.ok,false);
 assert.match(wrong.problems.join(' '),/Statement total/);
 assert.throws(()=>geStatementRecord(wrong,null),/do not match/);
 const unknown=parseGeStatement(statement({extraSummary:[['Overriding Commission',S,'30.00']],total:'1,780.00'}));
 assert.equal(unknown.ok,false);
 assert.match(unknown.problems.join(' '),/Not handled yet: Overriding Commission/);
 const odd=parseGeStatement(statement({extraLife:[['Something unexpected','99.99']]}));
 assert.match(odd.problems.join(' '),/Line not understood/);
 assert.throws(()=>parseGeStatement([['Some other PDF']]),/not a GE/);
});

test('brought-forward balance is timing only and is never counted as commission',()=>{
 const p=parseGeStatement(statement({bf:'5.13',total:'1,755.13',pays:[['25-SEP-26','1,755.13']]}));
 assert.equal(p.ok,true,p.problems.join('\n'));
 assert.equal(p.commission.total,1298);
 assert.equal(p.broughtForward,5.13);
});

test('vault record feeds the existing reconciliation and the GE scorecard',()=>{
 const p=parseGeStatement(statement());
 const row=geStatementRecord(p,null,'Sep26.pdf','2026-10-27T00:00:00Z');
 assert.equal(row.id,'alfred-ge-reconciliation-v1:2026-09');
 assert.equal(row.category,'ge_reconciliation');
 assert.equal(row.fyc,1198);
 assert.equal(row.paidCommission,1298,'commission only: bonus and fees are kept apart');
 assert.equal(row.singlePremiumProduction,20000);
 assert.equal(row.statement.lines.length,9);
 const again=geStatementRecord(p,row,'Sep26.pdf','2026-10-28T00:00:00Z');
 assert.equal(again.audit.length,0,'re-importing the same figures adds no correction');
 const jun={...row,id:'alfred-ge-reconciliation-v1:2026-06',period:'2026-06',fyc:100,paidCommission:100,statement:{...row.statement,singlePremiumFyc:0,dragonFyc:100,gelac:{total:225},fees:[],bonuses:[]}};
 const card=geScorecard([row,jun,{kind:'client',id:'x'}],'2026');
 assert.equal(card.fyc,1298);
 assert.equal(card.dragonFyc,1398);
 assert.equal(card.gelacCredits,2441);
 assert.equal(card.bonus,500);
 assert.equal(card.feesTotal,-48);
 assert.equal(card.fees[0].period,'2026-09');
 assert.equal(geReconciliationSnapshot([row],'2026').totals.fyc,1198);
});

test('pdf.js text items become rows even when amounts sit slightly lower',()=>{
 const item=(str,x,y)=>({str,transform:[1,0,0,1,x,y],height:8});
 const rows=pdfRows([[item('Total',10,700),item('SGD',300,700),item('9.00',500,697.5),item('Next',10,680),item(' ',20,680)]]);
 assert.deepEqual(rows,[['Total','SGD','9.00'],['Next']]);
});
