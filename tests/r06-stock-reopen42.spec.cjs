'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});

for(const [kind,first,second] of [['строковые','one','two'],['числовые',101,102]])
test('Две бригады в подпроекте списывают точный дробный остаток после перезапуска · '+kind+' ID',async({page})=>{
 const date='2026-03-08',orderId='room';
 const project=(id,name,parent=null)=>({id,name,parent,status:'В работе',date});
 const orders=[project('root','Учебный проект'),project('floor','Этаж','root'),project(orderId,'Кабинет','floor')];
 const work={id:'w',kind:'accrual',orderId,date,qty:3,unit:'п/м',name:'Откосы',amount:3000,price:1000,done:false};
 const material={id:'tape',name:'Лента',unit:'рул.'};
 const line={date,materialId:material.id,unit:material.unit,name:material.name,qty:0.3,price:100,amount:30,done:false};
 const journal=[work,{...line,id:'plan',orderId,kind:'materialPlan'},
  {...line,id:'purchase',orderId:null,kind:'purchase',stockReceived:true,stockReceivedOn:date,paid:false,
   location:'Основной склад',counterparty:'Учебный поставщик',account:'Наличные'}];
 const dir={materialsV1:[material],brigadesV1:[{id:first,name:'А',members:['А1']},{id:second,name:'Б',members:['Б1']}]};
 await page.addInitScript(({db,dir})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(dir));
  localStorage.setItem('otkos31_wage_tariffs_v1',JSON.stringify([
   {person:'Бригада: Б',work:'Откосы',unit:'п/м',rate:300}
  ]));
 },{db:{devProjectsV1:true,schemaVersion:10,orders,journal},dir});
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const stock=()=>page.evaluate(()=>{
  const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  const item=report.rows.find(t=>t.id==='tape');
  return {qty:item.qty,value:item.value,main:item.locations['Основной склад'],issues:report.issues};
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open=root]').tap();
 const row=page.locator('#oc-progress [data-work-id=w]');
 const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 const amount=form.getByLabel(/Основной склад: Лента/);
 const post=form.getByRole('button',{name:'Подтвердить и начислить'});
 const stage=async(crew,volume,rate)=>{
  await page.getByRole('tab',{name:'Ход работ',exact:true}).tap();
  const toggle=row.locator('.r06-work-row');
  if(await toggle.getAttribute('aria-expanded')==='false')await toggle.tap();
  await row.locator('[data-progress-fact]').fill(volume);
  await row.getByRole('button',{name:'Отметить этап'}).tap();
  await form.getByLabel('Бригада',{exact:true}).selectOption(String(crew));
  const tariff=form.getByLabel('Тариф этапа');
  if(crew===first)await tariff.fill(rate);
  else await expect(tariff).toHaveValue(rate);
 };
 const commit=async()=>{
  const dialog=page.waitForEvent('dialog');
  page.once('dialog',d=>d.accept());
  await post.tap();
  expect((await dialog).type()).toBe('confirm');
  await expect(form).toHaveCount(0);
 };
 await stage(first,'1','200');
 await amount.fill('0,1');
 await commit();
 const partial=await read();
 await page.reload();
 expect(await read()).toEqual(partial);
 expect((await stock()).qty).toBeCloseTo(0.2,12);
 await stage(second,'2','300');
 await expect(form).toContainText('доступно 0,2 рул.');
 await form.getByRole('button',{name:'Заполнить по спецификации'}).tap();
 await expect(amount).toHaveValue('0.2');
 await amount.fill('0,2001');
 const rejected=page.waitForEvent('dialog');
 page.once('dialog',d=>d.dismiss());
 await post.tap();
 expect((await rejected).message()).toContain('Проверьте расход материала');
 expect(await read()).toEqual(partial);
 await amount.fill('0,2');
 await expect(form.locator('.stage-stock output:visible')).toHaveText('После списания: 0 рул.');
 await page.context().grantPermissions(['clipboard-write','clipboard-read']);
 await form.getByRole('button',{name:'Копировать исполнение'}).tap();
 await expect(form).toContainText('Этап не проведён');
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('Лента · 0,2 рул.');
 expect(await read()).toEqual(partial);
 await commit();
 const saved=await read();
 expect(saved.journal.filter(t=>t.kind==='stockOut').map(t=>[t.orderId,t.brigadeId,t.qty,t.stockCost]))
  .toEqual([[orderId,first,0.1,10],[orderId,second,0.2,20]]);
 expect(saved.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId).map(t=>[t.orderId,t.brigadeId,t.amount]))
  .toEqual([[orderId,first,200],[orderId,second,600]]);
 await page.reload();
 expect(await read()).toEqual(saved);
 expect(await stock()).toEqual({qty:0,value:0,main:0,issues:[]});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});
