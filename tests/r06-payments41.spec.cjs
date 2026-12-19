'use strict';
const {test,expect}=require('@playwright/test');
test.use({isMobile:true,hasTouch:true,timezoneId:'Europe/Moscow'});
const order={id:'p',name:'Учебный проект',date:'2026-03-08',status:'В работе',parent:null};
const work={id:'w',orderId:'p',date:order.date,kind:'accrual',name:'Откосы',qty:11,unit:'п/м',
 price:1000,amount:11000,done:false,wageRateOverride:300};
const receipt=(id,paid)=>({id,orderId:'p',date:order.date,kind:'payment',name:'Оплата заказчика',purpose:'Аванс',
 amount:5000,qty:1,unit:'шт',price:5000,account:'Наличные',paid,done:paid});
const journal=p=>p.evaluate(()=>window.otDatabaseSnapshot().journal);
async function start(p,orders,journal,width=360,target='p'){
 await p.setViewportSize({width,height:700});
 await p.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },{schemaVersion:12,devProjectsV1:true,orders,journal});
 await p.goto('http://127.0.0.1:8080/');
 if(!await p.locator('[data-orders-open=p]').isVisible()){
  await p.locator('#ot-status-summary').tap();
  await p.locator('#ot-status-chips [data-value=all]').tap();
 }
 if(target!=='p'&&!await p.locator('[data-orders-open='+target+']').isVisible())await p.locator('[data-orders-kids=p]').tap();
 await p.locator('[data-orders-open='+target+']').tap();
 const card=p.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Финансы',exact:true}).tap();
 return card;
}
for(const width of [320,390])test('R06 plan and confirm the same receipt once at '+width,async({page:p})=>{
 const card=await start(p,[order],[work],width);
 const pay=card.getByRole('button',{name:'Внести оплату',exact:true});
 await expect(pay).toBeInViewport();
 await expect(card.locator('#oc-cash-panel')).toBeHidden();
 await card.locator('#r06-money-tools').tap();
 await expect(pay).toHaveCount(1);
 await expect(card.locator('#oc-cash-panel')).toBeVisible();
 await card.locator('#r06-money-tools').tap();
 await pay.tap();
 const modal=p.locator('#az-modal'),save=modal.locator('#az-save');
 await expect(save).toHaveAccessibleName('Запланировать оплату');
 await modal.locator('#az-amount').fill('5000');
 await modal.getByRole('button',{name:'Получено',exact:true}).tap();
 await expect(save).toHaveText('Записать поступление');
 await modal.locator('#az-status-toggle').tap();
 await modal.locator('[data-status=pending]').tap();
 await expect(save).toHaveText('Запланировать оплату');
 expect(await journal(p)).toHaveLength(1);
 await save.tap();await expect(modal).toBeHidden();
 const before=await journal(p);
 expect(before).toHaveLength(2);
 expect(before[1]).toMatchObject({kind:'payment',amount:5000,paid:false,done:false});
 const paid=card.locator('[data-oc-fin=payments]');
 await expect(paid.locator('b')).toHaveText('0 ₽');
 await expect(paid).toContainText('Ожидается 5 000 ₽');
 await expect(card.locator('[data-oc-fin=receivable] b')).toHaveText('11 000 ₽');
 await paid.tap();
 const app=p.locator('#az-app');
 await expect(app.locator('[data-toggle="Доходы"]')).toContainText('0 ₽');
 await expect(app.locator('.az-receipt-heading')).toContainText('Ожидается 5 000 ₽');
 await expect(app.locator('.az-receipts .az-amount')).toHaveText('5 000 ₽');
 await app.getByText('Подтвердить поступление',{exact:true}).tap();
 await expect(app.locator('.az-confirm-receipt')).toHaveCount(0);
 await expect(app.locator('[data-toggle="Доходы"]')).toContainText('5 000 ₽');
 await expect(app.locator('.az-receipts .az-amount')).toHaveText('+5 000 ₽');
 const after=await journal(p);
 expect(after).toHaveLength(2);
 expect(after[0]).toEqual(before[0]);
 expect(after[1]).toMatchObject({id:before[1].id,paid:true,done:true,amount:5000});
 await p.reload();expect(await journal(p)).toEqual(after);
});
test('R06 tree and flat list separate equal planned and received amounts, edit keeps the ID',async({page:p})=>{
 const card=await start(p,[order],[work,receipt('one',false),receipt('two',true)],320);
 await card.locator('[data-oc-fin=payments]').tap();
 const app=p.locator('#az-app');
 for(const mode of ['tree','list']){
  await app.locator('[data-mode='+mode+']').tap();
  const groups=app.locator('.az-receipts');
  await expect(groups).toHaveCount(2);
  await expect(groups.locator('.az-receipt-heading .az-num')).toHaveText(['5 000 ₽','5 000 ₽']);
  await expect(groups.locator('.az-amount')).toHaveText(['5 000 ₽','+5 000 ₽']);
  await expect(groups.first().locator('.az-receipt-heading')).toContainText(/ожидается/i);
  await expect(groups.last().locator('.az-receipt-heading')).toContainText(/получено/i);
  const colors=await groups.locator('.az-amount').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).color));
  expect(colors[0]).not.toBe(colors[1]);
  await expect(app.locator('#az-content')).not.toContainText('10 000 ₽');
  expect(await app.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 }
 await app.locator('.az-grow[data-edit=one]').tap();
 const modal=p.locator('#az-modal'),save=modal.locator('#az-save');
 await expect(save).toHaveText('Сохранить план оплаты');
 await modal.locator('#az-status-toggle').tap();
 await modal.locator('[data-status=confirmed]').tap();
 await expect(save).toHaveText('Записать поступление');
 await save.tap();await expect(modal).toBeHidden();
 await expect(app.locator('.az-receipt-heading .az-num')).toHaveText('10 000 ₽');
 expect((await journal(p)).filter(t=>t.kind==='payment').map(t=>[t.id,t.paid,t.amount])).toEqual([['one',true,5000],['two',true,5000]]);
});
test('R06 receipt in a child opens the settlement project and does not duplicate its action',async({page:p})=>{
 const child={...order,id:'s',name:'Секция',parent:'p'};
 const card=await start(p,[order,child],[{...work,orderId:'s'}],320,'s');
 const pay=card.getByRole('button',{name:/Внести оплату/});
 await expect(pay).toHaveCount(1);
 await card.locator('#r06-money-tools').tap();
 await expect(pay).toHaveCount(1);
 await pay.tap();
 await expect(p.locator('#az-project')).toHaveValue('p');
 await p.locator('#az-amount').fill('1000');
 await p.locator('#az-modal').getByRole('button',{name:'Получено',exact:true}).tap();
 await p.locator('#az-save').tap();await expect(p.locator('#az-modal')).toBeHidden();
 expect((await journal(p)).filter(t=>t.kind==='payment')).toEqual([expect.objectContaining({orderId:'p',paid:true,amount:1000})]);
});
test('R06 closed order hides the receipt shortcut in both views',async({page:p})=>{
 const card=await start(p,[{...order,status:'Закрыто'}],[{...work,done:true},{...receipt('paid',true),amount:11000,price:11000}]);
 const before=await journal(p);
 const pay=card.getByRole('button',{name:/Внести оплату/});
 await expect(pay).toHaveCount(0);
 await card.locator('#r06-money-tools').tap();await expect(pay).toHaveCount(0);
 await card.locator('#r06-expand').tap();await expect(pay).toHaveCount(0);
 expect(await journal(p)).toEqual(before);
});
