'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const r04=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({hasTouch:true,isMobile:true,timezoneId:'Europe/Moscow'});
const tabs=['Обзор','Расчёт','Ход работ','Материалы','Финансы','КП','Документы'];
async function open(page,width,db=reference){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(seed=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+db.orders[0].id+'"]').click();
 return page.locator('#ot-order-card');
}
const button=(card,name)=>card.getByRole('button',{name,exact:true});
for(const width of [320,360,400,430]){
 test('DEV-006 · reference order and scaled drawing at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const card=await open(page,width),before=await read(page);
  await expect(card.getByRole('tab')).toHaveText(tabs);
  await expect(card.locator('.metric>strong')).toHaveText(['8 окон','56 391 ₽','43,1%','38 391 ₽']);
  await expect(card.locator('.metric>small')).toHaveText(['33,26 п.м по замерам','1 695,46 ₽ / п.м','24 281 ₽ прибыли','18 000 ₽ получено']);
  await expect(card.locator('.sketch-top strong')).toHaveText('Проём 01 · Гостиная');
  await expect(card.locator('.blueprint svg')).toHaveAttribute('aria-label',/1480.*1420/);
  await expect(card.locator('.blueprint svg text').filter({hasText:'Подоконник ·'})).toHaveText(/^Подоконник · 1\s?480 × 300 мм$/);
  await expect(card.locator('.opening-tabs button')).toHaveCount(4);
  const boxes=await card.locator('.metric').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()));
  expect(boxes[0].y).toBe(boxes[1].y);expect(boxes[0].x).toBe(boxes[2].x);
  expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
  expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
  await button(card,'Проём 02').tap();
  await expect(card.locator('.blueprint svg')).toHaveAttribute('aria-label',/1260.*1420/);
  await expect(card.locator('.sketch-top strong')).toHaveText('Проём 02 · Спальня');
  expect(await read(page)).toEqual(before);expect(errors).toEqual([]);
 });
}
test('DEV-006 · site tabs and quick quote use the mounted order editors',async({page})=>{
 const card=await open(page,390,r04),before=await read(page);
 await button(card,'Открыть КП').tap();
 await expect(card.locator('.tabs .current')).toHaveText('КП');
 await expect(card.locator('#oc-sheet [data-r06-section=quote]')).toHaveAttribute('aria-expanded','true');
 for(const name of [...tabs.slice(1),tabs[0]]){
  await card.getByRole('tab',{name,exact:true}).click();
  await expect(card.locator('.tabs .current')).toHaveText(name);
  if(name==='Ход работ')await expect(card.locator('#oc-progress')).toBeVisible();
  else if(name!=='Обзор')await expect(card.locator('.site-page')).toBeVisible();
 }
 await button(card,'Проём 02').click();
 await button(card,'Редактировать замер').click();
 await expect(page.getByRole('dialog',{name:'Окна и размеры'})).toBeVisible();
 await expect(page.locator('dialog[open] [data-measure-id="r04-laminated"]')).toHaveJSProperty('open',true);
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · no synthetic totals or edits in an unmeasured order',async({page})=>{
 const card=await open(page,360,{schemaVersion:1,devProjectsV1:true,orders:[{id:'empty',parent:null,name:'Новый объект',status:'В работе'}],journal:[]});
 const before=await read(page);
 await expect(card.locator('.metric>strong').nth(3)).toHaveText('—');
 await expect(card.locator('.blueprint')).toHaveCount(0);
 await button(card,'Сменить статус').click();
 await expect(page.locator('dialog.oc-picker[open]')).toContainText('Статус · В работе');
 await page.keyboard.press('Escape');
 await button(card,'Добавить проём').click();
 await expect(page.locator('dialog[open]').first()).toBeVisible();
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · classic layout preference survives a restart and is reversible',async({page})=>{
 const card=await open(page,390,r04),before=await read(page);
 await button(card,'Меню').click();
 await button(card,'Классический вид').click();
 await expect(card.getByRole('tab')).toHaveCount(4);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await expect(card.getByRole('tab')).toHaveCount(4);
 await card.locator('#ot-show-site').click();
 await expect(card.getByRole('tab')).toHaveText(tabs);
 expect(await read(page)).toEqual(before);
});
