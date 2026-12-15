const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:740},isMobile:true,hasTouch:true});

const date='2026-01-03';
const order={id:'root',status:'В работе',name:'Учебный проект',date,parent:null};
const child={...order,id:'child',name:'Второй этаж',parent:order.id};
const work={id:'w',orderId:child.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',done:false,date};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const enter=page=>page.locator('[data-orders-open="root"]').click();
async function open(page,journal=[work],orders=[order,child]){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[
   {id:'crew',name:'Бригада А',members:['Учебный монтажник']},
  ]}));
 },{schemaVersion:6,devProjectsV1:true,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
 if(orders[0].status==='Просчёт'){
  await page.locator('#ot-status-summary').click();
  await page.locator('#ot-status-chips [data-value=all]').click();
 }
 await enter(page);
 return page.locator('#oc-progress');
}
async function stage(page,host,qty){
 await host.locator('[data-work-id=w]').getByRole('button',{name:'Отметить этап'}).click();
 const form=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 if(qty!==undefined)await form.getByLabel('Объём работ за этап').fill(String(qty));
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 await form.getByLabel('Тариф этапа').fill('240');
 return form;
}
async function post(page,form,accept=true){
 page.once('dialog',d=>accept?d.accept():d.dismiss());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
 if(accept)await expect(form).toHaveCount(0);
}
test('Card and installation share subproject stages, cancellation, balance and reload',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const panel=await open(page);
 const before=await read(page);
 await expect(panel.locator('article')).toHaveCount(0);
 await panel.locator('summary').click();
 await expect(panel).toContainText('Второй этаж');
 await expect(panel).toContainText('Осталось 2,5 п/м');
 expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const first=await stage(page,panel,1);
 await post(page,first,false);
 expect(await read(page)).toEqual(before);
 await post(page,first);
 await expect(panel).toContainText('Выполнено 1 из 2,5 п/м');
 await expect(panel).toContainText('Осталось 1,5 п/м');
 await expect(panel.locator('progress')).toHaveAttribute('value','40');
 await panel.locator('article summary').click();
 await expect(panel.getByText(/Бригада А/)).toContainText('Начислено 240 ₽');
 const partial=await read(page);
 expect(partial.journal).toHaveLength(2);
 expect(partial.journal[1]).toMatchObject({kind:'salaryPlan',workId:work.id,orderId:child.id,amount:240,paid:false,done:true});
 expect(partial.orders).toEqual(before.orders);
 await page.locator('#oc-management>summary').click();
 await page.locator('#oc-constructor').click();
 const wizard=page.locator('#ot-project-constructor');
 await wizard.getByRole('combobox',{name:'Этап конструктора'}).selectOption('works');
 await wizard.locator('[data-constructor-route=installation]').click();
 const installation=page.locator('dialog.ot-constructor-fullscreen[open]');
 await expect(installation).toContainText('Осталось 1,5 п/м');
 const last=await stage(page,installation);
 await expect(last.getByLabel('Объём работ за этап')).toHaveValue('1.5');
 await post(page,last);
 await expect(installation).toContainText('Выполнено 2,5 из 2,5 п/м');
 await expect(installation.getByText('Отметить этап')).toHaveCount(0);
 await installation.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(wizard).toBeVisible();
 await page.goBack();
 await expect(wizard).toHaveCount(0);
 await expect(panel.locator('progress')).toHaveAttribute('value','100');
 const after=await read(page);
 expect(after.journal).toHaveLength(3);
 expect(after.journal[0]).toMatchObject({id:work.id,done:true});
 expect(after.journal[2]).toMatchObject({orderId:child.id,workId:work.id,amount:360,paid:false,qty:1.5});
 await page.goto('http://127.0.0.1:8080/');
 await enter(page);
 await panel.locator('summary').click();
 await expect(panel).toContainText('Этапы · 2');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 expect(await read(page)).toEqual(after);
 expect(errors).toEqual([]);
});

test('No empty work controls before a sale is recorded',async({page})=>{
 const panel=await open(page,[]);
 await expect(panel).toBeHidden();
});

