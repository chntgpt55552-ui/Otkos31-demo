'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const section=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const guard=new Function(section('function otSameData(', 'function otProtectPosted(')+
 section('function otClosedOrderInPath(', 'function otStatusIcon(')+';return otStatusGuard')();
const project=new Function('otScaled',section('function otForecastProjection(','function financialSummary(')+
 ';return otForecastProjection')((digits,n)=>Math.round(n*10**digits));
test('status guard checks original and target ancestry, even on a move',()=>{
 const before={orders:[{id:1,status:'Закрыто'},{id:2,parent:1},{id:3,parent:2,importedCostsV1:[['Монтаж','п.м',33.26,350]]}],journal:[]};
 const after=structuredClone(before);
 guard(before,after);
 for(const k of ['windowAllocations','materialsDraftV1','cuttingSettings']){
  after.orders[2][k]=k==='cuttingSettings'?{width:2000}:[{qty:10}];
  assert.throws(()=>guard(before,after),/закрытый проект/,k);
  delete after.orders[2][k];
 }
 after.orders[2].importedCostsV1[0][3]=333;
 assert.throws(()=>guard(before,after),/закрытый проект/);
 after.orders[2].parent=null;
 assert.throws(()=>guard(before,after),/закрытый проект/);
 assert.throws(()=>guard(after,before),/закрытый проект/);
 before.orders[0].status=after.orders[0].status='В работе';
 guard(before,after);
});
test('unlinked manual postings invalidate aggregate forecast, linked budget keeps audited result including zero',()=>{
 const orders=[{id:'floor',importedCostsV1:[['Монтаж','шт.',1,1]]}];
 const rows=[{kind:'accrual',orderId:'floor'}];
 assert.equal(project(orders,rows,56391).value,null);
 rows.push({kind:'expense',orderId:'floor'});
 assert.equal(project(orders,rows,55391).value,null);
 rows[0].constructorPlanV1=true;
 for(const n of [null,0,24281,-100])assert.equal(project(orders,rows,n).value,n);
});
