'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../order-finance-breakdown.js');
require('../brigade-work.js');
require('../brigade-stage.js');
const {validateBackupStages:validate,workProgress}=globalThis.OtOrderFinanceBreakdown;

const work={id:'w',kind:'accrual',orderId:'o',name:'Откосы',qty:10,unit:'п/м',done:false};
const brigade={id:'b',name:'Монтаж',members:['А','Б']};
const plan=globalThis.OtBrigadeWork.allocate({work,brigadeIds:[brigade.id],
 assignments:[{brigadeId:brigade.id,qty:10}]});
const event={id:'a',workId:work.id,brigadeId:brigade.id,qty:4,date:'2026-01-03'};
const [stage]=globalThis.OtBrigadeStage.prepare({journal:[work],events:[],work,brigade,plan,event,rate:200}).entries;
const last={...stage,id:'last',stageId:'b',qty:6,amount:1200};
const issued={id:'panel',kind:'stockOut',orderId:work.orderId,workId:work.id,stageId:stage.stageId,
 done:true,brigadeId:brigade.id,qty:.06,stockCost:6};

test('one crew stage with several materials survives restore without multiplying progress or editing data',()=>{
 const entries=[issued,{...issued,id:'foam',qty:1},stage,work];
 const original=structuredClone(entries);
 assert.doesNotThrow(()=>validate(entries));
 assert.deepEqual(entries,original);
 assert.deepEqual(stage.brigadeMembers,brigade.members);
 assert.equal(workProgress(entries).get(work).performed,4);
});

test('a different transaction ID, worker or work does not permit billing one stage twice in an order',()=>{
 const work2={...work,id:'w2'};
 for(const change of [{},{person:'Б'},{workId:work2.id}]){
  const retry={...stage,id:'retry',...change};
  const entries=[work,work2,stage,issued,retry];
  for(const rows of [entries,[...entries].reverse()]){
   assert.throws(()=>validate(rows),/Повтор начисления/);
   assert.equal(workProgress(rows).get(work).valid,false); // existing reads still allow reconciliation
  }
 }
});

test('distinct works, other orders, ordinary payroll and unconfirmed drafts stay independent',()=>{
 const work2={...work,id:'w2'},other={...work,orderId:'other'};
 const ordinary={kind:'salaryPlan',id:'legacy',done:true,amount:100};
 const entries=[work,stage,work2,{...last,workId:work2.id},other,{...stage,id:'other-stage',orderId:'other'},
  ordinary,{...ordinary,id:'empty',stageId:''},{...ordinary,id:'old',stageId:null},
  {...stage,id:'draft',done:false},{...issued,id:'draft-out',stageId:'none',done:false},
  {...issued,id:'ordinary',stageId:null},{kind:'salaryPay',done:true,stageId:'a'}];
 assert.doesNotThrow(()=>validate(entries));
 assert.doesNotThrow(()=>validate([{...work,id:0,orderId:1},{...stage,workId:'0',orderId:'1',stageId:0,qty:'4'}]));
 assert.doesNotThrow(()=>validate([{...work,orderId:undefined},{...stage,orderId:undefined}]));
});

test('a posted stage needs a matching work and a positive quantity',()=>{
 for(const workId of [undefined,null,'',' ','other',false])
  assert.throws(()=>validate([work,{...stage,workId}]),/работа для этапа/);
 assert.throws(()=>validate([work,{...stage,orderId:'other'}]),/работа для этапа/);
 for(const qty of [0,null,' ',undefined,-1,NaN,Infinity,true])
  assert.throws(()=>validate([work,{...stage,qty}]),/объём/);
 for(const stageId of [' ',false,{}])
  assert.throws(()=>validate([work,{...stage,stageId}]),/этап/);
});

test('a posted stage consumption cannot silently lose its matching wage or move to another work',()=>{
 for(const rows of [[work,issued],[work,{...stage,done:false},issued],
  [work,stage,{...issued,orderId:'other'}],[work,stage,{...issued,workId:null}],
  [work,stage,{...work,id:'w2'},{...issued,workId:'w2'}]])
  assert.throws(()=>validate(rows),/связь списания/);
});

test('the effective plan bounds staged quantities; the contract cap never certifies completion',()=>{
 for(const done of [false,true]){
  const source={...work,done};
  assert.doesNotThrow(()=>validate([source,stage,last]));
  const over=[source,stage,{...last,qty:6.00001}];
  const invalid=workProgress(over).get(source);
  assert.deepEqual([invalid.valid,invalid.performed,invalid.fraction,invalid.complete],[false,10,1,false]);
  assert.throws(()=>validate(over),/объём этапов/);
 }
 const adjustment={kind:'orderAdjustment',orderId:'o',workId:'w',done:true,remainingWorkQty:4};
 assert.doesNotThrow(()=>validate([work,adjustment,stage]));
 assert.throws(()=>validate([work,adjustment,stage,last]),/объём этапов/);
 assert.doesNotThrow(()=>validate([{...work,qty:.3},{...stage,qty:.1},{...last,qty:.2}]));
});

