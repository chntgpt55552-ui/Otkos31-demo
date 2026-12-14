const {test,expect}=require('@playwright/test');
const key='otkos31_orders_alzex_one_journal_v1';
async function start(page,width=360,status='Просчёт'){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(({key,status})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,
   orders:[{id:'sample-kit',name:'Учебный объект',parent:null,status}],journal:[]}));
 },{key,status});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="'+status+'"]').click();
 await page.locator('[data-orders-open="sample-kit"]').click();
 const d=page.locator('dialog[open]').last();
 const button=name=>d.getByRole('button',{name,exact:true});
 const fill=(label,x)=>d.getByLabel(label,{exact:true}).fill(String(x));
 const choose=(name,v)=>d.getByRole('combobox',{name,exact:true}).selectOption(v);
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const open=()=>page.locator('#oc-opening-kit').click();
 const quick=()=>page.locator('#oc-add-window').click();
 const fit=async()=>{
  expect(await d.evaluate(e=>Math.max(0,e.scrollWidth-e.clientWidth,...[...e.querySelectorAll('main')].map(m=>m.scrollWidth-m.clientWidth)))).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 };
 const slopes=async()=>{await fill('Высота, мм',1400);await fill('Ширина, мм',1500);await fill('Глубина откоса, мм',200);};
 const sill=async()=>{await fill('Длина подоконника, мм',1650);await fill('Глубина подоконника, мм',300);};
 const closed=()=>expect(d).toHaveCount(0);
 return {d,button,fill,choose,read,open,quick,fit,slopes,sill,closed};
}
for(const width of [320,360,390,430]){
 test('opening kit on '+width+'px: one source for list, drawing, assignment and offline reopen',async({page,context})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const {d,button,fill,choose,read,open,quick,fit,slopes,sill,closed}=await start(page,width);
  await quick();await button('Вместе').click();await slopes();await sill();await fill('Одинаковых окон, шт.',3);
  await button('Эскиз').click();await fit();
  await button('Изменить · Ширина').click();await fill('Ширина на эскизе, мм',1510);
  await d.locator('.ok-inline').press('Enter');await button('Список').click();
  await expect(d.getByLabel('Ширина, мм',{exact:true})).toHaveValue('1510');
  await d.locator('.ok-fold>summary').filter({hasText:/^Комплектация/}).click();
  await choose('Откосы','laminated');await choose('Плёнка откосов',{index:1});
  await choose('Подоконник','Danke');await choose('Декор · Danke',{index:2});await fit();
  await button('Сохранить замеры').click();await closed();
  const first=await read(),o=first.orders[0];
  expect(o.windowTypes).toHaveLength(1);expect(o.importedSillsV1).toHaveLength(3);
  expect(o.openingKitV1.items.map(i=>i.no)).toEqual([1,2,3]);
  await open();await fit();
  await d.getByLabel('№1',{exact:true}).check();await d.getByLabel('№3',{exact:true}).check();
  await button('Список').click();await button('Изменить · 2').click();
  await choose('Подоконник','LG Hausys');await choose('Плёнка подоконника',{index:2});
  await expect(d).toContainText('Основа производства включена');await fit();
  await button('Применить').click();expect(await read()).toEqual(first);
  await button('По типам').click();await d.locator('.ok-item').nth(1).click();
  await fill('Ширина, мм',1680);await choose('Откосы','white');await fit();
  await button('Применить').click();await button('Сохранить').click();await closed();
  const edited=await read(),order=edited.orders[0];
  expect(order.openingKitV1.items.map(i=>i.id)).toEqual(o.openingKitV1.items.map(i=>i.id));
  expect(order.importedSillsV1.map(s=>s.material)).toEqual(['LG Hausys · Тёмный дуб · UQ901-U4','Danke · 102 · Белый сатин','LG Hausys · Тёмный дуб · UQ901-U4']);
  expect(order.windowTypes.map(t=>[t.geometry.width,t.planned])).toEqual([[1510,2],[1680,1]]);
  expect(edited.journal).toEqual([]);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await context.setOffline(true);
  try{
   await page.reload();await expect(page.locator('#oc-opening-kit')).toBeVisible();
   expect(await read()).toEqual(edited);await open();await fit();
   await expect(d.locator('.ok-entry')).toHaveCount(3);
  }finally{await context.setOffline(false);}
  expect(errors).toEqual([]);
 });
}
test('sill only, slopes only, then attach a sill and set defaults independently',async({page})=>{
 const {d,button,choose,read,open,quick,fit,slopes,sill,closed}=await start(page,320);
 await quick();await button('Только подоконник').click();
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeHidden();
 await sill();await button('Сохранить замеры').click();await closed();
 const first=(await read()).orders[0];
 expect(first.windowTypes).toBeUndefined();expect(first.importedSillsV1[0].material).toBe('Не выбрано');
 await quick();await slopes();await button('Сохранить замеры').click();await closed();await open();
 await d.locator('.ok-entry').filter({hasText:'№2'}).locator('.ok-item').click();
 await d.getByLabel('Добавить подоконник',{exact:true}).check();await sill();
 await choose('Подоконник','Crystallit');await choose('Декор · Crystallit','Графит');
 await button('Применить').click();await button('Для новых окон…').click();
 await choose('Откосы','white');await button('Применить').click();
 await button('Сохранить').click();await closed();
 const after=await read();expect(after.orders[0].importedSillsV1).toHaveLength(2);
 expect(after.orders[0].openingKitV1.defaults.wall).toBe('white');
 await quick();await d.locator('.ok-fold>summary').filter({hasText:/^Комплектация/}).click();await fit();
 await expect(d.getByRole('combobox',{name:'Откосы',exact:true})).toHaveValue('white');
 await page.goBack();await closed();expect(await read()).toEqual(after);
});
test('select type or all, skip unchanged fields, cancel draft, reject incomplete film and stale database',async({page})=>{
 const {d,button,choose,read,open,quick,slopes,sill,closed}=await start(page);
 await quick();await button('Вместе').click();await slopes();await sill();
 await d.locator('.ok-fold>summary').filter({hasText:/^Комплектация/}).click();await choose('Откосы','laminated');
 await button('Сохранить замеры').click();await expect(d.getByRole('status')).toContainText('Выберите плёнку');
 await choose('Плёнка откосов',{index:1});await button('Сохранить замеры').click();await closed();
 const initial=await read();await open();await d.getByLabel('Тип',{exact:true}).check();
 await button('Изменить · 1').click();await choose('Подоконник','Estera');await choose('Декор · Estera','Мрамор');
 await button('Отмена').click();expect(await read()).toEqual(initial);
 await d.getByLabel('Все · 1',{exact:true}).check();await button('Изменить · 1').click();
 await choose('Откосы','white');await button('Применить').click();
 await page.evaluate(key=>localStorage.setItem(key,localStorage.getItem(key)+' '),key);
 await button('Сохранить').click();await expect(d.getByRole('alert')).toContainText('в другой вкладке');
 expect(await read()).toEqual(initial);
});

