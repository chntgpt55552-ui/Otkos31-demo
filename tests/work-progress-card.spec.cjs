const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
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

test('The same overview leads from an empty estimate to measurement without posting work',async({page})=>{
 const panel=await open(page,[],[{...order,status:'Просчёт'}]);
 const before=await read(page);
 for(const id of ['oc-profit','oc-progress','oc-add-window','oc-opening-kit','oc-photos','oc-management'])
  await expect(page.locator('#'+id)).toBeVisible();
 await panel.locator(':scope > summary').tap();
 await expect(panel).toContainText('замер');
 await expect(panel.getByRole('button',{name:/Отметить/})).toHaveCount(0);
 await page.getByRole('button',{name:'Ввести замеры',exact:true}).tap();
 await expect(page.locator('dialog[open]').last()).toBeVisible();
 await page.goBack();
 await expect(panel).toHaveJSProperty('open',true);
 await page.locator('#oc-opening-kit').tap();
 await expect(page.locator('dialog.ok-kit[open]')).toBeVisible();
 await page.goBack();
 expect(await read(page)).toEqual(before);
});

const measured={...order,status:'Просчёт',counterparty:'Учебный заказчик',
 windowTypes:[{id:'type1',name:'Окно',mode:'simple',geometry:'rectangle',
 width:2000,height:1500,depth:200,count:2,
 parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,geometry:'straight',length:i===2?2000:1500,depth:200}))}]};
test('Measured estimate to first partial stage from Work progress with no manual ledger entry',async({page})=>{
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 const panel=await open(page,[],[measured]);
 const before=await read(page);
 await panel.locator(':scope > summary').tap();
 const prepare=panel.getByRole('button',{name:'Указать цену работ'});
 await prepare.tap();
 const quote=page.locator('dialog[data-order-planning][open]');
 const line=quote.locator('[data-quote-draft]').first();
 await expect(line.getByLabel('Количество')).toHaveValue('10');
 await expect(line.getByLabel('Количество')).toHaveAttribute('readonly','');
 await expect(quote.getByRole('button',{name:'Сохранить черновик и вернуться'})).toBeInViewport();
 await line.getByLabel('Цена, ₽').fill('0');
 await quote.getByRole('button',{name:'Сохранить черновик и вернуться'}).tap();
 await expect(quote.getByRole('status').last()).toContainText('Укажите цену');
 expect(await read(page)).toEqual(before);
 await line.getByLabel('Цена, ₽').fill('1000');
 await page.goBack();
 await expect(panel).toHaveJSProperty('open',true);
 expect(await read(page)).toEqual(before);
 await prepare.tap();
 await line.getByLabel('Цена, ₽').fill('1000');
 await quote.getByRole('button',{name:'Сохранить черновик и вернуться'}).tap();
 await expect(quote).toHaveCount(0);
 const draft=await read(page);
 expect(draft.journal).toEqual([]);
 expect(draft.orders[0].status).toBe('Просчёт');
 expect(draft.orders[0].quoteDraftsV1.simple).toEqual([['Белые откосы','п/м',10,1000]]);
 const start=panel.getByRole('button',{name:'Передать в работу'});
 page.once('dialog',d=>d.dismiss());await start.tap();
 expect(await read(page)).toEqual(draft);
 page.once('dialog',d=>d.accept());await start.tap();
 const active=await read(page);
 expect(active.orders[0].status).toBe('В работе');
 expect(active.journal.filter(t=>t.kind==='accrual')).toHaveLength(1);
 expect(active.journal.every(t=>!t.done)).toBe(true);
 await panel.getByRole('button',{name:'Отметить этап'}).tap();
 const form=page.locator('dialog.ot-stage');
 await form.getByLabel('Количество проёмов').fill('1');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5');
 await form.getByLabel('Тариф этапа').fill('300');
 await post(page,form);
 await expect(panel).toContainText('1 из 2');
 const after=await read(page);
 expect(after.journal.filter(t=>t.kind==='salaryPlan'&&t.done)).toMatchObject([{amount:1500,qty:5,paid:false}]);
 expect(after.journal.filter(t=>t.kind==='salaryPay')).toHaveLength(0);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 expect(errors).toEqual([]);
});

