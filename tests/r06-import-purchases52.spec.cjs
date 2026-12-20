'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/',key='otkos31_orders_alzex_one_journal_v1',dirs='otkos31_tx_directories_v1';
const date='2026-03-01',account='Наличные',counterparty='Учебный поставщик';
const item={id:'foam',name:'Пена монтажная',unit:'шт.'};
const order={id:'a',name:'Учебный проект',date,status:'В работе',parent:null};
const purchase={id:'buy',kind:'purchase',orderId:null,materialId:item.id,name:item.name,
 materialBaseUnit:item.unit,materialFactor:1,unit:item.unit,qty:2,price:100,amount:200,
 location:'Основной склад',counterparty,account,date,stockReceived:true,stockReceivedOn:date,done:true,paid:true};
const pending={...purchase,done:false,paid:false,stockReceived:false,stockReceivedOn:undefined};
const snapshot=page=>page.evaluate(([k,d])=>[k,k+'-previous-good',k+'-before-import',d,'otRemnantsV1']
 .map(id=>localStorage.getItem(id)),[key,dirs]);
async function open(page){
 await page.addInitScript(({key,dirs,item,order})=>{
  if(localStorage.getItem(key)!==null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders:[order],journal:[]}));
  localStorage.setItem(dirs,JSON.stringify({materialsV1:[item]}));
 },{key,dirs,item,order});
 await page.goto(url);
 await page.locator('#ot-backup-button').tap();
}
async function load(page,journal,version=3){
 const payload={format:'otkos31-backup',version,directories:{materialsV1:[item],counterparty:[counterparty]},
  database:{schemaVersion:version===1?1:12,devProjectsV1:true,orders:[order],journal},
  ...(version===1?{}:{wageTariffs:[],cuttingLedger:{items:[]}})};
 const chooser=page.waitForEvent('filechooser');
 await page.locator('#ot-import').tap();
 await (await chooser).setFiles({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
}
test('Импорт закупок останавливается до подтверждения и сохраняет действующую базу',async({page})=>{
 await open(page);
 const before=await snapshot(page),dialogs=[];
 page.on('dialog',d=>{dialogs.push(d.type());return d.dismiss();});
 const message=page.locator('#ot-backup-message');
 for(const [name,entry] of [
  ['несовместимая сумма',{...purchase,amount:1}],
  ['коэффициент базовой единицы',{...purchase,materialFactor:100}],
  ['доля копейки',{...purchase,amount:200.003}],
  ['отрицательная цена',{...purchase,price:-100}],
  ['отрицательное количество в заявке',{...pending,qty:-2}],
  ['отрицательная сумма в заявке',{...pending,amount:-1}],
  ['утраченная ссылка на материал в заявке',{...pending,materialId:'missing'}],
  ['чужой заказ закупки',{...pending,procurementOrderIdV1:'missing'}],
  ['противоречивая скидка',{...purchase,discountMode:'percent',discountValue:35,grossAmount:200,discountAmount:80,amount:120}],
 ]){
  // Clear the previous result so it cannot satisfy the next assertion.
  await message.evaluate(el=>{el.textContent='';});
  await load(page,[entry]);
  await expect(page.locator('#ot-import'),name).toBeEnabled();
  await expect(message,name).toHaveText(/.+/);
  expect(dialogs,name).toEqual([]);
  await expect(message,name).toContainText('Импорт остановлен');
  expect(await snapshot(page),name).toEqual(before);
 }
 expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);
});
for(const [title,version,journal,total] of [
 ['старая копия без цены за единицу',1,[{...purchase,price:undefined,stockReceived:undefined,stockReceivedOn:undefined}],200],
 ['закупки с процентной и фиксированной скидкой',3,[
  {...purchase,grossAmount:200,discountAmount:70,discountMode:'percent',discountValue:35,amount:130},
  {...purchase,id:'second',grossAmount:200,discountAmount:10.15,discountMode:'fixed',discountValue:10.15,amount:189.85}
 ],319.85],
])test('Импорт закупок без переоценки · '+title,async({page})=>{
 await open(page);
 page.once('dialog',d=>d.accept());
 const nextPage=page.waitForEvent('load');
 await load(page,journal,version);
 await nextPage;
 const result=await page.evaluate(account=>{
  const rows=window.otStockJournal(),report=window.otStockReport(rows,window.otMaterialCore.read().items);
  return {issues:report.issues,stock:report.rows[0],balance:window.otAccountReport().balances[account],
   amounts:rows.map(r=>r.amount),prices:rows.map(r=>r.price??null)};
 },account);
 expect(result).toMatchObject({issues:[],stock:{qty:2*journal.length,value:total},balance:-total,
  amounts:journal.map(r=>r.amount),prices:journal.map(r=>r.price??null)});
});
