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
// Read-only projection. Payment, salary payout and stock purchase are cash flows,
// not second cost entries. Unknown cost centres remain visibly unresolved.
function previewJournal(entries,lineCents){
 if(!Array.isArray(entries)||typeof lineCents!=='function')throw Error('Некорректный журнал');
 const relevant=new Set(['accrual','salaryPlan','stockOut','stockReturn','expense','tax','orderDiscount']);
 const rows=[],unclassified=[],seen=new Set();
 const progress=workProgress(entries);
 const categories={stockOut:'materials',salaryPlan:'labour',expense:'expenses',tax:'tax'};
 const sourceWorks=new Map(entries.filter(t=>t?.kind==='accrual').map(t=>[String(t.id),t]));
 for(const t of entries){
  if(!t||!relevant.has(t.kind))continue;
  const id=String(t.id??'');
  if(!id.trim()||seen.has(id))throw Error('Повтор или отсутствие ID транзакции');
  seen.add(id);
  const parent=sourceWorks.get(String(t.workId??''));
  const linked=parent&&t.orderId!=null&&parent.orderId!=null&&String(t.orderId)===String(parent.orderId)&&['salaryPlan','stockOut'].includes(t.kind);
  const centre=t.financeCentre||(linked?parent.financeCentre:undefined);
  const conflict=linked&&t.financeCentre&&parent.financeCentre&&t.financeCentre!==parent.financeCentre;
  if(conflict||t.kind==='orderDiscount'||t.kind==='stockReturn'||(t.kind==='stockOut'&&t.done===true&&t.stockCost==null)||!['slopes','sills'].includes(centre)){
   unclassified.push({id:t.id,kind:t.kind});continue;
  }
  const work=t.kind==='accrual'?t:linked?parent:null;
  const amount=plannedCents(t,work&&progress.get(work),lineCents);
  if(!Number.isSafeInteger(amount)||amount<0)throw Error('Некорректная сумма журнала');
  rows.push({id,centre,kind:t.kind==='accrual'?'revenue':'cost',amount,category:t.kind==='expense'?(t.costType==='commission'?'commission':t.article==='Транспорт'?'transport':'expenses'):categories[t.kind]});
 }
 // Resolve discounts only through their original work, never through a guessed centre.
 const work=new Map(rows.filter(r=>r.kind==='revenue').map(r=>[r.id,r]));
 const resolved=new Set();
 const originals=new Map(entries.filter(t=>t&&['accrual','stockOut'].includes(t.kind)).map(t=>[String(t.id),t]));
 const sameOrder=(t,id)=>{const p=originals.get(id);return p&&t.orderId!=null&&p.orderId!=null&&String(t.orderId)===String(p.orderId);};
 const stockIds=new Set(entries.filter(t=>t?.kind==='stockOut').map(t=>String(t.id)));
 const stock=new Map(rows.filter(r=>stockIds.has(r.id)).map(r=>[r.id,r]));
 for(const t of entries){
  if(!t||t.kind!=='stockReturn')continue;
  const original=stock.get(String(t.returnOf??''));
  if(!original||!sameOrder(t,original.id)||t.done!==true||(t.financeCentre&&t.financeCentre!==original.centre))continue;
  const amount=lineCents(t);
  if(!Number.isSafeInteger(amount)||amount>0||-amount>original.amount)throw Error('Некорректная стоимость возврата');
  original.amount+=amount;
  resolved.add(String(t.id));
 }
 for(const t of entries){
  if(!t||t.kind!=='orderDiscount')continue;
  const original=work.get(String(t.workId??''));
  if(!original||!sameOrder(t,original.id)||(t.financeCentre&&t.financeCentre!==original.centre))continue;
  const amount=plannedCents(t,progress.get(originals.get(original.id)),lineCents);
  if(!Number.isSafeInteger(amount)||amount<0||(!progress.get(originals.get(original.id))?.adjusted&&amount>original.amount))throw Error('Некорректная скидка');
  original.amount=Math.max(0,original.amount-amount);
  resolved.add(String(t.id));
 }
 const pending=unclassified.filter(t=>!resolved.has(String(t.id)));
 const classified=breakdown(rows);
 const detail={};
 for(const key of ['slopes','sills','total']){
  const costs={materials:0,labour:0,expenses:0,tax:0,transport:0,commission:0};
  for(const row of rows)if(row.kind==='cost'&&(key==='total'||row.centre===key))costs[row.category]+=row.amount;
  const c=classified[key];
  detail[key]={...costs,marginPercent:c.revenue===0?null:c.profit/c.revenue*100};
 }
 return {classified,detail,unclassified:pending,complete:pending.length===0};
}
// Explicit payable metres only; never infer length from money or window counts.
function perMetre(projection,metres){
 if(!projection?.complete||!metres)return null;
 const valid=n=>Number.isFinite(n)&&n>=0;
 const result={};
 for(const key of ['slopes','sills','total']){
  const m=key==='total'?(valid(metres.slopes)&&valid(metres.sills)?metres.slopes+metres.sills:null):metres[key];
  const c=projection.classified[key];
  result[key]=Number.isFinite(m)&&m>0?{metres:m,revenue:c.revenue/m,cost:c.cost/m,profit:c.profit/m,costWithoutCommission:(c.cost-projection.detail[key].commission)/m}:null;
 }
 return result;
}
function quantity(value){
 if(typeof value!=='number' && !(typeof value==='string' && value.trim()))return null;
 const n=Number(value);
 return Number.isFinite(n) && n>=0 ? n : null;
}
function workKey(orderId,workId){
 return JSON.stringify([String(orderId??''),String(workId??'')]);
}
// An empty stage ID denotes an ordinary wage entry. Only posted stage wages
// describe progress; material movements from the same stage carry its ID too.
function hasStageId(row){
 return row?.stageId!=null && row.stageId!=='';
}
function isStageWage(row){
 return row?.kind==='salaryPlan' && hasStageId(row);
}
// A posted stage belongs only to a sale in its own order. A label, amount
// or crew is not evidence that an unlinked legacy row belongs to that sale.
function unlinkedStages(entries){
 const works=new Set(entries.filter(t=>t?.kind==='accrual'&&validStageId(t.id)).map(t=>workKey(t.orderId,t.id)));
 return entries.filter(t=>isStageWage(t)&&t.done===true&&
  (!validStageId(t.workId)||!works.has(workKey(t.orderId,t.workId))));
}
function crewNameConflict(entries,orderId,person){
 const ids=new Set();
 for(const t of entries){
  if(!isStageWage(t)||!t.done||t.person!==person||String(t.orderId)!==String(orderId)||!validStageId(t.brigadeId))continue;
  ids.add(String(t.brigadeId));
  if(ids.size>1)return true;
 }
 return false;
}
// A cash movement without a stage reference identifies only a name, not
// one of the historical crews under that name. Keep the original receipt.
function ambiguousCrewPayments(entries,settled){
 return entries.filter(t=>t?.kind==='salaryPay'&&settled(t)&&!validStageId(t.stageWageIdV1)&&
  crewNameConflict(entries,t.orderId,t.brigadePayTo||t.person));
}
// Only a valid stage link identifies a historical crew for a cash receipt.
// Preserve name-based legacy accounting where the name is unambiguous,
// but separate reused names by stable crew ID within the same order.
function crewPaymentIdentity(entries){
 const nameKey=t=>workKey(t.orderId,t.brigadePayTo||t.person);
 const ids=new Map(),wages=new Map();
 for(const t of entries){
  if(!isStageWage(t)||!t.done)continue;
  if(validStageId(t.id))wages.set(workKey(t.orderId,t.id),t);
  if(!validStageId(t.brigadeId))continue;
  const k=nameKey(t);
  if(!ids.has(k))ids.set(k,new Set());
  ids.get(k).add(String(t.brigadeId));
 }
 const conflict=t=>(ids.get(nameKey(t))?.size||0)>1;
 const owner=t=>{
  if(t.kind==='salaryPlan')return t;
  if(t.kind!=='salaryPay'||!validStageId(t.stageWageIdV1))return null;
  const w=wages.get(workKey(t.orderId,t.stageWageIdV1));
  return w&&w.id===t.stageWageIdV1&&w.person===(t.brigadePayTo||t.person)?w:null;
 };
 const key=t=>{
  const w=owner(t);
  return JSON.stringify([String(t.orderId),t.brigadePayTo||t.person,
   conflict(t)&&validStageId(w?.brigadeId)?String(w.brigadeId):null]);
 };
 const unresolved=t=>conflict(t)&&t.kind==='salaryPay'&&!validStageId(owner(t)?.brigadeId);
 return {key,conflict,owner,unresolved};
}
function stageSplitConflict(work,wage){
 if(!isStageWage(wage)||!work?.brigadeMembers?.length||!['equal','shares','manual'].includes(work.brigadeSplitMode))return false;
 if(work.wageRecipient&&work.wageRecipient!==wage.person)return true;
 if(work.brigadeId!=null&&wage.brigadeId!=null&&String(work.brigadeId)!==String(wage.brigadeId))return true;
 const members=wage.brigadeMembers;
 return Array.isArray(members)&&(members.length!==work.brigadeMembers.length||
  work.brigadeMembers.some(name=>!members.includes(name)));
}
function isStageIssue(row){
 return row?.kind==='stockOut' && row.done===true && hasStageId(row);
}
const autoWageOrigin='Автоматически по продаже работ';
function isStageWageBudget(row){
 return row?.kind==='salaryPlan' && row.stageWageBudgetV1===true;
}
function isAutomaticWageDraft(row,work){
 return row?.kind==='salaryPlan' && row.origin===autoWageOrigin && !isStageWage(row) &&
  row.done===false && row.paid!==true && work?.kind==='accrual' &&
  row.orderId!=null && row.orderId!=='' && row.workId!=null && row.workId!=='' &&
  workKey(row.orderId,row.workId)===workKey(work.orderId,work.id) &&
  typeof row.person==='string' && !!row.person.trim() && typeof row.unit==='string' &&
  !!row.unit.trim() && row.unit===work.unit && quantity(row.qty)>0 &&
  Math.abs(Number(row.qty)-Number(work.qty))<=1e-8 &&
  quantity(row.price)!==null && quantity(row.amount)!==null;
}
function stageWageBudget(entries,work){
 const linked=entries.filter(t=>t?.kind==='salaryPlan' &&
  workKey(t.orderId,t.workId)===workKey(work.orderId,work.id));
 const ordinary=linked.filter(t=>!isStageWage(t));
 if(!ordinary.length)return null;
 const budget=ordinary[0];
 if(ordinary.length!==1 || !isAutomaticWageDraft(budget,work) ||
    budget.id==null || budget.id==='' ||
    linked.some(t=>isStageWage(t) && String(t.stageWageBudgetId)!==String(budget.id)))
  throw Error('Сначала согласуйте существующее плановое начисление зарплаты');
 return budget;
}
function workProgress(entries){
 const progress=new Map(), linkedWorks=new Map(), seen=new Map();
 const adjustments=new Map(), reversals=new Map(), affected=new Set();
 for(const row of entries){
  if(row?.done!==true)continue;
  const key=workKey(row.orderId,row.workId);
  if(row.kind==='orderAdjustment')adjustments.set(key,row.remainingWorkQty);
  if(row.kind==='executionReversal'){
   reversals.set(workKey(row.orderId,row.executionId),row);
   affected.add(key);
  }
 }
 for(const work of entries){
  if(work?.kind!=='accrual')continue;
  const key=workKey(work.orderId,work.id);
  const original=quantity(work.qty), adjusted=adjustments.has(key);
  const item={
   original, adjusted, planned:adjusted?adjustments.get(key):original,
   staged:0, closed:work.done===true&&!affected.has(key), valid:true,
   reversed:affected.has(key), manual:0
  };
  if(item.reversed&&work.done===true&&!reversals.has(key)){
   const first=entries.find(row=>row?.kind==='executionReversal'&&row.done===true&&
    workKey(row.orderId,row.workId)===key);
   item.manual=first.manualQty;
  }
  progress.set(work,item);
  if(work.id!=null && work.id!=='')linkedWorks.set(workKey(work.orderId,work.id),item);
 }
 for(const row of entries){
  if(!isStageWage(row) || row.done!==true || row.workId==null || row.workId==='')continue;
  const item=linkedWorks.get(workKey(row.orderId,row.workId));
  if(!item)continue;
  // Reversal frees quantity, not historical stage identity. Register it
  // before skipping its volume, exactly as backup validation does.
  const id=workKey(row.orderId,row.stageId);
  const previous=seen.get(id);
  const qty=quantity(row.qty);
  if(previous)previous.valid=false;
  seen.set(id,item);
  if(previous || !validStageId(row.stageId) || qty===null || qty<=0){
   item.valid=false;
   continue;
  }
  if(reversals.has(workKey(row.orderId,row.id)))continue;
  if(!item.planned){item.valid=false;continue;}
  item.staged+=qty;
  if(!Number.isFinite(item.staged))item.valid=false;
 }
 for(const item of progress.values()){
  // Preserve the contractual revenue cap and an explicitly confirmed sale
  // independently of wages. But a capped volume is NOT a valid stage ledger:
  // block completion/reposting and withhold the unreconciled profit.
  item.performed=item.closed ? item.planned :
   item.valid && item.planned!==null ? Math.min(item.planned,item.staged+item.manual) : null;
  item.fraction=item.closed&&!item.adjusted ? 1 : !item.valid ? null :
   item.original ? item.performed/item.original : 0;
  if(item.staged+item.manual>item.planned+1e-8)item.valid=false;
  item.complete=item.valid&&(item.closed||((item.adjusted||item.reversed)&&
   item.planned!==null&&item.performed>=item.planned-1e-8));
 }
 return progress;
}
// A plan reduction scales only the original line and its explicitly linked
// estimates. Settled costs and wages for recorded stages remain historical facts.
function plannedCents(line,item,lineCents){
 const cents=lineCents(line);
 if(isStageWageBudget(line) && item?.valid && item.performed!==null && item.original>0){
  // The accrued stages are separate rows; only the unperformed volume still uses the original budget.
  return Math.round(cents*Math.max(0,item.planned-item.performed)/item.original);
 }
 if(!item?.adjusted || (line.kind!=='accrual'&&line.kind!=='orderDiscount'&&
    (line.done===true||isStageWage(line))))return cents;
 return item.original?Math.round(cents*(item.planned/item.original)):0;
}
function validStageId(id){
 return (typeof id==='string' && id.trim()!=='') || Number.isFinite(id);
}
// Restore only. Existing journals must remain readable for reconciliation.
// One posted crew wage records the stage. Its members and material rows do
// not add any volume. Reversals keep the original wage and material history.
function validateBackupStages(entries){
 if(!Array.isArray(entries))throw Error('Некорректный журнал');
 const wages=entries.filter(t=>isStageWage(t)&&t.done===true);
 const movements=entries.filter(isStageIssue);
 if(!wages.length&&!movements.length)return;
 const works=new Map(),stages=new Map(),issuedOn=new Map();
 for(const t of entries)if(t?.reviewStockPhase==='issue')issuedOn.set(t.id,t.date);
 for(const [work,item] of workProgress(entries))works.set(workKey(work.orderId,work.id),{id:work.id,item});
 for(const wage of wages){
  const stage=workKey(wage.orderId,wage.stageId),key=workKey(wage.orderId,wage.workId);
  if(!validStageId(wage.workId)||!works.has(key))throw Error('Не найдена работа для этапа: '+wage.id);
  if(!validStageId(wage.stageId)||!(quantity(wage.qty)>0))
   throw Error('Некорректный этап или объём работ: '+wage.id);
  if(stages.has(stage))throw Error('Повтор начисления за этап: '+wage.stageId);
  stages.set(stage,{key,date:wage.date,brigadeId:wage.brigadeId});
 }
 for(const movement of movements){
  const stage=stages.get(workKey(movement.orderId,movement.stageId));
  if(!validStageId(movement.stageId)||!validStageId(movement.workId)||
     stage?.key!==workKey(movement.orderId,movement.workId)||
     stage.brigadeId!=null&&movement.brigadeId!=null&&
      (!validStageId(movement.brigadeId)||String(stage.brigadeId)!==String(movement.brigadeId)))
   throw Error('Нарушена связь списания с этапом: '+movement.id);
  // A numbered piece can be returned and issued again. Check the actual
  // issue for this installation, not the earliest date for that number.
  if(movement.reviewStockPhase==='install'){
   const date=issuedOn.get(movement.reviewStockIssueId);
   if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(stage.date)||stage.date<date)
    throw Error('Проверьте дату этапа. Монтаж не может быть раньше выдачи детали.');
  }
 }
 // Old returns may only have returnOf. Explicit work and stage links must
 // agree with that issue, including when its execution has been reversed.
 const issues=new Map(movements.map(t=>[workKey(t.orderId,t.id),t]));
 for(const row of entries){
  if(row?.kind!=='stockReturn'||row.done!==true)continue;
  const issue=issues.get(workKey(row.orderId,row.returnOf));
  if(issue&&['workId','stageId'].some(field=>row[field]!=null&&
     (!validStageId(row[field])||String(row[field])!==String(issue[field]))))
   throw Error('Возврат не соответствует списанию этапа: '+row.id);
 }
 // Use the effective plan, including adjustments and any manual remainder.
 // Performed alone is capped at the plan and would hide excess postings.
 for(const key of new Set([...stages.values()].map(s=>s.key))){
  const {id,item}=works.get(key);
  if(!item.valid||item.staged+item.manual>item.planned+1e-8)
   throw Error('Проверьте объём этапов по работе: '+id);
 }
}
function ledgerMetres(entries,performedOnly=false){
 const result={slopes:0,sills:0};
 const progress=workProgress(entries);
 for(const t of entries){
  if(t?.kind!=='accrual')continue;
  const key=t.financeCentre;
  if(!['slopes','sills'].includes(key))return {slopes:null,sills:null};
  if(result[key]===null)continue;
  const item=progress.get(t), volume=performedOnly ? item.performed : item.planned;
  if(!['п/м','п.м.','п.м'].includes(t.unit) || volume===null){result[key]=null;continue;}
  result[key]+=volume;
  if(!Number.isFinite(result[key]))result[key]=null;
 }
 return result;
}
// Use the canonical profit engine for each order and centre; do not allocate shared costs.
function actualJournal(entries,profitFor,metric='current'){
 if(!['current','earned'].includes(metric))return null;
 const projection=previewJournal(entries,t=>0);
 if(!projection.complete)return null;
 const groups=new Map();
 for(const t of entries){
  if(t.orderId==null)return null;
  const id=String(t.orderId);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(t);
 }
 const result={slopes:0,sills:0,total:0};
 for(const arr of groups.values()){
  const work=new Map(arr.filter(t=>t.kind==='accrual').map(t=>[String(t.id),t]));
  const stock=new Map(arr.filter(t=>t.kind==='stockOut').map(t=>[String(t.id),t]));
  const parts={slopes:[],sills:[]};
  for(const t of arr){
   if(!['accrual','salaryPlan','stockOut','stockReturn','expense','tax','orderDiscount','orderAdjustment','executionReversal'].includes(t.kind))continue;
   const issue=t.kind==='stockReturn'?stock.get(String(t.returnOf)):null;
   const parent=work.get(String(issue?issue.workId:t.workId));
   const inherited=issue?.financeCentre||parent?.financeCentre;
   const centre=t.financeCentre||inherited;
   if(!parts[centre]||(inherited&&inherited!==centre))return null;
   // Legacy name-linked wages can become ambiguous when splitting a journal.
   if(t.kind==='salaryPlan'&&!work.has(String(t.workId)))return null;
   parts[centre].push(t);
  }
  const whole=profitFor(arr)[metric];
  if(whole==null)return null;
  let sum=0;
  for(const key of ['slopes','sills']){
   const n=profitFor(parts[key])[metric];
   if(n==null||!Number.isSafeInteger(Math.round(n*100)))return null;
   const cents=Math.round(n*100);result[key]+=cents;sum+=cents;
  }
  if(sum!==Math.round(whole*100))return null;
  result.total+=sum;
 }
 return result;
}
function historicalPayments(rows=[], orderIds=[]){
 if(!Array.isArray(rows)||!Array.isArray(orderIds))throw Error('Некорректные исторические оплаты');
 const ids=new Set(), allowed=new Set(orderIds.map(String));let totalCents=0,linkedCents=0,unlinkedCents=0,unlinked=[];
 for(const row of rows){
  if(!row||typeof row.id!=='string'||!row.id.trim()||ids.has(row.id)||typeof row.amount!=='number'||!Number.isFinite(row.amount)||row.amount<=0||Math.abs(row.amount*100-Math.round(row.amount*100))>1e-5)throw Error('Некорректная историческая оплата');
  if(row.date!=null&&!/^\d{4}-\d{2}-\d{2}$/.test(row.date))throw Error('Некорректная дата исторической оплаты');
  if(row.paid!==true&&row.done!==true)throw Error('Историческая оплата не подтверждена');
  ids.add(row.id);const cents=Math.round(row.amount*100);totalCents+=cents;
  if(!Number.isSafeInteger(totalCents))throw Error('Переполнение суммы');
  const orderId=row.orderId==null?'':String(row.orderId);
  if(orderId&&allowed.size&&allowed.has(orderId))linkedCents+=cents;
  else{unlinkedCents+=cents;unlinked.push(row.id);}
 }
 return {count:ids.size,totalCents,linkedCents,unlinkedCents,unlinked,requiresReconciliation:unlinked.length>0};
}
function historicalPaidWorks(rows=[]){
 if(!Array.isArray(rows))throw Error('Некорректные исторические работы');
 const ids=new Set();let cents=0;
 for(const row of rows){
  if(!row||typeof row.id!=='string'||!row.id.trim()||ids.has(row.id)||typeof row.amount!=='number'||!Number.isFinite(row.amount)||row.amount<=0||Math.abs(row.amount*100-Math.round(row.amount*100))>1e-5)throw Error('Некорректная историческая оплата');
  ids.add(row.id);cents+=Math.round(row.amount*100);
  if(!Number.isSafeInteger(cents))throw Error('Переполнение суммы');
 }
 return {count:ids.size,cents,requiresReconciliation:ids.size>0};
}
root.OtOrderFinanceBreakdown={historicalPaidWorks,historicalPayments,breakdown,previewJournal,perMetre,workKey,validStageId,isStageWage,unlinkedStages,crewNameConflict,ambiguousCrewPayments,crewPaymentIdentity,stageSplitConflict,isStageIssue,autoWageOrigin,isStageWageBudget,isAutomaticWageDraft,stageWageBudget,workProgress,validateBackupStages,plannedCents,ledgerMetres,actualJournal};
})(globalThis);