test('Manual work without measurements uses the same plan, customer picker and stage dialog',async({page})=>{
 const panel=await open(page,[],[{...order,status:'Просчёт'}]);
 const before=await read(page);
 await panel.locator(':scope > summary').tap();
 await panel.getByRole('button',{name:'Добавить работы вручную'}).tap();
 const form=page.getByRole('dialog',{name:'Цена работ'});
 await form.getByLabel('Название').fill('Отделка');
 await form.getByLabel('Количество').fill('2,5');
 await form.getByLabel('Цена, ₽').fill('1000');
 expect(await read(page)).toEqual(before);
 await form.getByRole('button',{name:'Сохранить черновик и вернуться'}).tap();
 await panel.getByRole('button',{name:'Указать заказчика'}).tap();
 page.once('dialog',d=>d.accept('Учебный заказчик'));
 await page.getByRole('button',{name:'+ Создать',exact:true}).tap();
 const prepared=await read(page);
 expect(prepared.orders[0].counterparty).toBe('Учебный заказчик');
 expect(prepared.journal).toEqual([]);
 page.once('dialog',d=>d.accept());
 await panel.getByRole('button',{name:'Передать в работу'}).tap();
 await panel.getByRole('button',{name:'Отметить этап'}).tap();
 const stageDialog=page.locator('dialog.ot-stage');
 await expect(stageDialog.getByLabel('Объём работ за этап')).toHaveValue('2.5');
 await stageDialog.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect((await read(page)).journal).toMatchObject([{kind:'accrual',amount:2500,done:false}]);
});

test('Switching from the short price form keeps the measured rows unsaved and unique',async({page})=>{
 const panel=await open(page,[],[measured]);
 const before=await read(page);
 await panel.locator(':scope > summary').tap();
 await panel.getByRole('button',{name:'Указать цену работ'}).tap();
 const quote=page.locator('dialog[data-order-planning][open]');
 await quote.getByLabel('Цена, ₽',{exact:true}).fill('1200');
 await quote.getByRole('button',{name:'Полное КП'}).tap();
 const lines=quote.locator('[data-quote-draft] input[aria-label="Цена, ₽"]');
 await expect(lines).toHaveCount(1);
 await expect(lines).toHaveValue('1200');
 await page.goBack();
 await expect(panel).toHaveJSProperty('open',true);
 expect(await read(page)).toEqual(before);
});

