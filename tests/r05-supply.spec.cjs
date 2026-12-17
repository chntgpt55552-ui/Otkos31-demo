const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const url='http://127.0.0.1:8080/';
const supplier='Учебный поставщик';
const dbKey='otkos31_orders_alzex_one_journal_v1';
const dirKey='otkos31_tx_directories_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const openRequest=async page=>{
 await page.locator('[data-r05-procure]:visible').first().click();
 return page.getByRole('dialog',{name:'Закупка по дефициту'});
};
async function setup(page){
 await page.setViewportSize({width:320,height:748});
 await page.goto(url);
 await page.evaluate(({dbKey,dirKey,supplier})=>{
  const d=window.otDirectoryAPI.read(),account=window.otAccountRegistry.options()[0].id;
  d.counterparty=[...(d.counterparty??[]),supplier];
  d.materialsV1=[{id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500},
   {id:'sill',name:'Подоконник',unit:'шт.'}];
  d.purchaseOffers=[{materialId:'foam',unit:'баллон',supplier,price:100,discount:20,mode:'percent',account}];
  window.otStorage.setItem(dirKey,JSON.stringify(d));
  const order={id:'r05-order',name:'Заказ для проверки закупок',status:'В работе',parent:null,
   importedCostsV1:[['Пена','баллон',3,90],['Пена','мл',1000,0.18],['Подоконник','шт.',2,500]]};
  const journal=d.materialsV1.map(({id,unit})=>{
   const t={id:'seed-'+id,kind:'purchase',qty:1,unit,price:20,amount:20,paid:true,done:true,account,
    date:new Date().toLocaleDateString('sv-SE'),location:'Основной склад',counterparty:supplier};
   return {...t,...window.otMaterialCore.bind(t,id,null)};
  });
  window.otStorage.setItem(dbKey,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal}));
 },{dbKey,dirKey,supplier});
 await page.reload();
 await page.locator('[data-orders-open="r05-order"]').click();
 await chooseCardView(page,'supply');
}
test('Дефицит → заявка, частичный приход, повтор и восстановление копии',async({page,browser})=>{
 await setup(page);
 const initial=await read(page);
 const dlg=await openRequest(page);
 const lines=dlg.locator('.r05-request-line');
 await expect(lines).toHaveCount(2);
 expect(await dlg.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 const foam=lines.filter({hasText:'Пена'}),sill=lines.filter({hasText:'Подоконник'});
 await expect(foam.getByLabel('Количество')).toHaveValue('4');
 await expect(sill.getByLabel('Количество')).toHaveValue('2');
 await expect(sill).toContainText('Под заказ');
 const create=dlg.getByRole('button',{name:'Создать заявку'});
 await expect(create).toBeDisabled();
 await dlg.getByLabel('Поставщик').selectOption({label:supplier});
 await expect(foam.getByLabel('Цена, ₽')).toHaveValue('100');
 await expect(sill.getByLabel('Цена, ₽')).toHaveValue('');
 await sill.getByLabel('Цена, ₽').fill('410,50');
 await foam.getByLabel('Количество').fill('4,1');
 await expect(create).toBeDisabled();
 await foam.getByLabel('Количество').fill('4');
 await expect(create).toBeEnabled();
 expect(await read(page)).toEqual(initial);
 await page.evaluate(()=>{
  const submit=window.otAddR05Purchase;
  window.otAddR05Purchase=data=>{window.savedRequest=structuredClone(data);return submit(data);};
 });
 await create.click();
 await expect(dlg).toContainText('Заявка создана');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
  writeText:async text=>{window.requestText=text;}
 }}));
 await dlg.getByRole('button',{name:'Скопировать заявку'}).click();
 const text=await page.evaluate(()=>window.requestText);
 expect(text).toContain(supplier);
 expect(text).toContain('Пена — 4 баллон');
 expect(text).toContain('Подоконник — 2 шт.');
 expect(text).not.toContain(initial.orders[0].name);
 const saved=await read(page);
 expect(saved.orders).toEqual(initial.orders);
 expect(saved.journal.slice(0,2)).toEqual(initial.journal);
 expect(saved.journal).toHaveLength(4);
 const purchased=saved.journal.slice(2);
 for(const t of purchased){
  expect(t).toMatchObject({kind:'purchase',counterparty:supplier,procurementOrderIdV1:'r05-order',
   stockReceived:false,done:false,paid:false,purchaseGroupId:purchased[0].purchaseGroupId});
  expect(t.orderId==null).toBe(true);
 }
 const direct=purchased.find(t=>t.materialId==='sill');
 expect(direct).toMatchObject({qty:2,price:410.5,amount:821});
 expect(purchased.find(t=>t.materialId==='foam')).toMatchObject({unit:'баллон',qty:4,price:100,amount:320});
 expect(await page.evaluate(()=>{
  try{window.otAddR05Purchase(window.savedRequest);return false;}catch{return true;}
 })).toBe(true);
 expect(await read(page)).toEqual(saved);
 await dlg.getByRole('button',{name:'Готово'}).click();
 await expect(dlg).toHaveCount(0);
 await chooseCardView(page,'supply');
 await expect(await openRequest(page)).toContainText('Дефицита нет');
 await dlg.getByRole('button',{name:'Закрыть'}).click();
 const balance=()=>page.evaluate(()=>{
  const order=window.otDatabaseSnapshot().orders[0];
  return window.OtR05Materials.snapshot(order).lookup({name:'Подоконник',unit:'шт.',qty:2});
 });
 const receive=expectedReceived=>page.evaluate(({direct,expectedReceived})=>{
  window.otConfirmWarehouseEntry(direct.id,{receive:true,receiveOn:direct.date,receiveQty:1,
   receiptId:'receipt-'+expectedReceived,expectedReceived});
 },{direct,expectedReceived});
 await expect.poll(balance).toMatchObject({source:'order',available:0,incoming:2,deficit:0,price:410.5});
 await receive(0);
 expect(await balance()).toMatchObject({available:1,incoming:1,deficit:0,price:410.5});
 await receive(1);
 expect(await balance()).toMatchObject({available:2,incoming:0,deficit:0,price:410.5});
 const received=await read(page);
 expect(received.orders).toEqual(initial.orders);
 expect(received.journal).toHaveLength(4);
 expect(received.journal.find(t=>t.id===direct.id)).toMatchObject({procurementOrderIdV1:'r05-order',paid:false,stockReceived:true});
 await page.goto(url);
 await page.locator('#ot-backup-button').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
 const buffer=require('node:fs').readFileSync(await download.path());
 expect(JSON.parse(buffer).database).toEqual(received);
 const target=await browser.newPage();
 try{
  await target.goto(url);
  await target.locator('#ot-backup-button').click();
  target.once('dialog',d=>d.accept());
  await Promise.all([target.waitForEvent('load'),target.locator('#ot-import-file').setInputFiles(
   {name:'synthetic.json',mimeType:'application/json',buffer})]);
  expect(await read(target)).toEqual(received);
 }finally{await target.close();}
});
test('Изменение цены поставщика отменяет устаревшую заявку без записи',async({page})=>{
 await setup(page);
 const initial=await read(page),dlg=await openRequest(page);
 await dlg.getByLabel('Поставщик').selectOption({label:supplier});
 await dlg.getByRole('checkbox',{name:'Подоконник'}).uncheck();
 await page.evaluate(key=>{
  const d=window.otDirectoryAPI.read();d.purchaseOffers[0].price=150;
  window.otStorage.setItem(key,JSON.stringify(d));
 },dirKey);
 await dlg.getByRole('button',{name:'Создать заявку'}).click();
 await expect(dlg.getByRole('status')).toContainText('изменились');
 expect(await read(page)).toEqual(initial);
});

