const {test,expect}=require('@playwright/test');
const bottom=(d,value)=>d.getByRole('combobox',{name:'Низ окна',exact:true}).selectOption(value);
const key='otkos31_orders_alzex_one_journal_v1';
async function start(page,width=360,status='Просчёт',preloaded=false){
 await page.setViewportSize({width,height:820});
 if(!preloaded)await page.addInitScript(({key,status})=>{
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
  await quick();await bottom(d,'both');await slopes();await sill();await fill('Одинаковых окон, шт.',3);
  await button('Эскиз').click();await fit();
  const widthInput=d.locator('.ok-drawing').getByLabel('Ширина, мм',{exact:true});
  await widthInput.click();await widthInput.fill('1510');await widthInput.press('Enter');
  await expect(d.getByLabel('Глубина откоса, мм',{exact:true})).toBeFocused();
  await button('Список').click();
  await expect(d.getByLabel('Ширина, мм',{exact:true})).toHaveValue('1510');

  await choose('Откосы','laminated');await choose('Плёнка откосов',{index:1});
  await choose('Марка подоконника','Danke');await choose('Декор · Danke',{index:2});await fit();
  await button('Сохранить замеры').click();await closed();
  const first=await read(),o=first.orders[0];
  expect(o.windowTypes).toHaveLength(1);expect(o.importedSillsV1).toHaveLength(3);
  expect(o.openingKitV1.items.map(i=>i.no)).toEqual([1,2,3]);
  await open();await fit();
  await button('Выбрать').click();await d.getByLabel('№1',{exact:true}).check();await d.getByLabel('№3',{exact:true}).check();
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
 await quick();await bottom(d,'sill');
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeHidden();
 await sill();await button('Сохранить замеры').click();await closed();
 const first=(await read()).orders[0];
 expect(first.windowTypes).toBeUndefined();expect(first.importedSillsV1[0].material).toBe('Не выбрано');
 await quick();await slopes();await button('Сохранить замеры').click();await closed();await open();
 await d.locator('.ok-entry').filter({hasText:'№2'}).locator('.ok-item').click();
 await bottom(d,'both');await sill();
 await choose('Марка подоконника','Crystallit');await choose('Декор · Crystallit','Графит');
 await button('Применить').click();await button('Для новых окон…').click();
 await choose('Откосы','white');await button('Применить').click();
 await button('Сохранить').click();await closed();
 const after=await read();expect(after.orders[0].importedSillsV1).toHaveLength(2);
 expect(after.orders[0].openingKitV1.defaults.wall).toBe('white');
 await quick();await fit();
 await expect(d.getByRole('combobox',{name:'Откосы',exact:true})).toHaveValue('white');
 await page.goBack();await closed();expect(await read()).toEqual(after);
});
test('select type or all, skip unchanged fields, cancel draft, reject incomplete film and stale database',async({page})=>{
 const {d,button,choose,read,open,quick,slopes,sill,closed}=await start(page);
 await quick();await bottom(d,'both');await slopes();await sill();
 await choose('Откосы','laminated');
 await button('Сохранить замеры').click();await expect(d.getByRole('status')).toContainText('Выберите плёнку');
 await choose('Плёнка откосов',{index:1});await button('Сохранить замеры').click();await closed();
 const initial=await read();await open();await button('Выбрать').click();await d.getByLabel('Тип',{exact:true}).check();
 await button('Изменить · 1').click();await choose('Марка подоконника','Estera');await choose('Декор · Estera','Мрамор');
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
 await expect(d.getByLabel('Низ окна',{exact:true})).toHaveValue('slopes');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeHidden();
 await bottom(d,'both');
 await fill('Длина подоконника, мм',1500);
 await fill('Глубина подоконника, мм',300);
 await button('Сохранить замеры').click();
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeFocused();
 expect(await read()).toEqual(before);
 await bottom(d,'slopes');
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
 await bottom(d,'both');
 await bottom(d,'sill');
 await expect(d).toHaveAttribute('aria-label','Замер подоконника');
 await expect(d.getByLabel('Низ окна',{exact:true})).toHaveValue('sill');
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
 await card.getByRole('button',{name:'Замеры и эскизы',exact:true}).click();
 await bottom(d,'sill');
 await expect(d).toHaveAttribute('aria-label','Замер подоконника');
 await expect(d.getByLabel('Низ окна',{exact:true})).toHaveValue('sill');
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
 await expect(d.getByRole('group',{name:'Отделка окна'})).toBeHidden();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
 await expect(d.getByLabel('Высота, мм',{exact:true})).toBeVisible();
 expect(await read()).toEqual(before);
});

test('three independent slope depths and the sill survive the transition and save together',async({page})=>{
 const {d,button,choose,quick,slopes,sill,read,open,closed}=await start(page,320);
 const before=await read();
 await quick();await bottom(d,'both');await slopes();await sill();

 await choose('Марка подоконника','Витраж VPL');await choose('Декор · Витраж VPL','Орех матовый');
 await button('Вид детали').click();
 await expect(d.locator('.wm-type[open]')).toHaveAttribute('data-geometry-mode','advanced');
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
 await expect(d.locator('.ok-item').first()).toContainText('Глубины, мм · Л 170 / П 250 / В 310');
});

for(const shape of ['triangle','house']){
 test('combined draft can use '+shape+' and complete the sill in the advanced constructor',async({page})=>{
  const {d,button,fill,quick,slopes,read,closed}=await start(page,360);
  const before=await read();
  await quick();await bottom(d,'both');await slopes();
  await fill('Длина подоконника, мм',1600);
  await button('Вид детали').click();
  await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1600');
  page.once('dialog',dlg=>dlg.accept());
  await d.getByLabel('Геометрия',{exact:true}).selectOption(shape);
  const leftRoof=shape==='triangle'?'Верхняя наклонная левая':'Верхняя левая';
  // Compare both roof captions and the transparent hit areas across sides.
  for(const selector of ['rect:not([fill="transparent"])','rect[fill="transparent"]']){
   const chips=d.locator('.wm-type > svg.wm-scheme '+selector);
   await expect(chips).toHaveCount(4);
   const [a,b]=await Promise.all([chips.nth(0).boundingBox(),chips.nth(1).boundingBox()]);
   expect(a.x+a.width).toBeLessThan(b.x);
  }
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

test.describe('UX-04 mobile measurement draft',()=>{
 test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 async function series(page,width=360,height=694){
  const k=await start(page,width);
  await page.setViewportSize({width,height});
  const {quick,button,fill,d}=k;
  const before=await k.read();
  await quick();await bottom(d,'both');
  await expect(button('Вид детали')).toBeInViewport({ratio:1});
  await expect(button('Сохранить замеры')).toBeInViewport({ratio:1});
  await expect(d.getByLabel('Низ окна',{exact:true})).toBeInViewport({ratio:1});
  await fill('Высота, мм',1500);await fill('Ширина, мм',900);await fill('Глубина откоса, мм',300);
  await fill('Длина подоконника, мм',2000);await fill('Глубина подоконника, мм',800);
  await button('Вид детали').tap();
  return {...k,before,mode:button('Контур пальцем'),node:d.getByRole('region',{name:'Узел 2',exact:true})};
 }
 for(const [width,height] of [[320,640],[360,694],[390,844],[430,820]]){
  test('diagram, depth shortcuts, sill and footer fit '+width+'px',async({page})=>{
   const {d,button,mode,fit,before,read,closed}=await series(page,width,height);
   for(const selector of ['.wm-type > svg.wm-scheme','svg.wm-contour']){
    if(selector.includes('contour'))await mode.tap();
    await fit();
    const plot=d.locator(selector);
    await expect(plot).toBeInViewport({ratio:1});
    const layout=await plot.evaluate(e=>{
     const d=e.closest('dialog'),r=e.getBoundingClientRect();
     const top=d.querySelector('[role=status]').getBoundingClientRect().bottom;
     const bottom=d.querySelector('footer').getBoundingClientRect().top;
     return r.top>=top&&r.bottom<=bottom&&d.querySelector('details').contains(d.querySelector('.ok-advanced-opening'));
    });
    expect(layout).toBe(true);
    await expect(button('Сохранить замеры')).toBeInViewport({ratio:1});
    await button('К подоконнику').tap();
    await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeFocused();
    await expect(d.getByLabel('Глубина подоконника, мм',{exact:true})).toHaveValue('800');
    await button('К схеме').tap();await expect(plot).toBeInViewport({ratio:1});
    if(selector.includes('scheme')){
     await button('Правая').tap();
     const depth=d.getByRole('region',{name:'Правая',exact:true}).getByLabel('Глубина, мм',{exact:true});
     await expect(depth).toBeFocused();await depth.fill('220');
     await expect(d.locator('.wm-type > summary')).toContainText('300 / 220 / 300');
     // A side editor can be taller than a short phone's sketch. Neither
     // the contour switch nor the profile selector may be covered by it.
     await expect.poll(()=>d.evaluate(dialog=>{
      const side=dialog.querySelector('.wm-on-sketch');
      if(!side)return false;
      const panel=side.getBoundingClientRect();
      const bounds=side.closest('.wm-type').querySelector(':scope > svg.wm-scheme').getBoundingClientRect();
      return panel.top>=bounds.top-1&&panel.bottom<=bounds.bottom+1;
     })).toBe(true);
     await expect(mode).toBeInViewport({ratio:1});
    }
   }
   await button('Отмена').tap();await expect(d.getByRole('alertdialog')).toBeVisible();
   await button('Выйти без сохранения').tap();await closed();
   expect(await read()).toEqual(before);
  });
 }
 test('drag, undo and restore original depths keep the attached sill, Back preserves a draft',async({page})=>{
  const {d,button,mode,node,before,read,closed}=await series(page);
  const depths=d.locator('.wm-type').getByLabel('Глубина, мм',{exact:true});
  for(const [i,v] of ['200','240','310'].entries())await depths.nth(i).fill(v);
  await mode.tap();
  const target=d.locator('svg.wm-contour [data-node="2"]');
  const x=node.getByLabel('X',{exact:true});
  await expect(x).toHaveValue('900');
  await expect(target).toBeInViewport();
  const [cx,cy]=await target.evaluate(el=>{const b=el.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];});
  const cdp=await page.context().newCDPSession(page);
  const touch=async(type,dx=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'||type==='touchMove'?[{x:cx+dx,y:cy}]:[]});
  await touch('touchStart');await touch('touchMove',30);await touch('touchCancel');
  await expect(x).toHaveValue('900');await expect(button('Отменить сдвиг')).toBeDisabled();
  await touch('touchStart');await touch('touchMove',28);await touch('touchEnd');
  await expect(x).not.toHaveValue('900');
  const changed=await x.inputValue();
  await page.goBack();await expect(d.getByRole('alertdialog')).toBeVisible();
  expect(await read()).toEqual(before);
  await button('Продолжить замер').tap();await expect(d.getByRole('alertdialog')).toHaveCount(0);
  await expect(x).toHaveValue(changed);
  const depth=node.getByLabel('Глубина',{exact:true});
  await depth.fill('290');
  await expect(depth).toBeFocused();
  await button('Отменить сдвиг').tap();await expect(x).toHaveValue('900');await expect(depth).toHaveValue('290');
  page.once('dialog',dlg=>dlg.dismiss());await button('К исходному замеру').tap();await expect(node).toBeVisible();
  page.once('dialog',dlg=>dlg.accept());await button('К исходному замеру').tap();await expect(mode).toBeVisible();
  await expect(d.getByLabel('Глубина подоконника, мм',{exact:true})).toHaveValue('800');
  await button('Сохранить замеры').tap();await closed();
  const saved=await read(),o=saved.orders[0],w=o.windowTypes[0];
  expect(w.geometry.parts.map(p=>p.depth)).toEqual([200,240,310]);
  expect(w.geometry.nodes).toBeUndefined();
  expect(o.openingKitV1.items).toMatchObject([{rowId:w.id,sill:{depth:800,length:2000}}]);
  expect(saved.journal).toEqual(before.journal);
 });
 test('custom coordinates recalculate immediately and persist the actual contour without a fourth slope',async({page})=>{
  const {d,button,mode,node,read,before,closed,open}=await series(page);
  await mode.tap();
  const total=d.getByRole('status');
  await expect(total).toContainText('Деталей 3 · 3,9');
  const x=node.getByLabel('X',{exact:true});
  await x.fill('1197');await expect(x).toBeFocused();
  await expect(total).toContainText('Деталей 3 · 4,226');
  await node.getByLabel('Глубина',{exact:true}).fill('270');
  await button('Сохранить замеры').tap();await closed();
  const saved=await read(),o=saved.orders[0],w=o.windowTypes[0];
  expect(w.geometry.mode).toBe('custom');
  expect(w.geometry.nodes[1]).toMatchObject({x:1197,depth:270});
  expect(w.geometry.parts.filter(p=>p.enabled)).toHaveLength(3);
  expect(o.openingKitV1.items).toMatchObject([{rowId:w.id,sill:{length:2000,depth:800}}]);
  expect(saved.journal).toEqual(before.journal);
  await page.reload();await open();
  const item=d.locator('.ok-item').first();
  await expect(item).toContainText('Контур · 3 дет.');
  await expect(item.locator('[data-shape=custom]')).toHaveAttribute('transform',/scale/);
  await item.click();await expect(d.locator('.ok-picture [data-shape=custom]')).toHaveAttribute('transform',/scale/);
  expect(await read()).toEqual(saved);
 });
 test('standalone sill draft survives Escape, Back and closing the confirmation, then saves once',async({page})=>{
  const {d,button,quick,fill,closed,read}=await start(page,320);
  const before=await read();
  await quick();await bottom(d,'sill');
  await expect(button('Вид детали')).toBeHidden();
  await fill('Длина подоконника, мм',1500);await fill('Глубина подоконника, мм',300);
  await page.keyboard.press('Escape');await expect(d.getByRole('alertdialog')).toBeInViewport();
  await page.keyboard.press('Escape');await expect(d.getByRole('alertdialog')).toHaveCount(0);
  await page.goBack();await expect(d.getByRole('alertdialog')).toBeVisible();
  await page.goBack();await expect(d.getByRole('alertdialog')).toHaveCount(0);
  await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1500');
  expect(await read()).toEqual(before);
  await button('Сохранить замеры').tap();await closed();
  await expect(page.locator('#oc-opening-kit')).toContainText('Подоконник 1500 × 300 мм');
  const saved=await read();
  expect(saved.orders[0].windowTypes).toBeUndefined();
  expect(saved.orders[0].importedSillsV1).toHaveLength(1);
  expect(saved.journal).toEqual(before.journal);
 });
});

for(const [shape,side,kind] of [['arch','Арка','Длина по дуге, мм'],['halfarch','Полуарка','Длина по дуге, мм'],['square','Нижняя','Длина детали, мм']]){
 test('UX-04 '+shape+' keeps measured sides on a round trip and saves only the current shape',async({page})=>{
  const {quick,slopes,sill,button,d,read,closed,open}=await start(page,320);
  await quick();await bottom(d,'both');await slopes();await sill();
  await button('Вид детали').click();
  const geometry=d.getByLabel('Геометрия',{exact:true});
  async function set(name){page.once('dialog',dlg=>dlg.accept());await geometry.selectOption(name);}
  await set(shape);
  const section=d.getByRole('region',{name:side,exact:true});
  const length=section.getByLabel(kind,{exact:true});
  const depth=section.getByLabel('Глубина, мм',{exact:true});
  await button('Сохранить замеры').click();await expect(length).toBeFocused();
  await length.fill('1770');await length.press('Tab');await expect(depth).toBeFocused();
  await depth.fill('260');
  if(shape!=='square')await section.getByLabel('Подъём / высота формы, мм').fill('240');
  await set('rectangle');
  await expect(d.getByRole('region',{name:'Верхняя',exact:true}).getByLabel('Длина детали, мм')).toHaveValue('1500');
  if(shape==='square')await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1650');
  await set(shape);await expect(length).toHaveValue('1770');await expect(depth).toHaveValue('260');
  if(shape==='square'){
   await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
   await expect(button('К подоконнику')).toBeHidden();
  }
  await button('Сохранить замеры').click();await closed();
  const saved=await read(),o=saved.orders[0],w=o.windowTypes[0];
  expect(w.geometry.parts).toHaveLength(shape==='square'?4:3);
  expect(w.geometry.parts.at(-1)).toMatchObject({side,length:1770,depth:260});
  if(shape==='square')expect(o.importedSillsV1||[]).toEqual([]);
  else expect(o.openingKitV1.items).toMatchObject([{rowId:w.id,sill:{depth:300,length:1650}}]);
  expect(saved.journal).toEqual([]);
  await page.reload();await open();
  await expect(d.locator('.ok-item [data-shape="'+shape+'"]')).toHaveCount(1);
 });
}

test('UX-04 sketch shortcut opens slopes on the sketch and respects the explicit sill choice',async({page})=>{
 const {d,button,fit,read}=await start(page,320);
 const card=page.locator('#ot-order-card');
 const before=await read();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await card.locator('[data-calc-section=measure] > summary').click();
 await card.getByRole('button',{name:'Замеры и эскизы',exact:true}).click();
 await expect(button('Эскиз')).toBeVisible();
 await expect(d.getByLabel('Низ окна',{exact:true})).toHaveValue('slopes');
 await expect(button('Эскиз')).toHaveAttribute('aria-pressed','true');
 await expect(d.locator('.ok-picture')).toBeVisible();
 await expect(d.locator('.ok-drawing').getByLabel('Длина подоконника, мм',{exact:true})).toBeHidden();
 await bottom(d,'both');await expect(d.locator('.ok-drawing').getByLabel('Длина подоконника, мм',{exact:true})).toBeVisible();await fit();
 await page.goBack();await expect(d).toHaveCount(0);expect(await read()).toEqual(before);
});

test('edit one of two measured openings, keep its sill draft and unwind three levels of Android Back',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const {d,button,fill,choose,quick,slopes,sill,read,open,fit,closed}=await start(page,320);
 await quick();await bottom(d,'both');await slopes();await sill();await fill('Одинаковых окон, шт.',2);
 await button('Вид детали').click();
 const depths=d.locator('.wm-type').getByLabel('Глубина, мм',{exact:true});
 for(const [index,value] of ['170','250','310'].entries())await depths.nth(index).fill(value);
 await button('Сохранить замеры').click();await closed();
 const before=await read(),initial=before.orders[0],items=initial.openingKitV1.items;
 await open();await d.locator('.ok-item').nth(1).click();await fit();
 await fill('Длина подоконника, мм',1820);await choose('Марка подоконника','Витраж VPL');
 await choose('Декор · Витраж VPL','Орех матовый');
 await button('Вид детали и стыки').click();await fit();
 await expect(d).toHaveAccessibleName('Проём №2 · форма');
 await expect(d.getByLabel('Количество окон',{exact:true})).toHaveCount(0);
 await expect(depths.nth(1)).toHaveValue('250');
 await page.goBack();await expect(button('Вид детали и стыки')).toBeVisible();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toHaveValue('1820');
 await button('Вид детали и стыки').click();await depths.nth(1).fill('275');
 await page.goBack();await expect(d.getByRole('alertdialog')).toBeVisible();
 await button('Продолжить замер').click();await expect(depths.nth(1)).toHaveValue('275');
 await button('Применить размеры').click();await fit();
 for(const [side,v] of [['слева','170'],['справа','275'],['сверху','310']])
  await expect(d.locator('.ok-drawing').getByLabel('Глубина '+side+', мм',{exact:true})).toHaveValue(v);
 await expect(d.getByLabel('Декор · Витраж VPL',{exact:true})).toHaveValue('Орех матовый');
 await page.goBack();await expect(d.getByRole('alertdialog')).toBeVisible();
 await button('Продолжить правку').click();await button('Применить').click();
 await expect(d.locator('.ok-pending')).toContainText('ещё не записаны');
 await page.goBack();await expect(d.getByRole('alertdialog')).toBeInViewport();
 await button('Продолжить правку').click();expect(await read()).toEqual(before);
 await d.locator('.ok-item').first().click();await fill('Длина подоконника, мм',1900);
 await button('К списку проёмов').click();await button('Отменить правки').click();
 await button('Сохранить').click();await closed();await page.reload();
 const saved=await read(),order=saved.orders[0];
 expect(order.windowTypes.map(t=>t.planned)).toEqual([1,1]);
 expect(order.windowTypes[0].geometry).toEqual(initial.windowTypes[0].geometry);
 expect(order.windowTypes[1].geometry.parts.map(p=>p.depth)).toEqual([170,275,310]);
 expect(order.openingKitV1.items[0]).toEqual(items[0]);
 expect(order.openingKitV1.items[1]).toMatchObject({id:items[1].id,no:2,copy:1,rowId:order.windowTypes[1].id,
  sill:{label:items[1].sill.label,length:1820,depth:300,material:'Витраж VPL · Орех матовый'}});
 expect(order.importedSillsV1[0]).toEqual(initial.importedSillsV1[0]);
 expect(saved.journal).toEqual(before.journal);
 await open();await d.locator('.ok-item').nth(1).click();await button('Вид детали и стыки').click();
 await expect(depths.nth(1)).toHaveValue('275');await page.keyboard.press('Escape');
 await expect(button('Применить')).toBeVisible();await page.goBack();
 await expect(button('Сохранить')).toBeHidden();await page.goBack();await closed();
 expect(errors).toEqual([]);
});

test('one simple opening becomes an arch, list discard is atomic and reopening preserves the arc',async({page})=>{
 const {d,button,fill,quick,slopes,sill,read,open,fit,closed}=await start(page,360);
 await quick();await bottom(d,'both');await slopes();await sill();
 await button('Сохранить замеры').click();await closed();
 const before=await read(),initial=before.orders[0];
 for(const save of [false,true]){
  await open();await d.locator('.ok-item').click();await fill('Высота, мм',1510);
  await button('Вид детали и стыки').click();await fit();
  page.once('dialog',dlg=>dlg.accept());await d.getByLabel('Геометрия',{exact:true}).selectOption('arch');
  await button('Применить размеры').click();
  await expect(d.getByLabel('Длина по дуге, мм',{exact:true})).toBeFocused();
  await fill('Длина по дуге, мм',1850);
  await d.locator('.wm-type').getByLabel('Глубина, мм',{exact:true}).last().fill('290');
  await button('Применить размеры').click();await fit();
  await expect(d.locator('[data-shape=arch]')).toBeVisible();
  await expect(d.getByLabel('Высота, мм',{exact:true})).toHaveCount(0);
  await button('Применить').click();
  if(save)await button('Сохранить').click();
  else{
   await button('Назад к заказу').click();await button('Отменить правки').click();
   expect(await read()).toEqual(before);
  }
  await closed();
 }
 await page.reload();const order=(await read()).orders[0];
 expect(order.windowTypes).toHaveLength(1);
 expect(order.windowTypes[0]).toMatchObject({id:initial.windowTypes[0].id,revision:initial.windowTypes[0].revision+1,geometry:{geometry:'arch'}});
 expect(order.windowTypes[0].geometry.parts.map(p=>p.length)).toEqual([1510,1510,1850]);
 expect(order.importedSillsV1).toEqual(initial.importedSillsV1);
 await open();await d.locator('.ok-item').click();await button('Вид детали и стыки').click();
 await expect(d.getByLabel('Длина по дуге, мм',{exact:true})).toHaveValue('1850');
});

test.describe('reopen individual geometry on a touch screen',()=>{
 test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 test('single contour, no-op apply, Back from a modified node and the unlinked sill remain independent',async({page})=>{
  const {d,button,fill,quick,open,read,closed,fit,slopes}=await start(page,320);
  await page.setViewportSize({width:320,height:640});
  await quick();await bottom(d,'sill');
  await fill('Длина подоконника, мм',1500);await fill('Глубина подоконника, мм',300);
  await button('Сохранить замеры').tap();await closed();
  await quick();await slopes();await fill('Одинаковых окон, шт.',2);
  await button('Сохранить замеры').tap();await closed();
  const original=await read();
  await open();await d.getByRole('button',{name:/Проём №1 ·/}).tap();
  await expect(button('Вид детали и стыки')).toHaveCount(0);await button('К списку проёмов').tap();
  await d.getByRole('button',{name:/Проём №3 ·/}).tap();
  await expect(button('Вид детали и стыки')).toBeInViewport({ratio:1});
  await button('Вид детали и стыки').tap();await button('Применить размеры').tap();
  await button('Применить').tap();await button('Сохранить').tap();await closed();
  expect((await read()).orders[0].windowTypes).toEqual(original.orders[0].windowTypes);
  await open();await d.getByRole('button',{name:/Проём №3 ·/}).tap();
  await button('Вид детали и стыки').tap();
  await d.getByRole('button',{name:'Контур пальцем'}).click();await fit();
  const node=d.getByRole('region',{name:'Узел 2',exact:true});
  await node.getByLabel('X',{exact:true}).fill('1550');
  await button('Применить размеры').tap();await fit();
  await expect(d.locator('.ok-picture [data-shape=custom]')).toHaveAttribute('transform',/scale/);
  await button('Применить').tap();await button('Сохранить').tap();await closed();
  await page.reload();await open();await d.getByRole('button',{name:/Проём №3 ·/}).tap();
  await button('Вид детали и стыки').tap();await expect(node.getByLabel('X',{exact:true})).toHaveValue('1550');
  await node.getByLabel('X',{exact:true}).fill('1700');await page.goBack();
  await button('Выйти без сохранения').tap();await expect(button('Применить')).toBeVisible();
  await page.goBack();await expect(button('Сохранить')).toBeHidden();await page.goBack();await closed();
  const saved=await read();
  expect(saved.orders[0].windowTypes.map(t=>t.planned)).toEqual([1,1]);
  expect(saved.orders[0].windowTypes[1].geometry.nodes[1].x).toEqual(1550);
  expect(saved.orders[0].importedSillsV1).toEqual(original.orders[0].importedSillsV1);
  expect(saved.journal).toEqual([]);
 });
});

async function observeClose(page,d){
 await page.evaluate(()=>{delete window.kitClosedAt;});
 // Capture the exact route when the modal stops shielding its parent, before any reload.
 await d.evaluate(dialog=>{
  const observer=new MutationObserver(()=>{
   if(!dialog.open){window.kitClosedAt=location.hash;observer.disconnect();}
  });
  observer.observe(dialog,{attributes:true,attributeFilter:['open']});
 });
}
test('saving the kit leaves the dialog on screen until the order route is restored',async({page})=>{
 const {button,quick,open,d,slopes,fill,closed,read}=await start(page,320);
 await quick();await slopes();await button('Сохранить замеры').click();await closed();
 await open();await d.locator('.ok-item').click();await fill('Ширина, мм',1525);
 await button('Применить').click();
 await observeClose(page,d);
 await button('Сохранить').click();await closed();
 expect(await page.evaluate(()=>window.kitClosedAt)).toBe('#order-sample-kit');
 await page.reload();await expect(page.locator('#oc-opening-kit')).toBeVisible();
 expect((await read()).orders[0].windowTypes[0].geometry.width).toBe(1525);
});

test('quick sill and advanced measurements restore the order before a reload can replace the editor',async({page})=>{
 const {button,quick,open,d,slopes,sill,closed,read}=await start(page,320);
 for(const mode of ['sill','advanced']){
  await quick();
  if(mode==='sill'){await bottom(d,'sill');await sill();}
  else{await slopes();await button('Вид детали').click();}
  await observeClose(page,d);
  await button('Сохранить замеры').click();await closed();
  expect(await page.evaluate(()=>window.kitClosedAt)).toBe('#order-sample-kit');
  await page.reload();await open();
  await expect(d.locator('.ok-item')).toHaveCount(mode==='sill'?1:2);
  await button('Назад к заказу').click();await closed();
 }
 const saved=await read();
 expect(saved.orders[0].importedSillsV1).toHaveLength(1);
 expect(saved.orders[0].windowTypes).toHaveLength(1);
 expect(saved.journal).toEqual([]);
});

test.describe('UX-04 touch input on the sketch',()=>{
 test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 for(const width of [320,390]){
  test('one live set of dimensions, separate depths and an individual correction at '+width,async({page})=>{
   const {d,button,quick,open,read,fit,closed}=await start(page,width);
   await page.setViewportSize({width,height:width===320?640:844});
   const before=await read();
   await quick();await bottom(d,'both');
   const field=name=>d.locator('.ok-drawing').getByLabel(name+', мм',{exact:true});
   const split=d.getByLabel('Разные глубины',{exact:true});
   const count=d.getByLabel('Одинаковых окон, шт.',{exact:true});
   await expect(button('Эскиз')).toHaveAttribute('aria-pressed','true');
   await expect(field('Высота')).not.toBeFocused();
   await field('Высота').tap();
   for(const [name,n,next] of [['Высота',1400,'Ширина'],['Ширина',1500,'Глубина откоса'],['Глубина откоса',180,'Длина подоконника']]){
    await expect(field(name)).toBeFocused();await field(name).fill(String(n));await field(name).press('Enter');
    await expect(field(next)).toBeFocused();
   }
   await split.tap();
   await expect(field('Глубина откоса')).toBeDisabled();
   for(const side of ['слева','справа','сверху'])await expect(field('Глубина '+side)).toHaveValue('180');
   const right=field('Глубина справа');
   await right.tap();await right.fill('0');
   await field('Глубина сверху').fill('265');
   await field('Длина подоконника').fill('1650');await field('Глубина подоконника').fill('300');
   await count.fill('3');await count.press('Enter');expect(await read()).toEqual(before);
   await button('Сохранить замеры').tap();await expect(right).toBeFocused();expect(await read()).toEqual(before);
   await right.fill('240');await right.press('Enter');await expect(field('Глубина сверху')).toBeFocused();
   await split.tap();await expect(field('Глубина откоса')).toHaveValue('180');
   await split.tap();await expect(right).toHaveValue('240');
   await bottom(d,'sill');await expect(right).toBeDisabled();
   await bottom(d,'both');await button('Список').tap();
   await expect(d.getByLabel('Глубина справа, мм',{exact:true})).toHaveCount(1);
   await d.getByLabel('Глубина справа, мм',{exact:true}).fill('245');
   await button('Эскиз').tap();await expect(right).toHaveValue('245');await fit();
   const hitAreas=await d.locator('.ok-drawing .ok-dim:visible').evaluateAll(nodes=>nodes.map(el=>{
    const a=el.getBoundingClientRect();return a.height>=44&&a.width>=44&&nodes.every(other=>{
     const b=other.getBoundingClientRect();return el===other||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
    });
   }));
   expect(hitAreas).toEqual(Array(7).fill(true));
   await button('Сохранить замеры').tap();await closed();
   const first=await read(),order=first.orders[0];
   expect(order.windowTypes[0].geometry.parts.map(p=>p.depth)).toEqual([180,245,265]);
   expect(order.importedSillsV1).toHaveLength(3);
   await open();await button('Выбрать').tap();await d.getByLabel('№1',{exact:true}).check();
   await page.goBack();await expect(button('Выбрать')).toBeVisible();
   await d.locator('.ok-item').nth(1).tap();await expect(right).toHaveValue('245');
   await right.tap();await right.fill('275');await field('Длина подоконника').fill('1820');
   await button('Применить').tap();expect(await read()).toEqual(first);
   await button('Сохранить').tap();await closed();await page.reload();
   const after=await read(),changed=after.orders[0];
   expect(changed.windowTypes.map(t=>t.planned)).toEqual([2,1]);
   expect(changed.windowTypes[0].geometry).toEqual(order.windowTypes[0].geometry);
   expect(changed.windowTypes[1].geometry.parts.map(p=>p.depth)).toEqual([180,275,265]);
   expect(changed.importedSillsV1.map(s=>s.length)).toEqual([1650,1820,1650]);
   expect(changed.openingKitV1.items.map(i=>[i.id,i.no])).toEqual(order.openingKitV1.items.map(i=>[i.id,i.no]));
   expect(after.journal).toEqual(before.journal);
  });
 }
 test('edit an arch on the diagram, close the pair without saving, then reopen the updated depth',async({page})=>{
  const {d,button,quick,slopes,fit,read,closed}=await start(page,320);
  await page.setViewportSize({width:320,height:640});
  const before=await read();
  await quick();await slopes();await button('Вид детали').tap();
  page.once('dialog',dlg=>dlg.accept());await d.getByLabel('Геометрия',{exact:true}).selectOption('arch');
  await button('Арка').tap();
  const part=d.getByRole('region',{name:'Арка',exact:true});
  const len=part.getByLabel('Длина по дуге, мм',{exact:true}),depth=part.getByLabel('Глубина, мм',{exact:true});
  await expect(len).toBeFocused();await expect(len).toBeInViewport({ratio:1});await fit();
  await len.fill('1840');await len.press('Enter');await expect(depth).toBeFocused();
  await depth.fill('265');await button('Готово').tap();await expect(button('Готово')).toBeHidden();
  await button('Арка').tap();await expect(depth).toBeFocused();await expect(depth).toHaveValue('265');
  await depth.press('Enter');await expect(button('Готово')).toBeHidden();
  expect(await read()).toEqual(before);
  await button('Сохранить замеры').tap();await closed();
  expect((await read()).orders[0].windowTypes[0].geometry.parts.at(-1)).toMatchObject({length:1840,depth:265});
 });
});

test.describe('UX-04 shape picker on the sketch',()=>{
 test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 for(const width of [320,390]){
  test('six profiles, individual depths, sill and one physical opening at '+width+'px',async({page})=>{
   const {quick,d,slopes,sill,button,fill,fit,read,closed,open}=await start(page,width);
   await page.setViewportSize({width,height:width===320?640:844});
   const before=await read(),value=label=>d.getByLabel(label+', мм',{exact:true});
   const tap=name=>button(name).tap(),more=()=>d.getByRole('button',{name:/^Ещё формы/}).tap();
   await quick();await bottom(d,'both');await slopes();await sill();await fill('Одинаковых окон, шт.',2);
   await tap('Арка');await expect(value('Длина по дуге')).toHaveValue('');
   await tap('Сохранить замеры');await expect(value('Длина по дуге')).toBeFocused();
   await value('Длина по дуге').fill('1840');await tap('Домик');
   await expect(value('Высота боковин')).toHaveValue('1400');
   await expect(value('Длина левого ската')).toHaveValue('');
   await value('Длина левого ската').fill('820');await value('Длина левого ската').press('Enter');
   await expect(value('Длина правого ската')).toBeFocused();await value('Длина правого ската').fill('880');
   await d.getByLabel('Разные глубины',{exact:true}).tap();
   await value('Глубина правого ската').fill('260');await value('Глубина левого ската').fill('230');
   await value('Глубина справа').fill('210');await fit();
   const overlap=()=>d.locator('.ok-drawing .ok-dim:visible').evaluateAll(nodes=>{
    const rects=nodes.map(n=>n.getBoundingClientRect());
    return rects.some((a,i)=>rects.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
   });
   expect(await overlap()).toBe(false);
   await more();await fit();await tap('Полуарка');await expect(value('Длина по дуге')).toHaveValue('');
   await value('Длина по дуге').fill('1810');await more();await tap('Треугольник');
   await expect(value('Длина правого ската')).toHaveValue('');
   await tap('Прямое');await bottom(d,'square');await fit();expect(await overlap()).toBe(false);
   await expect(value('Ширина')).toHaveValue('1500');await expect(value('Глубина сверху')).toHaveValue('200');
   await value('Длина нижнего откоса').fill('1580');await bottom(d,'slopes');
   await expect(value('Длина нижнего откоса')).toBeHidden();
   await tap('Арка');await expect(value('Длина по дуге')).toHaveValue('1840');
   await bottom(d,'sill');await expect(button('Домик')).toBeHidden();
   await expect(value('Длина подоконника')).toHaveValue('1650');
   await bottom(d,'both');await tap('Домик');await tap('Список');await fit();
   await expect(value('Глубина правого ската')).toHaveValue('260');
   await tap('Эскиз');await expect(value('Длина правого ската')).toHaveValue('880');
   expect(await read()).toEqual(before);await tap('Сохранить замеры');await closed();
   const first=await read(),o=first.orders[0],parts=o.windowTypes[0].geometry.parts;
   expect(parts.map(p=>[p.length,p.depth])).toEqual([[1400,200],[1400,210],[820,230],[880,260]]);
   expect(o.windowTypes[0].geometry.geometry).toBe('house');
   await open();await d.locator('.ok-item').nth(1).tap();await tap('Арка');
   await value('Длина по дуге').fill('1820');await value('Глубина сверху').fill('275');
   await tap('Применить');expect(await read()).toEqual(first);
   await tap('Сохранить');await closed();await page.reload();
   const after=await read(),updated=after.orders[0];
   expect(updated.windowTypes.map(t=>t.planned)).toEqual([1,1]);
   expect(updated.windowTypes[0].geometry.parts).toEqual(parts);
   expect(updated.windowTypes[1].geometry.parts.map(p=>[p.side,p.length,p.depth])).toEqual([
    ['Левая',1400,200],['Правая',1400,210],['Арка',1820,275]]);
   expect(updated.openingKitV1.items.map(i=>[i.id,i.no,i.sill])).toEqual(o.openingKitV1.items.map(i=>[i.id,i.no,i.sill]));
   expect(after.journal).toEqual(before.journal);
  });
 }
 test('constructor and shortcut use the same shape, diagram supports per-edge input and Back closes More first',async({page})=>{
  const {d,button,fit,read}=await start(page,320);
  await page.setViewportSize({width:320,height:640});
  const card=page.locator('#ot-order-card'),before=await read();
  await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
  await card.locator('[data-calc-section=measure] > summary').tap();
  const enter=()=>card.getByRole('button',{name:'Замеры и эскизы',exact:true}).tap();
  await enter();await button('Ещё формы').tap();
  await expect(button('Треугольник')).toBeVisible();await page.goBack();
  await expect(button('Ещё формы')).toHaveAttribute('aria-expanded','false');
  await button('Домик').tap();
  await expect(button('Домик')).toHaveAttribute('aria-pressed','true');
  await expect(d.getByLabel('Длина правого ската, мм')).toBeVisible();
  await button('Прямое').tap();await page.goBack();await expect(d).toHaveCount(0);
  await enter();await button('Домик').tap();await button('Вид детали').tap();await fit();
  await expect(d.getByLabel('Геометрия',{exact:true})).toHaveValue('house');
  await button('Верхняя левая').tap();
  const part=d.getByRole('region',{name:'Верхняя левая',exact:true});
  await expect(part.getByRole('combobox',{name:'Вид детали'})).toBeInViewport({ratio:1});
  await part.getByLabel('Длина детали, мм').fill('875');
  await part.getByLabel('Глубина, мм').fill('200');await button('Готово').tap();
  await expect(button('Верхняя левая')).toContainText('875');await fit();
  await button('Отмена').tap();await button('Выйти без сохранения').tap();
  await expect(d).toHaveCount(0);expect(await read()).toEqual(before);
 });
 test('choose the kind of just one edge and recover each measured length',async({page})=>{
  const {quick,d,slopes,button,fit,read,closed,open}=await start(page,320);
  await page.setViewportSize({width:320,height:640});const before=await read();
  await quick();await slopes();await button('Вид детали').tap();await button('Верхняя').tap();
  const part=d.getByRole('region',{name:'Верхняя',exact:true});
  const kind=part.getByRole('combobox',{name:'Вид детали',exact:true});
  await expect(kind).toBeInViewport({ratio:1});await fit();
  const arc=part.getByLabel('Длина по дуге, мм',{exact:true}),straight=part.getByLabel('Длина детали, мм',{exact:true});
  await kind.selectOption('arch');await expect(arc).toHaveValue('');await arc.fill('1850');
  await kind.selectOption('house');await expect(straight).toHaveValue('');await straight.fill('1700');
  await kind.selectOption('straight');await expect(straight).toHaveValue('1500');
  await kind.selectOption('arch');await expect(arc).toHaveValue('1850');await button('Готово').tap();
  await part.getByLabel('Подъём / высота формы, мм').fill('230');
  expect(await read()).toEqual(before);await button('Сохранить замеры').tap();await closed();
  const saved=(await read()).orders[0].windowTypes[0].geometry;
  expect(saved.parts.map(p=>[p.length,p.depth])).toEqual([[1400,200],[1400,200],[1850,200]]);
  expect(saved.parts[2]).toMatchObject({geometry:'arch',rise:230});
  await page.reload();await open();
  await expect(d.locator('.ok-item [data-shape=rectangle]')).toHaveAttribute('d',/ Q/);
  await d.locator('.ok-item').tap();await expect(d.locator('.ok-picture [data-shape=rectangle]')).toHaveAttribute('d',/ Q/);
  await button('Вид детали и стыки').tap();await expect(kind).toHaveValue('arch');
  await expect(arc).toHaveValue('1850');
 });
});

test.describe('UX-04 repeated measurements on the sketch',()=>{
 test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const fields=d=>({
  profile:async name=>{
   d.page().once('dialog',dlg=>dlg.accept());
   await d.getByLabel('Геометрия',{exact:true}).selectOption(name);
  },
  part:name=>d.getByRole('region',{name,exact:true}),
  mm:name=>d.getByLabel(name+', мм',{exact:true})
 });
 test('switching editors preserves alternate profiles and independent depths without saving hidden sides',async({page})=>{
  const {quick,d,slopes,sill,button,fit,read,closed,open}=await start(page,320);
  await page.setViewportSize({width:320,height:640});
  const {profile,part,mm}=fields(d),before=await read();
  await quick();await bottom(d,'both');await slopes();await sill();
  await d.getByLabel('Разные глубины').tap();await mm('Глубина сверху').fill('225');
  await button('Арка').tap();await mm('Длина по дуге').fill('1840');await mm('Глубина сверху').fill('255');
  await button('Домик').tap();await mm('Длина левого ската').fill('820');await mm('Длина правого ската').fill('880');
  await mm('Глубина правого ската').fill('265');await button('Вид детали').tap();
  await profile('arch');await fit();
  await expect(part('Арка').getByLabel('Длина по дуге, мм')).toHaveValue('1840');
  await expect(part('Арка').getByLabel('Глубина, мм',{exact:true})).toHaveValue('255');
  await profile('rectangle');
  await expect(part('Верхняя').getByLabel('Длина детали, мм')).toHaveValue('1500');
  await expect(part('Верхняя').getByLabel('Глубина, мм',{exact:true})).toHaveValue('225');
  await profile('house');await expect(part('Верхняя правая').getByLabel('Длина детали, мм')).toHaveValue('880');
  expect(await read()).toEqual(before);await button('Сохранить замеры').tap();await closed();
  const first=await read(),o=first.orders[0];
  expect(o.windowTypes[0].geometry.parts.map(p=>p.length)).toEqual([1400,1400,820,880]);
  await page.reload();await open();await d.locator('.ok-item').tap();
  await button('Арка').tap();await expect(mm('Длина по дуге')).toHaveValue('');
  await mm('Длина по дуге').fill('1910');await mm('Глубина сверху').fill('245');
  await button('Вид детали и стыки').tap();await profile('house');
  await expect(part('Верхняя правая').getByLabel('Глубина, мм',{exact:true})).toHaveValue('265');
  await part('Верхняя правая').getByLabel('Длина детали, мм').fill('890');
  await button('Применить размеры').tap();await button('Арка').tap();
  await expect(mm('Длина по дуге')).toHaveValue('1910');await expect(mm('Глубина сверху')).toHaveValue('245');
  await button('Домик').tap();await expect(mm('Длина правого ската')).toHaveValue('890');
  await button('Применить').tap();expect(await read()).toEqual(first);
  await button('Сохранить').tap();await closed();await page.reload();
  const after=await read(),updated=after.orders[0];
  expect(updated.windowTypes).toHaveLength(1);
  expect(updated.windowTypes[0].geometry.parts.map(p=>p.length)).toEqual([1400,1400,820,890]);
  expect(updated.openingKitV1.items).toEqual(o.openingKitV1.items);
  expect(updated.importedSillsV1).toEqual(o.importedSillsV1);expect(after.journal).toEqual(before.journal);
 });

 test('each kind keeps its own joints, only the selected edge reaches the measured order',async({page})=>{
  const {quick,d,slopes,sill,button,fit,read,closed,open}=await start(page,360);
  const {part,mm}=fields(d),before=await read();
  await quick();await bottom(d,'both');await slopes();await sill();await button('Домик').tap();
  await mm('Длина левого ската').fill('820');await mm('Длина правого ската').fill('880');
  await d.getByLabel('Разные глубины').tap();await mm('Глубина правого ската').fill('265');
  await button('Вид детали').tap();
  const right=part('Верхняя правая'),kind=right.getByLabel('Вид детали');
  const pieces=right.getByLabel('Длина, мм',{exact:true});
  await button('Верхняя правая').tap();await expect(button('Стыки')).toBeInViewport({ratio:1});
  await button('Стыки').tap();await expect(right.locator('summary')).toBeFocused();
  await right.getByText('Разбить деталь').tap();await pieces.first().fill('500');
  await right.getByText('Добавить составляющую').tap();await expect(pieces.nth(1)).toHaveValue('380');
  await button('Верхняя правая').tap();await kind.selectOption('arch');
  await expect(pieces).toHaveCount(0);await mm('Длина по дуге').fill('920');
  await expect(right.getByLabel('Глубина, мм',{exact:true})).toHaveValue('265');
  await kind.selectOption('straight');await expect(pieces).toHaveCount(2);
  await expect(pieces.first()).toHaveValue('500');await expect(pieces.nth(1)).toHaveValue('380');
  await kind.selectOption('arch');await expect(mm('Длина по дуге')).toHaveValue('920');
  await mm('Длина по дуге').tap();
  await page.setViewportSize({width:360,height:360});
  const fieldFits=field=>field.evaluate(input=>{
   const area=input.closest('dialog').querySelector(':scope > details').getBoundingClientRect();
   const rect=input.getBoundingClientRect();
   return rect.top>=area.top&&rect.bottom<=area.bottom&&document.elementFromPoint(rect.x+8,rect.y+8)===input;
  });
  await expect.poll(()=>fieldFits(mm('Длина по дуге'))).toBe(true);
  await mm('Длина по дуге').press('Enter');
  await expect.poll(()=>fieldFits(right.getByLabel('Глубина, мм',{exact:true}))).toBe(true);
  await page.setViewportSize({width:360,height:740});
  await button('Подъём и стыки').tap();await fit();
  const rise=right.getByLabel('Подъём / высота формы, мм');
  await expect(rise).toBeFocused();await rise.fill('160');
  await expect(d.getByRole('status')).toContainText('4,54');
  expect(await read()).toEqual(before);await button('Сохранить замеры').tap();await closed();await page.reload();
  const saved=await read(),geometry=saved.orders[0].windowTypes[0].geometry;
  expect(geometry.parts[3]).toMatchObject({geometry:'arch',length:920,depth:265,rise:160});
  expect(geometry.parts[3]).not.toHaveProperty('pieces');
  expect(saved.orders[0].importedSillsV1).toHaveLength(1);expect(saved.journal).toEqual(before.journal);
  await open();await d.locator('.ok-item').tap();await button('Вид детали и стыки').tap();
  await expect(kind).toHaveValue('arch');await expect(pieces).toHaveCount(0);await expect(rise).toHaveValue('160');
 });

 test('cancelled changes stay local, a second shape kept for this opening is not a second order line',async({page,context})=>{
  const {quick,d,slopes,button,fit,read,closed,open}=await start(page,430);
  const {profile,part,mm}=fields(d);
  await quick();await slopes();await button('Сохранить замеры').tap();await closed();const original=await read();
  await open();await d.locator('.ok-item').tap();await button('Вид детали и стыки').tap();
  await profile('arch');await mm('Длина по дуге').fill('1770');
  await part('Арка').getByLabel('Глубина, мм',{exact:true}).fill('240');
  await profile('rectangle');await button('Применить размеры').tap();await button('Арка').tap();
  await expect(mm('Длина по дуге')).toHaveValue('1770');await expect(mm('Глубина сверху')).toHaveValue('240');
  await button('Домик').tap();await mm('Длина левого ската').fill('820');await mm('Длина правого ската').fill('880');
  await button('Вид детали и стыки').tap();await profile('arch');await mm('Длина по дуге').fill('1999');
  await page.goBack();await button('Выйти без сохранения').tap();await button('Арка').tap();await fit();
  await expect(mm('Длина по дуге')).toHaveValue('1770');expect(await read()).toEqual(original);
  await button('Применить').tap();await button('Сохранить').tap();await closed();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await context.setOffline(true);
  try{
   await page.reload();await open();await d.locator('.ok-item').tap();
   await expect(mm('Длина по дуге')).toHaveValue('1770');await expect(mm('Глубина сверху')).toHaveValue('240');
   await button('Домик').tap();await expect(mm('Длина левого ската')).toHaveValue('');
   const saved=await read();expect(saved.orders[0].windowTypes).toHaveLength(1);
   expect(saved.orders[0].windowTypes[0].geometry.parts.map(p=>p.length)).toEqual([1400,1400,1770]);
   expect(saved.journal).toEqual(original.journal);
  }finally{await context.setOffline(false);}
 });

 test('changing a part kind and back keeps a shared type, both numbers and sills',async({page})=>{
  const {d,button,fill,quick,open,read,closed,slopes,sill}=await start(page,390);
  await quick();await bottom(d,'both');await slopes();await sill();await fill('Одинаковых окон, шт.',2);
  await button('Сохранить замеры').tap();await closed();const original=await read();
  await open();await d.locator('.ok-item').nth(1).tap();await button('Вид детали и стыки').tap();
  const upper=fields(d).part('Верхняя'),kind=upper.getByLabel('Вид детали');
  await kind.selectOption('arch');await upper.getByLabel('Длина по дуге, мм').fill('1840');
  await kind.selectOption('straight');await expect(upper.getByLabel('Длина детали, мм')).toHaveValue('1500');
  await button('Применить размеры').tap();await button('Применить').tap();
  await button('Сохранить').tap();await closed();await page.reload();
  const after=await read();
  for(const key of ['windowTypes','windowAllocations','openingKitV1','importedSillsV1'])
   expect(after.orders[0][key]).toEqual(original.orders[0][key]);
  expect(after.journal).toEqual(original.journal);
 });
});

test('DEV-006 P0: mobile catalog blocks old executed allocation, copies changed geometry as a separate type',async({page})=>{
 await page.setViewportSize({width:360,height:820});
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const geometry={mode:'simple',geometry:'rectangle',width:1500,height:1400,depth:200,parts:[
   {side:'Левая',length:1400,depth:200},{side:'Правая',length:1400,depth:200},{side:'Верхняя',length:1500,depth:200}]};
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,journal:[
   {id:'work',orderId:'src',kind:'accrual',name:'Монтаж',qty:8.6,unit:'п/м',amount:8600,price:1000,done:false},
   {id:'fact',orderId:'src',kind:'salaryPlan',name:'Монтаж',workId:'work',stageId:'stage-1',qty:4.3,unit:'п/м',amount:1290,price:300,done:true},
  ],orders:[
   {id:'root',name:'Учебный объект',parent:null,status:'Просчёт',windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:2,geometry}],
    windowAllocations:[{projectId:'src',typeId:'type',quantity:2}]},
   {id:'src',name:'Подпроект А',parent:'root',status:'Просчёт'},
   {id:'dst',name:'Подпроект Б',parent:'root',status:'Просчёт'},
  ]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').click();
 const children=page.locator('[data-orders-kids="root"]');
 if(await children.getAttribute('aria-expanded')==='false')await children.click();
 await page.locator('[data-orders-open="src"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await page.locator('[data-calc-section=measure] > summary').click();
 await page.locator('[data-pass-group=windowTypes] > summary').click();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read(),messages=[];
 const handle=async d=>{messages.push(d.message());if(d.type()==='prompt')await d.accept(d.message().startsWith('Куда')?'2':'1');else await d.accept();};
 page.on('dialog',handle);
 await page.getByRole('button',{name:'Перенести · Окно А',exact:true}).click();
 page.off('dialog',handle);
 expect(messages.at(-1)).toContain('проведённый факт');
 expect(await read()).toEqual(before);
 await page.getByRole('button',{name:'Копировать · Окно А',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Копирование типа окна'});
 await dialog.getByLabel('Название типа',{exact:true}).fill('Дополнительное окно');
 await dialog.getByLabel('Ширина, мм',{exact:true}).fill('1700');
 await dialog.getByRole('button',{name:'Сохранить новый тип'}).click();
 await expect(dialog).toHaveCount(0);
 const after=await read();
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].windowTypes[0]).toEqual(before.orders[0].windowTypes[0]);
 expect(after.orders[0].windowTypes[1]).toMatchObject({name:'Дополнительное окно',planned:1,geometry:{width:1700,height:1400,depth:200}});
 expect(after.orders[0].windowAllocations).toHaveLength(2);
 await page.reload();
 expect(await read()).toEqual(after);
});

test('UX-04: 23 openings, physical assignment, sheet and project totals survive saving, reload and offline',async({page,context})=>{
 await page.setViewportSize({width:360,height:820});
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const rows=[[1420,1200,210,13],[1420,2200,210,1],[1450,2200,450,1],[1420,1210,450,8]];
  const windowTypes=rows.map(([height,width,depth,planned],i)=>({id:'type'+i,number:i+1,name:'Окно '+(i+1),planned,revision:1,
   geometry:{mode:'simple',geometry:'rectangle',width,height,depth,parts:[{side:'Левая',length:height,depth},{side:'Правая',length:height,depth},{side:'Верхняя',length:width,depth}]}}));
  const windowAllocations=windowTypes.map(t=>({projectId:'sample-kit',typeId:t.id,quantity:t.planned}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,journal:[],orders:[
    {id:'sample-kit',name:'Учебный объект',parent:null,status:'Просчёт',windowTypes,windowAllocations}]}));
 },key);
 const {d,button,choose,read,open,quick,closed,fit}=await start(page,360,'Просчёт',true);
 const before=await read();
 await page.setViewportSize({width:320,height:760});
 await quick();
 const book=d.locator('.ok-notebook');
 await book.locator('summary').click();
 await expect(book.locator('summary')).toHaveCount(1);
 await expect(book.locator('p')).toHaveCount(4);
 await expect(book.locator('p strong')).toHaveText(['№1–13','№14','№15','№16–23']);
 await expect(book.locator('p span').first()).toHaveText('1200 × 1420 × 210');
 await button('Закрыть замеры').click();await closed();
 await open();await fit();
 await expect(d.locator('.kg-summary')).toContainText('95,06');
 await expect(d.locator('.ok-type-name')).toHaveCount(4);
 await button('Список').click();await fit();
 await expect(button('По типам')).toHaveAttribute('aria-pressed','true');
 await expect(d.locator('.ok-type-name')).toHaveCount(4);
 await expect(d.locator('.ok-entry')).toHaveCount(0);
 await button('Выбрать').click();await expect(d.locator('.ok-entry')).toHaveCount(23);
 await button('Снять выбор').click();await button('Эскизы').click();
 await button('Изменить тип 1 · 13 шт.').click();
 await expect(d.getByRole('heading',{name:'Выбрано · 13'})).toBeVisible();
 await expect(d.locator('[data-window-sketch-export]')).toBeHidden();
 await button('К списку проёмов').click();
 expect(await read()).toEqual(before);
 await button('Лист замера').click();
 const paper=page.locator('#ot-sketch-sheet');
 await expect(paper).toBeVisible();
 await expect(paper.locator('[data-view="section"]')).toHaveCount(1);
 await expect(paper.locator('[data-type]')).toHaveCount(4);
 await expect(paper).toContainText('23 окна');
 await button('Увеличить').click();await button('Уменьшить').click();await button('Закрыть').click();
 await expect(paper).toHaveCount(0);
 await button('Окна').click();await expect(d.locator('.kg-mini')).toHaveCount(23);
 for(const width of [320,390,430]){await page.setViewportSize({width,height:820});await fit();}
 await button('Выбрать').click();await button('По типам').click();
 await d.getByLabel('Тип',{exact:true}).first().check();
 await button('Изменить · 13').click();await choose('Откосы','white');
 await choose('Подпроект','new');await d.getByLabel('Название подпроекта',{exact:true}).fill('Этаж 1');
 await button('Применить').click();
 await expect(d.locator('.kg-project')).toHaveCount(2);
 await expect(d.locator('.kg-current .kg-mini')).toHaveCount(10);
 await expect(d.locator('.kg-project:not(.kg-current) .kg-mini')).toHaveCount(13);
 await expect(d.locator('.kg-summary')).toContainText('95,06');
 expect(await read()).toEqual(before);await fit();
 await button('Сохранить').click();await closed();
 const saved=await read();expect(saved.journal).toEqual([]);
 const child=saved.orders.find(o=>o.name==='Этаж 1');
 expect(child.openingKitV1.items.map(i=>i.no)).toEqual(Array.from({length:13},(_,i)=>i+1));
 expect(child.openingKitV1.items.every(i=>i.choice.wall==='white')).toBe(true);
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await context.setOffline(true);
 try{
  await page.reload();await open();await button('Подпроекты').click();
  await expect(d.locator('.kg-mini')).toHaveCount(23);
  await expect(button('Лист замера')).toContainText('В листе · 10');
  await d.locator('.kg-project-title').filter({hasText:'Этаж 1'}).click();await button('Окна').click();
  await button('Белые · 13').click();await expect(d.locator('.kg-mini')).toHaveCount(13);
  await button('Лист замера').click();await expect(paper).toContainText('13 окон');
  await button('Закрыть').click();await expect(paper).toHaveCount(0);
  expect(await read()).toEqual(saved);
 }finally{await context.setOffline(false);}
});

