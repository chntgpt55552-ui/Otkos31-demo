const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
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
  await expect(card.locator('#oc-plan-basis')).toContainText('Черновик КП');
  await expect(card.locator('#oc-forecast-link b')).toHaveText('2 095,00 ₽');
  await card.locator('#oc-tab-calculation').click();
  await expect(card.locator('[data-calc-basis]')).toContainText('Черновик КП');
  await expect(card.locator('[data-cc=profit]')).toHaveText('2 095 ₽');
  await card.locator('[data-calc-section=analysis]>summary').click();
  const analysis=card.locator('[data-calc-section=analysis]');
  await expect(analysis.locator('.cc-pair').filter({hasText:'План по КП №4'})).toContainText('1 172,50 ₽');
  await expect(analysis.locator('.cc-pair').filter({hasText:'Отклонение от плана'})).toContainText('922,50 ₽');
  await chooseCardView(page,'transactions');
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
 await chooseCardView(page,'transactions');
 await expect(card.locator('[data-profit-basis]')).toContainText('до сверки сметы и журнала');
 await expect(card.locator('#oc-full')).toContainText('Прогноз прибыли —');
 expect(await page.evaluate(()=>window.otFinancialSummary('calc-ui-r04'))).toMatchObject({
  accrued:500,forecastReview:true,finalMargin:null
 });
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

for(const width of [320,390,430]){
 test('Project console: compare margins, reset, reopen and keep approval separate at '+width,async({page})=>{
  const card=await open(page,width,o=>{o.quoteDraftsV1.vat=22;});
  const before=await read(page);
  await card.locator('#oc-tab-calculation').click();
  const launch=card.locator('[data-console-open=pricing]');
  await launch.click();
  const dialog=page.locator('dialog[data-planning-tab=pricing]');
  const choices=dialog.locator('[data-margin-option]');
  const price=dialog.locator('[data-price-input=price]');
  const row=dialog.locator('[data-margin-option="45"]');
  await expect(choices).toHaveCount(5);
  await expect(row).toBeVisible();
  await expect(row).toContainText(/4\s079,03/);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await choices.evaluateAll(list=>list.every(el=>el.getBoundingClientRect().height>=48))).toBe(true);
  await row.click();
  await expect(price).toHaveValue('4079.03');
  await expect(dialog.locator('[data-price-input=margin]')).toHaveValue('45');
  await dialog.getByText('Отменить подбор',{exact:true}).click();
  await expect(price).toHaveValue('2525');
  await dialog.getByText('Комиссия и НДС',{exact:true}).click();
  const fee=dialog.getByLabel('Комиссия, %',{exact:true});
  await fee.fill('40');
  await expect(row).toBeDisabled();
  await expect(row).not.toContainText(/4\s079,03/);
  await fee.fill('');
  await expect(dialog.locator('[data-margin-option]:enabled')).toHaveCount(0);
  await fee.fill('10');
  await dialog.getByLabel('НДС, %',{exact:true}).fill('0');
  await expect(row).toContainText(/2\s444,44/);
  await row.click();
  await expect(price).toHaveValue('2444.44');
  expect(await read(page)).toEqual(before);
  await dialog.getByText('Сохранить расчёт',{exact:true}).click();
  await dialog.getByText('Закрыть',{exact:true}).click();
  await expect(launch).toBeFocused();
  const saved=await read(page);
  expect(saved.orders[0].pricingScenarioV1.simple).toMatchObject({method:'margin',value:45,fee:10,vat:0});
  const expected=structuredClone(before);
  expected.orders[0].pricingScenarioV1=saved.orders[0].pricingScenarioV1;
  expect(saved).toEqual(expected);
  await page.reload();
  await card.locator('#oc-tab-calculation').click();
  await launch.click();
  await expect(price).toHaveValue('2444.44');
  await dialog.getByText('Применить к черновику КП',{exact:true}).click();
  await page.getByRole('dialog').getByText('Закрыть',{exact:true}).click();
  await expect(card.locator('[data-cc=revenue]')).toHaveText(/2\s444,44 ₽/);
  const applied=await read(page);
  expect(applied.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
  expect(applied.orders[0].importedCostsV1).toEqual(before.orders[0].importedCostsV1);
  expect(applied.orders[0].windowTypes).toEqual(before.orders[0].windowTypes);
  expect(applied.journal).toEqual(before.journal);
 });
}

