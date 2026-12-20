'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const date='2026-12-19';
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,db,full){
 await page.addInitScript(({db,full})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
  if(full){
   localStorage.setItem('ot_order_layout_v1','classic');
   localStorage.setItem('ot_order_card_view','full');
  }
  if(!localStorage.getItem('otkos31_tx_directories_v1'))
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({counterparty:['QA'],
    materialsV1:[{id:'p',name:'F-профиль',unit:'п.м'}]}));
 },{db,full});
 await page.goto('http://127.0.0.1:8080/');
 return read(page);
}
for(const mode of ['closed','ancestor','active']){
 test('P0 · joint quote preview and persistence · '+mode,async({page})=>{
  const db=structuredClone(reference),leaf=db.orders[0];
  leaf.parent='top';leaf.status='Исполнено';
  db.journal[0].done=true;
  db.journal[1].amount=56391;
  db.orders.unshift({id:'top',name:'Проект',date:leaf.date,parent:mode==='ancestor'?'grand':null,
   status:mode==='closed'?'Закрыто':mode==='ancestor'?'Исполнено':'В работе'});
  if(mode==='ancestor')db.orders.unshift({id:'grand',name:'Все работы',date:leaf.date,parent:null,status:'Закрыто'});
  const before=await open(page,db,true);
  await page.locator('#ot-orders-status').selectOption('all',{force:true});
  if(mode==='ancestor')await page.locator('[data-orders-kids="grand"]').click();
  await page.locator('[data-orders-open="top"]').click();
  await page.locator('#ot-order-card').getByRole('tab',{name:'Расчёт',exact:true}).click();
  const section=page.locator('#oc-sheet [data-calc-section="quote"]');
  if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
  await page.getByRole('button',{name:'Единое КП подпроектов',exact:true}).click();
  const dialog=page.locator('dialog[open]').last();
  await dialog.getByRole('button',{name:'Предпросмотр',exact:true}).click();
  await expect(dialog).toContainText(/Итого 56\s?391/);
  await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
  await expect(dialog.locator('img[alt="Страница КП"]')).toBeVisible();
  const save=dialog.getByRole('button',{name:'Сохранить версию единого КП'});
  if(mode==='active'){
   await save.click();
   await expect(dialog).toContainText('Версия сохранена');
   await save.click();
   const after=await read(page);
   expect(after.journal).toEqual(before.journal);
   expect(after.orders.find(o=>o.id==='top').jointQuoteVersionsV1).toHaveLength(1);
   await page.reload();expect(await read(page)).toEqual(after);
  }else{
   await expect(save).toBeDisabled();
   // Even a forced click must pass the storage guard.
   await save.evaluate(el=>{el.disabled=false;el.click()});
   expect(await read(page)).toEqual(before);
   await expect(dialog).toContainText(/откройте закрытый проект/);
   await page.reload();expect(await read(page)).toEqual(before);
  }
 });
}
test('P0 · a full stock return removes the sole cost behind a manual forecast',async({page})=>{
 const orders=[{id:'m0',parent:null,name:'Проект',date,status:'В работе'}];
 const journal=[{id:'sale',orderId:'m0',kind:'accrual',date,name:'Монтаж',qty:1,unit:'шт.',price:10000,amount:10000,done:false}];
 await open(page,{schemaVersion:1,devProjectsV1:true,orders,journal},false);
 const states=await page.evaluate(date=>{
  const props={orderId:'m0',unit:'п.м',location:'Основной склад',materialId:'p',qty:6,date};
  const get=()=>{
   const s=window.otFinancialSummary('m0');
   return [s.finalMargin,s.forecastReview,s.actualCost,window.otFinancialSummary().finalMargin,s.receivable];
  };
  const out=[get()];
  window.otAddStockPurchase({...props,id:'supply',kind:'purchase',orderId:null,procurementOrderIdV1:'m0',materialFactor:1,
   materialBaseUnit:'п.м',name:'F-профиль',price:117,amount:702,account:'Наличные',counterparty:'QA',stockReceived:false,done:false,paid:false});
  window.otConfirmWarehouseEntry('supply',{receive:true,receiveQty:6,receiveOn:date,expectedReceived:0,receiptId:'QA0'});
  window.otPostStockOut({...props,id:'usage'});
  out.push(get());
  window.otReturnStock('usage',2,'Основной склад',date,'Излишек');out.push(get());
  window.otReturnStock('usage',4,'Основной склад',date,'Остаток');out.push(get());
  return out;
 },date);
 expect(states).toEqual([[null,true,null,null,10000],[9298,false,702,9298,10000],[9532,false,468,9532,10000],[null,true,0,null,10000]]);
 const after=await read(page);
 await page.reload();
 expect(await read(page)).toEqual(after);
 await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—');
 expect(await page.evaluate(()=>[window.otHomeData().finance.finalMargin,window.otJointAnalytics('m0').summary.finalMargin,
  window.otCompanyProfitAudit().orders.find(o=>o.orderId==='m0').forecast])).toEqual([null,null,null]);
});

