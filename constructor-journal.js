// Plan a single explicit order confirmation. No reads from storage or writes here.
(function(root){
'use strict';
const {key,unit,identity}=root.OtOrderPlanning.planKeys;
if(typeof module!=='undefined'&&module.exports&&!root.OtMaterialUsagePlan)require('./material-usage-plan.js');
const basis=t=>root.OtMaterialUsagePlan.stockBasis(t);
const same=(a,b)=>String(a)===String(b);
const cents=(qty,price)=>root.OtOrderShared.lineCents(qty,price);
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
// A secondary unit identifies stock only through one explicit conversion
// in the selected material. Never infer a pack size from the product name.
function stockLink(row,catalog){
 const matches=catalog.filter(m=>row.materialId!=null?same(m.id,row.materialId):key(m.name)===key(row.name));
 if(matches.length!==1||!matches[0].id)return {};
 const m=matches[0];
 const units=m.units??[{name:m.unit,factor:1},...(m.alt&&m.alt!==m.unit?[{name:m.alt,factor:m.factor}]:[])];
 const exact=units.filter(u=>u.name===row.unit);
 const choices=exact.length?exact:units.filter(u=>unit(u.name)===unit(row.unit));
 const factor=choices[0]?.factor;
 if(choices.length!==1||!Number.isFinite(factor)||factor<=0)return {};
 const role=row.usageRole??m.usageNormV1?.role;
 return {materialId:m.id,...(m.unit===row.unit&&factor===1?{}:{materialFactor:factor,materialBaseUnit:m.unit}),
  ...(role?{usageRole:role}:{}),...(row.direct||role==='sill'||role==='lamination'?{direct:true}:{})};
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
  needs.push(add('materialPlan',a.name,a.unit,a.qty,a.price,{group:'Склад',article:'Потребность',
   ...(a.usageRole?{usageRole:a.usageRole}:{}),...(a.direct===true?{direct:true}:{}),...stockLink(a,catalog)}));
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
 const fields=t=>[t.id,t.kind,t.orderId,t.name,t.qty,t.unit,t.price,t.amount,t.workId,t.materialId,t.materialBaseUnit,t.materialFactor,t.person,t.wageRateOverride,t.financeCentre,t.constructorBudgetV1];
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
 const k=t=>JSON.stringify([String(t.orderId),String(t.materialId),unit(basis(t).unit)]);
 const byId=new Map(journal.map(t=>[String(t.id),t]));
 const works=finance.workProgress(journal);
 for(const [w,p] of works)if(p.valid&&p.performed!=null)states.set(w,{qty:p.performed,total:p.planned,complete:p.complete});
 for(const t of journal)if(finance.isStageWageBudget(t))states.set(t,states.get(byId.get(String(t.workId))));
 for(const [issue,b] of root.OtMaterialUsagePlan.issueBalances(journal)){
  if(!issue.materialId||b.error||!Number.isFinite(b.net)||b.net<=0)continue;
  amounts.set(k(issue),(amounts.get(k(issue))??0)+b.net/basis(issue).factor);
 }
 for(const t of journal)if(t.kind==='materialPlan'){
  const plan=basis(t),remaining=t.materialId?amounts.get(k(t))??0:0;
  const used=Math.min(plan.qty,remaining);
  if(t.materialId)amounts.set(k(t),remaining-used);
  const qty=used===plan.qty?t.qty:used*plan.factor;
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
     !needs.some(n=>same(n.materialId,t.materialId)&&unit(basis(n).unit)===unit(basis(t).unit)))))return null;
  const states=progress(entries);
  for(const n of needs)applied+=Math.round(cents(1,n.amount)*states.get(n).qty/n.qty);
 }
 const value=planned-b.cost-b.deductions+wagePlan-salaryAll+applied-stockUsed-extraAll-taxAll;
 return Number.isSafeInteger(value)?value:null;
}
// Review the closing order only. A parent and its subprojects each have their
// own plan. A catalogue name alone does not establish a stock identity.
function expenseFacts(journal,orderId){
 const own=journal.filter(t=>same(t.orderId,orderId));
 const plan=own.filter(t=>t.kind==='materialPlan'&&t.qty>0&&!t.customerOwned&&!t.cutSource);
 if(!plan.length)return null;
 const lines=new Map();
 function line(t){
  const u=basis(t).unit,k=t.materialId?JSON.stringify([String(t.materialId),unit(u)]):t;
  if(!lines.has(k))lines.set(k,{name:t.name,unit:u,linked:!!t.materialId,planned:0,actual:0,returned:0});
  return lines.get(k);
 }
 for(const t of plan)line(t).planned+=Number(basis(t).qty);
 for(const [t,b] of root.OtMaterialUsagePlan.issueBalances(own)){
  const row=line(t);
  if(b.error||!Number.isFinite(b.net)||b.net<0)row.unknown=true;
  else {const {factor}=basis(t);row.actual+=b.net/factor;row.returned+=b.returned/factor;}
 }
 const rows=[...lines.values()];
 const posted=own.filter(t=>['stockOut','stockReturn'].includes(t.kind)&&t.done===true);
 return {rows,plan,posted,zero:rows.every(r=>!r.unknown&&!r.actual)};
}
// Variances are evidence for the existing explicit review, never a request
// to modify an issue, its costs or the order's approved specification.
function expenseReview(journal,orderId){
 const facts=expenseFacts(journal,orderId);
 if(!facts)return null;
 return facts.rows.some(r=>r.unknown||r.planned>0&&!r.linked||
  Math.abs(r.planned-r.actual)>=1e-8)?facts:null;
}
root.OtConstructorJournal={build,progress,forecast,expenseFacts,expenseReview};

