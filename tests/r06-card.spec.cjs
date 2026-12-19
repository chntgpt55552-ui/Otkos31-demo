const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page,width,setup=()=>{}){
 const data=structuredClone(fixture);
 setup(data,data.orders[0]);
 await page.setViewportSize({width,height:780});
 await page.addInitScript(db=>{
  const k='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(db));
 },data);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 return page.locator('#ot-order-card');
}
for(const width of [320,360,390,430]){
 test('R06 four views share one summary and one calculator at '+width,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const card=await start(page,width),before=await read(page);
  const fit=async()=>{
   expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
   await expect(card.locator('#oc-profit')).toBeHidden();
   await expect(card.locator('#oc-draft-copy')).toBeHidden();
   await expect(card.locator('#oc-status:visible')).toHaveCount(1);
  };
  await expect(card.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await expect(card.locator('#oc-summary button:visible')).toHaveCount(4);
  await expect(card.locator('#r06-result')).toHaveText('1 172,50 ₽');
  await expect(card.locator('#r06-main>button:visible,#r06-main>details:visible')).toHaveCount(7);
  await expect(card.locator('#r06-pass')).toBeInViewport();
  await fit();
  await card.locator('[data-r06-go=calculator]').click();
  await expect(card.locator('#oc-summary')).toBeHidden();
  await expect(card.locator('[data-r06-section]:visible>span')).toHaveText(['Материалы','Монтаж','КП','Подбор цены']);
  await fit();
  for(const key of ['materials','labour','quote','pricing']){
   await card.locator('[data-r06-section='+key+']').click();
   await expect(card.locator('[data-r06-section][aria-expanded=true]')).toHaveCount(1);
   await fit();
  }
  await card.locator('#oc-tab-overview').click();
  await card.locator('[data-r06-go=progress]').click();
  await expect(card.locator('#oc-progress')).toBeVisible();
  await expect(card.locator('#r06-main')).toBeHidden();
  await fit();
  await card.getByRole('tab',{name:'Финансы'}).click();
  await expect(card.locator('#oc-summary button:visible')).toHaveCount(4);
  await expect(card.locator('#oc-cash-panel')).toBeHidden();
  await fit();
  await card.locator('#r06-money-tools').click();
  await expect(card.locator('#oc-cash-panel')).toBeVisible();
  await card.locator('#r06-journal').click();
  await expect(card.locator('#az-app.az-inline')).toBeVisible();
  await card.locator('#r06-back').click();
  await expect(card.locator('#r06-main')).toBeVisible();
  expect(await read(page)).toEqual(before);
  expect(errors).toEqual([]);
 });
 test('R06 order actions and guarded editor at '+width,async({page})=>{
  const card=await start(page,width),before=await read(page);
  await card.locator('#r06-windows>summary').click();
  await expect(card.locator('#oc-add-window')).toBeVisible();
  await expect(card.locator('#oc-opening-kit')).toBeVisible();
  await card.locator('[data-r06-go=measure]').click();
  await expect(card.locator('#oc-window-constructor')).toBeVisible();
  await card.locator('#r06-back').click();
  await card.locator('#r06-pass>summary').click();
  await card.locator('#oc-order-note').fill('Изменение');
  await card.getByRole('tab',{name:'Расчёт'}).click();
  await expect(card.locator('#oc-note-message')).toContainText('Сохраните');
  await card.locator('#oc-note-cancel').click();
  await card.locator('[data-r06-go=docs]').click();
  await expect(card.locator('[data-calc-section=docs]')).toBeVisible();
  await card.locator('#r06-back').click();
  await card.locator('[data-r06-go=materials]').click();
  await expect(card.locator('[data-r06-section=materials]')).toHaveAttribute('aria-expanded','true');
  await expect(card.getByRole('button',{name:'Закупка по дефициту',exact:true})).toHaveCount(1);
  await card.locator('#oc-tab-overview').click();
  await card.locator('#r06-expand').click();
  await expect(card.locator('#oc-profit')).toBeVisible();
  await expect(card.locator('#r06-main')).toBeHidden();
  await card.locator('#r06-expand').click();
  await expect(card.locator('#r06-main')).toBeVisible();
  await expect(card.locator('#oc-order-note')).toHaveCount(1);
  expect(await read(page)).toEqual(before);
 });
}
test('R06 uses measured work, not the share of sales, and keeps drafts while folding rows',async({page})=>{
 const card=await start(page,360,(db,o)=>{
  db.journal=[{id:'one',orderId:o.id,kind:'accrual',name:'Первая',qty:5,price:200,unit:'п/м',amount:1000,done:true},
   {id:'two',orderId:o.id,kind:'accrual',name:'Вторая',qty:15,price:100,unit:'п/м',amount:1500,done:false}];
 });
 await expect(card.locator('#r06-work-value')).toHaveText('25%');
 const before=await read(page);
 await card.locator('[data-r06-go=progress]').click();
 await expect(card.locator('#r06-percent')).toHaveText('25%');
 await expect(card.locator('#r06-left')).toContainText('15');
 const row=card.locator('[data-work-id=two]'),toggle=row.locator('.r06-work-row');
 const input=row.locator('[data-progress-fact]').first();
 await expect(input).toBeHidden();await toggle.click();await input.fill('3');
 await toggle.click();await expect(input).toBeHidden();await toggle.click();
 await expect(input).toHaveValue('3');
 expect(await read(page)).toEqual(before);
});
test('R06 nested project opens its own order, returns and does not duplicate its payment',async({page})=>{
 const card=await start(page,390,(db,o)=>{
  db.orders.push({id:'side',parent:o.id,status:'В работе',name:'Вторая секция'});
  db.journal.push({id:'advance',kind:'payment',orderId:o.id,amount:500,done:true,paid:true,account:'Наличные'});
 });
 const before=await read(page);
 await expect(card.locator('[data-oc-fin=payments] b')).toHaveText('500 ₽');
 await card.locator('#r06-children>summary').click();
 await card.locator('#r06-child-list').getByText('Вторая секция').click();
 await expect(card.locator('#oc-title')).toHaveText('Вторая секция');
 await expect(card.locator('[data-oc-fin=payments] b')).toHaveText('—');
 await card.locator('#oc-back').click();
 await expect(card.locator('#oc-title')).toHaveText('Учебный расчёт R04');
 expect(await read(page)).toEqual(before);
});
