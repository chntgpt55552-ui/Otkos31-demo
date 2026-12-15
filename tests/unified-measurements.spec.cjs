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
