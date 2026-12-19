'use strict';
const {test,expect}=require('@playwright/test');
test('Возврат материала меняет только остаток своего подпроекта, до и после перезапуска',async({page})=>{
 const date='2026-03-08',location='Основной склад';
 const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
 const order=(id,parent=null)=>({id,name:'Проект '+id,parent,date,status:'В работе'});
 const orders=[order('root'),order('floor','root'),order(21,'floor'),order(22,'floor')];
 const journal=[21,22].map((id,i)=>({
  id:'buy-'+id,kind:'purchase',orderId:null,procurementOrderIdV1:String(id),direct:true,
  materialId:sill.id,name:sill.name,qty:0.3,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,
  price:i?300:100,amount:i?90:30,done:false,paid:false,stockReceived:true,stockReceivedOn:date,account:'Наличные',
  location,counterparty:'Учебный поставщик',date
 }));
 await page.addInitScript(({orders,journal,sill})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)!=null)return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[sill]}));
 },{orders,journal,sill});
 await page.goto('http://127.0.0.1:8080/');
 const post=(id,orderId,qty)=>page.evaluate(input=>window.otPostStockOut(input),{id,orderId,materialId:sill.id,qty,unit:sill.unit,location,date});
 const read=()=>page.evaluate(sill=>{
  const db=window.otDatabaseSnapshot();
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  const own=[21,22].map(id=>{
   const info=window.OtR05Materials.snapshot({id}).lookup({...sill,materialId:sill.id,qty:0.3});
   return [info.available,info.price,info.consumed,info.deficit];
  });
  return {journal:db.journal,issues:report.issues,own,value:report.rows[0].value};
 },sill);
 expect(await post('use-a',21,0.3)).toMatchObject({orderId:21,stockCost:30});
 expect(await post('use-b',22,0.1)).toMatchObject({orderId:22,stockCost:30});
 await page.evaluate(({date,location})=>window.otReturnStock('use-a',0.1,location,date,'Частичный возврат'),{date,location});
 const before=await read();
 expect(before).toMatchObject({issues:[],own:[[0.1,100,0.2,0],[0.2,300,0.1,0]],value:70});
 await page.reload();
 expect(await read()).toEqual(before);
 await expect(post('over-a',21,0.2)).rejects.toThrow(/для этого заказа/);
 await expect(post('over-b',22,0.3)).rejects.toThrow(/для этого заказа/);
 expect(await read()).toEqual(before);
 expect(await post('last-a',21,0.1)).toMatchObject({stockCost:10});
 expect(await post('last-b',22,0.2)).toMatchObject({stockCost:60});
 await page.reload();
 expect(await read()).toMatchObject({issues:[],own:[[0,100,0.3,0],[0,300,0.3,0]],value:0});
});
