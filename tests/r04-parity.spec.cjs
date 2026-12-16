const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
const snapshot=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,custom=()=>{}){
 const data=structuredClone(fixture);
 custom(data,data.orders[0]);
 await page.addInitScript(data=>{
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(data));
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
 },data);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return key=>chooseCardView(page,key,'tap');
}
test('Settled tax is disclosed separately and is not labelled as pre-tax profit',async({page})=>{
 const choose=await open(page,db=>{
  const line={orderId:'calc-ui-r04',date:'2026-03-20'};
  db.journal=[
   {...line,id:'work',kind:'accrual',name:'Откосы',amount:1000,qty:1,price:1000,unit:'п/м',done:true},
   {...line,id:'tax',kind:'tax',name:'Налог',amount:100,done:true,paid:true},
   {...line,id:'planned-tax',kind:'tax',name:'Плановый налог',amount:43,done:false,paid:false}
  ];
 });
 const before=await snapshot(page);
 await choose('finance');
 const panel=page.locator('#oc-cash-panel');
 await expect(panel.locator('.oc-r04-pair').filter({hasText:'В том числе налог'})).toContainText('100 ₽');
 await expect(panel.locator(':scope > .oc-r04-result')).toContainText('Фактическая прибыль по журналу900 ₽');
 await expect(panel.getByText('Фактическая прибыль до налогов')).toBeHidden();
 expect(await snapshot(page)).toEqual(before);
});
test('Manual checks use separate material rows and never change the journal or saved offer',async({page})=>{
 const choose=await open(page);
 const before=await snapshot(page);
 const supply=page.locator('#oc-supply'),cash=page.locator('#oc-cash-panel');
 const manual=h=>h.getByRole('button',{name:/Вручную/}).first().tap();
 await choose('supply');await manual(supply);
 await supply.locator('[data-reading="0"]').fill('1,25');
 await supply.locator('[data-reading="1"]').fill('120');
 const select=supply.getByLabel('Позиция');
 await select.selectOption('1');await expect(supply.locator('[data-reading="0"]')).toHaveValue('');
 await supply.locator('[data-reading="0"]').fill('3');
 await select.selectOption('0');await expect(supply.locator('[data-reading="0"]')).toHaveValue('1,25');
 await expect(supply.locator('tbody tr').nth(1)).toContainText('3 м²');
 await supply.getByRole('button',{name:'Общий склад'}).tap();
 await expect(supply.locator('tbody tr').first()).not.toContainText('1,25');
 await choose('finance');await manual(cash);
 const input=i=>cash.locator('[data-reading="'+i+'"]');
 const form=cash.locator('.r04-check');
 await input(0).fill('1000');await expect(form.locator('.oc-r04-pair strong').first()).toHaveText('—');
 await input(1).fill('10,50');await input(2).fill('1000');await input(3).fill('600');
 await expect(form).toContainText('989,50 ₽');
 await expect(form).toContainText('1 535,50 ₽');
 await expect(form.locator('.oc-r04-result strong')).toHaveText('400,00 ₽');
 await input(3).fill('-12');await expect(input(3)).toHaveAttribute('aria-invalid','true');
 await page.locator('#oc-draft-copy button').tap();
 await expect(page.locator('#oc-draft-copy [role=status]')).toContainText('Проверьте');
 await input(3).fill('0');await page.locator('#oc-draft-copy button').tap();
 const text=await page.evaluate(()=>window.copied);
 expect(text).toContain('1,25');expect(text).toContain('10,50');expect(text).toContain('без проведения');
 await choose('supply');await manual(supply);await expect(supply.locator('[data-reading="0"]')).toHaveValue('1,25');
 await choose('finance');await expect(input(1)).toHaveValue('10,50');
 await form.getByRole('button',{name:'Очистить поля'}).tap();
 await expect(input(1)).toHaveValue('');
 await cash.getByRole('button',{name:'Журнал',exact:true}).tap();
 await expect(cash.getByRole('button',{name:/Внести оплату/})).toBeVisible();
 expect(await snapshot(page)).toEqual(before);
});
test('A same-name material with another unit cannot open an unrelated stock receipt',async({page})=>{
 const choose=await open(page,(_,o)=>{o.importedCostsV1[3][0]='Сэндвич-панель';o.importedCostsV1[3][1]='кг';});
 await page.evaluate(()=>{
  const m=window.otMaterialCore.read().items.find(m=>m.name==='Сэндвич-панель');
  const t={id:'supply-test',kind:'purchase',qty:3,unit:m.unit,price:25,amount:75,paid:true,done:true,stockReceived:false,
   location:'Основной склад',date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...t,...window.otMaterialCore.bind(t,m.id,null)});
 });
 const before=await snapshot(page);await choose('supply');
 await page.locator('#oc-supply .oc-r04-field button').first().tap();
 await expect(page.locator('#oc-order-purchase').getByLabel('Материал',{exact:true})).toHaveValue('');
 await expect(page.locator('#az-modal')).toBeHidden();
 expect(await snapshot(page)).toEqual(before);
});
test('Focused transport and sheet summary retain the detailed controls',async({page})=>{
 const choose=await open(page);const before=await snapshot(page);
 await choose('costs');
 const count=page.locator('[data-cc-field=transport-7-2]');
 const price=page.locator('[data-cc-field=transport-7-3]');
 await expect(count).toBeHidden();await expect(price).toBeVisible();await price.fill('250');
 await expect(page.locator('.r04-cost-total')).toHaveText('1 452,50 ₽');
 await page.getByText('Указать количество',{exact:true}).tap();await expect(count).toHaveValue('1');
 await count.fill('2');await expect(page.locator('.r04-cost-total')).toHaveText('1 702,50 ₽');
 await page.getByRole('button',{name:'Отменить правки'}).tap();
 await choose('cut');
 const panel=page.locator('dialog[data-order-cut][open]');
 await expect(panel.locator('.cut-index')).toBeVisible();await expect(panel.locator('[data-cut-map] svg').first()).toBeHidden();
 await panel.getByText('Открыть раскрой и эскизы',{exact:true}).tap();
 await expect(panel.locator('[data-cut-map] svg').first()).toBeVisible();
 await page.goBack();expect(await snapshot(page)).toEqual(before);
});