test('Project console keeps one editable breakdown, history and supplier preview',async({page})=>{
 const card=await open(page,360,()=>{});
 const before=await read(page);
 await card.locator('#oc-tab-calculation').click();
 await card.getByRole('button',{name:'Сравнить с КП №4'}).click();
 await expect(card.locator('[data-oc-quote-history]')).toHaveJSProperty('open',true);
 const materials=card.locator('[data-calc-jump=materials]');
 await expect(materials).toContainText('370 ₽');
 await materials.click();
 const supply=card.locator('[data-console-open=supply]');
 await supply.click();
 const pdf=page.getByRole('dialog',{name:'Предпросмотр PDF'});
 await expect(pdf.getByLabel('Документ PDF')).toHaveValue('3');
 await page.goBack();
 await expect(supply).toBeFocused();
 await card.getByLabel('Разрешить корректировку затрат').check();
 const field=card.locator('[data-cc-field=materials-3-3]');
 await field.fill('200');
 await expect(materials).toContainText('390 ₽');
 await expect(supply).toBeDisabled();
 await expect(card.locator('[data-console-open=pricing]')).toBeDisabled();
 await card.locator('[data-calc-jump=labour]').click();
 await expect(card.locator('[data-cost-group=labour]')).toHaveJSProperty('open',true);
 await expect(card.locator('[data-calc-section][open]')).toHaveCount(1);
 await materials.click();
 await expect(field).toHaveValue('200');
 await card.getByText('Отменить правки',{exact:true}).click();
 await expect(materials).toContainText('370 ₽');
 expect(await read(page)).toEqual(before);
});

test('Project console returns to the same measurement and handles missing estimates',async({page})=>{
 const card=await open(page,320,o=>{
  for(const key of ['windowTypes','importedSillsV1','importedCostsV1','quoteVersionsV1','quoteDraftsV1'])delete o[key];
 });
 const before=await read(page);
 await card.locator('#oc-tab-calculation').click();
 await card.locator('[data-calc-section=measure]>summary').click();
 const add=card.locator('[data-console-open=addWindow]');
 await add.click();
 await expect(page.locator('dialog.ot-first-window[open]')).toHaveCount(1);
 await page.goBack();
 await expect(add).toBeFocused();
 const price=card.locator('[data-console-open=measurePrice]');
 await price.click();
 await expect(page.locator('dialog[data-planning-tab=pricing]')).toBeVisible();
 await expect(page.locator('.ot-margin-options')).toBeHidden();
 await page.goBack();
 await expect(price).toBeFocused();
 expect(await read(page)).toEqual(before);
});

