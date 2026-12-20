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
 return row.direct===true||row.orderStockCostV1===true||[row.usageRole,row.usageNormV1?.role,item?.usageNormV1?.role].some(x=>x==='sill'||x==='lamination')||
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
// Allocate coverage in the material's base unit, without posting reservations.
// The same computation feeds the warehouse total, order card and supplier form.
function openPlan(t,order){
 return t.kind==='materialPlan'&&!t.done&&!t.customerOwned&&!t.cutSource&&t.orderId!=null&&
  t.qty!==0&&!order?.archived&&!['Исполнено','Выполнено','Закрыто','Отказ'].includes(order?.status);
}
function coverage({items,journal,report,baseQuantity,pendingQuantity,quantityExceeds,purchaseCents,
 orderInfo=root.otStockOrderInfo,posted=t=>t.done===true}){
 const byId=uniqueIndex(items,m=>m.id),byName=uniqueIndex(items,m=>key(m.name));
 const resolve=t=>t.materialId!=null?byId.get(t.materialId):byName.get(key(t.name));
 const stock=uniqueIndex(report.rows,r=>r.id),groups=new Map(),issues=[...report.issues];
 const damage=new Set(journal.filter(t=>t.kind==='stockOut'&&t.materialAction==='damage').map(t=>String(t.id)));
 const active=new Map(),seen=new Set();
 const positive=(a,b=0)=>quantityExceeds(a,b)?tidy(a-b):0;
 const closed=id=>{
  if(id==null||!orderInfo)return false;
  if(!active.has(id)){
   const o=orderInfo(id);
   active.set(id,!o?.archived&&!['Исполнено','Выполнено','Закрыто','Отказ'].includes(o?.status));
  }
  return !active.get(id);
 };
 for(const t of journal){
  const purchase=t.kind==='purchase',plan=t.kind==='materialPlan',out=t.kind==='stockOut';
  if(!purchase&&!plan&&!out&&t.kind!=='stockReturn')continue;
  const pendingOut=out&&!posted(t);
  // An unlinked estimate must first be reviewed in its order. It is not
  // safe to infer a stock ID from its display name or block other orders.
  if(plan&&(!t.materialId||!openPlan(t)))continue;
  if(t.kind==='stockReturn'&&!posted(t))continue;
  const ref=purchase?t.procurementOrderIdV1??t.orderId:t.orderId;
  const id=ref==null?null:String(ref);
  if((plan||pendingOut)&&(t.customerOwned||t.cutSource||closed(id)))continue;
  const item=resolve(t);
  try{
   if(!item)throw Error('Неизвестный материал');
   const g=groups.get(item.id)??{item,orders:new Map(),plans:[],incoming:0,
    direct:report.directStock?.has(item.id)??false,available:stock.get(item.id)?.qty??0};
   g.direct||=directMaterial(t,item);
   groups.set(item.id,g);
   const qty=baseQuantity(t,item);
   const own=g.orders.get(id)??{id,plan:0,spec:0,pending:0,used:0,consumed:0,received:0,incoming:0,ordered:0,cents:0,suppliers:new Set()};
   g.orders.set(id,own);
   if(purchase){
    if(t.id==null||seen.has(String(t.id)))throw Error('Проверьте номера закупок');
    seen.add(String(t.id));
    const lot=report.purchases.get(String(t.id));
    if(lot?.reversed)continue;
    const pending=qty*pendingQuantity(t)/Number(t.qty);
    if(!Number.isFinite(pending)||pending<0||quantityExceeds(pending,qty))throw Error('Проверьте получение закупки');
    g.incoming+=pending;
    own.incoming+=pending;
    const returned=lot?.returned??0;
    own.received+=(lot?.quantity??0)-returned;
    if(id==null||!quantityExceeds(qty,returned)||!purchaseCents)continue;
    if(t.orderId!=null&&!equalId(t.orderId,id))throw Error('Уточните заказ закупки');
    const cents=(lot?.cents??purchaseCents(t))-(lot?.credited??0);
    if(!Number.isSafeInteger(cents)||cents<0||!Number.isSafeInteger(own.cents+cents))throw Error('Проверьте цену закупки');
    own.ordered+=qty-returned;
    own.cents+=cents;
    if(t.counterparty)own.suppliers.add(t.counterparty);
   }else if(plan||pendingOut){
    if(!own.listed){g.plans.push(own);own.listed=true;}
    if(plan)own.plan+=qty;
    else if(t.origin==='Спецификация')own.spec+=qty;
    else own.pending+=qty;
   }else{
    const signed=out?qty:-qty;
    own.used+=signed;
    if(t.materialAction!=='damage'&&!damage.has(String(t.returnOf)))own.consumed+=signed;
   }
  }catch(e){
   // Keep invalid demand in issues and exclude that row. It does not
   // invalidate a compatible plan. Broken stock movements still block costing.
   if(!plan&&groups.has(item?.id))groups.get(item.id).error=e.message;
   issues.push(e.message+' — '+(t.name||'Без названия')+' (транзакция '+t.id+')');
  }
 }
 const rows=[];
 for(const g of groups.values()){
  const {item,orders,plans,direct}=g;
  const row={id:item.id,name:item.name,unit:item.unit,demand:0,incoming:g.incoming,available:g.available,deficit:0};
  if(direct)Object.assign(row,{direct:true,available:0,incoming:0,shortages:[]});
  // Confirmed plans and older outstanding specifications may describe
  // the same material. Posted use net of returns reduces the plan once.
  for(const p of plans){
   p.required=Math.max(p.pending,positive(Math.max(p.plan,p.spec),Math.max(0,p.consumed)));
   row.demand+=p.required;
  }
  // An order's named purchase covers its own requirement first, including
  // after a partial delivery. The remaining common pool is shared in the
  // journal order of confirmed plans. Direct purchases are never pooled.
  for(const p of orders.values()){
   if(p.id==null||closed(p.id))continue;
   const ownBalance=report.directStock?.get(item.id)?.get(p.id);
   const owned=Math.max(0,ownBalance?.qty??(p.received-p.used));
   const target=p.required??(owned+p.incoming);
   p.onHand=Math.min(g.available,owned,target);
   p.expected=Math.min(p.incoming,positive(target,p.onHand));
   g.available=positive(g.available,p.onHand);
   g.incoming=positive(g.incoming,p.expected);
   if(!p.listed&&!direct){
    row.available=positive(row.available,p.onHand);
    row.incoming=positive(row.incoming,p.expected);
   }
  }
  for(const p of plans){
   p.onHand??=0;p.expected??=0;
   let left=positive(p.required,p.onHand+p.expected);
   if(!direct){
    const fromStock=Math.min(g.available,left),expected=Math.min(g.incoming,positive(left,fromStock));
    p.onHand+=fromStock;p.expected+=expected;
    g.available=positive(g.available,fromStock);g.incoming=positive(g.incoming,expected);
    left=positive(left,fromStock+expected);
   }else{
    row.available+=p.onHand;row.incoming+=p.expected;
    if(left>0)row.shortages.push({orderId:p.id,deficit:left});
   }
   row.deficit+=left;
  }
  if(row.demand>0){
   for(const k of ['demand','available','incoming','deficit'])row[k]=tidy(row[k]);
   rows.push(row);
  }
 }
 return {rows,issues,groups,byId,resolve,stock};
}

