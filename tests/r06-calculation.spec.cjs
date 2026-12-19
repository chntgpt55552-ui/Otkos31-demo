const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page,width,setup=()=>{}){
 const data=structuredClone(fixture);
 setup(data.orders[0],data);
 await page.setViewportSize({width,height:780});
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(db));
 },data);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#ot-order-card'),sheet=card.locator('#oc-sheet');
 const part=key=>sheet.locator('[data-r06-section='+key+']');
 const show=async key=>{
  if(await part(key).getAttribute('aria-expanded')!=='true')await part(key).click();
  await expect(sheet.locator('[data-r06-section][aria-expanded=true]')).toHaveCount(1);
  expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
 };
 const save=sheet.getByRole('button',{name:'Сохранить черновик',exact:true});
 const price=sheet.locator('.r06-price-panel');
 const rate=price.getByLabel('Комиссия, %'),goal=price.getByLabel('Целевая маржа, %');
 return {card,sheet,part,show,save,price,rate,goal,before:await read(page)};
}

for(const width of [320,360,390,430]){
 test('R06 one set of cost rows, one commercial editor and one save at '+width,async({page})=>{
  const {card,sheet,part,show,save,before}=await start(page,width);
  await card.locator('[data-r06-go=materials]').click();
  await expect(sheet.locator('.r05-heading:visible')).toHaveCount(4);
  await show('labour');
  await expect(sheet.locator('.r05-heading:visible')).toHaveCount(3);
  await expect(sheet.locator('[data-cc-sale-group]:visible')).toHaveCount(0);
  await expect(part('labour')).toContainText('580 ₽');
  await show('quote');
  await expect(sheet.locator('.r06-quote-head')).toBeVisible();
  await expect(sheet.locator('.r05-heading:visible')).toHaveCount(3);
  await expect(sheet.locator('.r06-sale-disclosure:visible')).toHaveCount(3);
  await expect(sheet.locator('[data-cc-field]:visible')).toHaveCount(0);
  await expect(sheet.locator('.cc-sale-preview')).toBeHidden();
  const first=sheet.locator('.r06-sale-disclosure').first();
  const input=sheet.locator('[data-cc-field=quote-0-3]');
  await first.locator('summary').click();
  await input.fill('120');
  await expect(first.locator('.r06-amount')).toHaveText('1 230 ₽');
  await expect(part('quote')).toContainText('2 730 ₽');
  await expect(save).toHaveCount(1);
  await first.locator('summary').click();await expect(input).toBeHidden();
  await show('labour');await expect(part('labour')).toContainText('580 ₽');
  await show('quote');await first.locator('summary').click();
  await expect(input).toHaveValue('120');
  expect(await read(page)).toEqual(before);
  await save.click();
  const expected=structuredClone(before);expected.orders[0].quoteDraftsV1.simple[0][3]=120;
  expect(await read(page)).toEqual(expected);
 });
}
test('R06 margin scenario shares the live cost and preserves the approved quote and journal',async({page})=>{
 const {card,sheet,show,save,price,rate,goal,before}=await start(page,320);
 await card.locator('[data-r06-go=calculator]').click();
 await show('pricing');
 await expect(rate).toHaveValue('10');await expect(goal).toHaveValue('');
 await expect(price).toContainText('1 100 ₽');
 await expect(price).toContainText('252,50 ₽');
 await goal.fill('90');
 await expect(save).toBeDisabled();await expect(price).toContainText('меньше 100%');
 await goal.fill('45');
 await expect(price).toContainText('2 444,44 ₽');
 await rate.fill('5,0');await expect(price).toContainText('2 200 ₽');
 await show('materials');
 await sheet.locator('.r05-entry>summary:visible').first().click();
 await sheet.locator('[data-r05-field=materials-3-3]').fill('200');
 await show('pricing');
 await expect(price).toContainText('2 240 ₽');
 await card.getByRole('tab',{name:'Обзор'}).click();
 await expect(card.locator('#oc-notice')).toBeVisible();
 expect(await read(page)).toEqual(before);
 await save.click();
 const expected=structuredClone(before),o=expected.orders[0];
 o.importedCostsV1[3][3]=200;
 o.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:45,fee:5,vat:0,metres:null,openings:null}};
 expect(await read(page)).toEqual(expected);
 await page.reload();await show('pricing');await expect(goal).toHaveValue('45');
 await expect(rate).toHaveValue('5');await expect(price).toContainText('2 240 ₽');
 await goal.fill('49');await sheet.getByRole('button',{name:'Отменить правки'}).click();
 await expect(goal).toHaveValue('45');expect(await read(page)).toEqual(expected);
});
test('R06 VAT and split fees use the existing pricing engine, with no second deduction',async({page})=>{
 const {card,show,save,price,rate,goal,before}=await start(page,390,o=>{
  o.quoteDraftsV1.vat=20;o.quoteDraftsV1.commissionRowsV1=[{name:'Банк',rate:4},{name:'Посредник',rate:6}];
 });
 await card.locator('[data-r06-go=calculator]').click();await show('pricing');
 await expect(rate).not.toBeEditable();await expect(price).toContainText('НДС');
 await goal.fill('40');await expect(price).toContainText('3 300 ₽');
 await save.click();
 const after=await read(page),{pricingScenarioV1}=after.orders[0];
 expect(pricingScenarioV1.simple.commissionRowsV1).toEqual(before.orders[0].quoteDraftsV1.commissionRowsV1);
 delete after.orders[0].pricingScenarioV1;
 expect(after).toEqual(before);
});
test('R06 does not turn a fixed-price scenario into a margin on opening and closing',async({page})=>{
 const {card,show,price,goal,before}=await start(page,360,o=>{
  o.pricingScenarioV1={activeMode:'simple',simple:{method:'manual',value:2500,fee:5,vat:0}};
 });
 await card.locator('[data-r06-go=calculator]').click();await show('pricing');
 await expect(goal).toBeHidden();await expect(price).toContainText('2 500 ₽');
 await card.locator('#oc-tab-overview').click();expect(await read(page)).toEqual(before);
});
test('R06 measurement totals for the four rectangular types in the 23-opening sketch',async({page})=>{
 const {card,before}=await start(page,360,o=>{
  o.windowTypes=[[1420,1200,210,13],[1420,2200,210,1],[1450,2200,450,1],[1420,1210,450,8]].map(([height,width,depth,count],i)=>({
   id:'type-'+i,name:'Тип '+(i+1),count,width,height,depth,geometry:'rectangle',mode:'simple',
   parts:[{side:'Левая',length:height,depth},{side:'Правая',length:height,depth},{side:'Верхняя',length:width,depth}]
  }));
  delete o.importedSillsV1;delete o.importedCostsV1;
 });
 await expect(card.locator('#r06-measure')).toHaveText('23 окна · 95,06 п.м.');
 await card.locator('#r06-windows>summary').click();
 await expect(card.locator('#oc-volume')).toContainText('95,06 п.м.');
 expect(await read(page)).toEqual(before);
});

