const {test,expect}=require('@playwright/test');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});

for(const partial of [false,true])test('Two measured openings, staged stock, '+(partial?'partial wage in the same form':'deferred wage')+' and final payment close one order exactly once',async({page,context},testInfo)=>{
 const compact=testInfo.project.name!=='Detailed';
 test.setTimeout(60000);
 // Synthetic stock prices intentionally differ from the plan. Profit must follow the actual issues.
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  const stock=[['Сэндвич 1500×3000',1,1000],['Пена SOUDAL',1,200],['Cosmofen Plus',1,300],
   ['Малярная лента',1,100],['Мешки',2,10],['F-профиль',6,50]];
  const materialsV1=stock.map(([name],i)=>({id:'m'+i,name,unit:i?'шт.':'лист'}));
  const date='2026-01-02';
  const journal=stock.map(([name,qty,price],i)=>({id:'s'+i,kind:'purchase',orderId:null,date,name,
   materialId:materialsV1[i].id,qty,unit:materialsV1[i].unit,price,amount:qty*price,done:true,paid:true,
   stockReceived:true,stockReceivedOn:date,location:'Основной склад',account:'Наличные'}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[],journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1}));
 });
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const tap=(name,root=page)=>root.getByRole('button',{name,exact:true}).tap();
 const section=async name=>{
  await page.locator('#oc-console').getByRole('tab',{name,exact:true}).tap();
  if(compact&&name==='Финансы'&&await page.locator('#r06-money-tools').getAttribute('aria-expanded')==='false')
   await page.locator('#r06-money-tools').tap();
 };
 const panel=page.locator('#oc-progress'),form=page.locator('dialog.ot-stage');
 const modal=page.locator('#az-modal'),dialog=page.locator('dialog[open]').last();
 const confirmNext=(type,text='Проверено')=>page.once('dialog',async d=>{
  if(d.type()!==type){await d.dismiss();throw Error('Unexpected '+d.type()+': '+d.message());}
  await d.accept(text);
 });
 const payment=async(amount,purpose)=>{
  await section('Финансы');
  await page.getByRole('button',{name:/Внести оплату/}).tap();
  if(purpose==='Аванс')await modal.locator('#az-amount').fill(String(amount));
  else await modal.locator('#az-use-balance').tap();
  await expect(modal.locator('#az-amount')).toHaveValue(String(amount));
  await expect(modal.locator('#az-purpose')).toHaveValue(purpose);
  await tap('Получено',modal);
  await modal.locator('#az-save').tap();
  await expect(modal).toBeHidden();
 };
 const change=async(name,blocked)=>{
  await page.locator('#oc-status').tap();
  if(blocked){
   await expect(dialog.getByRole('button',{name:(name==='Закрыто'?'Закрыть заказ':name)+' · Заблокировано'})).toBeDisabled();
   await tap('Отмена',dialog);
  }else{
   confirmNext('prompt');
   await tap(name==='Закрыто'?'Закрыть заказ':name+' · Доступно',dialog);
   await expect(page.locator('#oc-status')).toHaveText(name);
  }
 };
 await page.goto('http://127.0.0.1:8080/');
 confirmNext('prompt','Учебный цикл');
 await page.locator('#ot-project-fab').tap();
 if(compact&&await page.locator('#r06-windows').isVisible())await page.locator('#r06-windows>summary').tap();
 await tap('Ввести замеры');
 for(const [name,value] of [['Высота, мм','1500'],['Ширина, мм','2000'],['Глубина откоса, мм','200'],['Одинаковых окон, шт.','2']])
  await dialog.getByLabel(name,{exact:true}).fill(value);
 await tap('Сохранить замеры');
 await tap('Указать цену работ');
 await page.locator('[data-quote-draft]').first().getByLabel('Цена, ₽',{exact:true}).fill('1000');
 await tap('Сохранить черновик и вернуться');
 await tap('Указать заказчика');
 confirmNext('prompt','Учебный заказчик');
 await tap('+ Создать');
 expect((await read()).journal).toHaveLength(6);
 confirmNext('confirm');
 await tap('Передать в работу');
 await expect(page.locator('#oc-plan-link small')).toHaveText('Себестоимость по плану');
 await payment(4000,'Аванс');
 await section('Ход работ');
 for(let i=1;i<=2;i++){
  await expect(panel.getByRole('button',{name:'Конструкции',exact:true})).toHaveAttribute('aria-pressed','true');
  const fact=panel.locator('[data-progress-fact]').first();
  await expect(fact).toHaveAttribute('min','1');
  if(compact){
   await expect(page.locator('#r06-percent')).toHaveText(i===1?'0%':'50%');
   await panel.locator('.r06-work-row').first().tap();
  }
  await fact.fill('1');
  await tap('Отметить этап');
  if(i===1){
   await form.getByLabel('Название бригады').fill('Учебная');
   await tap('Сохранить бригаду',form);
  }else if(partial){
   // A second crew executes the second opening; the first crew's partial
   // payment and material history must remain independent.
   await form.getByRole('button',{name:'Добавить бригаду',exact:true}).tap();
   await form.getByLabel('Название бригады').fill('Учебная Б');
   await tap('Сохранить бригаду',form);
   await form.getByLabel('Тариф этапа').fill('300');
  }
  const facts=form.locator('[data-stage-material-facts]');
  await facts.locator('summary').tap();
  const bag=facts.locator('.oc-expense-line').filter({hasText:'Мешки'});
  await expect(bag).toContainText('План 2 шт.');
  await expect(bag).toContainText('Факт '+(i===1?'0':'1')+' шт.');
  await expect(bag).toContainText('Остаток плана '+(i===1?'2':'1')+' шт.');
  await facts.locator('summary').tap();
  await tap('Заполнить по спецификации',form);
  await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5');
  if(i===2||partial){
   await form.getByLabel('Зарплата выплачена').tap();
   await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
   const paymentAmount=form.getByLabel('Сумма выплаты',{exact:true});
   await expect(paymentAmount).toHaveValue('1500');
   if(i===1){
    const before=await read();
    await paymentAmount.fill('1500.01');
    const invalid=page.waitForEvent('dialog');
    confirmNext('alert');
    await tap('Подтвердить и начислить',form);
    expect((await invalid).message()).toContain('в пределах начисления');
    expect(await read()).toEqual(before);
    await paymentAmount.fill('500.25');
    await expect(form.locator('[data-stage-money]')).toContainText('999,75 ₽');
    const cancel=page.waitForEvent('dialog');
    page.once('dialog',d=>d.dismiss());
    await tap('Подтвердить и начислить',form);
    expect((await cancel).message()).toContain('500,25 ₽');
    expect(await read()).toEqual(before);
   }
  }
  confirmNext('confirm');
  await tap('Подтвердить и начислить',form);
  await expect(form).toBeHidden();
  const issues=(await read()).journal.filter(t=>t.kind==='stockOut');
  expect(issues).toHaveLength(6*i);
  expect(new Set(issues.map(t=>t.stageId)).size).toBe(i);
  if(i===1){
   if(partial){
    const snap=await read();
    const [stageWage]=snap.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId);
    expect(stageWage.amount).toBe(1500);
    expect(snap.journal.filter(t=>t.kind==='salaryPay')).toMatchObject([{amount:500.25,stageWageIdV1:stageWage.id}]);
   }
   await change('Исполнено',true);
  }
 }
 await change('Исполнено');
 const costs=page.locator('#oc-plan-link');
 await expect(costs.locator('b')).toHaveText('4 920,00 ₽');
 await expect(page.locator('#oc-forecast-link b')).toHaveText('5 080,00 ₽');
 await expect(page.locator('#oc-plan-basis')).toHaveText('Факт по журналу');
 if(compact)await section('Финансы');else await costs.tap();
 await expect(page.locator('#oc-console-finance')).toHaveAttribute('aria-selected','true');
 await change('Закрыто',true);
 await section('Финансы');
 await page.locator('#oc-cash-panel [data-pay-stage]').tap();
 await expect(panel.getByLabel('Сумма выплаты')).toHaveValue(partial?'999.75':'1500');
 await panel.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 const confirmation=page.waitForEvent('dialog');
 confirmNext('confirm');
 await tap('Записать выплату',panel);
 await expect(page.getByRole("button",{name:"Записать выплату"})).toBeHidden();
 expect((await confirmation).message()).toContain('Проёмы № 1');
 await change('Закрыто',true);
 await payment(6000,'Окончательный расчёт');
 await change('Закрыто');
 await expect(costs.locator('b')).toHaveText('4 920,00 ₽');
 await expect(page.locator('#oc-margin-link b')).toHaveText('50,80 %');
 const closed=await read();
 expect(closed.orders).toHaveLength(1);
 const wages=closed.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId);
 const links=closed.journal.filter(t=>t.kind==='salaryPay').map(t=>t.stageWageIdV1);
 expect(wages).toHaveLength(2);
 expect(new Set(wages.map(w=>w.brigadeId)).size).toBe(partial?2:1);
 expect(links.sort()).toEqual((partial?[wages[0].id,...wages.map(t=>t.id)]:wages.map(t=>t.id)).sort());
 expect(closed.journal.filter(t=>t.kind==='salaryPay').reduce((n,t)=>n+t.amount,0)).toBe(3000);
 await page.reload();
 expect(await read()).toEqual(closed);
 const result=await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  return {summary:window.otJointAnalytics(db.orders[0].id).summary,issues:window.otJournalIntegrity(db),
   stock:window.otStockReport(db.journal,window.otMaterialCore.read().items)};
 });
 expect(result.summary).toMatchObject({performed:10000,received:10000,receivable:0,obligations:0,salaryPaid:3000,
  actualCost:4920,currentProfit:5080});
 expect(result.issues).toEqual([]);
 expect(result.stock.issues).toEqual([]);
 expect(result.stock.rows.map(row=>row.qty)).toEqual([0,0,0,0,0,0]);
 if(partial){
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  expect(await read()).toEqual(closed);
  await context.setOffline(false);
 }
});
