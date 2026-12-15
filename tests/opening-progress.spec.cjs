const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:740},isMobile:true,hasTouch:true});

const date='2026-01-03';
const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,
 parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
const order={id:'sample-kit',date,name:'Учебный объект 44',parent:null,status:'В работе',counterparty:'Учебный заказчик',
 windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry}],
 windowAllocations:[{projectId:'sample-kit',typeId:'type',quantity:2}],
 openingKitV1:{items:[1,2].map(n=>({id:'phys-'+n,no:n,rowId:'type',copy:n,choice:{wall:'white'}}))}};
const sale={id:'sale',orderId:order.id,kind:'accrual',name:'Белые откосы',amount:11000,price:1000,qty:11,unit:'п/м',done:false,date,
 group:'Работы',article:'Стоимость работ',financeCentre:'slopes',wageRateOverride:300,origin:'Просчёт'};
const budget={id:'wage',orderId:order.id,kind:'salaryPlan',name:sale.name,amount:3300,price:300,qty:11,unit:'п/м',date,
 done:false,paid:false,origin:'Автоматически по продаже работ',workId:sale.id,stageWageBudgetV1:true,
 person:'Учебный монтажник',group:'Зарплата',financeCentre:'slopes'};
const initial={schemaVersion:10,devProjectsV1:true,journal:[sale,budget],orders:[order]};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const totals=page=>page.evaluate(()=>window.otFinancialSummary('sample-kit'));
const integrity=page=>page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()));
async function openOrder(page){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({person:['Учебный монтажник'],
    brigadesV1:[{id:'crew',name:'Бригада А',members:['Учебный монтажник']}]}));
 },initial);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="sample-kit"]').tap();
 await expect(page.locator('#oc-title')).toHaveText(order.name);
 expect((await read(page)).journal).toEqual(initial.journal);
 expect(await integrity(page)).toEqual([]);
 expect(await totals(page)).toMatchObject({accrued:11000,performed:0,salaryAccrued:0,salaryOwed:0,received:0,salaryPaid:0});
}
const byButton=(where,name)=>where.getByRole('button',{name,exact:true});
async function gallery(page){
 await page.locator('#oc-opening-kit').tap();
 const d=page.locator('dialog.ok-kit[open]');
 await expect(d).toBeVisible();
 await byButton(d,'Окна').tap();
 await expect(d.locator('.ok-entry')).toHaveCount(2);
 await expect(d.locator('.kg-summary')).toContainText('11');
 return d;
}
const item=(d,no)=>d.getByRole('button',{name:new RegExp('^Проём №'+no+' ·')});
async function detail(d,no){
 await item(d,no).tap();
 await expect(d.getByRole('heading',{name:'Проём №'+no,exact:true})).toBeVisible();
 expect(await d.evaluate(e=>Math.max(0,e.scrollWidth-e.clientWidth,...[...e.querySelectorAll('main')].map(m=>m.scrollWidth-m.clientWidth)))).toBeLessThanOrEqual(1);
}

