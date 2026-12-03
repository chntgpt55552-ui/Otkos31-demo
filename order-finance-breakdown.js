(function(root){
'use strict';
// All money is stored as integer kopecks. Rows represent existing ledger entries,
// not new transactions. An entry must belong to exactly one cost centre.
function breakdown(entries){
 if(!Array.isArray(entries))throw Error('Некорректный журнал');
 const seen=new Set(), centres={slopes:{revenue:0,cost:0},sills:{revenue:0,cost:0}};
 for(const e of entries){
  if(!e||typeof e.id!=='string'||!e.id.trim()||seen.has(e.id))throw Error('Повтор или отсутствие ID транзакции');
  seen.add(e.id);
  if(!['slopes','sills'].includes(e.centre))throw Error('Не назначен вид работ: откосы или подоконники');
  if(!['revenue','cost'].includes(e.kind)||!Number.isSafeInteger(e.amount)||e.amount<0)throw Error('Некорректная финансовая строка');
  const c=centres[e.centre];
  if(!Number.isSafeInteger(c[e.kind]+e.amount))throw Error('Переполнение суммы');
  c[e.kind]+=e.amount;
 }
 for(const c of Object.values(centres))c.profit=c.revenue-c.cost;
 const total={revenue:centres.slopes.revenue+centres.sills.revenue,cost:centres.slopes.cost+centres.sills.cost};
 if(!Number.isSafeInteger(total.revenue)||!Number.isSafeInteger(total.cost))throw Error('Переполнение суммы');
 total.profit=total.revenue-total.cost;
 if(!Number.isSafeInteger(total.profit))throw Error('Переполнение прибыли');
 return {slopes:centres.slopes,sills:centres.sills,total};
}
root.OtOrderFinanceBreakdown={breakdown};
})(globalThis);