test('A settled stage of another work does not block the next legacy budget',async({page})=>{
 const rows=['Белые откосы','Ламинированные откосы','Арочные откосы'].flatMap((name,i)=>{
  const w={...work,id:'w'+i,qty:5,amount:5000,orderId:order.id,origin:'Просчёт',name,done:i===0};
  return [w,{id:'salary'+i,orderId:w.orderId,kind:'salaryPlan',name,qty:5,unit:w.unit,price:200,
   origin:'Просчёт',person:'Учебный монтажник',done:false}];
 });
 const panel=await open(page,rows,[{...measured,status:'В работе'}]);
 await panel.locator(':scope > summary').tap();
 await expect(panel.locator('article').first()).toHaveAttribute('data-work-id','w1');
 await expect(panel.locator('[data-work-id=w0] footer')).toHaveCount(0);
 for(const id of ['w2','w1']){
  await panel.locator('[data-work-id='+id+']').getByRole('button',{name:'Отметить этап'}).tap();
  const form=page.locator('dialog.ot-stage');
  await expect(form).toBeVisible();
  await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
  await form.getByLabel('Объём работ за этап').fill('2');
  if(id==='w2'){
   await form.getByRole('switch',{name:'Зарплата выплачена'}).check();
   await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
  }
  await post(page,form);
 }
 const db=await read(page);
 const stages=db.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId);
 expect(stages).toMatchObject([{workId:'w2',amount:400},{workId:'w1',amount:400}]);
 expect(db.journal.filter(t=>t.kind==='salaryPay')).toMatchObject([{stageWageIdV1:stages[0].id,amount:400}]);
 expect(db.journal.slice(0,2)).toEqual(rows.slice(0,2));
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();
 expect(await read(page)).toEqual(db);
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
  await chooseCardView(page,'transactions');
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
 const reason=form.getByLabel('Причина');
 const preview=form.getByRole('button',{name:'Предпросмотр'});
 const cancel=form.getByRole('button',{name:'Отмена',exact:true});
 const commit=form.getByRole('button',{name:'Подтвердить сторно'});
 const layout=async()=>{
  for(const width of [320,360,390]){
   await page.setViewportSize({width,height:720});
   expect(await form.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
   const buttons=form.getByRole('button');
   await expect(buttons).toHaveCount(2);
   const box=await buttons.evaluateAll(list=>list.map(x=>x.getBoundingClientRect()));
   expect(Math.abs(box[0].y-box[1].y)).toBeLessThan(2);
   expect(Math.min(...box.map(b=>b.height))).toBeGreaterThanOrEqual(44);
  }
 };
 await expect(form.locator('select')).toHaveCount(0);
 await expect(form.getByLabel('Дата')).toHaveValue(before.journal[2].date);
 await expect(form.locator('strong')).toHaveText('Откосы · 1,5 п/м');
 await expect(form).toContainText('Второй этаж');
 await expect(form).toContainText('Начисление 360 ₽, расходы и оплаты сохранятся');
 await expect(commit).toHaveCount(0);
 await layout();
 await preview.click();
 await expect(form.getByRole('alert')).toContainText('Укажите причину');
 await expect(commit).toHaveCount(0);
 await reason.fill('Ошибка в объёме');
 await preview.click();
 await expect(form.locator('.ot-operation-result')).toContainText('До → После');
 await expect(form.locator('.ot-operation-result')).toContainText(/2\s500 ₽ → 1\s000 ₽/);
 await expect(preview).toHaveCount(0);
 await expect(commit).toBeVisible();
 await layout();
 await reason.fill('Уточнение');
 await expect(commit).toHaveCount(0);
 await preview.click();
 await cancel.click();
 await expect(form).toHaveCount(0);
 expect(await read(page)).toEqual(before);
 await panel.getByRole('button',{name:'Сторнировать этап'}).last().click();
 await reason.fill('Ошибка в объёме');
 await preview.click();
 await commit.click();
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
 await chooseCardView(page,'transactions');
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
  await chooseCardView(page,'transactions');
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

async function openReport(page,width=320){
 await page.setViewportSize({width,height:780});
 const project={...order,windowTypes:[{id:'type1',name:'Окно',mode:'simple',geometry:'rectangle',
  width:2500,height:1500,depth:350,count:100,
  parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,geometry:'straight',length:i===2?2500:1500,depth:350}))}]};
 const sale={...work,name:'Белые откосы',orderId:'root',qty:550,price:1000,amount:550000,wageRateOverride:300};
 const materials=[{name:'Пена',id:'foam',unit:'бал.'},{name:'Лента',id:'tape',unit:'рул.'}];
 const stock=materials.flatMap(m=>[
  {kind:'purchase',date,orderId:null,id:'buy-'+m.id,name:m.name,materialId:m.id,unit:m.unit,qty:20,
   price:100,amount:2000,done:false,paid:false,stockReceived:true,stockReceivedOn:date,location:'Основной склад'},
  {kind:'materialPlan',date,orderId:'root',id:'need-'+m.id,name:m.name,materialId:m.id,unit:m.unit,qty:10,price:100,amount:1000,done:false}
 ]);
 await page.addInitScript(({project,sale,stock,materials})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[project],journal:[sale,...stock]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:materials,brigadesV1:[{id:'crew',name:'А',members:['Монтажник']}]}));
 },{project,sale,stock,materials});
 await page.goto('http://127.0.0.1:8080/');
 await enter(page);
 const panel=page.locator('#oc-progress');
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 const form=page.locator('dialog.ot-stage');
 await expect(form).toBeVisible();
 return {form,panel};
}

