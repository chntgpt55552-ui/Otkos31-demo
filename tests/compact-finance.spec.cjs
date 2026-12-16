const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
const url=process.env.OT_COMPACT_FINANCE_URL||'http://127.0.0.1:8080/';
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page,fixture){
 await page.addInitScript(fixture=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },fixture);
 await page.goto(url);
}

test('R04 shows its quote once and distinguishes an empty journal from a zero selling price',async({page})=>{
 await page.setViewportSize({width:320,height:780});
 await start(page,fixture);
 const before=await snapshot(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#ot-order-card');
 await chooseCardView(page,'transactions');
 const journal=card.locator('#az-app.az-inline');
 await expect(journal).toBeVisible();
 await expect(journal.locator('#az-stats')).toBeHidden();
 await expect(journal.locator('#az-add')).toBeHidden();
 await expect(journal.locator('#az-content')).toContainText('Нет транзакций');
 await expect(card.locator('#oc-summary')).toContainText('Цена по КП');
 const quote=card.locator('#oc-summary [data-oc-fin="quote"]');
 await expect(quote.locator('b')).toHaveText('2 525 ₽');
 await quote.click();
 await expect(page.getByRole('dialog',{name:'Коммерческое предложение',exact:true})).toBeVisible();
 await page.goBack();
 await expect(quote).toBeFocused();
 await expect(journal).toBeVisible();
 await expect(card.locator('#oc-operation-menu button:visible')).toHaveCount(0);
 await card.locator('#oc-operation-menu > summary').click();
 await expect(card.locator('#oc-operation-menu button:visible')).toHaveCount(4);
 expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await card.locator('[data-oc-route="quick:expense"]').click();
 await expect(page.locator('#az-kind')).toHaveValue('expense');
 await page.goBack();
 await expect(journal).toBeVisible();
 await expect(card.locator('#oc-operation-menu button:visible')).toHaveCount(0);
 await card.locator('#oc-tab-overview').click();
 await expect(page.locator('#az-app')).toBeHidden();
 await card.locator('#oc-back').click();
 await page.locator('[data-orders-finance="calc-ui-r04"]').click();
 const standalone=page.locator('#az-app.az-on');
 await expect(standalone.locator('#az-stats')).toContainText('Начислено за период');
 await expect(standalone.locator('#az-stats')).not.toContainText('Стоимость заказа');
 await expect(standalone.locator('#az-add')).toBeVisible();
 await standalone.locator('#az-back').click();
 await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
 expect(await snapshot(page)).toEqual(before);
});

test('one ledger keeps whole-order totals while dates, filters and active orders change',async({page})=>{
 await page.setViewportSize({width:360,height:740});
 const child={id:'side',parent:'calc-ui-r04',name:'Подпроект',status:'В работе'};
 const second={id:'other',parent:null,name:'Другой заказ',status:'В работе'};
 const journal=[['main','calc-ui-r04',100],['side','side',20],['other','other',50]].map(([id,orderId,price])=>({
  id,orderId,name:'Работа '+id,kind:'accrual',date:'2020-03-03',unit:'шт',qty:1,price,amount:price,done:false,
 }));
 await start(page,{...fixture,orders:[...fixture.orders,child,second],journal});
 const before=await snapshot(page);
 const card=page.locator('#ot-order-card'),ledger=card.locator('#az-app.az-inline');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await chooseCardView(page,'transactions');
 await expect(card.locator('#oc-summary')).toContainText('Начислено по проекту');
 await expect(card.locator('#oc-summary [data-oc-fin="contract"] b').first()).toHaveText('120 ₽');
 await expect(card.locator('#oc-full')).toContainText('Цена по КП 2 525 ₽');
 for(const [key,label] of [['contract','Начислено за период'],['payments','Получено за период']]){
  const metric=card.locator('#oc-summary [data-oc-fin="'+key+'"]');
  await metric.click();
  await expect(page.locator('#az-app.az-on #az-stats')).toContainText(label);
  await page.goBack();
  await expect(metric).toBeFocused();
  await expect(ledger).toBeVisible();
 }
 const totals=await card.locator('#oc-summary').textContent();
 await ledger.locator('[data-mode=list]').click();
 await expect(ledger.locator('.az-tx')).toHaveCount(2);
 await expect(ledger.locator('[data-edit="side"]').first()).toContainText('Подпроект');
 await ledger.locator('[data-date-open]').click();
 await ledger.locator('[data-date-mode=custom]').click();
 await ledger.locator('[data-date-start]').fill('2010-02-01');
 await ledger.locator('[data-date-end]').fill('2010-02-02');
 await ledger.locator('[data-date-apply]').click();
 await expect(ledger.locator('.az-tx')).toHaveCount(0);
 await expect(ledger.locator('#az-content')).toContainText('Нет транзакций');
 expect(await card.locator('#oc-summary').textContent()).toEqual(totals);
 await ledger.locator('[data-date-open]').click();
 await ledger.locator('[data-date-mode=all]').click();
 await expect(ledger.locator('.az-tx')).toHaveCount(2);
 await card.locator('#oc-summary [data-oc-fin=receivable]').click();
 await expect(page.locator('#az-app.az-on #az-stats')).toBeVisible();
 await page.goBack();
 await expect(ledger.locator('[data-mode=list]')).toHaveAttribute('aria-pressed','true');
 await expect(ledger.locator('.az-tx')).toHaveCount(2);
 await card.locator('#oc-back').click();
 await page.locator('[data-orders-open=other]').click();
 await chooseCardView(page,'transactions');
 await expect(ledger.locator('[data-mode=tree]')).toHaveAttribute('aria-pressed','true');
 await ledger.locator('[data-mode=list]').click();
 await expect(ledger.locator('.az-tx')).toHaveCount(1);
 await expect(ledger.locator('[data-edit=other]').first()).toBeVisible();
 await expect(page.locator('#az-app')).toHaveCount(1);
 await expect(card.locator('#oc-operation-menu')).toHaveCount(1);
 await card.locator('#oc-back').click();
 await page.locator('[data-orders-open=other]').click();
 await expect(ledger).toBeVisible();
 await page.reload();
 await expect(ledger).toBeVisible();
 await expect(card.locator('#oc-operation-menu')).toHaveCount(1);
 await expect(ledger.locator('.az-tx')).toHaveCount(1);
 expect(await snapshot(page)).toEqual(before);
});
