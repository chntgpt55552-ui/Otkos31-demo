const {test}=require('node:test');const assert=require('node:assert/strict');require('../order-finance-breakdown.js');const {ledgerMetres}=globalThis.OtOrderFinanceBreakdown;
const work={id:'w',orderId:'o',kind:'accrual',financeCentre:'slopes',unit:'п.м.',qty:10,done:false};
const stage={kind:'salaryPlan',orderId:'o',workId:'w',stageId:'s',done:true,qty:4};
test('partial actual metres',()=>assert.deepEqual(ledgerMetres([work,stage],true),{slopes:4,sills:0}));
test('planned metres unchanged',()=>assert.equal(ledgerMetres([work,stage]).slopes,10));
test('foreign order excluded',()=>assert.equal(ledgerMetres([work,{...stage,orderId:'other'}],true).slopes,0));
test('cap at contract',()=>assert.equal(ledgerMetres([work,{...stage,qty:20}],true).slopes,10));
test('invalid stage unknown',()=>assert.equal(ledgerMetres([work,{...stage,qty:-1}],true).slopes,null));
test('completed work not counted twice',()=>assert.equal(ledgerMetres([{...work,done:true},stage],true).slopes,10));

test('duplicate stage volume unresolved',()=>assert.equal(ledgerMetres([work,stage,{...stage,id:'duplicate'}],true).slopes,null));
test('earned metric reconciles with canonical engine',()=>{const api=globalThis.OtOrderFinanceBreakdown;const rows=[{...work,done:true}];const engine=arr=>({current:arr.length*60,earned:arr.length*100});assert.deepEqual(api.actualJournal(rows,engine,'earned'),{slopes:10000,sills:0,total:10000});assert.equal(api.actualJournal(rows,engine).total,6000);});

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const api = globalThis.OtOrderFinanceBreakdown;
const decimalMoney = fs.readFileSync(path.join(__dirname, '../decimal-money.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
function section(start, end) {
 const from = html.indexOf(start), to = html.indexOf(end, from);
 assert.ok(from >= 0 && to > from, start);
 return html.slice(from, to);
}
test('stage remainder corrects floating-point noise without rounding genuine fractional quantities',()=>{
 const remaining=vm.runInNewContext(section('function otStageRemaining(', 'function otOpenBrigadeStage(')+'\notStageRemaining');
 assert.equal(remaining(.3,.1),.2);
 assert.equal(remaining(.8,.7),.1);
 assert.equal(remaining(.3,.3),0);
 assert.equal(remaining(1.234567890123,0),1.234567890123);
 assert.equal(remaining(1e-10,0),1e-10);
});
test('a frozen common crew advance offsets only unallocated wages of the same crew and order',()=>{
 const debt=vm.runInNewContext([
  decimalMoney, section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function brigadeCommonBalance(', 'function migrateLegacyBrigadePayments('),
  'wageDebtFor',
 ].join('\n'),{OtOrderFinanceBreakdown:api});
 const crew='Бригада: Учебная';
 const payment={kind:'salaryPay',orderId:'o',person:crew,amount:150.25,done:true,paid:true,
  brigadeAllocation:{unallocated:0,members:[],advance:15025}};
 const later={...wage,person:crew,amount:100,done:true};
 assert.equal(debt([slope,payment,later]),0);
 assert.equal(debt([slope,payment,later,{...later,orderId:'another'}]),100);
 assert.equal(debt([slope,payment,later,{...later,person:'Бригада: Другая'}]),100);
 assert.equal(debt([{...slope,brigadeMembers:['Учебный участник'],brigadeSplitMode:'equal'},payment,later]),100);
 assert.equal(debt([slope,payment,{...later,amount:200}]),49.75);
 assert.deepEqual(payment.brigadeAllocation,{unallocated:0,members:[],advance:15025});
});
test('a crew with no wage stage keeps a new advance without migrating unrelated legacy payments',()=>{
 const {freezeBrigadePayment,brigadeMemberBalances,brigadeCommonBalance,migrateLegacyBrigadePayments}=vm.runInNewContext([
  decimalMoney, section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function brigadeCommonBalance(', 'function orderProfitFor('),
  '({freezeBrigadePayment,brigadeMemberBalances,brigadeCommonBalance,migrateLegacyBrigadePayments})',
 ].join('\n'),{OtOrderFinanceBreakdown:api});
 const pay={kind:'salaryPay',id:'new',orderId:'o',person:'Бригада: Учебная',amount:250.25,done:true,paid:true};
 const frozen=freezeBrigadePayment(pay,[],true);
 assert.deepEqual(JSON.parse(JSON.stringify(frozen.brigadeAllocation)),{unallocated:0,members:[],advance:25025});
 const [group]=brigadeMemberBalances([frozen]);
 assert.equal(brigadeCommonBalance(group).advance,25025);
 assert.equal(brigadeCommonBalance(group).due,0);
 const legacy={...pay,id:'legacy',amount:100};
 const rows=[legacy,frozen];
 assert.equal(migrateLegacyBrigadePayments(rows)[0].brigadeAllocation,undefined);
 assert.equal(pay.brigadeAllocation,undefined);
});
// Load the shipped settlement, kopeck arithmetic and profit functions together.
const profitFor = vm.runInNewContext([
 decimalMoney, section('const otCashKinds =', 'function otSameData('),
 section('function txSettled(', '\n'),
 section('function orderProfitFor(', 'window.otWorkAnalytics ='),
 'orderProfitFor'
].join('\n'), {OtOrderFinanceBreakdown:api});

const slope = {...work, amount:1000, name:'Откосы'};
const wage = {...stage, id:'wage', amount:80};
const sill = {...slope, id:'sill', name:'Подоконники', financeCentre:'sills', qty:2, amount:300, done:true};

test('posted stages reconcile discounted revenue, actual costs and metres for each centre', () => {
 const rows = [slope, sill, wage,
  {...wage,id:'wage-2',stageId:'s2',qty:2,amount:40},
  {...wage,id:'pending',stageId:'s',qty:4,amount:80,done:false},
  {id:'discount',orderId:'o',kind:'orderDiscount',workId:slope.id,amount:100,done:true},
  {id:'material',orderId:'o',kind:'stockOut',workId:slope.id,stageId:'s',amount:60,stockCost:60,done:true},
  {id:'advance',orderId:'o',kind:'payment',amount:500,paid:true}
 ];
 const original = JSON.stringify(rows);
 const profit = profitFor(rows);
 assert.equal(profit.earned, 840);
 assert.equal(profit.current, 660);
 assert.equal(profit.forecast, 940);
 assert.deepEqual(api.ledgerMetres(rows,true), {slopes:6,sills:2});
 const revenue = api.actualJournal(rows,profitFor,'earned'), actual = api.actualJournal(rows,profitFor);
 assert.deepEqual(revenue, {slopes:54000,sills:30000,total:84000});
 assert.deepEqual(actual, {slopes:36000,sills:30000,total:66000});
 assert.equal((revenue.slopes-actual.slopes)/6, 3000); // cost per metre, in kopecks
 assert.equal(JSON.stringify(rows),original);
});

test('ambiguous stage wages make partial earnings, profit and metres unknown, in either order', () => {
 for(const patch of [{stageId:'s',qty:1}, ...[-1,0,null,undefined,' ',false,NaN,Infinity].map(qty=>({stageId:'other',qty}))]){
  const rows = [slope,sill,wage,{...wage,id:'other-wage',...patch}];
  for(const journal of [rows,[...rows].reverse()]){
   const p = profitFor(journal);
   assert.equal(p.earned,null);
   assert.equal(p.current,null);
   assert.equal(p.salaryMatched,null);
   assert.equal(p.forecast,null);
   assert.equal(p.contract,1300);
   assert.deepEqual(api.ledgerMetres(journal,true), {slopes:null,sills:2});
   assert.deepEqual(api.ledgerMetres(journal), {slopes:10,sills:2});
   assert.equal(api.actualJournal(journal,profitFor,'earned'),null);
   assert.equal(api.actualJournal(journal,profitFor),null);
  }
 }
});

test('a stage material return inherits the original work centre', () => {
 const issue={id:'issue',orderId:'o',kind:'stockOut',workId:slope.id,stageId:wage.stageId,
  amount:40,stockCost:40,done:true};
 const returned={id:'return',orderId:'o',kind:'stockReturn',returnOf:issue.id,amount:-10,done:true};
 const journal=[slope,wage,issue,returned];
 assert.equal(profitFor(journal).stockUsed,30);
 assert.deepEqual(api.actualJournal(journal,profitFor),{slopes:29000,sills:0,total:29000});
 assert.equal(api.actualJournal([slope,wage,issue,{...returned,financeCentre:'sills'}],profitFor),null);
});

test('full completion fixes revenue and metres independently of an ambiguous wage', () => {
 const rows = [{...slope,done:true},wage,{...wage,id:'retry'}];
 assert.equal(profitFor(rows).earned,1000);
 assert.equal(profitFor(rows).current,null);
 assert.equal(api.ledgerMetres(rows,true).slopes,10);
 assert.equal(api.actualJournal(rows,profitFor),null);
});

test('the same work and stage IDs in separate orders retain their own quantities and wages', () => {
 const foreign = {...slope,orderId:'second',amount:500,qty:5};
 const otherWage = {...wage,orderId:'second',qty:1,amount:30};
 const rows = [slope,foreign,wage,otherWage];
 const p = profitFor(rows);
 assert.equal(p.earned,500);
 assert.equal(p.current,390);
 assert.equal(api.ledgerMetres(rows,true).slopes,5);
 assert.equal(profitFor([slope,otherWage]).earned,0);
 assert.equal(profitFor([slope,otherWage]).salaryMatched,0);
});

test('one stage claimed by two works in the same order is unresolved on both', () => {
 const rows = [slope,{...sill,done:false},wage,{...wage,id:'conflict',workId:sill.id}];
 assert.deepEqual(api.ledgerMetres(rows,true), {slopes:null,sills:null});
 assert.equal(profitFor(rows).current,null);
 const {workAnalytics} = require('../work-analytics.js');
 for(const item of workAnalytics(rows,profitFor)){
  assert.equal(item.directResult,null);
  assert.equal(item.earned,null);
 }
});

test('numeric legacy IDs and quantities preserve the contract cap and kopeck rounding', () => {
 const w = {...slope,id:7,qty:'3',amount:100};
 const s = {...wage,workId:'7',stageId:1,qty:'1',amount:5};
 assert.equal(profitFor([w,s]).earned,33.33);
 assert.equal(profitFor([w,s]).current,28.33);
 const capped = [w,{...s,qty:4}];
 assert.equal(api.ledgerMetres(capped,true).slopes,3);
 assert.equal(profitFor(capped).earned,100);
});

test('closed work includes its posted stage once and keeps ordinary legacy wages', () => {
 const rows = [{...slope,done:true},wage,{...wage,id:'pending',done:false},
  {id:'legacy',orderId:'o',kind:'salaryPlan',name:slope.name,amount:20}];
 const p = profitFor(rows);
 assert.equal(p.earned,1000);
 assert.equal(p.salaryMatched,100);
 assert.equal(p.current,900);
 assert.equal(p.forecast,820);
 assert.equal(api.ledgerMetres(rows,true).slopes,10);
});

test('plan revisions retain performed volume and incurred costs and can add a different work type', () => {
 const revision={id:'change',kind:'orderAdjustment',orderId:'o',workId:slope.id,remainingWorkQty:4,done:true};
 const replacement={...sill,id:'new-plan',qty:3,amount:900,done:false};
 const stock={id:'stock',kind:'stockOut',orderId:'o',workId:slope.id,amount:60,stockCost:60,done:true};
 const discount={id:'discount',orderId:'o',kind:'orderDiscount',workId:slope.id,amount:100,done:true};
 const rows=[slope,wage,stock,discount,revision,replacement];
 assert.deepEqual(api.ledgerMetres(rows),{slopes:4,sills:3});
 assert.deepEqual(api.ledgerMetres(rows,true),{slopes:4,sills:0});
 assert.deepEqual(api.actualJournal(rows,profitFor),{slopes:22000,sills:0,total:22000});
 const profit=profitFor(rows);
 assert.equal(profit.contract,1260);
 assert.equal(profit.earned,360);
 assert.equal(profit.stockUsed,60);
 assert.equal(profit.forecast,1120);
});

test('reversing a stage from a completed line changes work fact and leaves actual costs untouched', () => {
 const closed={...slope,done:true};
 const last={...wage,id:'last',stageId:'last',qty:6,amount:120};
 const reversal={kind:'executionReversal',id:'reverse',workId:closed.id,executionId:last.id,
  orderId:'o',manualQty:0,qty:6,done:true};
 const rows=[closed,wage,last,reversal];
 assert.equal(profitFor(rows).contract,1000);
 assert.equal(profitFor(rows).earned,400);
 assert.equal(profitFor(rows).current,200);
 assert.equal(api.ledgerMetres(rows,true).slopes,4);
 assert.equal(api.workProgress(rows).get(closed).complete,false);
 const resumed=[...rows,{...last,id:'resumed',stageId:'resumed',amount:0}];
 assert.equal(profitFor(resumed).earned,1000);
 assert.equal(api.workProgress(resumed).get(closed).complete,true);
});

test('the status write guard checks the whole project in the candidate journal', () => {
 const guard=vm.runInNewContext([
  decimalMoney, section('const otCashKinds =', 'function otSameData('),
  section('function txSettled(', '\n'),
  section('function otSameData(', 'function otProtectPosted('),
  section('function otStatusIssues(', 'function otStatusIcon('),
  section('function otScopedEntries(', 'function otFilteredEntries('),
  section('function cashTotalsFor(', 'function otWagePaymentWarning('),
  section('function brigadeMemberBalances(', 'function freezeBrigadePayment('),
  section('function orderProfitFor(', 'window.otWorkAnalytics ='),
  section('function otUnpaidOther(', 'function otJointAnalytics('),
  'otStatusGuard',
 ].join('\n'),{OtOrderFinanceBreakdown:api,OtFullReviewImport:require('../full-review-import.js'),money:n=>String(n).replace('.',',')+' ₽'});
 const root={id:'parent',status:'Исполнено'}, child={id:'child',parent:root.id,status:'Закрыто'},
  grandchild={id:'grandchild',parent:child.id,status:'Закрыто'}, other={id:'other',status:'Исполнено'};
 const payment={kind:'payment',id:'advance',orderId:root.id,amount:1000,done:true,paid:true};
 const before={orders:[root,child,grandchild,other],journal:[
  {...slope,id:'nested-work',orderId:grandchild.id,done:true},payment,
  {...payment,id:'foreign-overpayment',orderId:other.id},
 ]};
 const closed={...root,status:'Закрыто',statusHistory:[{from:'Исполнено',to:'Закрыто',reason:'Расчёт подтверждён',date:'2026-12-01'}]};
 const after={...before,orders:[closed,child,grandchild,other]};
 assert.doesNotThrow(()=>guard(before,after));
 const refund={...payment,id:'refund',kind:'customerRefund',paymentId:payment.id,amount:125.25};
 const reopenedDebt={...after,journal:[...before.journal,refund]};
 assert.throws(()=>guard(before,reopenedDebt),/Долг заказчика по проекту: 125,25 ₽/);
 const repayment={...payment,id:'repayment',amount:125.25};
 assert.doesNotThrow(()=>guard(before,{...reopenedDebt,journal:[...reopenedDebt.journal,repayment]}));
 const stillActive={...child,status:'Исполнено'};
 assert.throws(()=>guard({...before,orders:[root,stillActive,grandchild,other]},
  {...after,orders:[closed,stillActive,grandchild,other]}),/Не завершены подпроекты/);

 // Historically recorded payment in a descendant that is not itself closed.
 const rejected={id:'rejected',parent:grandchild.id,status:'Отказ'};
 const historical={...after,orders:[...after.orders,rejected],journal:[...after.journal,
  {...payment,id:'old-descendant-payment',orderId:rejected.id,amount:200},
 ]};
 const descendantRefund={...refund,id:'descendant-refund',paymentId:'old-descendant-payment',orderId:rejected.id};
 const changed={...historical,journal:[...historical.journal,descendantRefund]};
 assert.throws(()=>guard(historical,changed),/Сначала повторно откройте закрытый проект для возврата/);
 const reopen=o=>({...o,status:'Исполнено',statusHistory:[{from:'Закрыто',to:'Исполнено',reason:'Возврат',date:'2026-12-01'}]});
 assert.throws(()=>guard(historical,{...changed,orders:[reopen(closed),child,grandchild,other,rejected]}),
  /Сначала повторно откройте закрытый проект для возврата/);
 assert.doesNotThrow(()=>guard(historical,{...changed,orders:[...[closed,child,grandchild].map(reopen),other,rejected]}));
 assert.doesNotThrow(()=>guard(changed,{...changed,orders:[...changed.orders,{id:'unrelated',status:'В работе'}]}));
});

test('shared crew advance caps stage payments without allocating old payments to openings',()=>{
 const {otStageBalance,otBuildStagePay}=vm.runInNewContext([
  decimalMoney,section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function brigadeCommonBalance(', 'function orderProfitFor('),
  section('function otStageBalance(', 'function otStageNumbers('),
  '({otStageBalance,otBuildStagePay})'
 ].join('\n'),{OtOrderFinanceBreakdown:api,window:{otAccountRegistry:{options:()=>[{id:'cash'}]}},money:n=>String(n)});
 const person='Бригада: Учебная',date='2026-01-03';
 const first={...wage,person,date,qty:1,amount:200};
 const second={...first,id:'wage2',stageId:'s2'};
 const other={...first,id:'other',stageId:'s3',qty:0.5,amount:100,person:'Бригада: Другая'};
 const common={id:'common',kind:'salaryPay',orderId:'o',person,date,amount:275,done:true,paid:true,
  brigadeAllocation:{unallocated:0,members:[],advance:27500}};
 const rows=[slope,first,second,other,common];
 const before=JSON.stringify(rows);
 for(const stage of [first,second]){
  const state=otStageBalance(stage,rows);
  assert.equal(state.shared,true);assert.equal(state.debt,12500);assert.equal(state.available,12500);
  assert.equal(state.paid,0);
 }
 assert.equal(otStageBalance(other,rows).available,10000);
 assert.equal(otStageBalance(other,rows).shared,false);
 assert.throws(()=>otBuildStagePay(first,rows,{account:'cash',amount:125.01,date,id:'new'}),/превышает остаток/);
 const pay=otBuildStagePay(first,rows,{account:'cash',amount:125,date,id:'new'});
 assert.equal(pay.stageWageIdV1,first.id);assert.equal(pay.amount,125);
 assert.equal(JSON.stringify(rows),before);
 const updated=[...rows,pay];
 for(const stage of [first,second]){
  const balance=otStageBalance(stage,updated);
  assert.equal(balance.available,0);
  assert.match(balance.status,/общий долг погашен, без привязки к этапу/);
 }
 assert.equal(otStageBalance(other,updated).available,10000);
 assert.throws(()=>otBuildStagePay(second,updated,{account:'cash',amount:1,date,id:'repeat'}),/превышает остаток/);
 assert.equal(JSON.stringify(rows),before);
});

test('a missing stage link preserves posted wages and leaves actual cost and profit unknown',()=>{
 const done={...slope,done:true};
 const unlinked={...wage,workId:undefined,name:done.name};
 const p=profitFor([done,unlinked]);
 assert.equal(p.current,null);
 assert.equal(p.actualCost,null);
 assert.equal(p.forecast,920);
 assert.equal(p.earned,1000);
 assert.equal(profitFor([done,wage]).current,920);
});

test('ambiguous legacy crew cash is preserved, cannot be frozen or posted again, and blocks closing',()=>{
 const {guard,protect,migrate,review,view}=vm.runInNewContext([
  decimalMoney, section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function otSameData(', 'function otProtectPosted('),
  section('function otStatusIssues(', 'function otStatusIcon('),
  section('function otScopedEntries(', 'function otFilteredEntries('),
  section('function cashTotalsFor(', 'function orderProfitFor('),
  section('function orderProfitFor(', 'window.otWorkAnalytics ='),
  section('function otUnpaidOther(', 'function otJointAnalytics('),
  '({guard:otStatusGuard,protect:otProtectAmbiguousCrewPayments,migrate:migrateLegacyBrigadePayments,review:otCrewPaymentsForReview,view:otDebtView})'
 ].join('\n'),{OtOrderFinanceBreakdown:api,OtFullReviewImport:require('../full-review-import.js'),money:n=>String(n)+' ₽'});
 const name='Бригада: Учебная';
 const sale={...slope,qty:2,done:true};
 const first={...wage,qty:1,amount:200,brigadeId:'a',person:name};
 const second={...first,id:'wage-b',stageId:'other-stage',brigadeId:'b'};
 const pay={kind:'salaryPay',id:'legacy',orderId:'o',person:name,amount:400,paid:true,done:true};
 const income={kind:'payment',id:'income',orderId:'o',amount:sale.amount,paid:true,done:true};
 const rows=[sale,first,second,pay,income];
 const copy=structuredClone(rows);
 assert.equal(review(rows).length,1);
 const display=view(rows);
 assert.equal(display.obligations,null);
 assert.equal(display.salaryOwed,null);
 assert.equal(display.afterPayouts,null);
 assert.equal(display.review[0],pay);
 assert.deepEqual(JSON.parse(JSON.stringify(migrate(rows))),copy);
 assert.deepEqual(rows,copy);
 assert.doesNotThrow(()=>protect(rows,rows));
 assert.throws(()=>protect(rows,[...rows,{...pay,id:'repeat',amount:1}]),/одноимённым бригадам/);
 assert.throws(()=>protect(rows,[...rows,{...pay,id:'linked',stageWageIdV1:first.id,amount:1}]),/одноимённым бригадам/);
 const draft={...pay,id:'draft',paid:false,done:false};
 assert.doesNotThrow(()=>protect(rows,[...rows,draft]));
 assert.throws(()=>protect([...rows,draft],[...rows,{...draft,paid:true,done:true}]),/одноимённым бригадам/);
 const order={id:'o',status:'Исполнено'},closed={...order,status:'Закрыто',statusHistory:[
  {from:'Исполнено',to:'Закрыто',reason:'Сверка',date:'2026-12-16'}]};
 assert.throws(()=>guard({orders:[order],journal:rows},{orders:[closed],journal:rows}),/одноимённым бригадам/);
 const exact=[sale,first,second,income,{...pay,amount:200,stageWageIdV1:first.id},
  {...pay,id:'pay-b',amount:200,stageWageIdV1:second.id}];
 assert.equal(review(exact).length,0);
 assert.equal(view(exact).obligations,0);
 assert.equal(view(exact).salaryOwed,0);
 assert.doesNotThrow(()=>guard({orders:[order],journal:exact},{orders:[closed],journal:exact}));
 assert.equal(review([sale,first,{...second,orderId:'other'},pay]).length,0);
 assert.equal(review([sale,first,{...second,done:false},pay]).length,0);
 assert.equal(review([sale,first,second,{...pay,done:false,paid:false}]).length,0);
});

test('exact stage payments isolate same-named crews rather than settling another crew',()=>{
 const {balance,pay,review,debt,groups,protect}=vm.runInNewContext([
  decimalMoney, section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function brigadeCommonBalance(', 'function orderProfitFor('),
  section('function otStageBalance(', 'function otStageNumbers('),
  '({balance:otStageBalance,pay:otBuildStagePay,review:otCrewPaymentsForReview,debt:wageDebtFor,groups:brigadeMemberBalances,protect:otProtectAmbiguousCrewPayments})'
 ].join('\n'),{OtOrderFinanceBreakdown:api,window:{otAccountRegistry:{options:()=>[{id:'cash'}]}},money:n=>String(n)+' ₽'});
 const name='Бригада: Учебная', date='2026-12-16';
 const sale={...slope,qty:2,wageRecipient:name,brigadeId:'a',brigadeMembers:['А'],brigadeSplitMode:'equal'};
 const a={...wage,qty:1,amount:200,price:200,brigadeId:'a',brigadeMembers:['А'],person:name,date};
 const b={...a,id:'wage-b',stageId:'other-stage',brigadeId:'b',brigadeMembers:['Б'],brigadeSplitMode:'none'};
 const rows=[sale,a,b];
 const allocate=(w,amount,id,j=rows)=>pay(w,j,{amount,id,date,account:'cash'});
 const plain=x=>JSON.parse(JSON.stringify(x));
 const first=allocate(a,100,'pay-a');
 assert.deepEqual(plain(first.brigadeAllocation),{unallocated:0,members:[['А',10000]],advance:0});
 const withFirst=[...rows,first];
 assert.equal(balance(a,withFirst).available,10000);
 assert.equal(balance(b,withFirst).available,20000);
 const second=allocate(b,200,'pay-b',withFirst);
 assert.deepEqual(plain(second.brigadeAllocation),{unallocated:20000,members:[],advance:0});
 const doneB=[...withFirst,second];
 assert.equal(debt(doneB),100);
 assert.equal(balance(b,doneB).available,0);
 assert.equal(balance(a,doneB).available,10000);
 const final=allocate(a,100,'pay-final',doneB);
 const complete=[...doneB,final];
 assert.equal(debt(complete),0);
 assert.equal(review(complete).length,0);
 assert.equal(groups(complete).length,2);
 assert.throws(()=>allocate(a,1,'duplicate',complete),/превышает остаток/);
 const restored=plain(complete);
 assert.equal(debt(restored),0);
 assert.deepEqual(plain(complete),restored);
 // An old frozen wrong-bucket receipt remains a receipt, not authorisation to pay again.
 const wrong={...first,brigadeAllocation:{unallocated:10000,members:[],advance:0}};
 const old=[...rows,wrong], saved=plain(old);
 assert.equal(review(old).length,1);
 assert.equal(balance(a,old).available,0);
 assert.equal(balance(b,old).available,0);
 assert.throws(()=>protect(rows,old),/одноимённым бригадам/);
 assert.doesNotThrow(()=>protect(old,old));
 assert.deepEqual(plain(old),saved);
 const wrongMembers={...second,brigadeAllocation:{unallocated:0,members:[['А',20000]],advance:0}};
 assert.equal(review([...rows,wrongMembers]).length,1);
 assert.throws(()=>protect(rows,[...rows,wrongMembers]),/одноимённым бригадам/);
 // Reusing a name in a different order does not create an ambiguity.
 const foreign={...b,orderId:'elsewhere'};
 assert.equal(api.crewPaymentIdentity([sale,a,foreign]).conflict(a),false);
 assert.equal(review([sale,a,{...foreign},first]).length,0);
});

test('over-plan stages retain the contractual revenue cap but suppress profit and prevent completion',()=>{
 for(const done of [false,true]){
  const source={...slope,done};
  const rows=[source,{...wage,qty:12,amount:240}];
  const p=profitFor(rows),item=api.workProgress(rows).get(source);
  assert.equal(p.earned,1000);assert.equal(p.contract,1000);
  assert.equal(p.current,null);assert.equal(p.forecast,null);
  assert.equal(item.valid,false);assert.equal(item.complete,false);
  assert.equal(api.ledgerMetres(rows,true).slopes,10);
 }
});

test('candidate status and direct sale write both reject unreconciled stage history; reopening stays possible',()=>{
 const {guard,protect}=vm.runInNewContext([
  decimalMoney,section('const otCashKinds =','function otSameData('),
  section('function txSettled(', '\n'),
  section('function otSameData(', 'function otProtectPosted('),
  section('function otStatusIssues(', 'function otStatusIcon('),
  section('function otProtectStagedWages(', '// A released lock'),
  section('function otScopedEntries(', 'function otFilteredEntries('),
  section('function cashTotalsFor(', 'function otWagePaymentWarning('),
  section('function brigadeMemberBalances(', 'function freezeBrigadePayment('),
  section('function orderProfitFor(', 'window.otWorkAnalytics ='),
  section('function otUnpaidOther(', 'function otJointAnalytics('),
  '({guard:otStatusGuard,protect:otProtectStagedWages})',
 ].join('\n'),{OtOrderFinanceBreakdown:api,OtFullReviewImport:require('../full-review-import.js'),money:String});
 const order={id:'o',status:'В работе'},sale={...slope,done:true},first={...wage,qty:5,amount:0};
 const second={...first,id:'wage2',stageId:'s2'};
 const income={kind:'payment',id:'income',orderId:'o',amount:sale.amount,paid:true,done:true};
 const transition=(o,to)=>({...o,status:to,statusHistory:[{from:o.status,to,reason:'Сверка',date:'2026-03-08'}]});
 for(const damaged of [{...second,stageId:first.stageId},{...second,qty:6}]){
  const journal=[sale,first,damaged,income],snapshot=structuredClone(journal);
  const before={orders:[order],journal};
  const accepted=transition(order,'Исполнено');
  assert.throws(()=>guard(before,{...before,orders:[accepted]}),/Этапы требуют сверки/);
  assert.throws(()=>guard({...before,orders:[accepted]},{...before,orders:[transition(accepted,'Закрыто')]}),/Этапы требуют сверки/);
  const closed=transition(accepted,'Закрыто');
  assert.doesNotThrow(()=>guard({...before,orders:[closed]},{...before,orders:[transition(closed,'Исполнено')]}));
  assert.throws(()=>protect([{...sale,done:false},...journal.slice(1)],journal),/Этапы требуют сверки/);
  assert.deepEqual(journal,snapshot);
 }
 const journal=[sale,first,second,income],before={orders:[order],journal};
 assert.doesNotThrow(()=>guard(before,{...before,orders:[transition(order,'Исполнено')]}));
 assert.doesNotThrow(()=>protect([{...sale,done:false},...journal.slice(1)],journal));
});

test('project productivity suppresses profit for over-plan stages and recovers after reconciliation',()=>{
 const {productionKpi}=require('../work-analytics.js');
 const w=(id,qty)=>({id,orderId:'kpi',kind:'accrual',name:'Откосы',unit:'п/м',qty,price:100,amount:qty*100,done:false,date:'2026-03-01'});
 const stage=(id,workId,qty,date,brigade)=>({id,orderId:'kpi',kind:'salaryPlan',name:'Откосы',unit:'п/м',qty,price:10,amount:qty*10,done:true,workId,stageId:id,brigadeId:brigade,person:brigade,date});
 const first=w('first',10),second=w('second',20);
 const a=stage('a',first.id,15,'2026-03-01','Первая бригада CI'),b=stage('b',second.id,5,'2026-03-02','Вторая бригада CI');
 const input=[first,second,a,b],snapshot=JSON.stringify(input);
 const invalid=productionKpi(input,profitFor);
 assert.equal(invalid.profit,null);
 assert.equal(invalid.profitPerDay,null);
 assert.equal(invalid.coverage,false);
 assert.equal(invalid.days,1);
 assert.deepEqual(invalid.brigades.map(x=>x.name),['Вторая бригада CI']);
 assert.equal(JSON.stringify(input),snapshot);
 const corrected=productionKpi([first,second,{...a,qty:8,amount:80},b],profitFor);
 assert.equal(corrected.profit,1170);
 assert.equal(corrected.profitPerDay,585);
 assert.equal(corrected.coverage,true);
 assert.equal(corrected.days,2);
});
