(function(root){'use strict';
// Keep the journal and its original line total in the entered unit. Only the
// comparison with warehouse stock uses base quantities and the frozen pack size.
function stockBasis(row){
 if(row.materialFactor==null)return {unit:row.unit,qty:row.qty,factor:1};
 const factor=row.materialFactor;
 if(!Number.isFinite(factor)||factor<=0||!row.materialBaseUnit||!Number.isFinite(row.qty/factor))
  throw Error('Проверьте единицу материала');
 return {unit:row.materialBaseUnit,qty:row.qty/factor,factor};
}
const equalQty=(a,b)=>root.OtCutStock?.quantityEqual?.(a,b)??
 (Math.abs(a-b)<=Math.max(1e-12,8*Number.EPSILON*Math.max(a,b)));
// Resolve returns against the original issue, even when the return itself
// has no work or stage metadata. Keep posted history unchanged.
function issueBalances(journal){
 const balances=new Map(),index=new Map();
 const key=(order,id)=>JSON.stringify([String(order),String(id)]);
 for(const issue of journal){
  if(issue.kind!=='stockOut'||issue.done!==true)continue;
  const balance={net:issue.qty,returned:0};
  balances.set(issue,balance);
  if(issue.id==null)continue;
  const k=key(issue.orderId,issue.id);
  if(index.has(k)){
   balance.error=balances.get(index.get(k)).error='Неоднозначное списание материала';
  }else index.set(k,issue);
 }
 for(const row of journal){
  if(row.kind!=='stockReturn'||row.done!==true||row.returnOf==null)continue;
  const issue=index.get(key(row.orderId,row.returnOf));
  if(!issue||row.materialId!==issue.materialId||row.unit!==issue.unit||
    (row.workId!=null&&String(row.workId)!==String(issue.workId)))continue;
  const balance=balances.get(issue);
  const total=balance.returned+row.qty;
  const full=equalQty(total,issue.qty);
  if(!Number.isFinite(total)||!Number.isFinite(row.qty)||row.qty<=0||total>issue.qty&&!full){
   balance.error='Проверьте количество возврата на склад';
   continue;
  }
  balance.returned=full?issue.qty:total;
  balance.net=full?0:issue.qty-total;
 }
 return balances;
}
function propose({work,completed,quantity,specification,actual}){
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 if(!work||work.id==null||work.orderId==null||!valid(work.qty)||work.qty===0||!valid(completed)||!valid(quantity)||quantity===0||completed+quantity>work.qty+1e-8)throw Error('Некорректный объём работ');
 const rows=new Map();
 const key=(r,u)=>JSON.stringify([r.materialId,u,(r.prepared===true||r.preparedConsumption===true)]);
 for(const r of specification){
  if(String(r.workId)!==String(work.id)||String(r.orderId)!==String(work.orderId))continue;
  if(r.cutSource===true||r.customerOwned===true)continue;
  if(!r.materialId||!r.unit||!valid(r.qty))throw Error('Некорректная спецификация');
  const {unit,qty}=stockBasis(r),k=key(r,unit);
  const row=rows.get(k)??{materialId:r.materialId,unit,prepared:r.prepared===true,plan:0,spec:0};
  // Two views of one need must not double it. Count all lines in each view.
  row[r.kind==='materialPlan'?'plan':'spec']+=qty;
  rows.set(k,row);
 }
 const consumed=new Map();
 const sales=actual.filter(t=>t.kind==='accrual'&&String(t.orderId)===String(work.orderId));
 const single=sales.length===1&&String(sales[0].id)===String(work.id);
 for(const [r,balance] of issueBalances(actual)){
  if(String(r.orderId)!==String(work.orderId)||r.materialAction==='damage'||r.cutSource===true||
    r.workId!=null&&String(r.workId)!==String(work.id))continue;
  if(!valid(r.qty))throw Error('Некорректный фактический расход');
  const {unit,factor}=stockBasis(r),k=key(r,unit);
  if(!rows.has(k))continue;
  if(balance.error)throw Error(balance.error);
  if(!balance.net)continue;
  if(r.workId==null&&!single)throw Error('Есть списание без привязки к работе. Сверьте расход вручную.');
  consumed.set(k,(consumed.get(k)||0)+balance.net/factor);
 }
 const share=Math.min(1,(completed+quantity)/work.qty);
 return [...rows].map(([k,{plan,spec,...r}])=>({...r,qty:Math.max(plan,spec)*share-(consumed.get(k)||0)}))
  .filter(r=>r.qty>1e-9);
}
function link({position,work,material,unit,prepared=false}){
 if(!position||position.kind!=='stockOut'||position.done||position.origin!=='Спецификация'||!work||work.kind!=='accrual'||work.done||work.id==null||work.orderId==null||String(position.orderId)!==String(work.orderId))throw Error('Связь допустима только для плановой спецификации того же заказа');
 if(position.workId!=null&&String(position.workId)!==String(work.id))throw Error('Позиция уже связана с другой работой');
 if(!material?.id||!unit||position.materialId!==material.id||position.unit!==unit||!Number.isFinite(position.qty)||position.qty<=0)throw Error('Проверьте материал и единицу');
 return {...position,workId:work.id,prepared:prepared===true};
}
function linkJournal({journal,positionId,workId,materials,prepared=false}){
 const positions=journal.filter(t=>String(t.id)===String(positionId));
 if(positions.length!==1)throw Error('Позиция отсутствует или неоднозначна');
 const position=positions[0];
 const works=journal.filter(t=>t.kind==='accrual'&&String(t.id)===String(workId)&&String(t.orderId)===String(position.orderId));
 if(works.length!==1)throw Error('Работа отсутствует или неоднозначна');
 const material=materials.find(m=>m.id===position.materialId);
 const linked=link({position,work:works[0],material,unit:position.unit,prepared});
 return journal.map(t=>t===position?linked:t);
}
root.OtMaterialUsagePlan={propose,link,linkJournal,issueBalances,stockBasis};
})(globalThis);
