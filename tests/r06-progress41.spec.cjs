const {test,expect}=require('@playwright/test');
test.use({viewport:{width:390,height:820},hasTouch:true,isMobile:true});
const date='2026-03-08',order={id:'p',name:'Учебный проект',date,status:'В работе',parent:null};
const sale=(id,name,qty,unit='п/м',done=false)=>({id,name,qty,unit,done,kind:'accrual',orderId:'p',
 date,amount:qty*1000,price:1000,wageRateOverride:300});
const type={id:'t',name:'Тип А',mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,count:2,
 parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,
  geometry:'straight',length:i===2?2500:1500,depth:200}))};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,journal,orders=[order]){
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },{schemaVersion:10,devProjectsV1:true,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open=p]').tap();
 return page.locator('#ot-order-card');
}

for(const width of [320,390,430])test('Общий метраж не зависит от единицы ввода · '+width,async({page})=>{
 await page.setViewportSize({width,height:780});
 const card=await open(page,[sale('a','Белые откосы',11),
  {...sale('b','Подготовка',25,'п/м',true),orderId:'section'}],
  [{...order,windowTypes:[type]},{...order,id:'section',name:'Этаж',parent:'p'}]);
 const before=await read(page);
 await expect(card.locator('#r06-work-value')).toHaveText('69%');
 await card.locator('[data-r06-go=progress]').tap();
 const check=async unit=>{
  await expect(card.locator('button[data-progress-unit='+unit+']')).toHaveAttribute('aria-pressed','true');
  await expect(card.locator('#r06-percent')).toHaveText('По метрам · 69%');
  await expect(card.locator('#r06-done')).toHaveText('25 / 36 п.м.');
  await expect(card.locator('#r06-left')).toHaveText('11 п.м.');
  await expect(card.locator('#r06-partial')).toContainText('Конструкции · 0 / 2 шт.');
  await expect(card.locator('#r06-partial')).toBeInViewport();
  expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
 };
 await check('constructions');
 await card.locator('button[data-progress-unit=metres]').tap();await check('metres');
 await card.locator('button[data-progress-unit=constructions]').tap();
 const row=card.locator('[data-work-id=a]'),input=row.locator('[data-progress-fact]');
 await row.locator('.r06-work-row').tap();
 await row.locator('[data-progress-step="1"]').tap();await expect(input).toHaveValue('1');
 await row.locator('[data-progress-step="-1"]').tap();await expect(input).toHaveValue('');
 await input.fill('2');await expect(input).toHaveValue('2');
 await check('constructions');
 expect(await read(page)).toEqual(before);
});

test('Несопоставимые работы не создают общий процент или зелёную шкалу',async({page})=>{
 const card=await open(page,[sale('a','Подготовка',11,'п/м',true),sale('b','Разгрузка',1,'усл.')]);
 const before=await read(page);
 await expect(card.locator('#r06-work-value')).toHaveText('—');
 await expect(card.locator('#r06-work-bar')).toBeHidden();
 await card.locator('[data-r06-go=progress]').tap();
 await expect(card.locator('#r06-percent')).toHaveText('Нет общего объёма');
 await expect(card.locator('#r06-bar')).toBeHidden();
 await expect(card.locator('#r06-partial')).toContainText('Только работы в метрах');
 await expect(card.locator('#r06-done')).toHaveText('11 / 11 п.м.');
 await expect(card.locator('#r06-work-stats')).not.toContainText('100%');
 expect(await read(page)).toEqual(before);
});

test('Отмена, возврат в работу и закрытие заказа разделены, подтверждение остаётся обязательным',async({page})=>{
 const card=await open(page,[sale('work','Откосы',11,'п/м',true),
  {id:'paid',kind:'payment',orderId:order.id,date,amount:11000,account:'Наличные',done:true,paid:true}]);
 const original=await read(page),status=card.locator('#oc-status');
 const menu=page.locator('dialog.oc-picker[open]');
 const action=name=>menu.getByRole('button',{name,exact:true});
 const accept=async(name,value)=>{
  await status.tap();
  page.once('dialog',d=>d.accept('Проверено'));await action(name).tap();
  await expect(status).toHaveText(value);
 };
 await accept('Исполнено · Доступно','Исполнено');
 const accepted=await read(page);
 await status.tap();
 await expect(menu.getByRole('button')).toHaveText(['Закрыть заказ','Вернуть в работу','Отмена']);
 await action('Отмена').tap();await expect(menu).toHaveCount(0);
 expect(await read(page)).toEqual(accepted);
 await status.tap();
 page.once('dialog',d=>d.dismiss());await action('Закрыть заказ').tap();
 expect(await read(page)).toEqual(accepted);
 await action('Отмена').tap();
 await accept('Вернуть в работу','В работе');
 await accept('Исполнено · Доступно','Исполнено');
 await accept('Закрыть заказ','Закрыто');
 const after=await read(page);
 expect(after.orders[0].statusHistory.map(h=>h.to)).toEqual(['Исполнено','В работе','Исполнено','Закрыто']);
 expect(after.journal).toEqual(original.journal);
 await page.reload();expect(await read(page)).toEqual(after);
});