test('UX-04: individual cutting on a phone keeps physical numbers on all sides and in print',async({page})=>{
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const geometry={mode:'simple',geometry:'rectangle',width:1200,height:1420,depth:210,
   parts:[{side:'Левая',length:1420,depth:210},{side:'Правая',length:1420,depth:210},{side:'Верхняя',length:1200,depth:210}]};
  const items=[7,23].map((no,i)=>({id:'phys-'+no,no,copy:i+1,rowId:'t',choice:{}}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,journal:[],orders:[{
   id:'sample-kit',name:'Учебный объект',parent:null,status:'Просчёт',openingKitV1:{items},
   windowTypes:[{id:'t',number:1,name:'Окно',planned:3,revision:1,geometry}],
   windowAllocations:[{projectId:'sample-kit',typeId:'t',quantity:2},{projectId:'hall-kit',typeId:'t',quantity:1}]
  },{id:'hall-kit',name:'Зал',status:'Просчёт',parent:'sample-kit',
   openingKitV1:{items:[{id:'phys-13',no:13,copy:1,rowId:'t',choice:{}}]}}]}));
 },key);
 const {d,button,read}=await start(page,320,'Просчёт',true);
 const before=await read(),card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const panel=card.locator('[data-calc-section=measure]');
 if(!await panel.evaluate(e=>e.open))await panel.locator(':scope > summary').click();
 await panel.locator('[data-oc-route=cut]').click();
 const numbers=marks=>marks.map(s=>Number(s.match(/Проём №(\d+)/)?.[1])).sort((a,b)=>a-b);
 const marks=d.locator('text[data-cutting-mark]');
 await expect(marks).toHaveCount(6);
 expect(numbers(await marks.allTextContents())).toEqual([7,7,7,23,23,23]);
 await d.locator('text[data-cutting-mark]:visible').first().click();
 await expect(d.locator('[data-sheet-parts]:visible summary')).toContainText(/Проём №(7|23)\b/);
 await d.locator('[data-cutting-parts] summary').click();
 await expect(d.locator('[data-cutting-parts] tbody')).toContainText('Проёмы №7, 23');
 expect(await d.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await page.evaluate(()=>{window.print=()=>{
  window.printedMarks=Array.from(document.querySelectorAll('[data-cutting-print-document] text[data-cutting-mark]'),n=>n.textContent);
  window.dispatchEvent(new Event('afterprint'));
 };});
 await button('Печать / PDF').click();
 expect(numbers(await page.evaluate(()=>window.printedMarks))).toEqual([7,7,7,23,23,23]);
 await button('Совместный раскрой подпроектов').click();
 await button('Рассчитать').click();
 await expect(marks).toHaveCount(9);
 expect(numbers(await marks.allTextContents())).toEqual([7,7,7,13,13,13,23,23,23]);
 await expect(d.locator('[data-cutting-parts] tbody')).toContainText('Зал / Окно');
 await button('Печать / PDF').click();
 expect(numbers(await page.evaluate(()=>window.printedMarks))).toEqual([7,7,7,13,13,13,23,23,23]);
 expect(await read()).toEqual(before);
});

