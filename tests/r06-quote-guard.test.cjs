'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ctx={structuredClone};
for(const file of ['order-planning-shared.js','order-planning.js','calculation-packet.js'])
 vm.runInNewContext(fs.readFileSync(file,'utf8'),ctx);
const model=ctx.OtOrderPlanning;
const terms={project:'Объект',mode:'simple',version:5,fee:4.1,vat:0};
const rows=[['Монтаж','п.м.',10,1000.50]];
test('Commission agrees with percentage prepayment at half a kopeck, including a split fee',()=>{
 const q=model.quote(rows,terms);
 const f=model.savedQuoteFinance({}, {...q,fee:4.1},110000);
 assert.equal(f.revenue,10005);
 assert.equal(f.fee,410.21);assert.equal(f.profit,8494.79);
 const p=model.quotePayment;
 assert.equal(p.paid(p.amount('4,1','%'),'%',1000500),41021);
 assert.equal(model.commissionCents(1000500,4.1),41021);
 assert.equal(model.commissionCents(1000500,4.099999),41020);
 assert.equal(model.commissionCents(1000500,4.100001),41021);
 assert.equal(model.commissionCents(1,50),1);
 assert.equal(model.commissionCents(1000500,16),160080);
 assert.equal(model.commissionCents(1000500,1e-8),0);
});
test('Customer exports and joint quotes validate historical advances by child without mutating the snapshot',()=>{
 const q=model.quote(rows,terms);
 const old={...q,customerPaymentTermsV1:'Оплата на объекте.\r\nПредоплата по КП — 10005,01 ₽.'};
 const original=JSON.stringify(old);
 for(const fn of [
  ()=>model.quote(rows,old),
  ()=>model.customerQuoteText(old),
  ()=>model.jointQuote([{id:1,name:'А',quoteVersionsV1:[old]},{id:2,name:'Б',quoteVersionsV1:[q]}],{project:'Дом',version:1}),
  ()=>ctx.OtCalcPacket.excel({},old,'Учебное КП',1)
 ])assert.throws(fn,/Предоплата больше суммы КП/);
 assert.equal(JSON.stringify(old),original);
 for(const term of ['Договор. Аванс указан отдельно.','Предоплата по КП — 10005 ₽.','Предоплата по КП — 100 %.']){
  const valid=model.quote(rows,{...terms,customerPaymentTermsV1:term});
  assert.ok(model.customerQuoteText(valid).includes(term));
 }
 assert.throws(()=>model.quote(rows,{...terms,customerPaymentTermsV1:'Предоплата по КП — 101 %.'}),/100%/);
});
