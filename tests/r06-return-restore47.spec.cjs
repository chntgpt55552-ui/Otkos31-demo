'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/';
const key='otkos31_orders_alzex_one_journal_v1',dirs='otkos31_tx_directories_v1';
const update='otkos31-update-backup-v1';
const date='2026-03-08',sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const purchase={id:'buy',kind:'purchase',orderId:null,procurementOrderIdV1:'a',date,
 name:sill.name,materialId:sill.id,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,
 qty:3,price:100,amount:300,paid:true,done:true,stockReceived:false,account:'Наличные',
 location:'Основной склад',counterparty:'Учебный поставщик',stockReceiptsV1:[{id:'del',qty:2,date}]};
const database={schemaVersion:12,devProjectsV1:true,
 orders:[{id:'a',name:'Учебный объект',parent:null,status:'В работе',date}],journal:[purchase]};
const directories={materialsV1:[sill]};
const copy={format:'otkos31-backup',version:3,wageTariffs:[],cuttingLedger:{items:[]},
 database:{...database,orders:[{...database.orders[0],name:'Из копии'}]},
 directories:{...directories,category:['Учебная категория']}};
const file=payload=>({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
const snapshot=JSON.stringify({format:2,version:'127-preview31.50.42',createdAt:'2026-03-08T12:00:00Z',
 entries:[[key,JSON.stringify(copy.database)],[dirs,JSON.stringify(copy.directories)]]});
const read=p=>p.evaluate(([key,dirs])=>[key,key+'-previous-good',key+'-before-import',dirs]
 .map(k=>JSON.parse(localStorage.getItem(k))),[key,dirs]);

async function open(page,pwa=false){
 await page.addInitScript(({key,dirs,database,directories,pwa,update,snapshot})=>{
  if(localStorage.getItem(key)!==null)return;
  localStorage.setItem(key,JSON.stringify(database));
  localStorage.setItem(dirs,JSON.stringify(directories));
  if(pwa)localStorage.setItem(update,snapshot);
 },{key,dirs,database,directories,pwa,update,snapshot});
 await page.goto(url);
 const peer=await page.context().newPage();
 await peer.goto(url);
 await peer.locator('#ot-backup-button').tap();
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const stock=page.locator('#ot-module-page');
 await stock.getByRole('button',{name:'Транзакции Подоконник ПВХ'}).tap();
 await stock.locator('.ot-stock-journal-row').filter({hasText:'Закупка'}).tap();
 const card=page.locator('#az-modal');
 await card.getByText('Вернуть поставщику',{exact:true}).tap();
 await card.getByLabel('Количество к возврату').fill('0,5');
 await card.getByLabel('Причина возврата').fill('Излишек');
 return peer;
}
async function submit(page){
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Провести возврат'}).tap();
}
async function choose(peer){
 const chooser=peer.waitForEvent('filechooser');
 await peer.locator('#ot-import').tap();
 return chooser;
}
async function restore(peer,payload){
 const chooser=await choose(peer);
 peer.once('dialog',d=>d.accept());
 await chooser.setFiles(file(payload));
}
async function checkReturn(page){
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await page.reload();
 const [saved,previous,imported,materials]=await read(page);
 expect([previous,imported,materials]).toEqual([database,null,directories]);
 expect(saved.orders).toEqual(database.orders);
 expect(saved.journal).toEqual([purchase,expect.objectContaining({
  kind:'supplierReturn',purchaseId:'buy',name:sill.name,qty:0.5,amount:50,stockCost:50,paid:false
 })]);
 expect(await page.evaluate(()=>({
  stock:window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items).rows[0],
  supplier:window.otSupplierReport(),issues:window.otJournalIntegrity(window.otDatabaseSnapshot())
 }))).toMatchObject({stock:{qty:1.5,value:150},supplier:{credit:50,received:0,receivable:50,issues:[]},issues:[]});
}

// Hold an actual readwrite transaction while each tab enqueues its write.
// Count transactions rather than assuming a timeout is long enough.
async function holdFallback(page){
 await page.evaluate(key=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('otkos31-write-lock',1);
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('writers','readwrite'),store=tx.objectStore('writers');
   db.close();
   let held=true;
   window.releaseJournal=()=>{held=false;};
   const next=()=>{store.get(key).onsuccess=()=>{resolve();if(held)next();};};
   next();
  };
 }),key);
}
async function queue(page,actions,fallback=false){
 const before=await read(page);
 if(fallback)await holdFallback(page);
 else await page.evaluate(key=>new Promise(resolve=>{
  navigator.locks.request(key,()=>new Promise(release=>{window.releaseJournal=release;resolve();}));
 }),key);
 const pending=fallback
  ?async()=> (await Promise.all(page.context().pages().map(tab=>tab.evaluate(()=>window.queuedWrites)))).reduce((sum,n)=>sum+n,0)
  :()=>page.evaluate(async key=>(await navigator.locks.query()).pending.filter(l=>l.name===key).length,key);
 try{
  const start=await pending();
  for(const [index,action] of actions.entries()){
   await action();
   await expect.poll(pending).toBe(start+index+1);
  }
  expect(await read(page)).toEqual(before);
 }finally{await page.evaluate(()=>window.releaseJournal());}
}

