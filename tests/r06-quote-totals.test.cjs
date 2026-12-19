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
 assert.equal(m.quoteDraftFromVersion(bad),null);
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
test('Cut transfer matches units, keeps distinct planned occurrences and never uses cost as sale',()=>{
 const line={category:'Материалы',name:'Профиль',unit:'п.м.',qty:2,price:45,sale:70};
 const variant={costs:[line,{...line,qty:3,sale:85},{...line,unit:'шт.',sale:null},
  {...line,category:'Зарплата'},{...line,qty:0},{...line,costKey:'added:custom'}]};
 const existing=[[' ПРОФИЛЬ ','м/п',1,12]];
 const before=JSON.stringify([variant,existing]);
 const fresh=m.pendingQuoteMaterials(variant,existing);
 assert.deepEqual(JSON.parse(JSON.stringify(fresh)),[['Профиль','п.м.',3,85],['Профиль','шт.',2,null]]);
 assert.equal(m.pendingQuoteMaterials(variant,existing.concat(fresh)).length,0);
 assert.equal(JSON.stringify([variant,existing]),before);
});
test('Two saved customer forms and Excel reconcile a discount once and validate the net advance',()=>{
 const saved={...q,mode:'extended',rows:[...q.rows,['Комплект','шт.',1,500]],discount:525,total:9975};
 const roles=saved.rows.map(([name,unit],i)=>({name,unit,role:i?'slopes':'slopes:metres'}));
 const original=JSON.stringify(saved);
 assert.equal(m.quoteDraftFromVersion(saved),null);
 const forms=m.customerQuoteForms(saved,roles);
 for(const form of [forms.simple,forms.extended]){
  assert.equal(form.total,9975);assert.equal(form.discount,525);
  assert.match(m.customerQuoteText(form),/Скидка: 525,00/);
  const xls=ctx.OtCalcPacket.excel({},form,'КП',1);
  assert.match(xls,/Скидка\t+-525\nИтого\t+9975/);
 }
 const excessive={...saved,customerPaymentTermsV1:'Предоплата по КП — 9975,01 ₽.'};
 assert.throws(()=>ctx.OtCalcPacket.excel({},excessive,'КП',1),/Предоплата больше/);
 assert.throws(()=>m.customerQuoteForms(excessive,roles),/Предоплата больше/);
 assert.throws(()=>m.customerQuoteForms({...saved,total:10500},roles),/Сумма КП/);
 assert.equal(JSON.stringify(saved),original);
});
