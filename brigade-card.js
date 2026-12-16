(function(root){'use strict';
function mount(host,{crew,journal,report,orders,brigadeId=crew,settled,amount,total,debt}){
 const el=(tag,t,p=host)=>{const e=document.createElement(tag);e.textContent=t;p.append(e);return e};
 const loc=root.OtObjectStock.brigadeLocation(brigadeId),custody=root.OtObjectStock.custody(report,brigadeId);
 const finance=root.OtOrderFinanceBreakdown;
 const wages=new Map(journal.filter(t=>t.kind==='salaryPlan').map(t=>[String(t.id),t]));
 // A general payment under a reused name cannot identify one of two crews.
 const unclear=new Set((root.otBrigadeAccounting?.review?root.otBrigadeAccounting.review(journal):finance.ambiguousCrewPayments(journal,settled))
  .filter(t=>(t.brigadePayTo||t.person)===crew&&amount(t)>0));
 function belongs(t){
  if(unclear.has(t))return false;
  if(t.kind==='salaryPlan'||t.kind==='salaryPay'){
   if(finance.isStageWageBudget(t))return false;
   // An exact link follows the stage across a rename. A current name
   // cannot override a different crew ID on a historical stage.
   const owner=t.stageWageIdV1!=null?wages.get(String(t.stageWageIdV1)):t;
   if(!owner||String(owner.orderId)!==String(t.orderId))return false;
   if(owner.brigadeId!=null&&owner.brigadeId!=='')return String(owner.brigadeId)===String(brigadeId);
   return (owner.brigadePayTo||owner.person)===crew;
  }
  return String(t.brigadeId??'')===String(brigadeId)||t.person===crew||t.brigadePayTo===crew||
   t.location===loc||t.toLocation===loc;
 }
 const assigned=t=>t.brigadeId!=null&&t.brigadeId!==''?
  String(t.brigadeId)===String(brigadeId):t.person===crew;
 const related=journal.filter(belongs);
 const output=[];
 try{
  const {confirmed,direct}=root.productionFacts(journal);
  for(const {work,entry,qty} of confirmed){
   if(assigned(entry))output.push({orderId:work.orderId,name:work.name,unit:work.unit,qty,date:entry.date});
  }
  for(const {work,qty,adjusted} of direct){
   if(assigned(work)&&settled(work))output.push({...work,qty,sale:adjusted?null:work});
  }
 }catch(error){el('p','Проверьте этапы. '+error.message);}
 // Include the original work and adjustments when calculating shares.
 // A payment in another order must not cancel an outstanding wage.
 const balance=debt(journal.filter(t=>t.kind==='accrual'||t.kind==='orderAdjustment'||
  t.kind==='executionReversal'||((t.kind==='salaryPlan'||t.kind==='salaryPay')&&belongs(t))));
 const money=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';const select=el('select','');for(const [v,n] of [['7','Неделя'],['30','30 дней'],['all','Весь период']])select.add(new Option(n,v));select.value='30';const body=el('div','');function render(){body.replaceChildren();const start=new Date();start.setDate(start.getDate()-Number(select.value)+1);const date=start.toLocaleDateString('sv-SE');const rows=related.filter(t=>select.value==='all'||t.date>=date);
 const sum=total;
 const earned=rows.filter(t=>t.kind==='salaryPlan');
 const paid=rows.filter(t=>t.kind==='salaryPay'&&settled(t));
 for(const [n,v] of [['Начислено',sum(earned)],['Выплачено',sum(paid)],...(unclear.size?[]:[['Я должен (весь период)',balance]]),
  ['Материалы под отчётом',custody.reduce((n,r)=>n+r.value,0)]])el('p',n+' · '+money(v),body);
 if(unclear.size)el('p','Сверьте общую выплату одноимённым бригадам или распределение связанных выплат. Показаны только однозначные выплаты.',body);
 const section=(name,items,open=false)=>{
  if(!items.length)return;
  const d=el('details','',body);
  d.style.cssText='background:#1c1c1c;border-radius:12px;padding:8px 12px;margin:6px 0';
  el('summary',name+' · '+items.length,d);
  for(const x of items)el('p',x,d);
  d.open=open;
 };
 const inPeriod=t=>select.value==='all'||t.date>=date;
 const work=output.filter(inPeriod);
 const totals=new Map(),daily=new Map(),activeDays=new Set();
 for(const t of work){
  const day=String(t.date||'').slice(0,10);
  const dated=/^\d{4}-\d{2}-\d{2}$/.test(day);
  if(dated)activeDays.add(day);
  if(!t.unit)continue;
  const key=JSON.stringify([t.name||'Работа',t.unit]);
  totals.set(key,(totals.get(key)||0)+t.qty);
  if(dated)daily.set(key,(daily.get(key)||0)+t.qty);
 }
 el('p','Дней с работами · '+activeDays.size,body);
 section('Выработка',[...totals].map(([key,qty])=>{
  const [name,unit]=JSON.parse(key);
  return name+' · '+qty.toLocaleString('ru-RU',{maximumFractionDigits:3})+' '+unit;
 }),true);
 const efficiency=el('details','',body);
 el('summary','Финансовая выработка',efficiency);
 // A stage is not a second sale. Its wage is not the customer's price.
 if(work.length&&work.every(t=>t.sale)){
  const revenue=work.reduce((n,t)=>n+amount(t.sale),0);
  el('p','Стоимость выполненных работ · '+money(revenue),efficiency);
  if(activeDays.size)el('p','Стоимость работ за день с работами · '+money(revenue/activeDays.size),efficiency);
 }else if(work.length)el('p','Выручка за этапы учтена в заказе.',efficiency);
 if(activeDays.size){
  const datedEarned=earned.filter(t=>activeDays.has(String(t.date||'').slice(0,10)));
  el('p','Начисленная зарплата за эти даты / день · '+money(sum(datedEarned)/activeDays.size),efficiency);
 }
 const outs=journal.filter(t=>t.kind==='stockOut'&&t.done&&assigned(t));
 const ids=new Map(outs.map(t=>[finance.workKey(t.orderId,t.id),t]));
 const posted=outs.filter(inPeriod);
 const returns=journal.filter(t=>t.kind==='stockReturn'&&t.done&&ids.has(finance.workKey(t.orderId,t.returnOf))&&inPeriod(t));
 const net=new Map(posted.map(t=>[t,Number(t.qty)]));
 for(const row of returns){
  const issue=ids.get(finance.workKey(row.orderId,row.returnOf));
  net.set(issue,(net.get(issue)||0)-Number(row.qty));
 }
 const valid=!report.issues.length&&posted.every(t=>report.costs.has(String(t.id)))&&
  returns.every(t=>Number.isFinite(Number(t.amount))&&Number(t.amount)<=0);
 if(valid){
  const material=posted.reduce((n,t)=>n+report.costs.get(String(t.id)),0)+sum(returns);
  el('p','Прямые списания материалов за вычетом возвратов · '+money(material),efficiency);
  const orderIds=new Set(work.filter(t=>t.orderId!=null).map(t=>String(t.orderId)));
  const unassigned=journal.filter(t=>t.kind==='stockOut'&&t.done&&inPeriod(t)&&orderIds.has(String(t.orderId))&&
   !t.brigadeId&&!String(t.person||'').startsWith('Бригада: '));
  if(unassigned.length){
   const unresolved=el('details','',efficiency);
   el('summary','Материалы заказов без привязки · '+unassigned.length,unresolved);
   for(const t of unassigned){
    const cost=report.costs.get(String(t.id));
    el('p',[orders.find(o=>String(o.id)===String(t.orderId))?.name||t.orderId,
     t.name,cost==null?'Стоимость неизвестна':money(cost)].join(' · '),unresolved);
   }
   el('small','Требуется подтверждение распределения.',unresolved);
  }
 }else el('p','Проверьте складской журнал для расчёта себестоимости.',efficiency);
 el('small','Прибыль и общие расходы учитываются в заказе.',efficiency);
 if(activeDays.size>1)section('Выработка за день',[...daily].map(([key,qty])=>{
  const [name,unit]=JSON.parse(key);
  return name+' · '+(qty/activeDays.size).toLocaleString('ru-RU',{maximumFractionDigits:2})+' '+unit+'/день';
 }));
 section('Детализация выработки',work.map(t=>[t.date,t.name,t.qty,t.unit].join(' ')));
 section('Материалы под отчётом',custody.map(r=>r.name+' · '+r.qty+' '+r.unit),true);
 const line=t=>[t.date,t.name,t.qty,t.unit,t.location,t.toLocation].filter(x=>x!=null).join(' · ');
 section('Движение материалов',rows.filter(t=>t.kind==='stockMove'&&t.done).map(line));
 // A return of an earlier issue is a negative movement in this period.
 section('Фактический расход',valid?[...net].filter(([,qty])=>Math.abs(qty)>1e-9)
  .map(([issue,qty])=>line({...issue,date:qty<0?'Возврат':issue.date,
   qty:qty.toLocaleString('ru-RU',{maximumFractionDigits:6})})):['Проверьте складской журнал']);
 section('Брак',rows.filter(t=>t.materialAction==='damage'&&t.done).map(line));
 section('Зарплата',[...earned,...paid].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))
  .map(t=>t.date+' · '+(t.kind==='salaryPlan'?'Начисление':'Выплата')+' · '+money(amount(t))));
 section('Заказы',[...new Set(rows.map(t=>t.orderId).filter(x=>x!=null))]
  .map(id=>orders.find(o=>String(o.id)===String(id))?.name||String(id)));
 section('Состав по истории работ',[...new Set(related.flatMap(t=>t.brigadeMembers||[]))]);
 if(report.issues.length)el('p','Внимание: складской журнал содержит ошибки',body);
 }
 select.onchange=render;
 render();
}
function allocateCents(cents,weights){if(!Number.isSafeInteger(cents)||!Array.isArray(weights)||!weights.length)throw Error('Некорректная сумма или состав распределения');const seen=new Set();let total=0;for(const w of weights){if(typeof w.id!=='string'||!w.id.trim()||seen.has(w.id)||!Number.isSafeInteger(w.weight)||w.weight<=0)throw Error('Некорректная доля бригады');seen.add(w.id);total+=w.weight;}if(!Number.isSafeInteger(total))throw Error('Превышена точность долей');const abs=BigInt(Math.abs(cents)),den=BigInt(total);const rows=weights.map(w=>{const product=abs*BigInt(w.weight);return {id:w.id,cents:Number(product/den),remainder:product%den};});let left=Math.abs(cents)-rows.reduce((s,r)=>s+r.cents,0);rows.sort((a,b)=>a.remainder===b.remainder?(a.id<b.id?-1:a.id>b.id?1:0):a.remainder>b.remainder?-1:1);for(let i=0;i<left;i++)rows[i].cents++;return rows.map(r=>({id:r.id,cents:cents<0?-r.cents:r.cents}));}function previewAllocation(entry,report,weights){if(!entry||entry.kind!=='stockOut'||entry.done!==true||entry.brigadeId||String(entry.person||'').startsWith('Бригада: '))throw Error('Списание недоступно для распределения');if(report.issues.length||!report.costs.has(String(entry.id)))throw Error('Себестоимость не подтверждена');const value=report.costs.get(String(entry.id));const cents=Math.round(value*100);if(!Number.isFinite(value)||value<0||Math.abs(value*100-cents)>1e-6)throw Error('Некорректная себестоимость');return {transactionId:String(entry.id),orderId:entry.orderId,totalCents:cents,shares:allocateCents(cents,weights)};}root.OtBrigadeCard={mount,allocateCents,previewAllocation};})(globalThis);