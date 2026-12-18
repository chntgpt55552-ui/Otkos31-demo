const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const supplier='Учебный поставщик';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
const needs=p=>p.evaluate(()=>window.otPurchaseNeeds(window.otStockJournal(),window.otMaterialCore.read().items));
const open=async(p,id)=>{
 const link=p.locator('[data-orders-open="'+id+'"]');
 if(!await link.isVisible()){
  await p.locator('#ot-status-summary').tap();
  await p.locator('#ot-status-chips [data-value=all]').tap();
 }
 await link.tap();
};
async function prepare(page){
 await page.addInitScript(supplier=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)!=null)return;
  const foam={id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500};
  const orders=['a','b'].map(id=>({id,name:'Заказ '+id,status:'Просчёт',parent:null,
   date:'2026-01-03',counterparty:'Заказчик',importedCostsV1:[['Пена','баллон',3,100]],
   quoteDraftsV1:{mode:'simple',vat:0,simple:[['Монтаж откосов','п.м.',2,1000]]}}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[foam],counterparty:[supplier]}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:11,devProjectsV1:true,orders,journal:[]}));
 },supplier);
 page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8080/');
 for(const id of ['a','b']){
  await open(page,id);
  await page.getByRole('tab',{name:'Ход работ',exact:true}).tap();
  await page.getByRole('button',{name:'Передать в работу',exact:true}).tap();
  await page.locator('#oc-back').tap();
 }
}
async function request(page,id){
 await open(page,id);
 await page.getByRole('tab',{name:'Обзор',exact:true}).tap();
 await page.locator('[data-r06-go=materials]').tap();
 await expect(page.locator('#ot-order-card')).toContainText('Дефицит 3 баллон');
 await page.locator('[data-r05-procure]:visible').first().tap();
 const dialog=page.getByRole('dialog',{name:'Закупка по дефициту'});
 await expect(dialog.getByLabel('Количество')).toHaveValue('3');
 await dialog.getByLabel('Поставщик',{exact:true}).selectOption(supplier);
 await dialog.getByLabel('Цена, ₽').fill('100');
 await dialog.getByRole('button',{name:'Создать заявку'}).tap();
 await dialog.getByRole('button',{name:'Готово'}).tap();
 await page.locator('#oc-back').tap();
}
test('Два заказа по три баллона. Заявка и частичные поступления учитываются ровно один раз',async({page})=>{
 await prepare(page);
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const warehouse=page.locator('#ot-module-page');
 await warehouse.getByText('Потребность в закупках · 1',{exact:true}).tap();
 await expect(warehouse.getByText('Пена · дефицит 6 баллон',{exact:true})).toBeVisible();
 await page.locator('#ot-module-nav [data-module=orders]').tap();
 await request(page,'b');
 const purchase=(await read(page)).journal.find(t=>t.kind==='purchase');
 for(const [qty,expected] of [[0,0],[1,0],[2,1]]){
  if(qty){
   await page.evaluate(({purchase,qty,expected})=>window.otConfirmWarehouseEntry(purchase.id,{
    receive:true,receiveQty:qty,receiveOn:purchase.date,receiptId:'part'+qty,expectedReceived:expected
   }),{purchase,qty,expected});
   await page.reload();
  }
  expect(await needs(page)).toMatchObject({rows:[{demand:6,available:expected+qty,incoming:3-expected-qty,deficit:3}],issues:[]});
  const byOrder=await page.evaluate(()=>window.otDatabaseSnapshot().orders.map(order=>
   window.OtR05Materials.snapshot(order).lookup({name:'Пена',unit:'баллон',qty:3}).deficit));
  expect(byOrder).toEqual([3,0]);
 }
 await request(page,'a');
 expect(await needs(page)).toMatchObject({rows:[{demand:6,available:3,incoming:3,deficit:0}],issues:[]});
 expect((await read(page)).journal.filter(t=>t.kind==='purchase').map(t=>[t.procurementOrderIdV1,t.qty])).toEqual([['b',3],['a',3]]);
});