test('switch a partial combined draft to sill only without losing dimensions or creating a window',async({page})=>{
 const {d,button,fill,read,open,quick,fit,closed}=await start(page,320);
 const before=await read();
 await quick();
 await expect(button('Только откосы')).toHaveAttribute('aria-pressed','true');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeHidden();
 await button('Вместе').click();
 await fill('Длина подоконника, мм',1500);
 await fill('Глубина подоконника, мм',300);
 await button('Сохранить замеры').click();
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeFocused();
 expect(await read()).toEqual(before);
 await button('Только откосы').click();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
 await button('Вместе').click();
 await button('Оставить только подоконник').click();
 await expect(d).toHaveAttribute('aria-label','Замер подоконника');
 await expect(button('Только подоконник')).toHaveAttribute('aria-pressed','true');
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeDisabled();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1500');
 await expect(d.getByLabel('Глубина подоконника, мм',{exact:true})).toHaveValue('300');
 await fill('Одинаковых подоконников, шт.',2);
 await fit();
 await button('Сохранить замеры').click();await closed();
 const saved=await read(),order=saved.orders[0];
 expect(order.windowTypes).toBeUndefined();
 expect(order.openingKitV1.items.every(i=>i.rowId===undefined&&i.sill)).toBe(true);
 expect(order.importedSillsV1.map(({length,depth,count})=>[length,depth,count])).toEqual([[1500,300,1],[1500,300,1]]);
 expect(saved.journal).toEqual(before.journal);
 await page.reload();await open();
 await expect(d.getByRole('button',{name:/Проём №[12] · Под\. 1500 × 300/})).toHaveCount(2);
});