test('UX-04: sill brand changes preserve drafts and validate only the active finish',async({page})=>{
 const {d,button,choose,quick,sill,read,closed}=await start(page,320);
 const before=await read(),brand=value=>choose('Марка подоконника',value);
 await quick();await bottom(d,'sill');await sill();

 const film=d.getByRole('textbox',{name:'Название плёнки',exact:true});
 const sku=d.getByRole('textbox',{name:'Артикул LG Hausys',exact:true});
 await brand('LG Hausys');await choose('Плёнка подоконника','custom');
 await film.fill('Каштан');
 await brand('Danke');await choose('Декор · Danke','102 · Белый сатин');
 await brand('LG Hausys');await expect(film).toHaveValue('Каштан');
 await button('Сохранить замеры').click();
 await expect(d.getByRole('status')).toContainText('Укажите название и артикул плёнки');
 expect(await read()).toEqual(before);
 await sku.fill('LC103');await brand('Danke');
 await expect(d.getByRole('combobox',{name:'Декор · Danke'})).toHaveValue('102 · Белый сатин');
 await choose('Декор · Danke','custom'); // An unfinished alternate decor must not block LG.
 await brand('LG Hausys');await expect(sku).toHaveValue('LC103');
 await button('Сохранить замеры').click();await closed();
 const order=(await read()).orders[0];
 expect(order.openingKitV1.items[0].choice).toMatchObject({brand:'LG Hausys',sillFilm:'Каштан · LC103',decor:''});
 expect(order.importedSillsV1[0].material).toBe('LG Hausys · Каштан · LC103');
});

