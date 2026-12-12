(function(root){
'use strict';
function entries(posting,{materials,bindings,orderId,date,location,prepareDetails=false,jointOrderIds=null}){
 if(!orderId||!location||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Укажите заказ, дату и склад');
 const allowed=jointOrderIds===null?new Set([orderId]):new Set(jointOrderIds);
 if(jointOrderIds!==null&&(!Array.isArray(jointOrderIds)||!allowed.size||allowed.has(null)||allowed.has(undefined)))throw Error('Некорректный список заказов');
 const ids=new Set();
 return posting.movements.map(m=>{
 if(typeof m.id!=='string'||!m.id||ids.has(m.id))throw Error('Повторная или некорректная операция раскроя');ids.add(m.id);
 const material=materials.find(x=>x.id===bindings[m.material]);if(!material)throw Error('Не сопоставлен материал: '+m.material);
 const unit=root.otMaterialCore.units(material).find(u=>u.name==='м²'||u.name==='м2');if(!unit)throw Error('Для материала нужна единица площади');
 if(!allowed.has(m.orderId)||!Number.isFinite(m.area)||m.area<=0||!['detail','cutWaste'].includes(m.kind))throw Error('Некорректное списание');
 // Movement IDs contain JSON tuples. Escape them losslessly for the transaction journal.
 const entry={id:'cut:'+encodeURIComponent(m.id),kind:'stockOut',orderId:m.orderId,materialId:material.id,materialBaseUnit:material.unit,materialFactor:unit.factor,unit:unit.name,qty:m.area,price:m.unitCost,amount:Math.round(m.amount*100)/100,location,date,done:true,name:material.name,category:'Списание со склада',comment:m.kind==='cutWaste'?'Отходы раскроя':'Детали раскроя',cutMovement:m.kind};
 return prepareDetails&&m.kind==='detail'?root.OtPreparedStock.prepare(entry):entry;
 });
}
root.OtCutJournal={entries};
})(globalThis);
