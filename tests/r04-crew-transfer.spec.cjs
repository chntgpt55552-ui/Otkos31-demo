const {test,expect}=require('@playwright/test');
test.use({isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
const date='2026-01-03';
const order={id:'root',status:'В работе',name:'Учебный проект',date,parent:null};
const a={id:'first',name:'А',members:['А1','А2']};
const b={id:'other',name:'Б',members:['Б1']};
const work={id:'w',orderId:order.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',
 done:false,date,wageRecipient:'Бригада: А',brigadeName:a.name,brigadeMembers:a.members,brigadeSplitMode:'equal',wageRateOverride:200};
const budget={id:'wage-plan',kind:'salaryPlan',name:work.name,person:work.wageRecipient,orderId:work.orderId,
 workId:work.id,origin:'Автоматически по продаже работ',price:200,qty:2.5,unit:work.unit,
 amount:500,done:false,paid:false,date,stageWageBudgetV1:true};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,withStock=false){
 await page.addInitScript(({db,crews,tariff})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:crews}));
  localStorage.setItem('otkos31_wage_tariffs_v1',JSON.stringify([tariff]));
 },{db:{schemaVersion:6,devProjectsV1:true,orders:withStock?[{...order,customer:'Учебный заказчик'}]:[order],journal:[work,budget]},crews:[a,b],
    tariff:{person:'Бригада: Б',work:work.name,unit:work.unit,rate:300}});
 await page.goto('http://127.0.0.1:8080/');
 if(withStock)await page.evaluate(({a,b})=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const purchase={id:'crew-stock-purchase',kind:'purchase',qty:6,unit:material.unit,price:25,amount:150,
   done:true,paid:true,location:'Основной склад',date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,
   counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,material.id,null)});
  for(const crew of [a,b])window.otAddStockMove(window.OtObjectStock.movement({id:'crew-stock-move-'+crew.id,
   material,unit:material.unit,qty:2,date:'2026-01-02',from:{type:'main'},to:{type:'brigade',id:crew.id}}));
 },{a,b});
 const chip=page.locator('#ot-status-chips [data-value=all]');
 if(!await chip.isVisible())await page.locator('#ot-status-summary').tap();
 await chip.tap();
 await page.locator('[data-orders-open="root"]').tap();
 await page.locator('#oc-console [data-view=progress]').tap();
 return page.locator('#oc-progress [data-work-id=w]');
}

test('Switching the stage crew does not transfer a typed rate or the payment confirmation',async({page})=>{
 const row=await open(page);
 const before=await read(page);
 await row.getByRole('button',{name:'Отметить этап'}).tap();
 const dialog=page.locator('dialog[open]');
 const crew=dialog.getByLabel('Бригада',{exact:true}),rate=dialog.getByLabel('Тариф этапа');
 await expect(crew).toHaveValue(a.id);
 await expect(rate).toHaveValue('200');
 await rate.fill('333');
 await dialog.getByRole('switch',{name:'Зарплата выплачена'}).check();
 await dialog.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await crew.selectOption(b.id);
 await expect(rate).toHaveValue('300');
 await expect(dialog.getByRole('switch',{name:'Зарплата выплачена'})).not.toBeChecked();
 await expect(dialog.getByLabel('Счёт выплаты')).toBeHidden();
 await crew.selectOption(a.id);
 await expect(rate).toHaveValue('200');
 expect(await read(page)).toEqual(before);
});

