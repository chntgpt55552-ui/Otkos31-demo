'use strict';
const {test,expect}=require('@playwright/test');
const storage='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,
 parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
function seed(status='Просчёт',legacy=false){
 const id='root',sill={label:'Проём №2',material:'Danke · 102 · Белый сатин',length:2600,depth:300,count:1};
 const order={id,date:'2026-01-03',name:'Учебный объект',parent:null,status,
  windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:3,geometry}],
  windowAllocations:[{projectId:id,typeId:'type',quantity:3}]};
 if(!legacy){
  order.openingKitV1={items:Array.from({length:3},(_,i)=>({id:'phys-'+(i+1),no:i+1,rowId:'type',copy:i+1,
   choice:{wall:'white',...(i===1?{brand:'Danke',decor:'102 · Белый сатин'}:{})},...(i===1?{sill}:{})}))};
  order.importedSillsV1=[sill];
 }
 return {schemaVersion:10,devProjectsV1:true,orders:[order],journal:[]};
}
async function open(page,db){
 await page.addInitScript(({storage,db})=>{if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));},{storage,db});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(status=>{const select=document.querySelector("#ot-orders-status");select.value=status;select.dispatchEvent(new Event("change",{bubbles:true}));},db.orders[0].status);
 await page.locator('[data-orders-open="root"]').click();
 return page.locator('#ot-order-card');
}
const win=(card,n)=>card.getByRole('button',{name:new RegExp('(?:^| · )Окно '+n+' ·')});
const board=page=>page.getByRole('dialog',{name:'Комплектация',exact:true});
for(const width of [320,390])test('individual sketch and editor preserve exact physical ID on resize '+width,async({page})=>{
 await page.setViewportSize({width,height:844});
 const card=await open(page,seed()),before=await read(page);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,2).click();
 await expect(card.locator('.sketch-caption')).toContainText('Danke');
 await expect(card.locator('.sketch-caption')).toContainText('1 шт.');
 await expect(card.locator('.blueprint svg text').filter({hasText:'Подоконник ·'})).toHaveText(/^Подоконник · 2\s?600 × 300 мм$/);
 await expect(card.getByRole('button',{name:'Редактировать замер',exact:true})).toHaveCount(0);
 await card.getByRole('button',{name:'Открыть окно № 2',exact:true}).click();
 const d=board(page);
 await expect(d.locator('h3')).toContainText('Проём №2');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('2600');
 expect(await read(page)).toEqual(before);
 await d.getByLabel('Ширина, мм',{exact:true}).fill('2700');
 await d.getByRole('button',{name:'Применить',exact:true}).click();
 expect(await read(page)).toEqual(before);
 await d.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(d).toHaveCount(0);
 const after=await read(page),order=after.orders[0];
 expect(after.journal).toEqual(before.journal);
 expect(order.openingKitV1.items.map(i=>i.id)).toEqual(before.orders[0].openingKitV1.items.map(i=>i.id));
 const changed=order.openingKitV1.items.find(i=>i.id==='phys-2');
 expect(order.windowTypes.find(t=>t.id===changed.rowId).geometry.width).toBe(2700);
 expect(order.windowTypes.find(t=>t.id==='type').geometry.width).toBe(2500);
 expect(order.importedSillsV1).toEqual(before.orders[0].importedSillsV1);
 await expect(card.getByRole('button',{name:'Открыть окно № 2',exact:true})).toBeVisible();
 await expect(card.locator('.sketch-caption')).toContainText('Danke');
 await expect(card.locator('.blueprint')).toContainText(/2\s?700 мм/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
test('locked opening is a read-only exact view',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const card=await open(page,seed('В работе')),before=await read(page);
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,2).click();
 await card.getByRole('button',{name:'Открыть окно № 2',exact:true}).click();
 const d=board(page);
 await expect(d.locator('h3')).toContainText('Проём №2');
 await expect(d.locator('.kg-spec')).toContainText('2600 × 300 мм');
 await expect(d.getByRole('button',{name:'Применить',exact:true})).toHaveCount(0);
 expect(await read(page)).toEqual(before);
 await d.getByRole('button',{name:'К списку проёмов',exact:true}).click();
 await d.getByRole('button',{name:'Назад к заказу',exact:true}).click();
 await expect(d).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
test('legacy physical slot opens exact native editor without writing draft IDs',async({page})=>{
 const card=await open(page,seed('Просчёт',true)),before=await read(page);
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,3).click();
 await card.getByRole('button',{name:'Открыть окно № 3',exact:true}).click();
 const d=board(page);
 await expect(d.locator('h3')).toContainText('Проём №3');
 expect(await read(page)).toEqual(before);
 await d.getByRole('button',{name:'Отмена',exact:true}).click();
 await d.getByRole('button',{name:'Назад к заказу',exact:true}).click();
 await expect(d).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('legacy save binds the new physical ID and restores the selected opening',async({page})=>{
 const card=await open(page,seed('Просчёт',true)),before=await read(page);
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,3).click();
 await card.getByRole('button',{name:'Открыть окно № 3',exact:true}).click();
 const d=board(page);
 await expect(d.locator('h3')).toContainText('Проём №3');
 await d.getByLabel('Ширина, мм',{exact:true}).fill('2800');
 await d.getByRole('button',{name:'Применить',exact:true}).click();
 await d.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(d).toHaveCount(0);
 await expect(card.getByRole('button',{name:'Открыть окно № 3',exact:true})).toBeVisible();
 await expect(card.locator('.blueprint')).toContainText(/2\s?800 мм/);
 const after=await read(page);
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].openingKitV1.items).toHaveLength(3);
 expect(after.orders[0].openingKitV1.items.find(i=>i.no===3).id).toBe(await card.locator('.sketch-instance[aria-pressed=true]').getAttribute('data-instance'));
});
test('same opening number in child and parent opens the exact child in view-only mode',async({page})=>{
 const db=seed('В работе');
 db.orders[0].windowTypes[0].planned=4;
 db.orders[0].windowAllocations.push({projectId:'child',typeId:'type',quantity:1});
 // The legacy child has the same number as a parent opening.
 db.orders.push({id:'child',name:'Подпроект',parent:'root',status:'Закрыто',date:'2026-01-03'});
 const card=await open(page,db),before=await read(page);
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 await card.getByRole('button',{name:/^Подпроект · Окно 1 ·/}).click();
 await card.getByRole('button',{name:'Открыть окно № 1',exact:true}).click();
 const d=board(page);
 await expect(d.locator('header')).toContainText('Подпроект');
 await expect(d.locator('h3')).toContainText('Проём №1');
 await expect(d.getByRole('button',{name:'Применить',exact:true})).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
