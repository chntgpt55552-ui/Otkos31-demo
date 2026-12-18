'use strict';
const {test,expect}=require('@playwright/test');
test('Сводка закупки в документах сверяет заказ, остаток, расход и альтернативные единицы',async({page})=>{
 await page.addInitScript(()=>{
  const date='2026-01-03';
  const foam={id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500};
  const sill={id:'sill',name:'Подоконник ПВХ',unit:'м²'};
  const orders=['a','b'].map(id=>({id,name:'Заказ '+id,status:'В работе',parent:null,date,
   importedCostsV1:[['Пена','баллон',2,100],['Пена','мл',500,.2],[sill.name,sill.unit,2,100]],
   quoteDraftsV1:{mode:'simple',vat:0,simple:[['Монтаж','п.м.',2,1000]]}}));
  const purchase=(item,order,qty)=>({id:'buy-'+item.id,kind:'purchase',orderId:null,procurementOrderIdV1:order,
   materialId:item.id,unit:item.unit,name:item.name,qty,price:100,amount:qty*100,date,done:false,paid:false,
   stockReceived:true,stockReceivedOn:date,account:'Наличные',location:'Основной склад',counterparty:'Учебный поставщик'});
  const journal=[purchase(foam,'a',2),purchase(sill,'b',2)];
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[foam,sill]}));
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify({schemaVersion:11,devProjectsV1:true,orders,journal}));
 });
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>{
  const order=window.otDatabaseSnapshot().orders[0];
  const model=window.OtOrderPlanning,q={...model.draftQuote(order),version:1};
  const spec={rows:[],parts:[]},ctx={measure:()=>spec,sills:()=>[],
   cost:()=>model.productionCostSource({order,spec,sills:[]},window.OtOrderShared),
   stockSnapshot:()=>window.otPacketStock(order)};
  const sheet=()=>window.OtCalcPacket.dossier(order,q,ctx)[2].blocks.find(b=>b.title==='Материалы без внутренних цен').rows;
  const before=sheet();
  window.otPostStockOut({id:'used',orderId:order.id,materialId:'foam',qty:1,unit:'баллон',
   location:'Основной склад',date:'2026-01-04'});
  return {before,after:sheet(),size:window.otStockJournal().length};
 });
 expect(result.before).toEqual([['Пена · баллон','3','2','0','1'],['Подоконник ПВХ · м²','2','0','0','2']]);
 expect(result.after).toEqual([['Пена · баллон','2','1','0','1'],result.before[1]]);
 expect(result.size).toBe(3);
});
