const assert=require('node:assert/strict');
require('../order-finance-breakdown.js');
const calc=globalThis.OtOrderFinanceBreakdown.breakdown;
const rows=[
 {id:'income-s',centre:'slopes',kind:'revenue',amount:100000},
 {id:'income-w',centre:'sills',kind:'revenue',amount:30000},
 {id:'panel',centre:'slopes',kind:'cost',amount:20000},
 {id:'sill',centre:'sills',kind:'cost',amount:12000},
 {id:'transport',centre:'slopes',kind:'cost',amount:5000}
];
const result=calc(rows);
assert.deepEqual(result.slopes,{revenue:100000,cost:25000,profit:75000});
assert.deepEqual(result.sills,{revenue:30000,cost:12000,profit:18000});
assert.deepEqual(result.total,{revenue:130000,cost:37000,profit:93000});
assert.equal(calc([]).total.profit,0);
assert.deepEqual(rows[0],{id:'income-s',centre:'slopes',kind:'revenue',amount:100000});
for(const invalid of [
 [...rows,rows[0]],
 [{id:'x',centre:'shared',kind:'cost',amount:100}],
 [{id:'x',centre:'slopes',kind:'cost',amount:1.5}],
 [{id:'x',centre:'sills',kind:'cost',amount:-1}],
 [{id:'x',centre:'sills',kind:'payment',amount:1}],
 [{id:'x',centre:'sills',kind:'cost',amount:Number.MAX_SAFE_INTEGER},{id:'y',centre:'sills',kind:'cost',amount:1}]
])assert.throws(()=>calc(invalid));
console.log('Finance breakdown invariants passed');

// Only economic ledger rows are projected; cash settlement must not double-count.
const project=globalThis.OtOrderFinanceBreakdown.previewJournal;
const ledger=[
 {id:'a',kind:'accrual',financeCentre:'slopes',cents:10000},
 {id:'b',kind:'salaryPlan',financeCentre:'slopes',cents:3000},
 {id:'c',kind:'accrual',financeCentre:'sills',cents:7000},
 {id:'d',kind:'stockOut',financeCentre:'sills',cents:2000},
 {id:'paid',kind:'payment',cents:17000},
 {id:'wages',kind:'salaryPay',cents:3000},
 {id:'purchase',kind:'stockIn',cents:2000},
 {id:'unknown',kind:'expense',cents:500},
 {id:'discount',kind:'orderDiscount',financeCentre:'slopes',cents:1000}
];
const view=project(ledger,t=>t.cents);
assert.equal(view.complete,false);
assert.deepEqual(view.unclassified.map(t=>t.id),['unknown','discount']);
assert.deepEqual(view.classified.total,{revenue:17000,cost:5000,profit:12000});
assert.equal(project(ledger.slice(0,7),t=>t.cents).complete,true);
assert.throws(()=>project([{id:'bad',kind:'accrual',financeCentre:'slopes',cents:1.5}],t=>t.cents));
assert.deepEqual(ledger[0],{id:'a',kind:'accrual',financeCentre:'slopes',cents:10000});

// Unclassified economic rows must not hide duplicate or missing IDs.
assert.throws(()=>project([{id:'dup',kind:'expense'},{id:'dup',kind:'accrual',financeCentre:'slopes'}],()=>100));
assert.throws(()=>project([{kind:'expense'}],()=>100));
assert.throws(()=>project([{id:'dup',kind:'orderDiscount'},{id:'dup',kind:'expense'}],()=>100));

// Returns and unvalued actual stock must not produce a misleading complete forecast.
const stockReview=project([{id:'return',kind:'stockReturn',financeCentre:'slopes'},{id:'missing',kind:'stockOut',financeCentre:'sills',done:true}],()=>100);
assert.equal(stockReview.complete,false);
assert.deepEqual(stockReview.unclassified.map(t=>t.id),['return','missing']);
assert.equal(project([{id:'valued',kind:'stockOut',financeCentre:'sills',done:true,stockCost:100}],()=>100).complete,true);

