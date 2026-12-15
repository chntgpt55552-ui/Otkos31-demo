(function(root){'use strict';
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
  if(!Number.isFinite(row.qty)||row.qty<=0||balance.returned+row.qty>issue.qty+1e-9){
   balance.error='Проверьте количество возврата на склад';
   continue;
  }
  balance.returned+=row.qty;
  balance.net=Math.max(0,issue.qty-balance.returned);
 }
 return balances;
}
function propose({work,completed,quantity,specification,actual}){
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 if(!work||work.id==null||work.orderId==null||!valid(work.qty)||work.qty===0||!valid(completed)||!valid(quantity)||quantity===0||completed+quantity>work.qty+1e-8)throw Error('Некорректный объём работ');
 const rows=new Map();
 const key=r=>JSON.stringify([r.materialId,r.unit,(r.prepared===true||r.preparedConsumption===true)]);
 for(const r of specification){
  if(String(r.workId)!==String(work.id)||String(r.orderId)!==String(work.orderId))continue;
  if(r.cutSource===true||r.customerOwned===true)continue;
  if(!r.materialId||!r.unit||!valid(r.qty))throw Error('Некорректная спецификация');
  const k=key(r),old=rows.get(k);
  rows.set(k,{materialId:r.materialId,unit:r.unit,prepared:r.prepared===true,qty:(old?.qty||0)+r.qty});
 }
 const consumed=new Map();
 for(const [r,balance] of issueBalances(actual)){
  if(String(r.workId)!==String(work.id)||String(r.orderId)!==String(work.orderId)||r.materialAction==='damage'||r.cutSource===true)continue;
  if(!valid(r.qty))throw Error('Некорректный фактический расход');
  if(balance.error)throw Error(balance.error);
  const k=key(r);consumed.set(k,(consumed.get(k)||0)+balance.net);
 }
 return [...rows.entries()].map(([k,r])=>({...r,qty:Math.max(0,r.qty*Math.min(1,(completed+quantity)/work.qty)-(consumed.get(k)||0))})).filter(r=>r.qty>1e-9);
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
root.OtMaterialUsagePlan={propose,link,linkJournal,issueBalances};
})(globalThis);
