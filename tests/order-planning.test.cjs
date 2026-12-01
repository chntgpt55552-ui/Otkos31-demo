const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const context={structuredClone};
runInNewContext(readFileSync('order-planning-shared.js','utf8'),context);
runInNewContext(readFileSync('order-planning.js','utf8'),context);
const {compare,finance,quote,terms}=context.OtOrderPlanning;
const adapt=rows=>({
 rows:rows.map(a=>({count:a[3]})),
 parts:rows.flatMap(([h,w,d,count],i)=>[['Левая',h],['Правая',h],['Верхняя',w]].map(([side,length])=>
  ({windowId:'Тип '+(i+1),finish:'white',side,length,depth:d,count}))),
});
test('23 windows: commercial rows are independent from purchase and plan',()=>{
 const spec=adapt([[1420,1200,210,13],[1420,2200,210,1],[1450,2200,450,1],[1420,1210,450,8]]);
 const cfg=terms();
 const a=compare(spec,cfg);
 assert.equal(a.count,23);
 assert.equal(a.items.length,69);
 assert.equal(a.meters,95.06);
 assert.equal(a.area,28.9626);
 assert.equal(a.variants[0].sheets.length,8);
 assert.equal(a.variants[1].sheets.length,6);
 assert.equal(a.variants[0].panel,1238400);
 assert.equal(a.variants[1].panel,1320000);
 const prices=[[6,3550],[12,540],[8,490],[4,185],[23,17],[1,535],[40,140],[96.3,800],[1,2000]];
 const rows=prices.map(([qty,price],i)=>['Позиция '+i,'шт.',qty,price]);
 const snapshot=quote(rows,{project:'Контроль 23',version:1,mode:'extended',vat:0});
 assert.equal(snapshot.total,118006);
 cfg.formats[0].cost=5000;
 cfg.vat=22;
 assert.notEqual(compare(spec,cfg).variants[0].total,a.variants[0].total);
 assert.equal(snapshot.total,118006);
 assert.equal(snapshot.vat,0);
 assert.equal(finance(snapshot.total,5315040,{fee:16,vat:0,days:2}).profit,45974.64);
});
test('43 windows: both formats, remaining rectangle, allowances, labor and margin',()=>{
 const spec=adapt([[1420,1000,380,43]]);
 const cfg=terms({fee:16,days:2});
 const a=compare(spec,cfg);
 assert.equal(a.items.length,129);
 assert.equal(a.meters,165.12);
 assert.equal(a.area,62.7456);
 assert.equal(a.variants[0].sheets.length,17);
 assert.equal(a.variants[1].sheets.length,12);
 assert.equal(a.variants[0].modes.horizontal.sheets,20);
 assert.equal(a.variants[0].modes.vertical.sheets,19);
 assert.equal(a.variants[0].modes.mixed.sheets,17);
 assert.equal(a.variants[1].total,9285840);
 assert.equal(a.bars.length,65);
 assert.equal(finance(165120,a.variants[1].total,cfg).profit,45842.4);
 cfg.norms.depth=20;
 cfg.formats[0].discount=10;
 const changed=compare(spec,cfg);
 assert.equal(changed.items[0].h,400);
 assert.equal(changed.variants[0].costs[0].price,1393.2);
 assert.equal(finance(165120,a.variants[1].total,cfg).perDay,22921.2);
});
