(function(root){
'use strict';
// Match the warehouse's material IDs and units. A missing price must never
// turn into a zero-priced item, nor a direct purchase into common stock.
const key=name=>String(name??'').trim().toLowerCase();
const equalId=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
const work=/^(?:монтаж|демонтаж|установка|зарплата|оплата труда|работы)(?:$|[\s:./-])/u;
// Match the product, not accessories such as "Заглушки для подоконников".
const special=/(?:^|[^а-яё])(?:ламинация|ламинирован[а-яё]*|пл[её]нк[аи]\s+(?:пвх|для\s+ламинации)|подоконники?|подоконная\s+доска)(?:$|[^а-яё])/u;
function directMaterial(row,item){
 return row.direct===true||[row.usageRole,row.usageNormV1?.role,item?.usageNormV1?.role].some(x=>x==='sill'||x==='lamination')||
  [row.name,item?.name].some(s=>special.test(key(s)));
}
function uniqueIndex(entries,field){
 const index=new Map();
 for(const entry of entries){
  const k=field(entry);
  if(k!=null&&k!=='')index.set(k,index.has(k)?null:entry);
 }
 return index;
}
const tidy=n=>Number(n.toPrecision(14));
function create({order,items,journal,report,units,baseQuantity,pendingQuantity,purchaseCents,quantityExceeds}){
 const byId=uniqueIndex(items,m=>m.id),byName=uniqueIndex(items,m=>key(m.name));
 const resolve=r=>r.materialId!=null?byId.get(r.materialId):byName.get(key(r.name));
 const stock=uniqueIndex(report.rows,r=>r.id);
 const totals=new Map(),seen=new Set(),damage=new Set();
 const own=id=>equalId(id,order?.id);
 // Use the journal's frozen conversion factors, not today's packaging.
 // Stock moves alter locations, not the company balance or consumption.
 for(const t of journal)if(t.kind==='stockOut'&&t.materialAction==='damage')damage.add(String(t.id));
 for(const t of journal){
  const purchase=t.kind==='purchase';
  if(!purchase&&(!own(t.orderId)||!t.done||!['stockOut','stockReturn'].includes(t.kind)||
     t.materialAction==='damage'||damage.has(String(t.returnOf))))continue;
  const item=resolve(t);
  if(!item)continue;
  const id=item.id;
  const v=totals.get(id)??{incoming:0,orderIncoming:0,consumed:0,ordered:0,received:0,cents:0,suppliers:new Set()};
  totals.set(id,v);
  try{
   const qty=baseQuantity(t,item);
   if(!purchase){
    v.consumed+=t.kind==='stockReturn'?-qty:qty;
    continue;
   }
   if(t.id==null||seen.has(String(t.id)))throw Error('Проверьте номера закупок');
   seen.add(String(t.id));
   const lot=report.purchases.get(String(t.id));
   if(lot?.reversed)continue;
   const pending=qty*pendingQuantity(t)/Number(t.qty);
   if(!Number.isFinite(pending)||pending<0||quantityExceeds(pending,qty))throw Error('Проверьте получение закупки');
   v.incoming+=pending;
   // Supplier orders live in the warehouse journal. Their separate owner
   // link does not turn a purchase/payment into a second order expense.
   if(!own(t.procurementOrderIdV1??t.orderId))continue;
   if(t.orderId!=null&&!own(t.orderId))throw Error('Уточните заказ закупки');
   const returned=lot?.returned??0;
   const net=qty-returned;
   if(!quantityExceeds(qty,returned))continue;
   const cents=(lot?.cents??purchaseCents(t))-(lot?.credited??0);
   if(!Number.isSafeInteger(cents)||cents<0||!Number.isSafeInteger(v.cents+cents))throw Error('Проверьте цену закупки');
   v.cents+=cents;
   v.ordered+=net;
   v.orderIncoming+=pending;
   v.received+=(lot?.quantity??0)-returned;
   if(t.counterparty)v.suppliers.add(t.counterparty);
  }catch(error){v.error=error.message;}
 }
 function lookup(row){
  const item=resolve(row);
  const isWork=['work','labour','Зарплата'].includes(row.category)||work.test(key(row.name));
  const direct=!isWork&&directMaterial(row,item);
  const result={materialId:null,unitFactor:null,direct,source:direct?'order':'unknown',
   price:null,available:null,incoming:null,consumed:null,deficit:null,reason:''};
  const empty=reason=>({...result,reason});
  if(isWork)return empty('Работа не является материалом');
  if(!item||!item.id||byId.get(item.id)!==item)return empty('Уточните материал в справочнике');
  const matches=units(item).filter(u=>u.name===row.unit);
  const factor=matches[0]?.factor;
  if(matches.length!==1||!Number.isFinite(factor)||factor<=0)return empty('Проверьте единицу материала');
  result.materialId=item.id;
  result.unitFactor=factor;
  const r=stock.get(item.id),v=totals.get(item.id);
  if(report.issues.length||r===null||r&&(r.unit!==item.unit||!Number.isFinite(r.qty)||r.qty<0))
   return empty('Проверьте складской журнал');
  if(v?.error)return empty(v.error);
  const consumed=Math.max(0,v?.consumed??0);
  const available=direct?Math.min(r?.qty??0,Math.max(0,(v?.received??0)-consumed)):(r?.qty??0);
  const incoming=direct?(v?.orderIncoming??0):(v?.incoming??0);
  const covered=tidy((available+incoming+consumed)*factor);
  if(!Number.isFinite(covered))return empty('Проверьте количество материала');
  const demand=row.qty;
  result.consumed=tidy(consumed*factor);
  result.available=tidy(available*factor);
  result.incoming=tidy(incoming*factor);
  if(Number.isFinite(demand)&&demand>=0)result.deficit=quantityExceeds(demand,covered)?tidy(demand-covered):0;
  if(direct){
   if(v?.ordered>0){
    result.price=v.cents/100/v.ordered/factor;
    if(v.suppliers.size===1)result.supplier=v.suppliers.values().next().value;
   }else result.reason='Нужна закупочная цена для этого заказа';
  }else if(r?.qty>0&&Number.isFinite(r.average)&&r.average>=0){
   result.source='warehouse';
   result.price=r.average/factor;
  }else result.reason='Нет средневзвешенной цены на складе';
  return result;
 }
 return {items,journal,lookup};
}
function snapshot(order){
 let items=[];
 const options={order,baseQuantity:root.otBaseQuantity,units:root.otMaterialCore?.units,
  pendingQuantity:root.OtCutStock?.pendingQuantity,quantityExceeds:root.OtCutStock?.quantityExceeds,
  purchaseCents:root.otPurchaseCents};
 try{
  items=root.otMaterialCore.read().items;
  const journal=root.otStockJournal();
  const report=root.otStockReport(journal,items);
  return create({...options,items,journal,report});
 }catch{
  return create({...options,items,journal:[],report:{rows:[],issues:['Склад недоступен']}});
 }
}
root.OtR05Materials={snapshot,create,directMaterial};
})(globalThis);
