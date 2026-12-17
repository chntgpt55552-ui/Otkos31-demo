const test=require('node:test');
const assert=require('node:assert/strict');
require('node:vm').runInThisContext(require('node:fs').readFileSync(require.resolve('../order-planning-shared.js'),'utf8'));
require('../order-planning.js');
require('../order-finance-breakdown.js');
require('../estimate-pricing.js');
require('../constructor-journal.js');
const {build,progress}=globalThis.OtConstructorJournal;
const model=globalThis.OtOrderPlanning;
const date='2026-01-03';
const bundle=(sale=[['Белые откосы','п/м',10,1000]],costs=[['Монтаж','п.м.',10,300],['Пена','баллон',2,500]])=>{
 const order={id:'a',status:'В работе',name:'A',quoteDraftsV1:{mode:'simple',simple:sale,vat:0},importedCostsV1:costs};
 return {db:{orders:[order],journal:[]},order,cost:model.productionCostSource({order}),date,catalog:[{id:'m',name:'Пена',unit:'баллон'}]};
};
test('Constructor: order plan is atomic, exact and repeatable and does not affect a real advance',()=>{
 const x=bundle();
 const payment={kind:'payment',id:'1',orderId:'a',amount:1500,done:true,paid:true};
 x.db.journal.push(payment);
 const {journal,works,budgets,needs}=build(x);
 assert.deepEqual(x.db.journal,[payment]);
 assert.equal(journal[0],payment);
 assert.deepEqual(journal.map(t=>t.kind),['payment','accrual','salaryPlan','materialPlan']);
 assert.equal(works[0].amount,10000);
 assert.equal(works[0].financeCentre,'slopes');
 assert.equal(budgets[0].amount,3000);
 assert.equal(globalThis.OtOrderFinanceBreakdown.stageWageBudget(journal,works[0]),budgets[0]);
 assert.equal(needs[0].materialId,'m');
 assert.ok(journal.slice(1).every(t=>!t.done&&!t.paid));
 x.db.journal=journal;
 assert.equal(build(x),null);
 x.order.quoteDraftsV1.simple[0][3]=1050;
 const changed=build(x);
 assert.equal(changed.works[0].id,works[0].id);
 assert.equal(changed.journal.length,4);
 assert.equal(changed.works[0].amount,10500);
 assert.equal(works[0].amount,10000);
 x.db.journal.push({id:'s',kind:'salaryPlan',qty:3,done:true,orderId:'a',workId:works[0].id,stageId:'s1'});
 assert.throws(()=>build(x),/подтверждённое исполнение/);
});
test('Constructor: group labour by scope only when both the units and exact amount agree',()=>{
 const x=bundle([['Белые откосы','п/м',6,1000],['Ламинированные откосы','п/м',4,1500],['Подоконники','п.м.',3,800]]);
 const {works,budgets}=build(x);
 assert.deepEqual(works.map(t=>t.financeCentre),['slopes','slopes','sills']);
 assert.deepEqual(budgets.map(t=>t.amount),[1800,1200]);
 x.order.importedCostsV1[0][2]=7;
 x.cost=model.productionCostSource({order:x.order});
 assert.equal(build(x).budgets.length,0);
});
test('Constructor: only actual consumption with the correct stock ID and owner reduces remaining needs',()=>{
 const {journal,needs}=build(bundle());
 const t={id:'issue',kind:'stockOut',orderId:'a',materialId:'m',unit:'баллон',done:true,qty:2};
 const rows=[...journal,{...t,id:'other',orderId:'b'},{...t,id:'pending',done:false}];
 assert.equal(progress(rows).get(needs[0]).qty,0);
 rows.push(t);
 assert.equal(progress(rows).get(needs[0]).complete,true);
 rows.push({...t,id:'return',qty:1,kind:'stockReturn',returnOf:t.id});
 assert.equal(progress(rows).get(needs[0]).qty,1);
});
test('Constructor: protect a saved offer, history, existing manual sales and a project with overlapping scope',()=>{
 const x=bundle(),q=model.quote([['Откосы','п/м',10,2000]],{mode:'simple',version:2,vat:0});
 x.order.quoteVersionsV1=[q];
 assert.equal(build(x).total,20000);
 x.db.orders.push({id:'sub',parent:'a'});
 x.db.journal.push({kind:'accrual',id:'x',orderId:'sub',amount:1});
 assert.throws(()=>build(x),/уже учтены/);
 x.db.journal[0].orderId='a';
 assert.equal(build(x),null);
 x.db.journal=[];
 q.total=12;
 assert.throws(()=>build(x),/расходится/);
 q.total=20000;x.order.archived=true;
 assert.throws(()=>build(x),/недоступен/);
});
test('Constructor: a bundled extended offer books the package once, a standalone material is never assigned to a crew',()=>{
 const x=bundle();
 const rows=[['Откосы','п/м',10,800],['Пена','баллон',2,500]];
 const q=model.quote(rows,{mode:'extended',version:1,vat:0});
 x.order.quoteVersionsV1=[q];
 assert.throws(()=>build(x),/комплексы/);
 q.customerFormV1=rows.map(([name,unit],i)=>({name,unit,role:i?'slopes':'slopes:metres'}));
 const y=build(x);
 assert.equal(y.works.length,1);assert.equal(y.works[0].amount,9000);
 assert.equal(y.needs[0].qty,2);
});
test('Constructor: exact order forecast replaces an executed share of the plan once, including fee and VAT',()=>{
 const x=bundle();
 x.order.quoteDraftsV1.fee=10;x.order.quoteDraftsV1.vat=20;
 const {journal,works,budgets}=build(x);
 const model=globalThis.OtConstructorJournal;
 const scenario={planned:1000000,salaryAll:300000,stockUsed:0,stockExpected:0,extraAll:0,taxAll:0};
 assert.equal(model.forecast(journal,scenario),333333);
 const actual={id:'a1',kind:'stockOut',orderId:'a',materialId:'m',unit:'баллон',qty:1,amount:550,done:true};
 const wage={id:'a2',kind:'salaryPlan',orderId:'a',workId:works[0].id,qty:4,stageWageBudgetId:budgets[0].id,amount:1600,stageId:'s1',done:true};
 assert.equal(model.forecast([...journal,actual,wage],{...scenario,stockUsed:55000,salaryAll:340000}),288333);
 assert.equal(model.forecast([...journal,{...actual,materialId:'unknown'}],{...scenario,stockUsed:55000}),null);
});
test('Constructor: adding an unstarted item preserves the original identities, and does not inherit unrelated classifications',()=>{
 const x=bundle(),plan=build(x);
 x.db.journal=plan.journal;
 x.order.quoteDraftsV1.simple.unshift(['Подоконники','п/м',3,300]);
 const next=build(x);
 assert.equal(next.works[1].id,plan.works[0].id);
 assert.equal(new Set(next.journal.map(t=>t.id)).size,next.journal.length);
 assert.equal(next.journal.filter(t=>t.kind==='salaryPlan').length,1);
 x.db.journal=next.journal;assert.equal(build(x),null);
 x.order.quoteDraftsV1.customerFormV1=[{role:'slopes'}];
 x.order.quoteDraftsV1.categories={simple:['material','work']};
 assert.throws(()=>build(x),/комплексы/);
});
test('Constructor: legacy prices keep the exact discount and inconsistent totals are rejected',()=>{
 globalThis.OtEstimatePricing=require('../estimate-pricing.js');
 const x=bundle();
 x.legacy=globalThis.OtEstimatePricing.commercialOffer(120003,201,[{name:'Белые откосы',unit:'п/м',quantity:1.75,weight:2},{name:'Ламинированные откосы',unit:'п/м',quantity:3.3,weight:3}]);
 const y=build(x);
 assert.equal(y.total,1198.02);
 assert.equal(y.works.reduce((s,t)=>s+Math.round(t.amount*100),0),119802);
 x.legacy.total=1;assert.throws(()=>build(x),/итог/);
});