test('a reversal retains wage and stock history and frees only the reversed volume',()=>{
 const closed={...work,done:true};
 const reversal={kind:'executionReversal',id:'undo',workId:work.id,orderId:'o',executionId:stage.id,
  manualQty:0,qty:stage.qty,done:true};
 const rows=[closed,stage,issued,last,reversal];
 assert.doesNotThrow(()=>validate(rows));
 assert.equal(workProgress(rows).get(closed).performed,6);
 const again={...stage,id:'new',stageId:'new',price:0,amount:0};
 assert.doesNotThrow(()=>validate([...rows,again]));
 assert.throws(()=>validate([...rows,{...again,qty:5}]),/объём этапов/);
 const manual=[closed,stage,issued,{...reversal,manualQty:6}];
 assert.doesNotThrow(()=>validate([...manual,again]));
 assert.throws(()=>validate([...manual,{...again,qty:5}]),/объём этапов/);
});

test('numbered stage is dated against its actual issue, including a return and reissue',()=>{
 const api=require('../full-review-import.js'),fixture=require('./fixtures/review-stock-issue.cjs')();
 const {db,ledger,stock}=fixture,order=db.orders[0],link=order.reviewStockLinksV1[0];
 const args={order,link,ledger,journal:db.journal,material:{id:stock.materialId,unit:'лист',name:'Панель'},
  unit:{name:'м²',factor:6},date:'2026-01-03'};
 const first=api.issueStockDetail(args);
 const returned=api.returnStockDetail({...args,ledger:first.ledger,journal:[...args.journal,first.entry],date:'2026-01-04'});
 const journal=[...args.journal,first.entry,returned.entry];
 const last=api.issueStockDetail({...args,ledger:returned.ledger,journal,date:'2026-01-06'});
 assert.notEqual(first.entry.id,last.entry.id);
 const wage={...stage,orderId:order.id,workId:fixture.work.id,qty:1,amount:200,date:last.entry.date};
 const install={...issued,orderId:order.id,workId:fixture.work.id,reviewStockPhase:'install',
  reviewStockIssueId:last.entry.id,reviewStockKey:link.key,date:'2026-01-07'};
 const check=date=>validate([...journal,last.entry,{...wage,date},install]);
 assert.doesNotThrow(()=>check('2026-01-07'));
 assert.doesNotThrow(()=>check('2026-01-06'));
 for(const date of ['2026-01-05','2026-01-02',null,''])
  assert.throws(()=>check(date),/раньше выдачи/);
});

test('new crew wages round decimal products once without rewriting an older stage',()=>{
 for(const [qty,rate,expected] of [[4.43,250.50,1109.72],[5.5,250.01,1375.06],[3.013,305,918.97],[1.0049999,1,1],[1e-5,500,.01]]){
  const args={plan,events:[],work,brigade,event:{...event,qty,rate},rate,journal:[work]};
  const [wage]=globalThis.OtBrigadeStage.prepare(args).entries;
  assert.equal(wage.amount,expected);
  assert.equal(globalThis.OtBrigadeWork.prepareWage(args).wage.amount,expected);
  assert.equal(globalThis.OtOrderFinanceBreakdown.workProgress([work,wage]).get(work).performed,qty);
 }
 const prior={...stage,qty:4.43,price:250.50,amount:1109.71};
 assert.doesNotThrow(()=>validate([work,prior]));
 assert.equal(prior.amount,1109.71);
});

test('posting and restoring use the same stage key across works and historical ID formats',()=>{
 const prepare=journal=>globalThis.OtBrigadeStage.prepare({
  journal,events:[],work,brigade,plan,event:{...event,id:'42'},rate:200
 });
 const old={...stage,id:'old-wage',workId:'another',stageId:42};
 const reversal={kind:'executionReversal',id:'reversal',orderId:work.orderId,
  workId:old.workId,executionId:old.id,done:true};
 for(const journal of [[work,old],[work,old,reversal]]){
  const before=structuredClone(journal);
  assert.throws(()=>prepare(journal),/уже проведён/);
  assert.deepEqual(journal,before);
 }
 assert.doesNotThrow(()=>prepare([work,{...old,orderId:'elsewhere'}]));
 assert.doesNotThrow(()=>prepare([work,{...issued,stageId:42,workId:'another',orderId:'elsewhere'}]));
});

