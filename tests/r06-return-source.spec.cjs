const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
const key='otkos31_orders_alzex_one_journal_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function prepare(page){
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const order={id:'a',name:'Учебный заказ А',parent:null,status:'В работе'};
  const work={id:'work',orderId:'a',kind:'accrual',name:'Монтаж',qty:2,unit:'п/м',
   price:1000,amount:2000,date:'2026-01-02',done:false};
  localStorage.setItem(key,JSON.stringify({schemaVersion:6,devProjectsV1:true,orders:[order],journal:[work]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
   brigadesV1:[{id:'crew',name:'А',members:['Учебный монтажник']}],
   materialsV1:[{id:'foam',name:'Пена',unit:'шт.'}]
  }));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(()=>{
  const [work]=window.otStockJournal(),brigadeId='crew',date='2026-01-03';
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId,qty:2}],brigadeIds:[brigadeId]});
  for(const [id,price] of [['one',500],['two',700]]){
   const purchase={id,kind:'purchase',qty:0.5,unit:'шт.',price,amount:price/2,date,location:'Основной склад',
    account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик',done:true,paid:true};
   window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,'foam',null)});
   window.otCommitBrigadeStage({plan,work,event:{id,workId:work.id,qty:1,brigadeId,date},rate:200,
    usage:[{materialId:'foam',unit:'шт.',qty:0.5,source:'main'}]});
  }
 });
}
async function open(page){
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const section=page.locator('#ot-module-page details').filter({has:page.locator('summary',{hasText:/^Возвраты с заказов$/})});
 await section.locator('summary').tap();
 return section.locator('[data-return-issue]');
}
test('Два одинаковых расхода различимы до возврата, сумма соответствует выбранному этапу',async({page})=>{
 await prepare(page);
 const before=await read(page),issues=before.journal.filter(t=>t.kind==='stockOut');
 expect(issues.map(t=>t.stockCost)).toEqual([250,350]);
 const rows=await open(page);
 await expect(rows).toHaveCount(2);
 for(const [i,t] of issues.entries()){
  const row=rows.nth(i);
  await expect(row).toHaveAttribute('data-return-issue',t.id);
  await expect(row).toContainText('Учебный заказ А · Этап '+(i+1));
  await expect(row).toContainText('03.01.2026 · Списано 0,5 шт. на '+t.stockCost+',00 ₽');
  await expect(row.getByRole('button')).toHaveAccessibleDescription(/Пена.*Учебный заказ А.*03\.01\.2026/);
  expect(await row.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
 }
 const prompts=[];
 page.on('dialog',async d=>{prompts.push(d.message());await d.accept(d.defaultValue()||'Учебный возврат');});
 await rows.first().getByRole('button',{name:'Вернуть материал'}).tap();
 expect(prompts).toHaveLength(4);
 expect(prompts[0]).toContain('250,00 ₽');
 const after=await read(page);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'stockReturn',returnOf:issues[0].id,qty:0.5,amount:-250});
 await page.reload();
 const remaining=await open(page);
 await expect(remaining).toHaveCount(1);
 await expect(remaining).toContainText('Этап 2');
 await expect(remaining).toContainText('350,00 ₽');
 expect(await read(page)).toEqual(after);
});
test('Закрытый заказ сразу объясняет запрет возврата, журнал не меняется',async({page})=>{
 await prepare(page);
 await page.evaluate(key=>{
  const db=window.otDatabaseSnapshot();
  db.orders[0].status='Закрыто';
  window.otStorage.setItem(key,JSON.stringify(db));
 },key);
 await page.reload();
 const before=await read(page),dialogs=[];
 page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss();});
 const rows=await open(page);
 await expect(rows).toHaveCount(2);
 await expect(rows.getByRole('button')).toHaveCount(0);
 await expect(rows.first()).toContainText('Заказ закрыт. Для возврата сначала откройте его повторно.');
 await rows.first().tap();
 expect(dialogs).toEqual([]);
 expect(await read(page)).toEqual(before);
});
test('Частичный возврат сохраняет сумму исходного списания, одинаковые имена различаются по заказу',async({page})=>{
 await prepare(page);
 await page.evaluate(key=>{
  const issue=window.otStockJournal().find(t=>t.kind==='stockOut');
  window.otReturnStock(issue.id,0.2,issue.location,issue.date,'Частичный возврат');
  const db=window.otDatabaseSnapshot();
  db.orders.push({id:'b',name:db.orders[0].name,parent:null,status:'В работе'});
  window.otStorage.setItem(key,JSON.stringify(db));
 },key);
 await page.reload();
 const before=await read(page);
 const rows=await open(page);
 await expect(rows.first()).toContainText('Учебный заказ А · № a · Этап 1');
 await expect(rows.first()).toContainText('Списано 0,5 шт. на 250,00 ₽');
 await expect(rows.first()).toContainText('Доступно к возврату 0,3 шт.');
 const questions=[];
 page.on('dialog',async d=>{questions.push(d.defaultValue());await d.dismiss();});
 await rows.first().getByRole('button').tap();
 expect(questions).toEqual(['0.3']);
 expect(await read(page)).toEqual(before);
});
