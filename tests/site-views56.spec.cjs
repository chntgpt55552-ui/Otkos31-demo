'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({hasTouch:true,isMobile:true});
const button=(card,name)=>card.getByRole('button',{name,exact:true});
const tab=(card,name)=>card.getByRole('tab',{name,exact:true}).click();
async function start(page,width){
 await page.setViewportSize({width,height:800});
 await page.addInitScript(seed=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(seed));
 },reference);
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.getByRole('heading',{name:'Журнал заказов'})).toBeVisible();
 return page.locator('[data-orders-open="training-1024"]');
}
for(const width of [320,400,1280]){
 test('DEV-006 · linked site sections at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const order=await start(page,width),before=await read(page);
  await order.click();
  const card=page.locator('#ot-order-card'),content=card.locator('.site-page');
  const fit=async()=>{
   await expect(content).toBeVisible();
   expect(await content.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
  };
  await tab(card,'Расчёт');
  await expect(content.locator('.panel-total')).toHaveText('32 110 ₽');
  for(const name of ['КП и цена','Подбор цены'])await expect(content.getByRole('heading',{name})).toBeVisible();
  await fit();
  await tab(card,'Материалы');
  await expect(content.getByRole('heading',{name:'Заявки поставщикам'})).toBeVisible();
  await expect(content.locator('details.material-details').first()).toContainText('Сэндвич-панель');
  await fit();
  await tab(card,'КП');
  await expect(content.locator('.quote-total strong')).toHaveText('56 391 ₽');
  await fit();
  await tab(card,'Документы');
  await expect(content.locator('.doc-tile')).toHaveCount(8);
  await expect(content.locator('.printable-section')).toContainText('56 391 ₽');
  await fit();
  await tab(card,'Финансы');
  await expect(content.locator('.money-fields')).toContainText('38 391 ₽');
  await fit();
  const mode=card.getByLabel('Исполнение транзакций');
  await mode.selectOption('pending');
  await expect(content.locator('.transaction')).toHaveCount(1);
  await expect(content.locator('.transaction')).toContainText('Монтаж белых откосов');
  await mode.selectOption('posted');
  await expect(content.locator('.transaction')).toHaveCount(1);
  await expect(content.locator('.transaction')).toContainText('Предоплата');
  await tab(card,'Обзор');
  await expect(card.locator('.sketch-content')).toBeVisible();
  expect(await read(page)).toEqual(before);expect(errors).toEqual([]);
 });
}
test('DEV-006 · native stepper keeps a pending fact across tabs and prevents issuing material',async({page})=>{
 const order=await start(page,390),before=await read(page);
 await order.click();
 const card=page.locator('#ot-order-card');
 await tab(card,'Ход работ');
 await expect(card.locator('.s56-intro').first()).toContainText('0 из 8 окон · 0 из 33,26 п.м');
 const name='Факт за период · Гостиная · шт.';
 const fact=card.getByRole('textbox',{name,exact:true});
 await button(card,'Увеличить · '+name).tap();
 await expect(fact).toHaveValue('1');
 await expect(button(card,'Списать материал')).toBeDisabled();
 await tab(card,'Финансы');await tab(card,'Ход работ');
 await expect(fact).toHaveValue('1');
 await expect(button(card,'Списать материал')).toBeDisabled();
 await fact.fill('');
 await expect(button(card,'Списать материал')).toBeEnabled();
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · journal search, filters and original order tools use one tree',async({page})=>{
 const row=await start(page,360),before=await read(page);
 const list=page.locator('#ot-site-orders');
 await expect(row).toHaveCount(1);
 const search=page.locator('#ot-orders-query');
 await search.fill('объект отсутствует');await expect(row).toHaveCount(0);
 await search.fill('ЗК-1024');await expect(row).toHaveCount(1);
 await button(list,'Закрыто').click();await expect(row).toHaveCount(0);
 await button(list,'В работе').click();await expect(row).toHaveCount(1);
 await button(list,'Все инструменты').click();
 await expect(page.locator('#ot-site-journal-back')).toBeVisible();
 await page.locator('#ot-site-journal-back').click();
 await expect(row).toHaveCount(1);
 await row.click();
 const card=page.locator('#ot-order-card');
 await button(card,'К заказам').click();
 await expect(row).toBeVisible();
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · pencils open corresponding original inputs and quote preview',async({page})=>{
 const row=await start(page,400),before=await read(page);
 await row.click();
 const card=page.locator('#ot-order-card');
 await tab(card,'Расчёт');
 await card.locator('[data-r30-toggle=materials]').click();
 await button(card,'Редактировать F-профиль').click();
 await expect(card.getByRole('textbox',{name:'Закупка, ₽/п.м · F-профиль',exact:true})).toBeFocused();
 await tab(card,'Материалы');
 await button(card,'Редактировать F-профиль').click();
 await expect(card.getByRole('textbox',{name:'Количество, п.м · F-профиль',exact:true})).toBeFocused();
 await button(card,'Открыть КП').click();
 await button(card,'Сформировать').click();
 const preview=page.getByRole('dialog',{name:'КП для клиента'});
 await expect(preview).toBeVisible();
 await expect(preview).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(preview.getByRole('button',{name:'Скачать PDF'})).toHaveCSS('background-color','rgb(36, 88, 232)');
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · new order card exposes the existing photo controls without a database change',async({page})=>{
 const row=await start(page,320),before=await read(page);
 await row.click();
 const card=page.locator('#ot-order-card');
 await button(card,'Фото проёмов').click();
 await expect(card.locator('#oc-photos')).toBeVisible();
 await expect(card.locator('#oc-photos [data-order-photos]')).toBeVisible();
 await tab(card,'Расчёт');
 await expect(card.locator('#oc-photos')).toBeHidden();
 expect(await read(page)).toEqual(before);
});

