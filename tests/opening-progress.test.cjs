const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning.js');
require('../order-finance-breakdown.js');
require('../constructor-journal.js');
const {simpleParts}=require('../measure-model.js');
const catalog=require('../project-window-types.js');
const kit=require('../opening-kit.js');
const {read,select,validate}=globalThis.OtOpeningProgress;
const row=(id,count,width=2500)=>({id,name:'Окно '+id,mode:'simple',geometry:'rectangle',
 count,parts:simpleParts(width,1500,350)});
const sale=(id,name,qty)=>({id,orderId:'a',kind:'accrual',name,unit:'п/м',qty,price:800,done:false});
function fixture(count=100){
 const order={id:'a',name:'Этаж',status:'В работе',windowTypes:[row('x',count)]};
 const work=sale('w','Откосы под ключ',5.5*count);
 const db={orders:[order],journal:[work]};
 return {db,order,work};
}
function post(db,w,selection){
 const id='stage-'+db.journal.length;
 const wage={id,stageId:id,kind:'salaryPlan',orderId:w.orderId,workId:w.id,
  name:w.name,unit:w.unit,done:true,paid:false,...selection};
 db.journal.push(wage);
 return wage;
}
function reverse(db,wage){
 db.journal.push({id:'reversal-'+wage.id,kind:'executionReversal',done:true,orderId:wage.orderId,
  workId:wage.workId,executionId:wage.id,qty:wage.qty,manualQty:0});
}
test('Opening stage: 30 of 100 then another selection, immutable preview, exact remaining work and reload',()=>{
 const {db,work,order}=fixture();
 const before=structuredClone(db);
 const initial=read(db,{...work,qty:1});
 const ids=initial.items.slice(0,30).map(i=>i.id);
 const picked=select(db,work,ids);
 assert.deepEqual(db,before);
 assert.equal(picked.qty,165);
 assert.equal(picked.openingNumbersV1.at(-1),30);
 const wage=post(db,work,picked);
 db.journal.push({...work,id:'budget',kind:'salaryPlan',workId:work.id,stageWageBudgetV1:true},
  {id:'m',orderId:'a',workId:'w',kind:'stockOut',stageId:wage.stageId,done:true,qty:6},
  {id:'p',orderId:'a',workId:'w',kind:'salaryPay',done:true,amount:250});
 order.name='Другой этаж';
 order.windowTypes[0].name='Новое название';
 work.name='Выполнить монтаж';
 const copy=JSON.parse(JSON.stringify(db));
 validate(copy);
 const state=read(copy,work);
 assert.equal(state.total,100);
 assert.equal(state.completed,30);
 assert.equal(state.performed,165);
 assert.equal(state.items[0].label,'Новое название');
 assert.throws(()=>select(copy,work,ids),/уже выполнен/);
 assert.throws(()=>select(copy,work,[ids[6],state.items[30].id]),/уже выполнен/);
 const last=select(copy,work,state.items.filter(i=>!i.done).map(i=>i.id));
 assert.equal(last.qty,385);
 post(copy,work,last);
 copy.journal[0].done=true;
 validate(copy);
 assert.equal(read(copy,work).completed,100);
 reverse(copy,wage);
 validate(copy);
 assert.equal(read(copy,work).completed,70);
 assert.deepEqual(select(copy,work,ids),picked);
 assert.equal(copy.journal[1].done,true);
});
test('Opening stage: disjoint finishes and arch groups use measured lengths, including enabled segments only',()=>{
 const {db,order,work}=fixture(2);
 order.windowTypes[0].parts[0].pieces=[{length:620},{length:880}];
 order.windowTypes[0].cutPlanningV1={length:50,depth:20};
 const arch=row('arch',1,2000);
 arch.parts[2].geometry='arch';
 arch.parts[1].enabled=false;
 order.windowTypes.push(arch);
 order.openingKitV1=kit.getDraft(db,order.id).kit;
 const [white,laminated,arched]=order.openingKitV1.items;
 laminated.choice={wall:'laminated',film:'F1'};
 arched.no=77;
 order.openingKitV1.items.reverse();
 Object.assign(work,{name:'Белые откосы с материалами',qty:5.5});
 const lam=sale('l','Ламинированные откосы',5.5),arc=sale('ar','Арочные откосы',3.5);
 db.journal.push(lam,arc);
 assert.deepEqual(read(db,work).items.map(i=>i.id),[white.id]);
 assert.deepEqual(read(db,lam).items.map(i=>i.id),[laminated.id]);
 assert.deepEqual(select(db,arc,[arched.id]).openingNumbersV1,[77]);
 assert.throws(()=>select(db,work,[laminated.id]));
 post(db,lam,select(db,lam,[laminated.id]));
 validate(db);
 assert.equal(read(db,lam).completed,1);
 assert.equal(read(db,work).completed,0);
});
test('Opening stage: sill and slope on the same opening have independent identities for each work',()=>{
 const {db,work,order}=fixture(2);
 order.openingKitV1=kit.getDraft(db,order.id).kit;
 const [first,other]=order.openingKitV1.items;
 first.sill=kit.linkedSill(first,1975,250);
 order.importedSillsV1=[{...first.sill}];
 const sill=sale('sill','Подоконники',1.975);
 db.journal.push(sill);
 assert.throws(()=>select(db,sill,[other.id]));
 post(db,sill,select(db,sill,[first.id]));
 assert.equal(read(db,work).completed,0);
 post(db,work,select(db,work,[first.id]));
 validate(db);
 assert.equal(read(db,sill).performed,1.975);
 assert.equal(read(db,work).performed,5.5);
});
test('Opening stage: only the designated project allocation is eligible; explicit piece units count individual slots',()=>{
 const {db,order,work}=fixture(1);
 const [r]=order.windowTypes;
 const parent={id:'parent',windowTypes:[{id:r.id,name:r.name,geometry:{parts:r.parts},planned:5,revision:1}],
  windowAllocations:[{projectId:'a',typeId:r.id,quantity:3},{projectId:'b',typeId:r.id,quantity:2}]};
 order.windowTypes=[];
 order.parent=parent.id;
 db.orders.push(parent,{id:'b',parent:parent.id});
 const other={...work,orderId:'b',id:'w2',qty:11};
 db.journal.push(other);
 Object.assign(work,{unit:'шт.',qty:3});
 const refs=read(db,work).items;
 assert.equal(refs.length,3);
 assert.throws(()=>select(db,other,[refs[0].id]));
 const pair=select(db,work,[refs[0].id,refs[2].id]);
 assert.equal(pair.qty,2);
 post(db,work,pair);
 validate(db);
 assert.equal(read(db,other).completed,0);
 assert.throws(()=>catalog.transferProjectWindowAllocation(db,'a','b',r.id,1));
});
test('Opening stage: unknown, overlapping and partly manual work retains only the legacy quantity path',()=>{
 const {db,order,work}=fixture(2);
 const [one,two]=read(db,work).items;
 for(const bad of [[],[one.id,one.id],['unknown'],null])assert.throws(()=>select(db,work,bad));
 const extra=sale('duplicate','Белые откосы',11);
 db.journal.push(extra);
 assert.equal(read(db,work),null);
 assert.equal(read(db,extra),null);
 db.journal.pop();
 work.qty=10;assert.equal(read(db,work),null);
 work.qty=11;work.unit='м²';assert.equal(read(db,work),null);
 work.unit='м';
 const manual=post(db,work,{qty:5.5});
 assert.equal(read(db,work),null);
 assert.throws(()=>select(db,work,[two.id]));
 validate(db);
 reverse(db,manual);
 assert.equal(read(db,work).completed,0);
 order.windowTypes[0].measurementKind='parts';
 assert.equal(read(db,work),null);
});
test('Opening stage: material and payment rows never own progress; duplicate or incomplete kit slots are not inferred',()=>{
 const {db,order,work}=fixture(2);
 order.openingKitV1=kit.getDraft(db,order.id).kit;
 const [first,second]=order.openingKitV1.items;
 const selected=select(db,work,[first.id]);
 for(const kind of ['stockOut','salaryPay','materialPlan']){
  const invalid={...db,journal:[work,{...selected,id:'bad',workId:work.id,orderId:'a',kind,done:true}]};
  assert.throws(()=>validate(invalid),/проёмов/);
 }
 second.copy=first.copy;
 assert.equal(read(db,work),null);
 second.copy=2;
 order.openingKitV1.items.pop();
 assert.equal(read(db,work),null);
});
test('Opening stage: per-opening snapshot detects changed geometry even if stage and plan totals still match',()=>{
 const {db,work,order}=fixture(1);
 order.windowTypes.push(row('y',1,1500));
 work.qty=10;
 const selected=select(db,work,read(db,work).items.map(i=>i.id));
 const stage=post(db,work,selected);
 validate(db);
 order.windowTypes[0].parts[2].length-=250;
 order.windowTypes[1].parts[2].length+=250;
 assert.match(read(db,work).blocked,/проёмов/);
 assert.throws(()=>validate(db),/проёмов/);
 reverse(db,stage);
 validate(db);
 assert.equal(read(db,work).completed,0);
});
test('Opening stage: stale, repeated and corrupt references fail closed without rewriting the journal',()=>{
 const {db,work}=fixture(3);
 const ids=read(db,work).items.map(i=>i.id);
 const selected=select(db,work,ids.slice(0,1));
 post(db,work,selected);
 for(const edit of [
  x=>post(x,work,selected),
  x=>post(x,work,{qty:.5}),
  x=>{x.journal[1].openingIdsV1[0]=ids[1];},
  x=>{x.journal[1].openingNumbersV1=[];},
  x=>{x.journal[1].openingVolumesV1[0]='5.5';},
  x=>{x.journal[1].openingScopeV1='';},
  x=>{x.journal[1].qty=.2;},
  x=>{x.orders[0].windowTypes[0].id='another';}
 ]){
  const copy=structuredClone(db);edit(copy);
  const before=structuredClone(copy);
  assert.ok(read(copy,work).blocked);
  assert.throws(()=>select(copy,work,[ids[2]]));
  assert.throws(()=>validate(copy));
  assert.deepEqual(copy,before);
 }
});
test('Opening stage: reduced plan preserves the original performed volume but never guesses which copies were cancelled',()=>{
 const {db,work}=fixture(3);
 const [a,b]=read(db,work).items;
 const wage=post(db,work,select(db,work,[a.id]));
 db.journal.push({id:'stop',kind:'orderAdjustment',done:true,orderId:'a',workId:'w',remainingWorkQty:5.5});
 validate(db);
 assert.throws(()=>select(db,work,[b.id]));
 reverse(db,wage);
 validate(db);
 assert.equal(read(db,work),null);
});