// An installation stage belongs to one sale line. Only its posted wage holds
// the opening links. Neither planned wages, payouts nor stock rows add work.
const openingFields=['openingScopeV1','openingIdsV1','openingVolumesV1','openingNumbersV1'];
const linked=t=>openingFields.some(field=>Object.hasOwn(t,field));
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8;
const rounded=n=>Math.round(n*1e6)/1e6;
const usableId=id=>typeof id==='string'?!!id.trim():Number.isSafeInteger(id);
const mismatch='Проверьте привязку выполненных проёмов в журнале.';
function checkLinks(t){
 const {openingScopeV1:scope,openingIdsV1:ids,openingVolumesV1:volumes,openingNumbersV1:numbers}=t;
 if(!root.OtOrderFinanceBreakdown.isStageWage(t)||t.done!==true||
   ![t.id,t.workId,t.orderId,t.stageId].every(usableId)||
   !['slopes','sills','white','laminated','arch'].includes(scope)||
   !Array.isArray(ids)||!ids.length||!ids.every(id=>typeof id==='string'&&id.trim())||
   new Set(ids).size!==ids.length||!Array.isArray(numbers)||numbers.length!==ids.length||
   !numbers.every(n=>Number.isSafeInteger(n)&&n>0)||new Set(numbers).size!==numbers.length||
   !Array.isArray(volumes)||volumes.length!==ids.length||!volumes.every(n=>Number.isFinite(n)&&n>0)||
   !near(volumes.reduce((a,b)=>a+b,0),t.qty))throw Error(mismatch);
}
function workScope(w){
 const name=key(w.name),c=centre(name)??w.financeCentre;
 if(w.financeCentre&&c!==w.financeCentre||/демонтаж|подготовк|уборк|замер/.test(name))return;
 if(c==='sills')return 'sills';
 if(c!=='slopes')return;
 const choices=[['white',/белы|белог/],['laminated',/ламинир|ламинац/],['arch',/арочн/]].filter(([,re])=>re.test(name));
 if(choices.length<=1)return choices[0]?.[0]??'slopes';
}
function openingItems(db,order,scope,splitArch,counted){
 const node=typeof module!=='undefined'&&module.exports;
 const catalog=node?require('./project-window-types.js'):root;
 const kit=node?require('./opening-kit.js'):root.OtOpeningKit;
 kit.validate(db,order);
 const saved=order.openingKitV1?.items;
 if(scope==='sills'){
  const items=saved?.filter(i=>i.sill);
  if(!items?.length||items.length!==order.importedSillsV1?.length)return [];
  return items.map(i=>({id:i.id,no:i.no,rowId:i.rowId,label:i.sill.label,
   qty:counted?1:rounded(i.sill.length/1000),done:false}));
 }
 const measurement=node?require('./measure-model.js'):root.OtMeasurementModel;
 const geometry=node?require('./measure-geometry.js'):root.OtMeasureGeometry;
 const rows=catalog.projectBaseMeasurementRows(db,order.id);
 const slot=(row,copy)=>JSON.stringify([String(order.id),String(row),copy]);
 const bySlot=new Map(saved?.map(i=>[slot(i.rowId,i.copy),i]));
 const items=[],seen=new Set();
 let no=0;
 for(const row of rows){
  if(row.measurementKind==='parts'||!usableId(row.id)||seen.has(String(row.id)))return [];
  seen.add(String(row.id));
  // Use measured lengths including actual segments, never cutting allowances,
  // prices, area or a uniform share of the commercial order total.
  const parts=measurement.specification(row,geometry.expand);
  const length=parts.reduce((n,p)=>n+p.length,0);
  const arch=parts.some(p=>['arch','halfarch'].includes(p.geometry))||['arch','halfarch'].includes(row.geometry);
  if(!length||row.cuttingMaterial&&!['white','laminated'].includes(row.cuttingMaterial))return [];
  for(let copy=1;copy<=row.count;copy++){
   const k=slot(row.id,copy),item=bySlot.get(k);
   // Before per-opening kits, a row ID and its allocation slot are stable
   // within a locked project. Never fabricate missing members of a saved kit.
   if(saved&&!item)return [];
   no++;
   const finish=item?.choice.wall||row.cuttingMaterial||'white';
   if(splitArch&&arch?scope!=='arch':scope!=='slopes'&&scope!==finish)continue;
   items.push({id:item?.id??k,no:item?.no??no,rowId:String(row.id),label:row.name||'Окно',
    qty:counted?1:rounded(length/1000),done:false});
  }
 }
 return items;
}
function readOpenings(db,ref,validating=false){
 const finance=root.OtOrderFinanceBreakdown;
 const own=db.journal.filter(t=>same(t.orderId,ref.orderId));
 const reversed=new Set(own.filter(t=>t.kind==='executionReversal'&&t.done===true)
  .map(t=>finance.workKey(t.workId,t.executionId)));
 const active=own.filter(t=>finance.isStageWage(t)&&t.done===true&&!reversed.has(finance.workKey(t.workId,t.id)));
 const stages=active.filter(t=>same(t.workId,ref.id)),hasLinks=stages.some(linked);
 const unavailable=(blocked=mismatch)=>hasLinks?{blocked,items:[],total:0,completed:0,qty:null,performed:null}:null;
 try{
  const orders=db.orders.filter(o=>same(o.id,ref.orderId));
  const sales=own.filter(t=>t.kind==='accrual'),work=sales.find(t=>same(t.id,ref.id));
  if(orders.length!==1||!work||!usableId(work.id)||!usableId(work.orderId)||
     own.filter(t=>same(t.id,work.id)).length!==1||work.adjustmentId!=null)return unavailable();
  const p=finance.workProgress(own).get(work);
  if(!p?.valid||!(p.original>0)||!near(p.performed,p.staged)||p.manual||
     stages.some(t=>!linked(t)))return unavailable();
  // A rename must not change the recorded operation. The original work ID,
  // scope, unit and full measured quantity all have to reconcile.
  const recorded=new Map(active.filter(linked).map(t=>[String(t.workId),t.openingScopeV1]));
  const getScope=w=>recorded.get(String(w.id))??workScope(w);
  const scope=getScope(work),u=unit(work.unit),counted=['шт','окно','окон','проем','проемов'].includes(u);
  if(!scope||!counted&&u!=='м'||work.financeCentre&&work.financeCentre!==(scope==='sills'?'sills':'slopes'))return unavailable();
  const siblings=sales.filter(t=>t!==work&&t.adjustmentId==null).map(getScope);
  if(siblings.includes(scope)||scope==='slopes'&&siblings.some(s=>['white','laminated'].includes(s))||
    ['white','laminated'].includes(scope)&&siblings.includes('slopes'))return unavailable();
  const items=openingItems(db,orders[0],scope,scope==='arch'||siblings.includes('arch'),counted);
  if(!items.length||items.some(x=>!(x.qty>0))||!near(items.reduce((n,x)=>n+x.qty,0),p.original))return unavailable();
  const byId=new Map(items.map(i=>[i.id,i]));
  for(const t of stages){
   checkLinks(t);
   if(scope!==t.openingScopeV1||unit(t.unit)!==u)return unavailable();
   for(const [index,id] of t.openingIdsV1.entries()){
    const item=byId.get(id);
    if(!item||item.done||item.no!==t.openingNumbersV1[index]||!near(item.qty,t.openingVolumesV1[index]))return unavailable();
    item.done=true;
   }
  }
  if(p.adjusted&&!validating)return unavailable('План изменён. Сверьте оставшиеся проёмы с корректировкой.');
  items.sort((a,b)=>a.no-b.no);
  return {scope,items,total:items.length,completed:items.filter(i=>i.done).length,qty:p.planned,performed:p.performed};
 }catch(error){
  if(validating)throw error;
  return unavailable();
 }
}
function selectOpenings(db,work,ids){
 const state=readOpenings(db,work);
 if(!state||state.blocked)throw Error(state?.blocked||'Не удалось сопоставить замеры и план работ.');
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.includes(undefined))
  throw Error('Выберите проёмы без повторов.');
 const byId=new Map(state.items.map(i=>[i.id,i]));
 const items=ids.map(id=>byId.get(id));
 if(items.some(i=>!i||i.done))throw Error('Проём уже выполнен или недоступен.');
 const qty=rounded(items.reduce((n,i)=>n+i.qty,0));
 if(!(qty>0)||qty+state.performed>state.qty+1e-8)throw Error('Превышен объём работы по заказу.');
 return {qty,openingScopeV1:state.scope,openingIdsV1:ids.slice(),openingNumbersV1:items.map(i=>i.no),
  openingVolumesV1:items.map(i=>i.qty)};
}
function validateOpenings(db){
 const {workKey}=root.OtOrderFinanceBreakdown;
 const reversed=new Set(db.journal.filter(t=>t.kind==='executionReversal'&&t.done===true)
  .map(t=>workKey(t.orderId,workKey(t.workId,t.executionId))));
 const verified=new Set();
 for(const t of db.journal){
  if(!linked(t))continue;
  checkLinks(t);
  if(reversed.has(workKey(t.orderId,workKey(t.workId,t.id))))continue;
  const k=workKey(t.orderId,t.workId);
  if(verified.has(k))continue;
  const state=readOpenings(db,{orderId:t.orderId,id:t.workId},true);
  if(!state||state.blocked)throw Error(mismatch);
  verified.add(k);
 }
}
// Stage material history belongs to an exact owner, work and posted stage.
// A stage spanning multiple windows is indivisible: report its whole history
// explicitly as shared, never estimate a per-window material cost from metres.
function stageMaterials(db,orderId,ids){
 const finance=root.OtOrderFinanceBreakdown,own=db.journal.filter(t=>same(t.orderId,orderId));
 const picked=new Set(ids),stages=[],warnings=[];
 const posted=own.filter(t=>finance.isStageWage(t)&&t.done===true);
 const stageCounts=new Map(),workCounts=new Map();
 for(const t of own){
  if(finance.isStageWage(t)&&t.done===true)stageCounts.set(String(t.stageId),(stageCounts.get(String(t.stageId))||0)+1);
  if(t.kind==='accrual')workCounts.set(String(t.id),(workCounts.get(String(t.id))||0)+1);
 }
 const balances=root.OtMaterialUsagePlan.issueBalances(own),validCost=n=>Number.isFinite(n)&&n>=0;
 const unlinked=own.some(t=>t.kind==='stockOut'&&t.done===true&&!finance.isStageIssue(t))||posted.some(t=>!linked(t));
 for(const wage of posted){
  if(!Array.isArray(wage.openingIdsV1)||!wage.openingIdsV1.some(id=>picked.has(id)))continue;
  try{checkLinks(wage);}catch{warnings.push('Проверьте связь этапа с окнами.');continue;}
  if(stageCounts.get(String(wage.stageId))!==1||workCounts.get(String(wage.workId))!==1||own.filter(t=>same(t.id,wage.id)).length!==1){
   warnings.push('Неоднозначная связь этапа с журналом.');continue;
  }
  const reversed=own.some(t=>t.kind==='executionReversal'&&t.done===true&&same(t.workId,wage.workId)&&same(t.executionId,wage.id));
  const shared=wage.openingIdsV1.some(id=>!picked.has(id));
  const lines=[];
  for(const [issue,balance] of balances){
   if(!finance.isStageIssue(issue)||!same(issue.stageId,wage.stageId))continue;
   if(!same(issue.workId,wage.workId)||issue.brigadeId!=null&&wage.brigadeId!=null&&!same(issue.brigadeId,wage.brigadeId)){
    warnings.push('Проверьте связь списания с этапом.');continue;
   }
   const returns=own.filter(t=>t.kind==='stockReturn'&&t.done===true&&same(t.returnOf,issue.id));
   const validReturns=returns.every(t=>t.materialId===issue.materialId&&t.unit===issue.unit&&
    (t.workId==null||same(t.workId,issue.workId))&&(t.stageId==null||same(t.stageId,issue.stageId)));
   const valid=!balance.error&&validReturns&&Number.isFinite(issue.qty)&&issue.qty>0&&Number.isFinite(balance.net)&&balance.net>=0;
   // Only the frozen ledger cost and explicit posted return amounts can
   // establish actual cost. No current warehouse price or planned rate.
   let cost=null;
   if(valid&&validCost(issue.stockCost)&&returns.every(t=>Number.isFinite(t.amount)&&t.amount<=0)){
    const cents=Math.round(issue.stockCost*100)+returns.reduce((n,t)=>n+Math.round(t.amount*100),0);
    if(Number.isSafeInteger(cents)&&cents>=0)cost=cents/100;
   }
   lines.push({name:issue.name,unit:issue.unit,issued:valid?issue.qty:null,returned:valid?balance.returned:null,
    net:valid?balance.net:null,cost,damage:issue.materialAction==='damage'});
  }
  stages.push({id:wage.stageId,date:wage.date,name:wage.name,shared,reversed,numbers:wage.openingNumbersV1.slice(),lines});
 }
 return {stages,unlinked,warnings:[...new Set(warnings)]};
}
root.OtOpeningProgress={read:(db,work)=>readOpenings(db,work),select:selectOpenings,validate:validateOpenings,stageMaterials};
})(globalThis);
