'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(node,name)=>node.getByRole('button',{name,exact:true});

async function setup(page,width,full,initial='simple',linked=false){
 const db=structuredClone(fixture),draft=db.orders[0].quoteDraftsV1;
 if(initial==='extended'){
  draft.extended=draft.simple;draft.simple=[];draft.mode=initial;
  if(linked)draft.customerFormV1=draft.extended.map(([name,unit],i)=>({name,unit,role:i===0?'slopes:metres':'slopes'}));
 }
 draft.categories={[initial]:['work','work','material']};
 draft.customerPaymentTermsV1='Предоплата по КП — 50 %.';
 await page.setViewportSize({width,height:720});
 await page.addInitScript(data=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(data));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await page.locator('[data-r06-go=calculator]').first().click();
 const sheet=page.locator('#oc-sheet');
 await sheet.locator('[data-r06-section=quote]').click();
 if(full){
  await sheet.locator('[data-quote-actions]>summary').click();
  await button(sheet,'Состав, условия и версии КП').click();
 }
 const editor=full?page.locator('dialog.r06-quote-dialog[open]'):sheet;
 const toggles=editor.getByRole('group',{name:'Форма КП',exact:true});
 const choice=page.locator('dialog.r06-add-sale[open]');
 const rows=editor.locator(full?'[data-quote-draft] > details.q-sale':'.r06-sale-disclosure:visible');
 return {before,editor,choice,rows,toggles,mode:name=>button(toggles,name+(full?' КП':''))};
}

for(const full of [false,true])test.describe(full?'Full quote':'Quick quote',()=>{
 for(const width of [320,430])test('cancel, explicitly copy, edit and preview independent drafts at '+width,async({page})=>{
  const {before,editor,choice,rows,toggles,mode}=await setup(page,width,full);
  await expect(toggles.getByRole('button')).toHaveCount(2);
  expect(await toggles.getByRole('button').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=48))).toBe(true);
  await mode('Расширенное').click();
  await expect(button(choice,'Взять позиции простого КП')).toBeVisible();
  await expect(button(choice,'Начать с пустого КП')).toBeVisible();
  expect(await choice.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  await button(choice,'Закрыть').click();
  await expect(mode('Простое')).toHaveAttribute('aria-pressed','true');
  await mode('Расширенное').click();
  await button(choice,'Взять позиции простого КП').click();
  await expect(rows).toHaveCount(3);
  await rows.first().locator('summary').click();
  const price=full?rows.first().getByLabel('Цена, ₽',{exact:true}):editor.locator('[data-cc-field="quote-0-3"]');
  await price.fill('200');
  await mode('Простое').click();
  await expect(rows.first()).toContainText('1 025');
  await mode('Расширенное').click();
  await expect(rows.first()).toContainText('2 050');
  await expect(choice).toHaveCount(0);
  await button(editor,'КП для клиента').click();
  const client=page.getByRole('dialog',{name:'КП для клиента'});
  await expect(client).toContainText('Итого: 3 550,00 ₽');
  await expect(client).toContainText('Предоплата по КП — 50 %.');
  await expect(client).not.toContainText(/себестоим|прибыл|комиссия|зарплат/i);
  await button(client,'Закрыть').click();
  expect(await read(page)).toEqual(before);
  await button(editor,'Сохранить черновик').click();
  await page.reload();
  const after=await read(page),draft=after.orders[0].quoteDraftsV1;
  expect(draft.mode).toBe('extended');
  expect(draft.simple).toEqual(before.orders[0].quoteDraftsV1.simple);
  expect(draft.extended[0][3]).toBe(200);
  expect(draft.categories.extended).toEqual(draft.categories.simple);
  expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
  expect(after.journal).toEqual(before.journal);
 });
 test('blank simple form keeps the extended source and adds one manual sale',async({page})=>{
  const {before,editor,choice,rows,mode}=await setup(page,360,full,'extended');
  const costs=editor.locator('[data-r06-section=materials] strong,[data-r06-section=labour] strong');
  const previous=await costs.allTextContents();
  await mode('Простое').click();
  await expect(button(choice,'Взять позиции расширенного КП')).toBeVisible();
  await button(choice,'Начать с пустого КП').click();
  await expect(rows).toHaveCount(0);
  if(!full){
   await expect(button(editor,'Сохранить черновик')).toBeDisabled();
   expect(previous).toHaveLength(2);
   expect(await costs.allTextContents()).toEqual(previous);
  }
  await expect(mode('Простое')).toHaveAttribute('aria-pressed','true');
  await button(editor,'Добавить позицию').click();
  await choice.getByLabel('Название',{exact:true}).fill('Монтаж');
  await choice.getByLabel('Количество',{exact:true}).fill('2,5');
  await choice.getByLabel('Цена для клиента, ₽',{exact:true}).fill('113,40');
  await button(choice,'Добавить в КП').click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('283,5');
  await mode('Расширенное').click();
  await expect(rows).toHaveCount(3);
  await mode('Простое').click();
  await expect(rows).toHaveCount(1);
  expect(await read(page)).toEqual(before);
  await button(editor,'Сохранить черновик').click();
  const after=await read(page),draft=after.orders[0].quoteDraftsV1;
  expect(draft.simple).toEqual([['Монтаж','шт.',2.5,113.4]]);
  expect(draft.extended).toEqual(before.orders[0].quoteDraftsV1.extended);
  expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
  expect(after.journal).toEqual(before.journal);
 });
 test('linked simple preview keeps the grouped source intact',async({page})=>{
  const {before,choice,mode}=await setup(page,390,full,'extended',true);
  await mode('Простое').click();
  const client=page.getByRole('dialog',{name:'Простое КП из сметы'});
  await expect(client).toContainText('Откосы под ключ');
  await expect(client).toContainText('Итого: 2 525,00 ₽');
  await expect(choice).toHaveCount(0);
  await button(client,'Закрыть').click();
  await expect(mode('Расширенное')).toHaveAttribute('aria-pressed','true');
  expect(await read(page)).toEqual(before);
 });
});
