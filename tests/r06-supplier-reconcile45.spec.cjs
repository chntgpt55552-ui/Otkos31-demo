'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад';
const item={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,parent)=>({id,parent,name:parent?'Секция':'Корпус',status:'В работе',date});
const line={name:item.name,materialId:item.id,unit:item.unit,materialBaseUnit:item.unit,materialFactor:1,date,location};
const buy=(id,owner,price,paid=true)=>({...line,id,kind:'purchase',qty:3,price,amount:3*price,
 procurementOrderIdV1:owner,paid,done:paid,stockReceived:false,account:'Наличные',
 counterparty:'Учебный поставщик',stockReceiptsV1:[{id:'del-'+id,qty:2,date}]});
const read=page=>page.evaluate(()=>window.otStockJournal());
async function start(page,paid=true){
 const orders=[order('root',null),order(21,'root'),order(22,'root')];
 const journal=[buy('a',21,100),buy('b',22,300,paid),buy('c',21,300),
  {...line,kind:'materialPlan',id:'plan',qty:3,orderId:21,price:100,amount:300,done:false,paid:false}];
 await page.addInitScript(({item,orders,journal})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item]}));
 },{item,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(input=>window.otReturnToSupplier(input),{
  id:'back',purchaseId:'a',qty:1,location,unit:item.unit,date,reason:'Излишек'});
 await page.reload();
}
async function expenses(page){
 await page.locator('#ot-module-nav [data-module=finance]').tap();
 const panel=page.locator('#ot-module-page');
 const group=panel.locator('summary').filter({hasText:/^Расходы ·/}).locator('..');
 await group.locator('summary').tap();
 return {panel,group,modal:page.locator('#az-modal')};
}
const accounts=panel=>panel.locator('section').filter({hasText:'Денежные счета'}).first();
test('Зачисление от поставщика сразу обновляет счёт, обороты и открытое дерево без повторной записи',async({page})=>{
 await start(page);
 const {panel,group,modal}=await expenses(page);
 await expect(accounts(panel)).toContainText(/-2\s?100,00\s₽/);
 await group.locator('.ot-finance-journal-row').filter({hasText:'300 ₽'}).first().tap();
 await modal.getByText(/Возмещение от поставщика/).first().tap();
 await modal.getByLabel('Получено от поставщика, ₽').fill('20');
 await modal.getByLabel('Счёт зачисления').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await modal.getByRole('button',{name:'Записать возмещение'}).tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 await expect(group).toHaveAttribute('open','');
 await expect(panel.locator('[data-module-metric=balance] dd')).toHaveText(/-2\s?080,00 ₽/);
 await expect(accounts(panel)).toContainText(/-2\s?080,00\s₽/,{timeout:2000});
 await expect(panel).toContainText('Поступления: 20 ₽');
 const income=panel.locator('summary').filter({hasText:/^Доходы ·/});
 await expect(income).toHaveText('Доходы · 1 · 20 ₽');
 await income.tap();
 const refund=panel.locator('.ot-finance-journal-row').filter({hasText:'Возмещение от поставщика'});
 await expect(refund).toContainText('Секция · № 21');
 await expect(group.locator('.ot-finance-journal-row').filter({hasText:'Секция · № 22'})).toHaveCount(1);
 const journal=await read(page);
 expect(journal).toHaveLength(6);
 expect(journal.at(-1)).toMatchObject({kind:'supplierRefund',amount:20,purchaseId:'a',returnId:'back'});
 await refund.tap();
 expect(await modal.locator('input,textarea').evaluateAll(a=>a.map(e=>e.value))).toContain('Секция · № 21');
 await page.reload();
 expect(await read(page)).toEqual(journal);
 expect(await page.evaluate(()=>window.otSupplierReport())).toMatchObject({credit:100,received:20,receivable:80,issues:[]});
});
test('В возврате сумма поставщика отделена от оценки склада, учтено только своё возмещение',async({page})=>{
 await start(page);
 await page.evaluate(date=>window.otReceiveSupplierRefund({id:'refund',returnId:'back',account:'Наличные',amount:20,date}),date);
 const journal=await read(page);
 expect(journal[4]).toMatchObject({stockCost:200,amount:100,valuationDifference:-100});
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const panel=page.locator('#ot-module-page');
 await panel.getByRole('button',{name:'Транзакции Подоконник ПВХ'}).tap();
 const rows=panel.locator('.ot-stock-journal-row');
 const row=rows.filter({hasText:'Возврат поставщику'});
 await expect(row).toContainText('Секция · № 21',{timeout:2000});
 await expect(rows).toHaveCount(4);
 await row.tap();
 const modal=page.locator('#az-modal');
 const field=name=>modal.getByText(name,{exact:true}).locator('..').locator('input,textarea');
 await expect(field('Заказ закупки')).toHaveValue('Секция · № 21');
 await expect(field('Возврат по закупке, ₽')).toHaveValue('100');
 await expect(field('Себестоимость, ₽')).toHaveValue('200');
 await expect(field('Получено, ₽')).toHaveValue('20');
 await expect(field('Осталось получить, ₽')).toHaveValue('80');
 expect(await read(page)).toEqual(journal);
});
test('Оплата второй секции из финансов меняет счёт и статус без потери раскрытых разделов',async({page})=>{
 await start(page,false);
 const {panel,group,modal}=await expenses(page);
 const analytics=panel.locator('summary').filter({hasText:'Аналитика по видам работ'});
 await analytics.tap();
 const row=group.locator('.ot-finance-journal-row').filter({hasText:'Не оплачено'});
 await expect(row).toHaveCount(1);
 await row.tap();
 await modal.getByLabel('Оплачено',{exact:true}).check();
 await modal.locator('#ot-warehouse-save').tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 await expect(accounts(panel)).toContainText(/-2\s?100,00\s₽/,{timeout:2000});
 await expect(row).toHaveCount(0);
 await expect(group).toHaveAttribute('open','');
 await expect(analytics.locator('..')).toHaveAttribute('open','');
 expect((await read(page))[1]).toMatchObject({procurementOrderIdV1:22,paid:true,stockReceived:false});
});
