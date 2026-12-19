'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад',supplier='Учебный поставщик';
const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,name,parent=null)=>({id,name,parent,date,status:'В работе'});
const purchase=id=>({id:'buy-'+id,kind:'purchase',orderId:null,procurementOrderIdV1:String(id),direct:true,
  materialId:sill.id,name:sill.name,qty:2,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,price:100,
  amount:200,done:false,paid:false,stockReceived:false,account:'Наличные',location,counterparty:supplier,date});
const read=page=>page.evaluate(()=>window.otStockJournal());
async function start(page,secondName='Секция Б'){
 const orders=[order('root','Учебный объект'),order('floor','Этаж','root'),order(21,'Секция А','floor'),order(22,secondName,'floor')];
 const journal=[purchase(21),purchase(22)];
 await page.addInitScript(({orders,journal,sill,supplier})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)!=null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[sill],counterparty:[supplier]}));
 },{orders,journal,sill,supplier});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const stock=page.locator('#ot-module-page');
 for(const re of [/^Закупки$/,/^Заявки поставщикам/,/^Учебный поставщик/]){
  const summary=stock.locator('summary').filter({hasText:re}).first();
  if(!await summary.evaluate(x=>x.parentNode.open))await summary.tap();
 }
 return stock.locator('[data-supplier-requests]').getByRole('button',{name:/Подоконник ПВХ/});
}

test('Соседние подпроекты с одинаковыми закупками различимы до и во время приёмки',async({page})=>{
 const lines=await start(page);
 await expect(lines).toHaveCount(2);
 const before=await read(page);
 expect.soft(await lines.allInnerTexts()).toEqual([expect.stringContaining('Секция А'),expect.stringContaining('Секция Б')]);
 await lines.nth(1).tap();
 const modal=page.locator('#az-modal');
 await expect(modal.getByText('Заказ · Секция Б',{exact:true})).toBeVisible();
 await expect(modal).not.toContainText('Секция А');
 expect(await modal.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
 const receipt=modal.getByLabel('Получено на склад',{exact:true});
 await expect(receipt).toHaveAccessibleDescription('Заказ · Секция Б');
 await receipt.check();
 await modal.getByLabel('Количество к получению',{exact:true}).fill('1');
 await modal.locator('#ot-warehouse-save').tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 await page.reload();
 const saved=await read(page);
 expect(saved[0]).toEqual(before[0]);
 expect(saved[1]).toMatchObject({procurementOrderIdV1:'22',stockReceived:false,paid:false,stockReceiptsV1:[{qty:1}]});
 const available=await page.evaluate(sill=>[21,22].map(id=>window.OtR05Materials.snapshot({id}).lookup({...sill,materialId:sill.id,qty:2}).available),sill);
 expect(available).toEqual([0,1]);
});

test('Одинаковые названия различаются по ID только внутри программы',async({page,context})=>{
 await context.grantPermissions(['clipboard-write','clipboard-read']);
 const lines=await start(page,'Секция А');
 await expect(lines.first()).toContainText('Секция А · № 21');
 await expect(lines.last()).toContainText('Секция А · № 22');
 await page.locator('[data-supplier-requests]').getByRole('button',{name:'Скопировать заявку'}).tap();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('Подоконник ПВХ');
 expect(await page.evaluate(()=>navigator.clipboard.readText())).not.toMatch(/Секция|Учебный объект|№ 2[12]/);
 await lines.first().tap();
 await expect(page.locator('#az-modal')).toContainText('Секция А · № 21');
});