const linked=[{id:'work',kind:'accrual',orderId:'o',financeCentre:'slopes',cents:10000},{id:'disc',kind:'orderDiscount',orderId:'o',workId:'work',cents:1600}];
assert.deepEqual(project(linked,t=>t.cents).classified.slopes,{revenue:8400,cost:0,profit:8400});
assert.equal(project(linked,t=>t.cents).complete,true);
assert.equal(project([linked[0],{...linked[1],financeCentre:'sills'}],t=>t.cents).complete,false);
assert.throws(()=>project([...linked,{...linked[1],id:'disc2',cents:9000}],t=>t.cents));
assert.equal(linked[0].cents,10000);

const returned=[{id:'out',kind:'stockOut',orderId:'o',financeCentre:'sills',done:true,stockCost:100,cents:10000},{id:'ret',kind:'stockReturn',orderId:'o',returnOf:'out',done:true,cents:-2500}];
assert.equal(project(returned,t=>t.cents).classified.sills.cost,7500);
assert.equal(project(returned,t=>t.cents).complete,true);
assert.equal(project([returned[0],{...returned[1],financeCentre:'slopes'}],t=>t.cents).complete,false);
assert.equal(project([returned[0],{...returned[1],done:false}],t=>t.cents).complete,false);
assert.throws(()=>project([...returned,{...returned[1],id:'ret2',cents:-8000}],t=>t.cents));
assert.throws(()=>project([returned[0],{...returned[1],cents:2500}],t=>t.cents));
assert.equal(returned[0].cents,10000);

// The production page must load the projection and reconcile it before displaying totals.
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
assert.ok(html.includes('<script src="order-finance-breakdown.js"></script>'));
assert.ok(html.includes('previewJournal(tx,otLineCents)'));
assert.ok(html.includes('Math.round(finalMargin*100)!==projection.classified.total.profit'));
assert.ok(html.includes('if(!projection.complete)'));

assert.ok(html.includes('id="az-finance-centre"'));
assert.ok(html.includes('savedTx.financeCentre=financeCentre;else delete savedTx.financeCentre'));
assert.ok(html.includes('financeCentre:savedTx.financeCentre,workId:savedTx.id'));

const inherited=[{id:'w',kind:'accrual',orderId:'o',financeCentre:'slopes',cents:10000},{id:'wage',kind:'salaryPlan',orderId:'o',workId:'w',cents:3000},{id:'mat',kind:'stockOut',orderId:'o',workId:'w',cents:2000}];
assert.deepEqual(project(inherited,t=>t.cents).classified.slopes,{revenue:10000,cost:5000,profit:5000});
assert.equal(project(inherited,t=>t.cents).complete,true);
assert.equal(project([inherited[0],{...inherited[1],orderId:'foreign'}],t=>t.cents).complete,false);
assert.equal(project([inherited[0],{...inherited[1],financeCentre:'sills'}],t=>t.cents).complete,false);
assert.equal(inherited[1].financeCentre,undefined);

// Cross-order and legacy links must remain unresolved without changing totals.
for(const orderId of ['foreign',undefined]){
 const d=project([linked[0],{...linked[1],orderId}],t=>t.cents);
 assert.equal(d.complete,false);
 assert.equal(d.classified.slopes.revenue,10000);
 assert.deepEqual(d.unclassified.map(t=>t.id),['disc']);
 const r=project([returned[0],{...returned[1],orderId}],t=>t.cents);
 assert.equal(r.complete,false);
 assert.equal(r.classified.sills.cost,10000);
 assert.deepEqual(r.unclassified.map(t=>t.id),['ret']);
}

// Detailed costs reconcile after returns; margin is weighted by net revenue.
const detailView=project([...linked,...returned,{id:'lab',kind:'salaryPlan',financeCentre:'slopes',cents:1000},{id:'extra',kind:'expense',financeCentre:'slopes',cents:200},{id:'tax',kind:'tax',financeCentre:'slopes',cents:300}],t=>t.cents);
assert.equal(detailView.complete,true);
assert.deepEqual(detailView.detail.total,{materials:7500,labour:1000,expenses:200,tax:300,transport:0,commission:0,marginPercent:-600/8400*100});
assert.equal(detailView.detail.sills.marginPercent,null);
assert.equal(detailView.detail.slopes.materials,0);
assert.equal(detailView.classified.total.cost,9000);

