'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад',supplier='Учебный поставщик';
const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const order=(id,name,parent=null)=>({id,name,parent,date,status:'В работе'});
const purchase=id=>({id:'buy-'+id,kind:'purchase',orderId:null,procurementOrderIdV1:String(id),direct:true,
  materialId:sill.id,name:sill.name,qty:0.7,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,price:id===21?100:300,
  amount:id===21?70:210,liabilityConfirmed:true,done:false,paid:false,stockReceived:false,account:'Наличные',location,counterparty:supplier,date});
const url='http://127.0.0.1:8080/';
const key='otkos31_orders_alzex_one_journal_v1';
async function start(page){
 const orders=[order('root','Учебный объект'),order(21,'Секция','root'),order(22,'Секция','root')];
 const journal=[purchase(21),purchase(22)];
 await page.addInitScript(({key,orders,journal,sill,supplier})=>{
  if(localStorage.getItem(key)!=null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[sill],counterparty:[supplier]}));
 },{key,orders,journal,sill,supplier});
 await page.goto(url);
}
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).journal,key);
async function draft(page,pay){
 await page.evaluate(()=>window.otOpenWarehouseCard('buy-21'));
 const card=page.locator('#az-modal');
 await card.getByLabel(pay?'Оплачено':'Получено на склад',{exact:true}).check();
 if(!pay)await card.getByLabel('Количество к получению',{exact:true}).fill('0,3');
 return card.locator('#ot-warehouse-save');
}
for(const fallback of [false,true])test('Параллельная оплата и приёмка с повтором в свежей карточке · '+(fallback?'IndexedDB':'Web Locks'),async({page,context})=>{
 if(fallback)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 await start(page);
 const peer=await context.newPage();
 await peer.goto(url);
 const tabs=[page,peer];
 const before=await read(page);
 const buttons=await Promise.all(tabs.map((p,i)=>draft(p,i===0)));
 if(!fallback){
  // Hold the real journal lock until both confirmations have been submitted.
  await page.evaluate(key=>new Promise(resolve=>{
   navigator.locks.request(key,()=>new Promise(release=>{window.releaseJournal=release;resolve();}));
  }),key);
 }
 await Promise.all(buttons.map(b=>b.tap()));
 if(!fallback){
  for(const b of buttons)await expect(b).toBeDisabled();
  expect(await read(page)).toEqual(before);
  await page.evaluate(()=>window.releaseJournal());
 }
 const flags=()=>Promise.all(tabs.map(p=>p.locator('#az-modal.az-visible').isVisible()));
 await expect.poll(async()=>(await flags()).filter(Boolean).length).toBe(1);
 const rejected=(await flags()).indexOf(true);
 const card=tabs[rejected].locator('#az-modal');
 await expect(card.locator('#ot-receipt-error')).toContainText('База изменилась в другой вкладке');
 if(rejected===0)await expect(card.getByLabel('Оплачено',{exact:true})).toBeChecked();
 else await expect(card.getByLabel('Количество к получению',{exact:true})).toHaveValue('0,3');
 const fresh=await context.newPage();
 await fresh.goto(url);
 const [row,other]=await read(fresh);
 expect(other).toEqual(before[1]);
 expect(row.paid).toBe(rejected===1);
 expect((row.stockReceiptsV1||[]).map(r=>r.qty)).toEqual(rejected===0?[0.3]:[]);
 await (await draft(fresh,rejected===0)).tap();
 await expect(fresh.locator('#az-modal.az-visible')).toHaveCount(0);
 await fresh.reload();
 const saved=await read(fresh);
 expect(saved).toHaveLength(2);
 expect(saved[0]).toMatchObject({paid:true,stockReceiptsV1:[{qty:0.3}]});
 expect(saved[1]).toEqual(before[1]);
 expect(await fresh.evaluate(()=>window.otFinancialSummary().warehousePurchasesPaid)).toBe(70);
});
test('Одноимённые секции различимы до и после открытия карточки',async({page})=>{
 await start(page);
 await page.locator('[data-orders-open="root"]').first().tap();
 const kids=page.locator('#r06-children');
 if(!await kids.evaluate(el=>el.open))await kids.locator('summary').tap();
 for(const id of [21,22])await expect(kids).toContainText('№ '+id+' · Секция');
 await kids.locator('button').filter({hasText:'№ 22 · Секция'}).first().tap();
 await expect(page.locator('#oc-title')).toContainText('№ 22 · Секция');
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().orders.map(o=>o.name))).toEqual(['Учебный объект','Секция','Секция']);
});