for(const fallback of [false,true])for(const restoreFirst of [true,false])
test('Возврат и восстановление в двух вкладках · первым '+(restoreFirst?'восстановление':'возврат')+(fallback?' · IndexedDB':''),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>{
  Object.defineProperty(navigator,'locks',{value:undefined});
  window.queuedWrites=0;
  const transaction=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){
   const tx=transaction.apply(this,args);
   if(this.name==='otkos31-write-lock'&&args[1]==='readwrite')window.queuedWrites++;
   return tx;
  };
 });
 const peer=await open(page);
 const load=()=>restore(peer,copy),send=()=>submit(page);
 await queue(page,restoreFirst?[load,send]:[send,load],fallback);
 if(restoreFirst){
  const card=page.locator('#az-modal');
  await expect(card.locator('.ot-supplier-action [role=alert]')).toContainText('другой вкладке');
  await expect(card.getByLabel('Количество к возврату')).toHaveValue('0,5');
  await expect(card.getByLabel('Причина возврата')).toHaveValue('Излишек');
  await peer.waitForFunction(()=>window.otDatabaseSnapshot?.().orders[0]?.name==='Из копии');
  await page.reload();
  expect(await read(page)).toEqual([copy.database,copy.database,database,copy.directories]);
  expect(await page.evaluate(()=>window.otSupplierReport())).toMatchObject({credit:0,receivable:0,issues:[]});
 }else{
  await expect(peer.locator('#ot-backup-message')).toContainText(/Импорт остановлен.*изменил/i);
  await checkReturn(page);
 }
});

test('Копия с тем же журналом и другим справочником не меняет материал подтверждённого возврата',async({page})=>{
 const peer=await open(page);
 const renamed={materialsV1:[{...sill,name:'Подоконник другой'}]};
 const before=await page.evaluate(k=>localStorage.getItem(k),key);
 await queue(page,[()=>restore(peer,{...copy,database,directories:renamed}),()=>submit(page)]);
 const card=page.locator('#az-modal');
 await expect(card.locator('.ot-supplier-action [role=alert]')).toContainText('Справочник изменился');
 await expect(card.getByLabel('Количество к возврату')).toHaveValue('0,5');
 await page.reload();
 expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(before);
 expect(await read(page)).toEqual([database,database,database,renamed]);
 expect(await page.evaluate(()=>window.otSupplierReport())).toMatchObject({credit:0,receivable:0,issues:[]});
});

test('Возврат в очереди перед восстановлением PWA сохраняет журнал и сам снимок',async({page})=>{
 const peer=await open(page,true);
 const dialogs=[];
 peer.on('dialog',d=>{dialogs.push([d.type(),d.message()]);return d.accept();});
 await queue(page,[()=>submit(page),()=>peer.locator('#ot-update-restore').tap()]);
 await expect.poll(()=>dialogs.filter(([type])=>type==='alert').length).toBe(1);
 expect(dialogs.find(([type])=>type==='alert')[1]).toMatch(/изменил/i);
 await expect(peer.locator('#ot-update-restore')).toBeEnabled();
 expect(await peer.evaluate(k=>localStorage.getItem(k),update)).toBe(snapshot);
 await checkReturn(page);
});

test('Возврат во время выбора файла отменяет импорт до подтверждения замены',async({page})=>{
 const peer=await open(page);
 const chooser=await choose(peer);
 await submit(page);
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 const dialogs=[];
 peer.on('dialog',d=>{dialogs.push(d.message());return d.dismiss();});
 await chooser.setFiles(file(copy));
 await expect(peer.locator('#ot-backup-message')).toContainText(/Импорт остановлен.*изменил/i);
 expect(dialogs).toEqual([]);
 await checkReturn(page);
});

test('Устаревшая вкладка не заменяет уже проведённый возврат ни из файла, ни из копии PWA',async({page})=>{
 const peer=await open(page,true);
 await peer.evaluate(key=>{
  window.seenPrimaryChange=new Promise(resolve=>{
   const note=event=>{
    if(event.key!==key)return;
    window.removeEventListener('storage',note);
    resolve(true);
   };
   window.addEventListener('storage',note);
  });
 },key);
 await submit(page);
 await peer.evaluate(()=>window.seenPrimaryChange);
 const dialogs=[];
 peer.on('dialog',d=>{dialogs.push([d.type(),d.message()]);return d.dismiss();});
 const chooser=await choose(peer);
 await chooser.setFiles(file(copy));
 await expect(peer.locator('#ot-backup-message')).toContainText('База изменилась в другой вкладке');
 await peer.locator('#ot-update-restore').tap();
 await expect.poll(()=>dialogs).toEqual([['alert',expect.stringContaining('База изменилась в другой вкладке')]]);
 await checkReturn(page);
});