const markButton=d=>byButton(d,'Отметить выполнение');
const formFor=page=>page.locator('dialog[open][aria-label="Подтверждение исполнения"]');
const number=(form,n)=>form.locator('.stage-grid button[aria-label^="Проём '+n+' ·"]');
async function progressRows(page){
 const card=page.locator('#ot-order-card.open'),panel=page.locator('#oc-progress');
 await expect(card).toBeVisible();
 await expect(panel).toBeVisible();
 if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').tap();
 await expect(panel.locator('article')).toHaveCount(1);
 return panel;
}
async function reenter(page,stored){
 await page.reload();
 await page.waitForFunction(()=>typeof window.otDatabaseSnapshot==='function');
 if(!await page.locator('#ot-order-card.open').count())await page.locator('[data-orders-open="sample-kit"]').tap();
 await expect(page.locator('#oc-title')).toHaveText(order.name);
 expect(await read(page)).toEqual(stored);
 expect(await integrity(page)).toEqual([]);
}
async function reverse(page,stage,stored){
 const panel=await progressRows(page);
 if(!await panel.locator('article details').first().evaluate(e=>e.open))await panel.locator('article summary').first().tap();
 const undo=byButton(panel,'Сторнировать этап');
 await expect(undo).toHaveCount(1);
 const form=page.locator('.ot-order-operation');
 for(const cancel of [true,false]){
  await undo.tap();
  await expect(form).toContainText(/1\s?650/);
  await form.getByLabel('Причина').fill('Учебное исправление по проёму №1');
  await byButton(form,'Предпросмотр').tap();
  await expect(form.locator('.ot-operation-result')).toContainText(/5\s?500 ₽ → 0 ₽/);
  await byButton(form,cancel?'Отмена':'Подтвердить сторно').tap();
  await expect(form).toHaveCount(0);
  if(cancel)expect(await read(page)).toEqual(stored);
 }
 const reversed=await read(page);
 expect(reversed.journal.slice(0,3)).toEqual(stored.journal);
 expect(reversed.journal).toHaveLength(4);
 expect(reversed.journal[3]).toMatchObject({kind:'executionReversal',executionId:stage.id,workId:sale.id,orderId:order.id,qty:5.5});
 expect(await totals(page)).toMatchObject({accrued:11000,performed:0,salaryAccrued:1650,salaryOwed:1650,received:0,salaryPaid:0});
 await expect(panel).toContainText('Осталось 11 п/м');
 expect(await integrity(page)).toEqual([]);
 return reversed;
}
async function completedView(page){
 const d=await gallery(page);
 await detail(d,1);
 await expect(d.locator('.op-done')).toHaveText('✓ Белые откосы · Выполнено');
 await expect(markButton(d)).toHaveCount(0);
 await byButton(d,'Следующий ›').tap();
 await expect(d.getByRole('heading',{name:'Проём №2',exact:true})).toBeVisible();
 await expect(d.locator('.op-done')).toHaveCount(0);
 await expect(markButton(d)).toBeEnabled();
 await byButton(d,'К списку проёмов').tap();
 await byButton(d,'Назад к заказу').tap();
 await expect(d).toHaveCount(0);
}
test('A measured opening accrues one wage, survives reload and becomes selectable after a reversal',async({page})=>{
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await openOrder(page);
 const before=await read(page);
 const d=await gallery(page);
 await detail(d,1);
 await expect(markButton(d)).toBeEnabled();
 await markButton(d).tap();
 const form=formFor(page);
 await expect(form).toBeVisible();
 await expect(number(form,1)).toHaveAttribute('aria-pressed','true');
 await expect(number(form,2)).toHaveAttribute('aria-pressed','false');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await expect(form.getByLabel('Тариф этапа')).toHaveValue('300');
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 expect(await form.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 const post=byButton(form,'Подтвердить и начислить');
 for(const accept of [false,true]){
  const dialog=page.waitForEvent('dialog');
  const tapped=post.tap();
  const confirm=await dialog;
  const message=confirm.message();
  await (accept?confirm.accept():confirm.dismiss());
  await tapped;
  expect(message).toMatch(/1\s?650/);
  expect(message).toMatch(/Проёмы №\s*1(?![–,0-9])/);
  if(!accept){expect(await read(page)).toEqual(before);await expect(form).toBeVisible();}
 }
 await expect(form).toHaveCount(0);
 await expect(d).toHaveCount(0);
 await expect(page.locator('#oc-progress')).toHaveJSProperty('open',true);
 const panel=await progressRows(page);
 await expect(panel).toContainText('Выполнено 5,5 из 11 п/м');
 await expect(panel).toContainText('Осталось 5,5 п/м');
 await expect(panel.locator('progress')).toHaveAttribute('value','1');
 await expect(panel.locator('progress')).toHaveAttribute('max','2');
 const after=await read(page),stage=after.journal.at(-1);

 expect(after.orders).toEqual(before.orders);
 expect(after.journal.slice(0,2)).toEqual(before.journal);
 expect(after.journal).toHaveLength(3);
 expect(stage).toMatchObject({kind:'salaryPlan',workId:sale.id,orderId:order.id,qty:5.5,price:300,amount:1650,done:true,paid:false,
  stageWageBudgetId:budget.id,brigadeId:'crew'});
 expect(stage.stageId).toBeTruthy();
 expect(stage).toMatchObject({openingScopeV1:'white',openingIdsV1:['phys-1'],openingNumbersV1:[1],openingVolumesV1:[5.5]});
 const summary=await totals(page);
 expect(summary).toMatchObject({accrued:11000,performed:5500,salaryAccrued:1650,salaryOwed:1650,received:0,salaryPaid:0});
 expect(await integrity(page)).toEqual([]);
 await completedView(page);expect(await read(page)).toEqual(after);
 await reenter(page,after);
 expect(await totals(page)).toEqual(summary);
 await completedView(page);expect(await read(page)).toEqual(after);
 const reversed=await reverse(page,stage,after);
 await reenter(page,reversed);
 const reopened=await gallery(page);
 await detail(reopened,1);
 await expect(reopened.locator('.op-done')).toHaveCount(0);
 await expect(markButton(reopened)).toBeEnabled();
 await markButton(reopened).tap();
 await expect(number(form,1)).toHaveAttribute('aria-pressed','true');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await expect(form.getByLabel('Тариф этапа')).toBeEmpty();
 await byButton(form,'Закрыть').tap();
 expect(await read(page)).toEqual(reversed);
 expect(errors).toEqual([]);
});

async function older(page,lines){
 const legacy={...order,windowTypes:[{id:'type',name:'Окно',...geometry,count:15}]};
 delete legacy.openingKitV1;delete legacy.windowAllocations;
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[{id:'crew',name:'А',members:['Учебный монтажник']}]}));
 },{...initial,orders:[legacy],journal:lines});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="sample-kit"]').tap();
 const before=await read(page);
 const d=page.locator('dialog.ok-kit[open]');
 await page.locator('#oc-opening-kit').tap();
 await byButton(d,'Окна').tap();
 await expect(d.locator('.ok-entry')).toHaveCount(15);
 await detail(d,7);
 return {d,before};
}
test('An older measurement opens the correct non-first slot and adds a second number in the same report',async({page})=>{
 const {d,before}=await older(page,[{...sale,qty:82.5,amount:82500}]);
 await markButton(d).tap();
 const form=formFor(page);
 await expect(number(form,1)).toHaveAttribute('aria-pressed','false');
 await expect(number(form,7)).toHaveAttribute('aria-pressed','true');
 const count=form.getByLabel('Количество проёмов');
 await count.fill('');
 await count.fill('2');
 await expect(form.locator('.stage-openings summary')).toContainText('№ 1, 7');
 await count.fill('1');
 await expect(number(form,7)).toHaveAttribute('aria-pressed','true');
 await form.locator('.stage-openings summary').tap();
 await number(form,2).tap();
 await expect(form.locator('.stage-openings summary')).toContainText('№ 2, 7');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('11');
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());
 await byButton(form,'Подтвердить и начислить').tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.orders).toEqual(before.orders);
 expect(after.journal).toHaveLength(2);
 expect(after.journal.at(-1)).toMatchObject({openingNumbersV1:[2,7],openingVolumesV1:[5.5,5.5],qty:11,amount:3300,
  openingIdsV1:[2,7].map(n=>JSON.stringify([order.id,'type',n]))});
 expect(await totals(page)).toMatchObject({performed:11000,salaryAccrued:3300,salaryPaid:0,received:0});
 await reenter(page,after);
 const panel=await progressRows(page);
 await expect(panel).toContainText('2 из 15 проёмов');
 await byButton(panel,'Отметить проёмы').tap();
 await expect(number(form,2)).toHaveCount(0);
 await expect(number(form,7)).toHaveCount(0);
 await expect(number(form,1)).toHaveCount(1);
});
test('15 measured windows and 55 sold metres do not relabel an unlinked historical execution',async({page})=>{
 const {d,before}=await older(page,[
  {...sale,qty:20,price:1500,amount:30000,done:true},
  {...sale,id:'film',name:'Ламинированные откосы',qty:30,price:2000,amount:60000},
  {...sale,id:'arch',name:'Арочные откосы',qty:5,price:2000,amount:10000}
 ]);
 await expect(markButton(d)).toHaveCount(0);
 await expect(d.locator('.op-done')).toHaveCount(0);
 await byButton(d,'Перейти к ходу работ').tap();
 const panel=page.locator('#oc-progress');
 await expect(panel).toHaveJSProperty('open',true);
 await expect(panel).toContainText('30 % по сумме');
 await expect(panel).toContainText('Выполнено 20 из 20 п/м');
 await expect(byButton(panel,'Отметить проёмы')).toHaveCount(0);
 await byButton(panel.locator('[data-work-id=film]'),'Отметить этап').tap();
 const form=formFor(page);
 await expect(form.getByLabel('Объём работ за этап')).toBeEditable();
 await byButton(form,'Закрыть').tap();
 expect(await read(page)).toEqual(before);
 expect(await totals(page)).toMatchObject({accrued:100000,performed:30000,received:0,salaryPaid:0});
});
test('The same opening can have a sill and slopes, each with its own quantity and state',async({page})=>{
 const project=structuredClone(order);
 const sill={label:'Низ 2',material:'Эконом',length:2600,depth:300,count:1};
 project.importedSillsV1=[sill];
 const item=project.openingKitV1.items[1];item.sill=sill;item.choice.brand=sill.material;
 const sills={...sale,id:'sill',name:'Подоконники',financeCentre:'sills',qty:2.6,price:1000,amount:2600};
 await page.addInitScript(db=>{
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[{id:'crew',name:'А',members:['Учебный монтажник']}]}));
 },{...initial,orders:[project],journal:[sale,sills]});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="sample-kit"]').tap();
 const d=await gallery(page);
 await detail(d,2);
 await expect(markButton(d)).toBeDisabled();
 await d.getByLabel('Вид работы').selectOption({index:2});
 await markButton(d).tap();
 const form=formFor(page);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('2.6');
 page.once('dialog',d=>d.accept());
 await byButton(form,'Подтвердить и начислить').tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.journal.at(-1)).toMatchObject({workId:'sill',openingIdsV1:['phys-2'],openingScopeV1:'sills',qty:2.6,amount:780});
 expect(await integrity(page)).toEqual([]);
 const other=await gallery(page);await detail(other,2);
 await expect(other.locator('.op-done')).toHaveText('✓ Подоконники · Выполнено');
 await markButton(other).tap();
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await expect(number(form,2)).toHaveAttribute('aria-pressed','true');
 await byButton(form,'Закрыть').tap();
 expect(await read(page)).toEqual(after);
});
