'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
const key='otkos31_orders_alzex_one_journal_v1';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function start(p,root='Закрыто',floor='Закрыто'){
 await p.addInitScript(({key,root,floor})=>{
  if(localStorage.getItem(key))return;
  const date='2026-03-08',order=(id,parent,status='Закрыто')=>({id,parent,name:'Участок '+id,status,date});
  const orders=[order('root',null,root),order('floor','root',floor),order('a','floor','Отказ'),order('b','floor')];
  const m={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
  const item={qty:2,unit:m.unit,materialId:m.id,materialFactor:1,materialBaseUnit:m.unit,name:m.name,
    location:'Основной склад',date,done:true};
  const journal=['a','b'].map((id,n)=>{
   const price=n?500:100;
   return {...item,id:'p'+id,kind:'purchase',orderId:null,procurementOrderIdV1:id,qty:3,price,amount:3*price,
     paid:true,stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик'};
  });
  journal.push({...item,id:'issue',kind:'stockOut',orderId:'a',price:100,amount:200,stockCost:200,orderStockCostV1:true},
   {id:'wb',kind:'accrual',name:'Монтаж',orderId:'b',unit:'п/м',qty:2,price:1000,amount:2000,date,done:true},
   {id:'pay',kind:'payment',name:'Оплата',orderId:'root',amount:2000,account:'Наличные',date,done:true,paid:true});
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[m]}));
 },{key,root,floor});
 await p.goto('http://127.0.0.1:8080/');
}
const inspect=page=>page.evaluate(()=>{
 const db=window.otDatabaseSnapshot(),stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
 const {summary}=window.otJointAnalytics('root');
 return {summary,stock:[...stock.directStock.get('sill')].map(([id,e])=>[id,e.qty,e.cents]),
  issues:[...window.otJournalIntegrity(db),...stock.issues,...window.otValidateFinancialJournal(db.journal,db.orders)]};
});


const move=async(p,kind)=>p.evaluate(kind=>{
 const location='Основной склад',date='2026-03-08';
 if(kind==='stockReturn')window.otReturnStock('issue',0.5,location,date,'Частичный возврат');
 else window.otPostStockOut({id:'extra',orderId:'a',materialId:'sill',qty:0.5,unit:'п.м.',location,date});
},kind);
const initial={summary:{performed:2000,received:2000,actualCost:200,currentProfit:1800},
 stock:[['a',1,10000],['b',3,150000]],issues:[]};

test('Возврат с вложенного отказа недоступен до повторного открытия проекта',async({page:p})=>{
 await start(p);
 const before=await read(p);
 expect(await inspect(p)).toMatchObject(initial);
 await p.locator('#ot-module-nav [data-module=stock]').tap();
 const section=p.locator('#ot-module-page details').filter({has:p.locator('summary',{hasText:/^Возвраты с заказов$/})});
 await section.locator('summary').tap();
 const row=section.locator('[data-return-issue=issue]');
 await expect(row).toContainText(/закрыт/i);
 await expect(row.getByRole('button')).toHaveCount(0);
 await p.reload();
 expect(await read(p)).toEqual(before);
});

for(const kind of ['stockOut','stockReturn']){
 test('Закрытый этаж защищает журнал подчинённого отказа · '+kind,async({page:p})=>{
  await start(p,'Исполнено');
  const before=await read(p);
  expect(await inspect(p)).toMatchObject(initial);
  await expect(move(p,kind)).rejects.toThrow(/закрыт/i);
  await p.reload();
  expect(await inspect(p)).toMatchObject(initial);
  expect(await read(p)).toEqual(before);
 });
}

test('После открытия обоих предков возврат уменьшает затраты только своего участка',async({page:p})=>{
 await start(p,'Исполнено','Исполнено');
 const before=await read(p);
 expect(await inspect(p)).toMatchObject(initial);
 await move(p,'stockReturn');
 await p.reload();
 const after=await read(p);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'stockReturn',returnOf:'issue',qty:0.5,amount:-50,orderId:'a'});
 expect(await inspect(p)).toMatchObject({summary:{performed:2000,received:2000,actualCost:150,currentProfit:1850},
  stock:[['a',1.5,15000],['b',3,150000]],issues:[]});
});
