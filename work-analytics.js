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
    const ids = new Set();
    for (const w of works) {
      if (w.id == null || ids.has(String(w.id))) throw Error('Duplicate or missing work id');
      ids.add(String(w.id));
      const key = JSON.stringify([w.name || '', w.unit || '']);
      const row = rows.get(key) || {name:w.name || '',unit:w.unit || '',earned:0,planned:0,directResult:0,workCount:0};
      const linked = journal.filter(t => t !== w && ['salaryPlan','stockOut','stockReturn','orderDiscount','expense','tax'].includes(t.kind) && t.workId != null && String(t.workId) === String(w.id));
      const p = profitFor([w,...linked]);
      row.earned += Math.round(p.earned*100);
      row.planned += Math.round(p.planned*100);
      row.directResult = row.directResult === null || p.current === null ? null : row.directResult + Math.round(p.current*100);
      row.workCount++;
      rows.set(key,row);
    }
  }
  return [...rows.values()].map(r=>({...r,earned:r.earned/100,planned:r.planned/100,directResult:r.directResult===null?null:r.directResult/100}));
}
if(typeof module !== 'undefined') module.exports = {workAnalytics};
