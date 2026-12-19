'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,width,edit){
 const db=structuredClone(fixture);
 edit(db.orders[0]);
 await page.setViewportSize({width,height:780});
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
 async function editor(){
  await sheet.locator('[data-quote-actions]>summary').click();
  await sheet.getByRole('button',{name:'Состав, условия и версии КП',exact:true}).click();
  return page.locator('dialog.r06-quote-dialog[open]');
 }
 return {before,sheet,editor};
}
for(const width of [320,430])test('Cut materials enter one quote once, keeping manual quantities and sale prices at '+width,async({page})=>{
 const {before,editor}=await open(page,width,o=>{
  delete o.importedCostsV1;
  o.normCostOverridesV1={changes:{'material:foam':{qty:0},'material:bags':{qty:50,price:9}}};
 });
 const d=await editor();
 const click=name=>d.getByRole('button',{name,exact:true}).click();
 const add=async()=>{
  const more=d.getByText('Раскрой, транспорт и доплаты',{exact:true});
  if(!await more.evaluate(n=>n.parentElement.open))await more.click();
  await click('Добавить материалы из выбранного раскроя');
 };
 await click('Расширенное КП');
 await page.getByRole('button',{name:'Начать с пустого КП'}).click();
 await add();
 const rows=d.locator('[data-quote-draft] > details.q-sale');
 await expect(rows).toHaveCount(5);
 const bags=rows.filter({hasText:'Мешки'});
 await expect(bags.locator('.q-grid>*')).toHaveText(['Мешки','50 шт.','17','850']);
 await bags.locator('summary').click();
 await bags.getByLabel('Цена, ₽',{exact:true}).fill('21,50');
 await bags.getByLabel('Количество',{exact:true}).fill('40');
 await add();await expect(rows).toHaveCount(5);
 const message=d.locator(':scope > [role=status]');
 await expect(message).toContainText('уже есть в КП');
 await expect(message).toBeInViewport();
 const save=d.getByRole('button',{name:'Сохранить черновик',exact:true});
 await save.scrollIntoViewIfNeeded();
 const rect=await save.boundingBox();
 expect(rect.y+rect.height).toBeLessThanOrEqual((await message.boundingBox()).y+1);
 await expect(bags.locator('.q-grid strong')).toHaveText('860');
 await rows.first().locator('summary').click();
 await rows.first().getByRole('button',{name:'Убрать строку'}).click();
 await expect(rows).toHaveCount(4);await add();await expect(rows).toHaveCount(5);
 expect(await read(page)).toEqual(before);
 await click('Сохранить черновик');
 const after=await read(page),draft=after.orders[0].quoteDraftsV1;
 expect(draft.extended).toHaveLength(5);
 expect(draft.extended).toContainEqual(['Мешки','шт.',40,21.5]);
 expect(draft.categories.extended).toEqual(Array(5).fill('material'));
 expect(draft.simple).toEqual(before.orders[0].quoteDraftsV1.simple);
 expect(after.orders[0].normCostOverridesV1).toEqual(before.orders[0].normCostOverridesV1);
 expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(after.journal).toEqual(before.journal);
 await page.reload();expect(await read(page)).toEqual(after);
});
for(const mode of ['simple','extended'])test('Saved '+mode+' discount remains visible without creating a gross draft',async({page})=>{
 const {before,editor,sheet}=await open(page,360,o=>{
  delete o.quoteDraftsV1;
  Object.assign(o.quoteVersionsV1[0],{mode,discount:525,total:2000,customerPaymentTermsV1:'Предоплата по КП — 50 %.'});
 });
 await expect(sheet.locator('[data-r06-section=quote]')).toContainText('2 000 ₽');
 const discount=sheet.getByText('Скидка по КП №4',{exact:true});
 await expect(discount).toBeVisible();
 await expect(sheet.getByText('−525 ₽',{exact:true})).toBeVisible();
 await expect(sheet.getByRole('button',{name:'Новая редакция КП'})).toBeVisible();
 await expect(sheet.locator('.r05-q-balance strong')).toHaveText(['1 000 ₽','1 000 ₽']);
 await sheet.getByRole('button',{name:'КП для клиента',exact:true}).click();
 const client=page.getByRole('dialog',{name:'КП для клиента'});
 await expect(client).toContainText('Учебный расчёт R04 · версия 4');
 await expect(client).toContainText('Скидка: 525,00 ₽');
 await expect(client).toContainText('Итого: 2 000,00 ₽');
 await client.getByText('Закрыть').click();
 const d=await editor();
 await expect(d.locator('[data-quote-state]')).toContainText('2 000');
 await expect(d.locator('[data-quote-draft] > details.q-sale')).toHaveCount(0);
 await expect(d).toContainText('Скидка');
 await d.getByRole('button',{name:'Скопировать позиции без скидки'}).click();
 await expect(d.locator('[data-quote-draft] > details.q-sale')).toHaveCount(3);
 await expect(d.locator('[data-quote-state]')).toContainText('2 525');
 expect(await read(page)).toEqual(before);
});

