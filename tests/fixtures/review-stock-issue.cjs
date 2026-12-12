/* Synthetic scenario for the real order card and the isolated phone preview. */
const model=require('../../full-review-import.js');
const full=require('./full-review-synthetic.cjs').withSupplement;
module.exports=function issueFixture(){
 const order=model.preview(full()).order;
 Object.assign(order,{name:'Учебный заказ — выдача и монтаж',status:'В работе'});
 const materialId='material:сэндвич-панель',location='Основной склад';
 const work={id:'review-mount-work',orderId:order.id,kind:'accrual',financeCentre:'slopes',name:'Монтаж откосов',
  qty:4,unit:'п/м',price:1000,amount:4000,done:false,date:'2026-01-02'};
 const purchase={id:'review-ready-receipt',kind:'purchase',qty:1,unit:'лист',price:600,amount:600,done:true,paid:true,
  stockReceived:true,stockReceivedOn:'2026-01-02',location,date:'2026-01-02',account:'Наличные',counterparty:'Учебный поставщик',
  name:'Сэндвич-панель',materialId,materialBaseUnit:'лист',materialFactor:1};
 const stock={key:'demo-ready-11',number:11,color:'basalt',materialId,location,width:600,height:100,status:'available'};
 const both={items:[stock,{...stock,key:'demo-ready-12',number:12}]};
 const target=model.stockTargets(order).targets.find(x=>x.side==='Правая');
 const bound=model.changeStockLink({order,orders:[order],ledger:both,catalog:[{id:materialId}],targetId:target.id,stockKey:stock.key});
 return {db:{schemaVersion:8,devProjectsV1:true,orders:[bound.order],journal:[purchase,work]},
  ledger:bound.ledger,directory:{brigadesV1:[{id:'review-demo-crew',name:'Учебная бригада',members:['Учебный монтажник']}]},
  orderId:order.id,target,stock,work};
};
