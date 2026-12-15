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
 await byButton(panel,'Отметить этап').tap();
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
 await expect(panel.locator('[data-stage-entry=openings]')).toHaveCount(0);
 await expect(byButton(panel,'Отметить этап')).toHaveCount(2);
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

async function disclose(panel){
 if(!await panel.evaluate(el=>el.open))await panel.locator(':scope > summary').click();
 await expect(panel).toHaveJSProperty('open',true);
}

async function calculationSection(page,key){
 const card=page.locator('#ot-order-card');
 const tab=card.getByRole('tab',{name:'Расчёт',exact:true});
 if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 const section=card.locator('[data-calc-section="'+key+'"]');
 await disclose(section);
 return section;
}

async function openProduction(page,route){
 const measure=await calculationSection(page,'measure');
 await measure.locator('[data-oc-route="'+route+'"]').click();
}


test('mixed review: subprojects, advance, returned piece, grouped report, paid wage, reversal and photo archive',async({page,browser})=>{
 page.on('dialog',d=>d.accept());
 const f=require('./fixtures/review-stock-issue.cjs')(),oid=f.orderId;
 for(const id of ['east','west']){
  f.db.orders.push({id,parent:oid,name:'Секция '+id,status:'В работе',date});
 }
 f.db.journal.push({id:'parent-advance',kind:'payment',orderId:oid,name:'Аванс',purpose:'Аванс',
  date,paid:true,done:true,account:'Наличные',amount:750});
 const w=f.db.journal.find(t=>t.kind==='accrual');
 Object.assign(w,{name:'Ламинированные откосы',amount:2600,qty:2.6,wageRateOverride:300});
 f.db.journal.push({...w,id:'white',name:'Белые откосы',qty:6.8,amount:6800});
 await page.addInitScript(f=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(f.db));localStorage.setItem('otRemnantsV1',JSON.stringify(f.ledger));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(f.directory));
 },f);
 const sum=p=>p.evaluate(id=>window.otFinancialSummary(id),oid);
 const readLedger=p=>p.evaluate(()=>JSON.parse(window.otStorage.getItem('otRemnantsV1')));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+oid+'"]').tap();
 await openProduction(page,'cut');
 const stocks=page.locator('[data-review-stock-links]');await stocks.locator('summary').click();
 await byButton(stocks,'Выдать в заказ').tap();
 await byButton(stocks,'Вернуть в резерв').tap();
 await byButton(stocks,'Выдать в заказ').tap();
 await page.keyboard.press('Escape');
 await page.getByRole('tab',{name:'Обзор',exact:true}).tap();
 const panel=page.locator('#oc-progress');
 await disclose(panel);
 const row=panel.locator('[data-work-id="review-mount-work"]');
 await byButton(row,'Отметить этап').tap();
 const form=formFor(page);
 await form.locator('.stage-openings summary').tap();
 await number(form,3).tap();
 await expect(form.getByLabel(/№11/)).toBeDisabled();
 const issued=await read(page);
 const reject=page.evaluate(({oid,w})=>{
  const work=window.otStockJournal().find(t=>t.id===w.id),crew='review-demo-crew';
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:crew,qty:1.4}],brigadeIds:[crew]});
  const wrong=window.OtOpeningProgress.read(window.otDatabaseSnapshot(),work).items.find(i=>i.no===3);
  return window.otCommitBrigadeStage({plan,work,rate:300,openingIds:[wrong.id],
   event:{id:'wrong-opening',workId:work.id,brigadeId:crew,qty:1.4,date:new Date().toLocaleDateString('sv-SE')},
   reviewTargetIds:[window.otDatabaseSnapshot().orders.find(o=>o.id===oid).reviewStockLinksV1[0].targetId]});
 },{oid,w});
 await expect(reject).rejects.toThrow(/другому проёму/);
 expect(await read(page)).toEqual(issued);
 await number(form,3).tap();
 await number(form,4).tap();
 await expect(form.getByLabel(/№11/)).toBeEnabled();
 await expect(form).toContainText('проём 4 · Правая');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1.2');
 await form.getByLabel(/№11/).check();
 await form.getByLabel('Зарплата выплачена').check();
 await form.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await byButton(form,'Подтвердить и начислить').tap();
 await expect(form).toHaveCount(0);
 const posted=await read(page);
 expect(posted.journal.filter(t=>t.reviewStockPhase).map(t=>t.reviewStockPhase)).toEqual(['issue','return','issue','install']);
 expect(posted.journal.filter(t=>t.reviewStockPhase==='install')).toMatchObject([{qty:.06,stockCost:6}]);
 expect(posted.journal.filter(t=>t.kind==='salaryPlan')).toMatchObject([{amount:360,openingNumbersV1:[4]}]);
 expect(await sum(page)).toMatchObject({performed:1200,salaryAccrued:360,salaryPaid:360,salaryOwed:0});
 expect((await readLedger(page)).items[0].status).toBe('used');
 await row.locator('details summary').first().tap();
 await byButton(panel,'Сторнировать этап').tap();
 const undo=page.getByRole('dialog',{name:'Сторно этапа'});
 await expect(undo).toContainText('Проёмы № 4');
 await undo.getByLabel('Причина').fill('Сверка');
 await byButton(undo,'Предпросмотр').tap();
 await byButton(undo,'Подтвердить сторно').tap();
 await expect(undo).toHaveCount(0);
 const reversed=await read(page);
 expect(reversed.journal.slice(0,-1)).toEqual(posted.journal);
 expect(await sum(page)).toMatchObject({performed:0,salaryAccrued:360,salaryPaid:360,salaryOwed:0});
 expect(await integrity(page)).toEqual([]);
 await page.evaluate(async oid=>{
  const canvas=document.createElement('canvas');canvas.width=80;canvas.height=40;
  const g=canvas.getContext('2d');g.fillStyle='#809fc0';g.fillRect(0,0,80,40);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
  const api=window.otOrderPhotos;
  const item=await api.compress(blob,{target:{orderId:oid,typeId:'review-supp-pooled-sides'},stage:'measurement',caption:'Синтетическое вложение',takenOn:'2026-12-14'});
  const store=new api.PhotoStore();await store.add([item]);await store.close();
 },oid);
 await page.locator('#oc-back').tap();
 await page.locator('#ot-backup-button').tap();
 const [download]=await Promise.all([page.waitForEvent('download'),byButton(page,'Скачать копию с фото').tap()]);
 const exported=JSON.parse(require('fs').readFileSync(await download.path(),'utf8'));
 expect(exported.version).toBe(4);
 expect(exported.photos.items).toMatchObject([{target:{orderId:oid,typeId:'review-supp-pooled-sides'},caption:'Синтетическое вложение'}]);
 expect(exported.database.journal).toEqual(reversed.journal);
 const c2=await browser.newContext({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
 const next=await c2.newPage();
 next.on('dialog',d=>d.accept());
 await next.goto('http://127.0.0.1:8080/');
 await next.locator('#ot-backup-button').click();
 const file=()=>next.locator('#ot-import-file').setInputFiles({name:'combined.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 const load=next.waitForEvent('load');
 await file();await load;
 expect(await read(next)).toEqual(reversed);
 expect(reversed.orders.filter(o=>o.parent===oid).map(o=>o.id)).toEqual(['east','west']);
 expect(reversed.journal.filter(t=>t.kind==='payment')).toMatchObject([{orderId:oid,amount:750}]);
 expect(await sum(next)).toMatchObject({received:750});
 expect(await next.evaluate(()=>['east','west'].map(id=>window.otFinancialSummary(id).received))).toEqual([0,0]);
 expect(await readLedger(next)).toEqual(await readLedger(page));
 expect(await integrity(next)).toEqual([]);
 expect(await sum(next)).toMatchObject({performed:0,salaryAccrued:360,salaryPaid:360,salaryOwed:0});
 const stored=await next.evaluate(async()=>{
  const store=new window.otOrderPhotos.PhotoStore(),photos=(await store.archive()).items;await store.close();
  return photos;
 });
 expect(stored).toEqual(exported.photos.items);
 await next.locator('#ot-backup-button').click();await file();
 await expect(next.locator('#ot-backup-message')).toContainText('уже восстановлена');
 expect(await read(next)).toEqual(reversed);
 expect(await readLedger(next)).toEqual(await readLedger(page));
 await c2.close();
});

test('Mounting from cutting preserves its measured opening after return and reissue',async({page})=>{
 const f=require('./fixtures/review-stock-issue.cjs')(),oid=f.orderId;
 const w=f.db.journal.find(t=>t.kind==='accrual');
 Object.assign(w,{name:'Ламинированные откосы',amount:2600,qty:2.6,wageRateOverride:300});
 f.db.journal.push({...w,id:'white',name:'Белые откосы',qty:6.8,amount:6800});
 await page.addInitScript(f=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(f.db));localStorage.setItem('otRemnantsV1',JSON.stringify(f.ledger));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(f.directory));
 },f);
 page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+oid+'"]').tap();
 await openProduction(page,'cut');
 const stocks=page.locator('[data-review-stock-links]');await stocks.locator('summary').click();
 await byButton(stocks,'Выдать в заказ').tap();
 await byButton(stocks,'Вернуть в резерв').tap();
 const returned=await read(page);
 expect(returned.journal.filter(t=>t.reviewStockPhase).map(t=>t.reviewStockPhase)).toEqual(['issue','return']);
 await byButton(stocks,'Выдать в заказ').tap();
 const issued=await read(page);
 const work=stocks.getByLabel('Работа для монтажа');
 await work.selectOption('white');
 await byButton(stocks,'Оформить монтаж').tap();
 await expect(page.locator('dialog.ot-stage')).toHaveCount(0);
 await expect(stocks.getByRole('status')).toContainText('другому виду работ');
 expect(await read(page)).toEqual(issued);
 await work.selectOption(w.id);
 await byButton(stocks,'Оформить монтаж').tap();
 const form=page.locator('dialog.ot-stage');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1.2');
 await expect(form.getByLabel('Объём работ за этап')).toHaveJSProperty('readOnly',true);
 await expect(form).toContainText('проём 4');
 await byButton(form,'Подтвердить и начислить').tap();
 await expect(form).toHaveCount(0);
 const posted=await read(page);
 const moves=posted.journal.filter(t=>t.reviewStockPhase);
 expect(moves.map(t=>t.reviewStockPhase)).toEqual(['issue','return','issue','install']);
 expect(moves[3].reviewStockIssueId).toBe(moves[2].id);
 expect(posted.journal.filter(t=>t.kind==='salaryPlan')).toMatchObject([{amount:360,openingNumbersV1:[4]}]);
 await page.reload();
 expect(await read(page)).toEqual(posted);
 expect(await integrity(page)).toEqual([]);
});
