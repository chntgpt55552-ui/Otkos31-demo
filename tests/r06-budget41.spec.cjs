'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({isMobile:true,hasTouch:true});

async function start(page,width,customize){
 const db=structuredClone(fixture);
 customize?.(db.orders[0],db);
 await page.setViewportSize({width,height:720});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 const card=page.locator('#ot-order-card'),sheet=card.locator('#oc-sheet');
 await card.locator('[data-r06-go=calculator]').first().tap();
 return {before,card,sheet,value:key=>sheet.locator('[data-budget="'+key+'"] strong')};
}
for(const width of [320,360,390,430])test('R06 plan includes delivery and keeps confirmed profit separate after a sale edit at '+width,async({page})=>{
 const {card,before,sheet,value}=await start(page,width);
 const section=name=>sheet.locator('[data-r06-section="'+name+'"]');
 await expect(section('materials')).toContainText('370 ₽');
 await expect(section('labour')).toContainText('580 ₽');
 for(const [key,text] of Object.entries({transport:'150 ₽',cost:'1 100 ₽',fee:'252,50 ₽',profit:'1 172,50 ₽'})){
  await expect(value(key)).toHaveText(text);
  await expect(value(key)).toBeVisible();
 }
 await expect(sheet.locator('[data-draft-delta]')).toBeHidden();
 await expect(value('vat')).toBeHidden();
 await section('pricing').tap();
 await expect(value('profit')).toBeHidden();
 await section('quote').tap();
 const more=sheet.locator('[data-quote-actions]');
 await expect(more.locator('summary').first()).toHaveText('Условия, версии и экспорт');
 await expect(more.locator('[data-oc-quote-history]')).toHaveCount(1);
 await sheet.locator('.r06-sale-disclosure>summary:visible').first().tap();
 await sheet.locator('[data-cc-field=quote-0-3]').fill('120');
 await expect(section('quote')).toContainText('2 730 ₽');
 await expect(value('profit')).toHaveText('1 357 ₽');
 await expect(value('fee')).toHaveText('273 ₽');
 await expect(sheet.locator('[data-draft-delta]')).toHaveText('Черновик 2 730 ₽ · +205 ₽ к КП №4');
 await sheet.getByRole('button',{name:'Сохранить черновик',exact:true}).tap();
 await expect.poll(async()=>(await read(page)).orders[0].quoteDraftsV1.simple[0][3]).toBe(120);
 await page.reload();
 await card.getByRole('tab',{name:'Обзор',exact:true}).tap();
 await expect(card.locator('#r06-basis')).toHaveText('Прибыль по КП №4');
 await expect(card.locator('#r06-result')).toHaveText('1 172,50 ₽');
 await expect(card.locator('#r06-draft-delta')).toHaveText('Черновик 2 730 ₽ · +205 ₽ к КП №4');
 await expect(card.locator('#oc-summary')).toContainText('2 525 ₽');
 expect(await card.evaluate(el=>Math.max(el.scrollWidth-el.clientWidth,document.documentElement.scrollWidth-innerWidth))).toBeLessThanOrEqual(1);
 await card.getByRole('tab',{name:'Финансы',exact:true}).tap();
 await expect(card.locator('#oc-summary')).toContainText('2 525 ₽');
 const after=await read(page);
 expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(after.journal).toEqual(before.journal);
});
test('R06 loss, same total with different fee and untouched version',async({page})=>{
 const {card,before,sheet,value}=await start(page,320,o=>{
  o.importedCostsV1.at(-1)[3]=1700;
  o.quoteDraftsV1.fee=20;
 });
 await expect(value('profit')).toHaveText('-630 ₽');
 await expect(value('profit')).toHaveClass(/r06-negative/);
 await expect(sheet.locator('[data-r06-section=pricing] strong')).toHaveClass(/r06-negative/);
 await expect(sheet.locator('[data-draft-delta]')).toHaveText('Черновик 2 525 ₽ · сумма как в КП №4');
 await card.getByRole('tab',{name:'Обзор',exact:true}).tap();
 await expect(card.locator('#r06-result')).toHaveText('-377,50 ₽');
 await expect(card.locator('#r06-result')).toHaveClass(/negative/);
 expect(await read(page)).toEqual(before);
});
test('R06 no sale or approved version does not invent a profit',async({page})=>{
 const {before,value}=await start(page,320,o=>{delete o.quoteDraftsV1;delete o.quoteVersionsV1;});
 await expect(value('cost')).toHaveText('1 100 ₽');
 await expect(value('profit')).toBeHidden();
 await expect(value('fee')).toBeHidden();
 expect(await read(page)).toEqual(before);
});
test('R06 current plan does not overwrite the locked budget even if costs rise',async({page})=>{
 const {card,before,value}=await start(page,320,(o,db)=>{
  o.importedCostsV1[3][3]=3000;
  db.schemaVersion=12;
  db.journal=[{id:'one',orderId:o.id,kind:'accrual',name:'Откосы',date:'2026-03-08',
   amount:2525,qty:1,price:2525,unit:'шт',done:false,constructorPlanV1:true,
   constructorBudgetV1:{cost:110000,total:252500,deductions:25250,labour:0,stock:0,count:1}}];
 });
 await expect(card.locator('#r06-plan')).toHaveText('Текущий план · КП №4');
 await expect(value('profit')).toHaveText('-1 647,50 ₽');
 await card.getByRole('tab',{name:'Обзор',exact:true}).tap();
 await expect(card.locator('#r06-basis')).toHaveText('Прибыль по закреплённому бюджету');
 await expect(card.locator('#r06-result')).toHaveText('1 172,50 ₽');
 expect(await read(page)).toEqual(before);
});
test('R06 saved empty forms still offer measured first prices and cancellation keeps both forms intact',async({page})=>{
 const {before,card}=await start(page,320,o=>{
  delete o.quoteVersionsV1;
  o.quoteDraftsV1.simple=[];
  o.quoteDraftsV1.mode='extended';
 });
 const entry=card.locator('#r06-first-price');
 await expect(entry).toContainText('2 окна');
 await entry.getByRole('button',{name:'Указать цену работ'}).tap();
 const dialog=page.getByRole('dialog',{name:'Цена работ',exact:true});
 await expect(dialog.locator('[data-quote-draft]')).toHaveCount(3);
 await dialog.getByRole('button',{name:'Отмена',exact:true}).tap();
 expect(await read(page)).toEqual(before);
});
test('R06 a filled inactive form blocks replacement by the first price tool',async({page})=>{
 const {before,card}=await start(page,320,o=>{
  delete o.quoteVersionsV1;
  o.quoteDraftsV1.mode='extended';
 });
 await expect(card.locator('#r06-first-price')).toBeHidden();
 expect(await read(page)).toEqual(before);
});
