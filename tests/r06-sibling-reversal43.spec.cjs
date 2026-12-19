'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
const key='otkos31_orders_alzex_one_journal_v1';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function start(p){
 await p.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const date='2026-03-08',order=(id,parent)=>({id,parent,name:'Участок '+id,status:'В работе',date});
  const orders=[order('root',null),order('floor','root'),order('a','floor'),order('b','floor')];
  const m={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
  const journal=['a','b'].flatMap((id,n)=>{
   const price=n?500:100;
   return [
    {id:'w'+id,kind:'accrual',name:'Монтаж',orderId:id,unit:'п/м',qty:2,price:1000,amount:2000,date,done:false},
    {id:'p'+id,kind:'purchase',orderId:null,procurementOrderIdV1:id,qty:2,unit:m.unit,price,amount:2*price,
     done:false,paid:false,materialId:m.id,materialFactor:1,materialBaseUnit:m.unit,name:m.name,stockReceived:true,
     stockReceivedOn:date,account:'Наличные',location:'Основной склад',counterparty:'Учебный поставщик',date}
   ];
  });
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[m],brigadesV1:[{id:'crew',name:'А',members:['Учебный монтажник']}]}));
 },key);
 await p.goto('http://127.0.0.1:8080/');
 await p.evaluate(()=>{
  const [work]=window.otStockJournal(),brigadeId='crew',date='2026-03-08';
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId,qty:2}],brigadeIds:[brigadeId]});
  window.otCommitBrigadeStage({plan,work,event:{id:'s1',workId:work.id,qty:2,brigadeId,date},rate:300,
   usage:[{materialId:'sill',unit:'п.м.',qty:2,source:'main'}]});
  const issue=window.otStockJournal().find(t=>t.kind==='stockOut');
  window.otReturnStock(issue.id,0.5,issue.location,date,'Частичный возврат');
 });
 await p.reload();
}
const inspect=page=>page.evaluate(()=>{
 const db=window.otDatabaseSnapshot(),stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
 const {summary}=window.otJointAnalytics('root');
 return {summary,stock:[...stock.directStock.get('sill')].map(([id,e])=>[id,e.qty,e.cents]),
  issues:[...window.otJournalIntegrity(db),...stock.issues]};
});
test('Сторно после частичного возврата сохраняет суммы и введённый объём соседнего подпроекта',async({page:p})=>{
 await start(p);
 const before=await read(p);
 const expected={salaryAccrued:600,salaryPaid:0,salaryOwed:600,actualCost:750};
 const stock=[['a',0.5,5000],['b',2,100000]];
 expect(await inspect(p)).toMatchObject({summary:{...expected,performed:2000,currentProfit:1250},stock,issues:[]});
 await p.locator('[data-orders-open=root]').tap();
 await p.getByRole('tab',{name:'Ход работ',exact:true}).tap();
 const row=id=>p.locator('#oc-progress [data-work-id=w'+id+']');
 const field=row('b').locator('[data-progress-fact]');
 await row('b').locator('.r06-work-row').tap();
 await field.fill('1.5');
 await row('a').locator('.r06-work-row').tap();
 await row('a').locator('details>summary').first().tap();
 await row('a').getByRole('button',{name:'Сторнировать этап'}).tap();
 const undo=p.getByRole('dialog',{name:'Сторно этапа'});
 await undo.getByLabel('Причина').fill('Сверка объёма');
 await undo.getByRole('button',{name:'Предпросмотр'}).tap();
 await undo.getByRole('button',{name:'Подтвердить сторно'}).tap();
 await expect(undo).toHaveCount(0);
 const after=await read(p);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'executionReversal',orderId:'a',workId:'wa',qty:2});
 expect(await inspect(p)).toMatchObject({summary:{...expected,performed:0,currentProfit:-750},stock,issues:[]});
 await expect(field).toHaveValue('1.5');
 await p.reload();
 expect(await read(p)).toEqual(after);
});
