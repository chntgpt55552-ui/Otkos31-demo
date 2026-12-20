'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const key='otkos31_orders_alzex_one_journal_v1';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
async function open(page,db){
 await page.addInitScript(({key,db})=>{
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(db));
 },{key,db});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-orders-status').evaluate(n=>{
  n.value='all';n.dispatchEvent(new Event('change',{bubbles:true}));
 });
}
for(const closed of [true,false]){
 test('P0 · repeated access to full calculation, closed parent = '+closed,async({page})=>{
  const db=structuredClone(reference),order=db.orders[0];
  Object.assign(order,{parent:'top',status:'Исполнено'});
  db.orders.unshift({id:'top',name:'Проект',status:closed?'Закрыто':'В работе',parent:null,date:order.date});
  db.journal[0].done=true;db.journal[1].amount=56391;
  await open(page,db);
  const before=await read(page);
  await page.locator('[data-orders-kids=top]').click();
  await page.locator('[data-orders-open="training-1024"]').click();
  await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await page.locator('[data-r30-toggle=target]').click();
  await page.locator('.r30-link[data-site-action=native-cost-other]').click();
  const sheet=page.locator('#oc-sheet');
  const rate=sheet.locator('input[aria-label^="Ставка"]:visible');
  if(closed){
   await expect(rate).toHaveCount(0);
   await expect(sheet.getByRole('button',{name:'Сохранить изменения'})).toHaveCount(0);
  }else{
   await expect(rate).toHaveValue('350');
   await rate.fill('333');
   await sheet.getByRole('button',{name:'Сохранить изменения'}).click();
  }
  await page.reload();
  const saved=await read(page);
  if(closed)expect(saved).toEqual(before);
  expect(saved.journal).toEqual(before.journal);
  expect(saved.orders[1].importedCostsV1[6][3]).toBe(closed?350:333);
 });
}
for(const scenario of ['plan','accrual','expense']){
 test('P0 · separate budget and unreconciled ledger · '+scenario,async({page})=>{
  const db=structuredClone(reference);
  if(scenario==='plan')db.journal=[];
  if(scenario==='expense')db.journal.push({id:'fee',orderId:'training-1024',date:'2026-12-19',kind:'expense',
   done:true,paid:true,amount:1000,account:'Наличные',name:'Расход'});
  await open(page,db);
  const before=await read(page);
  const profit=page.locator('#ot-v62-summary .wide');
  await expect(profit.locator('strong')).toHaveText(scenario==='plan'?'24 281 ₽':'—',{timeout:1500});
  await expect(profit).toContainText(scenario==='plan'?'КП':'сверк');
  const totals=await page.evaluate(()=>{
   const id='training-1024',joint=window.otJointAnalytics(id);
   return [window.otFinancialSummary(id).finalMargin,window.otFinancialSummary().finalMargin,
    window.otHomeData().finance.finalMargin,joint.summary.finalMargin,joint.rows[0].summary.finalMargin,
    joint.rows[0].profit.forecast,window.otCompanyProfitAudit().orders.find(o=>o.orderId===id).forecast];
  });
  for(const result of totals)expect(result).toBe(scenario==='plan'?24281:null);
  await page.locator('[data-orders-open="training-1024"]').click();
  await expect(page.locator('#ot-site-host')).toContainText('24 281 ₽');
  expect(await read(page)).toEqual(before);
 });
}
for(const expense of [0,1000]){
 test('P0 · unapproved quote cannot turn revenue into profit · '+expense,async({page})=>{
  const db=structuredClone(reference);
  delete db.orders[0].quoteVersionsV1;
  if(expense)db.journal.push({id:'extra',orderId:db.orders[0].id,kind:'expense',date:db.orders[0].date,
    done:true,paid:true,amount:expense,account:'Наличные',name:'Расход'});
  await open(page,db);
  const before=await read(page);
  await page.locator('[data-orders-open="training-1024"]').click();
  await page.getByRole('tab',{name:'Финансы',exact:true}).click();
  await page.locator('[data-site-action=native-finance]').click();
  await expect(page.locator('#oc-full')).toContainText('Прогноз прибыли —',{timeout:1500});
  await expect(page.locator('[data-profit-basis]')).toContainText('до сверки');
  expect(await read(page)).toEqual(before);
 });
}
test('P0 · a journal expense under a closed parent cannot be posted from the inline editor',async({page})=>{
 const db=structuredClone(reference),order=db.orders[0];
 Object.assign(order,{parent:'root',status:'Исполнено'});
 db.orders.unshift({id:'root',name:'Проект',status:'Закрыто',date:order.date,parent:null});
 db.journal[0].done=true;db.journal[1].amount=56391;
 await open(page,db);
 const before=await read(page);
 await page.locator('[data-orders-kids=root]').click();
 await page.locator('[data-orders-open="training-1024"]').click();
 await page.getByRole('tab',{name:'Финансы',exact:true}).click();
 await page.locator('[data-site-action=native-ledger]').click();
 await page.locator('#oc-operation-menu summary').click();
 await page.locator('#oc-operation-menu [data-oc-route="quick:expense"]').click();
 await page.locator('#az-name').selectOption({label:'Монтаж белых откосов'});
 await page.locator('#az-amount').fill('1000');
 await page.locator('#az-status-toggle').click();
 await page.getByText('✓ Оплачено',{exact:true}).click();
 await page.locator('#az-save').click();
 await expect(page.locator('#az-error')).toContainText('закрытый проект');
 await page.reload();
 expect(await read(page)).toEqual(before);
});
