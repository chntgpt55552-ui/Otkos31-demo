'use strict';
const {test,expect}=require('@playwright/test');
const key='otkos31_orders_alzex_one_journal_v1',fallback=key+'-previous-good';
const home='http://127.0.0.1:8080/';
const valid={schemaVersion:12,devProjectsV1:true,orders:[{id:'one',name:'Учебный',parent:null,status:'В работе'}],journal:[]};
async function open(page,backup,primary=null){
 const warnings=[];
 page.on('dialog',async d=>{warnings.push(d.message());await d.dismiss();});
 await page.addInitScript(({key,backup,fallback,primary})=>{
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[{id:'foam',name:'Пена',unit:'шт'}]}));
  if(primary!==null)localStorage.setItem(key,primary);
  localStorage.setItem(fallback,backup);
 },{key,fallback,backup,primary});
 await page.goto(home);
 return warnings;
}
const read=p=>p.evaluate(({key,fallback})=>[localStorage.getItem(key),localStorage.getItem(fallback),window.otDatabaseSnapshot().orders.map(o=>o.id)],{key,fallback});
const save=p=>p.evaluate(()=>{
 try{
  window.otAddStockPurchase({id:'supply',kind:'purchase',orderId:null,name:'Пена',date:'2026-01-03',
   materialId:'foam',materialBaseUnit:'шт',materialFactor:1,account:'Наличные',location:'Склад',
   qty:1,unit:'шт',price:100,amount:100,paid:false,done:false,stockReceived:false});
  return 'saved';
 }catch(e){return e.message;}
});
for(const [kind,bad] of [['truncated','{"orders":'],['duplicate order',JSON.stringify({...valid,orders:[...valid.orders,...valid.orders]})]]){
 test('Missing primary and '+kind+' fallback block demo creation and journal writes',async({page})=>{
  const warnings=await open(page,bad);
  expect(await read(page)).toEqual([null,bad,[]]);
  expect(warnings.join(' ')).toContain('Запись заблокирована');
  expect(await save(page)).toContain('Требуется восстановление');
  expect(await read(page)).toEqual([null,bad,[]]);
 });
}
test('A valid primary still opens if the fallback is unreadable',async({page})=>{
 const raw=JSON.stringify(valid);
 expect(await open(page,'{',raw)).toEqual([]);
 expect(await read(page)).toEqual([raw,'{',['one']]);
});
for(const primary of [null,'{']){
 test('Fallback after '+(primary===null?'missing':'damaged')+' primary cannot overwrite a newer recovery source',async({page})=>{
  const backup=JSON.stringify(valid),newer=JSON.stringify({...valid,revision:2});
  const warnings=await open(page,backup,primary);
  expect(warnings.join(' ')).toContain('резервной копии');
  expect(await read(page)).toEqual([primary,backup,['one']]);
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[fallback,newer]);
  expect(await save(page)).toContain('другой вкладке');
  expect(await read(page)).toEqual([primary,newer,['one']]);
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[fallback,backup]);
  expect(await save(page)).toBe('saved');
  const [stored,retained]=await read(page);
  expect(retained).toBe(backup);
  expect(JSON.parse(stored).journal.map(t=>t.id)).toEqual(['supply']);
 });
}
