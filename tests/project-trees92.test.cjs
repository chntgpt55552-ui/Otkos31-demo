'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const src=read('index.html');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,
 addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(read('order-site.js'),{window,document});
function code(from,to){
 const start=src.indexOf(from),end=src.indexOf(to,start);
 assert.ok(start!==-1&&end>start,'missing production function '+from);
 return src.slice(start,end);
}
const api=vm.runInNewContext([
 code('const otLedgerPaths={','function otGroupTotal('),
 code('function otTreeLedgerGroups(','function otTreeFilter('),
 code('function otTreeWork(','function otTreeOpenings('),
 '({otTreeLedgerGroups,otTreeWork})'
].join('\n'),{otLineCents:t=>t.cents,txSettled:t=>t.done,otLedgerStatus:()=>'',otStageWageBudget:()=>false});
const render=(rows,filter='all',folds={})=>window.OtOrderSite.siteTransactions(
 {finance:{groups:api.otTreeLedgerGroups(rows,'root')}},filter,folds,true);
const entry=(id,kind,done,cents)=>({id,orderId:'root',kind,done,cents,name:'Тест <b>'+id});
const rows=[entry('a','payment',true,1050),entry('b','payment',false,7010),
 entry('c','payment',true,1050),entry('d','stockOut',true,1200),entry('e','salaryPay',true,1200)];
test('R8.1 · each source row once, equal payments independent, plan excluded from actual',()=>{
 const before=structuredClone(rows),html=render(rows).replaceAll(/\s/g,' ');
 assert.deepEqual([...html.matchAll(/data-ledger-entry="(.*?)"/g)].map(m=>m[1]).sort(),['a','b','c','d','e']);
 assert.match(html,/Исполнено · 21 ₽<br>Ожидается · 70,1 ₽/);
 assert.doesNotMatch(html,/91,1 ₽|data-check|data-edit|data-site-action|Тест <b>/);
 assert.match(html,/Тест &lt;b&gt;/);
 assert.deepEqual(rows,before);
});
test('R8.1 · all, posted and pending preserve fold state and real group labels',()=>{
 const folds={'["Доходы"]':true,'["Доходы","Оплата заказчика"]':false};
 for(const [mode,count] of [['pending',1],['posted',4],['all',5]]){
  const html=render(rows,mode,folds);
  assert.equal((html.match(/data-ledger-entry=/g)||[]).length,count);
  assert.match(html,/class="tree-section" data-ledger-fold="[^"]+" open>/);
  assert.match(html,/class="tree-group" data-ledger-fold="[^"]+"><summary>/);
  if(mode==='pending')assert.doesNotMatch(html,/Склад|Выплата зарплаты/);
  if(mode==='posted')assert.doesNotMatch(html,/Ожидается/);
 }
});
test('R8.1 · no cross-owner or ambiguous opening, no allocation of the order price',()=>{
 const selected={id:'same',number:3},item={id:'same',no:3,done:true,qty:4.25};
 const pair=(owner,items,blocked=false)=>({work:{id:'work',orderId:owner,name:'Откосы',amount:42000,unit:'м'},model:{items,blocked}});
 const pairs=[pair('first',[item]),pair('second',[item]),pair('first',[item,item]),pair('first',[item],true),pair('first',[{...item,no:4}])];
 const result=api.otTreeWork(pairs,'first',selected);
 assert.equal(result.length,1);assert.equal(result[0].qty,4.25);assert.equal(result[0].done,true);
 assert.equal(result[0].amount,undefined);
 assert.equal(api.otTreeWork(pairs,'other',selected).length,0);
});
test('R8.1 · empty view with no invented operations or writes',()=>{
 assert.match(render([]),/Нет транзакций/);
 assert.doesNotMatch(render([]),/data-ledger-entry/);
});
