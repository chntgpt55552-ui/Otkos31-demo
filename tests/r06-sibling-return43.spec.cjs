'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад';
const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,name,parent=null)=>({id,name,parent,date,status:'Закрыто'});
const read=page=>page.evaluate(()=>({db:window.otDatabaseSnapshot(),summary:window.otJointAnalytics('root').summary}));
test('Возврат с повторно открытого подпроекта не меняет расходы закрытого предка',async({page})=>{
 const orders=[order('root','Учебный объект'),order('floor','Этаж','root'),order('a','Секция А','floor'),order('b','Секция Б','floor')];
 const journal=[];
 for(const id of ['a','b']){
  const props={name:sill.name,materialId:sill.id,qty:2,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,price:100,amount:200,date,location};
  journal.push({...props,qty:3,amount:300,id:'buy-'+id,kind:'purchase',orderId:null,procurementOrderIdV1:id,direct:true,done:true,paid:true,
   stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик'},
   {id:'work-'+id,orderId:id,kind:'accrual',name:'Монтаж',qty:2,unit:'п.м.',price:500,amount:1000,done:true,date},
   {...props,id:'use-'+id,kind:'stockOut',orderId:id,done:true,paid:false,stockCost:200,orderStockCostV1:true});
 }
 journal.push({id:'pay',orderId:'root',kind:'payment',name:'Оплата',amount:2000,done:true,paid:true,account:'Наличные',date});
 await page.addInitScript(({orders,journal,sill})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)!=null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[sill]}));
 },{orders,journal,sill});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').tap();
 await page.locator('#ot-status-chips [data-value=all]').tap();
 await page.locator('[data-orders-open=root]').tap();
 for(const child of ['Этаж','Секция А']){
  const children=page.locator('#r06-children');
  if(await children.getAttribute('open')===null)await children.locator('summary').tap();
  await children.getByRole('button',{name:child,exact:true}).tap();
 }
 await page.locator('#oc-status').tap();
 page.once('dialog',d=>d.accept('Учебное переоткрытие'));
 await page.getByRole('button',{name:'Исполнено · Доступно',exact:true}).tap();
 await expect(page.locator('#oc-status')).toHaveText('Исполнено');
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page);
 expect(before.db.orders.map(o=>o.status)).toEqual(['Закрыто','Закрыто','Исполнено','Закрыто']);
 expect(before.summary.actualCost).toBe(400);
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const section=page.locator('#ot-module-page details').filter({has:page.locator('summary',{hasText:/^Возвраты с заказов$/})});
 await section.locator('summary').tap();
 const row=section.locator('[data-return-issue="use-a"]');
 await expect(row).toContainText('Родительский проект закрыт');
 await expect(row.getByRole('button')).toHaveCount(0);
 await expect.soft(page.evaluate(({date,location})=>window.otPostStockOut({
  id:'extra',orderId:'a',materialId:'sill',qty:1,unit:'п.м.',location,date
 }),{date,location})).rejects.toThrow(/закрыт/i);
 await expect.soft(page.evaluate(({date,location})=>window.otReturnStock('use-a',1,location,date,'Частичный возврат'),{date,location})).rejects.toThrow(/закрыт/i);
 await page.goto('http://127.0.0.1:8080/');
 expect(await read(page)).toEqual(before);
});
