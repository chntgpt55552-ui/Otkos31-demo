'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(node,name)=>node.getByRole('button',{name,exact:true});
test.use({isMobile:true,hasTouch:true});

async function reopen(page,width,incomplete=false){
 const db=structuredClone(fixture),order=db.orders[0],offer=order.quoteVersionsV1[0];
 delete order.quoteDraftsV1;
 Object.assign(offer,{
  mode:'extended',discount:525,total:2000,customerPaymentTermsV1:'Предоплата по КП — 50 %.',
  customerFormV1:offer.rows.map(([name,unit],i)=>({name,unit,role:['slopes:metres','slopes','sills:metres'][i]})),
 });
 if(incomplete)offer.customerFormV1.pop();
 await page.setViewportSize({width,height:760});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 await page.locator('[data-r06-go=calculator]').first().tap();
 const sheet=page.locator('#oc-sheet');
 await sheet.locator('[data-r06-section=quote]').tap();
 await expect(sheet.getByText('Скидка по КП №4',{exact:true})).toBeVisible();
 await page.reload();
 await sheet.locator('[data-r06-section=quote]').tap();
 const modes=sheet.getByRole('group',{name:'Форма КП',exact:true});
 await button(modes,'Простое').tap();
 return {before,sheet,modes};
}

for(const width of [320,430])test('Reopened linked quote keeps its version, discount and terms in both previews at '+width,async({page})=>{
 const {before,sheet,modes}=await reopen(page,width);
 for(const simple of [true,false]){
  if(!simple)await button(modes,'Расширенное').tap();
  const dialog=page.getByRole('dialog',{name:simple?'Простое КП из сметы':'КП для клиента',exact:true});
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Учебный расчёт R04 · версия 4');
  await expect(dialog).toContainText(simple?'Откосы под ключ':'Ламинированные откосы');
  await expect(dialog).not.toContainText(simple?'Ламинированные откосы':'Откосы под ключ');
  await expect(dialog).toContainText('Скидка: 525,00 ₽');
  await expect(dialog).toContainText('Итого: 2 000,00 ₽');
  await expect(dialog).toContainText('Предоплата по КП — 50 %.');
  await expect(dialog).not.toContainText(/себестоим|прибыл|комиссия|зарплат|черновик/i);
  await button(dialog,'Закрыть').tap();
  await expect(button(modes,'Расширенное')).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('.r05-q-balance strong')).toHaveText(['1 000 ₽','1 000 ₽']);
  expect(await read(page)).toEqual(before);
 }
});

test('Incomplete saved grouping blocks the simple preview without starting a new quote',async({page})=>{
 const {before,sheet}=await reopen(page,360,true);
 await expect(sheet.getByText('Укажите представление каждой продажной строки',{exact:true})).toBeVisible();
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 await expect(button(sheet,'Новая редакция КП')).toBeVisible();
 expect(await read(page)).toEqual(before);
});
