'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const key='otkos31_orders_alzex_one_journal_v1';
const db=()=>structuredClone(reference);
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
const card=p=>p.locator('#ot-order-card');
const tab=(p,name)=>card(p).getByRole('tab',{name,exact:true}).click();
const site=p=>card(p).locator('.site-page');
const open=async(p,data=db(),list=false)=>{
 await p.addInitScript(({key,data})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
 },{key,data});
 await p.addInitScript(()=>localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
  materialsV1:[{id:'p',name:'F-профиль',unit:'п.м'}]})));
 await p.goto('http://127.0.0.1:8080/');
 if(!list)await p.locator('[data-orders-open="training-1024"]').click();
};
const goal=async(p,value)=>{
 await tab(p,'Расчёт');
 await site(p).locator('[data-r30-toggle=target]').click();
 await site(p).locator('[data-r30-goal]').fill(value);
};
const work=async p=>{
 await tab(p,'Ход работ');
 await card(p).getByLabel('Факт за период · Гостиная · шт.',{exact:true}).fill('1');
};
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
test('P1 · conflicting tabs retain the rejected value and show the actual cause',async({page,context})=>{
 const next=await context.newPage();
 await open(page);await open(next);
 await goal(page,'35');await goal(next,'25');
 await site(page).locator('[data-r30-save]').click();
 await site(next).locator('[data-r30-save]').click();
 expect(await site(next).locator('[data-r30-feedback]').innerText()).toMatch(/в другой вкладке/);
 await expect(site(next).locator('[data-r30-goal]')).toHaveValue('25');
 expect(await next.evaluate(k=>JSON.parse(localStorage.getItem(k)).orders[0].pricingScenarioV1.simple.value,key)).toBe(35);
 next.once('dialog',d=>d.accept());
 await site(next).getByRole('button',{name:'Перечитать заказ'}).click();
 await expect(site(next).locator('[data-r30-goal]')).toHaveValue('35');
 await expect(site(next).locator('[data-r30-goal]')).toBeVisible();
});
for(const condition of ['empty','plan','done','zero']){
 test('P1 · manual estimate and demand · '+condition,async({page})=>{
  const data=db(),{id,date,name,status}=data.orders[0];
  data.orders=[{id,date,name,status,parent:null}];
  if(condition==='zero')data.orders[0].importedCostsV1=[['F-профиль','п.м',36,0]];
  data.journal=['plan','done'].includes(condition)?[{id:'plan',materialId:'p',orderId:id,kind:'materialPlan',date,
   name:'F-профиль',qty:36,unit:'п.м',price:117,amount:4212,done:condition==='done'}]:[];
  await open(page,data);
  const before=await read(page);
  await tab(page,'Материалы');
  const body=(await site(page).innerText()).replace(/\s/g,' ');
  if(condition==='plan')expect.soft(body).toMatch(/План из журнала/);
  if(condition==='done')expect.soft(body).not.toContain('Дефицит');
  if(condition==='plan')expect.soft(body).toContain('4 212');
  await tab(page,'Расчёт');
  expect(await site(page).locator('[data-r30-toggle=materials] b').innerText()).toBe(condition==='zero'?'0 ₽':'—');
  expect(await read(page)).toEqual(before);
 });
}
test('P1 · same name, incompatible units exclude only the offending row',async({page})=>{
 const data=db();
 data.orders[0].importedCostsV1.push(['F-профиль','шт.',2,117]);
 await open(page,data);await tab(page,'Материалы');
 const lines=site(page).locator('.material-details').filter({hasText:'F-профиль'});
 expect(await lines.count()).toBe(2);
 expect.soft(await lines.first().textContent()).toContain('На складе');
 expect(await lines.last().textContent()).toMatch(/единиц/);
 await site(page).getByRole('button',{name:'Сформировать закупку'}).click();
 const request=page.locator('dialog[open]');
 expect((await request.innerText()).replace(/\s/g,' ')).toMatch(/F-профиль[^\n]*2 шт\./);
});
test('P1 · settlement groups, filter and customer refund reconcile',async({page})=>{
 const data=db(),payment=data.journal[1];
 data.journal.push({...payment,id:'future',amount:38391,paid:false,done:false},
  {...payment,id:'refund',kind:'customerRefund',name:'Возврат',amount:3500,paymentId:payment.id,comment:'Сверка'});
 await open(page,data);await tab(page,'Финансы');
 const amounts=(await site(page).locator('.money-fields').innerText()).replace(/\s/g,' ');
 for(const s of ['18 000','3 500','14 500','41 891','0 ₽'])expect.soft(amounts).toContain(s);
 const summary=site(page).locator('.tree-group summary').filter({hasText:'Оплата заказчика'});
 for(const [filter,want,skip] of [['all','18 000','56 391'],['posted','18 000','38 391'],['pending','38 391','18 000']]){
  await site(page).getByLabel('Исполнение транзакций').selectOption(filter);
  const text=(await summary.innerText()).replace(/\s/g,' ');
  expect.soft(text).toContain(want);expect.soft(text).not.toContain(skip);
  if(filter==='all')expect.soft(text).toContain('38 391');
 }
 expect((await read(page)).journal.filter(t=>t.kind==='customerRefund')).toHaveLength(1);
});
test('P1 · partial accrual leaves the price, divisors and debt independent',async({page})=>{
 const data=db();Object.assign(data.journal[0],{amount:20000,qty:1,price:20000});
 await open(page,data);
 expect((await card(page).locator('.metric>strong').nth(1).innerText()).replace(/\s/g,' ')).toBe('56 391 ₽');
 await expect(card(page).locator('.metric>strong').last()).toHaveText('2 000 ₽');
 await expect(card(page).locator('.metric-unit')).toHaveText('7 048,88 ₽/констр.');
 await expect(card(page).locator('.metrics')).toContainText('20 000 ₽');
});
for(const terms of [{fee:16,vat:22},{pricingVolumeV1:{simple:{metres:40,openings:10}}}]){
 test('P1 · distinguish approved and draft terms · '+Object.keys(terms)[0],async({page})=>{
  const data=db();Object.assign(data.orders[0].quoteDraftsV1,terms);
  await open(page,data);await tab(page,'Расчёт');
  await site(page).locator('[data-r30-toggle=sale]').click();
  const sale=(await site(page).locator('[data-r30-body=sale]').innerText()).replace(/\s/g,' ');
  expect(sale).toContain('КП №1');expect(sale).toContain('Черновик КП');
  for(const s of terms.fee?['16 %','22 %']:['33,26 п.м','40 п.м','10 констр','8 констр'])expect(sale).toContain(s);
  expect((await read(page)).orders[0].quoteVersionsV1).toEqual(reference.orders[0].quoteVersionsV1);
 });
}
test('P1 · veto format switch and preview without discarding progress',async({page})=>{
 await open(page);await work(page);await tab(page,'КП');
 const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss();});
 const mode=site(page).locator('select[data-site-quote-mode]');
 await mode.selectOption('extended');
 expect.soft(await mode.inputValue()).toBe('simple');
 await site(page).locator('[data-site-action=native-quote-doc]').click();
 expect(dialogs).toHaveLength(1);
 await expect(page.locator('dialog[open].r05-q-dialog')).toBeVisible();
 await page.locator('dialog[open].r05-q-dialog').evaluate(d=>d.close());
 await tab(page,'Ход работ');
 await expect(card(page).getByLabel('Факт за период · Гостиная · шт.',{exact:true})).toHaveValue('1');
});
test('P1 · reload preserves all seven site tabs and the selected editor',async({page})=>{
 await open(page);
 for(const label of ['Обзор','Расчёт','Ход работ','Материалы','Финансы','КП','Документы']){
  await tab(page,label);
  if(label==='Расчёт')await site(page).locator('[data-r30-toggle=other]').click();
  await page.reload();
  if(label==='Расчёт')await expect(site(page).locator('[data-r30-body=other]')).toBeVisible();
  expect.soft(await card(page).locator('.tabs .current').innerText()).toBe(label);
  if(!['Обзор','Ход работ'].includes(label))expect.soft(await site(page).isVisible(),label).toBeTruthy();
 }
});
test('P1 · inherited customer matches the displayed child, without duplicating debt',async({page})=>{
 const data=db(),top=data.orders[0];
 data.orders.push({id:'floor',parent:top.id,name:'Этаж 1',status:top.status,date:top.date});
 await open(page,data,true);
 const search=page.locator('#ot-orders-query');
 await search.fill('Этаж 1');
 await expect(page.locator('[data-orders-open=floor]')).toBeVisible();
 await search.fill(top.counterparty);
 expect(await page.locator('#ot-orders-counter').textContent()).toBe('2');
 await expect(page.locator('[data-orders-open=floor]')).toBeVisible();
 await expect(page.locator('#ot-v62-summary strong').first()).toHaveText('38 391 ₽');
});
for(const item of ['work','goal','stale']){
 test('P1 · offer recovery of unposted inputs only for a matching revision · '+item,async({page})=>{
  await open(page);
  const before=await read(page);
  await work(page);
  if(item!=='work')await goal(page,'35');
  if(item==='stale')await page.evaluate(k=>{
   const data=JSON.parse(localStorage.getItem(k));
   data.orders[0].comment='Внешняя правка';localStorage.setItem(k,JSON.stringify(data));
  },key);
  await page.reload();
  const restore=card(page).getByRole('button',{name:'Восстановить ввод',exact:true});
  if(item==='stale'){
   await expect(card(page).getByText(/Ввод не восстановлен/)).toBeVisible();
   await expect(restore).toHaveCount(0);
   expect((await read(page)).journal).toEqual(before.journal);
   return;
  }
  await expect(restore).toBeVisible();
  expect(await read(page)).toEqual(before);
  await restore.click();
  if(item==='goal'){
   await expect(site(page).locator('[data-r30-goal]')).toHaveValue('35');
   await site(page).locator('[data-r30-undo]').click();
  }
  await tab(page,'Ход работ');
  await expect(card(page).getByLabel('Факт за период · Гостиная · шт.',{exact:true})).toHaveValue('1');
  expect(await read(page)).toEqual(before);
  await card(page).getByLabel('Факт за период · Гостиная · шт.',{exact:true}).fill('');
  await page.reload();await expect(restore).toHaveCount(0);
 });
}
test('P1 · failed storage write does not clear a draft or falsify success',async({page})=>{
 await open(page);
 const before=await read(page);
 await goal(page,'35');
 await page.evaluate(k=>{
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(name,value){
   if(name===k)throw new DOMException('Запись заблокирована','QuotaExceededError');
   return original.call(this,name,value);
  };
 },key);
 await site(page).locator('[data-r30-save]').click();
 await expect(site(page).locator('[data-r30-goal]')).toHaveValue('35');
 await expect(site(page).locator('[data-r30-feedback]')).toHaveText(/запис|сохран|хранилищ|памяти/i);
 expect(await read(page)).toEqual(before);
});
for(const variant of ['sills','draft']){
 test('P0 · unlinked accrual with only '+variant+' keeps the forecast unknown',async({page})=>{
  const data=db(),{id,name,date,parent,status,importedSillsV1,quoteDraftsV1}=data.orders[0];
  data.orders=[{id,name,date,parent,status,...(variant==='sills'?{importedSillsV1}:{quoteDraftsV1})}];
  await open(page,data,true);
  await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—');
  expect(await page.evaluate(id=>window.otFinancialSummary(id),id)).toMatchObject({accrued:56391,forecastReview:true,finalMargin:null});
  await page.locator('[data-orders-open="training-1024"]').click();
  await tab(page,'Финансы');
  await site(page).locator('[data-site-action=native-finance]').click();
  await expect(page.locator('#oc-full')).toContainText('Прогноз прибыли —');
 });
}