test('Проведённый возврат защищён до доставки события storage',async({page,context})=>{
 await context.addInitScript(key=>{
  window.addEventListener('storage',e=>{if(e.key===key)e.stopImmediatePropagation();},true);
 },key);
 const peer=await open(page,true);
 await submit(page);
 await expect(page.locator('#az-modal')).toBeHidden();
 const dialogs=[];
 peer.on('dialog',d=>{dialogs.push([d.type(),d.message()]);return d.dismiss();});
 const chooser=await choose(peer);
 await chooser.setFiles(file(copy));
 await expect(peer.locator('#ot-backup-message')).toContainText('База изменилась в другой вкладке');
 await peer.locator('#ot-update-restore').tap();
 await expect.poll(()=>dialogs).toEqual([['alert',expect.stringContaining('База изменилась в другой вкладке')]]);
 await checkReturn(page);
});

test('Копия PWA в очереди не затирает справочник и страховочную копию при неизменном журнале',async({page})=>{
 const peer=await open(page,true);
 const renamed={materialsV1:[{...sill,name:'Подоконник другой'}]},dialogs=[];
 peer.on('dialog',d=>{dialogs.push([d.type(),d.message()]);return d.dismiss();});
 const first=await page.context().newPage();
 await first.goto(url);
 await first.locator('#ot-backup-button').tap();
 await queue(page,[()=>restore(first,{...copy,database,directories:renamed}),()=>peer.locator('#ot-update-restore').tap()]);
 await expect.poll(()=>dialogs).toEqual([['alert',expect.stringContaining('Данные изменились')]]);
 await expect(peer.locator('#ot-update-restore')).toBeEnabled();
 expect(await read(peer)).toEqual([database,database,database,renamed]);
 expect(await peer.evaluate(k=>localStorage.getItem(k),update)).toBe(snapshot);
});

for(const fallback of [false,true])test('Номер записи защищает восстановление при задержке обновления localStorage · '+(fallback?'IndexedDB':'Web Locks'),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const peer=await open(page);
 // Model a renderer that has not received the other tab's localStorage
 // changes yet. Writes still go to the real origin. Neither lock is mocked.
 await page.evaluate(()=>{
  const values=new Map(Object.entries(localStorage)),get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k){
   return this===localStorage?(values.get(k)??null):get.call(this,k);
  };
 });
 await restore(peer,copy);
 await peer.waitForFunction(()=>window.otDatabaseSnapshot?.().orders[0]?.name==='Из копии');
 await submit(page);
 await expect(page.locator('.ot-supplier-action [role=alert]')).toContainText('другой вкладке');
 await expect(page.getByLabel('Количество к возврату')).toHaveValue('0,5');
 await page.reload();
 expect(await read(page)).toEqual([copy.database,copy.database,database,copy.directories]);
 expect(await page.evaluate(()=>window.otSupplierReport())).toMatchObject({credit:0,receivable:0,issues:[]});
});

for(const fallback of [false,true])test('Закрытие карточки отменяет возврат ещё до popstate · '+(fallback?'IndexedDB':'Web Locks'),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const peer=await open(page);
 const before=[database,null,null,directories];
 expect(await read(page)).toEqual(before);
 // Delay only the Back transition. Release the real lock after the user
 // closes the card, while its elements are still attached to the document.
 await page.evaluate(()=>{
  const back=history.back.bind(history);
  history.back=()=>{window.finishBack=()=>{history.back=back;back();};};
 });
 try{
  // Both paths use the writers store for the final synchronous commit.
  await holdFallback(page);
  const send=page.getByRole('button',{name:'Провести возврат'});
  try{
   await submit(page);
   await expect(send).toBeDisabled();
   await page.locator('#az-modal-close').tap();
   await page.waitForFunction(()=>typeof window.finishBack==='function');
  }finally{await page.evaluate(()=>window.releaseJournal());}
  await expect(send).toBeEnabled();
  expect(await read(page)).toEqual(before);
  expect(await read(peer)).toEqual(before);
 }finally{await page.evaluate(()=>window.finishBack?.());}
 await expect(page.locator('#az-modal')).toBeHidden();
 await page.reload();
 expect(await read(page)).toEqual(before);
 expect(await page.evaluate(()=>({
  stock:window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items).rows[0],
  supplier:window.otSupplierReport(),issues:window.otJournalIntegrity(window.otDatabaseSnapshot())
 }))).toMatchObject({stock:{qty:2,value:200},supplier:{credit:0,received:0,receivable:0,issues:[]},issues:[]});
});