test('DEV-006 · sidebar opens the workspace transaction journal, not the current order tab',async({page})=>{
 const row=await start(page,390),before=await read(page);
 await row.click();
 const card=page.locator('#ot-order-card');
 await button(card,'Меню').click();
 await button(card,'Финансы').click();
 await expect(card).toBeHidden();
 await expect(page.locator('#ot-module-nav [data-module="finance"]')).toHaveAttribute('aria-current','true');
 await expect(page.locator('#ot-module-page')).toBeVisible();
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · global navigation respects a pending work entry',async({page})=>{
 const row=await start(page,390),before=await read(page);
 await row.click();
 const card=page.locator('#ot-order-card');
 await tab(card,'Ход работ');
 const fact=card.getByRole('textbox',{name:'Факт за период · Гостиная · шт.',exact:true});
 await fact.fill('1');
 await button(card,'Меню').click();
 page.once('dialog',dialog=>dialog.dismiss());
 await button(card,'Финансы').click();
 await expect(card).toBeVisible();
 await expect(fact).toHaveValue('1');
 await fact.fill('');
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · selected drawing follows the source opening on redraw, not the row index',async({page})=>{
 const row=await start(page,390),before=await read(page);
 await row.click();
 const card=page.locator('#ot-order-card');
 await button(card,'Проём 02').click();
 await expect(card.locator('.blueprint svg')).toHaveAttribute('aria-label',/1260.*1420/);
 // Use the public presentation controller with a live card's projection.
 // The actual card controller is private; never depend on its lexical globals.
 const picked=await page.evaluate(()=>{
  const model=document.getElementById('ot-order-card').siteModel;
  const host=document.createElement('div'),view=window.OtOrderSite.mount(host,{
   allowed:()=>true,go:()=>{},fallback:()=>{}
  });
  view.render(model);view.sync('overview','',false);
  host.shadowRoot.querySelector('[data-site-action="pick"][data-index="1"]').click();
  const entries=[...model.gallery.entries];
  [entries[0],entries[1]]=[entries[1],entries[0]];
  view.render({...model,fresh:false,gallery:{...model.gallery,entries}});
  view.sync('overview','',false);
  const tab=host.shadowRoot.querySelector('.opening-tabs .active');
  return {title:host.shadowRoot.querySelector('.sketch-top strong').textContent,
   tab:tab.textContent,label:tab.getAttribute('aria-label'),pressed:tab.getAttribute('aria-pressed'),index:tab.dataset.index,
   dimensions:host.shadowRoot.querySelector('.blueprint svg').getAttribute('aria-label')};
 });
 expect(picked.title).toContain('Спальня');
 expect(picked.label).toBe('Проём 01');
 expect(picked.tab).toBe('Т2 · 2 шт.');
 expect(picked.pressed).toBe('true');
 expect(picked.index).toBe('0');
 expect(picked.dimensions).toMatch(/1260.*1420/);
 expect(await read(page)).toEqual(before);
});
