const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
async function open(page,width,setup){
 const db=structuredClone(fixture);
 setup(db.orders[0],db);
 await page.setViewportSize({width,height:780});
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 return page.locator('#ot-order-card');
}
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
for(const width of [320,390,430]){
 test('Draft, quote plan and journal have separate sources at '+width,async({page})=>{
  const card=await open(page,width,o=>o.quoteDraftsV1.simple[0][3]=200);
  const before=await read(page);
  await expect(card.locator('#oc-forecast-link')).toContainText(/Прибыль по черновику\s+2\s095 ₽/);
  await card.locator('#oc-tab-calculation').click();
  await expect(card.locator('[data-calc-basis]')).toContainText('Черновик КП');
  await expect(card.locator('[data-cc=profit]')).toHaveText('2 095 ₽');
  await card.locator('[data-calc-section=analysis]>summary').click();
  const analysis=card.locator('[data-calc-section=analysis]');
  await expect(analysis.locator('.cc-pair').filter({hasText:'План по КП №4'})).toContainText('1 172,50 ₽');
  await expect(analysis.locator('.cc-pair').filter({hasText:'Отклонение от плана'})).toContainText('922,50 ₽');
  await card.locator('#oc-tab-finance').click();
  await expect(card.locator('[data-profit-basis]')).toContainText('Прогноз по КП №4');
  await expect(card.locator('#oc-full')).toContainText(/Прогноз прибыли\s+1\s172,5 ₽/);
  await expect(card.locator('#oc-full')).toContainText('Фактическая прибыль —');
  expect(await read(page)).toEqual(before);
  expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 });
}
test('Journal fallback cannot inherit a draft or an absent approved price',async({page})=>{
 const card=await open(page,360,(o,db)=>{
  delete o.quoteVersionsV1;
  db.journal.push({id:'sole-work',orderId:o.id,kind:'accrual',name:'Откосы',qty:1,amount:500,done:false});
 });
 await card.locator('#oc-tab-finance').click();
 await expect(card.locator('[data-profit-basis]')).toContainText('Прогноз по начислениям из журнала');
 await expect(card.locator('#oc-full')).toContainText('Прогноз прибыли 500 ₽');
});