for(const width of [320,360,390,430])test('Quote words fit both grids and long codes stay inside their column at '+width,async({page})=>{
 const code='ОТКОС'+'1234567890'.repeat(4);
 const {sheet,editor,before}=await open(page,width,o=>{
  const draft=o.quoteDraftsV1;
  draft.simple.push([code,'шт.',2,30]);
  draft.extended=structuredClone(draft.simple);
 });
 async function check(grid,rows){
  await expect(rows).toHaveCount(4);
  const x=await grid.locator(':scope > *').evaluateAll(cells=>cells.map(c=>c.getBoundingClientRect().left));
  expect(x).toHaveLength(4);
  // Default Cyrillic metrics depend on the Android/Linux font set. Check
  // both the native family and a wider fallback without changing the text.
  for(const family of [null,'DejaVu Sans, system-ui']){
   const style=family?await page.addStyleTag({content:'.r06-sale-disclosure .r06-name, .q-sale .q-grid>:first-child{font-family:'+family+'!important}'}):null;
   const issues=await rows.evaluateAll((heads,x)=>{
    const errors=[];
    for(const head of heads){
     Array.from(head.children).forEach((cell,j)=>{
      if(Math.abs(cell.getBoundingClientRect().left-x[j])>1 || cell.scrollWidth>cell.clientWidth+1)errors.push(cell.textContent);
     });
     const label=head.firstElementChild;
     const text=label.lastChild;
     if(text.textContent.startsWith('Ламинированные')){
      const word=document.createRange();word.setStart(text,0);word.setEnd(text,'Ламинированные'.length);
      if(word.getClientRects().length!==1)errors.push(['broken word',getComputedStyle(label).fontFamily,label.clientWidth]);
     }
    }
    return errors;
   },x);
   if(style)await style.evaluate(el=>el.remove());
   expect(issues,family||'native').toEqual([]);
  }
  await expect(rows.nth(1)).toContainText('Ламинированные откосы');
  await expect(rows.last()).toContainText(code);
 }
 for(const name of ['Простое','Расширенное']){
  await sheet.getByRole('button',{name,exact:true}).click();
  await check(sheet.locator('.r06-quote-head:visible'),sheet.locator('.r06-sale-disclosure>summary:visible'));
 }
 // Switching forms is an unsaved change. Discard it before opening the full editor.
 await sheet.getByRole('button',{name:'Отменить правки',exact:true}).click();
 const d=await editor();
 for(const name of ['Расширенное КП','Простое КП']){
  await d.getByRole('button',{name,exact:true}).click();
  await check(d.locator('[data-quote-draft]>div.q-grid'),d.locator('.q-sale>summary.q-grid'));
  expect(await d.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 }
 expect(await read(page)).toEqual(before);
});
