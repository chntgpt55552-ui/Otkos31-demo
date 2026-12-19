'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:780},isMobile:true,hasTouch:true});

test('Nested R06 order from measurement to closing and reopening with two quotes and two crews',async({page,context})=>{
 test.setTimeout(80000);
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  const date='2026-03-08';
  const project=(id,name,parent,status='В работе')=>({id,name,parent,status,date,customer:'Учебный заказчик'});
  const orders=[project('root','Объект',null),project('floor','Этаж','root'),project('room','Кабинет','floor','Просчёт')];
  const stock=[['Сэндвич 1500×3000',1,1000],['Пена SOUDAL',1,200],['Cosmofen Plus',1,300],
   ['Малярная лента',1,100],['Мешки',3,10],['F-профиль',6,50]];
  const materialsV1=stock.map(([name],i)=>({id:'m'+i,name,unit:i?'шт.':'лист'}));
  const brigadesV1=['А','Б'].map(name=>({id:name,name,members:['Монтажник '+name]}));
  const journal=stock.map(([name,qty,price],i)=>({id:'s'+i,kind:'purchase',orderId:null,date,name,
   materialId:materialsV1[i].id,qty,unit:materialsV1[i].unit,price,amount:qty*price,done:true,paid:true,
   stockReceived:true,stockReceivedOn:date,location:'Основной склад',account:'Наличные'}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1,brigadesV1}));
 });
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const tap=(name,node=page)=>node.getByRole('button',{name,exact:true}).tap();
 const card=page.locator('#ot-order-card'),dialog=page.locator('dialog[open]').last();
 const tab=name=>card.getByRole('tab',{name,exact:true}).tap();
 const confirm=()=>page.once('dialog',d=>d.accept('Учебная проверка'));
 const change=async(name,action=name+' · Доступно')=>{
  await card.locator('#oc-status').tap();
  confirm();
  await tap(action,dialog);
  await expect(card.locator('#oc-status')).toHaveText(name);
 };
 const pay=async(amount,purpose)=>{
  await tab('Финансы');
  await tap('Внести оплату По проекту',card);
  const modal=page.locator('#az-modal');
  await modal.locator('#az-amount').fill(String(amount));
  await expect(modal.locator('#az-purpose')).toHaveValue(purpose);
  await tap('Получено',modal);
  await modal.locator('#az-save').tap();
  await expect(modal).toBeHidden();
  const receipts=card.locator('[data-oc-fin=payments]');
  await expect(receipts.locator('b')).toHaveText('0 ₽');
  await expect(receipts).toContainText(amount===4000?'По проекту 4 000 ₽':'По проекту 10 000 ₽');
  await expect(card.locator('[data-oc-fin=receivable] b')).toHaveText(amount===4000?'6 000 ₽':'0 ₽');
 };
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open=root]').tap();
 for(const child of ['Этаж','Кабинет']){
  const children=card.locator('#r06-children');
  await expect(children.locator('#r06-count')).toHaveText('1');
  if(await children.getAttribute('open')===null)await children.locator('summary').tap();
  await tap(child,children);
 }
 await tab('Ход работ');
 await tap('Ввести замеры',card);
 for(const [name,value] of [['Высота, мм','1500'],['Ширина, мм','2000'],['Глубина откоса, мм','200'],['Одинаковых окон, шт.','2']])
  await dialog.getByLabel(name,{exact:true}).fill(value);
 await tap('Сохранить замеры',dialog);
 await tap('Указать цену работ',card);
 await dialog.getByLabel('Цена, ₽',{exact:true}).fill('1000');
 await tap('Сохранить черновик и вернуться',dialog);
 await tab('Расчёт');
 const sheet=card.locator('#oc-sheet');
 await sheet.locator('[data-r06-section=quote]').tap();
 const modes=sheet.getByRole('group',{name:'Форма КП',exact:true});
 for(const mode of ['Простое','Расширенное']){
  if(mode==='Расширенное'){
   await tap(mode,modes);
   await tap('Взять позиции простого КП',dialog);
  }
  await tap('КП для клиента',sheet);
  await expect(dialog).toContainText('Итого: 10 000,00 ₽');
  await tap('Закрыть',dialog);
 }
 await tap('Сохранить черновик',sheet);
 const draft=(await read()).orders.find(o=>o.id==='room').quoteDraftsV1;
 expect(draft.extended).toEqual(draft.simple);
 expect((await read()).journal).toHaveLength(6);
 await tab('Ход работ');
 confirm();
 await tap('Передать в работу',card);
 await pay(4000,'Аванс');
 for(const [crew,rate] of [['А',300],['Б',350]]){
  await tab('Ход работ');
  await card.locator('.r06-work-row').tap();
  await card.locator('[data-progress-fact]').first().fill('1');
  await tap('Отметить этап',card);
  await dialog.getByLabel('Бригада',{exact:true}).selectOption(crew);
  await dialog.getByLabel('Тариф этапа').fill(String(rate));
  await tap('Заполнить по спецификации',dialog);
  await dialog.getByLabel('Зарплата выплачена').tap();
  await dialog.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
  await expect(dialog.getByLabel('Сумма выплаты',{exact:true})).toHaveValue(String(rate*5));
  confirm();
  await tap('Подтвердить и начислить',dialog);
  await expect(dialog).toHaveCount(0);
  const snapshot=await read();
  await page.reload();
  expect(await read()).toEqual(snapshot);
 }
 await change('Исполнено');
 await card.locator('#oc-status').tap();
 await expect(dialog.getByText('Закрыть заказ · Заблокировано')).toBeDisabled();
 await tap('Отмена',dialog);
 await pay(6000,'Окончательный расчёт');
 await change('Закрыто','Закрыть заказ');
 const closed=await read();
 await change('Исполнено');
 await change('Закрыто','Закрыть заказ');
 expect((await read()).journal).toEqual(closed.journal);
 for(const parent of ['floor','root']){
  await card.locator('#oc-back').tap();
  await expect(card).toHaveAttribute('data-card-order',parent);
  await change('Исполнено');
  await change('Закрыто','Закрыть заказ');
 }
 const final=await read();
 expect(final.orders.map(o=>o.status)).toEqual(['Закрыто','Закрыто','Закрыто']);
 expect(final.orders.find(o=>o.id==='room').quoteDraftsV1).toEqual(draft);
 expect(final.journal).toEqual(closed.journal);
 expect(final.journal.filter(t=>t.kind==='payment').map(t=>[t.orderId,t.amount])).toEqual([['root',4000],['root',6000]]);
 expect(final.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId).map(t=>[t.orderId,t.brigadeId,t.amount]))
  .toEqual([['room','А',1500],['room','Б',1750]]);
 expect(final.journal.filter(t=>t.kind==='stockOut')).toHaveLength(12);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);
 await page.reload();
 expect(await read()).toEqual(final);
 const result=await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  const stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {summary:window.otJointAnalytics('root').summary,issues:window.otJournalIntegrity(db),
   remaining:stock.rows.filter(r=>r.qty).map(r=>[r.name,r.qty,r.value]),stockIssues:stock.issues};
 });
 expect(result.issues).toEqual([]);
 expect(result.stockIssues).toEqual([]);
 expect(result.remaining).toEqual([['Мешки',1,10]]);
 expect(result.summary).toMatchObject({performed:10000,received:10000,receivable:0,obligations:0,salaryPaid:3250,
  actualCost:5170,currentProfit:4830});
});