test('advanced constructor opens the sill-only form without adding a window type',async({page})=>{
 const {d,button,read,sill,closed}=await start(page);
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await card.locator('[data-calc-section=measure] > summary').click();
 await card.getByRole('button',{name:'Конструктор окон',exact:true}).click();
 await button('＋ Подоконник без откосов').click();
 await expect(d).toHaveAttribute('aria-label','Замер подоконника');
 await expect(button('Только подоконник')).toHaveAttribute('aria-pressed','true');
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeHidden();
 await sill();await button('Сохранить замеры').click();await closed();
 const saved=await read();
 expect(saved.orders[0].windowTypes).toBeUndefined();
 expect(saved.orders[0].importedSillsV1).toHaveLength(1);
 expect(saved.journal).toEqual([]);
});

test('an order in work keeps the original protection against adding a linked sill',async({page})=>{
 const {d,quick,read}=await start(page,360,'В работе');
 const before=await read();
 await quick();
 await expect(d.getByRole('group',{name:'Что замеряем'})).toBeHidden();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeVisible();
 expect(await read()).toEqual(before);
});

test('three independent slope depths and the sill survive the transition and save together',async({page})=>{
 const {d,button,choose,quick,slopes,sill,read,open,closed}=await start(page,320);
 const before=await read();
 await quick();await button('Вместе').click();await slopes();await sill();
 await d.locator('.ok-fold>summary').filter({hasText:/^Комплектация/}).click();
 await choose('Подоконник','Витраж VPL');await choose('Декор · Витраж VPL','Орех матовый');
 await button('Другая форма или разные глубины').click();
 await expect(d.getByLabel('Режим замера',{exact:true})).toHaveValue('advanced');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1650');
 await expect(d.getByLabel('Глубина подоконника, мм',{exact:true})).toHaveValue('300');
 await expect(d.getByRole('combobox',{name:'Декор · Витраж VPL',exact:true})).toHaveValue('Орех матовый');
 await button('К подоконнику').click();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeFocused();
 expect(await read()).toEqual(before);
 const depths=d.locator('.wm-type').getByLabel('Глубина, мм',{exact:true});
 await expect(depths).toHaveCount(3);
 for(const [index,value] of ['170','250','310'].entries())await depths.nth(index).fill(value);
 await button('Сохранить замеры').click();await closed();
 const saved=await read(),order=saved.orders[0],type=order.windowTypes[0];
 expect(type.geometry.parts.map(p=>[p.side,p.length,p.depth])).toEqual([['Левая',1400,170],['Правая',1400,250],['Верхняя',1500,310]]);
 expect(order.windowTypes).toHaveLength(1);
 expect(order.openingKitV1.items).toMatchObject([{rowId:type.id,copy:1,sill:{material:'Витраж VPL · Орех матовый',length:1650,depth:300}}]);
 expect(order.importedSillsV1).toHaveLength(1);
 expect(saved.journal).toEqual(before.journal);
 await page.reload();await open();
 await expect(d.getByRole('button',{name:/Проём №1 .*Под\. 1650 × 300/})).toBeVisible();
});