test('Period, actual consumption, linked wage, later settlement and remaining openings use one journal',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const {form,panel}=await openReport(page);
 const before=await read(page);
 await form.getByText(/^Период/).click();
 await form.getByLabel('Начало').fill('2026-03-10');
 await form.getByLabel('Окончание').fill('2026-03-11');
 await form.getByLabel('Количество проёмов').fill('30');
 await expect(form).toContainText('№ 1–30');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('165');
 await form.getByRole('button',{name:'Заполнить по спецификации'}).click();
 const foam=form.getByLabel(/Основной склад: Пена/);
 await expect(foam).toHaveValue('3');
 await foam.fill('4');
 await form.getByLabel(/Основной склад: Лента/).fill('2');
 expect(await form.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await post(page,form,false);
 expect(await read(page)).toEqual(before);
 await post(page,form);
 const db=await read(page);
 const entries=db.journal.slice(before.journal.length);
 expect(entries.map(t=>t.kind)).toEqual(['salaryPlan','stockOut','stockOut']);
 const [wage,first,second]=entries;
 expect(wage).toMatchObject({stageFromV1:'2026-03-10',date:'2026-03-11',qty:165,amount:49500,paid:false,done:true});
 expect(wage.openingIdsV1).toHaveLength(30);
 expect(first).toMatchObject({materialId:'foam',qty:4,done:true,stockCost:400,stageId:wage.stageId});
 expect(second).toMatchObject({materialId:'tape',qty:2,done:true,stockCost:200,stageId:wage.stageId});
 expect(db.journal.filter(t=>t.kind==='purchase').every(t=>!t.paid)).toBe(true);
 const totals=()=>page.evaluate(()=>window.otFinancialSummary('root'));
 expect(await totals()).toMatchObject({salaryAccrued:49500,salaryOwed:49500,salaryPaid:0,performed:165000});
 await expect(panel).toContainText('30 из 100');
 await expect(panel).toContainText('осталось 70');
 await chooseCardView(page,'transactions');
 await expect(page.locator('#az-content')).toContainText('Выплата · Не исполнено');
 await expect(page.locator('#az-content')).toContainText('Исполнено · Списано');
 await page.locator('#oc-tab-overview').click();
 if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
 await panel.locator('article summary').click();
 await panel.getByRole('button',{name:'Отметить выплату'}).click();
 await panel.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await panel.getByLabel('Дата выплаты').fill('2026-03-12');
 page.once('dialog',d=>d.accept());
 await panel.getByRole('button',{name:'Записать выплату'}).click();
 await expect(panel).toContainText('Выплата · Исполнено');
 expect(await totals()).toMatchObject({salaryAccrued:49500,salaryOwed:0,salaryPaid:49500,performed:165000});
 const paid=await read(page);
 expect(paid.journal.at(-1)).toMatchObject({stageWageIdV1:wage.id,kind:'salaryPay',paid:true,amount:49500});
 expect(await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  db.journal.push({...db.journal.at(-1),id:'copy'});
  return window.otJournalIntegrity(db);
 })).toContain('Неверная или повторная выплата за этап.');
 await page.goto('http://127.0.0.1:8080/');await enter(page);
 expect(await read(page)).toEqual(paid);
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await form.getByRole('button',{name:'Все 70'}).click();
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('385');
 await expect(form).toContainText('№ 31–100');
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await post(page,form);
 await expect(panel).toContainText('100 из 100');
 await expect(panel.getByRole('button',{name:'Отметить этап'})).toHaveCount(0);
 expect(await totals()).toMatchObject({salaryAccrued:165000,salaryOwed:0,salaryPaid:165000,performed:550000});
 const complete=await read(page);
 expect(complete.journal.filter(t=>t.kind==='salaryPay')).toHaveLength(2);
 expect(complete.journal.filter(t=>t.kind==='stockOut')).toHaveLength(2);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 expect(errors).toEqual([]);
});

test('Individual selection, invalid period, shortage and overlap cannot silently post another stage',async({page})=>{
 const {form,panel}=await openReport(page,430);
 const before=await read(page);
 await form.getByText('Выбрать по номерам').click();
 for(const n of [3,7])await form.getByRole('button',{name:new RegExp('^Проём '+n+' ·')}).click();
 await expect(form).toContainText('№ 3, 7');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('11');
 await form.getByText(/^Период/).click();
 await form.getByLabel('Начало').fill('2026-05-04');
 await form.getByLabel('Окончание').fill('2026-05-03');
 const invalid=async re=>{
  const alert=page.waitForEvent('dialog');
  const save=form.locator('[data-stage-save]').click();
  const dialog=await alert;const message=dialog.message();await dialog.dismiss();await save;
  expect(message).toMatch(re);expect(await read(page)).toEqual(before);
 };
 await invalid(/период/);
 await form.getByLabel('Окончание').fill('2026-05-05');
 await form.getByLabel(/Основной склад: Пена/).fill('21');
 await invalid(/расход/);
 await form.getByLabel(/Основной склад: Пена/).fill('1');
 await post(page,form);
 await expect(panel).toContainText('2 из 100');
 const after=await read(page);
 const rejection=await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot(),work=db.journal[0],wage=db.journal.find(t=>t.stageId);
  const event={id:'repeat',workId:work.id,qty:11,brigadeId:'crew',date:'2026-05-06'};
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'crew',qty:22}],brigadeIds:['crew']});
  try{window.otCommitBrigadeStage({plan,event,work,rate:300,openingIds:wage.openingIdsV1});}catch(e){return e.message;}
 });
 expect(rejection).toMatch(/уже выполнен/);
 expect(await read(page)).toEqual(after);
});

