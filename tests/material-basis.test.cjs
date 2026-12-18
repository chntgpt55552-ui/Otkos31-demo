const test=require('node:test');
const assert=require('node:assert/strict');
require('node:vm').runInThisContext(require('node:fs').readFileSync(require.resolve('../order-planning-shared.js'),'utf8'));
for(const name of ['order-planning','order-finance-breakdown','estimate-pricing','cutting-stock','material-usage-plan','constructor-journal'])
 require('../'+name+'.js');
const {build,progress,forecast,expenseFacts,expenseReview}=globalThis.OtConstructorJournal;
const {issueBalances,propose}=globalThis.OtMaterialUsagePlan;
const foam={id:'f',name:'Пена',unit:'баллон',alt:'мл',factor:500};
const raw={orderId:'a',kind:'stockOut',materialId:foam.id,name:foam.name,qty:.5,unit:foam.unit,done:true,id:'i'};
const plan={...raw,kind:'materialPlan',done:false,qty:2,id:'p',workId:'w'};
const work={kind:'accrual',id:'w',orderId:'a',qty:10};
function bundle(m=foam){
 const order={id:'a',status:'В работе',name:'Учебный',quoteDraftsV1:{mode:'simple',simple:[['Откосы','п/м',10,200]],vat:0},
  importedCostsV1:[['Пена','баллон',1,100],['Пена','мл',500,.2]]};
 return {db:{orders:[order],journal:[]},order,cost:globalThis.OtOrderPlanning.productionCostSource({order}),date:'2026-01-03',catalog:[m]};
}
test('Смешанная смета сохраняет стоимость, прогресс и возвраты сверяются по исходной упаковке',()=>{
 const args=bundle({...foam}),{needs,journal,works}=build(args);
 assert.deepEqual(needs.map(t=>[t.materialId,t.unit,t.qty,t.price,t.amount]),[['f','баллон',1,100,100],['f','мл',500,.2,100]]);
 assert.equal(needs[1].materialFactor,500);
 assert.equal(needs[1].materialBaseUnit,'баллон');
 args.db.journal=journal;
 assert.equal(build(args),null);
 const actual={...raw,unit:'мл',qty:750,materialFactor:500,materialBaseUnit:'баллон'};
 const back={...actual,id:'r',kind:'stockReturn',returnOf:actual.id,qty:250};
 const db=[...journal,actual,back],before=structuredClone(db);
 args.catalog[0].factor=1000;
 const states=progress(db);
 assert.deepEqual(needs.map(t=>states.get(t).qty),[1,0]);
 assert.deepEqual(expenseFacts(db,'a').rows,[{name:foam.name,unit:'баллон',linked:true,planned:2,actual:1,returned:.5}]);
 assert.equal(forecast(db,{planned:200000,salaryAll:0,stockUsed:12500,stockExpected:0,extraAll:0,taxAll:0}),177500);
 const specification=needs.map(t=>({...t,workId:works[0].id}));
 const suggest=quantity=>propose({work:works[0],specification,quantity,completed:0,actual:db});
 assert.deepEqual(suggest(5),[]);
 assert.deepEqual(suggest(10),[{unit:foam.unit,materialId:foam.id,qty:1,prepared:false}]);
 assert.deepEqual(db,before);
 assert.equal(expenseReview([...db,{...raw,id:'j',qty:1}],'a'),null);
});
test('Справочник с несколькими единицами использует только однозначную связь по товару и единице',()=>{
 const item={id:'f',name:'Пена',unit:'баллон',units:[{name:'баллон',factor:1},{name:'мл',factor:500}]};
 assert.equal(build(bundle(item)).needs[1].materialFactor,500);
 for(const factor of [0,null,-1,Infinity])assert.equal(build(bundle({...foam,factor})).needs[1].materialId,undefined);
 const x=bundle();
 x.cost.rows[1].materialId='old';
 assert.equal(build(x).needs[1].materialId,undefined);
 x.cost.rows[1].materialId='f';
 x.cost.rows[1].direct=true;
 assert.equal(build(x).needs[1].direct,true);
 x.catalog.push({...foam,id:'another'});
 assert.equal(build(x).needs[0].materialId,undefined);
});
test('Повторяющиеся строки дополняют потребность, повторный источник и чужие работы не удваивают её',()=>{
 const specification=[plan,{...plan,id:'p2',qty:1},{...plan,kind:'stockOut',id:'p3',origin:'Спецификация',qty:3}];
 const suggest=actual=>propose({work,quantity:10,completed:0,specification,actual:[work,...actual]});
 assert.equal(suggest([raw,{...raw,id:'other',orderId:'b'}])[0].qty,2.5);
 assert.equal(suggest([{...raw,workId:'another'}])[0].qty,3);
 assert.throws(()=>suggest([raw,{...work,id:'other'}]),/вручную/);
 assert.throws(()=>suggest([{...raw,materialFactor:0,materialBaseUnit:'баллон'}]),/единицу/);
});
test('Дробный возврат и разовый дают одинаковый нулевой расход, настоящий остаток не теряется',()=>{
 const rows=(...parts)=>[plan,raw,...parts.map((qty,i)=>({...raw,id:'r'+i,kind:'stockReturn',returnOf:raw.id,qty}))];
 for(const entries of [rows(.5),rows(.3,.15,.05),rows(.2,.1,.2).reverse()]){
  assert.deepEqual(issueBalances(entries).get(raw),{net:0,returned:.5});
  assert.equal(expenseReview(entries,'a').zero,true);
  assert.equal(progress(entries).get(plan).qty,0);
 }
 assert.equal(expenseFacts(rows(.49999999),'a').zero,false);
 assert.match(issueBalances(rows(.50000001)).get(raw).error,/возврата/);
});
