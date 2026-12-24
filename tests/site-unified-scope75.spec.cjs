'use strict';
const {test,expect}=require('@playwright/test');
const storage='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const date='2026-01-03';
const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,
 parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
function seed(count=100,child=false){
 const id='bulk-parent';
 const parent={id,date,name:'Объект',parent:null,status:'В работе',counterparty:'Учебный заказчик',
  windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:count,geometry}],
  windowAllocations:[{projectId:id,typeId:'type',quantity:count}],
  openingKitV1:{items:Array.from({length:count},(_,i)=>({id:'phys-'+(i+1),no:i+1,rowId:'type',copy:i+1,choice:{wall:'white'}}))}};
 const make=(orderId,n)=>{
  const sale={id:'sale-'+orderId,orderId,kind:'accrual',name:'Белые откосы',amount:5500*n,price:1000,qty:5.5*n,unit:'п/м',done:false,date,
   group:'Работы',article:'Стоимость работ',financeCentre:'slopes',wageRateOverride:300,origin:'Просчёт'};
  const wage={id:'wage-'+orderId,orderId,kind:'salaryPlan',name:sale.name,amount:1650*n,price:300,qty:5.5*n,unit:'п/м',date,
   done:false,paid:false,origin:'Автоматически по продаже работ',workId:sale.id,stageWageBudgetV1:true,
   person:'Учебный монтажник',group:'Зарплата',financeCentre:'slopes'};
  return [sale,wage];
 };
 const orders=[parent],journal=make(id,count);
 if(child){
  const childId='bulk-child';
  orders.push({id:childId,date,name:'Подпроект',parent:id,status:'В работе',
   windowTypes:[{id:'child-type',name:'Окно Б',count:2,...geometry}]});
  journal.push(...make(childId,2));
 }
 return {schemaVersion:10,devProjectsV1:true,journal,orders};
}
async function open(page,db){
 await page.addInitScript(({storage,db})=>{
  if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({person:['Учебный монтажник'],
   brigadesV1:[{id:'crew',name:'Бригада А',members:['Учебный монтажник']}],
   ...(db.journal.some(t=>t.materialId==='foam')?{materialsV1:[{name:'Пена',id:'foam',unit:'бал.'}]}:{})}));
 },{storage,db});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+db.orders[0].id+'"]').click();
 return page.locator('#ot-order-card');
}
const win=(card,n)=>card.getByRole('button',{name:new RegExp('(?:^| · )Окно '+n+' ·')});
const form=page=>page.getByRole('dialog',{name:'Подтверждение исполнения'});
const stageWin=(d,n)=>d.locator('.stage-grid button[aria-label^="Проём '+n+' ·"]');
async function enterBulk(card){
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
}
test('XPS-000006 · 30 from 100 physical IDs, cancelled preview, one confirmed stage, remaining 70',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const db=seed();
 db.journal.push(
  {kind:'purchase',date,orderId:null,id:'buy-foam',name:'Пена',materialId:'foam',unit:'бал.',qty:20,
   price:100,amount:2000,done:false,paid:false,stockReceived:true,stockReceivedOn:date,location:'Основной склад'},
  {kind:'materialPlan',date,orderId:'bulk-parent',id:'need-foam',name:'Пена',materialId:'foam',unit:'бал.',qty:10,price:100,amount:1000,done:false}
 );
 const card=await open(page,db),before=await read(page);
 await enterBulk(card);
 // Non-contiguous selection: exact IDs must not be replaced by the first 30.
 const chosen=Array.from({length:30},(_,i)=>i*3+2);
 for(const n of chosen)await win(card,n).click();
 await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveCount(30);
 await expect(card.locator('.sketch-stage-action > [role="status"]')).toHaveText('Выбрано: 30 · Объект · один вид работы');
 expect(await card.locator('.sketch-instance[aria-pressed=true]').evaluateAll(nodes=>nodes.map(el=>el.dataset.instance))).toEqual(chosen.map(n=>'phys-'+n));
 await card.getByRole('button',{name:'Отметить выбранные окна',exact:true}).click();
 let d=form(page);await expect(d).toBeVisible();
 await expect(d.getByLabel('Объём работ за этап')).toHaveValue('165');
 await expect(d.locator('.stage-grid button[aria-pressed=true]')).toHaveCount(30);
 await expect(stageWin(d,2)).toHaveAttribute('aria-pressed','true');
 await expect(stageWin(d,1)).toHaveAttribute('aria-pressed','false');
 await expect(stageWin(d,89)).toHaveAttribute('aria-pressed','true');
 expect(await read(page)).toEqual(before);
 await d.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(d).toHaveCount(0);expect(await read(page)).toEqual(before);
 await card.getByRole('button',{name:'Отметить выбранные окна',exact:true}).click();
 d=form(page);await d.getByLabel('Бригада',{exact:true}).selectOption('crew');
 await d.getByRole('button',{name:'Заполнить по спецификации'}).click();
 const foam=d.getByLabel(/Основной склад: Пена/);
 await expect(foam).toHaveValue('3');
 await foam.fill('4'); // Actual quantity is independent of the suggested plan.
 expect(await read(page)).toEqual(before);
 const promise=page.waitForEvent('dialog');
 const clicked=d.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();
 const confirmation=await promise;await confirmation.accept();await clicked;
 await expect(d).toHaveCount(0);
 await expect(card.locator('.sketch-instance.done')).toHaveCount(30);
 await expect(card.locator('.sketch-instance.open')).toHaveCount(70);
 await expect(card.locator('.sketch-stage-action > [role="status"]')).toHaveText('Выбрано: 0 · Объект · один вид работы');
 await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveCount(0);
 await expect(win(card,2)).toBeDisabled();
 const after=await read(page);
 expect(after.orders).toEqual(before.orders);
 expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
 const entries=after.journal.slice(before.journal.length);
 expect(entries.map(t=>t.kind)).toEqual(['salaryPlan','stockOut']);
 expect(entries[0].openingIdsV1).toEqual(chosen.map(n=>'phys-'+n));
 expect(entries[0]).toMatchObject({qty:165,amount:49500,done:true,paid:false});
 expect(entries[1]).toMatchObject({materialId:'foam',qty:4,done:true,stockCost:400,stageId:entries[0].stageId});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await card.getByRole('button',{name:'Все оставшиеся',exact:true}).click();
 await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveCount(70);
 await card.getByRole('button',{name:'Отметить выбранные окна',exact:true}).click();
 await expect(form(page).getByLabel('Объём работ за этап')).toHaveValue('385');
 await expect(form(page).locator('.stage-grid button[aria-pressed=true]')).toHaveCount(70);
 await form(page).getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await read(page)).toEqual(after);
});
test('XPS-000006 · numbers may repeat but bulk stage never crosses owners',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const card=await open(page,seed(3,true)),before=await read(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
 const root=card.getByRole('button',{name:/^Объект · Окно 1 ·/});
 const child=card.getByRole('button',{name:/^Подпроект · Окно 1 ·/});
 await expect(root).toBeEnabled();await expect(child).toBeEnabled();
 await child.click();
 await expect(root).toBeDisabled();
 await card.getByRole('button',{name:'Все оставшиеся',exact:true}).click();
 await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveCount(2);
 await card.getByRole('button',{name:'Отметить выбранные окна',exact:true}).click();
 await expect(form(page)).toContainText('Подпроект');
 await expect(form(page).getByLabel('Объём работ за этап')).toHaveValue('11');
 await form(page).getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await read(page)).toEqual(before);
});
for(const width of [320,390]){
 test('XPS-000003 · scope calculation follows measured type and individual, read-only '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const card=await open(page,seed(3)),before=await read(page);
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  const scope=card.locator('.sketch-calculation');
  await expect(scope).toContainText('3 шт. · 16,5 п.м. откосов');
  await expect(scope).toContainText('План 16,5 · выполнено 0 п/м');
  await expect(scope).toContainText(/16\s?500 ₽/);
  await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
  await win(card,2).click();
  await expect(scope).toContainText('Окно № 2');
  await expect(scope).toContainText('1 шт. · 5,5 п.м. откосов');
  await expect(scope).toContainText('План 5,5 · выполнено 0 п/м');
  await expect(scope).toContainText(/5\s?500 ₽/);
  await scope.locator('summary').click();
  await expect(scope).toContainText('Нормативная потребность отдельного объёма');
  await expect(scope.locator('.sketch-norms .sketch-work-line').first()).toBeVisible();
  expect(await read(page)).toEqual(before);
  await card.getByRole('tab',{name:'Материалы',exact:true}).click();
  await expect(scope).toContainText('1 шт. · 5,5 п.м. откосов');
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await expect(scope).toContainText('План 5,5 · выполнено 0 п/м');
  expect(await read(page)).toEqual(before);
 });
}
