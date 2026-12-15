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
function validateBackupLedger(ledger,journal,orders){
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
 if(orders)validateJointLedger(ledger,journal,orders);
}
// Rebuild the identifiers using the same expansion as the original cut. No
// packing, live prices, mutable project names or new stock postings here.
function jointParts(plan,snapshots,orders){
 const kit=root.OtOpeningKit||require('./opening-kit.js'),model=root.OtOrderPlanning;
 const parts=[],rows=[];
 let count=0;
 for(const snap of snapshots){
  const order=orders.get(String(snap.id)),refs=snap.openingRefsV1??[];
  const items=new Map((order.openingKitV1?.items??[]).map(i=>[i.id,i]));
  const linked=refs.map(([id,rowId,copy,no])=>{
   const item=items.get(id);
   if(!items.delete(id)||item.rowId!==rowId||item.copy!==copy||item.no!==no)jointError();
   return {id,rowId,copy,no};
  });
  const norms=model.terms(snap.terms||plan.terms).norms;
  for(const p of snap.spec.parts){
   if(!Number.isSafeInteger(p.count)||p.count<1||(count+=p.count)>10000)jointError();
  }
  rows.push(...snap.spec.rows);
  for(const p of kit.withOpeningNumbers(snap.spec,{items:linked}))
   parts.push({...p,orderId:snap.id,planningNorms:norms});
 }
 const spec=model.specification(rows,parts,model.terms(plan.terms).norms);
 return new Map(spec.items.map(p=>[p.id,p]));
}
function jointError(){
 throw Error('Маркировка совместного раскроя не совпадает с планом. Проверьте подпроект, номер проёма и деталь.');
}
function checkJointSheets(plan,cut,expected){
 const fields=['orderId','label','finish','x','y','w','h','openingNo','copy','windowId','partId','side','segment','length','depth'];
 if(plan.sheets.length!==cut.result.sheets.length)jointError();
 for(const [i,sheet] of cut.result.sheets.entries()){
  const saved=plan.sheets[i],byId=new Map(saved.parts.map(p=>[p.id,p]));
  if(sheet.width!==plan.format.length||sheet.height!==plan.format.width||
     saved.parts.length!==sheet.parts.length||byId.size!==sheet.parts.length)jointError();
  for(const p of sheet.parts){
   const original=expected.get(p.id),savedPart=byId.get(p.id);
   if(!expected.delete(p.id)||!savedPart||fields.some(k=>savedPart[k]!==p[k])||
      original.orderId!==p.orderId||original.finish!==p.finish||
      original.opening?.openingNo!==p.openingNo||
      !(p.w===original.w&&p.h===original.h||original.rotate&&p.w===original.h&&p.h===original.w))jointError();
   if(original.opening){
    const {windowId,...mark}=original.opening;
    // The title prefixed to a type is the one at the time of posting.
    if(!p.windowId.endsWith(' / '+windowId)||p.label!==p.windowId+original.label.slice(String(windowId).length)||
       Object.keys(mark).some(k=>p[k]!==mark[k]))jointError();
   }
  }
 }
 if(expected.size)jointError();
}
function validateJointLedger(ledger,journal,orders,onlyCutId){
 const byId=new Map(orders.map(o=>[String(o.id),o])),plans=new Map(),cuts=ledger.cuts??[];
 const marked=sheets=>sheets?.some(s=>s.parts.some(p=>p.openingNo!=null));
 const entries=new Map(journal.filter(t=>t.cutMovement).map(t=>[t.id,t]));
 try{
  for(const owner of orders){
   const plan=owner.jointEstimateV1;
   if(!plan||(!plan.postedAt&&!plan.cutId)||onlyCutId&&plan.cutId!==onlyCutId)continue;
   // Historical plans had neither printed numbers nor the frozen references.
   if(!marked(plan.sheets)&&!(typeof plan.snapshot==='string'?
      plan.snapshot.includes('"openingRefsV1"'):Array.isArray(plan.snapshot)&&plan.snapshot.some(s=>s.openingRefsV1!==undefined)))continue;
   const snapshots=typeof plan.snapshot==='string'?JSON.parse(plan.snapshot):plan.snapshot;
   if(!plan.postedAt||plan.status!=='confirmed'||plan.cutId!=='joint:'+plan.id||
      plans.has(plan.cutId)||snapshots.length!==plan.orderIds.length||
      snapshots.some((s,i)=>s.id!==plan.orderIds[i]||!byId.has(String(s.id))))jointError();
   plans.set(plan.cutId,{owner,plan,snapshots});
  }
  for(const cut of cuts){
   if(onlyCutId&&cut.id!==onlyCutId)continue;
   const saved=plans.get(cut.id);
   if(!saved){
    if((String(cut.id).startsWith('joint:')||cut.participantIds?.length>1)&&marked(cut.result.sheets))jointError();
    continue;
   }
   const {owner,plan,snapshots}=saved,ids=new Set(plan.orderIds.map(String));
   if(String(owner.id)!==String(cut.orderId)||ids.size!==plan.orderIds.length||
      cut.participantIds.length!==ids.size||cut.participantIds.some(id=>!ids.delete(String(id))))jointError();
   for(const m of cut.movements){
    const row=entries.get('cut:'+encodeURIComponent(m.id))||entries.get('cut:'+m.id);
    if(row?.jointEstimateId!==plan.id)jointError();
   }
   checkJointSheets(plan,cut,jointParts(plan,snapshots,byId));
   plans.delete(cut.id);
  }
  if(plans.size)jointError();
 }catch{jointError();}
}
root.OtCutJournal={entries,validateBackupLedger,validateJointLedger};
})(globalThis);
