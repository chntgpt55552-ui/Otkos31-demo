'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const key='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(key=>({db:window.otDatabaseSnapshot(),raw:localStorage.getItem(key)}),key);
const workGraphite='rgb(9, 9, 9)',workPanel='rgb(25, 25, 25)',workGold='rgb(230, 173, 85)';
const tabs=['Обзор','Расчёт','Ход работ','Материалы','Финансы','КП','Документы'];
async function navigate(page,route){
 const nav=page.locator('#ot-module-nav [data-module="'+route+'"]');
 if(await nav.isVisible())await nav.click();
 else{
  await page.locator('#ot-module-nav [data-ux-more]').click();
  await page.locator('#ot-ux-more-menu [data-ux-target="'+route+'"]').click();
 }
}
for(const width of [320,390,430,1280]){
 test('DEV-006 · classic module shell, new order card and unchanged journal at '+width,async({page})=>{
  test.setTimeout(75000);
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.setViewportSize({width,height:820});
  await page.addInitScript(({key,reference})=>{
   if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(reference));
   // Existing Site-card preference must not force the Site shell after an update.
   localStorage.setItem('ot_order_layout_v1','site');
  },{key,reference});
  await page.goto('http://127.0.0.1:8080/');
  const list=page.locator('#orders-screen'),panel=page.locator('#ot-module-page');
  const before=await read(page);
  await expect(page.locator('html')).toHaveAttribute('data-ot-theme','dark');
  await expect(list).toBeVisible();
  await expect(list).not.toHaveClass(/ot-site-list/);
  await expect(page.locator('#ot-site-orders')).toBeHidden();
  await expect(page.locator('#orders-tree')).toBeVisible();
  await expect(list.locator('#ot-orders-query')).toBeVisible();
  // Default hybrid shell on the actual mobile orders screen, not only
  // the former Site shell: neutral WORK surfaces, no teal gradient.
  await expect(list).toHaveCSS('background-color',workGraphite);
  await expect(list.locator('#ot-v62-summary')).toHaveCSS('background-color',workPanel);
  await expect(list.locator('#ot-v62-summary')).toHaveCSS('background-image','none');
  await expect(list.locator('#orders-tree>.az-project').first()).toHaveCSS('background-color',workPanel);
  await expect(list.locator('.orders-quick [data-quick-status="В работе"]')).toHaveAttribute('aria-pressed','true');
  await expect(list.locator('.orders-quick [data-quick-status="В работе"]')).toHaveCSS('color',workGold);
  await expect(page.locator('#ot-module-nav [data-module=orders]')).toHaveCSS('color',workGold);
  await expect(list.locator('.orders-links').first().getByRole('button')).toHaveText(['Расчёт','Ход работ','Финансы']);
  for(const [route,title] of [['home','Главная'],['stock','Склад'],['finance','Финансы'],['directories','Справочники']]){
   await navigate(page,route);
   await expect(panel).toBeVisible();
   await expect(panel).toHaveCSS('background-color',workGraphite);
   await expect(panel.getByRole('heading',{name:title,exact:true})).toBeVisible();
   await expect(panel).not.toHaveAttribute('data-site-module',/.*/);
   await expect(page.locator('#ot-site-module-shell')).toBeHidden();
   expect(await panel.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
   if(route==='home'){
    await expect(panel.locator('.home-cal-grid')).toBeVisible();
    await expect(panel.getByText('Помощник',{exact:false}).first()).toBeVisible();
   }
   if(route==='stock')await expect(panel.locator('[data-stock-balances]')).toBeVisible();
   if(route==='finance')await expect(panel.locator('[data-finance-journal]')).toBeVisible();
  }
  await navigate(page,'orders');
  await expect(list).toBeVisible();
  await page.locator('[data-orders-open="training-1024"]').click();
  const card=page.locator('#ot-order-card');
  await expect(card).toHaveClass(/site-card/);
  await expect(card.locator('#ot-site-host')).toHaveCSS('background-color',workGraphite);
  await expect(card.getByRole('tab')).toHaveText(tabs);
  for(const name of tabs.slice(1).concat(tabs[0])){
   await card.getByRole('tab',{name,exact:true}).click();
   await expect(card.getByRole('tab',{name,exact:true})).toHaveAttribute('aria-selected','true');
  }
  await expect(card.locator('.blueprint svg')).toBeVisible();
  await card.locator('#ot-site-host [data-ot-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-ot-theme','light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-ot-theme','light');
  await expect(card.getByRole('tab')).toHaveText(tabs);
  expect(await read(page)).toEqual(before);
  expect(errors).toEqual([]);
 });
}
