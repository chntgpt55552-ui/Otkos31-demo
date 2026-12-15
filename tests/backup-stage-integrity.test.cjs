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

test('the effective plan bounds staged quantities even if the display caps completed work',()=>{
 for(const done of [false,true]){
  const source={...work,done};
  assert.doesNotThrow(()=>validate([source,stage,last]));
  const over=[source,stage,{...last,qty:6.00001}];
  assert.equal(workProgress(over).get(source).performed,10);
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