test('UX-04: filter and select only visible openings and preserve exceptions in the notebook',async({page})=>{
 const {d,button,choose,quick,open,read,slopes,fill,closed,fit}=await start(page,320);
 await quick();await slopes();await fill('Одинаковых окон, шт.',4);
 await button('Сохранить замеры').click();await closed();await open();
 await button('Окна').click();await d.locator('.ok-item').nth(1).click();
 await choose('Откосы','white');
 await bottom(d,'both');
 await fill('Длина подоконника, мм',1700);await fill('Глубина подоконника, мм',330);
 await button('Применить').click();await button('Сохранить').click();await closed();
 const before=await read();
 await quick();
 const notebook=d.locator('.ok-notebook');await notebook.locator('summary').click();
 await expect(notebook.locator('p strong')).toHaveText(['№1','№2','№3–4']);
 await expect(notebook.locator('p').nth(1)).toContainText('1700 × 330');
 await button('Закрыть замеры').click();await closed();
 await open();await button('Окна').click();await button('Не задано · 3').click();
 await button('Выбрать').click();await fit();
 await expect(d.locator('.kg-summary')).toContainText('Не задано · 3 из 4');
 await d.getByLabel('Все · 3',{exact:true}).check();
 await button('Список').click();
 await expect(button('Окна')).toHaveAttribute('aria-pressed','true');
 await expect(d.locator('.ok-entry')).toHaveCount(3);
 await button('Изменить · 3').click();await choose('Откосы','white');
 await button('Применить').click();expect(await read()).toEqual(before);
 await button('Сохранить').click();await closed();
 const after=await read();
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].openingKitV1.items.every(i=>i.choice.wall==='white')).toBe(true);
 expect(after.orders[0].openingKitV1.items[1]).toEqual(before.orders[0].openingKitV1.items[1]);
});

