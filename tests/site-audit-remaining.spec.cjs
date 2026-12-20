'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const key='otkos31_orders_alzex_one_journal_v1',date='2026-12-19';
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
async function open(page,seed){
 await page.addInitScript(({key,seed})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
  if(!localStorage.getItem('otkos31_tx_directories_v1'))
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({counterparty:['QA'],
    materialsV1:[{id:'p',name:'F-профиль',unit:'п.м'}]}));
 },{key,seed});
 await page.goto('http://127.0.0.1:8080/');
}
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
for(const count of [1,3]){
 test('02 · bare manual accrual is not a net forecast · '+count,async({page})=>{
  const amounts=[9876543.21,1056789.99,1200300.42].slice(0,count);
  const orders=amounts.map((_,i)=>({id:'m'+i,parent:i?'m'+(i-1):null,name:'Заказ '+i,date,status:'В работе'}));
  const journal=amounts.map((amount,i)=>({id:'sale'+i,orderId:orders[i].id,kind:'accrual',date,
   name:'Монтаж',qty:1,unit:'шт.',price:amount,amount,done:false}));
  await open(page,{schemaVersion:1,devProjectsV1:true,orders,journal});
  const summary=page.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Прогноз чистой прибыли'});
  await expect(summary.locator('strong')).toHaveText('—');
  await expect(summary).toContainText('затрат');
  const facts=await page.evaluate(()=>{
   const {accrued,receivable,forecastReview}=window.otFinancialSummary();
   return [accrued,receivable,forecastReview,window.otHomeData().finance.forecastReview,
    window.otFinancialSummary('m0').forecastReview,window.otJointAnalytics('m0').summary.forecastReview];
  });
  const price=count===1?9876543.21:12133633.62;
  expect(facts).toEqual([price,price,true,true,true,true]);
  const before=await read(page);
  await page.locator('[data-orders-open="m0"]').click();
  await expect(page.locator('#oc-full')).toContainText('Прогноз прибыли —');
  expect(await read(page)).toEqual(before);
 });
}
test('06 · a rejected plan unit cannot block the valid line in a supplier request',async({page})=>{
 const seed=structuredClone(reference),order=seed.orders[0];
 order.importedCostsV1.push(['F-профиль','шт.',2,117]);
 const line={id:'open',orderId:order.id,kind:'materialPlan',date,name:'F-профиль',
  qty:36,price:117,amount:4212,unit:'п.м',materialId:'p',done:false};
 seed.journal.push(line,{...line,id:'wrong-unit',unit:'шт.',qty:2,amount:234});
 await open(page,seed);
 await page.locator('[data-orders-open="training-1024"]').click();
 await page.getByRole('tab',{name:'Материалы',exact:true}).click();
 await page.getByRole('button',{name:'Сформировать закупку',exact:true}).click();
 const dialog=page.locator('dialog[open].r05-supply');
 await expect(dialog).toContainText('2 шт.');
 await dialog.getByLabel('Поставщик',{exact:true}).selectOption('QA');
 await dialog.getByLabel('Цена, ₽',{exact:true}).fill('117');
 // Pass a malformed outgoing movement through the same purchase guard on a
 // separate copy, then submit the original request against the live journal.
 await page.evaluate(()=>{
  const append=window.OtR05Supply.append;
  window.OtR05Supply.append=args=>{
   const bad={...args.journal.find(t=>t.id==='wrong-unit'),id:'bad-stock',kind:'stockOut'};
   try{append({...args,journal:args.journal.concat(bad)});}
   catch(e){window.badStockRejection=e.message;}
   return append(args);
  };
 });
 await dialog.getByRole('button',{name:'Создать заявку',exact:true}).click();
 expect(await page.evaluate(()=>window.badStockRejection)).toMatch(/складского журнала/);
 const check=async()=>{
  const {journal}=await read(page);
  const rows=journal.filter(t=>t.kind==='purchase');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({materialId:'p',qty:36,unit:'п.м',amount:4212,paid:false,stockReceived:false});
  expect(journal.filter(t=>t.kind==='materialPlan')).toHaveLength(2);
 };
 await check();await page.reload();await check();
});
