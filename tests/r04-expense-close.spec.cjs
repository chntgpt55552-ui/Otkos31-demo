const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
const date='2026-01-03',location='Основной склад';
const order={id:'root',status:'Исполнено',name:'Учебный проект',date,parent:null};
const work={id:'sale',orderId:order.id,kind:'accrual',name:'Откосы',amount:1000,qty:1,price:1000,unit:'п/м',done:true,date};
const paid={id:'paid',orderId:order.id,kind:'payment',name:'Аванс',amount:1000,done:true,paid:true,account:'Наличные',date};
const foam={materialId:'foam',name:'Пена',unit:'шт.',date,price:100};
const plan={...foam,id:'need',orderId:order.id,kind:'materialPlan',qty:2,amount:200,done:false};
const purchase={...foam,id:'buy',orderId:null,kind:'purchase',qty:10,amount:1000,
 done:false,paid:false,stockReceived:true,stockReceivedOn:date,location};
const issue={...foam,id:'issue',orderId:order.id,kind:'stockOut',qty:2,amount:200,
 stockCost:200,location,done:true,materialFactor:1,materialBaseUnit:foam.unit};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const review=page=>page.locator('dialog.oc-expense-review[open]');
const close=page=>page.getByRole('button',{name:'Закрыть заказ',exact:true});
async function open(page,rows,orders=[order],payment=paid){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[{id:'foam',name:'Пена',unit:'шт.'}]}));
 },{schemaVersion:10,devProjectsV1:true,orders,journal:[work,payment,...rows]});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="Исполнено"]').click();
 await page.locator('[data-orders-open="root"]').click();
 await page.locator('#oc-status').click();
 return read(page);
}
async function confirm(page,button,before,reason){
 page.once('dialog',d=>d.accept('Проверено'));
 await button.click();
 await expect(page.locator('#oc-status')).toHaveText('Закрыто');
 const after=await read(page);
 expect(after.orders[0].statusHistory.at(-1)).toMatchObject({from:'Исполнено',to:'Закрыто',reason});
 expect(after.journal).toEqual(before.journal);
}
test('Zero consumption requires explicit review and original confirmation, neither cancellation writes',async({page})=>{
 const before=await open(page,[plan,purchase]);
 const dialog=review(page);
 await close(page).click();
 await expect(dialog).toContainText('План 200 ₽ · Списано с учётом возвратов 0 ₽');
 await expect(dialog).toContainText('Пена · без расхода');
 await expect(dialog).toContainText('План 2 шт. · Факт 0 шт.');
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await dialog.getByText('Вернуться к заказу').click();
 expect(await read(page)).toEqual(before);
 await page.locator('#oc-status').click();await close(page).click();
 const accept=dialog.getByText('Подтверждаю нулевой расход');
 page.once('dialog',d=>d.dismiss());await accept.click();
 expect(await read(page)).toEqual(before);
 await confirm(page,accept,before,'Подтверждён нулевой расход · Проверено');
});
test('Returns reduce consumption. A posted issue cannot cover two plan lines twice',async({page})=>{
 const back={...issue,id:'return',kind:'stockReturn',qty:1,amount:-100,stockCost:undefined,comment:"Излишек",returnOf:issue.id};
 const half={...plan,qty:1,amount:100};
 const before=await open(page,[half,{...half,id:'more'},purchase,issue,back]);
 await close(page).click();
 const dialog=review(page);
 await expect(dialog).toContainText('План 200 ₽ · Списано с учётом возвратов 100 ₽');
 await expect(dialog).toContainText('План 2 шт. · Факт 1 шт. · Возврат 1 шт.');
 await confirm(page,dialog.getByText('Подтверждаю расхождение'),before,'Подтверждено расхождение расхода с планом · Проверено');
});
test('A subproject issue does not cover the parent plan and unlinked materials stay visible',async({page})=>{
 const child={...order,id:'child',name:'Кухня',parent:order.id,status:'Закрыто'};
 await open(page,[plan,purchase,{...issue,orderId:child.id},{...plan,id:'tape',name:'Лента',materialId:undefined}], [order,child]);
 await close(page).click();
 await expect(review(page)).toContainText('Пена · без расхода');
 await expect(review(page)).toContainText('Лента · нет связи со складом');
 await expect(review(page).getByText('Подтверждаю нулевой расход')).toBeVisible();
});
for(const [name,rows] of [['legacy without materials',[]],['confirmed issues',[plan,purchase,issue]]]){
 test('Original close confirmation remains for '+name,async({page})=>{
  const before=await open(page,rows);
  await confirm(page,close(page),before,'Проверено');
  await expect(review(page)).toHaveCount(0);
 });
}
test('A debt still blocks closure before review',async({page})=>{
 const before=await open(page,[plan],[order],{...paid,amount:999});
 await expect(page.getByRole('button',{name:'Закрыть заказ · Заблокировано'})).toBeDisabled();
 await expect(page.locator('dialog[open]')).toContainText('Долг заказчика');
 expect(await read(page)).toEqual(before);
});
test('The review opens the regular issue editor without booking the planned quantity',async({page})=>{
 const before=await open(page,[plan,purchase]);
 await close(page).click();
 await review(page).getByText('Внести списание').click();
 await expect(page.locator('#az-kind')).toBeVisible();
 await expect(page.locator('#az-kind')).toHaveValue('stockOut');
 await expect(page.locator('#az-project')).toHaveValue(order.id);
 expect(await read(page)).toEqual(before);
 await page.locator('#az-modal-close').click();
 expect(await read(page)).toEqual(before);
});
test('A manually confirmed issue clears the warning exactly once for this order',async({page})=>{
 const before=await open(page,[plan,purchase]);
 await close(page).click();
 await review(page).getByText('Внести списание').click();
 await page.locator('#az-material').selectOption('foam');
 await expect(page.getByLabel('Откуда списать')).toHaveValue(location);
 await page.locator('#az-qty').fill('2');
 await page.locator('#az-status-toggle').click();
 await page.getByRole('button',{name:'✓ Списано',exact:true}).click();
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).toBeHidden();
 const posted=await read(page);
 expect(posted.journal).toHaveLength(before.journal.length+1);
 expect(posted.journal.at(-1)).toMatchObject({kind:'stockOut',orderId:'root',qty:2,materialId:'foam',done:true,stockCost:200,location});
 await page.locator('#oc-status').click();
 await confirm(page,close(page),posted,'Проверено');
});
test('A fully returned issue is zero and an unrelated issue cannot cover an unlinked same-name position',async({page})=>{
 const back={...issue,id:'return',kind:'stockReturn',qty:2,amount:-200,stockCost:undefined,comment:'Возврат',returnOf:issue.id};
 await open(page,[plan,purchase,issue,back]);
 await close(page).click();
 const dialog=review(page);
 await expect(dialog).toContainText('План 2 шт. · Факт 0 шт. · Возврат 2 шт.');
 await expect(dialog.getByText('Подтверждаю нулевой расход')).toBeVisible();
 const unlinked=await page.evaluate(({plan,issue})=>window.OtConstructorJournal.expenseReview(
  [{...plan,materialId:undefined},issue],plan.orderId),{plan,issue});
 expect(unlinked.zero).toBe(false);
 expect(unlinked.rows).toMatchObject([{planned:2,actual:0,linked:false},{planned:0,actual:2,linked:true}]);
});
test('A pending stock order still blocks closure and cannot be bypassed by confirming a difference',async({page})=>{
 const before=await open(page,[plan,purchase,{...issue,done:false,stockCost:undefined}]);
 await expect(page.getByRole('button',{name:'Закрыть заказ · Заблокировано'})).toBeDisabled();
 await expect(page.locator('dialog[open]')).toContainText('Не списаны материалы');
 await expect(review(page)).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('Over-plan material usage requires review before closing; confirming preserves all recorded costs',async({page})=>{
 const actual={...issue,qty:3,amount:300,stockCost:300};
 const before=await open(page,[plan,purchase,actual]);
 await close(page).click();
 const dialog=review(page);
 await expect(dialog).toContainText('Пена · выше плана');
 await expect(dialog).toContainText('План 2 шт. · Факт 3 шт. · Перерасход 1 шт.');
 await dialog.getByText('Вернуться к заказу').click();
 expect(await read(page)).toEqual(before);
 await page.locator('#oc-status').click();await close(page).click();
 await confirm(page,dialog.getByText('Подтверждаю расхождение'),before,'Подтверждено расхождение расхода с планом · Проверено');
});