test('Two actual stage recipients keep their own rates, members and partial payments',async({page})=>{
 await open(page);
 const before=await read(page);
 const post=(id,brigadeId,qty,rate,amount)=>page.evaluate(({work,date,id,brigadeId,qty,rate,amount})=>{
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'first',qty:1},{brigadeId:'other',qty:1.5}],brigadeIds:['first','other']});
  return window.otCommitBrigadeStage({plan,event:{id,workId:work.id,date,qty,brigadeId},work,rate,
   payment:{account:window.otAccountRegistry.options()[0].id,amount}});
 },{work,date,id,brigadeId,qty,rate,amount});
 const first=await post('s1',a.id,1,200,100);
 expect(first.entries[1].brigadeAllocation.members).toEqual([['А1',5000],['А2',5000]]);
 const partial=await read(page);
 expect(partial.schemaVersion).toBe(6);
 const second=await post('s2',b.id,1.5,300,150);
 expect(second.entries[0]).toMatchObject({brigadeId:b.id,brigadeMembers:b.members,amount:450});
 expect(second.entries[1]).toMatchObject({person:'Бригада: Б',stageWageIdV1:second.entries[0].id,amount:150});
 expect(second.entries[1].brigadeAllocation.members.some(([name])=>a.members.includes(name))).toBe(false);
 const saved=await read(page);
 expect(saved.schemaVersion).toBe(11);
 expect(saved.journal[1]).toEqual(before.journal[1]);
 expect(saved.journal.slice(2,4)).toEqual(partial.journal.slice(2));
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({salaryAccrued:650,salaryPaid:250,salaryOwed:400});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();
 expect(await read(page)).toEqual(saved);
});


