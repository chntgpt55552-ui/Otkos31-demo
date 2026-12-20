'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/',key='otkos31_orders_alzex_one_journal_v1';
const date='2026-03-08',order={id:'p',name:'Учебный проект',date,status:'В работе',parent:null};
const item={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'},supplier='Учебный поставщик';
const crew={id:'crew',name:'Учебная',members:['Рабочий']};
const purchase={id:'buy',kind:'purchase',orderId:null,procurementOrderIdV1:'p',direct:true,
 materialId:item.id,name:item.name,qty:0.7,unit:item.unit,materialBaseUnit:item.unit,materialFactor:1,
 price:100,amount:70,liabilityConfirmed:true,done:false,paid:false,stockReceived:false,
 account:'Наличные',location:'Основной склад',counterparty:supplier,date};
const work={id:'work',orderId:'p',date,kind:'accrual',group:'Работы',article:'Откосы',
 name:'Белые откосы',qty:10,unit:'п/м',price:1200,amount:12000,done:false,origin:'Просчёт'};
const wage={id:'wa',kind:'salaryPlan',orderId:'p',date,name:work.name,qty:2,unit:work.unit,price:200,amount:400,
 workId:'work',brigadeId:crew.id,stageId:'st1',person:'Бригада: Учебная',done:true,paid:false,origin:'Ход работ'};
async function setup(page,context,paying,fallback){
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const alerts=[];
 context.on('dialog',async dialog=>{
  if(dialog.type()!=='confirm')alerts.push(dialog.message());
  await dialog.accept();
 });
 // Use a different procurement order in half the cases. Both share the journal.
 const orders=fallback?[order,{...order,id:'q',name:'Вторая стройка'}]:[order];
 const journal=[{...purchase,procurementOrderIdV1:orders.at(-1).id},work];
 if(paying)journal.push(wage);
 await page.addInitScript(({key,orders,journal,item,crew,supplier})=>{
  if(localStorage.getItem(key)!==null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item],counterparty:[supplier],brigadesV1:[crew]}));
 },{key,orders,journal,item,crew,supplier});
 await page.goto(url);
 const peer=await context.newPage();
 await peer.goto(url);
 const buttons=[await draft(page,paying?'pay':'stage'),await draft(peer,'stock')];
 return {peer,buttons,alerts};
}
const field=(p,name)=>p.getByLabel(name,{exact:true});
async function draft(page,kind){
 if(kind==='stock'){
  await page.evaluate(()=>window.otOpenWarehouseCard('buy'));
  await field(page,'Получено на склад').check();
  await field(page,'Количество к получению').fill('0,3');
  return page.locator('#ot-warehouse-save');
 }
 if(kind==='pay'){
  await page.locator('[data-orders-open="p"]').tap();
  await page.locator('#oc-console [data-view=progress]').tap();
  await page.locator('#oc-progress .r06-work-row').tap();
  await page.locator('#oc-progress article summary').filter({hasText:'Этапы'}).tap();
  await page.locator('[data-stage-payment-id=wa]').tap();
  await field(page,'Сумма выплаты').fill('150,25');
  await field(page,'Счёт выплаты').selectOption({index:1});
  return page.getByRole('button',{name:'Записать выплату'});
 }
 await page.locator('[data-orders-finance="p"]').tap();
 await page.locator('#az-app [data-mode=list]').tap();
 await page.locator('#az-content .az-grow[data-edit="work"]').tap();
 await page.locator('#az-status-toggle').tap();
 await page.locator('#az-status-menu [data-status=confirmed]').tap();
 const stage=page.locator('dialog.ot-stage');
 await field(stage,'Объём работ за этап').fill('3');
 await field(stage,'Бригада').selectOption(crew.id);
 await field(stage,'Тариф этапа').fill('350');
 return stage.locator('[data-stage-save]');
}
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).journal,key);
async function verify(page,paying,recorded,received){
 const result=await page.evaluate(()=>{
  const db=window.otDatabaseSnapshot(),journal=db.journal;
  const stock=window.otStockReport(journal,window.otMaterialCore.read().items);
  const {salaryAccrued,salaryOwed,salaryPaid,performed}=window.otFinancialSummary('p');
  return {journal,rows:stock.rows,stockIssues:stock.issues,issues:window.otJournalIntegrity(db),
   salaryAccrued,salaryOwed,salaryPaid,performed};
 });
 const earned=paying?400:recorded?1050:0,paid=paying&&recorded?150.25:0;
 expect(result).toMatchObject({stockIssues:[],issues:[],salaryAccrued:earned,salaryPaid:paid,
  salaryOwed:earned-paid,performed:paying?2400:recorded?3600:0});
 expect(result.rows).toHaveLength(received?1:0);
 if(received)expect(result.rows[0]).toMatchObject({id:'sill',qty:0.3,value:30});
 const rows=result.journal;
 expect(rows).toHaveLength(2+Number(paying)+Number(recorded));
 expect(rows[0]).toMatchObject({id:'buy',paid:false,done:false,qty:0.7});
 expect((rows[0].stockReceiptsV1||[]).map(r=>r.qty)).toEqual(received?[0.3]:[]);
 expect(rows[1]).toMatchObject({id:'work',done:false,qty:10,amount:12000});
 if(recorded)expect(rows.at(-1)).toMatchObject(paying?
  {kind:'salaryPay',done:true,paid:true,stageWageIdV1:'wa',amount:150.25}:
  {kind:'salaryPlan',done:true,workId:'work',qty:3,amount:1050});
 return rows;
}
async function hold(page){
 await page.evaluate(key=>new Promise((resolve,reject)=>{
  if(navigator.locks){
   navigator.locks.request(key,()=>new Promise(release=>{window.releaseWriter=release;resolve();})).catch(reject);
   return;
  }
  const req=indexedDB.open('otkos31-write-lock',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('writers');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('writers','readwrite'),store=tx.objectStore('writers');
   db.close();
   let held=true;
   window.releaseWriter=()=>{held=false;};
   const next=()=>{store.get(key).onsuccess=()=>{resolve();if(held)next();};};
   next();
  };
 }),key);
}
for(const fallback of [false,true])for(const paying of [false,true]){
 const label=(paying?'Выплата':'Этап из журнала')+' и приёмка · '+(fallback?'IndexedDB':'Web Locks');
 for(const first of [0,1])test(label+' · запоздалое чтение · первым '+(first?'склад':'монтаж'),async({page,context})=>{
  const {peer,buttons,alerts}=await setup(page,context,paying,fallback);
  const tabs=[page,peer],second=1-first,loser=tabs[second];
  // Delay only the second renderer's local read. The origin, locks and IDB remain real.
  await loser.evaluate(k=>{
   const get=Storage.prototype.getItem,old=localStorage.getItem(k);
   Storage.prototype.getItem=function(name){return this===localStorage&&name===k?old:get.call(this,name);};
  },key);
  if(fallback){
   // IDB orders transactions, not the clicks which requested connections.
   // Make the first writer deterministic before exercising the stale revision.
   await buttons[first].tap();
  }else{
   // Hold the real Web Lock until BOTH submitted forms are queued.
   const before=await read(page);
   await hold(page);
   try{
    for(const [index,i] of [first,second].entries()){
     await buttons[i].tap();
     await expect(buttons[i]).toBeDisabled();
     await expect.poll(()=>page.evaluate(async k=>
      (await navigator.locks.query()).pending.filter(l=>l.name===k).length,key)).toBe(index+1);
    }
    expect(await read(tabs[first])).toEqual(before);
   }finally{await page.evaluate(()=>window.releaseWriter());}
  }
  await expect(buttons[first]).toBeHidden();
  const saved=await read(tabs[first]);
  if(fallback)await buttons[second].tap();
  const conflict='База изменилась в другой вкладке';
  if(second){
   await expect(peer.locator('#ot-receipt-error')).toContainText(conflict);
   await expect(field(peer,'Количество к получению')).toHaveValue('0,3');
  }else if(paying){
   await expect(page.locator('#oc-progress [role=alert]').filter({hasText:conflict})).toBeVisible();
   await expect(field(page,'Сумма выплаты')).toHaveValue('150,25');
   await expect(field(page,'Счёт выплаты')).not.toHaveValue('');
  }else{
   await expect.poll(()=>alerts).toEqual([expect.stringContaining(conflict)]);
   await expect(field(page,'Объём работ за этап')).toHaveValue('3');
   await expect(field(page,'Тариф этапа')).toHaveValue('350');
  }
  await expect(buttons[second]).toBeEnabled();
  if(second||paying)expect(alerts).toEqual([]);
  const fresh=await context.newPage();await fresh.goto(url);
  expect(await verify(fresh,paying,first===0,first===1)).toEqual(saved);
  const retry=await draft(fresh,second?'stock':paying?'pay':'stage');
  await retry.tap();
  await expect(retry).toBeHidden();
  await fresh.reload();
  const final=await verify(fresh,paying,true,true);
  if(first)expect(final[0]).toEqual(saved[0]);
  else expect(final.slice(1)).toEqual(saved.slice(1));
 });
 test(label+' · отмена во время ожидания записи',async({page,context})=>{
  const {peer,buttons,alerts}=await setup(page,context,paying,fallback);
  const before=await read(page);
  await hold(peer);
  try{
   await buttons[0].tap();
   await expect(buttons[0]).toBeDisabled();
   if(paying){
    const toggle=page.locator('[data-stage-payment-id=wa]');
    await toggle.tap();
    await expect(buttons[0]).toBeHidden();
    await toggle.tap();
   }else await page.locator('dialog.ot-stage').getByRole('button',{name:'Закрыть',exact:true}).tap();
   await buttons[1].tap();
   await expect(buttons[1]).toBeDisabled();
   expect(await read(peer)).toEqual(before);
  }finally{await peer.evaluate(()=>window.releaseWriter());}
  await expect(buttons[1]).toBeHidden();
  if(paying)await expect(buttons[0]).toBeEnabled();
  await peer.reload();
  await verify(peer,paying,false,true);
  expect(alerts).toEqual([]);
 });
}