test('legacy stages match only posted work IDs in the same order, including numeric zero',()=>{
 const {unlinkedStages}=globalThis.OtOrderFinanceBreakdown;
 const zero={...work,id:0},ok={...stage,workId:'0'},orphan={...stage,id:'old',workId:null};
 const outside={...stage,id:'third',orderId:'elsewhere',workId:0};
 const rows=[orphan,zero,ok,outside,{...orphan,done:false},{...orphan,stageId:''}];
 assert.deepEqual(unlinkedStages(rows),[orphan,outside]);
 assert.deepEqual(unlinkedStages([...rows].reverse()),[outside,orphan]);
});
test('new stages never use the split of a different crew or changed membership',()=>{
 const {stageSplitConflict}=globalThis.OtOrderFinanceBreakdown;
 const split={...work,brigadeMembers:brigade.members,wageRecipient:stage.person,brigadeSplitMode:'shares',brigadeShares:[2,1]};
 assert.equal(stageSplitConflict(split,stage),false);
 assert.equal(stageSplitConflict(split,{...stage,brigadeMembers:['Б','А']}),false);
 for(const replacement of [{...brigade,name:'Другая'},{...brigade,members:['Б','В']}]){
  const [entry]=OtBrigadeStage.prepare({journal:[split],events:[],work:split,brigade:replacement,plan,event,rate:200}).entries;
  assert.equal(entry.brigadeSplitMode,'none');
  assert.deepEqual(entry.brigadeMembers,replacement.members);
 }
 assert.deepEqual(split.brigadeShares,[2,1]);
});

test('returns from a reversed stage may omit links but cannot contradict their issue',()=>{
 const undo={kind:'executionReversal',orderId:'o',workId:work.id,executionId:stage.id,manualQty:0,done:true};
 const rows=[work,stage,issued,undo];
 const back={kind:'stockReturn',done:true,id:'r',orderId:'o',returnOf:issued.id,qty:.03};
 assert.doesNotThrow(()=>validate([...rows,back]));
 assert.doesNotThrow(()=>validate([...rows,{...back,workId:work.id,stageId:stage.stageId}]));
 for(const fields of [{workId:'another'},{stageId:'other'},{workId:[work.id]}])
  assert.throws(()=>validate([...rows,{...back,...fields}]),/Возврат/);
});

// The live journal is readable even when its historical stages need reconciliation.
// A stored done flag must not turn a corrupted projection into a confirmed fact.
test('a repeated stage prevents certified completion while preserving confirmed sale revenue',()=>{
 for(const done of [false,true]){
  const source={...work,done};
  const duplicate={...stage,id:'retry'};
  const rows=[source,stage,duplicate],before=structuredClone(rows);
  for(const journal of [rows,[...rows].reverse()]){
   const item=workProgress(journal).get(source);
   assert.deepEqual([item.valid,item.performed,item.fraction,item.complete],[false,done?10:null,done?1:null,false]);
  }
  assert.deepEqual(rows,before);
 }
});
test('a reversed stage ID is still historical identity; a distinct stage can use its liberated volume',()=>{
 const reversal={kind:'executionReversal',id:'undo',workId:work.id,orderId:'o',executionId:stage.id,manualQty:0,qty:stage.qty,done:true};
 const duplicate={...stage,id:'retry'};
 const repeated=[work,stage,reversal,duplicate];
 for(const journal of [repeated,[...repeated].reverse()]){
  const item=workProgress(journal).get(work);
  assert.deepEqual([item.valid,item.performed,item.fraction,item.complete],[false,null,null,false]);
 }
 const replacement={...duplicate,stageId:'new'};
 assert.doesNotThrow(()=>validate([work,stage,reversal,replacement]));
 assert.equal(workProgress([work,stage,reversal,replacement]).get(work).performed,4);
 const legacy={...work,done:true};
 assert.equal(workProgress([legacy]).get(legacy).complete,true);
 assert.equal(workProgress([legacy]).get(legacy).performed,10);
});

test('fully reversed work may reduce its plan to zero without losing historical stage identity',()=>{
 const undo={kind:'executionReversal',id:'undo',workId:work.id,orderId:'o',executionId:stage.id,manualQty:0,qty:stage.qty,done:true};
 const adjust={kind:'orderAdjustment',id:'zero',orderId:'o',workId:work.id,done:true,remainingWorkQty:0};
 const rows=[work,stage,undo,adjust];
 assert.doesNotThrow(()=>validate(rows));
 const p=workProgress(rows).get(work);
 assert.deepEqual([p.valid,p.performed,p.fraction,p.complete],[true,0,0,true]);
});