test('bottom finish belongs to the opening, film stays with its ID when switching in both directions',async({page})=>{
 const {quick,d,slopes,sill,button,fill,fit,choose,read,closed,open}=await start(page,320);
 await quick();await slopes();
 const bottomChoice=d.getByLabel('Низ окна',{exact:true}),film=d.getByLabel('Плёнка откосов',{exact:true});
 await expect(bottomChoice).toBeVisible();
 await expect(d.getByLabel('Откосы',{exact:true})).toBeVisible();
 await expect(film).toBeHidden();
 await choose('Откосы','laminated');await expect(film).toBeVisible();
 await choose('Плёнка откосов',{index:2});
 await bottom(d,'both');await sill();await choose('Марка подоконника','LG Hausys');await choose('Плёнка подоконника',{index:1});
 await bottom(d,'square');await fit();
 await expect(d.getByLabel('Длина подоконника, мм',{exact:true})).toBeDisabled();
 await expect(d.getByLabel('Плёнка подоконника',{exact:true})).toBeHidden();
 await fill('Длина нижнего откоса, мм',1450);
 await bottom(d,'both');
 await expect(d.getByLabel('Глубина подоконника, мм',{exact:true})).toHaveValue('300');
 await expect(d.getByLabel('Длина нижнего откоса, мм',{exact:true})).toBeDisabled();
 await button('Сохранить замеры').click();await closed();
 const first=(await read()).orders[0],opening=first.openingKitV1.items[0];
 expect(first.windowTypes[0].geometry.parts).toHaveLength(3);
 expect(first.importedSillsV1).toHaveLength(1);
 expect(opening.choice.film).toContain('UQ901-U4');expect(opening.choice.sillFilm).toContain('UK117-Z8');
 await open();await d.locator('.ok-item').first().click();await expect(bottomChoice).toHaveValue('both');
 await bottom(d,'square');await fill('Длина нижнего откоса, мм',1460);await fit();
 await button('Применить').click();await button('Сохранить').click();await closed();await page.reload();
 const second=(await read()).orders[0];
 expect(second.importedSillsV1).toEqual([]);
 expect(second.openingKitV1.items[0]).not.toHaveProperty('sill');
 expect(second.openingKitV1.items[0].choice).not.toHaveProperty('sillFilm');
 expect(second.openingKitV1.items[0]).toMatchObject({id:opening.id,choice:{film:opening.choice.film}});
 expect(second.windowTypes[0].geometry.parts[3]).toMatchObject({side:'Нижняя',length:1460});
 await open();await d.locator('.ok-item').first().click();await expect(bottomChoice).toHaveValue('square');
 await bottom(d,'both');await sill();await button('Применить').click();await button('Сохранить').click();await closed();
 const third=(await read()).orders[0];
 expect(third.windowTypes[0].geometry.parts).toHaveLength(3);
 expect(third.importedSillsV1).toHaveLength(1);
 expect(third.openingKitV1.items[0].id).toBe(opening.id);
});

