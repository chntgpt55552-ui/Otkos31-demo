(function(root){
'use strict';
// Preserve balances from before the receipt flag was introduced.
const purchaseReceived=t=>t.stockReceived??((t.paid??t.done)===true);
const quantityTolerance=(a,b)=>Math.max(1e-12,8*Number.EPSILON*Math.max(a,b));
const quantityExceeds=(a,b)=>a-b>quantityTolerance(a,b);
const quantityEqual=(a,b)=>Math.abs(a-b)<=quantityTolerance(a,b);
const receivedQuantity=t=>purchaseReceived(t)?Number(t.qty):
 (t.stockReceiptsV1??[]).reduce((total,part)=>total+part.qty,0);
const pendingQuantity=t=>purchaseReceived(t)?0:Number(t.qty)-receivedQuantity(t);

function validateReceipts(t,{validDate,validId,ids=new Set()}){
 const parts=t.stockReceiptsV1;
 if(parts===undefined)return;
 if(t.kind!=='purchase'||typeof t.stockReceived!=='boolean'||typeof t.paid!=='boolean'||
    !Array.isArray(parts)||!parts.length||!validDate(t.date)||!Number.isFinite(t.qty)||t.qty<=0)
  throw Error('Некорректная история получения закупки');
 let date=t.date,received=0;
 for(const p of parts){
  if(!p||typeof p.id!=='string'||!validId(p.id)||ids.has(p.id)||
     !validDate(p.date)||p.date<date||!Number.isFinite(p.qty)||p.qty<=0||
     received+p.qty===received||quantityEqual(received,t.qty))
   throw Error('Некорректное или повторное получение закупки');
  ids.add(p.id);date=p.date;received+=p.qty;
 }
 if(quantityExceeds(received,t.qty)||t.stockReceived!==quantityEqual(received,t.qty)||
    (t.stockReceived?t.stockReceivedOn!==date:t.stockReceivedOn!==undefined))
  throw Error('Объём получения не соответствует закупке');
}
const activeRemnant=x=>['available','reserved'].includes(x.status);
const remnantArea=x=>(x.cells?x.cells.reduce((n,c)=>n+c.w*c.h,0):x.width*x.height)/1e6;
function remnantIsCovered(piece,ledger,materials,report){
 const material=materials.find(m=>m.id===piece.materialId);
 const unit=material&&root.otMaterialCore.units(material).find(u=>['м²','м2'].includes(u.name));
 if(report.issues.length||!Number.isFinite(unit?.factor)||unit.factor<=0)return false;
 const area=ledger.items.filter(x=>activeRemnant(x)&&x.materialId===piece.materialId&&x.location===piece.location)
  .reduce((n,x)=>n+remnantArea(x),0);
 const qty=report.rows.find(r=>r.id===piece.materialId)?.locations?.[piece.location]??0;
 return Number.isFinite(area)&&area>0&&qty*unit.factor+1e-8>=area;
}
function protectRemnants({materials,before,after,ledger,nextLedger=ledger}){
 const indexed=report=>new Map(report.rows.map(r=>[r.id,r]));
 const oldStock=indexed(before),newStock=indexed(after);
 function areas(source){
  if(!Array.isArray(source?.items))throw Error('Некорректный реестр остатков раскроя');
  const rows=new Map();
  for(const item of source.items){
   if(!activeRemnant(item)||!item.materialId||!item.location)continue;
   const key=JSON.stringify([item.materialId,item.location]);
   const row=rows.get(key)??{materialId:item.materialId,location:item.location,area:0};
   row.area+=remnantArea(item);rows.set(key,row);
  }
  return rows;
 }
 const old=areas(ledger),next=areas(nextLedger);
 for(const [key,{materialId,location,area}] of next){
  const prevQty=oldStock.get(materialId)?.locations?.[location]??0;
  const qty=newStock.get(materialId)?.locations?.[location]??0;
  const prevArea=old.get(key)?.area??0;
  if(qty>=prevQty&&area<=prevArea)continue;
  const material=materials.find(m=>m.id===materialId);
  const unit=material&&root.otMaterialCore.units(material).find(u=>['м²','м2'].includes(u.name));
  if(!Number.isFinite(unit?.factor)||unit.factor<=0||![prevArea,area].every(n=>Number.isFinite(n)&&n>=0))
   throw Error('Проверьте материал и площадь учтённых остатков');
  const previousShortfall=Math.max(0,prevArea-prevQty*unit.factor);
  if(area-qty*unit.factor>previousShortfall+1e-8)
   throw Error('Операция затрагивает учтённые остатки раскроя. Укажите конкретный остаток в раскрое: '+material.name+' · '+location);
 }
}
function resolve({materials,report,bindings,ledger,location,width,height}){
 if(report.issues.length)throw Error('Исправьте ошибки складского журнала');
 if(!location||![width,height].every(n=>Number.isFinite(n)&&n>0))throw Error('Укажите склад и размер листа');
 if(String(location).startsWith('prepared:'))throw Error('Готовые детали нельзя использовать как сырьё для раскроя');
 const costs={},stock={},remnants=[];const ids=new Set();
 for(const [type,id] of Object.entries(bindings)){
 if(ids.has(id))throw Error('Выберите разные материалы');ids.add(id);
 const m=materials.find(x=>x.id===id),r=report.rows.find(x=>x.id===id);
 if(!m||!r)throw Error('Материал отсутствует на складе: '+type);
 const u=root.otMaterialCore.units(m).find(x=>['м²','м2'].includes(x.name));if(!u||!Number.isFinite(u.factor)||u.factor<=0)throw Error('Нет единицы площади');
 const sheetArea=width*height/1e6;
 if(Math.abs(u.factor-sheetArea)>1e-8)throw Error('Размер листа не соответствует площади складской единицы материала: '+type);
 const area=(r.locations[location]||0)*u.factor;
 const active=ledger.items.filter(x=>activeRemnant(x)&&(x.materialId===id||(!x.materialId&&x.material===type)));
 if(active.some(x=>!x.materialId||!x.location))throw Error('Уточните материал и склад старых остатков');
 const local=active.filter(x=>x.location===location);
 const retained=local.reduce((n,x)=>n+remnantArea(x),0);
 if(!Number.isFinite(area)||!Number.isFinite(retained)||area+1e-8<retained)throw Error('Остатки превышают складской запас');
 costs[type]=r.average/u.factor;stock[type]=Math.floor((area-retained+1e-8)/(width*height/1e6));remnants.push(...local.filter(x=>x.status==='available').map(x=>({...x,material:type})));
 }
 return {costs,stock,remnants};
}
function shortage({required,available,incoming=0}){
 if(![required,available,incoming].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Некорректное количество целых листов');
 const missing=Math.max(0,required-available);
 return {missing,toPurchase:Math.max(0,missing-incoming)};
}
function allocate({available,incoming=0,demands}){
 if(![available,incoming].every(n=>Number.isSafeInteger(n)&&n>=0)||!Array.isArray(demands))throw Error('Некорректный запас');
 const seen=new Set();
 return demands.map(d=>{
 if(d.orderId==null||seen.has(String(d.orderId))||!Number.isSafeInteger(d.required)||d.required<0)throw Error('Некорректная потребность заказа');
 seen.add(String(d.orderId));
 const onHand=Math.min(available,d.required);available-=onHand;
 const expected=Math.min(incoming,d.required-onHand);incoming-=expected;
 return {...d,onHand,expected,toPurchase:d.required-onHand-expected};
 });
}
function pendingSheets({journal,material,location,baseQuantity}){
 return journal.filter(t=>t.kind==='purchase'&&!purchaseReceived(t)&&t.materialId===material.id&&t.location===location).reduce((n,t)=>{
 const full=baseQuantity(t,material);
 const q=t.stockReceiptsV1?full*pendingQuantity(t)/Number(t.qty):full;
 if(!Number.isFinite(q)||q<=0)throw Error('Некорректная ожидаемая закупка');
 return n+(Math.abs(q-Math.round(q))<1e-8?Math.round(q):0);
 },0);
}
function purchaseGroup({journal,needs,requestId,supplier,lines,baseQuantity}){
 if(!Array.isArray(journal)||!Array.isArray(lines)||!lines.length||typeof requestId!=='string'||!requestId.trim()||typeof supplier!=='string'||!supplier.trim())throw Error('Некорректная заявка');
 if(journal.some(t=>t.purchaseGroupId===requestId))throw Error('Заявка уже создана');
 if(!needs||needs.issues.length)throw Error('Ошибки складского журнала');
 const seen=new Set(), ids=new Set(journal.map(t=>String(t.id)));
 const additions=lines.map(t=>{
 const key=String(t.materialId),need=needs.rows.find(n=>String(n.id)===key);
 if(t.id==null||!String(t.id).trim()||t.materialId==null||!String(t.materialId).trim()||ids.has(String(t.id))||seen.has(key)||!need||t.kind!=='purchase'||t.orderId!=null||t.done!==false||t.paid!==false||purchaseReceived(t)||t.stockReceiptsV1!==undefined||t.counterparty!==supplier||!t.location||!t.date||!Number.isFinite(t.amount)||t.amount<0)throw Error('Некорректная позиция заявки');
 const q=baseQuantity(t,need);
 if(!Number.isFinite(need.deficit)||need.deficit<=0||!Number.isFinite(q)||q<=0||q>need.deficit+1e-9)throw Error('Потребность изменилась');
 seen.add(key);ids.add(String(t.id));
 return {...t,stockReceived:false,purchaseGroupId:requestId};
 });
 return [...journal,...additions];
}
function allocateDemand({available,incoming=0,demands}){
 const scale=1000000;
 const units=n=>{if(typeof n!=='number'||!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(n*scale)))throw Error('Некорректное количество материала');return Math.round(n*scale);};
 if(!Array.isArray(demands))throw Error('Некорректный список потребностей');
 const seen=new Set();let stock=units(available),pending=units(incoming);
 return demands.map(d=>{if(d.orderId==null||seen.has(String(d.orderId)))throw Error('Повторяющийся заказ');seen.add(String(d.orderId));const required=units(d.required),onHand=Math.min(stock,required);stock-=onHand;const expected=Math.min(pending,required-onHand);pending-=expected;return {...d,required:required/scale,onHand:onHand/scale,expected:expected/scale,toPurchase:(required-onHand-expected)/scale};});
}
function jointPurchaseDraft({planId,lines}){
 if(typeof planId!=='string'||!planId.trim()||!Array.isArray(lines)||!lines.length)throw Error('Некорректный план закупки');
 const seen=new Set(),groups=new Map();
 for(const l of lines){
 if(l.materialId==null||!String(l.materialId).trim()||typeof l.supplier!=='string'||!l.supplier.trim()||typeof l.location!=='string'||!l.location.trim()||l.location.startsWith('prepared:'))throw Error('Укажите материал, поставщика и склад');
 const key=String(l.materialId);if(seen.has(key))throw Error('Материал повторяется');seen.add(key);
 for(const k of ['required','available','incoming','price'])if(typeof l[k]!=='number'||!Number.isFinite(l[k])||l[k]<0)throw Error('Некорректная потребность или цена');
 const qty=Math.max(0,Math.round((l.required-l.available-l.incoming)*1e6)/1e6);if(!qty)continue;
 const amount=Math.round(qty*l.price*100);if(!Number.isSafeInteger(amount))throw Error('Сумма превышает точность');
 const supplier=l.supplier.trim(),group=groups.get(supplier)||{supplier,requestId:JSON.stringify(['joint',planId,supplier]),lines:[],total:0};
 group.lines.push({...l,qty,amount});group.total+=amount;if(!Number.isSafeInteger(group.total))throw Error('Сумма превышает точность');groups.set(supplier,group);
 }
 return [...groups.values()];
}
function appendJointPurchases({journal,planId,groups,makeLine}){
 if(!Array.isArray(journal)||!Array.isArray(groups)||!groups.length||typeof makeLine!=='function'||typeof planId!=='string'||!planId.trim())throw Error('Некорректная заявка');
 if(journal.some(t=>t.jointEstimateId===planId&&t.kind==='purchase'))throw Error('Закупка по этому плану уже создана');
 const ids=new Set(journal.map(t=>String(t.id))),materials=new Set(),requests=new Set(),additions=[];
 for(const g of groups){
 if(g.requestId!==JSON.stringify(['joint',planId,g.supplier])||requests.has(g.requestId)||journal.some(t=>t.purchaseGroupId===g.requestId)||!Array.isArray(g.lines)||!g.lines.length)throw Error('Повторная или некорректная заявка');
 requests.add(g.requestId);
 for(const l of g.lines){
 const key=String(l.materialId);if(materials.has(key)||l.materialId==null||!Number.isFinite(l.qty)||l.qty<=0||!Number.isSafeInteger(l.amount)||l.amount<0)throw Error('Некорректная позиция');
 const t=makeLine(l,g);
 if(!t||t.id==null||ids.has(String(t.id))||t.kind!=='purchase'||t.done!==false||t.paid!==false||purchaseReceived(t)||t.stockReceiptsV1!==undefined||t.orderId!=null||String(t.materialId)!==key||t.counterparty!==g.supplier||t.location!==l.location||!Number.isFinite(t.amount)||Math.round(t.amount*100)!==l.amount)throw Error('Некорректная транзакция закупки');
 ids.add(String(t.id));materials.add(key);additions.push({...t,stockReceived:false,purchaseGroupId:g.requestId,jointEstimateId:planId});
 }
 }
 return [...journal,...additions];
}
function splitConsumable({required,weights,average,factor,available}){
 const scale=1000000;
 if(![required,average,available].every(n=>Number.isFinite(n)&&n>=0)||!Number.isFinite(factor)||factor<=0||!Array.isArray(weights)||!weights.length)throw Error('Некорректная потребность расходника');
 const seen=new Set();for(const p of weights){if(p.orderId==null||seen.has(String(p.orderId))||!Number.isFinite(p.weight)||p.weight<0)throw Error('Некорректное распределение');seen.add(String(p.orderId));}
 const total=weights.reduce((n,p)=>n+p.weight,0),qty=Math.round(required*scale);
 if(!Number.isSafeInteger(qty)||Math.abs(qty/scale-required)>1e-9||!Number.isFinite(total)||total<=0||required>available*factor+1e-9)throw Error('Недостаточно запаса или нет базы распределения');
 const shares=weights.map((p,i)=>({...p,i,raw:qty*p.weight/total}));
 let left=qty-shares.reduce((n,p)=>n+Math.floor(p.raw),0);
 shares.sort((a,b)=>(b.raw%1)-(a.raw%1)||a.i-b.i);for(const p of shares)p.qty=(Math.floor(p.raw)+(left-->0?1:0))/scale;
 const cents=Math.round(required/factor*average*100);if(!Number.isSafeInteger(cents))throw Error('Некорректная себестоимость');
 const positive=shares.filter(p=>p.qty>0).map(p=>({...p,raw:p.qty/required*cents}));left=cents-positive.reduce((n,p)=>n+Math.floor(p.raw),0);
 positive.sort((a,b)=>(b.raw%1)-(a.raw%1)||a.i-b.i);for(const p of positive)p.amount=(Math.floor(p.raw)+(left-->0?1:0))/100;
 return positive.sort((a,b)=>a.i-b.i).map(({orderId,qty,amount})=>({orderId,qty,amount}));
}
root.OtCutStock={purchaseReceived,receivedQuantity,pendingQuantity,validateReceipts,quantityEqual,quantityExceeds,splitConsumable,appendJointPurchases,jointPurchaseDraft,allocateDemand,resolve,protectRemnants,remnantIsCovered,shortage,allocate,pendingSheets,purchaseGroup};
})(globalThis);