const split=project([{id:'r',kind:'accrual',financeCentre:'slopes',cents:10000},{id:'t',kind:'expense',article:'Транспорт',financeCentre:'slopes',cents:1000},{id:'c',kind:'expense',costType:'commission',financeCentre:'slopes',cents:1600}],t=>t.cents);
assert.equal(split.detail.slopes.transport,1000);
assert.equal(split.detail.slopes.commission,1600);
assert.equal(split.detail.slopes.expenses,0);
assert.equal(split.classified.total.cost,2600);
const pm=globalThis.OtOrderFinanceBreakdown.perMetre;
assert.deepEqual(pm(split,{slopes:2,sills:0}).slopes,{metres:2,revenue:5000,cost:1300,profit:3700,costWithoutCommission:500});
assert.equal(pm(split,{slopes:2,sills:0}).sills,null);
assert.equal(pm(split,{slopes:2}).total,null);
assert.equal(pm({...split,complete:false},{slopes:2,sills:0}),null);

const lm=globalThis.OtOrderFinanceBreakdown.ledgerMetres;
const metreRows=[{kind:'accrual',financeCentre:'slopes',qty:2,unit:'п/м',done:true},{kind:'accrual',financeCentre:'slopes',qty:3,unit:'п.м.',done:false},{kind:'salaryPlan',financeCentre:'slopes',qty:5,unit:'п/м'}];
assert.deepEqual(lm(metreRows),{slopes:5,sills:0});
assert.deepEqual(lm(metreRows,true),{slopes:2,sills:0});
for(const qty of [-1,undefined,null,'',Infinity])assert.equal(lm([{...metreRows[0],qty}]).slopes,null);
assert.equal(lm([{...metreRows[0],unit:'шт'}]).slopes,null);
assert.equal(pm(split,{slopes:2,sills:-1}).total,null);
assert.equal(pm(split,null),null);

const actual=globalThis.OtOrderFinanceBreakdown.actualJournal;
const actualRows=[{id:'a',orderId:'o',kind:'accrual',financeCentre:'slopes',cents:10000},{id:'b',orderId:'o',kind:'accrual',financeCentre:'sills',cents:5000},{id:'w',orderId:'o',kind:'salaryPlan',workId:'a',cents:1000}];
// Adapter contract: canonical engine supplies actual profit, not forecast.
const engine=rows=>({current:rows.reduce((n,t)=>n+(t.kind==='accrual'?t.cents/2:-t.cents),0)/100});
assert.deepEqual(actual(actualRows,engine),{slopes:4000,sills:2500,total:6500});
assert.equal(actual([...actualRows,{id:'x',orderId:'o',kind:'expense'}],engine),null);
assert.equal(actual(actualRows,()=>({current:null})),null);
assert.equal(actual(actualRows,()=>({current:1})),null);

