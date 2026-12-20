'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const date='2026-12-19';
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,db,full){
 await page.addInitScript(({db,full})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
  if(full){
   localStorage.setItem('ot_order_layout_v1','classic');
   localStorage.setItem('ot_order_card_view','full');
  }
  if(!localStorage.getItem('otkos31_tx_directories_v1'))
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({counterparty:['QA'],
    materialsV1:[{id:'p',name:'F-профиль',unit:'п.м'}]}));
 },{db,full});
 await page.goto('http://127.0.0.1:8080/');
 return read(page);
}
for(const mode of ['closed','ancestor','active']){
 test('P0 · joint quote preview and persistence · '+mode,async({page})=>{
  const db=structuredClone(reference),leaf=db.orders[0];
  leaf.parent='top';leaf.status='Исполнено';
  db.journal[0].done=true;
  db.journal[1].amount=56391;
  db.orders.unshift({id:'top',name:'Проект',date:leaf.date,parent:mode==='ancestor'?'grand':null,
   status:mode==='closed'?'Закрыто':mode==='ancestor'?'Исполнено':'В работе'});
  if(mode==='ancestor')db.orders.unshift({id:'grand',name:'Все работы',date:leaf.date,parent:null,status:'Закрыто'});
  const before=await open(page,db,true);
  await page.locator('#ot-orders-status').selectOption('all',{force:true});
  if(mode==='ancestor')await page.locator('[data-orders-kids="grand"]').click();
  await page.locator('[data-orders-open="top"]').click();
  await page.locator('#ot-order-card').getByRole('tab',{name:'Расчёт',exact:true}).click();
  const section=page.locator('#oc-sheet [data-calc-section="quote"]');
  if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  await page.getByRole('button',{name:'Единое КП подпроектов',exact:true}).click();
  const dialog=page.locator('dialog[open]').last();
  await dialog.getByRole('button',{name:'Предпросмотр',exact:true}).click();
  await expect(dialog).toContainText(/Итого 56\s?391/);
  const save=dialog.getByRole('button',{name:'Сохранить версию единого КП'});
  if(mode==='active'){
   await save.click();
   await expect(dialog).toContainText('Версия сохранена');
   await save.click();
   const after=await read(page);
   expect(after.journal).toEqual(before.journal);
   expect(after.orders.find(o=>o.id==='top').jointQuoteVersionsV1).toHaveLength(1);
   await page.reload();expect(await read(page)).toEqual(after);
  }else{
   await expect(save).toBeDisabled();
   // Even a forced click must pass the storage guard.
   await save.evaluate(el=>{el.disabled=false;el.click()});
   expect(await read(page)).toEqual(before);
   await expect(dialog).toContainText(/откройте закрытый проект/);
   await page.reload();expect(await read(page)).toEqual(before);
  }
 });
}
test('P0 · a full stock return removes the sole cost behind a manual forecast',async({page})=>{
 const orders=[{id:'m0',parent:null,name:'Проект',date,status:'В работе'}];
 const journal=[{id:'sale',orderId:'m0',kind:'accrual',date,name:'Монтаж',qty:1,unit:'шт.',price:10000,amount:10000,done:false}];
 await open(page,{schemaVersion:1,devProjectsV1:true,orders,journal},false);
 const states=await page.evaluate(date=>{
  const props={orderId:'m0',unit:'п.м',location:'Основной склад',materialId:'p',qty:6,date};
  const get=()=>{
   const s=window.otFinancialSummary('m0');
   return [s.finalMargin,s.forecastReview,s.actualCost,window.otFinancialSummary().finalMargin,s.receivable];
  };
  const out=[get()];
  window.otAddStockPurchase({...props,id:'supply',kind:'purchase',orderId:null,procurementOrderIdV1:'m0',materialFactor:1,
   materialBaseUnit:'п.м',name:'F-профиль',price:117,amount:702,account:'Наличные',counterparty:'QA',stockReceived:false,done:false,paid:false});
  window.otConfirmWarehouseEntry('supply',{receive:true,receiveQty:6,receiveOn:date,expectedReceived:0,receiptId:'QA0'});
  window.otPostStockOut({...props,id:'usage'});
  out.push(get());
  window.otReturnStock('usage',2,'Основной склад',date,'Излишек');out.push(get());
  window.otReturnStock('usage',4,'Основной склад',date,'Остаток');out.push(get());
  return out;
 },date);
 expect(states).toEqual([[null,true,null,null,10000],[9298,false,702,9298,10000],[9532,false,468,9532,10000],[null,true,0,null,10000]]);
 const after=await read(page);
 await page.reload();
 expect(await read(page)).toEqual(after);
 await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—');
 expect(await page.evaluate(()=>[window.otHomeData().finance.finalMargin,window.otJointAnalytics('m0').summary.finalMargin,
  window.otCompanyProfitAudit().orders.find(o=>o.orderId==='m0').forecast])).toEqual([null,null,null]);
});