test('Invalid account rolls back the report and two partial settlements keep a single accrual',async({page})=>{
 const {form,panel}=await openReport(page,390);
 const before=await read(page);
 const error=await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot(),work=db.journal[0],openingIds=window.OtOpeningProgress.read(db,work).items.slice(0,2).map(i=>i.id);
  const event={id:'bad-report',workId:work.id,qty:11,brigadeId:'crew',date:'2026-03-05'};
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'crew',qty:11}],brigadeIds:['crew']});
  try{window.otCommitBrigadeStage({plan,event,work,rate:300,openingIds,payment:{account:'missing',amount:3300},
    usage:[{materialId:'foam',unit:'бал.',source:'main',qty:3}]});}catch(e){return e.message;}
 });
 expect(error).toMatch(/счёт/);
 expect(await read(page)).toEqual(before);
 await form.getByLabel('Количество проёмов').fill('2');
 await form.getByText(/^Период/).click();
 await form.getByLabel('Окончание').fill('2026-03-05');
 await post(page,form);
 for(const amount of [1000,2300]){
  const log=panel.locator('article details');
  if(!await log.evaluate(e=>e.open))await log.locator('summary').click();
  await panel.getByRole('button',{name:'Отметить выплату'}).click();
  await panel.getByLabel('Сумма выплаты').fill(String(amount));
  await panel.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
  await panel.getByLabel('Дата выплаты').fill('2026-03-06');
  page.once('dialog',d=>d.accept());
  await panel.getByRole('button',{name:'Записать выплату'}).click();
  await expect(panel.getByRole('button',{name:'Записать выплату'})).toBeHidden();
  const totals=await page.evaluate(()=>window.otFinancialSummary('root'));
  expect(totals).toMatchObject({salaryAccrued:3300,salaryOwed:amount===1000?2300:0,performed:11000});
  await expect(panel).toContainText(amount===1000?'Выплата · частично':'Выплата · Исполнено');
  if(amount===1000)await expect(panel).toContainText(/к выплате 2\s300/);
 }
 const final=await read(page);
 expect(final.journal.filter(t=>t.kind==='salaryPlan')).toHaveLength(1);
 expect(final.journal.filter(t=>t.kind==='salaryPay')).toHaveLength(2);
 await expect(panel.getByRole('button',{name:'Отметить выплату'})).toHaveCount(0);
});

test('Compact reversal identifies the exact period and openings while preserving stock and paid wages',async({page})=>{
 const {form,panel}=await openReport(page);
 await form.getByText(/^Период/).click();
 await form.getByLabel('Начало').fill('2026-03-10');
 await form.getByLabel('Окончание').fill('2026-03-11');
 await form.getByLabel('Количество проёмов').fill('30');
 await form.getByLabel(/Основной склад: Пена/).fill('4');
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await post(page,form);
 const before=await read(page);
 const wage=before.journal.find(t=>t.kind==='salaryPlan'&&t.stageId);
 await panel.locator('article summary').click();
 await panel.getByRole('button',{name:'Сторнировать этап'}).click();
 const undo=page.getByRole('dialog',{name:'Сторно этапа'});
 await expect(undo).toContainText('Проёмы № 1–30');
 await expect(undo).toContainText('10.03.2026 – 11.03.2026');
 await expect(undo).toContainText(/Начисление 49\s500 ₽, расходы и оплаты сохранятся/);
 await undo.getByLabel('Причина').fill('Сверка рабочих объёмов');
 await undo.getByLabel('Дата').fill('2026-03-09');
 await undo.getByRole('button',{name:'Предпросмотр'}).click();
 await expect(undo.getByRole('alert')).toContainText('Дата раньше исходной операции');
 await undo.getByLabel('Дата').fill('2026-03-12');
 await undo.getByRole('button',{name:'Предпросмотр'}).click();
 await undo.getByRole('button',{name:'Подтвердить сторно'}).click();
 await expect(undo).toHaveCount(0);
 const after=await read(page);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'executionReversal',executionId:wage.id,qty:165});
 await expect(panel).toContainText('0 из 100');
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({salaryAccrued:49500,salaryOwed:0,salaryPaid:49500,performed:0});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});

test('Recalculate only suggested stock after editing a batch and keep manual use',async({page})=>{
 const {form,panel}=await openReport(page,360);
 const count=form.getByLabel('Количество проёмов');
 await count.fill('30');
 const foam=form.getByLabel(/Основной склад: Пена/),tape=form.getByLabel(/Основной склад: Лента/);
 await form.getByRole('button',{name:'Заполнить по спецификации'}).click();
 await expect(foam).toHaveValue('3');
 await tape.fill('0');
 await count.fill('25');
 await expect(foam).toHaveValue('2.5');
 await expect(tape).toHaveValue('0');
 await tape.clear();
 await count.fill('15');
 await expect(tape).toHaveValue('');
 await tape.fill('4');
 await count.fill('10');
 await expect(foam).toHaveValue('1');
 await expect(tape).toHaveValue('4');
 await expect(form).toContainText('Останется 90');
 await form.getByRole('button',{name:'Добавить бригаду'}).click();
 await expect(form.getByLabel('Название бригады')).toBeVisible();
 await form.getByRole('button',{name:'Добавить бригаду'}).click();
 await expect(form.getByLabel('Название бригады')).toBeHidden();
 await count.clear();
 await expect(foam).toHaveValue('');
 await expect(tape).toHaveValue('4');
 await count.fill('20');
 await expect(foam).toHaveValue('2');
 await expect(tape).toHaveValue('4');
 await post(page,form);
 const db=await read(page);
 expect(db.journal.filter(t=>t.kind==='stockOut')).toMatchObject([{qty:2,materialId:'foam'},{qty:4,materialId:'tape'}]);
 await expect(panel).toContainText('20 из 100');
 await expect(panel).toContainText('осталось 80');
});