test('P0 · full stock return preserves an independent delivery expense after reloading',async({page})=>{
  const extra=100,day=date,location='Основной склад';
  const orders=[{id:'a',name:'Монтаж',date:day,status:'В работе',parent:null}];
  const journal=[{id:'w',kind:'accrual',orderId:'a',name:'Работы',qty:1,unit:'шт.',price:10000,amount:10000,date:day,done:false},
   {id:'p1',kind:'purchase',orderId:null,qty:6,unit:'п.м',price:117,amount:702,done:false,paid:false,
    materialId:'p',materialFactor:1,materialBaseUnit:'п.м',name:'F-профиль',stockReceived:true,stockReceivedOn:day,account:'Наличные',
    location,counterparty:'QA',date:day}];
  journal.push({id:'extra',orderId:'a',kind:'expense',date:day,amount:extra,name:'Доставка',account:'Наличные',paid:true,done:true});
  await open(page,{schemaVersion:11,devProjectsV1:true,orders,journal});
  const check=async expected=>{
   const sums=await page.evaluate(()=>[window.otFinancialSummary('a'),window.otHomeData().finance,window.otJointAnalytics('a').summary]);
   for(const s of sums)expect(s).toMatchObject({accrued:10000,receivable:10000,finalMargin:expected,forecastReview:expected===null});
  };
  await check(9900);
  await page.evaluate(row=>window.otPostStockOut(row),{id:'out',orderId:'a',materialId:'p',qty:6,unit:'п.м',location,date:day});
  await check(9298-extra);
  const back=qty=>page.evaluate(({qty,day,location})=>window.otReturnStock('out',qty,location,day,'Возврат'),{qty,day,location});
  await back(2);await check(9532-extra);
  await back(4);await check(9900);
  const db=await read(page);
  expect(db.journal.filter(t=>t.kind==='stockReturn').map(t=>t.amount)).toEqual([-234,-468]);
  await page.reload();await check(9900);
  expect(await read(page)).toEqual(db);
});

async function touch(root){
 await expect(root).toBeVisible();
 expect(await root.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const small=await root.locator(':is(button,summary,input,select,textarea,[role=button]):visible').evaluateAll(nodes=>nodes.flatMap(node=>{
  // A checkbox wrapped by its own label can be tapped anywhere in that label.
  const target=node.matches('input[type=checkbox],input[type=radio]')?node.closest('label')||node:node;
  const {width,height}=target.getBoundingClientRect();
  return width<48||height<48?[[node.getAttribute('aria-label')||node.id||node.textContent.slice(0,30),width,height]]:[];
 }));
 expect(small).toEqual([]);
}
for(const width of [320,404,430]){
 test('16 · nested quote, order, stock and finance tap targets · '+width,async({page})=>{
  test.setTimeout(75000);
  await page.setViewportSize({width,height:780});
  const before=await open(page,reference);
  await page.locator('[data-orders-open="training-1024"]').click();
  const card=page.locator('#ot-order-card'),tab=name=>card.getByRole('tab',{name,exact:true}).click();
  const action=key=>card.locator('[data-site-action="'+key+'"]:visible').first().click();
  const close=async selector=>{
   const dlg=page.locator('dialog[open]'+selector);
   await touch(dlg);
   await page.keyboard.press('Escape');
   await expect(dlg).toHaveCount(0);
  };
  for(const mode of ['light','dark']){
   if(mode==='dark')await card.locator('#ot-site-host [data-ot-theme-toggle]').click();
   await expect(page.locator('html')).toHaveAttribute('data-ot-theme',mode);
   await tab('КП');
   await card.locator('select[data-site-quote-mode]').selectOption('extended');
   await close('.r05-q-dialog');
   await touch(card);
   const more=card.locator('[data-quote-actions]>summary:visible');
   await more.click();await touch(card);
   await tab('КП');await action('native-quote-doc');await close('.r05-q-dialog');
   await tab('КП');await action('native-quote-add');await close('.r05-q-dialog');
   await tab('Материалы');
   await card.getByRole('button',{name:'Сформировать закупку',exact:true}).click();
   const box=page.locator('dialog[open].r05-supply label.r05-include');
   await box.first().tap();await expect(box.first().locator('input')).not.toBeChecked();
   await box.first().tap();await expect(box.first().locator('input')).toBeChecked();
   await close('.r05-supply');
   await tab('Финансы');await action('native-finance');await touch(card);
   await tab('Финансы');await action('native-ledger');await touch(card);
   await tab('Обзор');
   await card.getByRole('button',{name:'Редактировать замер',exact:true}).click();
   await close('.ot-window-editor');
   expect(await read(page)).toEqual(before);
  }
 });
}
