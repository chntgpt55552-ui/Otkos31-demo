const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning.js');
const {productionKpi}=require('../work-analytics.js');
const model=globalThis.OtOrderPlanning;
const shared={lineCents:(q,p)=>Math.round(q*p*100)};
const project=(id,qty,vat=0)=>({id,name:'Заказ '+id,quoteVersionsV1:[model.quote([['Монтаж','п/м',qty,1000]],{project:id,version:1,mode:'simple',vat},shared)]});
test('23 and 43 window quote quantities preserve total in both modes',()=>{
 const orders=[project('a',23*4.2),project('b',43*4.2)];
 for(const grouped of [false,true]){const q=model.jointQuote(orders,{project:'Объект',version:1,grouped},shared);assert.equal(q.total,277200);assert.equal(q.rows.length,grouped?1:2);assert.equal(q.sources.length,2);}
});
test('reject duplicate participants and different VAT',()=>{
 const a=project('a',23);assert.throws(()=>model.jointQuote([a,a],{project:'x',version:1},shared));
 assert.throws(()=>model.jointQuote([a,project('b',43,20)],{project:'x',version:1},shared));
});
test('production counts unique project dates and separate brigade dates',()=>{
 const entries=[{id:'w1',orderId:'a',kind:'accrual',qty:42,unit:'п/м',done:true},{id:'w2',orderId:'b',kind:'accrual',qty:35,unit:'п/м',done:true},...['a','b'].map((id,i)=>({id:'s'+i,orderId:id,kind:'salaryPlan',done:true,stageId:'s'+i,workId:'w'+(i+1),brigadeId:id,date:'2026-12-01',qty:i?35:42}))];
 const k=productionKpi(entries,()=>({current:10000,earned:20000}));
 assert.equal(k.days,1);assert.equal(k.profitPerDay,20000);assert.equal(k.brigades.length,2);assert.equal(k.brigades[0].units[0].perDay,42);
 assert.equal(productionKpi(entries.slice(0,3),()=>({current:10000,earned:20000})).profitPerDay,null);
 assert.throws(()=>productionKpi([...entries,entries[2]],()=>({current:10000,earned:20000})));
});
