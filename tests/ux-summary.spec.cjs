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
test('A draft created from a saved quote preserves terms and paid quantities',async({page})=>{
 const card=await open(page,360,o=>{
  delete o.quoteDraftsV1;
  Object.assign(o.quoteVersionsV1[0],{customerPaymentTermsV1:'Аванс по договору',pricingVolumeV1:{metres:12,openings:2}});
 });
 const before=await read(page);
 await card.locator('#oc-tab-calculation').click();
 await card.locator('[data-calc-section=quote]>summary').click();
 await expect(card.locator('[data-calc-basis]')).toContainText('План по КП №4');
 await card.locator('[data-cc-field=quote-0-3]').fill('200');
 await expect(card.locator('[data-calc-basis]')).toContainText('несохранённые');
 await expect(card.locator('[data-edit-list=quote]')).toBeDisabled();
 await card.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
 const saved=await read(page);
 expect(saved.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(saved.orders[0].quoteDraftsV1).toMatchObject({customerPaymentTermsV1:'Аванс по договору',pricingVolumeV1:{simple:{metres:12,openings:2}}});
 expect(saved.journal).toEqual(before.journal);
});
test('Existing zero material is preserved when a new material is added',async({page})=>{
 const card=await open(page,320,o=>o.importedCostsV1[3][2]=0);
 await card.locator('#oc-plan-link').click();
 await card.locator('[data-calc-costs] input[type=checkbox]').first().check();
 await card.locator('[data-cost-group=materials]>summary').click();
 await expect(card.locator('[data-cc-field=materials-3-2]')).toHaveAttribute('aria-invalid','false');
 await card.locator('[data-edit-list=materials]').click();
 const editor=page.locator('#cc-editor');
 await expect(editor.getByLabel('Количество',{exact:true})).toHaveCount(0);
 await editor.getByText('＋ Материал').click();
 const added=editor.locator('article').last();
 await added.getByLabel('Наименование').fill('Лента');
 await added.getByLabel('Цена закупки, ₽').fill('10');
 await editor.getByText('Сохранить материалы').click();
 await expect(editor).toHaveCount(0);
 const result=(await read(page)).orders[0].importedCostsV1;
 expect(result[3][2]).toBe(0);
 expect(result.at(-1)).toEqual(['Лента','шт.',1,10]);
});
for(const width of [320,375,430]){
 test('Four linked commercial values respect commission, VAT and explicit volumes at '+width,async({page})=>{
  const card=await open(page,width,o=>{o.quoteDraftsV1.vat=20;});
  const initial=await read(page);
  await card.locator('#oc-tab-calculation').click();
  await expect(card.locator('[data-cc=perMetre]')).toHaveText('—');
  await expect(card.locator('[data-cc=perWindow]')).toHaveText('—');
  await card.locator('[data-calc-section=quote]>summary').click();
  await card.locator('[data-oc-route=pricing]').click();
  const dialog=page.getByRole('dialog',{name:'Цена и маржинальность'});
  const input=name=>dialog.locator('[data-price-input='+name+']');
  const rate=input('metres'),each=input('openings'),total=input('price'),margin=input('margin');
  await expect(rate).toBeDisabled();
  await expect(each).toBeDisabled();
  await dialog.getByText('Объём для сравнения цены',{exact:true}).click();
  const metres=dialog.getByLabel('Оплачиваемый объём всего КП, п.м.');
  await metres.fill('10.5');
  await expect(each).toBeDisabled();
  await dialog.getByLabel('Окон в этом КП, шт.').fill('2');
  await rate.fill('400');
  await expect(total).toHaveValue('4200');
  await expect(each).toHaveValue('2100');
  await expect(margin).toHaveValue('47.14');
  await each.fill('1500');
  await expect(total).toHaveValue('3000');
  await expect(rate).toHaveValue('285.71');
  await expect(margin).toHaveValue('36.67');
  await total.fill('6000');
  await expect(each).toHaveValue('3000');
  await expect(rate).toHaveValue('571.43');
  await margin.fill('30');
  await expect(total).toHaveValue('2538.46');
  await expect(each).toHaveValue('1269.23');
  await rate.fill('-1');
  await expect(dialog.getByText('Сохранить расчёт',{exact:true})).toBeDisabled();
  await total.fill('3000');
  await metres.fill('0');
  await expect(rate).toBeDisabled();
  await expect(dialog.getByText('Сохранить расчёт',{exact:true})).toBeDisabled();
  await metres.fill('10.5');
  await expect(rate).toHaveValue('285.71');
  expect(await read(page)).toEqual(initial);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByText('Комиссия и НДС',{exact:true}).click();
  const smallTargets=await dialog.locator('button:visible,summary:visible,select:visible,input:visible:not([type=checkbox],[type=radio])').evaluateAll(nodes=>
   nodes.filter(node=>{const box=node.getBoundingClientRect();return box.width<47.9||box.height<47.9;}).map(node=>node.getAttribute('aria-label')||node.textContent));
  expect(smallTargets).toEqual([]);
  await total.focus();
  await expect(total).toBeFocused();
  await expect(total).toHaveCSS('outline-style','solid');
  await dialog.getByRole('button',{name:'Применить к черновику КП'}).click();
  await expect(page.getByRole('dialog',{name:'Коммерческое предложение'})).toBeVisible();
  await page.goBack();
  await expect(card.locator('[data-cc=perMetre]')).toHaveText('285,71 ₽');
  await expect(card.locator('[data-cc=perWindow]')).toHaveText('1 500 ₽');
  await page.reload();
  await card.locator('#oc-tab-calculation').click();
  await expect(card.locator('[data-cc=profit]')).toHaveText('1 100 ₽');
  const after=await read(page);
  expect(after.orders[0].quoteVersionsV1).toEqual(initial.orders[0].quoteVersionsV1);
  expect(after.orders[0].importedCostsV1).toEqual(initial.orders[0].importedCostsV1);
  expect(after.journal).toEqual(initial.journal);
 });
}
