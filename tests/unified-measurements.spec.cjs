const {test,expect}=require('@playwright/test');
const key='otkos31_orders_alzex_one_journal_v1';
test.use({viewport:{width:360,height:720},isMobile:true,hasTouch:true});
async function open(page,width=2500){
 const row={id:'a',name:'Проём А',mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,count:1,
  parts:['Левая','Правая','Верхняя'].map((side,i)=>({side,length:i===2?width:1500,depth:200}))};
 await page.addInitScript(([k,w])=>{
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:'one',name:'Проверка замера',parent:null,status:'В работе',windowTypes:[w]}],journal:[]}));
 },[key,row]);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="one"]').tap();
 return page.locator('dialog.ot-window-editor[open]');
}
async function calculation(page){
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const pane=page.locator('[data-calc-section=measure]');
 if(!await pane.evaluate(e=>e.open))await pane.locator(':scope > summary').click();
 await expect(pane.locator('[data-oc-route=windows],[data-oc-route=windowConstructor]')).toHaveCount(1);
 const table=pane.locator('#oc-calculation-overview table');
 await expect(table).toContainText('Ш × В × Г, мм');
 return {table,entry:pane.getByRole('button',{name:'Замеры и эскизы',exact:true})};
}
const saved=page=>page.evaluate(()=>window.otDatabaseSnapshot().orders[0].windowTypes[0]);
test('upper side 2500 → 2600 remains 2600 after changing depth, saving, reopening and checking totals',async({page})=>{
 const d=await open(page);
 await page.locator('#oc-volume').tap();
 const width=d.getByLabel('Ширина, мм',{exact:true}),depth=d.getByLabel('Общая глубина, мм');
 const sides=d.getByText('Размеры по сторонам и стыки',{exact:true});
 await expect(width).toHaveValue('2500');
 await expect(d.getByLabel('Режим замера')).toHaveCount(0);
 await d.getByRole('button',{name:'Верхняя',exact:true}).tap();
 const top=d.locator('[aria-label=Верхняя].wm-side').getByLabel('Длина детали, мм',{exact:true});
 await expect(width).toBeHidden();
 await top.fill('2600');
 await expect(d.getByRole('status')).toContainText('5,6 п.м.');
 await d.getByRole('button',{name:'Готово',exact:true}).tap();
 await expect(width).toHaveValue('2600');
 await depth.fill('230');
 await expect(top).toHaveValue('2600');
 await expect(d.getByRole('status')).toContainText('1,288 м²');
 await d.getByRole('button',{name:'Сохранить замеры',exact:true}).tap();
 await expect(d).toHaveCount(0);
 expect(await saved(page)).toMatchObject({width:2600,height:1500,depth:230});
 await page.reload();
 const {table,entry}=await calculation(page);
 await expect(table).toContainText(/2\s600 × 1\s500 × 230/);
 await entry.tap();
 await expect(width).toHaveValue('2600');
 await expect(depth).toHaveValue('230');
 await expect(d.locator('.wm-type > summary')).toContainText(/2\s600 × 1\s500 × 230/);
 await page.goBack();
 await expect(entry).toBeFocused();
});
test('old inconsistent cached width is ignored without a write, independent side depths survive a width edit',async({page})=>{
 const d=await open(page,2600),before=await saved(page);
 const {table,entry}=await calculation(page);
 await expect(table).toContainText(/2\s600 × 1\s500 × 200/);
 expect(await saved(page)).toEqual(before);
 await entry.tap();
 const side=d.getByText('Размеры по сторонам и стыки',{exact:true});
 await side.tap();await d.getByLabel('Глубина, мм',{exact:true}).first().fill('210');await side.tap();
 await expect(d.getByLabel('Общая глубина, мм')).toHaveValue('');
 await d.getByLabel('Ширина, мм',{exact:true}).fill('2700');
 await d.getByRole('button',{name:'Сохранить замеры',exact:true}).tap();
 await expect(d).toHaveCount(0);
 const row=await saved(page);
 expect(row.parts.map(p=>p.depth)).toEqual([210,200,200]);
 expect(row.width).toBe(2700);expect(row.depth).toBeUndefined();
 await expect(table).toContainText('Верхняя 2700 × 200 мм');
});
test('final measurement in the constructor reopens the same editor and returns to review',async({page})=>{
 const d=await open(page);
 await page.locator('#oc-management > summary').click();
 await page.locator('#oc-constructor').click();
 const panel=page.locator('#ot-project-constructor'),stage=panel.getByLabel('Этап конструктора');
 await stage.selectOption('review');
 const link=panel.getByRole('button',{name:'Окна и откосы',exact:true});
 await link.tap();await expect(d.getByLabel('Ширина, мм',{exact:true})).toHaveValue('2500');
 await page.goBack();await expect(stage).toHaveValue('review');await expect(link).toBeFocused();
});

