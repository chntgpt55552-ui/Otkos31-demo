'use strict';
const {test,expect}=require('@playwright/test');
const base=require('./fixtures/site-card-55.json');
const storage='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const childId='quote-child';
function fixture(locked){
 const db=structuredClone(base),root=db.orders[0];
 const simple=[['Учебное КП подпроекта','п.м',8.2,2000]];
 const extended=[['Учебный монтаж','п.м',8.2,1000],['Учебные материалы','п.м',8.2,1000]];
 const child={id:childId,name:'Учебный подпроект',parent:root.id,status:locked?'Закрыто':'В работе',date:root.date,
  windowTypes:[{...structuredClone(root.windowTypes[1]),id:'quote-type',name:'Окна подпроекта',count:2}],
  importedTermsV1:{fee:0,vat:0},quoteDraftsV1:{mode:'simple',simple,extended,fee:0,vat:0},
  quoteVersionsV1:[{version:1,mode:'simple',fee:0,vat:0,total:16400,rows:simple,pricingVolumeV1:{metres:8.2,openings:2}}]};
 db.orders.push(child);
 return db;
}
for(const [width,locked] of [[320,false],[390,true]]){
 test('selected sketch scope opens exact owner quotation without reallocating price '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  const db=fixture(locked);
  await page.addInitScript(({db,storage})=>{if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));},{db,storage});
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="'+db.orders[0].id+'"]').click();
  const card=page.locator('#ot-order-card'),before=await read(page);
  await card.getByRole('tab',{name:'КП',exact:true}).click();
  await expect(card.locator('.site-page .quote-total')).toContainText('56 391 ₽');
  await card.getByLabel('Подпроект эскиза').selectOption(childId);
  const scope=card.locator('.sketch-quote-scope');
  await expect(scope).toContainText('2 шт. · 8,2 п.м. откосов');
  await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
  await card.locator('.sketch-instance').nth(1).click();
  await expect(scope).toContainText('1 шт. · 4,1 п.м. откосов');
  await expect(scope).toContainText('Окно № 2');
  await expect(scope).not.toContainText('₽');
  await expect(scope.locator('details')).toHaveCount(0);
  await expect(card.locator('.site-page .quote-total')).toContainText('56 391 ₽');
  await expect(card.locator('.sketch-scope-note').last()).toContainText(db.orders[0].name);
  await card.getByRole('button',{name:'КП подпроекта →',exact:true}).click();
  await expect(card).toHaveAttribute('data-card-order',childId);
  await expect(card.locator('.tabs .current')).toHaveText('КП');
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 2');
  await expect(scope).toContainText('1 шт. · 4,1 п.м. откосов');
  await expect(card.locator('.site-page .quote-total')).toContainText('16 400 ₽');
  await expect(card.locator('.site-page')).toContainText('Учебное КП подпроекта');
  await expect(card.locator('.sketch-scope-note').last()).toContainText('Учебный подпроект');
  await expect(card.getByRole('button',{name:'КП подпроекта →',exact:true})).toHaveCount(0);
  for(const name of ['Расчёт','Материалы','КП']){
   await card.getByRole('tab',{name,exact:true}).click();
   await expect(card.locator('.sketch-physical')).toContainText('Окно № 2');
  }
  await expect(card.locator('.site-page .quote-total')).toContainText('16 400 ₽');
  expect(await read(page)).toEqual(before);
  expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
 });
}
