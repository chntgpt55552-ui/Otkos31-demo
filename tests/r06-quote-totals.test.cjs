'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ctx={structuredClone};
for(const name of ['order-planning-shared.js','order-planning.js','calculation-packet.js'])
 vm.runInNewContext(fs.readFileSync(name,'utf8'),ctx);
const m=ctx.OtOrderPlanning;
const q=m.quote([['Монтаж','п.м.',10,1000]],{mode:'simple',project:'Объект',version:1,vat:0});
test('A damaged commercial total cannot inflate profit, the customer document or advance',()=>{
 const bad={...q,total:100000,customerPaymentTermsV1:'Предоплата по КП — 90000 ₽.'};
 const before=JSON.stringify(bad);
 assert.throws(()=>m.customerQuoteText(bad),/Сумма КП/);
 assert.throws(()=>m.savedQuoteFinance({},bad,240000),/Сумма КП/);
 assert.throws(()=>ctx.OtCalcPacket.excel({},bad,'КП',1));
 assert.equal(m.savedQuoteFinance({},q,240000).profit,7600);
 assert.equal(JSON.stringify(bad),before);
});
test('Historical totals, discounts, grouped and itemized joint quotes keep their own frozen basis',()=>{
 const old={...q,rows:[['Панель','шт.',3.25,123.45]],discount:1.21,total:400};
 const partial={version:1,total:400,vat:0};
 assert.equal(m.savedQuoteFinance({},partial,24000).profit,160);
 assert.match(m.customerQuoteText(old),/Скидка: 1,21/);
 const units=['A','B'].map(id=>({id,name:id,quoteVersionsV1:[q]}));
 for(const grouped of [false,true]){
  const joint=m.jointQuote(units,{project:'Дом',version:1,grouped});
  const order={quoteVersionsV1:[old,partial],jointQuoteVersionsV1:[joint]};
  const before=JSON.stringify(order);
  assert.doesNotThrow(()=>m.validateBackupQuotes([order]));
  assert.equal(JSON.stringify(order),before);
  for(const patch of [{total:400.001},{discount:-1.21},{rows:[]},{total:null},{total:'400'}])
   assert.throws(()=>m.validateBackupQuotes([{quoteVersionsV1:[{...old,...patch}]}]));
 }
});