test('A partial stock return changes the next suggestion and stage history after reload',async({page})=>{
 const {form,panel}=await openReport(page,320);
 const count=form.getByLabel('Количество проёмов');
 const fill=form.getByRole('button',{name:'Заполнить по спецификации'});
 await count.fill('30');await fill.click();await post(page,form);
 const db=await read(page),issue=db.journal.find(t=>t.kind==='stockOut'&&t.materialId==='foam');
 expect(issue.qty).toBe(3);
 await page.evaluate(t=>{window.otReturnStock(t.id,1,'Основной склад',t.date,'Остаток');},issue);
 await page.goto('http://127.0.0.1:8080/');await enter(page);
 await panel.locator(':scope > summary').click();
 await panel.locator('article summary').click();
 await expect(panel).toContainText('Пена 3 бал. · возврат 1 · расход 2 бал.');
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await count.fill('20');await fill.click();
 await expect(form.getByLabel(/Основной склад: Пена/)).toHaveValue('3');
 await expect(form.getByLabel(/Основной склад: Лента/)).toHaveValue('2');
 await post(page,form);
 await expect(panel).toContainText('50 из 100');
 const after=await read(page);
 expect(after.journal.filter(t=>t.kind==='stockReturn')).toHaveLength(1);
 expect(after.journal.find(t=>t.id===issue.id)).toEqual(issue);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});

test('Stage preview, confirmation, wage, cash and balance agree to the kopeck',async({page})=>{
 const {form,panel}=await openReport(page,360);
 await form.getByLabel('Количество проёмов').fill('1');
 await form.getByLabel('Тариф этапа').fill('250.01');
 await expect(form.locator('[data-stage-money]')).toContainText(/1\s375,06/);
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 let question='';
 page.once('dialog',async d=>{question=d.message();await d.accept()});
 await form.locator('[data-stage-save]').click();
 expect(question).toMatch(/Начислить 1\s375,06/);
 await expect(panel).toContainText('Выплата · Исполнено');
 await page.reload();
 const db=await read(page);
 expect(db.journal.filter(t=>t.kind==='salaryPlan'||t.kind==='salaryPay').map(t=>t.amount)).toEqual([1375.06,1375.06]);
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({salaryAccrued:1375.06,salaryPaid:1375.06,salaryOwed:0});
});

test('Pending orders include a finished job until the last crew payment',async({page})=>{
 const panel=await open(page,[{...work,orderId:'root'}],[order]);
 if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
 await post(page,await stage(page,panel,2.5));
 const pending=async()=>{
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('#ot-orders-execution').evaluate(el=>{el.value='pending';el.dispatchEvent(new Event('change',{bubbles:true}))});
  return page.locator('[data-orders-open="root"]');
 };
 for(const amount of [200,400]){
  await expect(await pending()).toHaveCount(1);await enter(page);
  if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
  await panel.locator('article summary').click();
  await panel.getByRole('button',{name:'Отметить выплату'}).click();
  await panel.getByLabel('Сумма выплаты').fill(String(amount));
  await panel.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
  page.once('dialog',d=>d.accept());
  await panel.getByRole('button',{name:'Записать выплату'}).click();
  await expect(panel.getByRole('button',{name:'Записать выплату'})).toBeHidden();
 }
 await expect(await pending()).toHaveCount(0);
 const {journal}=await read(page);
 expect(journal.filter(t=>t.kind==='salaryPlan')).toHaveLength(1);
 expect(journal.filter(t=>t.kind==='salaryPay')).toHaveLength(2);
});

const crewName='Бригада: Бригада А';
const oldPlan={id:'old-plan',kind:'salaryPlan',name:work.name,person:crewName,orderId:work.orderId,
 qty:work.qty,price:200,unit:work.unit,amount:500,done:false,paid:false,date,origin:'Просчёт'};
const budget={...oldPlan,workId:work.id,origin:'Автоматически по продаже работ'};
const firstStage={...budget,id:'first-wage',stageId:'first',origin:'Ход работ',brigadeId:'crew',
 qty:1,amount:200,done:true};