for(const units of ['none','шт.','п.м']){
 test('P1 · journal plan total is in rubles, deficit only for compatible units · '+units,async({page})=>{
  const data=db(),{id,date,name,status}=data.orders[0];
  data.orders=[{id,date,name,status,parent:null}];
  const row={id:'p1',orderId:id,kind:'materialPlan',date,name:'F-профиль',
   qty:36,price:117,amount:4212,unit:'п.м',materialId:'p',done:false};
  data.journal=[row];
  if(units!=='none')data.journal.push({...row,id:'p2',qty:2,unit:units,amount:234});
  await open(page,data);
  const before=await read(page);
  await tab(page,'Материалы');
  const expected='План из журнала · '+(units==='none'?'4 212':'4 446')+' ₽';
  await expect(site(page)).toContainText(expected);
  await expect(site(page)).toContainText(units==='п.м'?'Общий дефицит 38 п.м':'−36 п.м');
  await expect(site(page).locator('.material-details').first()).toContainText('На складе');
  const supply=await page.evaluate(()=>{
   const {orders:[o],journal}=window.otDatabaseSnapshot();
   const {needs,excluded}=window.OtR05Supply.needsFor(o,journal);
   return [needs.map(n=>n.deficit),[...excluded].map(r=>[r.id,r.qty,r.unit])];
  });
  expect(supply).toEqual([[units==='п.м'?38:36],units==='шт.'?[['p2',2,'шт.']]:[]]);
  await tab(page,'Расчёт');
  await expect(site(page)).toContainText(expected);
  expect(await read(page)).toEqual(before);
 });
}

