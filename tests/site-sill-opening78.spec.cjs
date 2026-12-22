'use strict';
const {test,expect}=require('@playwright/test');
const storage='otkos31_orders_alzex_one_journal_v1',date='2026-01-03';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const material={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const location='Основной склад';
const sill=(n,length)=>({label:'Проём №'+n,material:'Эконом',length,depth:300,count:1});
function seed(status='Просчёт'){
 const sills=[sill(1,1800),sill(2,2600)];
 const order={id:'root',date,name:'Учебный объект',parent:null,status,
  openingKitV1:{items:sills.map((s,i)=>({id:'sill-'+(i+1),no:i+1,sill:s,choice:{brand:'Эконом'}}))},
  importedSillsV1:sills};
 return {schemaVersion:11,devProjectsV1:true,orders:[order],journal:[]};
}
function workSeed(){
 const db=seed('В работе');
 db.orders.push({id:'foreign',date,name:'Другой объект',status:'В работе',parent:null});
 const sale={id:'sale',orderId:'root',kind:'accrual',name:'Подоконники',financeCentre:'sills',qty:4.4,unit:'п/м',
  price:1000,amount:4400,done:false,date,group:'Работы',article:'Стоимость работ',wageRateOverride:300,origin:'Просчёт'};
 const wage={id:'wage',orderId:'root',kind:'salaryPlan',name:sale.name,qty:4.4,unit:sale.unit,price:300,amount:1320,done:false,paid:false,
  workId:sale.id,stageWageBudgetV1:true,origin:'Автоматически по продаже работ',person:'Монтажник',group:'Зарплата',financeCentre:'sills',date};
 const purchase=(id,owner,qty,price)=>({id,kind:'purchase',orderId:null,procurementOrderIdV1:owner,
  materialId:material.id,materialFactor:1,materialBaseUnit:material.unit,name:material.name,qty,unit:material.unit,price,amount:qty*price,
  done:false,paid:false,stockReceived:true,stockReceivedOn:date,account:'Наличные',location,counterparty:'Учебный поставщик',date});
 const plan={id:'plan',orderId:'root',kind:'materialPlan',name:material.name,materialId:material.id,unit:material.unit,price:100,qty:4.4,amount:440,done:false,date};
 db.journal.push(sale,wage,purchase('buy-local','root',4,100),purchase('buy-other','foreign',8,300),plan);
 return db;
}
async function open(page,db){
 await page.addInitScript(({storage,db,material})=>{
  if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[material],
   brigadesV1:[{id:'crew',name:'Учебная',members:['Монтажник']}]}));
 },{storage,db,material});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(status=>{const s=document.querySelector('#ot-orders-status');s.value=status;s.dispatchEvent(new Event('change',{bubbles:true}));},db.orders[0].status);
 await page.locator('[data-orders-open="root"]').click();
 return page.locator('#ot-order-card');
}
const win=(card,n)=>card.getByRole('button',{name:new RegExp('(?:^| · )Окно '+n+' ·')});
const board=page=>page.getByRole('dialog',{name:'Комплектация',exact:true});
const form=page=>page.getByRole('dialog',{name:'Подтверждение исполнения'});
const pick=async(card,n)=>{
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 await win(card,n).click();
};
for(const width of [320,390])test('standalone sill opens exact editor, saves only selected item and retains its identity '+width,async({page})=>{
 await page.setViewportSize({width,height:844});
 const card=await open(page,seed()),before=await read(page);
 await pick(card,2);
 await expect(card.locator('.sketch-instance')).toHaveCount(2);
 await expect(card.locator('.sketch-caption')).toHaveText(/Эконом\s*1 шт\./);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(card.locator('.sketch-calculation')).toContainText('Подоконники · 1 шт. · 2,6 п.м.');
 await card.locator('.sketch-norms summary').click();
 await expect(card.locator('.sketch-norms')).toContainText('Нормативная потребность отдельного объёма');
 expect(await read(page)).toEqual(before);
 await card.getByRole('button',{name:'Открыть окно № 2',exact:true}).click();
 const d=board(page);await expect(d.locator('h3')).toContainText('Проём №2');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('2600');
 await d.getByLabel('Длина подоконника, мм',{exact:true}).fill('2700');
 await d.getByRole('button',{name:'Применить',exact:true}).click();
 expect(await read(page)).toEqual(before);
 await d.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(d).toHaveCount(0);
 const after=await read(page),order=after.orders[0];
 expect(after.journal).toEqual(before.journal);
 expect(order.openingKitV1.items.map(i=>i.id)).toEqual(['sill-1','sill-2']);
 expect(order.importedSillsV1.map(s=>s.length)).toEqual([1800,2700]);
 await expect(card.getByRole('button',{name:'Открыть окно № 2',exact:true})).toBeVisible();
 await expect(card.locator('.sketch-calculation')).toContainText('Подоконники · 1 шт. · 2,7 п.м.');
 await card.getByRole('tab',{name:'Материалы',exact:true}).click();
 await expect(card.locator('.sketch-calculation')).toContainText('Подоконники · 1 шт. · 2,7 п.м.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
test('standalone sill scope posts one exact stage and uses only actual own-order stock at its purchase price',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const card=await open(page,workSeed()),before=await read(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await pick(card,1);
 await expect(win(card,1)).toHaveClass(/open/);
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 let d=form(page);await expect(d.getByLabel('Объём работ за этап')).toHaveValue('1.8');
 await d.getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await read(page)).toEqual(before);
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 d=form(page);await d.getByLabel('Бригада',{exact:true}).selectOption('crew');
 await d.getByLabel('Тариф этапа').fill('300');
 await d.getByRole('button',{name:'Заполнить по спецификации'}).click();
 const quantity=d.getByLabel(/Основной склад: Подоконник/);
 await expect(quantity).toHaveAttribute('max','4');
 await quantity.fill('2');
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await d.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();
 await expect(d).toHaveCount(0);
 await expect(win(card,1)).toHaveClass(/done/);
 await expect(win(card,2)).toHaveClass(/open/);
 await expect(card.getByRole('button',{name:'Отметить выполнение',exact:true})).toHaveCount(0);
 const after=await read(page);
 expect(after.orders).toEqual(before.orders);
 expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
 const entries=after.journal.slice(before.journal.length);
 expect(entries.map(t=>t.kind)).toEqual(['salaryPlan','stockOut']);
 expect(entries[0]).toMatchObject({workId:'sale',openingIdsV1:['sill-1'],openingScopeV1:'sills',qty:1.8,amount:540,done:true,paid:false});
 expect(entries[1]).toMatchObject({orderId:'root',qty:2,materialId:'sill',stockCost:200,orderStockCostV1:true,done:true,stageId:entries[0].stageId});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(card.locator('.sketch-calculation')).toContainText('План 1,8 · выполнено 1,8 п/м');
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await win(card,2).click();
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 await expect(form(page).getByLabel('Объём работ за этап')).toHaveValue('2.6');
 await expect(form(page).getByLabel(/Основной склад: Подоконник/)).toHaveAttribute('max','2');
 await form(page).getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await read(page)).toEqual(after);
 await page.reload();expect(await read(page)).toEqual(after);
});
test('linked sill appears once in all physical openings, legacy free sill never receives a guessed identity',async({page})=>{
 const db=seed();const o=db.orders[0];
 o.windowTypes=[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry:{mode:'simple',geometry:'rectangle',width:2000,height:1500,depth:200,cuttingMaterial:'white',
  parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2000,depth:200}]}}];
 o.windowAllocations=[{projectId:'root',typeId:'type',quantity:2}];
 Object.assign(o.openingKitV1.items[1],{rowId:'type',copy:1});
 o.openingKitV1.items.push({id:'slope-3',no:3,rowId:'type',copy:2,choice:{wall:'white'}});
 o.importedSillsV1.push({...sill(4,2600),label:'Свободный подоконник'});
 const card=await open(page,db),before=await read(page);
 // One type, one standalone sill and one free legacy row. The sill linked
 // to opening 2 has different geometry and must not appear as another type.
 await expect(card.locator('.opening-tabs button')).toHaveCount(3);
 await pick(card,1);
 await expect(card.locator('.sketch-instance')).toHaveCount(3);
 await expect(win(card,2)).toHaveCount(1);
 await expect(win(card,3)).toHaveCount(1);
 await expect(win(card,4)).toHaveCount(0);
 await card.getByRole('button',{name:'Открыть окно № 1',exact:true}).click();
 await expect(board(page).locator('h3')).toContainText('Проём №1');
 expect(await read(page)).toEqual(before);
});

test('split finish groups do not create an extra linked sill type',async({page})=>{
 const db=seed(),o=db.orders[0];
 o.windowTypes=[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry:{mode:'simple',geometry:'rectangle',width:2000,height:1500,depth:200,cuttingMaterial:'white',
  parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2000,depth:200}]}}];
 o.windowAllocations=[{projectId:'root',typeId:'type',quantity:2}];
 Object.assign(o.openingKitV1.items[1],{rowId:'type',copy:1});
 o.openingKitV1.items.push({id:'slope-3',no:3,rowId:'type',copy:2,choice:{wall:'laminated',film:'Дуб · TEST-C'}});
 o.importedSillsV1.push({...sill(4,2600),label:'Свободный подоконник'});
 const card=await open(page,db),before=await read(page);
 // Two effective slope groups, one standalone sill, one unlinked legacy row.
 await expect(card.locator('.opening-tabs button')).toHaveCount(4);
 await pick(card,2);
 await expect(card.locator('.sketch-instance')).toHaveCount(3);
 await expect(win(card,1)).toHaveCount(1);
 await expect(win(card,2)).toHaveCount(1);
 await expect(win(card,3)).toHaveCount(1);
 await expect(win(card,4)).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