test('Прямая закупка по замерам без складской цены и без изменений КП',async({page})=>{
 const seed=structuredClone(require('./fixtures/calc-ui-r04.json'));
 delete seed.orders[0].importedCostsV1;
 seed.orders[0].windowTypes[1].cuttingMaterial='laminated';
 await page.goto(url);
 await page.evaluate(({dbKey,dirKey,seed,supplier})=>{
  const d=window.otDirectoryAPI.read();
  d.counterparty=[...(d.counterparty??[]),supplier];
  d.materialsV1=[
   {id:'custom-film',name:'Плёнка проверки',unit:'м²',usageNormV1:{role:'lamination'}},
   {id:'custom-sill',name:'Учебная основа',unit:'п.м.',usageNormV1:{role:'sill'}}
  ];
  window.otStorage.setItem(dirKey,JSON.stringify(d));
  window.otStorage.setItem(dbKey,JSON.stringify(seed));
 },{dbKey,dirKey,seed,supplier});
 await page.reload();
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const before=await read(page);
 await chooseCardView(page,'supply');
 const dlg=await openRequest(page);
 const lines=dlg.locator('.r05-request-line');
 await expect(lines).toHaveCount(2);
 await expect(lines.filter({hasText:'Учебная основа'}).getByLabel('Количество')).toHaveValue('2,5');
 await dlg.getByLabel('Поставщик').selectOption({label:supplier});
 await lines.filter({hasText:'Плёнка проверки'}).getByLabel('Цена, ₽').fill('350');
 await lines.filter({hasText:'Учебная основа'}).getByLabel('Цена, ₽').fill('560');
 await dlg.getByRole('button',{name:'Создать заявку'}).click();
 await expect(dlg).toContainText('Заявка создана');
 await dlg.getByRole('button',{name:'Готово'}).click();
 await expect(dlg).toHaveCount(0);
 const after=await read(page);
 expect(after.orders).toEqual(before.orders);
 expect(after.journal).toHaveLength(2);
 expect(after.journal.find(t=>t.materialId==='custom-sill')).toMatchObject({qty:2.5,price:560,amount:1400});
 expect(after.journal.find(t=>t.materialId==='custom-film')).toMatchObject({qty:1.21,price:350,amount:423.5});
 await chooseCardView(page,'supply');
 const plan=await page.locator('#oc-supply').evaluate(n=>n.r04Materials);
 expect(plan.find(t=>t.materialId==='custom-film')).toMatchObject({price:350,priceSource:'order'});
 expect(plan.find(t=>t.materialId==='custom-sill')).toMatchObject({price:560,priceSource:'order'});
 await expect(await openRequest(page)).toContainText('Нет подтверждённых позиций');
});
