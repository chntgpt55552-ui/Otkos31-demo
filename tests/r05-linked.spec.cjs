const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');

const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());

async function openCalculator(page,width,prepare){
 const initial=structuredClone(fixture),order=initial.orders[0];
 // Matching names and units need not imply matching purchase and sale quantities.
 Object.assign(order.quoteDraftsV1,{
  mode:'extended',
  extended:[['Сэндвич учебный','лист',2,350],['Монтаж белых откосов','п.м.',10.25,200]],
  categories:{extended:['material','work']}
 });
 prepare?.(order);
 initial.journal.push({id:'r05-existing-payment',kind:'payment',orderId:order.id,
  amount:400,account:'Наличные',date:'2026-12-17',done:true,paid:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.setViewportSize({width,height:800});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
 },initial);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const before=await snapshot(page);
 expect(before.journal).toHaveLength(1);
 expect(before.orders[0].quoteVersionsV1[0].total).toBe(2525);
 await chooseCardView(page,'calculator');
 const sheet=page.locator('#oc-sheet');
 const compact=await page.locator('#ot-order-card.r06').count();
 const button=name=>sheet.getByRole('button',{name:compact&&name==='Сохранить изменения'?'Сохранить черновик':name,exact:true});
 const tab=async name=>{
  const head=sheet.getByRole('group',{name:'Разделы калькулятора'}).getByRole('button',{name,exact:true});
  if(await head.getAttribute('aria-expanded')!=='true')await head.click();
  if(name!=='КП'){
    // Opening a disclosure changes the live matching set; never iterate its shifting nth() locators.
    const closed=sheet.locator('details.r05-entry:not([open])>summary:visible,details.r06-sale-disclosure:not([open])>summary:visible');
    const count=await closed.count();
    for(let i=0;i<count;i++)await closed.first().click();
    await expect(closed).toHaveCount(0);
   }
 };
 const cost=id=>sheet.locator('[data-r05-field="'+id+'"]');
 const sale=(i,c)=>sheet.locator('[data-cc-field="quote-'+i+'-'+c+'"]');
 // The compact card owns sale inputs only in КП. Detailed retains inline sales.
 const editSale=async(i,c,value)=>{
  if(compact){
   await tab('КП');
   const row=sheet.locator('[data-cc-sale-group]').nth(i).locator('.r06-sale-disclosure');
   if(await row.getAttribute('open')===null)await row.locator('summary').click();
  }
  await sale(i,c).fill(value);
 };
 const total=value=>expect(sheet.locator('[data-sale-metric=total]')).toHaveText(value);
 const fit=async()=>{
  expect(await page.locator('#ot-order-card').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  const fields=sheet.locator('input[data-r05-field]:visible,input[data-cc-field]:visible');
  expect(await fields.count()).toBeGreaterThan(0);
  expect(await fields.evaluateAll(nodes=>nodes.flatMap(f=>{
   const {left,right,width,height}=f.getBoundingClientRect();
   return width>=44&&(f.readOnly||height>=44)&&left>=-1&&right<=innerWidth+1?[]:
    [{field:f.dataset.r05Field||f.dataset.ccField,left,right,width,height}];
  }))).toEqual([]);
 };
 return {sheet,before,errors,button,tab,cost,sale,editSale,total,fit};
}

for(const width of [320,390]){
 test('R05 saves plan costs and sales together without changing measurements, approved KP or payments at '+width,async({page})=>{
  const {before,errors,sheet,button,tab,cost,sale,editSale,total,fit}=await openCalculator(page,width);
  const qty=cost('materials-3-2'),price=cost('materials-3-3'),wage=cost('labour-0-3');
  const save=button('Сохранить изменения'),cancel=button('Отменить правки');
  await tab('Материалы');
  await expect(sheet.locator('[data-cc-sale-group="materials"]').filter({has:page.locator('[data-r05-field="materials-3-3"]')})).toHaveCount(1);
  await expect(qty).toBeEditable();
  await expect(price).toBeEditable();
  await expect(qty).toHaveValue('1');
  await expect(price).toHaveValue('180');
  await fit();
  await qty.fill('3');
  await price.fill('200,25');
  await expect(sale(0,2)).toHaveValue('2');
  await expect(sale(0,3)).toHaveValue('350');
  await total('2 750,00 ₽');
  await editSale(0,3,'375,5');
  await expect(price).toHaveValue('200,25');
  await tab('Монтаж');
  await expect(sheet.locator('[data-cc-sale-group="labour"]').filter({has:page.locator('[data-r05-field="labour-0-3"]')})).toHaveCount(1);
  await expect(wage).toBeEditable();
  await expect(wage).toHaveValue('40');
  await wage.fill('50');
  await expect(sale(1,3)).toHaveValue('200');
  await editSale(1,3,'210');
  await expect(wage).toHaveValue('50');
  await fit();
  await tab('КП');
  await expect(sheet.locator('[data-r05-field]:visible')).toHaveCount(0);
  await expect(sheet.locator('[data-sale-metric=approved]')).toHaveText('2 525,00 ₽');
  await total('2 903,50 ₽');
  await fit();
  expect(await snapshot(page)).toEqual(before);
  await save.click();

  const expected=structuredClone(before),o=expected.orders[0];
  o.importedCostsV1[3][2]=3;
  o.importedCostsV1[3][3]=200.25;
  o.importedCostsV1[0][3]=50;
  o.quoteDraftsV1.extended[0][3]=375.5;
  o.quoteDraftsV1.extended[1][3]=210;
  expect(await snapshot(page)).toEqual(expected);
  await page.reload();
  await tab('Монтаж');
  await expect(wage).toHaveValue('50');
  await expect(sale(1,3)).toHaveValue('210');
  await wage.fill('55');
  await tab('Материалы');
  await expect(qty).toHaveValue('3');
  await expect(price).toHaveValue('200,25');
  await expect(sale(0,3)).toHaveValue('375,5');
  await qty.fill('7');
  await price.fill('-1');
  await expect(save).toBeDisabled();
  await cancel.click();
  await tab('Материалы');
  await expect(price).toHaveValue('200,25');
  await expect(qty).toHaveValue('3');
  await tab('Монтаж');
  await expect(wage).toHaveValue('50');
  await total('2 903,50 ₽');
  expect(await snapshot(page)).toEqual(expected);
  expect(errors).toEqual([]);
 });

 test('R05 switches independent KP drafts, cancels and saves exactly the edited rows at '+width,async({page})=>{
  const {before,errors,button,tab,sale,editSale,total,fit}=await openCalculator(page,width);
  await tab('КП');
  const simple=button('Простое'),extended=button('Расширенное');
  // An invalid edit must remain visible until it is fixed or cancelled.
  await editSale(0,3,'-1');
  await simple.click();
  await expect(extended).toHaveAttribute('aria-pressed','true');
  await expect(sale(0,3)).toHaveValue('-1');
  await expect(button('Сохранить изменения')).toBeDisabled();
  await editSale(0,3,'400');
  await total('2 850,00 ₽');
  await simple.click();
  await total('2 525,00 ₽');
  await expect(sale(0,2)).toHaveValue('10,25');
  await editSale(0,3,'200');
  await total('3 550,00 ₽');
  await fit();
  await extended.click();
  await expect(sale(0,3)).toHaveValue('400');
  await total('2 850,00 ₽');
  expect(await snapshot(page)).toEqual(before);
  await button('Отменить правки').click();
  await tab('КП');
  await total('2 750,00 ₽');
  await simple.click();
  await expect(sale(0,3)).toHaveValue('100');
  await editSale(0,3,'110');
  await extended.click();
  await expect(sale(0,3)).toHaveValue('350');
  await editSale(0,2,'4');
  await simple.click();
  await total('2 627,50 ₽');
  await button('Сохранить изменения').click();
  const expected=structuredClone(before),draft=expected.orders[0].quoteDraftsV1;
  draft.mode='simple';
  draft.simple[0][3]=110;
  draft.extended[0][2]=4;
  expect(await snapshot(page)).toEqual(expected);
  await page.reload();
  await tab('КП');
  await total('2 627,50 ₽');
  await extended.click();
  await total('3 450,00 ₽');
  await expect(sale(0,2)).toHaveValue('4');
  expect(await snapshot(page)).toEqual(expected);
  expect(errors).toEqual([]);
 });
}

test('R05 ambiguous costs and sales stay separate and keep their original row indexes',async({page})=>{
 const {sheet,errors,tab,before,button,cost,sale,editSale}=await openCalculator(page,320,order=>{
  order.importedCostsV1.push(['Сэндвич учебный','лист',4,92]);
  order.quoteDraftsV1.extended.push(['Монтаж белых откосов','п.м.',3,90]);
  order.quoteDraftsV1.categories.extended.push('work');
 });
 await tab('Материалы');
 await expect(sheet.locator('[data-cc-sale-group] [data-r05-field]')).toHaveCount(0);
 await cost('materials-8-2').fill('6');
 await expect(cost('materials-3-2')).toHaveValue('1');
 await expect(sale(0,2)).toHaveValue('2');
 await tab('Монтаж');
 await editSale(2,3,'95');
 await expect(sale(1,3)).toHaveValue('200');
 await expect(cost('labour-0-3')).toHaveValue('40');
 await button('Сохранить изменения').click();
 const expected=structuredClone(before);
 expected.orders[0].importedCostsV1[8][2]=6;
 expected.orders[0].quoteDraftsV1.extended[2][3]=95;
 expect(await snapshot(page)).toEqual(expected);
 expect(errors).toEqual([]);
});

test('R05 links equal quantities only by explicit selection and never changes the approved proposal',async({page})=>{
 const {sheet,tab,sale,editSale,cost,before,button,errors}=await openCalculator(page,320,o=>{o.quoteDraftsV1.extended[0][2]=1;});
 await tab('Материалы');
 const link=sheet.getByRole('checkbox',{name:'Одинаковый объём в плане и КП'});
 await expect(link).not.toBeChecked();
 const plan=cost('materials-3-2');
 await plan.fill('2');
 await expect(sale(0,2)).toHaveValue('1');
 await link.check();
 await expect(sale(0,2)).toHaveValue('2');
 await editSale(0,2,'3');
 await tab('Материалы');
 await expect(plan).toHaveValue('3');
 await plan.fill('4');
 await expect(sale(0,2)).toHaveValue('4');
 await link.uncheck();
 await plan.fill('5');
 await expect(sale(0,2)).toHaveValue('4');
 await button('Сохранить изменения').click();
 const saved=await snapshot(page);
 expect(saved.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(saved.orders[0].quoteDraftsV1.extended[0][2]).toBe(4);
 expect(saved.orders[0].importedCostsV1[3][2]).toBe(5);
 expect(saved.journal).toEqual(before.journal);
 expect(errors).toEqual([]);
});

for(const width of [320,390])test('R06: compact sections and four-field rows open without changing the order at '+width,async({page})=>{
 const {sheet,before,errors}=await openCalculator(page,width);
 const heads=sheet.locator('[data-r06-section]');
 await expect(heads).toHaveCount(4);
 await expect(sheet.locator('[data-r06-section][aria-expanded=true]')).toHaveCount(0);
 await expect(sheet.locator('input[data-r05-field]:visible,input[data-cc-field]:visible')).toHaveCount(0);
 const materials=sheet.locator('[data-r06-section=materials]');
 await materials.click();
 await expect(materials).toHaveAttribute('aria-expanded','true');
 const rows=sheet.locator('details.r05-entry>summary:visible');
 expect(await rows.count()).toBeGreaterThan(0);
 await expect(rows.first().locator(':scope > *')).toHaveCount(4);
 await expect(sheet.locator('.r06-column-head[data-r05-part=materials]')).toBeVisible();
 await expect(sheet.locator('input[data-r05-field]:visible')).toHaveCount(0);
 await rows.first().click();
 expect(await sheet.locator('input[data-r05-field]:visible').count()).toBeGreaterThan(0);
 await rows.first().click();
 await expect(sheet.locator('input[data-r05-field]:visible')).toHaveCount(0);
 await materials.click();await expect(rows).toHaveCount(0);
 await sheet.locator('[data-r06-section=labour]').click();
 expect(await rows.count()).toBeGreaterThan(0);
 await sheet.locator('[data-r06-section=quote]').click();
 await expect(sheet.locator('input[data-r05-field]:visible')).toHaveCount(0);
 await sheet.locator('[data-r06-section=pricing]').click();
 await expect(sheet.locator('.cc-price-launch')).toBeVisible();
 expect(await page.locator('#ot-order-card').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await snapshot(page)).toEqual(before);
 expect(errors).toEqual([]);
});
