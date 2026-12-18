const {test,expect}=require('@playwright/test');
const url='http://127.0.0.1:8080/';
const dbKey='otkos31_orders_alzex_one_journal_v1';
const saved=page=>page.evaluate(key=>JSON.parse(window.otStorage.getItem(key)),dbKey);
async function openMaterials(page,mixed){
 await page.setViewportSize({width:360,height:820});
 await page.goto(url);
 await page.evaluate(({dbKey,mixed})=>{
  const d=window.otDirectoryAPI.read(),account=window.otAccountRegistry.options()[0].id;
  const supplier='Поставщик учебного заказа';
  d.counterparty=[...(d.counterparty??[]),supplier];
  d.materialsV1=[{id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500}];
  d.purchaseOffers=[{materialId:'foam',unit:'баллон',supplier,price:200,discount:20,mode:'percent',account}];
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(d));
  const order={id:'synthetic',name:'Учебный заказ',status:'В работе',parent:null,
   importedCostsV1:[['Пена','баллон',3,90],mixed?['Пена','мл',1000,0.18]:['Пена','баллон',2,90]]};
  const seed={id:'seed',kind:'purchase',qty:2,unit:'баллон',price:100,amount:200,paid:true,done:true,
   account,date:new Date().toLocaleDateString('sv-SE'),location:'Основной склад',counterparty:supplier};
  const journal=[{...seed,...window.otMaterialCore.bind(seed,'foam',null)}];
  window.otStorage.setItem(dbKey,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal}));
 },{dbKey,mixed});
 await page.reload();
 await page.locator('[data-orders-open="synthetic"]').click();
 const card=page.locator('#ot-order-card');
 await card.locator('[data-r06-go=materials]').click();
 return card;
}
for(const mixed of [false,true])test('Общий дефицит пены указан один раз · '+(mixed?'баллоны и мл':'баллоны'),async({page})=>{
 const card=await openMaterials(page,mixed);
 const before=await saved(page),rows=card.locator('.r05-heading:visible');
 await expect(rows).toHaveCount(2);
 await expect(rows.locator('.r06-deficit:visible')).toHaveText(['Общий дефицит 3 баллон']);
 await expect(rows.last().locator('.r06-qty')).toHaveText(mixed?'1000 мл':'2 баллон');
 await card.getByRole('button',{name:'Закупка по дефициту'}).click();
 const lines=page.locator('dialog[open] .r05-request-line');
 await expect(lines).toHaveCount(1);
 await expect(lines.getByLabel('Количество')).toHaveValue('3');
 expect(await saved(page)).toEqual(before);
});
test('DEV-006 обе кнопки приёмки отклоняют ошибочное количество до и после частичного прихода',async({page})=>{
 const card=await openMaterials(page,false);
 await card.getByRole('button',{name:'Закупка по дефициту'}).click();
 const dlg=page.locator('dialog[open].r05-supply');
 await dlg.getByLabel('Поставщик').selectOption({label:'Поставщик учебного заказа'});
 await dlg.getByRole('button',{name:'Создать заявку'}).click();
 await dlg.getByRole('button',{name:'Готово'}).click();
 await expect(dlg).toHaveCount(0);
 const order=await saved(page);
 expect(order.journal).toHaveLength(2);
 const id=order.journal.at(-1).id;
 const modal=page.locator('#az-modal'),qty=modal.getByLabel('Количество к получению');
 const open=async()=>{
  await page.goto(url);
  await page.evaluate(id=>window.otOpenWarehouseCard(id),id);
  await modal.getByLabel('Получено на склад').check();
 };
 const top=modal.locator('#az-modal-save-top'),bottom=modal.locator('#ot-warehouse-save');
 const invalid=async()=>{
  const before=await saved(page);
  await modal.getByLabel('Оплачено',{exact:true}).check();
  for(const button of [top,bottom]){
   for(const input of ['-','.','1e',' ','0','4']){
    await qty.fill('');
    await qty.pressSequentially(input);
    await button.click();
    await expect(modal).toHaveClass(/az-visible/);
    await expect(modal.getByRole('alert')).toContainText(/количество/i);
    await expect(modal.getByRole('alert')).toBeInViewport({ratio:1});
    expect(await saved(page)).toEqual(before);
   }
  }
  await modal.getByLabel('Оплачено',{exact:true}).uncheck();
 };
 await open();
 await invalid();
 await qty.fill('0,5');
 await top.click();
 await expect(modal).not.toHaveClass(/az-visible/);
 await open();
 const partial=await saved(page);
 expect(partial.journal.at(-1)).toMatchObject({stockReceived:false,paid:false,stockReceiptsV1:[{qty:0.5}]});
 await invalid();
 // Only an explicitly cleared field means "receive the remainder".
 await qty.fill('');
 await bottom.click();
 await expect(modal).not.toHaveClass(/az-visible/);
 await page.goto(url);
 const received=await saved(page);
 expect(received.journal).toHaveLength(2);
 expect(received.journal.at(-1)).toMatchObject({stockReceived:true,paid:false,stockReceiptsV1:[{qty:0.5},{qty:2.5}]});
 expect(await page.evaluate(()=>window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items).rows[0]))
  .toMatchObject({qty:5,average:136,value:680});
});
