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
 const days=new Set(),stages=new Set(),brigades=new Map(),orders=new Map(),works=new Map();
 for(const t of entries){if(t.orderId==null)continue;const id=String(t.orderId);if(!orders.has(id))orders.set(id,[]);orders.get(id).push(t);if(t.kind==='accrual')works.set(String(t.id),t);}
 let missing=0;
 const reversed=new Set(entries.filter(t=>t.kind==='executionReversal'&&t.done===true).map(t=>String(t.executionId)));
 for(const t of entries){if(t.kind!=='salaryPlan'||t.done!==true||!t.stageId||reversed.has(String(t.id)))continue;
 const w=works.get(String(t.workId));if(!w||String(w.orderId)!==String(t.orderId)||!t.brigadeId||!/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')||!Number.isFinite(Number(t.qty))||Number(t.qty)<=0){missing++;continue;}
 const stage=String(t.stageId);if(stages.has(stage))throw Error('Повтор этапа выработки');stages.add(stage);days.add(t.date);
 const id=String(t.brigadeId),b=brigades.get(id)||{id,name:t.person||id,days:new Set(),units:new Map(),stages:0};
 b.days.add(t.date);b.stages++;const unit=String(w.unit||'');b.units.set(unit,(b.units.get(unit)||0)+Number(t.qty));brigades.set(id,b);
 }
 let cents=0,known=true,coverage=missing===0;
 for(const journal of orders.values()){const p=profitFor(journal);if(p.current===null)known=false;else cents+=Math.round(p.current*100);if(p.earned>0&&!journal.some(t=>t.kind==='salaryPlan'&&t.done===true&&t.stageId&&stages.has(String(t.stageId))))coverage=false;
 for(const w of journal.filter(t=>t.kind==='accrual'&&(t.done===true||t.paid===true))){
 const item=globalThis.OtOrderFinanceBreakdown?.workProgress(journal).get(w);
 const expected=item?.performed??Number(w.qty);
 const qty=journal.filter(t=>t.kind==='salaryPlan'&&t.done===true&&t.stageId&&
  stages.has(String(t.stageId))&&!reversed.has(String(t.id))&&String(t.workId)===String(w.id)).reduce((n,t)=>n+Number(t.qty),0);
 if(!Number.isFinite(expected)||Math.abs(qty-expected)>1e-6)coverage=false;
 }}
 return {days:days.size,profit:known?cents/100:null,profitPerDay:known&&coverage&&days.size?cents/100/days.size:null,coverage,missing,brigades:[...brigades.values()].map(b=>({id:b.id,name:b.name,days:b.days.size,stages:b.stages,units:[...b.units].map(([unit,qty])=>({unit,qty,perDay:qty/b.days.size}))}))};
}
if(typeof module !== 'undefined') module.exports = {workAnalytics,productionKpi};
