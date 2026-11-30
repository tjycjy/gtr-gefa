import test from 'node:test';
import assert from 'node:assert/strict';
import {wholeLifeModel} from './whole-life-panel.mjs';
import {lifeReportModel,lifeReportHTML,actionPlan} from './life-report.mjs';

test('whole-life report shows life, goals, things to insure, actions and what to ask',()=>{
 const person={id:'p1',kind:'client',name:'Sample Client',birthday:'1984-05-01',occupation:'Receptionist',relationshipStatus:'Single',
  annualIncome:{state:'known',value:60000},monthlyExpenses:{state:'known',value:2500},
  lifeItems:[{id:'i1',type:'pet',name:'Milo',animal:'Dog',breed:'Corgi',microchipped:'Yes'},{id:'i2',type:'helper',name:'Siti',nationality:'Indonesia'}],
  goalPlans:[{id:'g1',type:'holiday',label:'Japan trip',target:8000,targetYear:2028,saved:1000,monthly:100}],
  lifeAnswers:{will:'No'},policies:[{id:'x',status:'active',category:'hospital',productName:'GREAT SupremeHealth'}]};
 const m=wholeLifeModel(person,[person]),r=lifeReportModel(person,[person],m),html=lifeReportHTML(r);
 for(const text of ['Your life today','Japan trip','Milo','Maid insurance for Siti','Pet insurance for Milo','Make a will','Your action plan','talk about','GREAT SupremeHealth'])assert.ok(html.includes(text),text);
 assert.equal(r.actions[0].priority,'now');
 assert.ok(r.ask.some(q=>q.key==='desiredIncome'));
});

test('action plan skips covered items and orders by priority',()=>{
 const status=new Map([['a',{status:'me'}],['b',{status:'other'}]]);
 const a=actionPlan({map:{core:[{key:'accident',status:'missing'},{key:'legacy',status:'missing'}]},snapshot:{},rules:{},need:null,s:{},age:40,items:[{id:'a',type:'pet',name:'Milo'},{id:'b',type:'vehicle',name:'SBA1234A'}],status,goals:[]});
 assert.deepEqual(a.map(x=>x.priority),['now','later','later']);assert.ok(!a.some(x=>/Milo/.test(x.title)));assert.match(a[1].title+a[2].title,/SBA1234A/);
});

test('report shows will, LPA, trust and nominations from the estate record, and the adviser details',()=>{
 const person={id:'p2',kind:'client',name:'Sample Two',estate:{will:'complete',lpa:'needs_discussion',trust:'in_progress'},lifeAnswers:{nomination:'Some'}};
 const profile={id:'e1722cc2-8426-4f72-9ccd-ecc5d0630b71',kind:'form',category:'adviser_branding',agentName:'Sample Adviser',rnfNumber:'ABC123',agency:'Sample Agency'};
 const records=[person,profile],m=wholeLifeModel(person,records),r=lifeReportModel(person,records,m),html=lifeReportHTML(r);
 assert.deepEqual(r.estate,{will:'complete',lpa:'needs_discussion',trust:'in_progress',nomination:'in_progress'});
 for(const text of ['Your legacy and estate','Lasting Power of Attorney (LPA)','Trust','CPF and insurance nominations','Make a Lasting Power of Attorney','Finish your Trust','Sample Adviser','RNF ABC123','Sample Agency','Great Eastern Financial Advisers','Your adviser'])assert.ok(html.includes(text),text);
 assert.ok(!r.actions.some(a=>/will/i.test(a.title)));
});

test('report holds every section, the adviser picks which to leave out (owner, 20 Nov 2026)',()=>{
 const person={id:'p2',kind:'client',name:'Pat',birthday:'1998-03-01',relationshipStatus:'Partnered',annualIncome:{state:'known',value:60000},monthlyExpenses:{state:'known',value:2500},savings:{state:'known',value:20000},
  proposals:[{id:'a',need:'death',product:'GREAT Life Advantage 4',sumAssured:300000,premium:1200,riders:['ci'],note:'Covers her family if she passes',status:'to_pitch'},{id:'b',need:'ci',product:'Old idea',status:'declined'}],
  timelineWhatIfs:[{id:'w',type:'ci',label:'Critical illness',age:40,oneOff:20000,monthly:500,years:5,stopYears:2,insured:true,payout:200000,active:true}],
  reportHidden:['policies'],reportNote:'We agreed to start with life cover.'};
 const calc={id:'c1',kind:'plan',tool:'compound',clientId:'p2',label:'Saving for a home',createdAt:'2026-11-20T00:00:00Z',inputs:{principal:10000,monthly:300,years:10,rate:4,fee:0.5},result:{value:57213.2,contributed:46000,gain:11213.2,series:[1,2]}};
 const records=[person,calc],m=wholeLifeModel(person,records),r=lifeReportModel(person,records,m),html=lifeReportHTML(r);
 for(const t of ['Your family','Your cashflow through life','<svg','Plans we propose and why','GREAT Life Advantage 4','S$300,000','Covers her family if she passes','Critical illness rider','The calculations we did together','Compound Interest','Saving for a home','Starting capital','S$57,213','We agreed to start with life cover','insurance pays S$200,000'])assert.ok(html.includes(t),t);
 assert.ok(!html.includes('Old idea'),'declined proposals are left out');
 for(const k of ['hero','life','family','goals','cashflow','proposals','calculations','note'])assert.ok(html.includes(`data-sec="${k}"`),k);
 assert.ok(/data-sec="note"[^>]*>/.test(html)&&!/data-sec="note" hidden/.test(html),'note shown when written');
 assert.ok(/data-sec="family"(?! hidden)/.test(html));
 const r2=lifeReportModel({...person,reportHidden:['cashflow'],reportNote:''},records,m),h2=lifeReportHTML(r2);
 assert.ok(h2.includes('data-sec="cashflow" hidden'));assert.ok(/data-sec="note"[^>]*hidden/.test(h2),'empty note is hidden');
});
