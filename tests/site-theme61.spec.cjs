'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const url='http://127.0.0.1:8080/';
const preference='ot_ui_theme_v1';
const orders='#ot-site-orders #ot-release-label',card='#ot-site-host',modules='#ot-site-module-shell';
const white='rgb(255, 255, 255)',graphite='rgb(19, 23, 24)',panel='rgb(27, 34, 35)';
const gold='rgb(237, 196, 130)',onGold='rgb(23, 23, 23)';
const toggle=(page,host)=>page.locator(host+' [data-ot-theme-toggle]');
const saved=page=>page.evaluate(key=>localStorage.getItem(key),preference);
const read=page=>page.evaluate(()=>({
 database:window.otDatabaseSnapshot(),
 stored:localStorage.getItem('otkos31_orders_alzex_one_journal_v1')
}));
test.use({hasTouch:true,isMobile:true});
async function start(page,width,classic=false){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
 },reference);
 await page.goto(url);
 if(!classic)await expect(page.getByRole('heading',{name:'Журнал заказов'})).toBeVisible();
}
async function theme(page,host,mode){
 const button=toggle(page,host);
 await expect(page.locator('html')).toHaveAttribute('data-ot-theme',mode);
 await expect(button).toBeVisible();
 await expect(button).toHaveAttribute('aria-label','Тёмная тема');
 await expect(button).toHaveAttribute('aria-pressed',String(mode==='dark'));
 const box=await button.boundingBox();
 expect(box.width).toBeGreaterThanOrEqual(48);
 expect(box.height).toBeGreaterThanOrEqual(48);
 expect(box.x).toBeGreaterThanOrEqual(-1);
 expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width+1);
}
for(const width of [320,390,1280]){
 test('DEV-006 · theme persists across reload and workspace changes at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page,width);const before=await read(page);
  const list=page.locator('#ot-site-orders .panel').first();
  await theme(page,orders,'light');
  await expect(list).toHaveCSS('background-color',white);
  await toggle(page,orders).tap();
  await theme(page,orders,'dark');
  await expect(list).toHaveCSS('background-color',panel);
  expect(await saved(page)).toBe('dark');
  await page.reload();
  await theme(page,orders,'dark');
  await expect(list).toHaveCSS('background-color',panel);
  await page.locator('#ot-module-nav [data-module="stock"]').click();
  const workspace=page.locator('#ot-module-page'),stock=workspace.locator('[data-stock-balances]');
  await theme(page,modules,'dark');
  await expect(workspace).toHaveCSS('background-color',graphite);
  await expect(stock).toHaveCSS('background-color',panel);
  const search=workspace.getByLabel('Поиск материала');
  await search.fill('панель');
  await toggle(page,modules).tap();
  await theme(page,modules,'light');
  await expect(stock).toHaveCSS('background-color',white);
  await expect(search).toHaveValue('панель');
  expect(await saved(page)).toBe('light');
  expect(await read(page)).toEqual(before);expect(errors).toEqual([]);
 });
}
test('DEV-006 · graphite and gold apply only to the dark order card',async({page})=>{
 await start(page,390);
 await page.locator('[data-orders-open="training-1024"]').click();
 const order=page.locator(card);
 const action=order.getByRole('button',{name:'Сменить статус',exact:true});
 const quote=order.getByRole('button',{name:'Открыть КП',exact:true});
 const gain=order.locator('.metric>strong').filter({hasText:'43,1%'});
 for(const mode of ['dark','light']){
  await toggle(page,card).tap();
  await theme(page,card,mode);
  const dark=mode==='dark';
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content',dark?'#131718':'#ffffff');
  await expect(order).toHaveCSS('background-color',dark?graphite:'rgb(242, 245, 250)');
  await expect(action).toHaveCSS('background-color',dark?gold:'rgb(36, 88, 232)');
  await expect(action).toHaveCSS('color',dark?onGold:white);
  await expect(quote).toHaveCSS('background-color',dark?'rgb(36, 44, 45)':white);
  await expect(gain).toHaveCSS('color',dark?'rgb(117, 218, 176)':'rgb(13, 128, 86)');
 }
});
test('DEV-006 · changing the card theme preserves the unposted work entry and light print colours',async({page})=>{
 await start(page,390);const before=await read(page);
 await page.locator('[data-orders-open="training-1024"]').click();
 await theme(page,card,'light');
 const order=page.locator('#ot-order-card');
 await order.getByRole('tab',{name:'Ход работ',exact:true}).click();
 const fact=order.getByRole('textbox',{name:'Факт за период · Гостиная · шт.',exact:true});
 const issue=order.getByRole('button',{name:'Списать материал',exact:true});
 await fact.fill('1');
 for(const mode of ['dark','light','dark']){
  await toggle(page,card).tap();
  await theme(page,card,mode);
  const arrow=await order.locator('.r06-work-row').first().evaluate(el=>getComputedStyle(el,'::after').borderRightColor);
  expect(arrow).toBe(mode==='dark'?gold:'rgb(36, 88, 232)');
  await expect(fact).toHaveValue('1');
  await expect(issue).toBeDisabled();
 }
 await fact.fill('');
 await expect(issue).toBeEnabled();
 await order.getByRole('tab',{name:'Обзор',exact:true}).click();
 const overview=order.locator('.panel').first();
 await expect(overview).toHaveCSS('background-color',panel);
 await page.emulateMedia({media:'print'});
 await expect(overview).toHaveCSS('background-color',white);
 await page.emulateMedia({media:'screen'});
 await expect(overview).toHaveCSS('background-color',panel);
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · theme still switches when preference writes fail',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(key=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(name,value){
   if(this===localStorage&&name===key)throw new DOMException('Preference blocked','QuotaExceededError');
   return write.call(this,name,value);
  };
 },preference);
 await start(page,390);const before=await read(page);
 await toggle(page,orders).tap();
 await theme(page,orders,'dark');
 expect(await saved(page)).toBeNull();
 await page.locator('[data-orders-open="training-1024"]').click();
 await theme(page,card,'dark');
 await toggle(page,card).tap();
 await theme(page,card,'light');
 expect(await read(page)).toEqual(before);expect(errors).toEqual([]);
});
test('DEV-006 · another tab receives both theme changes without reloading the order',async({page,context})=>{
 await start(page,390);const before=await read(page);
 const second=await context.newPage();
 await second.goto(url);
 await second.locator('[data-orders-open="training-1024"]').click();
 await theme(second,card,'light');
 await toggle(page,orders).click();
 await theme(second,card,'dark');
 await expect(second.locator('#ot-site-host .panel').first()).toHaveCSS('background-color',panel);
 await toggle(second,card).click();
 await theme(page,orders,'light');
 expect(await read(page)).toEqual(before);expect(await read(second)).toEqual(before);
});
test('DEV-006 · chosen measurement and its editor follow the theme',async({page})=>{
 await start(page,390);const before=await read(page);
 await page.locator('[data-orders-open="training-1024"]').click();
 const order=page.locator('#ot-order-card');
 await order.getByRole('button',{name:'Проём 02',exact:true}).click();
 await toggle(page,card).press('Space');
 await theme(page,card,'dark');
 await expect(order.locator('.blueprint svg')).toHaveAttribute('aria-label',/1260.*1420/);
 await order.getByRole('button',{name:'Редактировать замер',exact:true}).click();
 const form=page.locator('dialog.ot-window-editor');
 await expect(form).toHaveCSS('background-color',panel);
 await expect(form.locator('[data-measure-id="open-2"]')).toHaveJSProperty('open',true);
 await page.keyboard.press('Escape');
 await expect(form).toBeHidden();
 expect(await read(page)).toEqual(before);
});
test('DEV-006 · switching classic overview colours does not switch layouts',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
 await start(page,320,true);
 const before=await read(page);
 await toggle(page,'#ot-release-label').click();
 await page.locator('[data-orders-open="training-1024"]').click();
 await theme(page,'#r06-brand','dark');
 await expect(page.locator('#r06-main')).toHaveCSS('background-color',panel);
 await toggle(page,'#r06-brand').click();
 await theme(page,'#r06-brand','light');
 await expect(page.locator('#r06-main')).toHaveCSS('background-color',white);
 expect(await page.evaluate(()=>localStorage.getItem('ot_order_layout_v1'))).toBe('classic');
 expect(await read(page)).toEqual(before);
});