test('Project console separates a child scenario from its parent and the journal',async({page})=>{
 const card=await open(page,375,(parent,db)=>{
  db.orders.push({id:'side',parent:parent.id,name:'Учебный подпроект',status:'В работе',
   importedCostsV1:[['Монтаж откосов','п.м.',4,100]],
   quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м.',4,180]],extended:[],fee:0,vat:0}});
  db.journal.push({id:'stage',orderId:parent.id,kind:'accrual',name:'Откосы',amount:100,qty:1,done:true});
 });
 const before=await read(page);
 await card.locator('#oc-management > summary').click();
 await card.locator('[data-pass-group=object] summary .oc-section-name').click();
 await card.locator('[data-oc-route="child:side"]').click();
 await expect(card.locator('#oc-title')).toHaveText('Учебный подпроект');
 await card.locator('#oc-tab-calculation').click();
 await expect(card.locator('[data-cc=revenue]')).toHaveText('720 ₽');
 await expect(card.locator('[data-console-open=supply]')).toHaveCount(0);
 await card.locator('[data-console-open=pricing]').click();
 const dialog=page.locator('dialog[data-planning-tab=pricing]');
 await dialog.locator('[data-margin-option="50"]').click();
 await expect(dialog.locator('[data-price-input=price]')).toHaveValue('800');
 await expect(dialog.locator('[data-price-input=metres]')).toHaveValue('200');
 await dialog.getByText('Сохранить расчёт',{exact:true}).click();
 await dialog.getByText('Закрыть',{exact:true}).click();
 await expect(card.locator('[data-console-open=pricing]')).toBeFocused();
 const after=await read(page);
 expect(after.orders[1].pricingScenarioV1.simple).toMatchObject({method:'margin',value:50});
 expect(after.orders[0]).toEqual(before.orders[0]);
 expect(after.orders[1].quoteDraftsV1).toEqual(before.orders[1].quoteDraftsV1);
 expect(after.journal).toEqual(before.journal);
 await card.getByRole('button',{name:'Сохранённая цена',exact:true}).click();
 await expect(card.locator('[data-saved-pricing]')).toBeVisible();
 await page.goBack();
 await expect(card.locator('#oc-title')).toHaveText('Учебный расчёт R04');
 await expect(card.locator('[data-oc-route="child:side"]')).toBeFocused();
 await card.locator('#oc-tab-calculation').click();
 await expect(card.locator('[data-cc=revenue]')).toHaveText(/2\s525 ₽/);
 await page.goForward();
 await expect(card.locator('#oc-title')).toHaveText('Учебный подпроект');
 await page.reload();
 await expect(card.locator('#oc-title')).toHaveText('Учебный подпроект');
 await page.goBack();
 await expect(card.locator('#oc-title')).toHaveText('Учебный расчёт R04');
 expect(await read(page)).toEqual(after);
});

test('Project console skips an obsolete pricing route on a closed project',async({page})=>{
 const card=await open(page,390,()=>{});
 await card.locator('#oc-tab-calculation').click();
 await card.locator('[data-console-open=pricing]').click();
 await expect(page.locator('dialog[data-planning-tab=pricing]')).toBeVisible();
 const snapshot=await read(page);
 snapshot.orders[0].status='Закрыто';
 await page.evaluate(data=>window.otStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(data)),snapshot);
 await page.reload();
 await expect(card.locator('#oc-status')).toHaveText('Закрыто');
 await card.locator('#oc-tab-calculation').click();
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 await expect(card.locator('[data-console-open]:not([data-console-open=supply])')).toHaveCount(0);
 await expect(card.locator('[data-cc-field]')).toHaveCount(0);
 expect(await read(page)).toEqual(snapshot);
});

test('Order console opens the same editable sections and work journal without mutation',async({page})=>{
 const card=await open(page,320,()=>{});
 const before=await read(page);
 const console=card.locator('#oc-console');
 await expect(console.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
 await expect(console.getByRole('button')).toHaveCount(0);
 await chooseCardView(page,'materials');
 await expect(console.getByRole('button')).toHaveText(['Калькулятор','Материалы','Ещё']);
 await expect(card.locator('[data-cost-group=materials]')).toHaveJSProperty('open',true);
 await expect(card.locator('[data-cc-field=materials-3-3]')).toBeVisible();
 await card.locator('#oc-tab-overview').click();
 await chooseCardView(page,'pricing');
 await expect(page.getByRole('dialog',{name:'Цена и маржинальность'})).toBeVisible();
 await page.goBack();
 await card.locator('#oc-console-progress').click();
 await expect(card.locator('#oc-progress')).toHaveJSProperty('open',true);
 await chooseCardView(page,'measure');
 await expect(card.locator('#oc-window-constructor')).toBeVisible();
 await chooseCardView(page,'transactions');
 await expect(page.locator('#az-app.az-inline')).toBeVisible();
 expect(await read(page)).toEqual(before);
 expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
});
for(const width of [320,390,430]){
 test('Mobile console shows four live plan values and switches in place at '+width,async({page})=>{
  const card=await open(page,width,()=>{}),before=await read(page);
  const plan=card.locator('#oc-profit'),nav=card.locator('#oc-console');
  await expect(plan.locator('.oc-metric small')).toHaveText(['Стоимость заказа','Плановая прибыль','Себестоимость','Маржа до налогов']);
  await expect(plan.locator('.oc-metric b')).toHaveText(['2 525,00 ₽','1 172,50 ₽','1 352,50 ₽','46,44 %']);
  await expect(nav.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await expect(nav.getByRole('tab',{selected:true})).toHaveText('Обзор');
  await expect(nav.getByRole('button')).toHaveCount(0);
  const checkTargets=async()=>expect(await nav.locator('button:visible').evaluateAll(buttons=>buttons.every(b=>
   b.getBoundingClientRect().height>=48&&b.scrollWidth<=b.clientWidth+1))).toBe(true);
  await checkTargets();
  expect(await card.evaluate(c=>c.querySelector('#oc-profit').getBoundingClientRect().bottom<=c.querySelector('#oc-console').getBoundingClientRect().top)).toBe(true);
  const choose=async name=>{
   const role=['Обзор','Расчёт','Ход работ','Финансы'].includes(name)?'tab':'button';
   const b=nav.getByRole(role,{name,exact:true});
   if(role==='button'&&await b.count()===0)await nav.locator('#oc-calc-more').click();
   await b.click();
   await expect(b).toHaveAttribute('aria-current','true');
   await expect(nav.locator('[aria-current=true]')).toHaveCount(1);
   expect(await card.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  };
  await choose('Расчёт');
  const more=nav.getByRole('button',{name:'Ещё',exact:true});
  await expect(nav.getByRole('button')).toHaveText(['Калькулятор','Закупки','Ещё']);
  await expect(nav.locator('[data-oc-tools=calculation] [data-view]')).toHaveCount(9);
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded','true');
  await expect(nav.getByRole('button')).toHaveCount(10);
  await checkTargets();
  await more.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded','false');
  await expect(more).toBeFocused();
  await expect(nav.getByRole('button',{name:'Транзакции',exact:true})).toBeHidden();
  await checkTargets();
  await choose('Замеры');
  await expect(card.locator('#oc-window-constructor')).toBeVisible();
  await choose('Материалы');
  const field=card.locator('[data-cc-field=materials-3-3]');
  await expect(field).toBeVisible();
  await expect(card.locator('[data-calc-section=quote]')).toBeHidden();
  await card.getByLabel('Разрешить корректировку затрат').check();
  await field.fill('200');
  await expect(plan.locator('#oc-plan-link b')).toHaveText('1 372,50 ₽');
  await expect(plan.locator('#oc-forecast-link b')).toHaveText('1 152,50 ₽');
  await nav.getByRole('tab',{name:'Финансы',exact:true}).click();
  await expect(card.locator('#oc-notice')).toBeVisible();
  await expect(nav.getByRole('tab',{selected:true})).toHaveText('Расчёт');
  await expect(nav.locator('[aria-current=true]')).toHaveText('Материалы');
  await expect(field).toHaveValue('200');
  await field.fill('');
  await expect(plan.locator('#oc-forecast-link b')).toHaveText('—');
  await card.getByRole('button',{name:'Отменить правки'}).click();
  await expect(plan.locator('#oc-plan-link b')).toHaveText('1 352,50 ₽');
  await choose('Закупки');
  await expect(card.locator('#oc-supply')).toContainText('Сэндвич учебный');
  await choose('Себестоимость');
  await expect(card.locator('[data-cost-group=labour]')).toBeVisible();
  await choose('КП');
  await expect(card.locator('[data-cc-field=quote-0-3]')).toBeVisible();
  await choose('Документы');
  await expect(card.locator('[data-calc-section=docs] [data-oc-route=docs]')).toBeVisible();
  await choose('Ход работ');
  await expect(card.locator('#oc-progress')).toHaveJSProperty('open',true);
  await expect(nav.getByRole('button')).toHaveCount(0);
  await choose('Финансы');
  await expect(nav.getByRole('button')).toHaveCount(2);
  await checkTargets();
  await choose('Аналитика');
  await expect(nav.getByRole('tab',{selected:true})).toHaveText('Финансы');
  await expect(card.locator('.cc-report')).toBeVisible();
  await choose('Финансы');
  await expect(card.locator('#oc-full')).toBeVisible();
  await choose('Транзакции');
  await expect(card.locator('#az-app.az-inline')).toBeVisible();
  await choose('Обзор');
  await expect(card.locator('#az-app')).toHaveCount(0);
  expect(await read(page)).toEqual(before);
 });
}

test('Console keeps the active section across PDF, cutting and reload without duplicating an order',async({page})=>{
 const card=await open(page,360,()=>{}),before=await read(page);
 const nav=card.locator('#oc-console');
 await chooseCardView(page,'supply');
 const supplier=card.locator('#oc-supply [data-console-open=supply]');
 await supplier.click();
 await expect(page.getByRole('dialog',{name:'Предпросмотр PDF'}).getByLabel('Документ PDF')).toHaveValue('3');
 await page.goBack();
 await expect(supplier).toBeFocused();
 await page.reload();
 await expect(supplier).toBeVisible();
 const cut=nav.getByText('Раскрой',{exact:true});
 await nav.locator('#oc-calc-more').click();
 await cut.click();
 await expect(page).toHaveURL(/order-calc-ui-r04\/cutting$/);
 await page.goBack();
 await expect(cut).toBeFocused();
 await expect(supplier).toBeVisible();
 await nav.getByRole('tab',{name:'Финансы',exact:true}).click();
 await page.reload();
 await expect(nav.getByRole('tab',{name:'Финансы',exact:true})).toHaveAttribute('aria-current','true');
 await expect(card.locator('#az-app')).toHaveCount(0);
 await nav.getByText('Транзакции',{exact:true}).click();
 await expect(card.locator('#az-app')).toBeVisible();
 expect(await read(page)).toEqual(before);
});

test('Console keeps unknown costs distinct from zero and marks losses without changing the saved quote',async({page})=>{
 const card=await open(page,320,o=>{
  o.quoteDraftsV1.simple=[['Учебные работы','шт.',1,1000]];
  o.quoteDraftsV1.fee=0;
 });
 const before=await read(page);
 const profit=card.locator('#oc-forecast-link b');
 await expect(profit).toHaveText('-100,00 ₽');
 await expect(profit).toHaveClass('oc-loss');
 await expect(card.locator('#oc-margin-link b')).toHaveText('-10,00 %');
 await chooseCardView(page,'quote');
 await card.locator('[data-cc-field=quote-0-3]').fill('1100');
 await expect(profit).toHaveText('0,00 ₽');
 await card.locator('[data-cc-field=quote-0-3]').fill('');
 await expect(profit).toHaveText('—');
 await expect(card.locator('#oc-margin-link b')).toHaveText('—');
 await card.getByRole('button',{name:'Отменить правки'}).click();
 await expect(profit).toHaveText('-100,00 ₽');
 expect(await read(page)).toEqual(before);
});

for(const width of [320,390,430]){
 test('Price impact follows unsaved costs, cancel and reload without applying to sales at '+width,async({page})=>{
  const card=await open(page,width,(o,db)=>{
   o.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:45,fee:10,vat:0,metres:15,openings:2}};
   db.journal.push({id:'preserved-stage',orderId:o.id,kind:'accrual',name:'Откосы',amount:100,qty:1,done:true});
  });
  const before=await read(page);
  await card.locator('#oc-tab-calculation').click();
  const launch=card.locator('[data-console-open=pricing]');
  const change=async()=>{
   await card.locator('[data-calc-jump=materials]').click();
   await card.getByLabel('Разрешить корректировку затрат').check();
   await card.locator('[data-cc-field=materials-3-3]').fill('280');
  };
  const impact=card.locator('[data-price-impact]');
  await expect(launch).toContainText('2 444,44 ₽');
  await change();
  await expect(impact).toContainText('Цель 45 % · 2 666,67 ₽ · +141,67 ₽ к КП №4');
  await expect(card.locator('.cc-actions')).toContainText('прибыль 1 072,50 ₽ · маржа 42,48 %');
  await expect(launch).toBeDisabled();
  await expect(card.locator('[data-cc=revenue]')).toHaveText('2 525 ₽');
  expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  expect(await read(page)).toEqual(before);
  await card.getByRole('button',{name:'Отменить правки',exact:true}).click();
  await expect(impact).toHaveCount(0);await expect(launch).toContainText('2 444,44 ₽');
  expect(await read(page)).toEqual(before);
  await change();
  const field=card.locator('[data-cc-field=materials-3-3]');
  await field.fill('');await expect(impact).toHaveCount(0);
  const save=card.getByRole('button',{name:'Сохранить изменения',exact:true});
  await expect(save).toBeDisabled();await field.fill('280');await save.click();
  const expected=structuredClone(before);expected.orders[0].importedCostsV1[3][3]=280;
  expect(await read(page)).toEqual(expected);
  await page.reload();await card.locator('#oc-tab-calculation').click();
  await expect(launch).toContainText('2 666,67 ₽');await launch.click();
  const dialog=page.locator('dialog[data-planning-tab=pricing]');
  await expect(dialog.locator('[data-price-input=price]')).toHaveValue('2666.67');
  await expect(dialog.locator('[data-price-input=margin]')).toHaveValue('45');
  await expect(dialog.locator('[data-price-input=metres]')).toHaveValue('177.78');
  await expect(dialog.locator('[data-price-input=openings]')).toHaveValue('1333.34');
  await dialog.getByText('Закрыть',{exact:true}).click();
  expect(await read(page)).toEqual(expected);
 });
}

test('Price editor refreshes a stale cost before accepting a new goal',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(o=>{
  window.priceFixture={order:o,writes:[]};
  window.OtOrderPlanningUI.open({
   load:()=>o,measure:()=>null,
   save:patch=>{window.priceFixture.writes.push(structuredClone(patch));Object.assign(o,patch);}
  },'pricing');
 },structuredClone(fixture.orders[0]));
 const dialog=page.locator('dialog[data-planning-tab=pricing]');
 await dialog.locator('[data-price-input=margin]').fill('45');
 const price=dialog.locator('[data-price-input=price]');
 await expect(price).toHaveValue('2444.44');
 await page.evaluate(()=>{window.priceFixture.order.importedCostsV1[3][3]=280;});
 const save=dialog.getByText('Сохранить расчёт',{exact:true});
 await save.click();
 await expect(dialog.getByRole('status').filter({hasText:'Затраты изменились.'})).toBeVisible();
 await expect(price).toHaveValue('2666.67');
 expect(await page.evaluate(()=>window.priceFixture.writes)).toEqual([]);
 await save.click();
 const writes=await page.evaluate(()=>window.priceFixture.writes);
 expect(writes).toHaveLength(1);
 expect(Object.keys(writes[0])).toEqual(['pricingScenarioV1']);
 expect(writes[0].pricingScenarioV1.simple).toMatchObject({method:'margin',value:45});
});

test('Target price distinguishes the working draft and the frozen quote',async({page})=>{
 const card=await open(page,320,o=>{
  o.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:45,fee:10,vat:0,metres:15,openings:2}};
  o.quoteDraftsV1.simple[0][3]=200;
 });
 const before=await read(page);
 await chooseCardView(page,'materials');
 await card.getByLabel('Разрешить корректировку затрат').check();
 await card.locator('[data-cc-field=materials-3-3]').fill('280');
 await expect(card.locator('[data-price-impact]')).toHaveText('Цель 45 % · 2 666,67 ₽ · -883,33 ₽ к черновику · +141,67 ₽ к КП №4');
 await card.getByRole('button',{name:'Отменить правки'}).click();
 expect(await read(page)).toEqual(before);
});