function create(options){
 const {order,items,journal,report,units,quantityExceeds}=options;
 const {groups,byId,resolve,stock}=coverage(options);
 const orderId=order?.id==null?null:String(order.id);
 function lookup(row){
  const item=resolve(row);
  const isWork=['work','labour','Зарплата'].includes(row.category)||work.test(key(row.name));
  const g=groups.get(item?.id);
  const direct=!isWork&&(g?.direct||report.directStock?.has(item?.id)||directMaterial(row,item));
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
  const r=stock.get(item.id),v=orderId==null?null:g?.orders.get(orderId);
  if(report.issues.length||r===null||r&&(r.unit!==item.unit||!Number.isFinite(r.qty)||r.qty<0))
   return empty('Проверьте складской журнал');
  if(g?.error)return empty(g.error);
  const consumed=Math.max(0,v?.consumed??0);
  const owned=orderId==null?null:report.directStock?.get(item.id)?.get(orderId);
  const available=direct?Math.min(r?.qty??0,Math.max(0,owned?.qty??((v?.received??0)-(v?.used??0)))):
   (g?.available??r?.qty??0)+(v?.onHand??0);
  const incoming=direct?(v?.incoming??0):(g?.incoming??0)+(v?.expected??0);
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
root.OtR05Materials={snapshot,create,directMaterial,coverage,openPlan};
})(globalThis);