test('read-only gallery rebinds each action, preserves physical IDs and never submits the draft UUID',async({page})=>{
 const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:350,
  parts:['Левая','Правая','Верхняя'].map((side,i)=>({side,length:i===2?2500:1500,depth:350}))};
 const order={id:'sample-kit',name:'Объект',parent:null,status:'В работе',
  windowTypes:[{id:'type',name:'Окно 1',number:1,revision:1,planned:3,geometry}],
  windowAllocations:[{projectId:'sample-kit',typeId:'type',quantity:3}],
  openingKitV1:{items:[{id:'a',no:2,rowId:'type',copy:1,choice:{wall:'white'}},
   {id:'b',no:8,rowId:'type',copy:2,choice:{wall:'laminated',film:'Дуб · TEST'}}]}};
 await page.addInitScript(({key,order})=>localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[order],journal:[]})),{key,order});
 const {open,d,fit,read,button}=await start(page,320,'В работе',true);
 await page.evaluate(()=>{
  window.views=[];
  window.otOpeningWorkActions=({host,goBack,...id})=>{
   window.views.push(id);window.firstReturn??=goBack;
   const control=document.createElement('button');control.textContent=id.number===2?'Этап выполнен':'Отметить проём '+id.number;
   control.onclick=()=>goBack(()=>{window.closedKit=document.querySelector('dialog.ok-board[open]')===null;});
   host.append(control);
  };
 });
 const before=await read();
 await open();
 await expect(d.locator('.ok-item').first()).toHaveAccessibleName(/№2 · 2500 × 1500 × 350/);
 await d.locator('.ok-item').first().click();await fit();
 await expect(d.locator('header h3')).toHaveText('Проём №2');
 await expect(d.locator('main')).not.toContainText('Окно 1');
 await expect(d.locator('.kg-focus')).toContainText('2500 × 1500 × 350 мм');
 await expect(d.locator('select,input')).toHaveCount(0);
 await expect(d.locator('.kg-spec details')).not.toHaveAttribute('open','');
 await d.locator('.kg-spec summary').click();await expect(d.locator('.kg-part')).toHaveCount(3);
 await expect(button('Этап выполнен')).toBeEnabled();
 await button('Следующий ›').click();await expect(button('Этап выполнен')).toHaveCount(0);
 await expect(button('Отметить проём 8')).toBeEnabled();
 await expect(d.locator('.kg-spec')).toContainText('Дуб · TEST');
 expect(await page.evaluate(()=>window.firstReturn())).toBe(false);
 await button('Следующий ›').click();
 expect(await page.evaluate(()=>window.views)).toEqual([
  {orderId:'sample-kit',openingId:'a',number:2,rowId:'type',copy:1},
  {orderId:'sample-kit',openingId:'b',number:8,rowId:'type',copy:2},
  {orderId:'sample-kit',openingId:null,number:9,rowId:'type',copy:3}
 ]);
 await button('‹ Предыдущий').click();await button('Отметить проём 8').click();
 await expect.poll(()=>page.evaluate(()=>window.closedKit)).toBe(true);
 await expect(page.locator('#ot-order-card')).toBeVisible();
 expect(await read()).toEqual(before);
 await open();await d.locator('.ok-item').first().click();
 await expect(button('Этап выполнен')).toBeEnabled();
 await page.evaluate(key=>{
  const saved=JSON.parse(localStorage.getItem(key));
  saved.orders[0].name='Изменено в другой вкладке';
  localStorage.setItem(key,JSON.stringify(saved));
  dispatchEvent(new StorageEvent('storage',{key}));
 },key);
 await expect(d.locator('.kg-work')).toContainText('Заказ изменился');
 await button('Следующий ›').click();
 await expect(d.locator('.kg-work')).toContainText('Заказ изменился');
 await expect(button('Отметить проём 8')).toHaveCount(0);
});
