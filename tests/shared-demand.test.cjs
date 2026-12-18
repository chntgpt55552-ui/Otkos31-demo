'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {runInNewContext}=require('node:vm');
const source=file=>fs.readFileSync(file,'utf8');
const html=source('index.html');
function extract(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i+1);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j);
}
const app={structuredClone};
app.window=app;
runInNewContext([
 source('decimal-money.js'),source('cutting-stock.js'),source('r05-materials.js'),
 extract('const otCashKinds =','function txStatusText'),
 extract('const otHasId =','const otSlopeRateKinds'),
 extract('function otLineCents(','function otTotalCents('),
 extract('function units(m){','function fromDirectories(d)'),
 extract('function otPostedStock(','function otStockBrigades('),
 extract('function otStockMaterial(','function otMakeStockReturn(')
].join('\n'),app);
const foam={id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500};
const board={id:'board',name:'Подоконник ПВХ',unit:'м'};
const items=[foam,board];
app.otMaterialCore={units:app.units,convert:app.convert,read:()=>({items})};
app.otStockOrderInfo=id=>({id,status:id==='end'?'Исполнено':id==='closed'?'Закрыто':'В работе',archived:id==='archive'});
const plan=(orderId,qty,m=foam,fields={})=>({id:'plan'+orderId,kind:'materialPlan',orderId,
 materialId:m.id,name:m.name,qty,unit:m.unit,done:false,...fields});
const purchase=(id,qty,m=foam,fields={})=>({id,kind:'purchase',qty,unit:m.unit,name:m.name,
 materialId:m.id,date:'2026-01-01',price:100,amount:qty*100,stockReceived:false,done:false,paid:false,...fields});
function check(journal,m=foam){
 const before=structuredClone(journal);
 app.otStockJournal=()=>journal;
 const {rows,issues}=app.otPurchaseNeeds(journal,items);
 assert.equal(issues.length,0,issues.join('; '));
 const row=rows.find(r=>r.id===m.id);
 const lookup=(id,qty)=>app.OtR05Materials.snapshot({id}).lookup({materialId:m.id,name:m.name,unit:m.unit,qty});
 assert.deepEqual(journal,before);
 return {row,lookup};
}
test('Shared shortage applies company stock and a common delivery only once, including excess over one order',()=>{
 const plans=[plan('a',3),plan('b',3),plan('closed',50),plan('end',5),plan('archive',10),
  plan('c',9,foam,{materialId:null}),plan('d',10,foam,{customerOwned:true})];
 for(const owner of [undefined,'a','b']){
  const {row,lookup}=check([...plans,purchase('pending',4,foam,{procurementOrderIdV1:owner}),
   purchase('onhand',1,foam,{stockReceived:true})]);
  assert.equal(row.demand,6);assert.equal(row.available,1);assert.equal(row.incoming,4);assert.equal(row.deficit,1);
  assert.equal(lookup('a',3).deficit+lookup('b',3).deficit,1);
  assert.equal(lookup(owner??'a',3).deficit,0);
 }
});
test('Frozen units, split plan, legacy specification and net issues agree after return and damage',()=>{
 const data=[plan('a',1),plan('a',1000,foam,{id:'ml',unit:'мл',materialBaseUnit:foam.unit,materialFactor:1000}),
  plan('a',2,foam,{id:'spec',kind:'stockOut',origin:'Спецификация'}),plan('b',2),
  purchase('initial',3,foam,{stockReceived:true})];
 const use={...plan('a',1),id:'issue',kind:'stockOut',date:'2026-01-02',done:true,stockCost:100,amount:100};
 const damage={...use,id:'loss',materialAction:'damage'};
 const back={...use,id:'back',kind:'stockReturn',date:'2026-01-03',qty:.5,amount:-50,returnOf:'issue',comment:'Возврат'};
 for(const [entries,demand,available,deficit] of [[[],4,3,1],[[use],3,2,1],[[use,damage],3,1,2],[[use,damage,back],3.5,1.5,2]]){
  const {row,lookup}=check([...data,...entries]);
  assert.equal(row.demand,demand);assert.equal(row.available,available);assert.equal(row.deficit,deficit);
  assert.equal(lookup('a',2).deficit+lookup('b',2).deficit,deficit);
 }
});
test('Direct materials show only usable quantities for each order even with excess elsewhere',()=>{
 const {row,lookup}=check([plan('a',2,board),plan('b',2,board),
  purchase('a',4,board,{procurementOrderIdV1:'a',stockReceived:true}),
  purchase('common',10,board,{stockReceived:true}),
  purchase('unrelated',8,board,{procurementOrderIdV1:'z'}),
  purchase('own',1,board,{procurementOrderIdV1:'b'})],board);
 assert.equal(row.direct,true);assert.equal(row.demand,4);assert.equal(row.available,2);
 assert.equal(row.incoming,1);assert.equal(row.deficit,1);
 assert.equal(row.shortages.length,1);assert.equal(row.shortages[0].orderId,'b');
 assert.equal(lookup('a',2).deficit,0);assert.equal(lookup('b',2).deficit,1);
});
test('A direct source stays attached to its exact order after renaming, even for an unmarked UI row',()=>{
 for(const marker of [{direct:true},{usageRole:'lamination'},{orderStockCostV1:true}]){
  const {row,lookup}=check([plan('a',2),plan('b',2),
   purchase('own',4,foam,{...marker,procurementOrderIdV1:'a',stockReceived:true})]);
  assert.equal(row.direct,true);assert.equal(row.deficit,2);
  assert.equal(lookup('a',2).price,100);assert.equal(lookup('a',2).deficit,0);
  assert.equal(lookup('b',2).price,null);assert.equal(lookup('b',2).deficit,2);
 }
});