// Exercise the real canonical engine extracted from the shipped page.
const pageActual=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const canonicalStart=pageActual.indexOf('function orderProfitFor(');
const canonicalEnd=pageActual.indexOf('window.otWorkAnalytics =',canonicalStart);
assert.ok(canonicalStart>=0 && canonicalEnd>canonicalStart,'canonical engine boundaries');
const canonicalSource=pageActual.slice(canonicalStart,canonicalEnd);
const canonical=new Function('txSettled','otTotalCents','otLineCents',canonicalSource+';return orderProfitFor;')(t=>t.done===true,rows=>rows.reduce((n,t)=>n+t.cents,0),t=>t.cents);
const stageRows=[{id:'wa',orderId:'o',kind:'accrual',financeCentre:'slopes',qty:10,cents:10000,done:false},{id:'wb',orderId:'o',kind:'accrual',financeCentre:'sills',qty:2,cents:5000,done:true},{id:'stage',orderId:'o',kind:'salaryPlan',workId:'wa',stageId:'s',qty:4,cents:1200,done:true},{id:'mat',orderId:'o',kind:'stockOut',financeCentre:'slopes',stockCost:800,cents:800,done:true},{id:'advance',orderId:'o',kind:'payment',cents:9000,done:true}];
assert.equal(canonical(stageRows).earned,90);
assert.equal(canonical(stageRows).current,70);
assert.deepEqual(actual(stageRows,canonical),{slopes:2000,sills:5000,total:7000});

 // DEV-003.1: actual shipped hierarchy and sill specification, no ledger mutation.
 {
 const fs=require('node:fs'),path=require('node:path');
 const page=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=page.indexOf('function otProjectHierarchy('),end=page.indexOf('function otJointQuoteOpen(',start);
 assert.ok(start>=0&&end>start);
 const spec=new Function(page.slice(start,end)+';return otProjectSillSpec;')();
 globalThis.OtOrderShared=new Function(require('node:fs').readFileSync(require('node:path').join(__dirname,'../order-planning-shared.js'),'utf8')+';return OtOrderShared;')();
 require('../order-planning.js');
 const validate=globalThis.OtOrderPlanning.validateSills;
 const sill={label:'A',material:'M',length:1000,depth:200,count:2};
 const orders=[{id:'grand',parent:'child',importedSillsV1:[sill]},{id:'root',parent:null,importedSillsV1:[sill]},{id:'child',parent:'root',importedSillsV1:[sill]},{id:'arch',parent:'root',archived:true,importedSillsV1:[sill]},{id:'other',parent:null,importedSillsV1:[sill]}];
 const before=JSON.stringify(orders),rows=spec(orders,'root',validate);
 assert.equal(rows.length,3);assert.equal(rows.reduce((n,s)=>n+s.length*s.count,0),6000);
 assert.equal(JSON.stringify(orders),before);
 }

 // Exercise the real preview, reconciliation and hierarchy together.
 {
 const page=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const planning=globalThis.OtOrderPlanning;
 const start=page.indexOf('function otReconcileImportedPaidWorks('),end=page.indexOf('function otMergeChatOrders(',start);
 assert.ok(start>=0&&end>start);
 const reconcile=new Function(page.slice(start,end)+';return otReconcileImportedPaidWorks;')();
 const paid={id:'historic-1',name:'Монтаж',quantity:2,unit:'п.м.',amount:600};
 const raw={version:1,data:[{name:'Synthetic regression',w:[[1000,1000,200,1]],cost:[],simple:[['Работы','п.м.',2,1000]],extended:[],mode:'Простое',fee:0,vat:0,paid:0,format:2000,sills:[['Room','PVC',1200,250,2]],paidWorks:[paid]}],cat:[]};
 const imported=planning.previewChatOrders(raw).orders[0];
 assert.equal(imported.sills[0].length,1200);
 const saved=reconcile(undefined,imported.paidWorks);
 assert.deepEqual(reconcile(saved,imported.paidWorks),saved);
 assert.deepEqual(reconcile(saved,[]),saved);
 assert.throws(()=>reconcile(saved,[{...paid,amount:601}]));
 assert.throws(()=>planning.validatePaidWorks([paid,paid]));
 assert.throws(()=>planning.validateSills([['Room','PVC',1200,250,1.5]]));
 const normalized=planning.validateSills([['Room','PVC',1200,250,2]]);
 assert.deepEqual(planning.validateNormalizedSills(normalized),normalized);
 assert.throws(()=>planning.validateNormalizedSills([{...normalized[0],count:1.5}]));
 assert.throws(()=>planning.validateNormalizedSills([{...normalized[0],length:'1200'}]));
 assert.throws(()=>planning.validateNormalizedSills([{...normalized[0],extra:true}]));
 assert.throws(()=>planning.validateSills(normalized));
 assert.deepEqual(globalThis.OtOrderFinanceBreakdown.historicalPaidWorks(saved),{count:1,cents:60000,requiresReconciliation:true});
 }

 // Exercise the actual persistence boundary, with an isolated synthetic database.
 {
 const page=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const start=page.indexOf('function otReconcileImportedPaidWorks('),end=page.indexOf('const otReleaseOrders3129=',start);
 assert.ok(start>=0&&end>start);
 const planning=globalThis.OtOrderPlanning;
 let database={orders:[],journal:[]},writes=0,fail=false,seq=0;
 // The extracted production functions share a lexical database binding.
 const factory=new Function('initial','window','crypto','otWindowSpec','otSameData','commitDatabase','renderOrders','confirm','let database=initial;'+page.slice(start,end)+';return {merge:otMergeChatOrders,get:()=>database};');
 const api=factory(database,{OtOrderPlanning:planning,OtMeasurementModel:{simpleParts:()=>[{},{},{}]}},{randomUUID:()=>String(++seq)},()=>{},(a,b)=>JSON.stringify(a)===JSON.stringify(b),()=>{if(fail)throw Error('storage failure');writes++;},()=>{},()=>true);
 const paid={id:'historic-1',name:'Монтаж',quantity:2,unit:'п.м.',amount:600};
 const raw={version:1,data:[{name:'Synthetic persistence',w:[[1000,1000,200,1]],cost:[],simple:[['Работы','п.м.',2,1000]],extended:[],mode:'Простое',fee:0,vat:0,paid:0,format:2000,sills:[['Room','PVC',1200,250,2]],paidWorks:[paid]}],cat:[]};
 const batch=planning.previewChatOrders(raw);
 fail=true;assert.throws(()=>api.merge(batch,true,false),/storage failure/);assert.equal(api.get(),database);assert.equal(writes,0);
 fail=false;assert.ok(api.merge(batch,true,false));assert.equal(writes,1);
 const saved=api.get();assert.deepEqual(saved.orders[0].importedSillsV1,batch.orders[0].sills);assert.notEqual(saved.orders[0].importedSillsV1,batch.orders[0].sills);assert.notEqual(saved.orders[0].importedSillsV1[0],batch.orders[0].sills[0]);assert.deepEqual(saved.orders[0].importedPaidWorksV1,[paid]);assert.deepEqual(saved.journal,[]);
 assert.throws(()=>api.merge(batch,true,true));assert.equal(api.merge(batch,true,false),null);assert.equal(writes,1);
 const changed=planning.previewChatOrders({...raw,data:[{...raw.data[0],paidWorks:[{...paid,amount:601}]}]});
 assert.throws(()=>api.merge(changed,true,false));assert.equal(api.get(),saved);assert.equal(writes,1);
 // Reject malformed normalized data before any persistent mutation.
 for(const sill of [{...batch.orders[0].sills[0],count:0},{...batch.orders[0].sills[0],depth:Infinity},{...batch.orders[0].sills[0],extra:true}]){
  const invalid={...batch,orders:[{...batch.orders[0],name:'Invalid synthetic order',sills:[sill]}]};
  assert.throws(()=>api.merge(invalid,true,false));assert.equal(api.get(),saved);assert.equal(writes,1);
 }
 assert.deepEqual(saved.journal,[]);
 assert.deepEqual(globalThis.OtOrderFinanceBreakdown.historicalPaidWorks(saved.orders[0].importedPaidWorksV1),{count:1,cents:60000,requiresReconciliation:true});
 }