test('finish selector previews the precise scope and applies one type across projects, then a different finish to one subproject',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const geometry={mode:'simple',geometry:'rectangle',width:1500,height:1200,depth:200,
   parts:['Левая','Правая','Верхняя'].map((side,i)=>({side,length:i===2?1500:1200,depth:200}))};
  const windowTypes=['a','b'].map((id,i)=>({id,number:i+1,name:'Тип '+(i+1),planned:i?1:3,revision:1,geometry}));
  const windowAllocations=[{projectId:'main',typeId:'a',quantity:1},{projectId:'level',typeId:'a',quantity:2},{projectId:'level',typeId:'b',quantity:1}];
  const sill={label:'Проём №8',length:1550,depth:300,material:'Не выбрано',count:1};
  const items=[{id:'slot',no:8,rowId:'a',copy:2,sill,choice:{}}];
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,journal:[],orders:[
   {id:'main',name:'Учебный объект',status:'Просчёт',parent:null,windowTypes,windowAllocations},
   {id:'level',name:'Этаж 1',status:'Просчёт',parent:'main',importedSillsV1:[sill],openingKitV1:{items}}
  ]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').tap();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').tap();
 await page.locator('[data-orders-open="main"]').tap();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 const kit=page.locator('dialog.ok-board[open]');
 const button=name=>kit.getByRole('button',{name,exact:true});
 const select=(name,value)=>kit.getByRole('combobox',{name,exact:true}).selectOption(value);
 const start=()=>page.locator('#oc-opening-kit').tap();
 await start();
 await expect(kit.locator('.ok-type .ok-thumb')).toHaveCount(1);
 await button('Отделка').tap();
 await select('Подпроект','');
 await select('Тип окна',{label:'Тип 2'});
 await select('Подпроект',{label:'Учебный объект'});
 await expect(kit.getByRole('status')).toContainText('нет этого типа');
 await expect(button('Применить · 0')).toBeDisabled();
 await button('Отмена').tap();expect(await read()).toEqual(before);
 await button('Отделка').tap();
 await select('Подпроект','');
 await select('Тип окна',{label:'Тип 1'});
 await expect(kit).toContainText('Откосы · 3');
 await expect(kit).toContainText('Подоконники · 1');
 await kit.locator('details.ok-fold summary').tap();
 await expect(kit.locator('details.ok-fold')).toContainText('Этаж 1 · № 8, 9');
 await select('Откосы','laminated');
 await button('Применить · 3').tap();
 await expect(kit.getByRole('alert')).toContainText('Выберите плёнку откосов');
 await select('Плёнка откосов',{index:1});
 await select('Подоконник','LG Hausys');
 await select('Плёнка подоконника',{index:3});
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:740});
  expect(await kit.locator('main').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 }
 await button('Применить · 3').tap();
 await expect(kit.locator('.kg-mini[data-wall=laminated]')).toHaveCount(3);
 expect(await read()).toEqual(before);
 await button('Отделка').tap();
 await select('Подпроект',{label:'Этаж 1'});
 await select('Откосы','laminated');
 await select('Плёнка откосов',{index:2});
 await button('Применить · 3').tap();
 await button('Сохранить').tap();
 await expect(kit).toHaveCount(0);
 const after=await read();
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].windowTypes).toEqual(before.orders[0].windowTypes);
 expect(after.orders[0].openingKitV1.items[0].choice.film).toContain('Золотой дуб');
 expect(after.orders[1].openingKitV1.items.every(i=>i.choice.film.includes('Тёмный дуб'))).toBe(true);
 expect(after.orders[1].openingKitV1.items.find(i=>i.id==='slot')).toMatchObject({no:8,rowId:'a',copy:2});
 expect(after.orders[1].importedSillsV1[0]).toMatchObject({length:1550,depth:300,material:'LG Hausys · Антрацит · KDB74-Z8'});
 const rates=await page.evaluate(()=>{
  const rows=projectMeasurementRows(window.otDatabaseSnapshot(),'level');
  const {parts}=projectWindowSpecification(rows,window.OtMeasurementModel,window.OtMeasureGeometry.expand);
  const quantity=parts.reduce((s,p)=>s+p.length*p.count,0);
  return {quantity,films:[...new Set(parts.map(p=>p.filmLG))],
   amount:window.OtLaminationPlan.plan({journal:[],orderId:'level',parts,service:{rate:1000,unit:'м²'}})[0].amount};
 });
 expect(rates).toEqual({quantity:11700,films:['Тёмный дуб · UQ901-U4'],amount:2340});
 await page.reload();await start();await button('Подпроекты').tap();
 await expect(kit.locator('.kg-mini[data-wall=laminated]')).toHaveCount(4);
 await expect(kit.locator('.kg-current .ok-thumb svg').first().locator('[stroke="#bd8244"]')).not.toHaveCount(0);
 await expect(kit.locator('.kg-project:not(.kg-current) .ok-thumb svg').first().locator('[stroke="#73503c"]')).not.toHaveCount(0);
 expect(await read()).toEqual(after);
 expect(errors).toEqual([]);
});