test('Material reconciliation follows confirmed issues and returns, separates orders and detects overrun and unplanned consumption',()=>{
 require('../material-usage-plan.js');
 const {expenseFacts,expenseReview}=globalThis.OtConstructorJournal;
 const plan={id:'p',orderId:'a',kind:'materialPlan',materialId:'m',name:'Материал',qty:2,unit:'шт.',amount:200};
 const issue={...plan,id:'i',kind:'stockOut',qty:3,done:true,amount:300};
 const outside={...issue,id:'outside',orderId:'b',qty:70};
 const returned={...issue,id:'return',kind:'stockReturn',qty:1,returnOf:'i',amount:-100};
 const extra={...issue,id:'extra',materialId:'x',name:'Материал вне плана',qty:1,amount:100};
 const sameName={...plan,id:'p2',materialId:'y',qty:1};
 const journal=[plan,issue,outside];
 const copy=structuredClone(journal);
 assert.deepEqual(expenseFacts(journal,'a').rows,[{name:plan.name,unit:plan.unit,linked:true,planned:2,actual:3,returned:0}]);
 assert.ok(expenseReview(journal,'a'));
 assert.deepEqual(journal,copy);
 assert.equal(expenseReview([...journal,returned],'a'),null);
 assert.equal(expenseFacts([...journal,returned],'a').rows[0].returned,1);
 assert.ok(expenseReview([...journal,returned,extra],'a'));
 assert.ok(expenseReview([...journal,returned,sameName],'a'));
 assert.equal(expenseFacts([issue],'a'),null);
});

test('R06 reconfirm after partial execution is a no-op; a changed confirmed position requires adjustment',()=>{
 const x=bundle();
 const {journal,works,budgets}=build(x);
 const stage={id:'stage-partial',kind:'salaryPlan',workId:works[0].id,orderId:'a',stageId:'period-1',
  qty:4,unit:'п/м',amount:1200,done:true,paid:false,stageWageBudgetId:budgets[0].id};
 const issued={id:'issue-partial',kind:'stockOut',orderId:'a',workId:works[0].id,stageId:stage.stageId,
  materialId:'m',unit:'баллон',qty:1,amount:500,done:true};
 x.db.journal=[...journal,stage,issued];
 const before=structuredClone(x.db.journal);
 assert.equal(build(x),null);
 assert.deepEqual(x.db.journal,before);
 x.order.quoteDraftsV1.simple[0][3]=1300;
 assert.throws(()=>build(x),/подтверждённое исполнение/);
 assert.deepEqual(x.db.journal,before);
 assert.equal(new Set(x.db.journal.map(t=>t.id)).size,x.db.journal.length);
});
