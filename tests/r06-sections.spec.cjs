const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page,width,setup){
 const db=structuredClone(fixture);
 setup(db,db.orders[0]);
 await page.setViewportSize({width,height:750});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 return page.locator('#ot-order-card');
}

for(const width of [320,390])test('R06 shares measurements, contacts and finance controls at '+width,async({page})=>{
 const card=await start(page,width,(db,o)=>{
  o.address='Учебный адрес';o.counterparty='Учебная организация';
  db.journal.push({id:'job',orderId:o.id,kind:'accrual',name:'Работа',qty:5,price:200,unit:'п/м',amount:1000,done:true});
 });
 const before=await read(page);
 const count=async value=>expect((await card.innerText()).split(value)).toHaveLength(2);
 await count('2 окна · 12 п.м.');
 await card.locator('#r06-windows>summary').click();
 await count('2 окна · 12 п.м.');
 await expect(card.locator('#oc-volume')).toBeVisible();
 await expect(card.locator('#oc-add-window')).toBeVisible();
 await card.locator('#r06-pass>summary').click();
 await count('Учебный адрес');
 await expect(card.locator('#r06-address')).toContainText('Учебная организация');
 await card.locator('#oc-management>summary').click();
 await count('Учебный адрес');
 const money=card.locator('#oc-console-finance'),tools=card.locator('#r06-money-tools');
 await money.click();
 const top=await tools.evaluate(b=>b.getBoundingClientRect().top);
 await tools.click();
 expect(await tools.evaluate(b=>b.getBoundingClientRect().top)).toBeCloseTo(top,0);
 await count('Мне должны');await count('Я должен');
 await expect(card.locator('#oc-tab-finance')).toBeHidden();
 await expect(card.getByRole('button',{name:/Внести оплату/})).toHaveCount(1);
 await expect(card.locator('#oc-cash-panel h2')).toHaveCount(0);
 await expect(card.locator('[data-view=analysis]')).toHaveCount(1);
 await card.locator('#oc-cash-panel [data-view=analysis]').click();
 await expect(card).toHaveAttribute('data-console-view','analysis');
 await money.click();
 await card.locator('#r06-expand').click();
 await expect(card.locator('#oc-console [data-view=analysis]')).toBeVisible();
 await expect(card.locator('#oc-cash-panel h2')).toBeVisible();
 await card.locator('#r06-expand').click();
 await card.locator('#r06-journal').click();
 await expect(card.locator('#az-app.az-inline')).toBeVisible();
 expect(await read(page)).toEqual(before);
});

test('R06 empty order has one add-measurement action and no fabricated debts',async({page})=>{
 const card=await start(page,360,(db,o)=>{db.orders=[{id:o.id,name:o.name,status:o.status}];});
 const before=await read(page);
 await card.locator('#r06-windows>summary').click();
 await expect(card.locator('#oc-add-window')).toBeVisible();
 expect((await card.innerText()).split('Ввести замеры')).toHaveLength(2);
 await card.locator('#oc-console-finance').click();
 await card.locator('#r06-money-tools').click();
 await expect(card.locator('#oc-summary b')).toHaveText(['—','—','—','—']);
 await expect(card.locator('#oc-cash-panel')).not.toContainText(/Мне должны|Я должен/);
 expect(await read(page)).toEqual(before);
});

test('R06 keeps gross and returned amounts distinct from net receipts and parent settlements',async({page})=>{
 const card=await start(page,360,(db,o)=>{
  db.orders.push({id:'child',name:'Учебный раздел',parent:o.id,status:o.status,address:'Адрес раздела'});
  const payment={id:'receipt',kind:'payment',orderId:o.id,amount:500,done:true,paid:true,account:'Наличные',date:'2026-03-01'};
  db.journal.push(payment,{...payment,id:'refund',kind:'customerRefund',paymentId:payment.id,amount:75,comment:'Частичный возврат'});
 });
 const before=await read(page);
 await card.locator('#oc-console-finance').click();
 await card.locator('#r06-money-tools').click();
 await expect(card.locator('[data-oc-fin=payments] b')).toHaveText('425 ₽');
 await expect(card.locator('#oc-cash-panel .oc-r04-field').first()).toContainText('500 ₽');
 await expect(card.locator('#oc-cash-panel .oc-r04-field').nth(1)).toContainText('75 ₽');
 await card.locator('#r06-back').click();
 await card.locator('#r06-children>summary').click();
 await card.locator('#r06-child-list').getByText('Учебный раздел').click();
 await card.locator('#r06-pass>summary').click();
 await expect(card.locator('#r06-address')).toHaveText('Адрес раздела');
 await card.locator('#oc-console-finance').click();
 await card.locator('#r06-money-tools').click();
 await expect(card.locator('[data-oc-fin=payments] b')).toHaveText('—');
 await expect(card.locator('#oc-cash-panel')).toContainText('Чистые поступления');
 await expect(card.locator('#oc-cash-panel')).toContainText('425 ₽');
 expect(await read(page)).toEqual(before);
});

test('R06 folding manual checks restores the four journal values without losing the check',async({page})=>{
 const card=await start(page,360,()=>{});
 const before=await read(page);
 await card.locator('#oc-console-finance').click();
 const tools=card.locator('#r06-money-tools'),summary=card.locator('#oc-summary');
 const values=await summary.locator('b').allTextContents();
 await tools.click();
 await card.getByRole('button',{name:'Вручную',exact:true}).click();
 const draft=card.locator('#oc-cash-panel [data-reading="0"]');
 await draft.fill('420');
 await expect(summary).toBeHidden();
 await tools.click();
 await expect(summary.locator('button:visible')).toHaveCount(4);
 await expect(summary.locator('b')).toHaveText(values);
 await tools.click();
 await expect(draft).toHaveValue('420');
 expect(await read(page)).toEqual(before);
});