for(const shape of ['triangle','house']){
 test('combined draft can use '+shape+' and complete the sill in the advanced constructor',async({page})=>{
  const {d,button,fill,quick,slopes,read,closed}=await start(page,360);
  const before=await read();
  await quick();await button('Вместе').click();await slopes();
  await fill('Длина подоконника, мм',1600);
  await button('Другая форма или разные глубины').click();
  await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1600');
  page.once('dialog',dlg=>dlg.accept());
  await d.getByLabel('Геометрия',{exact:true}).selectOption(shape);
  const leftRoof=shape==='triangle'?'Верхняя наклонная левая':'Верхняя левая';
  const roof=await d.getByRole('button',{name:leftRoof,exact:true}).locator('path[stroke="#e6ad55"]').getAttribute('d');
  const coords=roof.match(/-?\d+(?:\.\d+)?/g).map(Number);
  expect(coords[1]).not.toBe(coords[3]);
  const lengths=d.locator('.wm-type').getByLabel('Длина детали, мм',{exact:true});
  const depths=d.locator('.wm-type').getByLabel('Глубина, мм',{exact:true});
  await expect(lengths).toHaveCount(4);
  await expect(lengths.nth(0)).toHaveValue('1400');await expect(lengths.nth(1)).toHaveValue('1400');
  for(const [index,len,depth] of [[2,'820','240'],[3,'880','265']]){
   await lengths.nth(index).fill(len);
   await lengths.nth(index).press('Tab');
   await expect(depths.nth(index)).toBeFocused();
   await depths.nth(index).fill(depth);
  }
  await button('Сохранить замеры').click();
  await expect(d.getByRole('alert')).toHaveText('Заполните оба размера подоконника');
  expect(await read()).toEqual(before);
  await fill('Глубина подоконника, мм',290);
  await button('Сохранить замеры').click();await closed();
  const saved=await read(),order=saved.orders[0],type=order.windowTypes[0];
  expect(type.geometry.geometry).toBe(shape);
  expect(type.geometry.parts.map(p=>[p.length,p.depth])).toEqual([[1400,200],[1400,200],[820,240],[880,265]]);
  expect(order.openingKitV1.items).toMatchObject([{rowId:type.id,sill:{length:1600,depth:290}}]);
  expect(order.importedSillsV1).toHaveLength(1);
  expect(saved.journal).toEqual(before.journal);
 });
}

test('DEV-006 P0: transfer the selected physical opening from the mobile catalog and reopen it',async({page})=>{
 await page.setViewportSize({width:360,height:820});
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const sill={label:'Проём №2',material:'Не выбрано',length:1650,depth:300,count:1};
  const geometry={mode:'simple',geometry:'rectangle',width:1500,height:1400,depth:200,parts:[
   {side:'Левая',length:1400,depth:200},{side:'Правая',length:1400,depth:200},{side:'Верхняя',length:1500,depth:200}]};
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,journal:[],orders:[
   {id:'root',name:'Учебный объект',parent:null,status:'Просчёт',windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry}],
    windowAllocations:[{projectId:'src',typeId:'type',quantity:2}]},
   {id:'src',name:'Подпроект А',parent:'root',status:'Просчёт',openingKitV1:{items:[
    {id:'physical-a',no:1,rowId:'type',copy:1,choice:{}},
    {id:'physical-b',no:2,rowId:'type',copy:2,choice:{},sill}]},importedSillsV1:[sill]},
   {id:'dst',name:'Подпроект Б',parent:'root',status:'Просчёт'},
  ]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').click();
 const children=page.locator('[data-orders-kids="root"]');
 if(await children.getAttribute('aria-expanded')==='false')await children.click();
 await page.locator('[data-orders-open="src"]').click();
 await expect(page.locator('#oc-title')).toHaveText('Подпроект А');
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await page.locator('[data-calc-section=measure] > summary').click();
 await page.locator('[data-pass-group=windowTypes] > summary').click();
 await page.getByRole('button',{name:'Перенести · Окно А',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Перенос комплектации'});
 await dialog.getByLabel('Куда перенести').selectOption({label:'Подпроект Б'});
 await dialog.getByLabel('Комплектация',{exact:true}).selectOption({label:'Основная комплектация · 2 шт.'});
 await dialog.getByLabel('№1',{exact:true}).uncheck();
 await dialog.getByLabel('Количество для переноса').fill('1');
 await dialog.getByRole('button',{name:'Перенести окна'}).click();
 await expect(dialog).toHaveCount(0);
 await page.reload();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const after=await read();
 expect(after.orders[1].openingKitV1.items.map(i=>i.id)).toEqual(['physical-a']);
 expect(after.orders[1].importedSillsV1).toEqual([]);
 expect(after.orders[2].openingKitV1.items).toMatchObject([{id:'physical-b',no:2,copy:1,sill:{label:'Проём №2'}}]);
 expect(after.orders[2].importedSillsV1).toEqual([after.orders[2].openingKitV1.items[0].sill]);
 expect(after.journal).toEqual([]);
 await page.reload();
 expect(await read()).toEqual(after);
});