const advance={id:'advance',kind:'salaryPay',orderId:work.orderId,person:crewName,date,amount:75.25,
 account:'Наличные',paid:true,done:true,brigadeAllocation:{unallocated:0,advance:7525,members:[]}};
async function attemptStage(page,{payment,confirmedLegacy,stageId='new-event'}={}){
 return page.evaluate(({payment,confirmedLegacy,stageId})=>{
  const work=window.otStockJournal().find(t=>t.id==='w');
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'crew',qty:work.qty}],brigadeIds:['crew']});
  try{
   window.otCommitBrigadeStage({plan,work,rate:200,confirmedLegacy,
    event:{id:stageId,workId:work.id,brigadeId:'crew',qty:1,date:'2026-03-16'},
    payment:payment==null?null:{amount:payment,account:window.otAccountRegistry.options()[0].id}});
   return 'posted';
  }catch(error){return error.message;}
 },{payment,confirmedLegacy,stageId});
}
test('P0 stage commit checks old wages and does not bypass the legacy confirmation',async({page})=>{
 await open(page,[{...work,origin:'Просчёт'},oldPlan]);
 const before=await read(page);
 expect(await attemptStage(page)).toMatch(/начислен|зарплат/);
 expect(await read(page)).toEqual(before);
 expect(await attemptStage(page,{confirmedLegacy:{...oldPlan,amount:100}})).toMatch(/изменился/);
 expect(await attemptStage(page,{confirmedLegacy:oldPlan})).toBe('posted');
 expect((await read(page)).journal.filter(t=>t.stageId)).toHaveLength(1);
});

test('P0 a common advance caps the first payment after the wage becomes a budget',async({page})=>{
 await open(page,[work,budget,advance]);
 const before=await read(page);
 expect(await attemptStage(page,{payment:124.76})).toMatch(/остаток/);
 expect(await read(page)).toEqual(before);
 expect(await attemptStage(page,{payment:124.75})).toBe('posted');
 const after=await read(page);
 expect(after.journal[1].stageWageBudgetV1).toBe(true);
 expect(after.journal[2]).toEqual(advance);
 expect(after.journal.at(-1)).toMatchObject({amount:124.75,stageWageIdV1:after.journal.at(-2).id});
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:200,salaryPaid:200,salaryOwed:0});
 await page.reload();expect(await read(page)).toEqual(after);
});

test('P0 old stage identity cannot be reused under a different transaction ID',async({page})=>{
 const other={...work,id:'other',name:'Другая работа'};
 await open(page,[work,other,{...firstStage,workId:other.id}]);
 const before=await read(page);
 expect(await attemptStage(page,{stageId:firstStage.stageId})).toMatch(/уже проведён|Повтор/);
 expect(await read(page)).toEqual(before);
 expect(await attemptStage(page)).toBe('posted');
});

test('P0 a posted stage missing its work link is never silently repeated after a rename',async({page})=>{
 const orphan={...firstStage,workId:undefined,name:'Прежнее название'};
 const panel=await open(page,[work,orphan]);
 const before=await read(page);
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await expect(panel).toContainText('этап без связи',{timeout:1500});
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await attemptStage(page)).toMatch(/этап без связи/);
 expect(await read(page)).toEqual(before);
});

async function crewCard(page){
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-module-nav [data-ux-more]').click();
 await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
 const panel=page.locator('#ot-module-page');
 await panel.getByRole('button',{name:'Бригады ›',exact:true}).click();
 await panel.getByRole('button',{name:'Бригада А',exact:true}).click();
 await panel.locator('select').selectOption('all');
 return panel;
}
test('P0 crew card excludes stage budgets and keeps an advance on its own order',async({page})=>{
 await open(page,[work,{...budget,stageWageBudgetV1:true},{...firstStage,stageWageBudgetId:budget.id},
  {...advance,orderId:order.id}]);
 const before=await read(page);
 expect(await page.evaluate(()=>window.otFinancialSummary())).toMatchObject({salaryAccrued:200,salaryPaid:75.25,salaryOwed:200});
 const card=await crewCard(page);
 await expect(card).toContainText('Начислено · 200 ₽',{timeout:1500});
 await expect(card).toContainText('Выплачено · 75,25 ₽');
 await expect(card).toContainText('Я должен (весь период) · 200 ₽');
 await expect(card).toContainText('Зарплата · 2');
 expect(await read(page)).toEqual(before);
});

