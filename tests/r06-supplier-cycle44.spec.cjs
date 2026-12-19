'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',warehouse='Основной склад';
const item={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,parent='root')=>({id,parent,name:'Участок '+id,status:'В работе',date});
const line={name:item.name,materialId:item.id,unit:item.unit,materialBaseUnit:item.unit,materialFactor:1,date,location:warehouse,orderId:null};
const purchase=(id,price)=>({...line,id:'p'+id,kind:'purchase',qty:3,price,amount:3*price,
 procurementOrderIdV1:id,paid:true,done:true,stockReceived:false,account:'Наличные',
 counterparty:'Учебный поставщик',stockReceiptsV1:[{id:'del-'+id,qty:2,date}]});
async function open(page){
 const orders=[order('root',null),order('a'),order('b')];
 const journal=[purchase('a',100),purchase('b',300),
  {...line,id:'move',kind:'stockMove',orderMoveV1:'a',toLocation:'object:a',qty:1,price:0,amount:0,done:true,paid:false}];
 await page.addInitScript(({item,orders,journal})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item]}));
 },{item,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
}
async function card(page){
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const stock=page.locator('#ot-module-page');
 await stock.getByRole('button',{name:'Транзакции Подоконник ПВХ'}).tap();
 await stock.locator('.ot-stock-journal-row').filter({hasText:'Закупка'}).filter({hasText:'Участок a'}).tap();
 return page.locator('#az-modal');
}
const read=page=>page.evaluate(()=>window.otStockJournal());
const facts=page=>page.evaluate(()=>{
 const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
 const owners=report.directStock.get('sill');
 return {issues:[...report.issues,...window.otJournalIntegrity(window.otDatabaseSnapshot())],
  supplier:window.otSupplierReport(),total:report.rows[0].value,
  rows:['a','b'].map(id=>[owners.get(id).qty,owners.get(id).cents])};
});
test('Частичный возврат поставщику и возмещение разнесены по разным операциям',async({page})=>{
 await open(page);
 const before=await read(page);
 let m=await card(page);
 await m.getByText('Вернуть поставщику',{exact:true}).tap();
 const qty=m.getByLabel('Количество к возврату');
 await qty.fill('1,5');
 await m.getByLabel('Причина возврата').fill('Излишек');
 const submit=m.getByRole('button',{name:'Провести возврат'});
 await submit.tap();
 await expect(m.getByRole('alert').filter({hasText:/остат|доступ/i})).toBeVisible();
 expect(await read(page)).toEqual(before);
 await qty.fill('0,5');
 await expect(m.locator('.ot-supplier-action[open] [role=alert]')).toBeEmpty({timeout:1500});
 page.once('dialog',d=>d.dismiss());
 await submit.tap();
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());
 await submit.evaluate(b=>{b.click();b.click()});
 await expect(m).not.toHaveClass(/az-visible/);
 await page.reload();
 const returned=await read(page);
 expect(returned).toHaveLength(4);
 expect(returned.slice(0,3)).toEqual(before);
 expect(returned[3]).toMatchObject({kind:'supplierReturn',purchaseId:'pa',qty:.5,stockCost:50,amount:50,paid:false});
 const expected={issues:[],total:750,rows:[[1.5,15000],[2,60000]]};
 expect(await facts(page)).toMatchObject({...expected,supplier:{credit:50,received:0,receivable:50}});
 m=await card(page);
 await m.getByText(/Возмещение от поставщика/).first().tap();
 const amount=m.getByLabel('Получено от поставщика, ₽');
 await amount.fill('50,01');
 const pay=m.getByRole('button',{name:'Записать возмещение'});
 await pay.tap();
 await expect(m.getByRole('alert').filter({hasText:/сумм|остат/i})).toBeVisible();
 expect(await read(page)).toEqual(returned);
 await amount.fill('20,25');
 await expect(m.locator('.ot-supplier-action[open] [role=alert]')).toBeEmpty({timeout:1500});
 await m.getByLabel('Счёт зачисления').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await pay.evaluate(b=>{b.click();b.click()});
 await expect(m).not.toHaveClass(/az-visible/);
 await page.reload();
 const saved=await read(page);
 expect(saved).toHaveLength(5);
 expect(saved.at(-1)).toMatchObject({kind:'supplierRefund',purchaseId:'pa',returnId:returned[3].id,amount:20.25});
 expect(await facts(page)).toMatchObject({...expected,supplier:{credit:50,received:20.25,receivable:29.75}});
 await page.evaluate(date=>window.otConfirmWarehouseEntry('pa',{receive:true,receiveQty:1,expectedReceived:2,receiptId:'last',receiveOn:date}),date);
 await page.reload();
 expect(await facts(page)).toMatchObject({total:850,rows:[[2.5,25000],[2,60000]],issues:[],supplier:{receivable:29.75}});
});

test('Неоплаченная поставка не открывает возврат, устаревшая карточка не меняет чужую запись',async({page})=>{
 await open(page);
 const key='otkos31_orders_alzex_one_journal_v1';
 const setPaid=paid=>page.evaluate(({key,paid})=>{
  const db=JSON.parse(localStorage.getItem(key));
  db.journal[0].done=db.journal[0].paid=paid;
  const raw=JSON.stringify(db);
  localStorage.setItem(key,raw);
  return raw;
 },{key,paid});
 await setPaid(false);
 await page.reload();
 let m=await card(page);
 await expect(m.getByText('Вернуть поставщику',{exact:true})).toHaveCount(0);
 await setPaid(true);
 await page.reload();
 // The saved route restores this purchase after reload.
 await expect(m).toHaveClass(/az-visible/);
 await m.getByText('Вернуть поставщику',{exact:true}).tap();
 await expect(m.locator('#ot-warehouse-save')).toBeHidden();
 await expect(m.locator('#az-modal-save-top')).toBeHidden();
 await m.getByLabel('Количество к возврату').fill('0,5');
 await m.getByLabel('Причина возврата').fill('Излишек');
 const external=await setPaid(false);
 await m.getByRole('button',{name:'Провести возврат'}).tap();
 await expect(m).toContainText('Данные изменились');
 expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(external);
});

test('Отказ в возврате и возмещении сверх остатка сохраняет обе закупки после перезапуска',async({page})=>{
 await open(page);
 const send=(qty,id)=>page.evaluate(input=>window.otReturnToSupplier(input),{
  purchaseId:'pa',date,location:warehouse,unit:item.unit,qty,id,reason:'Излишек'});
 const before=await read(page);
 await expect(send(1.01,'over')).rejects.toThrow(/для этого заказа/);
 expect(await read(page)).toEqual(before);
 await send(1,'back');
 await page.reload();
 const refund=(amount,id)=>page.evaluate(input=>window.otReceiveSupplierRefund(input),{
  id,returnId:'back',account:'Наличные',date,amount});
 await refund(33.33,'refund-1');
 const first=await read(page);
 await expect(refund(66.68,'overpay')).rejects.toThrow(/возмещения/);
 await expect(refund(33.33,'refund-1')).rejects.toThrow();
 expect(await read(page)).toEqual(first);
 await refund(66.67,'refund-2');
 await page.reload();
 expect(await facts(page)).toMatchObject({issues:[],total:700,rows:[[1,10000],[2,60000]],
  supplier:{credit:100,received:100,receivable:0}});
 const m=await card(page);
 await expect(m.getByText(/Возмещение от поставщика/)).toHaveCount(0);
 await expect(m.getByText('Вернуть поставщику',{exact:true})).toHaveCount(0);
});
