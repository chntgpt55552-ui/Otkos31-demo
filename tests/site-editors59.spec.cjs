'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const empty={schemaVersion:1,devProjectsV1:true,orders:[{id:'empty',parent:null,name:'Учебный объект',status:'В работе'}],journal:[]};
test.use({hasTouch:true,isMobile:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(root,name)=>root.getByRole('button',{name,exact:true});
async function start(page,width,seed=reference,classic=false){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(({seed,classic})=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(seed));
  if(classic)localStorage.setItem('ot_order_layout_v1','classic');
 },{seed,classic});
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('#ot-module-nav')).toBeVisible();
}
async function fit(dialog){
 await expect(dialog).toBeVisible();
 await expect(dialog).toHaveCSS('background-color','rgb(255, 255, 255)');
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
}
for(const width of [320,390,1280]){
 test('DEV-006 · light measured opening editor retains dimensions and real save at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page,width,empty);
  const before=await read(page);
  await page.locator('[data-orders-open="empty"]').click();
  const card=page.locator('#ot-order-card');
  await button(card,'Добавить проём').click();
  const form=page.locator('dialog.ot-first-window');
  await fit(form);
  await expect(button(form,'Сохранить замеры')).toHaveCSS('background-color','rgb(36, 88, 232)');
  const fields=form.locator('.ot-window-dimensions');
  for(const [label,value] of [['Высота, мм','1420'],['Ширина, мм','1480'],['Глубина откоса, мм','250'],['Одинаковых окон, шт.','2']])
   await fields.getByLabel(label,{exact:true}).fill(value);
  await form.locator('[data-sketch-view]').click();
  await expect(form.locator('.ok-drawing')).toHaveCSS('background-color','rgb(238, 246, 255)');
  await expect(form.locator('.ok-drawing .ok-width input')).toHaveValue('1480');
  await expect(form.locator('.ok-drawing .ok-height input')).toHaveValue('1420');
  await fit(form);
  await button(form,'Сохранить замеры').click();
  await expect(form).toBeHidden();
  const after=await read(page),order=after.orders.find(o=>o.id==='empty');
  expect(order.windowTypes).toHaveLength(1);
  expect(order.windowTypes[0]).toMatchObject({planned:2,geometry:{width:1480,height:1420,depth:250}});
  expect(after.journal).toEqual(before.journal);
  await expect(card.locator('.blueprint svg')).toHaveAttribute('aria-label',/1480.*1420/);
  expect(errors).toEqual([]);
 });
}
test('DEV-006 · editing an existing measured opening is readable and cancel is safe',async({page})=>{
 await start(page,390);const before=await read(page),card=page.locator('#ot-order-card');
 await page.locator('[data-orders-open="training-1024"]').click();
 await button(card,'Проём 02').click();await button(card,'Редактировать замер').click();
 const form=page.locator('dialog.ot-window-editor');await fit(form);
 await expect(form.locator('[data-measure-id="open-2"]')).toHaveJSProperty('open',true);
 await expect(button(form,'Сохранить замеры')).toHaveCSS('background-color','rgb(36, 88, 232)');
 await page.keyboard.press('Escape');
 await expect(form).toBeHidden();expect(await read(page)).toEqual(before);
});
test('DEV-006 · workspace material edit form keeps the actual reference and no write on cancel',async({page})=>{
 await start(page,390);const before=await read(page);
 const dirs=await page.evaluate(()=>window.otMaterialCore.read());
 const list=page.locator('#ot-site-orders');
 await button(list,'Меню').click();await button(list,'Справочники').click();
 await button(page.locator('#ot-module-page'),'Материалы ›').click();
 const form=page.locator('#ot-material-dialog');await fit(form);
 await button(form,'+ Материал').click();
 await fit(form);
 const name=form.getByLabel('Название',{exact:true});await name.fill('Учебный материал');
 await expect(name).toHaveCSS('border-top-width','1px');
 await expect(button(form,'✓ Сохранить')).toHaveCSS('background-color','rgb(36, 88, 232)');
 await button(form,'Отмена').click();await button(form,'Закрыть').click();
 await expect(form).toBeHidden();expect(await page.evaluate(()=>window.otMaterialCore.read())).toEqual(dirs);
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · stage confirmation has site colours and cancellation does not post',async({page})=>{
 await start(page,390);const before=await read(page),card=page.locator('#ot-order-card');
 await page.locator('[data-orders-open="training-1024"]').click();
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByRole('textbox',{name:'Факт за период · Гостиная · шт.',exact:true}).fill('1');
 await card.getByRole('button',{name:'Отметить этап',exact:true}).first().click();
 const stage=page.locator('dialog.ot-stage');await fit(stage);
 await expect(stage.locator('[data-stage-save]')).toHaveCSS('background-color','rgb(36, 88, 232)');
 await button(stage,'Закрыть').click();
 await expect(stage).toBeHidden();expect(await read(page)).toEqual(before);
});
test('DEV-006 · classic material form retains the old theme',async({page})=>{
 await start(page,390,reference,true);
 await page.locator('#ot-module-nav [data-ux-more]').click();
 await page.locator('[data-ux-target="directories"]').click();
 await button(page.locator('#ot-module-page'),'Материалы ›').click();
 const form=page.locator('#ot-material-dialog');await expect(form).toBeVisible();
 await expect(form).toHaveCSS('background-color','rgb(17, 17, 17)');
});

test('DEV-006 · opening kit board retains the original catalogue on site presentation',async({page})=>{
 await start(page,390);const before=await read(page),card=page.locator('#ot-order-card');
 await page.locator('[data-orders-open="training-1024"]').click();
 await button(card,'Эскизы и комплектация').click();
 const board=page.locator('dialog.ok-board');await fit(board);
 await expect(board.locator('.ok-thumb').first()).toHaveCSS('background-color','rgb(238, 246, 255)');
 await page.keyboard.press('Escape');
 await expect(board).toBeHidden();expect(await read(page)).toEqual(before);
});