test('R06 unit switch uses the same measured IDs, rejects arbitrary metres and preserves the posted stage',()=>{
 const {db,work}=fixture(4);
 const window={OtOrderPlanning:globalThis.OtOrderPlanning};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../calculation-card.js'),'utf8'),{window});
 const {progressProjection,progressDelta}=window.otCalculationCard;
 const finance=globalThis.OtOrderFinanceBreakdown;
 const view=unit=>progressProjection([{work,item:finance.workProgress(db.journal).get(work),model:read(db,work)}],unit);
 const fmt=String,difference=(a,b)=>a-b;
 const make=(value,factor,cumulative=false)=>{
  const model=read(db,work),available=model.items.filter(i=>!i.done);
  const input={value:String(value),valueAsNumber:value,max:String((cumulative?model.total:available.length)*factor),
   validity:{badInput:false},setAttribute(k,v){this[k]=v}};
  return {input,available,factor,unit:factor===1?'шт.':'п.м.',done:model.completed,total:model.total};
 };
 const before=structuredClone(db);
 const byCount=progressDelta([make(2,1)],false,fmt,22,difference);
 const byMetres=progressDelta([make(11,5.5)],false,fmt,22,difference);
 assert.deepEqual([...byCount.ids],[...byMetres.ids]);
 assert.throws(()=>progressDelta([make(10.9,5.5)],false,fmt,22,difference),/кратно/);
 assert.equal(view('constructions').plan,4);
 assert.equal(view('metres').plan,22);
 assert.deepEqual(db,before);
 const first=post(db,work,select(db,work,[...byMetres.ids]));
 validate(db);
 assert.equal(view('constructions').done,2);
 assert.equal(view('metres').done,11);
 assert.throws(()=>progressDelta([make(11,5.5,true)],true,fmt,11,difference),/уже учтён/);
 const next=progressDelta([make(16.5,5.5,true)],true,fmt,11,difference);
 assert.equal(next.ids.length,1);
 assert.ok(!first.openingIdsV1.includes(next.ids[0]));
 assert.equal(select(db,work,[...next.ids]).qty,5.5);
 assert.equal(db.journal.length,2);
 assert.throws(()=>select(db,work,first.openingIdsV1),/уже выполнен/);
});
test('R06 unlinked metre work cannot fabricate construction count; duplicate work IDs are excluded',()=>{
 const {db,work}=fixture(2);
 const window={OtOrderPlanning:globalThis.OtOrderPlanning};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../calculation-card.js'),'utf8'),{window});
 const projection=window.otCalculationCard.progressProjection;
 const item={valid:true,planned:11,performed:5.5};
 const rows=[{work,item,model:null}];
 assert.equal(projection(rows,'constructions').known,0);
 assert.equal(projection(rows,'metres').done,5.5);
 assert.equal(projection([...rows,...rows],'metres').known,0);
 const model=read(db,work);
 const linked=[{work,item:{...item,performed:0},model},
  {work:{...work,id:'other'},item:{...item,performed:0},model}];
 assert.equal(projection(linked,'constructions').plan,2);
});
