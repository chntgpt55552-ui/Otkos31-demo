'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const key='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const tabs=['Обзор','Расчёт','Ход работ','Материалы','Финансы','КП','Документы'];
async function open(page,db){
 await page.addInitScript(({key,db})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));},{key,db});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+db.orders[0].id+'"]').click();
 return page.locator('#ot-order-card');
}
for(const width of [320,390,1024]){
 test('XPS-000003 · one live sketch, same project, type and window across tabs '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  const db=structuredClone(reference),root=db.orders[0];
  const child={id:'sketch-child',name:'Учебный подпроект',parent:root.id,status:'В работе',date:root.date,
   windowTypes:[{...structuredClone(root.windowTypes[1]),id:'sketch-child-type',name:'Окна подпроекта',count:2}]};
  const empty={id:'sketch-empty',name:'Без замеров',parent:root.id,status:'Новый замер'};
  db.orders.push(child,empty);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const card=await open(page,db),before=await read(page);
  const select=card.getByLabel('Подпроект эскиза');
  await select.selectOption(child.id);
  await expect(card.locator('.opening-tabs button')).toHaveCount(1);
  await expect(card.locator('.sketch-top strong')).toContainText('Окна подпроекта');
  await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
  await expect(card.locator('.sketch-instance')).toHaveCount(2);
  await card.locator('.sketch-instance').nth(1).click();
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 2');
  await expect(card.locator('.sketch-top strong')).toHaveText('Окно № 2');
  await expect(card.locator('.sketch-legend')).toBeVisible();
  for(const name of [...tabs.slice(1),tabs[0]]){
   await card.getByRole('tab',{name,exact:true}).click();
   await expect(card.locator('.sketch-content')).toHaveCount(1);
   await expect(card.locator('.blueprint')).toBeVisible();
   await expect(select).toHaveValue(child.id);
   await expect(card.locator('.sketch-physical')).toContainText('Окно № 2');
   await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveCount(1);
   await expect(card.locator('.sketch-top strong')).toHaveText('Окно № 2');
   const tiles=await card.locator('.sketch-instance').evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));
   expect(tiles.every(t=>t.w>=48&&t.h>=48)).toBeTruthy();
  }
  await select.selectOption(empty.id);
  await expect(card.locator('.sketch-content')).toContainText('В выбранном подпроекте нет замеров');
  await select.selectOption(child.id);
  await card.getByRole('button',{name:'Расчёт подпроекта →',exact:true}).click();
  await expect(card.locator('.tabs .current')).toHaveText('Расчёт');
  await expect(card.locator('.sketch-top strong')).toContainText('Окна подпроекта');
  expect(await read(page)).toEqual(before);
  expect(errors).toEqual([]);
 });
}
test('XPS-000006 · exact physical window opens native stage, no writes before confirmation',async({page})=>{
 await page.setViewportSize({width:390,height:820});
 const date='2026-01-03';
 const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,
  parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
 const order={id:'sample-kit',date,name:'Учебный объект 44',parent:null,status:'В работе',counterparty:'Учебный заказчик',
  windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry}],
  windowAllocations:[{projectId:'sample-kit',typeId:'type',quantity:2}],
  openingKitV1:{items:[1,2].map(n=>({id:'phys-'+n,no:n,rowId:'type',copy:n,choice:{wall:'white'}}))}};
 const sale={id:'sale',orderId:order.id,kind:'accrual',name:'Белые откосы',amount:11000,price:1000,qty:11,unit:'п/м',done:false,date,
  group:'Работы',article:'Стоимость работ',financeCentre:'slopes',wageRateOverride:300,origin:'Просчёт'};
 const wage={id:'wage',orderId:order.id,kind:'salaryPlan',name:sale.name,amount:3300,price:300,qty:11,unit:'п/м',date,
  done:false,paid:false,origin:'Автоматически по продаже работ',workId:sale.id,stageWageBudgetV1:true,
  person:'Учебный монтажник',group:'Зарплата',financeCentre:'slopes'};
 await page.addInitScript(()=>localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({person:['Учебный монтажник'],brigadesV1:[{id:'crew',name:'Бригада А',members:['Учебный монтажник']}]})));
 const card=await open(page,{schemaVersion:10,devProjectsV1:true,journal:[sale,wage],orders:[order]}),before=await read(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await card.locator('.sketch-instance').nth(1).click();
 await expect(card.locator('.sketch-physical')).toContainText('Окно № 2');
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 await expect(form).toBeVisible();
 await expect(form.locator('.stage-grid button[aria-label^="Проём 2 ·"]')).toHaveAttribute('aria-pressed','true');
 await expect(form.locator('.stage-grid button[aria-label^="Проём 1 ·"]')).toHaveAttribute('aria-pressed','false');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 expect(await read(page)).toEqual(before);
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 const dialogPromise=page.waitForEvent('dialog');
 const clicked=form.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();
 const confirmation=await dialogPromise;
 expect(confirmation.message()).toMatch(/Проёмы №\s*2(?![–,0-9])/);
 await confirmation.accept();await clicked;
 await expect(form).toHaveCount(0);
 await expect(card.locator('.sketch-physical')).toContainText('Выполнено');
 await expect(card.locator('.sketch-instance[aria-pressed=true]')).toHaveClass(/done/);
 await expect(card.getByRole('button',{name:'Отметить выполнение',exact:true})).toHaveCount(0);
 const after=await read(page);
 expect(after.orders).toEqual(before.orders);
 expect(after.journal.slice(0,2)).toEqual(before.journal);
 expect(after.journal).toHaveLength(3);
});
