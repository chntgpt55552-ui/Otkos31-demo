'use strict';
// Read-only work analytics. The existing order profit engine is the only calculator.
function workAnalytics(entries, profitFor) {
  const orders = new Map(), rows = new Map();
  for (const t of entries) {
    if (t.orderId == null) continue;
    const key = String(t.orderId);
    if (!orders.has(key)) orders.set(key, []);
    orders.get(key).push(t);
  }
  for (const journal of orders.values()) {
    const works = journal.filter(t => t.kind === 'accrual');
    if(!works.length)continue;
    const unresolvedStages = new Set(profitFor(journal).unresolvedStageWorkIds);
    const ids = new Set();
    for (const w of works) {
      if (w.id == null || ids.has(String(w.id))) throw Error('Duplicate or missing work id');
      ids.add(String(w.id));
      const key = JSON.stringify([w.name || '', w.unit || '']);
      const row = rows.get(key) || {name:w.name || '',unit:w.unit || '',earned:0,planned:0,directResult:0,workCount:0};
      const linked = journal.filter(t => t !== w && ['salaryPlan','stockOut','stockReturn','orderDiscount','orderAdjustment','executionReversal','expense','tax'].includes(t.kind) && t.workId != null && String(t.workId) === String(w.id));
      const p = profitFor([w,...linked]);
      const invalid = unresolvedStages.has(String(w.id));
      if(invalid)row.unresolvedStages=true;
      row.earned = row.earned===null || p.earned===null || (invalid && w.done!==true)
        ? null : row.earned + Math.round(p.earned*100);
      row.planned += Math.round(p.planned*100);
      row.directResult = invalid || row.directResult === null || p.current === null ? null : row.directResult + Math.round(p.current*100);
      row.workCount++;
      rows.set(key,row);
    }
  }
  return [...rows.values()].map(r=>({...r,earned:r.earned===null ? null : r.earned/100,planned:r.planned/100,directResult:r.directResult===null?null:r.directResult/100}));
}
function productionKpi(entries,profitFor){
 const engine=globalThis.OtOrderFinanceBreakdown;
 const {workProgress,workKey,isStageWage}=engine;
 const days=new Set(),stages=new Set(),brigades=new Map(),orders=new Map(),works=new Map();
 const byWork=new Map(),badWork=new Set();
 for(const t of entries){
  if(t.orderId==null)continue;
  const id=String(t.orderId);
  if(!orders.has(id))orders.set(id,[]);
  orders.get(id).push(t);
  if(t.kind==='accrual'&&t.id!=null&&t.id!=='')works.set(workKey(t.orderId,t.id),t);
 }
 const validDay=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const day=new Date(value+'T00:00:00Z');
  return Number.isFinite(day.valueOf())&&day.toISOString().slice(0,10)===value;
 };
 let missing=0;
 const reversed=new Set(entries.filter(t=>t.kind==='executionReversal'&&t.done===true)
  .map(t=>workKey(t.orderId,t.executionId)));
 for(const t of entries){
  if(!isStageWage(t)||t.done!==true||reversed.has(workKey(t.orderId,t.id)))continue;
  const key=workKey(t.orderId,t.workId),w=works.get(key),qty=Number(t.qty);
  if(!w||!t.brigadeId||!validDay(t.date)||!Number.isFinite(qty)||qty<=0){
   missing++;
   if(w)badWork.add(key);
   continue;
  }
  const stage=String(t.stageId);
  if(stages.has(stage))throw Error('Повтор этапа выработки');
  stages.add(stage);
  if(!byWork.has(key))byWork.set(key,[]);
  byWork.get(key).push({entry:t,qty});
 }
 let cents=0,known=true,coverage=missing===0;
 for(const journal of orders.values()){
  const p=profitFor(journal);
  if(!Number.isFinite(p.current))known=false;
  else cents+=Math.round(p.current*100);
  const progress=workProgress(journal);
  if(p.earned>0&&!progress.size)coverage=false;
  for(const [w,item] of progress){
   const key=workKey(w.orderId,w.id),linked=byWork.get(key)||[];
   const qty=linked.reduce((n,t)=>n+t.qty,0);
   // The finance engine may cap performed volume at the plan. Unreconciled
   // raw stage volume must not enter the day count or brigade output.
   if(!item.valid||badWork.has(key)||!Number.isFinite(item.performed)||Math.abs(qty-item.performed)>1e-6){
    coverage=false;
    continue;
   }
   for(const {entry:t,qty:q} of linked){
    days.add(t.date);
    const id=String(t.brigadeId),b=brigades.get(id)||{id,name:t.person||id,days:new Set(),units:new Map(),stages:0};
    b.days.add(t.date);b.stages++;
    const unit=String(w.unit||'');
    b.units.set(unit,(b.units.get(unit)||0)+q);
    brigades.set(id,b);
   }
  }
 }
 return {days:days.size,profit:known?cents/100:null,profitPerDay:known&&coverage&&days.size?cents/100/days.size:null,coverage,missing,brigades:[...brigades.values()].map(b=>({id:b.id,name:b.name,days:b.days.size,stages:b.stages,units:[...b.units].map(([unit,qty])=>({unit,qty,perDay:qty/b.days.size}))}))};
}
if(typeof module !== 'undefined') module.exports = {workAnalytics,productionKpi};
