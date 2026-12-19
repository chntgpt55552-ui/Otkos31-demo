const {test,expect}=require('@playwright/test');
const url='http://127.0.0.1:8080/';
const supplier='Учебный поставщик';
const dbKey='otkos31_orders_alzex_one_journal_v1';
const dirKey='otkos31_tx_directories_v1';
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const openRequest=async page=>{
 await page.getByRole('button',{name:'Закупка по дефициту'}).click();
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
 await page.locator('[data-r06-go=materials]').click();
}
test('Live procurement group preserves order after receipt',async({page})=>{
 await setup(page);
 const dlg=await openRequest(page);
 await dlg.getByLabel('Поставщик').selectOption({label:supplier});
 await dlg.locator('.r05-request-line').filter({hasText:'Подоконник'}).getByLabel('Цена, ₽').fill('410,50');
 await dlg.getByRole('button',{name:'Создать заявку'}).click();
 await expect(dlg).toContainText('Заявка создана');
 await dlg.getByRole('button',{name:'Готово'}).click();
 await page.goto(url);
 const entry=(await read(page)).journal.find(t=>t.materialId==='sill'&&t.procurementOrderIdV1);
 await page.evaluate(e=>window.otOpenWarehouseCard(e.id),entry);
 const modal=page.locator('#az-modal');
 await modal.getByLabel('Получено на склад').check();
 await modal.getByLabel('Количество к получению').fill('1');
 await modal.locator('#az-modal-save-top').click();
 await expect(modal).not.toHaveClass(/az-visible/);
 await page.goto(url);
 const before=await read(page);
 expect(before.journal.find(t=>t.id===entry.id)).toMatchObject({stockReceived:false,stockReceiptsV1:[{qty:1}]});
 page.on('dialog',async d=>{await d.accept()});
 await page.locator('[data-orders-open="r05-order"]').click({button:'right'});
 await page.getByRole('dialog',{name:'Действия проекта'}).getByRole('button',{name:'Удалить',exact:true}).click();
 await page.reload();
 const saved=await read(page);
 expect(saved).toEqual(before);
});