// DEV-004: reconcile separate imported estimates with their combined commercial offer.
{
 const planning=globalThis.OtOrderPlanning;
 const make=(id,name,price,cost)=>({id,name,quoteVersionsV1:[{...planning.quote([[name,'п.м.',2,price]],{project:name,version:1,mode:'simple',vat:0}),fee:16}],importedCostsV1:[['Материал','шт.',1,cost]],importedTermsV1:{fee:16,vat:0}});
 const slopes=make('synthetic-slopes','Откосы',1000,700),sills=make('synthetic-sills','Подоконники',500,400);
 const before=JSON.stringify([slopes,sills]);
 const a=planning.importedOrderFinance(slopes),b=planning.importedOrderFinance(sills);
 const combined=planning.jointQuote([slopes,sills],{project:'Synthetic combined',version:1});
 assert.equal(combined.total,3000);
 assert.equal(a.cost+b.cost,1100);
 assert.equal(a.fee+b.fee,480);
 assert.equal(a.profit+b.profit,1420);
 assert.equal(combined.total,a.revenue+b.revenue);
 assert.equal(JSON.stringify([slopes,sills]),before);
 assert.throws(()=>planning.jointQuote([slopes,slopes],{project:'Duplicate',version:1}));
}

// Quote, estimates and the actual journal remain separate inputs.
{
 const model=globalThis.OtOrderPlanning;
 const createOffer=(id,rows,centres,vat=0,fee=16)=>({id,centres,offer:{
  ...model.quote(rows,{mode:'extended',version:1,vat}),fee,
 }});
 const costs=[
  {id:'panel',name:'Панели',category:'materials',centre:'slopes',amount:40000},
  {id:'sill',name:'Подоконники',category:'materials',centre:'sills',amount:20000},
  {id:'labour',name:'Монтаж',category:'labour',centre:'slopes',amount:15000},
  {id:'shared-materials',name:'Общие расходники',category:'materials',centre:'common',amount:15001},
  {id:'shared-delivery',name:'Доставка',category:'transport',centre:'common',amount:15001},
  {id:'extra',name:'Доплата',category:'extras',centre:'sills',amount:4998},
 ];
 const inputs={offers:[
  createOffer('s',[['Откосы','п.м.',2,1000]],['slopes']),
  createOffer('w',[['Подоконники','п.м.',1,1000]],['sills']),
 ],costs,expectedRevenue:300000,expectedCost:110000,metres:{slopes:2,sills:1},allocation:'meters'};
 const before=JSON.stringify(inputs);
 const report=model.productionFinance(inputs);
 assert.deepEqual(report.total,{materials:75001,labour:15000,transport:15001,extras:4998,unclassifiedCost:0,
  revenue:300000,fee:48000,vat:0,cost:110000,fullCost:158000,profitBeforeTax:142000,profit:142000,margin:47.333333333333336});
 assert.equal(report.slopes.transport,10001);
 assert.equal(report.sills.transport,5000);
 assert.equal(report.slopes.materials,50001);
 assert.equal(report.sills.materials,25000);
 assert.equal(report.slopes.profit+report.sills.profit,report.total.profit);
 assert.equal(report.perMetre.slopes.costWithoutCommission,37501);
 assert.equal(report.perMetre.total.revenue,100000);
 assert.equal(JSON.stringify(inputs),before);
 assert.deepEqual(model.productionFinance(inputs),report);
 const pending=model.productionFinance({...inputs,allocation:'none'});
 assert.equal(pending.splitComplete,false);
 assert.equal(pending.unassigned.cost,30002);
 assert.equal(pending.total.cost,110000);
 assert.equal(pending.perMetre.slopes,null);
 assert.equal(model.productionFinance({...inputs,metres:{slopes:0,sills:1}}).perMetre.slopes,null);
 assert.equal(model.productionFinance({...inputs,allocation:'equal',metres:{slopes:2}}).perMetre.total,null);
 assert.throws(()=>model.productionFinance({...inputs,metres:{slopes:0,sills:0}}),/Нет базы/);
 assert.throws(()=>model.productionFinance({...inputs,metres:{slopes:-1,sills:1}}),/погонные метры/);
 assert.throws(()=>model.productionFinance({...inputs,costs:[...costs,costs[0]]}),/Повтор/);
 assert.throws(()=>model.productionFinance({...inputs,costs:[{...costs[0],amount:-1}]}),/Некорректная сумма/);
 assert.throws(()=>model.productionFinance({...inputs,offers:[inputs.offers[0],inputs.offers[0]]}),/Повтор/);
 assert.throws(()=>model.productionFinance({...inputs,expectedCost:110001}),/Итоги не совпадают/);
 assert.throws(()=>model.productionFinance({...inputs,expectedRevenue:300001}),/Итоги не совпадают/);

 const planRows=[
  {name:'Материалы',category:'Материалы',unit:'шт.',qty:3,price:200,amount:60000},
  {name:'Доставка',category:'Прочие расходы',unit:'услуга',qty:1,price:500,amount:50000},
 ];
 const purchase=model.productionCostSource({plan:{total:110000,costs:planRows}});
 assert.deepEqual(purchase.rows.map(row=>[row.category,row.amount]),[['materials',60000],['transport',50000]]);
 assert.throws(()=>model.productionCostSource({plan:{total:60001,costs:[{...planRows[0],amount:60001}]}}),/Смета не совпадает/);

 // The confirmed net prices already contain the commercial discount. A tax is not a second commission.
 const discounted=createOffer('discount',[['Откосы','п.м.',1,0.03],['Подоконники','п.м.',1,0.02]],
  ['slopes','sills'],20,16);
 const tiny=model.productionFinance({offers:[discounted],costs:[],expectedRevenue:5,expectedCost:0});
 assert.deepEqual([tiny.total.revenue,tiny.total.fee,tiny.total.vat,tiny.total.profit],[5,1,1,3]);
 assert.equal(tiny.slopes.vat+tiny.sills.vat,1);
 assert.equal(tiny.slopes.fee+tiny.sills.fee,1);
}