for(const expense of [0,1000]){
 test('P0 · journal-only material cost cannot be ignored after billing · '+expense,async({page})=>{
  const data=db(),{id,date,name,status}=data.orders[0];
  data.orders=[{id,date,name,status,parent:null}];
  data.journal=[data.journal[0],{id:'plan',orderId:id,materialId:'p',kind:'materialPlan',
   name:'F-профиль',qty:36,unit:'п.м',price:117,amount:4212,done:false,date}];
  if(expense)data.journal.push({id:'extra',orderId:id,date,kind:'expense',done:true,paid:true,
   amount:expense,account:'Наличные',name:'Расход'});
  await open(page,data,true);
  const old=await read(page);
  const totals=await page.evaluate(id=>[window.otFinancialSummary(id),window.otFinancialSummary(),
   window.otHomeData().finance,window.otJointAnalytics(id).summary],id);
  for(const result of totals)expect(result).toMatchObject({accrued:56391,forecastReview:true,finalMargin:null});
  await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—');
  await page.locator('[data-orders-open="training-1024"]').click();
  await tab(page,'Материалы');
  await expect(site(page)).toContainText('План из журнала · 4 212 ₽');
  await tab(page,'Финансы');
  await site(page).locator('[data-site-action=native-finance]').click();
  await expect(page.locator('#oc-full')).toContainText('Прогноз прибыли —');
  expect(await read(page)).toEqual(old);
 });
}
