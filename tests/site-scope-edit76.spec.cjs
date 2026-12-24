'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/site-card-55.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const storage='otkos31_orders_alzex_one_journal_v1';
const childId='scope-child';
function seed(locked=false){
 const db=structuredClone(fixture),root=db.orders[0];
 const child={id:childId,name:'Учебный подпроект',parent:root.id,status:locked?'Закрыто':'В работе',date:root.date,
  windowTypes:[{...structuredClone(root.windowTypes[0]),id:'scope-a',name:'Тип А',count:2},
   {...structuredClone(root.windowTypes[1]),id:'scope-b',name:'Тип Б',count:2}],
  importedCostsV1:[['F-профиль','п.м',11,117]],importedTermsV1:structuredClone(root.importedTermsV1)};
 db.orders.push(child);
 return db;
}
async function open(page,width,locked=false){
 await page.setViewportSize({width,height:820});
 const db=seed(locked);
 await page.addInitScript(({db,storage})=>{if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));},{db,storage});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+db.orders[0].id+'"]').click();
 const card=page.locator('#ot-order-card');
 return {card,before:await read(page)};
}
async function select(card){
 await card.getByLabel('Подпроект эскиза').selectOption(childId);
 await card.locator('.opening-tabs button').nth(1).click();
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await card.locator('.sketch-instance').nth(1).click();
 await expect(card.locator('.sketch-physical')).toContainText('Окно № 4');
 await expect(card.locator('.sketch-top strong')).toHaveText('Окно № 4');
 await expect(card.locator('.sketch-heading-copy small')).toContainText('Тип Б');
 await expect(card.locator('.sketch-heading-copy small')).toContainText('Учебный подпроект');
}
for(const width of [320,390]){
 test('XPS-000003 · child calculator retains exact type and window '+width,async({page})=>{
  const {card,before}=await open(page,width);
  await select(card);
  await card.getByRole('button',{name:'Расчёт подпроекта →',exact:true}).click();
  await expect(card).toHaveAttribute('data-card-order',childId);
  await expect(card.locator('.tabs .current')).toHaveText('Расчёт');
  await expect(card.locator('.sketch-top strong')).toHaveText('Окно № 4');
  await expect(card.locator('.sketch-heading-copy small')).toContainText('Тип Б');
  await expect(card.locator('.sketch-heading-copy small')).toContainText('Учебный подпроект');
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 4');
  await expect(card.locator('.sketch-calculation')).toContainText('1 шт. · 4,1 п.м. откосов');
  expect(await read(page)).toEqual(before);
 });
 test('XPS-000003 · plan edit routes to selected owner only, cancel and save '+width,async({page})=>{
  const {card,before}=await open(page,width);
  await select(card);
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  const edit=card.getByRole('button',{name:'Редактировать план материалов · Учебный подпроект',exact:true});
  await expect(edit).toBeVisible();
  await edit.click();
  await expect(card).toHaveAttribute('data-card-order',childId);
  await expect(card.locator('.sketch-top strong')).toHaveText('Окно № 4');
  await expect(card.locator('.sketch-heading-copy small')).toContainText('Тип Б');
  await expect(card.locator('.sketch-heading-copy small')).toContainText('Учебный подпроект');
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 4');
  const sheet=card.locator('#oc-sheet');
  await expect(sheet.locator('[data-r06-section=materials]')).toHaveAttribute('aria-expanded','true');
  const item=sheet.locator('details.r05-entry').filter({hasText:'F-профиль'}).first();
  await item.locator('summary').click();
  const qty=item.locator('[data-r05-field$="-2"]');
  await expect(qty).toHaveValue('11');
  await qty.fill('13');
  expect(await read(page)).toEqual(before);
  await sheet.getByRole('button',{name:'Отменить правки',exact:true}).click();
  expect(await read(page)).toEqual(before);
  // Reopen the same native plan after cancellation.
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await edit.click();
  if(await item.getAttribute('open')===null)await item.locator('summary').click();
  await expect(qty).toHaveValue('11');
  await qty.fill('13');
  await sheet.getByRole('button',{name:/^Сохранить (?:изменения|черновик)$/}).click();
  const after=await read(page),expected=structuredClone(before);
  expected.orders.find(o=>o.id===childId).importedCostsV1[0][2]=13;
  expect(after).toEqual(expected);
  expect(after.journal).toEqual(before.journal);
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 4');
  expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 });
}
test('XPS-000003 · closed child cannot enter plan editor',async({page})=>{
 const {card,before}=await open(page,390,true);
 await select(card);await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(card.getByRole('button',{name:/Редактировать план материалов · Учебный подпроект/})).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