test('Incomplete quantities and locked subprojects cannot be marked from the overview',async({page})=>{
 const panel=await open(page,[work,{...work,orderId:order.id,id:'legacy',unit:''}],
  [order,{...child,status:'Закрыто'}]);
 const before=await read(page);
 await panel.locator('summary').click();
 await expect(panel.locator('[data-work-id=w]')).toContainText('Только просмотр');
 await expect(panel.locator('[data-work-id=legacy]')).toContainText('Сверьте работу');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('A revised plan and a reversed stage stay consistent across the journal and overview',async({page})=>{
 const w={...work,orderId:order.id};
 const panel=await open(page,[w,{id:'earlier',kind:'salaryPlan',stageId:'earlier-stage',orderId:w.orderId,workId:w.id,
  qty:1,amount:80,done:true,name:w.name,unit:w.unit,date}],[order]);
 await panel.locator(':scope > summary').click();
 await expect(panel).toContainText('Осталось 1,5 п/м');
 async function operate(kind){
  await page.locator('#oc-tab-finance').click();
  await page.locator('#oc-operation-menu>summary').click();
  await page.locator('#oc-operation-menu [data-oc-route="order-operation"]').click();
  const dialog=page.locator('.ot-order-operation');
  await dialog.getByLabel('Тип операции').selectOption(kind);
  if(kind==='orderAdjustment')await dialog.getByLabel('Оставшиеся работы').selectOption('cancel');
  await dialog.getByLabel('Причина').fill('Учебная сверка');
  await dialog.getByRole('button',{name:'Предпросмотр'}).click();
  await dialog.getByRole('button',{name:'Провести'}).click();
  await expect(dialog).toHaveCount(0);
  await page.locator('#oc-tab-overview').click();
 }
 await operate('orderAdjustment');
 await expect(panel).toContainText('Выполнено 1 из 1 п/м');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 await operate('executionReversal');
 await expect(panel).toContainText('Осталось 1 п/м');
 await panel.locator('article summary').click();
 await expect(panel.getByText(/Сторно/)).toBeVisible();
 const form=await stage(page,panel);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1');
 await form.getByRole('button',{name:'Закрыть',exact:true}).click();
 expect((await read(page)).journal.map(t=>t.kind)).toEqual(['accrual','salaryPlan','orderAdjustment','executionReversal']);
});

test('An unresolved wage attachment cannot create a duplicate accrual',async({page})=>{
 const panel=await open(page,[work,{id:'manual',orderId:child.id,kind:'salaryPlan',workId:work.id,qty:2.5,
  name:work.name,unit:work.unit,price:200,amount:500,done:false,paid:false,date,person:'Учебный монтажник'}]);
 const before=await read(page);
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await expect(panel).toContainText('Сначала согласуйте существующее плановое начисление зарплаты');
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('First brigade and two stages on a legacy calculation need no journal editor',async({page})=>{
 const w={...work,name:'Ламинированные откосы',qty:30,price:2000,amount:60000,origin:'Просчёт'};
 const wage={id:'old',kind:'salaryPlan',orderId:w.orderId,name:w.name,qty:30,unit:w.unit,price:500,
  origin:'Просчёт',person:'Учебный монтажник',done:false};
 const payment={id:'expected',orderId:w.orderId,kind:'salaryPay',person:wage.person,amount:15000,done:false,date};
 const panel=await open(page,[w,wage,payment]);
 const before=await read(page);
 await page.evaluate(()=>window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({person:['Сотрудник']})));
 await panel.locator(':scope > summary').click();
 const action=panel.getByRole('button',{name:'Отметить этап'});
 await action.click();
 const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 await expect(form.getByLabel('Тариф этапа')).toHaveValue('500');
 await expect(form.getByRole('button',{name:'Подтвердить и начислить'})).toBeDisabled();
 await form.getByLabel('Название бригады').fill('Новая бригада');
 await form.getByRole('button',{name:'Сохранить бригаду'}).click();
 const id=await form.getByLabel('Бригада',{exact:true}).inputValue();
 expect(id).toBeTruthy();
 expect(await page.evaluate(()=>window.otDirectoryAPI.read().person)).toEqual(['Сотрудник']);
 await form.getByRole('button',{name:'Частично'}).click();
 await form.getByLabel('Объём работ за этап').fill('12');
 await expect(form).toContainText('Останется 18 п/м');
 expect(await form.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await post(page,form,false);
 expect(await read(page)).toEqual(before);
 await post(page,form);
 const partial=await read(page);
 expect(partial.journal).toHaveLength(4);
 expect(partial.journal[1]).toMatchObject({id:'old',workId:w.id,stageWageBudgetV1:true,amount:15000,
  stageBudgetSourceV1:{origin:'Просчёт'},done:false});
 expect(partial.journal[2]).toEqual(payment);
 expect(partial.journal[3]).toMatchObject({workId:w.id,stageWageBudgetId:wage.id,qty:12,brigadeId:id,amount:6000,paid:false});
 await expect(panel).toContainText('Осталось 18 п/м');
 await action.click();
 await form.getByRole('button',{name:'Полностью'}).click();
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('18');
 await expect(form.getByLabel('Тариф этапа')).toHaveValue('500');
 await form.getByLabel('Бригада',{exact:true}).selectOption(id);
 await post(page,form);
 await expect(action).toHaveCount(0);
 const after=await read(page);
 expect(after.journal[0].done).toBe(true);
 expect(after.journal[1]).toEqual(partial.journal[1]);
 expect(after.journal[2]).toEqual(payment);
 expect(after.journal.filter(t=>t.stageId).map(t=>t.amount)).toEqual([6000,9000]);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();
 expect(await read(page)).toEqual(after);
});

for(const mode of ['ambiguous','paid'])test('No accidental relink of '+mode+' legacy wages',async({page})=>{
 const w={...work,origin:'Просчёт'};
 const wage={id:'old',orderId:w.orderId,kind:'salaryPlan',name:w.name,qty:w.qty,unit:w.unit,price:200,origin:'Просчёт',
  person:'Учебный монтажник',done:false};
 const other=mode==='ambiguous'?{...wage,id:'other'}:{id:'paid',kind:'salaryPay',orderId:w.orderId,person:wage.person,
  amount:200,paid:true,done:true,date};
 const panel=await open(page,[w,wage,other]);
 const before=await read(page);
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await expect(panel).toContainText('Повторное начисление заблокировано');
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('Stage correction opens for the exact subproject stage and preserves the original wage',async({page})=>{
 const panel=await open(page);
 await panel.locator(':scope > summary').click();
 await post(page,await stage(page,panel,1));
 await post(page,await stage(page,panel,1.5));
 const before=await read(page);
 await panel.locator('article summary').click();
 await panel.getByRole('button',{name:'Сторнировать этап'}).last().click();
 const form=page.locator('.ot-order-operation');
 await expect(form.getByLabel('Исходная запись')).toHaveValue(before.journal[2].id);
 await expect(form.getByLabel('Исходная запись')).toBeDisabled();
 await expect(form).toContainText('Начисленная зарплата 360 ₽ также сохранится');
 await form.getByLabel('Причина').fill('Ошибка в объёме');
 await form.getByRole('button',{name:'Предпросмотр'}).click();
 await form.getByRole('button',{name:'Провести'}).click();
 await expect(form).toHaveCount(0);
 await expect(panel).toContainText('Второй этаж');
 await expect(panel).toContainText('Осталось 1,5 п/м');
 const after=await read(page);
 expect(after.journal.slice(0,3)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'executionReversal',executionId:before.journal[2].id,qty:1.5});
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 const next=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 await expect(next).toContainText('После сторно прежняя зарплата сохранена');
 await expect(next.getByLabel('Тариф этапа')).toBeEmpty();
});

const planned={...order,counterparty:'Учебный заказчик',quoteDraftsV1:{mode:'simple',vat:0,fee:10,
 simple:[['Белые откосы','п/м',10,1000]]},importedCostsV1:[['Монтаж','п/м',10,300],['Пена','баллон',2,500],['Транспорт','усл.',1,200]]};
test('Constructor review starts a job once, both ledgers follow two real stages without cash or stock side effects',async({page})=>{
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const panel=await open(page,[],[planned]);
 await page.locator('#oc-tab-finance').click();
 await expect(page.locator('[data-plan-preview]')).toBeVisible();
 expect((await read(page)).journal).toEqual([]);
 await page.locator('#oc-tab-overview').click();
 await page.locator('#oc-management>summary').click();
 await page.locator('#oc-constructor').click();
 const wizard=page.locator('#ot-project-constructor');
 await wizard.getByRole('combobox',{name:'Этап конструктора'}).selectOption('review');
 await expect(wizard.locator('[data-constructor-route="sills"]')).toHaveCount(0);
 const start=wizard.getByRole('button',{name:'Подтвердить план работ'});
 await start.scrollIntoViewIfNeeded();
 await expect(start).toBeVisible();
 page.once('dialog',d=>d.dismiss());await start.click();
 expect((await read(page)).journal).toHaveLength(0);
 page.once('dialog',d=>d.accept());await start.click();
 await expect(wizard).toHaveCount(0);
 await expect(panel).toBeVisible();
 const fresh=await read(page);
 expect(fresh.journal.map(t=>t.kind)).toEqual(['accrual','salaryPlan','materialPlan']);
 const totals=()=>page.evaluate(()=>window.otFinancialSummary('root'));
 expect(await totals()).toMatchObject({accrued:10000,performed:0,salaryAccrued:0,salaryOwed:0,received:0,finalMargin:4800});
 await expect(page.locator('#oc-forecast-link')).toContainText('Прибыль по заказу');
 await expect(page.locator('#oc-forecast-link')).toContainText(/4\s?800/);
 const [sale,budget,material]=fresh.journal;
 const check=async(qty,amount)=>{
  if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
  await panel.getByRole('button',{name:'Отметить этап'}).click();
  const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
  await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
  await expect(form.getByLabel('Тариф этапа')).toHaveValue('300');
  if(qty===4)await form.getByRole('button',{name:'Частично'}).click();
  await form.getByLabel('Объём работ за этап').fill(String(qty));
  await post(page,form);
  expect(await totals()).toMatchObject({performed:amount,salaryAccrued:amount*.3,salaryOwed:amount*.3,received:0,salaryPaid:0,finalMargin:4800});
  await page.locator('#oc-tab-finance').click();
  const ledger=page.locator('#az-content');
  await expect(ledger).toContainText(amount===4000?'Частично · 4 из 10':'Исполнено');
  await expect(ledger.locator('.ot-automatic-row [data-check]')).toHaveCount(0);
  await page.locator('#az-app [data-mode=list]').click();
  await expect(ledger).toContainText('Потребность · не списано');
  await expect(ledger).toContainText(amount===4000?'Остаток плана 6 п/м':'План исполнен');
  await page.locator('#az-app [data-mode=tree]').click();
  await page.locator('#oc-tab-overview').click();
 };
 await check(4,4000);await check(6,10000);
 const after=await read(page);
 expect(after.journal).toHaveLength(5);
 expect(after.journal[0]).toEqual({...sale,done:true});
 expect(after.journal.slice(1,3)).toEqual([budget,material]);
 expect(after.orders).toEqual(fresh.orders);
 await page.goto('http://127.0.0.1:8080/');await enter(page);
 await panel.locator(':scope > summary').click();
 await expect(panel.getByRole('button',{name:'Отметить этап'})).toHaveCount(0);
 await expect(panel.locator('.oc-plan-start')).toHaveCount(0);
 expect(await read(page)).toEqual(after);
 expect(errors).toEqual([]);
});
test('Confirmed status reads the same plan and cancellation is read-only',async({page})=>{
 const panel=await open(page,[],[{...planned,status:'Просчёт'}]);
 const before=await read(page);
 await page.locator('#oc-status').click();
 const action=page.getByRole('button',{name:'В работе · Доступно',exact:true});
 page.once('dialog',d=>d.dismiss());await action.click();
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await action.click();
 await expect(panel).toBeVisible();
 const after=await read(page);
 expect(after.journal.map(t=>t.kind)).toEqual(['accrual','salaryPlan','materialPlan']);
 expect(after.orders[0].status).toBe('В работе');
 expect(after.orders[0].statusHistory.at(-1)).toMatchObject({from:'Просчёт',to:'В работе'});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});
