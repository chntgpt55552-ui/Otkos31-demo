'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
const section=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const guard=new Function(section('function otSameData(', 'function otProtectPosted(')+
 section('function otClosedOrderInPath(', 'function otStatusIcon(')+';return otStatusGuard')();
const project=new Function('window','otScaled',section('function otLineCents(','function otSameData(')+
 section('function otSettlementProject(','function financialSummary(')+
 ';return otForecastProjection')({OtOrderPlanning:{orderQuote:()=>null}},(digits,...args)=>Math.round(args.reduce((p,n)=>p*n,1)*10**digits));
test('status guard checks original and target ancestry, even on a move',()=>{
 const before={orders:[{id:1,status:'Закрыто'},{id:2,parent:1},{id:3,parent:2,importedCostsV1:[['Монтаж','п.м',33.26,350]]}],journal:[]};
 const after=structuredClone(before);
 guard(before,after);
 for(const k of ['windowAllocations','materialsDraftV1','cuttingSettings','jointQuoteVersionsV1']){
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
test('a closed ancestor freezes both sides of any journal edit, but not unrelated history',()=>{
 const orders=[{id:'r',status:'Закрыто'},{id:'u',parent:'r'},{id:'a',parent:'u'},{id:'open'}];
 const old={id:'fee',kind:'expense',amount:1000,orderId:'a',done:false};
 const prev={orders,journal:[old]};
 const check=journal=>guard(prev,{orders,journal});
 for(const change of [[],[{...old,done:true}],[{...old,orderId:'open'}],[{...old,amount:2000}],
  [old,{...old,id:'new'}],[old,{...old,id:'new',done:true}]]){
  assert.throws(()=>check(change),/закрытый проект/);
 }
 check([{...old},{...old,id:'other',orderId:'open'}]);
 const moved=orders.map(o=>o.id==='a'?{...o,parent:null}:o);
 assert.throws(()=>guard(prev,{orders:moved,journal:[{...old,amount:1}]}),/закрытый проект/);
});
test('a sill-only plan or standalone commercial draft cannot be treated as pure income',()=>{
 const rows=[{kind:'accrual',orderId:'floor'}];
 for(const source of [
  {importedSillsV1:[{label:'П01',material:'На заказ',count:1,length:1100,depth:200}]},
  {quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м',1,1000]],extended:[]}},
  {materialsDraftV1:[{name:'Профиль',qty:1,unit:'п.м'}]}
 ]){
  assert.deepEqual(project([{id:'floor',...source}],rows,1000),{value:null,review:true,plans:0});
 }
});
test('a standalone stock requirement is not a reconciled constructor budget',()=>{
 const orders=[{id:'floor'}],sale={kind:'accrual',orderId:'floor'};
 const line={kind:'materialPlan',orderId:'floor',qty:36,price:117,amount:4212};
 for(const plan of [line,{...line,done:true},{...line,amount:null,price:null}]){
  for(const amount of [56391,55391]){
   const rows=[sale,plan,...(amount<56391?[{kind:'expense',amount:1000,orderId:'floor'}]:[])];
   assert.deepEqual(project(orders,rows,amount),{value:null,review:true,plans:0});
  }
 }
 for(const change of [{customerOwned:true},{cutSource:'cut'},{qty:0},{orderId:'different'}]){
  assert.equal(project(orders,[sale,{kind:'expense',orderId:'floor',amount:1,done:true},{...line,...change}],1000).value,1000);
 }
 assert.equal(project(orders,[{...sale,constructorPlanV1:true},{...line,constructorPlanV1:true}],24281).value,24281);
});
test('a joint estimate on the parent is not reconciled by posting a manual accrual there',()=>{
 const rows=[{kind:'accrual',orderId:'project',amount:57391},{kind:'expense',orderId:'project',amount:1000}];
 const forecast=fields=>project([{id:'project',...fields}],rows,56391);
 assert.deepEqual(forecast({jointEstimateV1:{orderIds:['a','b'],total:3211000}}),{value:null,review:true,plans:0});
 assert.deepEqual(forecast({importedSillsV1:[],quoteDraftsV1:{mode:'simple',simple:[]}}),{value:56391,review:false,plans:0});
});

test('manual forecast requires evidence of cost within the same project and scope',()=>{
 const orders=[{id:'p'},{id:'a',parent:'p'},{id:'b',parent:'a'},{id:'other'}];
 const work={kind:'accrual',orderId:'b',qty:5,price:200};
 const result=(...extra)=>project(orders,[work,...extra],900);
 for(const kind of ['expense','salaryPlan','stockOut','tax']){
  const cost={kind,orderId:'p',amount:100};
  assert.deepEqual(result(cost),{value:900,review:false,plans:0});
  assert.equal(result({...cost,orderId:'other'}).value,null);
  assert.equal(result({...cost,amount:0}).value,null);
 }
 assert.equal(result({kind:'payment',orderId:'b',amount:1000}).value,null);
 assert.equal(result({kind:'orderDiscount',orderId:'b',amount:100}).value,null);
 assert.equal(project(orders,[{...work,constructorPlanV1:true}],1000).value,1000);
});

test('full stock returns remove cost evidence but never erase a separate cost',()=>{
 const orders=[{id:'p'},{id:'a',parent:'p'}];
 const sale={kind:'accrual',orderId:'a',amount:10000};
 const stock={kind:'stockOut',orderId:'p',amount:702,done:true};
 const refund=n=>({kind:'stockReturn',orderId:'p',amount:-n,done:true});
 const partial=[sale,stock,refund(234)],full=[...partial,refund(468)];
 assert.equal(project(orders,[...partial,{...refund(468),done:false}],9532).value,9532);
 assert.deepEqual(project(orders,partial,9532),{value:9532,review:false,plans:0});
 assert.deepEqual(project(orders,full,10000),{value:null,review:true,plans:0});
 assert.deepEqual(project(orders,[...full,{kind:'expense',orderId:'a',amount:300}],9700),{value:9700,review:false,plans:0});
});