test('P0 crew switch protects typed custody, then two crews settle a real purchase and close',async({page})=>{
 test.setTimeout(60000);
 const row=await open(page,true);
 const before=await read(page);
 const purchase=before.journal.find(t=>t.id==='crew-stock-purchase');
 expect(purchase).toMatchObject({kind:'purchase',qty:6,amount:150,done:true,paid:true,stockReceived:true});
 const stock=()=>page.evaluate(({materialId,a,b})=>{
  const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  const item=report.rows.find(r=>r.id===materialId);
  return {total:item.qty,first:item.locations[window.OtObjectStock.brigadeLocation(a.id)]||0,
   other:item.locations[window.OtObjectStock.brigadeLocation(b.id)]||0,
   main:item.locations['Основной склад']||0,issues:report.issues};
 },{materialId:purchase.materialId,a,b});
 expect(await stock()).toEqual({total:6,first:2,other:2,main:2,issues:[]});
 const form=page.locator('dialog.ot-stage');
 const crew=form.getByLabel('Бригада',{exact:true}),rate=form.getByLabel('Тариф этапа');
 const custody=form.getByLabel(/У бригады:/),main=form.getByLabel(/Основной склад:/);
 const openStage=()=>row.getByRole('button',{name:'Отметить этап'}).tap();
 const post=async()=>{
  page.once('dialog',d=>d.accept());
  await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
  await expect(form).toBeHidden();
 };
 await openStage();
 await expect(crew).toHaveValue(a.id);
 await form.getByLabel('Объём работ за этап').fill('1');
 await rate.fill('233');
 await custody.fill('1.25');
 await form.getByText('Другие материалы',{exact:true}).tap();
 await main.fill('0.5');
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Сумма выплаты',{exact:true}).fill('100');
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 const cashAccount=await form.getByLabel('Счёт выплаты').inputValue();
 const switchCrew=async accept=>{
  const prompt=page.waitForEvent('dialog');
  page.once('dialog',d=>accept?d.accept():d.dismiss());
  await crew.selectOption(b.id);
  const message=(await prompt).message();
  expect(message).toContain('Ручной расход');
  expect(message).toContain('1.25');
 };
 await switchCrew(false);
 await expect(crew).toHaveValue(a.id);
 await expect(custody).toHaveValue('1.25');
 await expect(main).toHaveValue('0.5');
 await expect(rate).toHaveValue('233');
 await expect(form.getByLabel('Сумма выплаты',{exact:true})).toHaveValue('100');
 await expect(form.getByLabel('Счёт выплаты')).toHaveValue(cashAccount);
 expect(await read(page)).toEqual(before);
 await switchCrew(true);
 await expect(crew).toHaveValue(b.id);
 await expect(rate).toHaveValue('300');
 await expect(custody).toHaveValue('');
 await expect(main).toBeVisible();
 await expect(main).toHaveValue('0.5');
 await expect(form.getByLabel('Зарплата выплачена')).not.toBeChecked();
 await expect(form.getByLabel('Счёт выплаты')).toBeHidden();
 expect(await read(page)).toEqual(before);
 await custody.fill('1.5');
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Сумма выплаты',{exact:true}).fill('100');
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await post();
 const first=await read(page),wFirst=first.journal.find(t=>t.kind==='salaryPlan'&&t.stageId);
 expect(wFirst).toMatchObject({brigadeId:b.id,qty:1,amount:300});
 expect(first.journal.filter(t=>t.stageId===wFirst.stageId&&t.kind==='stockOut').map(t=>[t.location,t.qty]).sort())
  .toEqual([['brigade:'+b.id,1.5],['Основной склад',0.5]].sort());
 expect(first.journal.find(t=>t.stageWageIdV1===wFirst.id)).toMatchObject({amount:100,person:'Бригада: Б'});
 expect(await stock()).toEqual({total:4,first:2,other:0.5,main:1.5,issues:[]});
 // Reload verifies the first stage before a new crew consumes the remainder.
 await page.reload();expect(await read(page)).toEqual(first);
 await open(page);
 await openStage();await crew.selectOption(a.id);
 await expect(rate).toHaveValue('200');
 await form.getByLabel('Объём работ за этап').fill('1.5');
 await custody.fill('2');
 await form.getByText('Другие материалы',{exact:true}).tap();await main.fill('1.5');
 await form.getByLabel('Зарплата выплачена').check();
 await expect(form.getByLabel('Сумма выплаты',{exact:true})).toHaveValue('300');
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await post();
 expect(await stock()).toEqual({total:0.5,first:0,other:0.5,main:0,issues:[]});
 const stages=(await read(page)).journal.filter(t=>t.kind==='salaryPlan'&&t.stageId);
 expect(stages.map(t=>[t.brigadeId,t.qty,t.amount])).toEqual([[b.id,1,300],[a.id,1.5,300]]);
 const change=async(name,blocked=false)=>{
  await page.locator('#oc-status').tap();
  const picker=page.locator('dialog[open]').last();
  if(blocked){
   await expect(picker.getByRole('button',{name:(name==='Закрыто'?'Закрыть заказ':name)+' · Заблокировано'})).toBeDisabled();
   await picker.getByRole('button',{name:'Отмена',exact:true}).tap();
  }else{
   page.once('dialog',d=>d.accept('Учебная проверка'));
   await picker.getByRole('button',{name:name==='Закрыто'?'Закрыть заказ':name+' · Доступно'}).tap();
   await expect(page.locator('#oc-status')).toHaveText(name);
  }
 };
 await change('Исполнено'); await change('Закрыто',true);
 await page.locator('#oc-console').getByRole('tab',{name:'Финансы',exact:true}).tap();
 await page.locator('#oc-cash-panel [data-pay-stage]').tap();
 const progress=page.locator('#oc-progress');
 await expect(progress.getByLabel('Сумма выплаты').filter({visible:true})).toHaveValue('200');
 await progress.getByLabel('Счёт выплаты').filter({visible:true}).selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await progress.getByRole('button',{name:'Записать выплату'}).filter({visible:true}).tap();
 await expect(progress.getByRole('button',{name:'Записать выплату'})).toBeHidden();
 await change('Закрыто',true);
 await page.locator('#oc-console').getByRole('tab',{name:'Финансы',exact:true}).tap();
 await page.getByRole('button',{name:/Внести оплату/}).tap();
 const modal=page.locator('#az-modal');
 await modal.locator('#az-use-balance').tap();
 await expect(modal.locator('#az-amount')).toHaveValue('2500');
 await expect(modal.locator('#az-purpose')).toHaveValue('Окончательный расчёт');
 await modal.getByRole('button',{name:'Получено',exact:true}).tap();
 await modal.locator('#az-save').tap();await expect(modal).toBeHidden();
 await change('Закрыто');
 const closed=await read(page);
 expect(closed.orders[0].status).toBe('Закрыто');
 expect(closed.journal.filter(t=>t.kind==='stockOut')).toHaveLength(4);
 expect(closed.journal.filter(t=>t.kind==='salaryPay').map(t=>t.amount)).toEqual([100,300,200]);
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({performed:2500,received:2500,
  actualCost:737.5,currentProfit:1762.5,salaryAccrued:600,salaryPaid:600,salaryOwed:0,receivable:0,obligations:0});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();expect(await read(page)).toEqual(closed);
});