test('P0 crew card follows the exact stage payment after a crew rename',async({page})=>{
 const wage={...firstStage,person:'Бригада: Прежняя'};
 const paid={...advance,person:wage.person,stageWageIdV1:wage.id,
  brigadeAllocation:{unallocated:7525,advance:0,members:[]}};
 await open(page,[work,wage,paid]);
 const before=await read(page);
 const card=await crewCard(page);
 await expect(card).toContainText('Выплачено · 75,25 ₽',{timeout:1500});
 await expect(card).toContainText('Я должен (весь период) · 124,75 ₽');
 expect(await read(page)).toEqual(before);
});

test('P0 stage payment respects the remaining kopecks, not another crew advance',async({page})=>{
 const foreign={...advance,id:'outside',person:'Бригада: Бригада Б'};
 const otherOrder={...firstStage,id:'unlinked',orderId:order.id,workId:undefined};
 const panel=await open(page,[work,budget,advance,foreign,otherOrder]);
 const before=await read(page);
 await panel.locator(':scope > summary').click();
 const form=await stage(page,panel,1);
 await form.getByLabel('Тариф этапа').fill('200');
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 const messages=[];
 const handle=async d=>{messages.push(d.message());await d.accept();};
 page.on('dialog',handle);
 await form.locator('[data-stage-save]').click();
 await expect(form.locator('[data-stage-save]')).toBeEnabled();
 page.off('dialog',handle);
 expect(messages.at(-1)).toMatch(/остаток.*124,75/i);
 expect(await read(page)).toEqual(before);
 await form.getByLabel('Зарплата выплачена').uncheck();
 await post(page,form);
 const row=panel.locator('[data-work-id=w]');
 await row.locator('details > summary').first().click();
 await row.getByRole('button',{name:'Отметить выплату'}).click();
 await expect(row.getByLabel('Сумма выплаты')).toHaveValue('124.75');
 await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Записать выплату'}).click();
 await expect(row).toContainText('Выплата · Исполнено');
 const after=await read(page);
 expect(after.journal.slice(2,5)).toEqual(before.journal.slice(2));
 expect(after.journal.slice(5).map(t=>[t.kind,t.amount])).toEqual([['salaryPlan',200],['salaryPay',124.75]]);
 await page.reload();expect(await read(page)).toEqual(after);
});

test('P0 an old name reused by another crew cannot claim the first crew’s wage or payment',async({page})=>{
 const previous={...firstStage,brigadeId:'old-crew'};
 const paid={...advance,stageWageIdV1:previous.id,brigadeAllocation:{unallocated:7525,advance:0,members:[]}};
 await open(page,[work,previous,paid]);
 const card=await crewCard(page);
 await expect(card).toContainText('Начислено · 0 ₽');
 await expect(card).toContainText('Выплачено · 0 ₽');
 await expect(card).toContainText('Я должен (весь период) · 0 ₽');
});

test('Historic numeric stage zero keeps its linked materials, payment state and stock protection',async({page})=>{
 const {form,panel}=await openReport(page);
 await form.getByLabel('Количество проёмов').fill('30');
 await form.getByRole('button',{name:'Заполнить по спецификации'}).click();
 await post(page,form);
 const prior=await read(page);
 const [wage,foam,tape]=prior.journal.slice(-3);
 wage.stageId=foam.stageId=0;
 tape.stageId='0';
 await page.evaluate(db=>{
  window.OtOrderFinanceBreakdown.validateBackupStages(db.journal);
  window.otStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
 },prior);
 await page.goto('http://127.0.0.1:8080/');await enter(page);
 await panel.locator(':scope > summary').click();
 await panel.locator('article summary').click();
 await expect(panel).toContainText('Пена 3 бал.');
 await expect(panel).toContainText('Лента 3 рул.');
 await chooseCardView(page,'transactions');
 const ledger=page.locator('#az-content');
 await expect(ledger).toContainText('Выплата · Не исполнено');
 await expect(ledger.locator('.ot-automatic-row').filter({hasText:'Исполнено · Списано'})).toHaveCount(2);
 await expect(ledger.locator('[data-check="'+foam.id+'"]')).toHaveCount(0);
 expect(await read(page)).toEqual(prior);
});

test('P0 reused label cannot allocate an ambiguous general payment in the crew card',async({page})=>{
 const previous={...firstStage,id:'old',stageId:'other-event',brigadeId:'old-crew'};
 await open(page,[work,previous,firstStage,advance]);
 const before=await read(page);
 const card=await crewCard(page);
 await expect(card).toContainText('Сверьте общую выплату одноимённым бригадам');
 await expect(card).toContainText('Выплачено · 0 ₽');
 await expect(card).not.toContainText('Я должен (весь период)');
 expect(await read(page)).toEqual(before);
});