for(const width of [320,390,430]){
 test('DEV-006 · explicit theme choice in More is visible and idempotent at '+width,async({page})=>{
  await start(page,width);
  const before=await read(page);
  const more=page.locator('#ot-module-nav [data-ux-more]');
  const group=page.getByRole('group',{name:'Тема оформления'});
  const light=group.getByRole('button',{name:'Светлая',exact:true});
  const dark=group.getByRole('button',{name:'Тёмная',exact:true});
  const active=async (chosen,other)=>{
   await expect(chosen).toHaveAttribute('aria-pressed','true');
   await expect(other).toHaveAttribute('aria-pressed','false');
   await expect(chosen).toHaveCSS('background-color',chosen===dark?gold:'rgb(36, 88, 223)');
   await expect(chosen).toHaveCSS('color',chosen===dark?onGold:white);
   for(const option of [chosen,other]){
    const box=await option.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width);
   }
  };
  await more.tap();
  await active(light,dark);
  await dark.tap();await dark.tap();
  await active(dark,light);
  await theme(page,orders,'dark');
  await page.reload();
  await more.tap();
  await active(dark,light);
  await page.locator('#ot-ux-more-menu [data-ux-target=directories]').tap();
  const panel=page.locator('#ot-module-page');
  await expect(panel).toHaveAttribute('data-site-module','directories');
  await expect(panel).toHaveCSS('background-color',graphite);
  await more.tap();
  await light.tap();
  await active(light,dark);
  await theme(page,modules,'light');
  await expect(panel).toHaveCSS('background-color','rgb(242, 245, 250)');
  await expect(panel).toHaveAttribute('data-site-module','directories');
  await page.keyboard.press('Escape');
  await expect(group).toBeHidden();
  await page.locator('#ot-module-nav [data-module=finance]').tap();
  await expect(panel.locator('[data-finance-journal]')).toBeVisible();
  await toggle(page,modules).tap();
  await more.tap();
  await active(dark,light);
  await light.tap();
  await expect(panel.locator('[data-finance-journal]')).toBeVisible();
  expect(await saved(page)).toBe('light');
  expect(await read(page)).toEqual(before);
 });
}

test('DEV-006 · classic calculation, work and finance honour the selected palette',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
 await start(page,360,true);
 const before=await read(page);
 await page.locator('#ot-module-nav [data-ux-more]').tap();
 await page.locator('[data-ot-theme-choice=light]').tap();
 await page.reload();
 await page.locator('[data-orders-open="training-1024"]').click();
 const order=page.locator('#ot-order-card');
 for(const name of ['Расчёт','Ход работ','Финансы']){
  const tab=order.getByRole('tab',{name,exact:true});
  await tab.tap();
  for(const mode of ['light','dark','light']){
   if(await saved(page)!==mode)await toggle(page,'#r06-brand').tap();
   await expect(tab).toHaveAttribute('aria-selected','true');
   await expect(order).toHaveCSS('color-scheme',mode);
   await expect(order).toHaveCSS('background-color',mode==='dark'?graphite:white);
   await expect(order.locator('#oc-tab-content')).toHaveCSS('background-color',mode==='dark'?panel:white);
   if(mode==='light')await expect(tab).toHaveCSS('color','rgb(24, 74, 191)');
  }
 }
 expect(await page.evaluate(()=>localStorage.getItem('ot_order_layout_v1'))).toBe('classic');
 expect(await read(page)).toEqual(before);
});