test('R06 saved and live price appear once, including inline feedback',async({page})=>{
 const {card,sheet,show,goal,save,before}=await start(page,360,o=>{
  o.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:45,fee:10,vat:0}};
 });
 await card.locator('[data-r06-go=calculator]').click();await show('pricing');
 const once=async text=>expect((await sheet.innerText()).replace(/\s/g,' ').split(text)).toHaveLength(2);
 await once('2 444,44 ₽');
 await expect(sheet.getByRole('button',{name:'Расширенный подбор цены',exact:true})).toBeVisible();
 await goal.fill('90');await once('меньше 100%');await expect(save).toBeDisabled();
 await goal.fill('40');await once('2 200 ₽');await expect(save).toBeEnabled();
 await expect(sheet.locator('[data-price-echo]')).toBeHidden();
 await show('materials');await expect(sheet.locator('[data-price-echo]')).toBeVisible();
 await show('pricing');await once('2 200 ₽');
 expect(await read(page)).toEqual(before);
});

for(const [failure,message] of [['conflict','База изменилась в другой вкладке'],['quota','Память заполнена']]){
 test('R06 pricing shows save failures without discarding the draft — '+failure,async({page})=>{
  const {card,sheet,show,goal,save,before}=await start(page,360);
  await card.locator('[data-r06-go=calculator]').click();await show('pricing');
  await goal.fill('45');
  const key='otkos31_orders_alzex_one_journal_v1';
  await page.evaluate(([failure,key])=>{
   if(failure==='conflict'){
    const other=JSON.parse(localStorage.getItem(key));
    other.orders[0].name='Сохранено в соседней вкладке';
    localStorage.setItem(key,JSON.stringify(other));
   }else{
    Storage.prototype.setItem=()=>{throw new DOMException('Память заполнена','QuotaExceededError');};
   }
  },[failure,key]);
  const stored=()=>page.evaluate(k=>localStorage.getItem(k),key);
  const old=await stored();
  await save.click();
  const feedback=sheet.locator('.cc-actions .cc-note');
  await expect(feedback).toBeVisible();
  await expect(feedback).toContainText(message);
  await expect(goal).toHaveValue('45');
  expect(await stored()).toEqual(old);
  expect(await read(page)).toEqual(before);
 });
}

test('R06 labels differing VAT rates for the actual quote and independent recommendation',async({page})=>{
 const {card,show,price,goal,before}=await start(page,320,o=>{
  o.quoteDraftsV1.vat=20;
  o.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:45,fee:10,vat:0}};
 });
 await card.locator('[data-r06-go=calculator]').click();await show('pricing');
 await expect(price).toContainText('НДС в КП 20 %, в подборе 0 %');
 await expect(price).toContainText('420,83 ₽');
 await expect(price).toContainText('2 444,44 ₽');
 await goal.fill('40');
 await expect(price).toContainText('НДС в КП 20 %, в подборе 0 %');
 await expect(price).toContainText('2 200 ₽');
 expect(await read(page)).toEqual(before);
});
