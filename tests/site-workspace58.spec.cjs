'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({hasTouch:true,isMobile:true});
async function start(page,width,classic=false){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(({seed,classic})=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(seed));
  if(classic)localStorage.setItem('ot_order_layout_v1','classic');
 },{seed:reference,classic});
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('#ot-module-nav')).toBeVisible();
}
const nav=(page,key)=>page.locator('#ot-module-nav [data-module="'+key+'"]');
const name=(host,label)=>host.getByRole('button',{name:label,exact:true});
for(const width of [320,390,1280]){
 test('DEV-006 · shared workspace shell and native data at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page,width);const before=await read(page);
  const panel=page.locator('#ot-module-page'),shell=page.locator('#ot-site-module-shell');
  const fit=async()=>{
   await expect(panel).toBeVisible();
   await expect(panel).toHaveCSS('background-color','rgb(242, 245, 250)');
   expect(await panel.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  };
  await nav(page,'stock').click();
  await expect(shell).toBeVisible();await expect(panel).toHaveAttribute('data-site-module','stock');
  await expect(panel.locator('[data-stock-balances]')).toBeVisible();
  await expect(panel.locator('[data-stock-balances]')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await panel.getByLabel('Поиск материала').fill('нет такого материала');
  await fit();
  if(width<866)await name(shell,'Меню').click();
  await expect(name(shell,'Склад')).toHaveAttribute('aria-current','page');
  await name(shell,'Транзакции').click();
  await expect(panel).toHaveAttribute('data-site-module','finance');
  await expect(panel.locator('[data-finance-journal]')).toBeVisible();await fit();
  await name(panel,'+ Перевод').click();
  await expect(panel.getByRole('heading',{name:'Перевод между счетами'})).toBeVisible();
  await expect(shell).toBeVisible();await fit();
  if(width<866)await name(shell,'Меню').click();
  await name(shell,'Справочник').click();
  await expect(panel).toHaveAttribute('data-site-module','directories');await fit();
  if(width<866)await name(shell,'Меню').click();
  await name(shell,'Заказы').click();
  await expect(panel).toBeHidden();await expect(shell).toBeHidden();
  await expect(page.getByRole('heading',{name:'Журнал заказов'})).toBeVisible();
  expect(await read(page)).toEqual(before);expect(errors).toEqual([]);
 });
}
test('DEV-006 · classic module view remains available',async({page})=>{
 await start(page,390,true);const before=await read(page);
 await nav(page,'stock').click();
 const panel=page.locator('#ot-module-page');
 await expect(panel).toBeVisible();
 expect(await panel.getAttribute('data-site-module')).toBeNull();
 await expect(page.locator('#ot-site-module-shell')).toBeHidden();
 await expect(panel.locator('[data-stock-balances]')).toBeVisible();
 expect(await read(page)).toEqual(before);
});

test('DEV-006 · workspace analytics and full tools return to the original order tree',async({page})=>{
 await start(page,390);const before=await read(page);
 const shell=page.locator('#ot-site-module-shell');
 for(const route of ['Аналитика','Все инструменты']){
  await nav(page,'stock').click();
  await name(shell,'Меню').click();await name(shell,route).click();
  await expect(page.locator('#ot-module-page')).toBeHidden();
  await expect(page.locator('#ot-site-journal-back')).toBeVisible();
  if(route==='Аналитика')await expect(page.locator('#orders-tree .ot-unified-totals')).toHaveAttribute('open','');
  await page.locator('#ot-site-journal-back').click();
  await expect(page.getByRole('heading',{name:'Журнал заказов'})).toBeVisible();
 }
 expect(await read(page)).toEqual(before);
});
