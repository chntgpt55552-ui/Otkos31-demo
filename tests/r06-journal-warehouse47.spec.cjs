'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/',key='otkos31_orders_alzex_one_journal_v1';
const date='2026-03-08',supplier='Учебный поставщик',payment='Оплата заказчика';
const item={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order={id:'p',name:'Учебный проект',date,status:'В работе',parent:null};
const purchase={id:'buy',kind:'purchase',orderId:null,procurementOrderIdV1:order.id,direct:true,
 materialId:item.id,name:item.name,qty:0.7,unit:item.unit,materialBaseUnit:item.unit,materialFactor:1,
 price:100,amount:70,liabilityConfirmed:true,done:false,paid:false,stockReceived:false,
 account:'Наличные',location:'Основной склад',counterparty:supplier,date};
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).journal,key);
async function openTabs(page,context,journal=[purchase]){
 await page.addInitScript(({key,order,journal,item,payment,supplier})=>{
  if(localStorage.getItem(key)!==null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders:[order],journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item],name:[payment],counterparty:[supplier]}));
 },{key,order,journal,item,payment,supplier});
 await page.goto(url);
 const peer=await context.newPage();
 await peer.goto(url);
 return peer;
}
async function draft(page,journal){
 const modal=page.locator('#az-modal');
 if(journal){
  await page.locator('[data-orders-finance="p"]').tap();
  await page.locator('#az-add').tap();
  await modal.locator('#az-name').selectOption(payment);
  await modal.locator('#az-amount').fill('500,25');
  await modal.locator('#az-status-toggle').tap();
  await modal.locator('[data-status=confirmed]').tap();
  return modal.locator('#az-save');
 }
 await page.evaluate(()=>window.otOpenWarehouseCard('buy'));
 await modal.getByLabel('Получено на склад',{exact:true}).check();
 await modal.getByLabel('Количество к получению',{exact:true}).fill('0,3');
 return modal.locator('#ot-warehouse-save');
}
const queued=page=>page.evaluate(async key=>(await navigator.locks.query()).pending.filter(l=>l.name===key).length,key);
async function hold(page){
 await page.evaluate(key=>new Promise((resolve,reject)=>{
  if(navigator.locks){
   navigator.locks.request(key,()=>new Promise(release=>{
    window.releaseWriter=release;resolve();
   })).catch(reject);
   return;
  }
  // Keep the real fallback transaction alive until both writes are queued.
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
for(const first of ['журнал','склад','IndexedDB'])test('Общий журнал и частичная приёмка · '+first,async({page,context})=>{
 const fallback=first==='IndexedDB';
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const peer=await openTabs(page,context);
 const tabs=[page,peer],before=await read(page);
 const buttons=await Promise.all(tabs.map((p,i)=>draft(p,i===0)));
 await hold(page);
 try{
  const sequence=first==='склад'?[1,0]:[0,1];
  for(const [index,i] of sequence.entries()){
   await buttons[i].tap();
   await expect(buttons[i]).toBeDisabled();
   if(!fallback)await expect.poll(()=>queued(page)).toBe(index+1);
  }
  expect(await read(page)).toEqual(before);
 }finally{await page.evaluate(()=>window.releaseWriter());}
 // Check the durable winner in both tabs as well as which draft stayed open.
 // Include both states in the failure report if a tab sees an obsolete copy.
 const results=()=>Promise.all(tabs.map(p=>p.evaluate(key=>{
  const rows=JSON.parse(localStorage.getItem(key)).journal;
  return {open:document.querySelector('#az-modal').classList.contains('az-visible'),
   payments:rows.filter(t=>t.kind==='payment').map(t=>t.amount),
   receipts:(rows.find(t=>t.id==='buy').stockReceiptsV1||[]).map(r=>r.qty)};
 },key)));
 const paid={payments:[500.25],receipts:[]},received={payments:[],receipts:[0.3]};
 const outcomes=[[{...paid,open:false},{...paid,open:true}],[{...received,open:true},{...received,open:false}]];
 if(fallback)await expect.poll(async()=>(await results()).filter(s=>s.open).length).toBe(1);
 const winner=fallback?(await results()).findIndex(s=>!s.open):Number(first==='склад');
 await expect.poll(results).toEqual(outcomes[winner]);
 const outcome=await results();
 const rejected=outcome.findIndex(s=>s.open);
 await expect(tabs[rejected].locator('#az-modal')).toBeVisible();
 await expect(tabs[1-rejected].locator('#az-modal')).toBeHidden();
 if(!fallback)expect(rejected).toBe(first==='журнал'?1:0);
 const loser=tabs[rejected],modal=loser.locator('#az-modal');
 await expect(modal.locator(rejected?'#ot-receipt-error':'#az-error')).toContainText('База изменилась в другой вкладке');
 await expect(buttons[rejected]).toBeEnabled();
 if(rejected)await expect(modal.getByLabel('Количество к получению',{exact:true})).toHaveValue('0,3');
 else await expect(modal.locator('#az-amount')).toHaveValue('500,25');
 const fresh=await context.newPage();
 await fresh.goto(url);
 const saved=await read(fresh);
 expect(saved).toHaveLength(rejected?2:1);
 if(rejected)expect(saved[0]).toEqual(before[0]);
 else expect(saved[0]).toMatchObject({paid:false,stockReceiptsV1:[{qty:0.3}]});
 await (await draft(fresh,rejected===0)).tap();
 await expect(fresh.locator('#az-modal')).toBeHidden();
 await fresh.reload();
 const final=await fresh.evaluate(()=>window.otDatabaseSnapshot().journal);
 expect(final).toHaveLength(2);
 expect(final[0]).toMatchObject({id:'buy',paid:false,stockReceiptsV1:[{qty:0.3}]});
 expect(final[1]).toMatchObject({kind:'payment',orderId:'p',paid:true,done:true,amount:500.25});
 // A fresh retry must preserve the first successful receipt or payment, including its ID.
 if(rejected===0)expect(final[0]).toEqual(saved[0]);
 else expect(final[1]).toEqual(saved[1]);
 expect(await fresh.evaluate(()=>window.otFinancialSummary().received)).toBe(500.25);
});
for(const first of ['журнал','склад'])test('До закрытия редактора вторая запись ждёт · '+first,async({page,context})=>{
 const peer=await openTabs(page,context);
 const tabs=[page,peer],winner=Number(first==='склад');
 const buttons=await Promise.all(tabs.map((p,i)=>draft(p,i===0)));
 const owner=tabs[winner],other=tabs[1-winner];
 // Delay only the browser's Back transition. Keep the real Web Lock,
 // commit, storage events and competing save intact.
 await owner.evaluate(()=>{
  const back=history.back.bind(history);
  history.back=()=>{window.finishTransition=()=>{history.back=back;back();};};
 });
 await buttons[winner].tap();
 await owner.waitForFunction(()=>typeof window.finishTransition==='function');
 try{
  await buttons[1-winner].tap();
  await expect.poll(()=>other.evaluate(async key=>{
   const state=await navigator.locks.query();
   return [state.held,state.pending].map(group=>group.filter(l=>l.name===key).length);
  },key)).toEqual([1,1]);
  await expect(buttons[1-winner]).toBeDisabled();
 }finally{await owner.evaluate(()=>window.finishTransition());}
 await expect(owner.locator('#az-modal')).toBeHidden();
 await expect(other.locator(winner?'#az-error':'#ot-receipt-error')).toContainText('База изменилась в другой вкладке');
 await expect(buttons[1-winner]).toBeEnabled();
 const rows=await read(owner);
 expect(await read(other)).toEqual(rows);
 expect(rows.filter(t=>t.kind==='payment').map(t=>t.amount)).toEqual(winner?[]:[500.25]);
 expect((rows.find(t=>t.id==='buy').stockReceiptsV1||[]).map(r=>r.qty)).toEqual(winner?[0.3]:[]);
});
test('Флажок в журнале откатывается, если приёмка записана первой',async({page,context})=>{
 const plan={id:'plan',orderId:'p',date,kind:'payment',name:payment,purpose:'Аванс',
  qty:1,unit:'шт',price:500,amount:500,account:'Наличные',paid:false,done:false};
 const peer=await openTabs(page,context,[purchase,plan]);
 const checkbox=async p=>{
  await p.locator('[data-orders-finance="p"]').tap();
  await p.locator('#az-app [data-mode=list]').tap();
  return p.locator('#az-app input[data-check="plan"]');
 };
 const box=await checkbox(page),save=await draft(peer,false),before=await read(page);
 let error='';
 page.on('dialog',async d=>{error=d.message();await d.accept();});
 await hold(page);
 try{
  await save.tap();
  await expect.poll(()=>queued(page)).toBe(1);
  await box.tap();
  await expect.poll(()=>queued(page)).toBe(2);
  expect(await read(page)).toEqual(before);
 }finally{await page.evaluate(()=>window.releaseWriter());}
 await expect.poll(()=>error).toContain('База изменилась в другой вкладке');
 await expect(box).not.toBeChecked();
 await expect(box).toBeEnabled();
 const fresh=await context.newPage();
 await fresh.goto(url);
 const saved=await read(fresh);
 expect(saved[0]).toMatchObject({id:'buy',paid:false,stockReceiptsV1:[{qty:0.3}]});
 expect(saved[1]).toEqual(before[1]);
 await (await checkbox(fresh)).tap();
 await expect.poll(()=>fresh.evaluate(()=>window.otFinancialSummary().received)).toBe(500);
 await fresh.reload();
 const final=await fresh.evaluate(()=>window.otDatabaseSnapshot().journal);
 expect(final).toHaveLength(2);
 expect(final[0]).toEqual(saved[0]);
 expect(final[1]).toMatchObject({id:'plan',amount:500,paid:true,done:true});
});

for(const fallback of [false,true])test('Пока склад ждёт записи, количество и оплата зафиксированы · '+(fallback?'IndexedDB':'Web Locks'),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const peer=await openTabs(page,context);
 const save=await draft(peer,false),modal=peer.locator('#az-modal');
 const qty=modal.getByLabel('Количество к получению',{exact:true});
 const pay=modal.getByLabel('Оплачено',{exact:true});
 const before=await read(page);
 await hold(page);
 try{
  await save.tap();
  await expect(save).toBeDisabled();
  if(!fallback)await expect.poll(()=>queued(page)).toBe(1);
  // A delayed input/autofill must not turn a partial receipt into full payment.
  for(const field of [qty,pay])expect(await field.evaluate(el=>!!el.closest('[inert]'))).toBe(true);
  await qty.evaluate(el=>{el.value='';});
  await pay.evaluate(el=>{el.checked=true;});
  expect(await read(page)).toEqual(before);
 }finally{await page.evaluate(()=>window.releaseWriter());}
 await expect(modal).toBeHidden();
 await page.reload();
 expect(await read(page)).toMatchObject([{id:'buy',paid:false,stockReceiptsV1:[{qty:0.3}]}]);
});

test('Склад не проводит приёмку по изменённому справочнику и возвращает доступ к полям',async({page,context})=>{
 const peer=await openTabs(page,context),save=await draft(peer,false),before=await read(page);
 await hold(page);
 try{
  await save.tap();
  await expect.poll(()=>queued(page)).toBe(1);
  await page.evaluate(()=>{
   const key='otkos31_tx_directories_v1',data=JSON.parse(localStorage.getItem(key));
   data.materialsV1[0].name='Другой материал';
   localStorage.setItem(key,JSON.stringify(data));
  });
 }finally{await page.evaluate(()=>window.releaseWriter());}
 await expect(peer.locator('#ot-receipt-error')).toContainText('Справочник изменился');
 await expect(save).toBeEnabled();
 const qty=peer.getByLabel('Количество к получению',{exact:true});
 await expect(qty).toHaveValue('0,3');
 await qty.fill('0,2');
 expect(await read(page)).toEqual(before);
});

for(const fallback of [false,true])test('Закрытие карточки отменяет приёмку ещё до popstate · '+(fallback?'IndexedDB':'Web Locks'),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const peer=await openTabs(page,context);
 const save=await draft(peer,false),modal=peer.locator('#az-modal'),before=await read(peer);
 await peer.evaluate(()=>{
  const back=history.back.bind(history);
  history.back=()=>{window.finishTransition=()=>{history.back=back;back();};};
 });
 await hold(page);
 try{
  await save.tap();
  await expect(save).toBeDisabled();
  if(!fallback)await expect.poll(()=>queued(page)).toBe(1);
  await peer.locator('#az-modal-close').tap();
  await peer.waitForFunction(()=>typeof window.finishTransition==='function');
  await page.evaluate(()=>window.releaseWriter());
  // The save handler re-enables its button in finally. Keep the old DOM
  // mounted until the queued operation has finished.
  await expect(save).toBeEnabled();
  expect(await read(peer)).toEqual(before);
  expect(await peer.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual(before);
 }finally{
  await page.evaluate(()=>window.releaseWriter());
  await peer.evaluate(()=>window.finishTransition?.());
 }
 await expect(modal).toBeHidden();
 await peer.reload();
 expect(await read(peer)).toEqual(before);
});
