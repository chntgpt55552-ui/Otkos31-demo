const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({hasTouch:true,isMobile:true});
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },fixture);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 await page.locator('#ot-order-card [data-view="finance"]').tap();
 await page.getByRole('button',{name:/Внести оплату/}).tap();
 return page.locator('#az-modal');
}
for(const [width,height] of [[320,568],[390,844]]){
 test('R04 customer payment keeps secondary controls available and saves once at '+width,async({page})=>{
  await page.setViewportSize({width,height});
  const modal=await open(page);
  await expect(modal.locator('#az-kind')).toHaveValue('payment');
  await expect(modal.locator('#az-manage-wage-tariffs')).toBeHidden();
  await expect(modal.locator('#az-person')).toBeHidden();
  await expect(modal.locator('#az-modal-save-top')).toBeHidden();
  await expect(modal.locator('#az-status-caption')).toHaveText('Не оплачено');
  await expect(modal.locator('#az-save')).toBeInViewport({ratio:0.99});
  const fit=async()=>{
   const errors=await modal.evaluate(el=>{
    const bad=Array.from(el.querySelectorAll('button,select,input,textarea,summary')).filter(b=>{
     const r=b.getBoundingClientRect();
     return r.width>0&&r.height>0&&(r.width<47.9||r.height<47.9);
    }).map(b=>b.id||b.textContent);
    return el.scrollWidth>el.clientWidth+1?[...bad,'overflow']:bad;
   });
   expect(errors).toEqual([]);
  };
  await fit();
  await modal.getByLabel('Сумма, ₽').fill('208.75');
  await modal.locator('#az-status-toggle').tap();
  await fit();
  await modal.locator('[data-status="confirmed"]').tap();
  await expect(modal.locator('#az-status-caption')).toHaveText('Оплачено');
  await modal.getByLabel('Назначение платежа').selectOption('Частичная оплата');
  await modal.locator('#az-payment-extra summary').tap();
  await modal.getByLabel('Комментарий',{exact:true}).fill('Этап 1');
  await modal.locator('#az-payment-more summary').tap();
  await expect(modal.locator('#az-manage-wage-tariffs')).toBeVisible();
  await modal.locator('#az-payment-operations summary').tap();
  await expect(modal.locator('[data-txtype]')).toHaveCount(3);
  await expect(modal.locator('#az-kind option')).toHaveCount(9);
  await fit();
  await modal.locator('#az-save').tap();
  await expect(modal).toBeHidden();
  const after=await snapshot(page);
  expect(after.journal).toHaveLength(1);
  expect(after.journal[0]).toMatchObject({kind:'payment',orderId:'calc-ui-r04',amount:208.75,paid:true,purpose:'Частичная оплата',comment:'Этап 1'});
 });
}
test('R04 payment switches to the selected kind, keeps the amount and cancels without writes',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 const modal=await open(page);
 const before=await snapshot(page);
 await modal.locator('#az-amount').fill('25');
 await modal.locator('#az-payment-operations summary').tap();
 await modal.locator('[data-txtype="expense"]').tap();
 await expect(modal.locator('#az-kind')).toHaveValue('expense');
 await expect(modal.locator('#az-modal-save-top')).toBeVisible();
 await modal.locator('[data-txtype="income"]').tap();
 await expect(modal.locator('#az-kind')).toHaveValue('payment');
 await expect(modal.locator('#az-amount')).toHaveValue('25');
 await modal.locator('#az-modal-close').tap();
 await expect(modal).toBeHidden();
 await expect(page.locator('#ot-order-card')).toHaveAttribute('data-console-view','finance');
 expect(await snapshot(page)).toEqual(before);
});
test('R04 back and forward restore a clean payment draft with the same project and no duplicate tabs',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const modal=await open(page);
 const before=await snapshot(page);
 await modal.locator('#az-amount').fill('360');
 await page.goBack();
 await expect(modal).toBeHidden();
 await page.goForward();
 await expect(modal.locator('#az-project')).toHaveValue('calc-ui-r04');
 await expect(modal.locator('#az-amount')).toHaveValue('');
 await expect(modal.locator('#az-payment-operations [data-txtype]')).toHaveCount(3);
 await expect(modal.locator('#az-save')).toHaveCount(1);
 await modal.locator('#az-save').tap();
 await expect(modal.getByRole('alert')).toContainText('Проверьте');
 expect(await snapshot(page)).toEqual(before);
});
