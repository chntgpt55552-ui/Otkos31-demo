'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
require('../order-finance-breakdown.js');
require('../brigade-card.js');
const {productionFacts}=require('../work-analytics.js');
const html=fs.readFileSync('index.html','utf8');
const guard=vm.runInNewContext(
 html.slice(html.indexOf('function otSameData('),html.indexOf('function otProtectPosted('))+
 html.slice(html.indexOf('const otReopenBeforeRefund='),html.indexOf('function otStatusIcon('))+'\notStatusGuard');

test('An existing issue cannot post under a closed ancestor. Old movements and unrelated edits still load',()=>{
 const orders=[{id:0,status:'Закрыто'},{id:'a',parent:'0',status:'Исполнено'},{id:'b',status:'В работе'}];
 const old={id:'old',kind:'stockOut',orderId:'a',done:true};
 const returned={id:'prior',kind:'stockReturn',orderId:'a',returnOf:'old',done:true};
 const pending={id:'future',kind:'stockOut',orderId:'a',done:false};
 const original={orders,journal:[old,returned,pending]};
 const copy=structuredClone(original);
 assert.doesNotThrow(()=>guard(original,copy));
 copy.journal.push({...old,id:'outside',orderId:'b'});
 assert.doesNotThrow(()=>guard(original,copy));
 copy.journal[2].done=true;
 assert.throws(()=>guard(original,copy),/закрытый проект/);
});

test('A finite crew ID of zero is confirmed output, not a missing crew',()=>{
 const sale={kind:'accrual',id:'w',orderId:'a',qty:2,done:false};
 const stage={kind:'salaryPlan',id:'s',orderId:'a',workId:'w',stageId:'one',date:'2026-03-08',qty:1,done:true};
 for(const brigadeId of [0,'0',101,'legacy crew']){
  const facts=productionFacts([sale,{...stage,brigadeId}]);
  assert.equal(facts.missing,0);
  assert.equal(facts.confirmed[0].entry.brigadeId,brigadeId);
 }
 for(const brigadeId of [null,undefined,'',' ',false,NaN]){
  const facts=productionFacts([sale,{...stage,brigadeId}]);
  assert.equal(facts.missing,1);
  assert.equal(facts.confirmed.length,0);
 }
});

test('A material assigned to crew zero cannot be allocated twice',()=>{
 const issue={id:'use',kind:'stockOut',orderId:'a',done:true};
 const preview=entry=>globalThis.OtBrigadeCard.previewAllocation(entry,{issues:[],costs:new Map([['use',1]])},[{id:'crew',weight:1}]);
 assert.equal(preview(issue).totalCents,100);
 assert.throws(()=>preview({...issue,brigadeId:0}),/недоступно/);
});

test('A numbered part installed by crew zero still requires a matching wage and work',()=>{
 const api=require('../full-review-import.js'),f=require('./fixtures/review-stock-issue.cjs')();
 const order=f.db.orders[0],link=order.reviewStockLinksV1[0],journal=f.db.journal;
 const issued=api.issueStockDetail({order,link,ledger:f.ledger,journal,material:{id:f.stock.materialId,unit:'лист',name:'Панель'},
  unit:{name:'м²',factor:6},date:'2026-01-03'});
 const ledger=structuredClone(issued.ledger);
 ledger.items.find(p=>p.key===link.key).status='used';
 const wage={kind:'salaryPlan',id:'stage-wage',orderId:order.id,stageId:'stage',workId:journal.find(t=>t.kind==='accrual').id,brigadeId:0,done:true};
 const install={...issued.entry,...wage,kind:'stockOut',id:api.lifecycleId('install',order.id,link.key),reviewStockPhase:'install',
  location:issued.entry.toLocation,reviewStockIssueId:issued.entry.id};
 const status=(owner,entry)=>api.stockLifecycle(order,link,ledger,[...journal,issued.entry,owner,entry]).status;
 assert.equal(status(wage,install),'installed');
 assert.throws(()=>status({...wage,brigadeId:102},install),/связь детали/);
 assert.throws(()=>status({...wage,brigadeId:null},{...install,brigadeId:null}),/связь детали/);
});
