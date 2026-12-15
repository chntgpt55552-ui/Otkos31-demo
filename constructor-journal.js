// Plan a single explicit order confirmation. No reads from storage or writes here.
(function(root){
'use strict';
const key=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim().replace(/\s+/g,' ');
const unit=v=>key(v).replace(/[./\s]/g,'').replace(/^(?:пм|мп|погм|метр|погонныйметр)$/,'м');
const same=(a,b)=>String(a)===String(b);
const cents=(qty,price)=>root.OtOrderShared.lineCents(qty,price);
const identity=(name,u)=>JSON.stringify([key(name),unit(u)]);
const source='Конструктор заказа';
function centre(name){
 const n=key(name);
 if(/подоконник/.test(n)&&!/откос/.test(n))return 'sills';
 if(/откос/.test(n)&&!/подоконник/.test(n))return 'slopes';
}
function commercialRows(order,legacy){
 const model=root.OtOrderPlanning,d=order.quoteDraftsV1;
 const saved=order.quoteVersionsV1?.at(-1);
 if(!saved&&legacy){
  const q=root.OtEstimatePricing.verifyOffer(legacy);
  const items=q.discount?root.OtEstimatePricing.commercialOffer(q.total,0,
   q.lines.map(x=>({...x,weight:x.amount}))).lines:q.lines;
  return {label:'Сохранённый просчёт',total:q.total/100,
   rows:items.map(x=>[x.name,x.unit,x.quantity,x.amount/100/x.quantity])};
 }
 const q=model.orderQuote(order);
 if(!q)return null;
 let offer=model.quote(q.rows,q);
 if(offer.total!==q.total)throw Error('Цена заказа расходится со строками КП.');
 const matches=JSON.stringify(d?.[q.mode])===JSON.stringify(q.rows);
 const tags=q.categoriesV1??(matches?d?.categories?.[q.mode]:null);
 const form=q.mode==='extended'?(q.customerFormV1??(!saved&&matches?d.customerFormV1:null)):null;
 const nonWork=(row,i)=>{
  const tag=tags?.[i];
  if(tag==='work')return false;
  if(['material','transport','extra'].includes(tag))return true;
  const known=model.calculationCostGroups({total:0,rows:[{name:row[0],amount:0}]}).groups;
  if(!centre(row[0])&&known.some(g=>['materials','extras'].includes(g.id)&&g.rows.length))return true;
  return !centre(row[0])&&(/^(?:лист|бал|баллон|рул|меш|упак|кг|л|м²|м2)$/.test(unit(row[1]))||
   /^(?:доставка|транспорт|сэндвич|пена|материалы|расходники|заглушки|комиссия)(?:\s|$|-)/.test(key(row[0])));
 };
 if(offer.rows.some((row,i)=>nonWork(row,i)&&(!form||form[i]?.role==='separate')))
  throw Error('Включите материалы и доставку в комплексы работ в КП или укажите отдельную цену работ под ключ.');
 if(q.mode==='extended'&&form)offer=model.customerQuoteForms(q,form).simple;
 return {rows:offer.rows,total:offer.total,label:saved?'КП №'+saved.version:'Расчёт заказа'};
}
function scope(db,order){
 const ids=new Set([String(order.id)]),parents=new Set();
 const byId=new Map(db.orders.map(o=>[String(o.id),o]));
 let p=order;
 while(p.parent!=null&&p.parent!==''){
  p=byId.get(String(p.parent));
  if(!p||parents.has(String(p.id)))throw Error('Проверьте структуру заказа.');
  if(p.archived||['Закрыто','Исполнено','Отказ'].includes(p.status))throw Error('Родительский заказ недоступен для изменения.');
  parents.add(String(p.id));
 }
 for(const id of ids)for(const o of db.orders)if(o.parent!=null&&same(o.parent,id))ids.add(String(o.id));
 if(db.journal.some(t=>t.kind==='accrual'&&(
    ids.has(String(t.orderId))&&!same(t.orderId,order.id)||
    parents.has(String(t.orderId)))))
  throw Error('Работы уже учтены в другой части проекта. Проверьте состав общего КП.');
}
function build({db,order,date,cost,legacy,catalog=[],person='По расчёту'}){
 if(!db.orders.includes(order)||order.archived||!['Новый замер','Просчёт','Согласование','В работе'].includes(order.status))
  throw Error('План недоступен для этого заказа.');
 const own=db.journal.filter(t=>same(t.orderId,order.id));
 const existing=own.filter(t=>t.kind==='accrual');
 if(existing.some(t=>!t.constructorPlanV1))return null; // No inference about manual or historical sales.
 const offer=commercialRows(order,legacy);
 if(!offer)return null;
 if(!Number.isFinite(offer.total)||offer.total<=0)throw Error('Укажите цену работ в расчёте.');
 if(!existing.length&&own.some(t=>['salaryPlan','materialPlan','orderAdjustment','orderDiscount'].includes(t.kind)))
  throw Error('У заказа уже есть начисления или план. Проверьте их связь с работами.');
 scope(db,order);
 const model=root.OtOrderPlanning,fin=root.OtOrderFinanceBreakdown;
 const {groups}=model.calculationCostGroups(cost);
 const labour=groups.find(g=>g.id==='labour').rows.filter(x=>x.qty>0);
 const materials=groups.find(g=>g.id==='materials').rows.filter(x=>x.qty>0);
 const ids=new Set(db.journal.map(t=>String(t.id))),rows=[],works=[],budgets=[];
 const original=new Set(ids),seq=new Map(),old=new Map();
 for(const t of own.filter(t=>t.constructorPlanV1)){
  if(old.has(t.constructorPlanV1.key))throw Error('Повтор строк плана.');
  old.set(t.constructorPlanV1.key,t);
 }
 const add=(kind,name,u,qty,price,fields)=>{
  const k=JSON.stringify([kind,identity(name,u)]),n=seq.get(k)??0;
  seq.set(k,n+1);
  const rowKey=JSON.stringify([k,n]),prior=old.get(rowKey);
  const prefix='plan:'+encodeURIComponent(String(order.id))+':'+kind+':';
  let i=rows.length,id=prior?.id??prefix+i;
  if(!prior)while(ids.has(String(id)))id=prefix+(++i);
  ids.add(String(id));
  const amount=cents(qty,price);
  if(!Number.isSafeInteger(amount)||amount<0||!(qty>0)||!Number.isFinite(price)||price<0)throw Error('Проверьте сумму позиции «'+name+'».');
  const t={id,orderId:order.id,kind,name,unit:u,qty,price,amount:amount/100,done:false,
   date:prior?.date??date,origin:source,constructorPlanV1:{key:rowKey,source:offer.label},...fields};
  if(prior?.favorite!=null)t.favorite=prior.favorite;
  if(prior)old.delete(rowKey);
  rows.push(t);return t;
 };
 for(const [name,u,qty,price] of offer.rows){
  const c=centre(name);
  works.push(add('accrual',name,u,qty,price,{article:'Стоимость работ',group:'Работы',...(c?{financeCentre:c}:{})}));
 }
 if(works.reduce((s,t)=>s+Math.round(t.amount*100),0)!==Math.round(offer.total*100))
  throw Error('Итог работ не совпадает с ценой заказа.');
 // A shared rate may be applied to multiple lines only if their full volumes
 // reconcile with the matching labour budget, including rounding to kopecks.
 let unused=works.slice();
 const match=(costs,items)=>{
  if(!items.length||!costs.length||costs.some(r=>r.price!==costs[0].price))return;
  const price=costs[0].price;
  if(Math.abs(costs.reduce((n,r)=>n+r.qty,0)-items.reduce((n,w)=>n+w.qty,0))>1e-8||
    costs.reduce((n,r)=>n+r.amount,0)!==items.reduce((n,w)=>n+cents(w.qty,price),0))return;
  for(const w of items){
   w.wageRateOverride=price;
   budgets.push(add('salaryPlan',w.name,w.unit,w.qty,price,{origin:fin.autoWageOrigin,
    stageWageBudgetV1:true,paid:false,workId:w.id,person,group:'Зарплата',
    ...(w.financeCentre?{financeCentre:w.financeCentre}:{})}));
  }
  unused=unused.filter(w=>!items.includes(w));
  for(const r of costs)labour.splice(labour.indexOf(r),1);
 };
 const title=s=>key(s).replace(/^монтаж\s+/,'').replace(/белых откосов/g,'белые откосы')
  .replace(/ламинированных откосов/g,'ламинированные откосы').replace(/подоконников/g,'подоконники');
 for(const w of works){
  const exact=r=>title(r.name)===title(w.name)&&unit(r.unit)===unit(w.unit);
  match(labour.filter(exact),unused.filter(exact));
 }
 for(const u of new Set(unused.map(w=>unit(w.unit)))){
  const group=labour.filter(r=>unit(r.unit)===u);
  const eligible=unused.filter(w=>unit(w.unit)===u);
  for(const c of ['slopes','sills'])match(group.filter(r=>centre(r.name)===c),eligible.filter(w=>w.financeCentre===c));
  const common=labour.filter(r=>unit(r.unit)===u&&/^(монтаж|зарплата|монтажные работы|оплата труда)$/.test(key(r.name)));
  const left=unused.filter(w=>unit(w.unit)===u);
  match(common,left);
  if(common.length&&common.every(r=>labour.includes(r)))match(common,left.filter(w=>w.financeCentre==='slopes'));
 }
 // Material requirements are non-posting. Only a separate confirmed stock
 // movement may change the actual cost or stock on hand.
 const needs=[];
 for(const a of materials){
  if(own.some(t=>t.kind==='stockOut'&&!t.done&&identity(t.name,t.unit)===identity(a.name,a.unit)))continue;
  const matches=catalog.filter(m=>identity(m.name,m.unit)===identity(a.name,a.unit));
  needs.push(add('materialPlan',a.name,a.unit,a.qty,a.price,{group:'Склад',article:'Потребность',
   ...(matches.length===1?{materialId:matches[0].id}:{})}));
 }
 // Save the confirmed cost basis once. The estimate itself is never an expense.
 const previous=own.filter(t=>t.constructorPlanV1);
 const anchor=works.find(w=>w.id===existing.find(t=>t.constructorBudgetV1)?.id)??works[0];
 const f=cost&&!legacy?model.savedQuoteFinance(order,model.orderQuote(order),cost.total):null;
 anchor.constructorBudgetV1={
  total:Math.round(offer.total*100),cost:f?cost.total:null,
  deductions:f?Math.round(f.fee*100)+Math.round(f.vat*100):null,
  labour:groups.find(g=>g.id==='labour').total??0,
  stock:groups.find(g=>g.id==='materials').total??0,
  count:rows.length
 };
 const fields=t=>[t.id,t.kind,t.orderId,t.name,t.qty,t.unit,t.price,t.amount,t.workId,t.materialId,t.person,t.wageRateOverride,t.financeCentre,t.constructorBudgetV1];
 const equivalent=(a,b)=>JSON.stringify(fields(a))===JSON.stringify(fields(b));
 const byId=new Map(rows.map(t=>[String(t.id),t]));
 if(old.size)throw Error('В новом расчёте отсутствуют прежние позиции. Используйте корректировку заказа.');
 const changed=previous.filter(t=>!byId.has(String(t.id))||!equivalent(t,byId.get(String(t.id))));
 const added=rows.length-previous.length;
 if(!added&&!changed.length)return null;
 const involved=new Set(own.filter(t=>!t.constructorPlanV1&&t.workId!=null).map(t=>String(t.workId)));
 for(const t of changed)if(t.done||t.paid||involved.has(String(t.workId??t.id))||
   t.kind==='materialPlan'&&own.some(x=>x.kind==='stockOut'&&x.done))
  throw Error('Есть подтверждённое исполнение. Для этой позиции нужна корректировка заказа.');
 if(added&&previous.length&&own.some(t=>t.done&&['accrual','salaryPlan','stockOut'].includes(t.kind)))
  throw Error('Дополнительный объём после исполнения оформляется отдельно.');
 const journal=db.journal.map(t=>changed.includes(t)?byId.get(String(t.id)):t)
  .concat(rows.filter(t=>!original.has(String(t.id))));
 return {journal,works,needs,budgets,total:offer.total,label:offer.label,updating:!!previous.length};
}
// Read through the same journal as the work card, including entries outside
// the visible date range. Never count the same issuance for two plan rows.
function progress(journal){
 const states=new Map(),finance=root.OtOrderFinanceBreakdown,amounts=new Map();
 const k=t=>JSON.stringify([String(t.orderId),String(t.materialId),unit(t.unit)]);
 const byId=new Map(journal.map(t=>[String(t.id),t]));
 const works=finance.workProgress(journal);
 for(const [w,p] of works)if(p.valid&&p.performed!=null)states.set(w,{qty:p.performed,total:p.planned,complete:p.complete});
 for(const t of journal){
  if(finance.isStageWageBudget(t))states.set(t,states.get(byId.get(String(t.workId))));
  if(!t.done||!['stockOut','stockReturn'].includes(t.kind))continue;
  const issue=t.kind==='stockReturn'?byId.get(String(t.returnOf)):t;
  if(!issue?.materialId||!same(issue.orderId,t.orderId)||!Number.isFinite(t.qty))continue;
  const sign=t.kind==='stockReturn'?-1:1;
  amounts.set(k(issue),(amounts.get(k(issue))??0)+sign*Math.abs(t.qty));
 }
 for(const t of journal)if(t.kind==='materialPlan'){
  const qty=t.materialId?Math.max(0,Math.min(t.qty,amounts.get(k(t))??0)):0;
  if(t.materialId)amounts.set(k(t),(amounts.get(k(t))??0)-qty);
  states.set(t,{qty,total:t.qty,complete:t.qty-qty<1e-8});
 }
 return states;
}
// The full confirmed plan already includes all estimated costs. Replace only
// the consumed share of a known budget with the corresponding actual entries.
function forecast(entries,{planned,salaryAll,stockUsed,stockExpected,extraAll,taxAll}){
 const automatic=entries.filter(t=>t.constructorPlanV1);
 const anchors=automatic.filter(t=>t.constructorBudgetV1);
 if(anchors.length!==1||salaryAll==null)return null;
 const b=anchors[0].constructorBudgetV1;
 if(b.count!==automatic.length||planned!==b.total||b.cost==null||
   ![b.total,b.cost,b.deductions,b.labour,b.stock].every(n=>Number.isSafeInteger(n)&&n>=0))return null;
 const sum=rows=>rows.reduce((n,t)=>n+cents(1,t.amount),0);
 const wages=automatic.filter(t=>t.kind==='salaryPlan'),needs=automatic.filter(t=>t.kind==='materialPlan');
 const wagePlan=sum(wages),stockPlan=sum(needs);
 if(wagePlan>b.labour||stockPlan!==b.stock)return null;
 if(wagePlan<b.labour&&entries.some(t=>t.kind==='salaryPlan'&&!t.constructorPlanV1&&!t.stageWageBudgetId))return null;
 // An unmatched purchase, stock cost or overhead must not be added twice.
 if(stockExpected||((extraAll||taxAll)&&(b.cost-b.labour-b.stock>0||b.deductions>0)))return null;
 let applied=0;
 if(stockUsed){
  if(entries.some(t=>t.kind==='stockOut'&&t.done&&b.stock&&(!t.materialId||
     !needs.some(n=>same(n.materialId,t.materialId)&&unit(n.unit)===unit(t.unit)))))return null;
  const states=progress(entries);
  for(const n of needs)applied+=Math.round(cents(1,n.amount)*states.get(n).qty/n.qty);
 }
 const value=planned-b.cost-b.deductions+wagePlan-salaryAll+applied-stockUsed-extraAll-taxAll;
 return Number.isSafeInteger(value)?value:null;
}
root.OtConstructorJournal={build,progress,forecast};
})(globalThis);
