const assert=require('node:assert/strict');
const {test}=require('node:test');
globalThis.OtOrderShared=require('../order-planning-shared.mjs');
require('../order-planning.js');
const api=require('../ua-response.js');
const exchange=require('../multi-ai-exchange.js');
const model=globalThis.OtOrderPlanning;
const lineCents=globalThis.OtOrderShared.lineCents;
function validate(overrides={}){
 const row={name:'Контрольный образец',w:[[1400,1100,200,1]],cost:[['Панель','шт.',2,10.15]],
  simple:[['Монтаж','м',3.9,100]],extended:[],mode:'Простое',fee:16,vat:0,paid:0,format:2000,...overrides};
 return exchange.inspect(JSON.stringify(exchange.makeImport({version:1,data:[row]})),model.previewChatOrders).orders[0];
}
const sample=api.measurements([{count:1}],[{linear:3.9}],[]);
const calc=o=>api.draft(o,model,lineCents,sample);
test('UA-03 computes the validated draft using core rounding and leaves unknown costs unknown',()=>{
 const score=calc(validate());
 assert.equal(score.revenue,390);
 assert.equal(score.cost,20.30);
 assert.equal(score.fee,62.40);
 assert.equal(score.profit,307.30);
 assert.equal(calc(validate({cost:[]})).profit,null);
 assert.equal(calc(validate({cost:[['Панель','шт.',1,0]]})).profit,327.60);
 assert.throws(()=>validate({paid:1}),/сверки платежей/);
});
test('UA-03 marks equal totals and independently detects changes to geometry and line items',()=>{
 const a=validate(),b=validate({w:[[1500,900,190,1]],cost:[['Другая панель','шт.',1,20.30]],windowPlanning:[{allowance:37}]});
 assert.deepEqual(api.changedSections(a,b),['Замеры и помещения','Припуски и формат листа','Себестоимость по строкам']);
 assert.equal(api.differences(calc(a),calc(b)).find(x=>x.key==='cost').delta,0);
 assert.equal(api.differences(calc(a),calc(validate({cost:[]}))).find(x=>x.key==='cost').delta,null);
 assert.deepEqual(api.changedSections(a,validate({w:[[1400,1100,200,1,200,200]]})),[]);
});

test('UA-04 historical work difference is a count, not a money value',()=>{
 const row=api.differences({paidWorks:2},{paidWorks:1}).find(x=>x.key==='paidWorks');
 assert.equal(row.delta,1);
});
