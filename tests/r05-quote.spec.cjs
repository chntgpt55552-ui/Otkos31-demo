const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');

const key='otkos31_orders_alzex_one_journal_v1';
const db=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function setup(page,draft,width=390){
 const initial=structuredClone(fixture);
 const o=initial.orders[0];
 Object.assign(o.quoteDraftsV1,draft);
 await page.setViewportSize({width,height:780});
 await page.addInitScript(([k,source])=>{
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(source));
 },[key,initial]);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const before=await db(page);
 await chooseCardView(page,'calculator');
 const sheet=page.locator('#oc-sheet');
 const tab=name=>sheet.getByRole('group',{name:'Разделы калькулятора'}).getByRole('button',{name,exact:true});
 const compact=await page.locator('#ot-order-card.r06').count();
 const action=name=>sheet.getByRole('button',{name:compact&&name==='Сохранить изменения'?'Сохранить черновик':name,exact:true});
 const terms=sheet.locator('.r05-quote-terms');
 const amount=terms.getByRole('textbox',{name:'Предоплата',exact:true});
 await tab('КП').click();
 return {before,sheet,tab,action,terms,amount};
}

test('R05 payment condition is an exact commercial percentage, never a journal operation',async({page})=>{
 const instructions='Расчёт переводом на счёт.';
 const {before,sheet,tab,action,terms,amount}=await setup(page,{
  simple:[['Белые откосы','п.м.',10,1000.5]],customerPaymentTermsV1:instructions
 },320);
 await expect(amount).toHaveValue('');
 await amount.fill('4,1');
 await expect(terms).toContainText('410,21 ₽');
 await expect(terms).toContainText(/9\s*594,79 ₽/);
 await expect(action('Сохранить изменения')).toBeEnabled();
 await expect(terms).toContainText(instructions);
 expect(await page.locator('#ot-order-card').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await tab('Монтаж').click();await expect(terms).toBeHidden();
 await tab('КП').click();await expect(amount).toHaveValue('4,1');
 await action('₽').click();await expect(amount).toHaveValue('410,21');
 await amount.fill('10005,01');await expect(action('Сохранить изменения')).toBeDisabled();
 await amount.fill('1000,001');await expect(action('Сохранить изменения')).toBeDisabled();
 await amount.fill('5000');await expect(action('Сохранить изменения')).toBeEnabled();
 const closed=sheet.locator('.r06-sale-disclosure:not([open])>summary:visible');
 if(await closed.count())await closed.first().click();
 await sheet.locator('[data-cc-field="quote-0-3"]').fill('100');
 await expect(action('Сохранить изменения')).toBeDisabled();
 await action('Отменить правки').click();
 await expect(amount).toHaveValue('');expect(await db(page)).toEqual(before);
 await amount.fill('100,001');await expect(action('Сохранить изменения')).toBeDisabled();
 await amount.fill('4,1');await action('Сохранить изменения').click();
 const expected=structuredClone(before);
 expected.orders[0].quoteDraftsV1.customerPaymentTermsV1=instructions+'\nПредоплата по КП — 4,1 %.';
 expect(await db(page)).toEqual(expected);
 await page.reload();await tab('КП').click();
 await expect(amount).toHaveValue('4,1');
 if(await closed.count())await closed.first().click();
 await sheet.locator('[data-cc-field="quote-0-3"]').fill('2000');
 await expect(terms).toContainText('820 ₽');
 await action('КП для клиента').click();
 const preview=page.getByRole('dialog',{name:'КП для клиента'});
 await expect(preview).toContainText('Предоплата по КП — 4,1 %.');
 await expect(preview).not.toContainText(/закупк|себестоим|прибыл|комиссия|зарплат/i);
 await preview.getByRole('button',{name:'Закрыть'}).click();
 await action('Отменить правки').click();
 await amount.fill('');await action('Сохранить изменения').click();
 expect(await db(page)).toEqual(before);
});

test('R05 linked simple presentation is read-only and preserves existing handwritten payment terms',async({page})=>{
 const rows=[['Монтаж','п.м.',10,500],['Пена по КП','балл.',5,650]];
 const roles=['slopes:metres','slopes'];
 const text='Аванс после согласования заявки.\nОстаток после приёмки.';
 const {before,action,terms,amount}=await setup(page,{
  mode:'extended',simple:[],extended:rows,customerPaymentTermsV1:text,
  customerFormV1:rows.map(([name,unit],i)=>({name,unit,role:roles[i]}))
 });
 await expect(terms).toContainText('Аванс после согласования заявки');
 await expect(amount).toBeHidden();
 await action('Простое').click();
 const dialog=page.getByRole('dialog',{name:'Простое КП из сметы'});
 await expect(dialog).toContainText('Откосы под ключ');
 await expect(dialog).toContainText(/8\s*250,00 ₽/);
 await expect(dialog).toContainText('Аванс после согласования заявки');
 await expect(dialog).not.toContainText('Пена по КП');
 await expect(dialog).not.toContainText(/себестоим|прибыл|комиссия|зарплат/i);
 const [download]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'Скачать PDF'}).click()]);
 expect(download.suggestedFilename()).toMatch(/^Простое КП.*\.pdf$/u);
 expect(await download.failure()).toBeNull();
 await dialog.getByRole('button',{name:'Закрыть'}).click();
 await expect(action('Расширенное')).toHaveAttribute('aria-pressed','true');
 expect(await db(page)).toEqual(before);
});

test('R05 switching quote form keeps all rows above payment terms',async({page})=>{
 const {sheet,action,terms,before}=await setup(page,{
  extended:[['Материалы','шт.',2,2200],['Установка','м',8,300]]
 },320);
 for(const [title,count] of [['Расширенное',2],['Простое',3]]){
  await action(title).click();
  await expect(sheet.locator('[data-cc-sale-group]')).toHaveCount(count);
  await expect(terms).toBeVisible();
  await expect(sheet.locator('.r05-quote-terms ~ [data-cc-sale-group]')).toHaveCount(0);
 }
 expect(await db(page)).toEqual(before);
});

test('R05 browser Back, Escape and Close dismiss only the customer quote before the card',async({page})=>{
 const {action,amount,before}=await setup(page,{},360);
 const preview=page.getByRole('dialog',{name:'КП для клиента'});
 const card=page.locator('#ot-order-card');
 for(const method of ['Back','Escape','Close','Back with draft']){
  if(method==='Back with draft')await amount.fill('15');
  await action('КП для клиента').click();
  await expect(preview).toBeVisible();
  if(method==='Escape')await page.keyboard.press('Escape');
  else if(method==='Close')await preview.getByRole('button',{name:'Закрыть'}).click();
  else await page.goBack();
  await expect(preview).toBeHidden();
  await expect(amount).toBeVisible();
  await expect(card.locator('#oc-notice')).toBeHidden();
 }
 await expect(amount).toHaveValue('15');
 await page.goBack();
 await expect(card.locator('#oc-notice')).toBeVisible();
 await expect(amount).toHaveValue('15');
 await action('Отменить правки').click();
 await page.goBack();
 await expect(card).toBeHidden();
 expect(await db(page)).toEqual(before);
});
