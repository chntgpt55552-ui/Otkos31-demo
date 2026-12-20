'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({hasTouch:true,isMobile:true});
async function open(page,width){
 await page.setViewportSize({width,height:780});
 const db=structuredClone(fixture);
 db.orders.push({id:'empty54',name:'Без замеров',parent:null,status:db.orders[0].status});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return page.locator('#ot-order-card');
}
for(const width of [320,360,390,430]){
 test('R06 site overview uses the saved quote, actual sketch and existing routes at '+width,async({page})=>{
  const card=await open(page,width),before=await read(page);
  await expect(card).toHaveCSS('background-color','rgb(243, 247, 252)');
  await expect(card.locator('#r06-result')).toHaveText('1 172,50 ₽');
  await expect(card.locator('#r06-margin')).toHaveText('Маржа 46,44 %');
  await expect(card.locator('#r06-sketch svg')).toHaveAccessibleName('Эскиз · Белые откосы');
  await expect(card.locator('#r06-sketch svg')).toBeVisible();
  await expect(card.locator('#r06-measure')).toHaveText('2 окна · 12 п.м.');
  await expect(card.locator('#r06-quick button:visible')).toHaveCount(2);
  for(const action of await card.locator('#r06-quick button:visible').all()){
   await expect(action).toBeInViewport({ratio:1});
   expect((await action.boundingBox()).height).toBeGreaterThanOrEqual(48);
  }
  expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
  await card.locator('[data-r06-go=quickQuote]').tap();
  await expect(card.locator('[data-r06-section=quote]')).toHaveAttribute('aria-expanded','true');
  await expect(card.locator('#r06-quick')).toBeHidden();
  await card.locator('#oc-tab-overview').tap();
  await card.locator('#r06-expand').tap();
  await expect(card.locator('#r06-quick')).toBeHidden();
  await expect(card.locator('.oc-measure-line #oc-volume')).toHaveCount(1);
  await card.locator('#r06-expand').tap();
  await expect(card.locator('#r06-quick #oc-add-window')).toBeVisible();
  await expect(card.locator('#oc-add-window')).toHaveCount(1);
  expect(await read(page)).toEqual(before);
 });
}
test('Direct quote respects the note guard and does not change order data',async({page})=>{
 const card=await open(page,360),before=await read(page);
 await card.locator('#r06-pass>summary').tap();
 await card.locator('#oc-order-note').fill('Черновик примечания');
 await card.locator('[data-r06-go=quickQuote]').tap();
 await expect(card.locator('#oc-note-message')).toContainText('Сохраните');
 await expect(card.locator('#oc-order-note')).toHaveValue('Черновик примечания');
 await expect(card).toHaveAttribute('data-console-view','overview');
 expect(await read(page)).toEqual(before);
});
test('Switching orders clears the previous sketch and margin. One measurement entry point',async({page})=>{
 const card=await open(page,390),before=await read(page);
 await expect(card.locator('#r06-sketch')).toBeVisible();
 await card.locator('#oc-back').tap();
 await page.locator('[data-orders-open="empty54"]').tap();
 await expect(card.locator('#r06-sketch svg')).toHaveCount(0);
 await expect(card.locator('#r06-margin')).toBeHidden();
 await expect(card.locator('#r06-result')).toHaveText('—');
 await expect(card.locator('#oc-add-window')).toHaveText('Ввести замеры');
 await card.locator('#oc-add-window').tap();
 await expect(page.locator('dialog[open]')).toHaveCount(1);
 await page.goBack();
 await expect(card.locator('#oc-add-window')).toBeFocused();
 expect(await read(page)).toEqual(before);
});
