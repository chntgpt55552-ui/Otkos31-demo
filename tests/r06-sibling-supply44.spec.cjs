'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад',supplier='Учебный поставщик';
const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,name,parent=null)=>({id,name,parent,date,status:'В работе'});
const purchase=id=>({id:'buy-'+id,kind:'purchase',orderId:null,procurementOrderIdV1:String(id),direct:true,
  materialId:sill.id,name:sill.name,qty:0.7,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,price:id===21?100:300,
  amount:id===21?70:210,liabilityConfirmed:true,done:false,paid:false,stockReceived:false,account:'Наличные',location,counterparty:supplier,date});
async function start(page){
 const orders=[order('root','Учебный объект'),order('floor','Этаж','root'),order(21,'Секция А','floor'),order(22,'Секция Б','floor')];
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

async function check(page){
 return page.evaluate(sill=>{
  const summary=window.otFinancialSummary(),db=window.otDatabaseSnapshot();
  return {debt:summary.obligations, paid:summary.warehousePurchasesPaid, planned:summary.plannedExpenses,issues:summary.stockIssues,
    integrity:window.otJournalIntegrity(db), sizes:db.journal.map(t=>t.stockReceiptsV1?.length??0),
    rows:[21,22].map(id=>{
     const x=window.OtR05Materials.snapshot({id}).lookup({...sill,materialId:sill.id,qty:0.7});
     return [x.available,x.incoming,x.deficit,x.price];
    })};
 },sill);
}
const modal=page=>page.locator('#az-modal');
async function post(page,id,qty,pay=false){
 await page.evaluate(id=>window.otOpenWarehouseCard('buy-'+id),id);
 const m=modal(page);
 if(id===21&&pay){
  expect.soft(await m.getByLabel('Количество к получению',{exact:true}).getAttribute('placeholder')).toMatch(/0[.,]4 п.м./);
  expect.soft(await m.locator('input').evaluateAll(nodes=>nodes.map(n=>n.value).join('|'))).toMatch(/0[.,]3 \/ 0[.,]7 п.м./);
 }
 if(qty!==null){
  await m.getByLabel('Получено на склад',{exact:true}).check();
  await m.getByLabel('Количество к получению',{exact:true}).fill(qty);
 }
 if(pay)await m.getByLabel('Оплачено',{exact:true}).check();
 await m.locator('#ot-warehouse-save').tap();
 await expect(m).not.toHaveClass(/az-visible/);
}
test('Две частичные поставки с раздельной оплатой и подтверждённым долгом',async({page,context})=>{
 await context.grantPermissions(['clipboard-write','clipboard-read']);
 const lines=await start(page);
 const initial={debt:280,paid:0,planned:280,issues:[],integrity:[],sizes:[0,0],rows:[[0,0.7,0,100],[0,0.7,0,300]]};
 expect(await check(page)).toEqual(initial);
 await post(page,21,'0,1');
 await post(page,22,'0,4',true);
 await post(page,21,'0,2');
 const partial={...initial,debt:70,paid:210,planned:70,sizes:[2,1],rows:[[0.3,0.4,0,100],[0.4,0.3,0,300]]};
 expect(await check(page)).toEqual(partial);
 const [first,second]=await lines.allInnerTexts();
 expect.soft(first).toMatch(/осталось 0[.,]4 п.м. .*Секция А .*Получено частично · 0[.,]3 \/ 0[.,]7 п.м. · Не оплачено/);
 expect.soft(second).toMatch(/осталось 0[.,]3 п.м. .*Секция Б .*Оплачено/);
 await page.locator('[data-supplier-requests]').getByRole('button',{name:'Скопировать заявку'}).tap();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('Подоконник ПВХ');
 const copy=await page.evaluate(()=>navigator.clipboard.readText());
 expect.soft(copy).toMatch(/0[.,]4 п.м. — 40[.,]00 ₽/);
 expect.soft(copy).toMatch(/0[.,]3 п.м. — 90[.,]00 ₽/);
 expect(copy).toMatch(/Итого: 130[.,]00 ₽/);
 expect(copy).not.toContain('Секция');
 await page.reload();
 expect(await check(page)).toEqual(partial);
 await post(page,21,null,true);
 const paid={...partial,debt:0,paid:280,planned:0};
 expect(await check(page)).toEqual(paid);
 await post(page,21,'');
 await post(page,22,'');
 await page.reload();
 expect(await check(page)).toEqual({...paid,sizes:[3,2],rows:[[0.7,0,0,100],[0.7,0,0,300]]});
});
