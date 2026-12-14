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
// Validate the stored correspondence, without posting the cut again or repricing it.
function validateBackupLedger(ledger,journal){
 const {cuts=[],confirmed=[],items,events=[]}=ledger;
 const fail=()=>{throw Error('Карты раскроя, подтверждения и складские проводки не совпадают. Нужна полная копия с реестром раскроя.');};
 if(!Array.isArray(cuts)||!Array.isArray(confirmed)||cuts.length!==confirmed.length||
    !Array.isArray(items)||!Array.isArray(events))fail();
 const pending=new Set(confirmed),rows=new Map();
 if(pending.size!==confirmed.length)fail();
 const pieces=new Map(items.map(p=>[p.key,p]));
 if(pieces.size!==items.length)fail();
 for(const t of journal){
  if(t.cutMovement==null)continue;
  if(rows.has(t.id))fail();
  rows.set(t.id,t);
 }
 for(const cut of cuts){
  const sheets=cut?.result?.sheets;
  if(!cut?.id||!pending.delete(cut.id)||!Array.isArray(sheets)||!sheets.length||
     cut.result.unplaced?.length||!Array.isArray(cut.movements)||!cut.movements.length)fail();
  const participants=new Set(),areas=sheets.map((s,i)=>{
   if(!Array.isArray(s?.parts)||!s.parts.length||!Array.isArray(s.free)||
      !Number.isFinite(s.width)||s.width<=0||!Number.isFinite(s.height)||s.height<=0)fail();
   if(s.remnantKey&&!pieces.has(s.remnantKey))fail();
   for(const free of s.free){
    if(!free.usable)continue;
    const piece=pieces.get(JSON.stringify([cut.orderId,cut.id,i,free.key]));
    if(!piece||piece.number!==free.number||piece.width!==free.w||piece.height!==free.h)fail();
   }
   return s.parts.reduce((area,p)=>{
    if(![p?.x,p?.y,p?.w,p?.h].every(Number.isFinite)||p.w<=0||p.h<=0||
       p.x<0||p.y<0||p.x+p.w>s.width+1e-7||p.y+p.h>s.height+1e-7)fail();
    return area+p.w*p.h/1e6;
   },0);
  });
  for(const m of cut.movements){
   if(typeof m?.id!=='string'||!Number.isFinite(m.area)||m.area<=0)fail();
   let tuple;
   try{tuple=JSON.parse(m.id);}catch{fail();}
   if(!Array.isArray(tuple)||tuple[0]!==cut.id||!Number.isInteger(tuple[1])||
      !sheets[tuple[1]]||sheets[tuple[1]].material!==m.material||
      (tuple.length===4&&String(tuple[3])!==String(m.orderId))||
      (tuple.length===3&&String(cut.orderId)!==String(m.orderId))||
      ![3,4].includes(tuple.length))fail();
   // Older journals used the JSON tuple directly, before URI escaping was introduced.
   const row=rows.get('cut:'+encodeURIComponent(m.id))||rows.get('cut:'+m.id);
   if(!row||row.done!==true||row.cutMovement!==m.kind||row.qty!==m.area||
      !['detail','cutWaste'].includes(m.kind)||
      !(row.kind==='stockOut'||(row.kind==='stockMove'&&m.kind==='detail'))||
      String(row.kind==='stockMove'?row.preparedOrderId:row.orderId)!==String(m.orderId)||
      (cut.bindings?.[m.material]!=null&&row.materialId!==cut.bindings[m.material]))fail();
   participants.add(String(m.orderId));
   if(m.kind==='detail')areas[tuple[1]]-=m.area;
   rows.delete(row.id);
  }
  if(areas.some(area=>!Number.isFinite(area)||Math.abs(area)>1e-8))fail();
  if(cut.participantIds!==undefined&&(!Array.isArray(cut.participantIds)||
     cut.participantIds.length!==participants.size||cut.participantIds.some(id=>!participants.delete(String(id)))))fail();
 }
 if(rows.size)fail();
}
root.OtCutJournal={entries,validateBackupLedger};
})(globalThis);
