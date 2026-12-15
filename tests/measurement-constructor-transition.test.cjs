const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../measure-model.js');
const geometry=require('../measure-geometry.js');
const contour=require('../measure-custom-contour.js');
const make=(width,mode)=>({id:'w',count:1,mode,parts:model.simpleParts(width,1400,250)});
test('3000 mm allowed, 3001 requires constructor',()=>{
 for(const mode of ['simple','advanced']){
 assert.equal(model.specification(make(3000,mode),geometry.expand).length,3);
 assert.throws(()=>model.specification(make(3001,mode),geometry.expand),/конструктор/);
 }
});
test('constructor preserves rectangle and individual depths',()=>{
 const w=make(4200,'advanced');w.parts[0].depth=280;w.parts[2].pieces=[{length:3000,depth:250},{length:1200,depth:260}];
 let i=0;const nodes=model.constructorNodes(w,()=>String(++i));
 const parts=contour.contour(nodes);
 const spec=model.specification({...w,mode:'custom',parts},geometry.expand);
 assert.deepEqual(spec.map(p=>[p.length,p.depth]),[[3000,250],[1200,260],[1400,250],[1400,280]]);
});
test('complex geometry cannot silently become rectangle',()=>{
 const w=make(4200,'advanced');w.parts[2].geometry='arch';
 assert.throws(()=>model.constructorNodes(w,()=> 'id'),/сложного контура/);
});

test('manual segments replace parent in specification without double counting',()=>{
 const w=make(4200,'advanced');
 w.parts[2].pieces=[{length:2200,depth:250},{length:2000,depth:300}];
 let i=0;const parts=contour.contour(model.constructorNodes(w,()=>String(++i)));
 const spec=model.specification({...w,count:2,mode:'custom',parts},geometry.expand);
 assert.equal(spec.length,4);
 assert.equal(spec.reduce((n,p)=>n+p.linear,0),14);
 assert.ok(Math.abs(spec.reduce((n,p)=>n+p.area,0)-3.7)<1e-9);
 assert.ok(spec.every(p=>p.length<=3000));
});
test('invalid manual segmentation cannot reach specification',()=>{
 for(const pieces of [[{length:3100},{length:1100}],[{length:2000},{length:2000}]]){
 const w=make(4200,'custom');w.parts[2].pieces=pieces;
 assert.throws(()=>model.specification(w,geometry.expand));
 }
});

test('cutting receives only final pieces with correct multiplicity',()=>{
 const w=make(4200,'advanced');
 w.parts[2].pieces=[{length:2200,depth:250},{length:2000,depth:300}];
 let i=0;const parts=contour.contour(model.constructorNodes(w,()=>String(++i)));
 const spec=model.specification({...w,count:2,mode:'custom',parts},geometry.expand);
 const result=require('../cutting-engine.js').pack(spec,{width:3000,height:1500});
 assert.equal(result.unplaced.length,0);
 const placed=result.sheets.flatMap(s=>s.parts);
 assert.equal(placed.length,8);
 assert.ok(placed.every(p=>p.length<=3000));
 assert.equal(placed.reduce((n,p)=>n+p.length*p.depth,0),3700000);
});

test('whole sheet shortage distinguishes physical stock from incoming purchases',()=>{
 require('../cutting-stock.js');
 const shortage=globalThis.OtCutStock.shortage;
 assert.deepEqual(shortage({required:10,available:4,incoming:2}),{missing:6,toPurchase:4});
 assert.deepEqual(shortage({required:10,available:4,incoming:8}),{missing:6,toPurchase:0});
 assert.deepEqual(shortage({required:3,available:4}),{missing:0,toPurchase:0});
 assert.throws(()=>shortage({required:3,available:1.5}));
 assert.throws(()=>shortage({required:3,available:1,incoming:-1}));
});

test('allocation never assigns the same sheet twice',()=>{
 require('../cutting-stock.js');
 const allocate=globalThis.OtCutStock.allocate;
 const rows=allocate({available:5,incoming:3,demands:[{orderId:'a',required:4},{orderId:'b',required:3},{orderId:'c',required:5}]});
 assert.deepEqual(rows.map(r=>[r.onHand,r.expected,r.toPurchase]),[[4,0,0],[1,2,0],[0,1,4]]);
 assert.throws(()=>allocate({available:5,demands:[{orderId:'a',required:1},{orderId:'a',required:2}]}));
 assert.deepEqual(allocate({available:0,demands:[]}),[]);
});


test('pending whole sheets exclude posted purchases, other materials and locations',()=>{
 require('../cutting-stock.js');
 const pendingSheets=globalThis.OtCutStock.pendingSheets;
 const material={id:'white'};
 const row=(q,extra={})=>({kind:'purchase',done:false,materialId:'white',location:'main',q,...extra});
 const journal=[row(2),row(0.5),row(0.5),row(9,{done:true}),row(8,{materialId:'other'}),row(7,{location:'car'}),row(6,{kind:'return'})];
 const args={journal,material,location:'main',baseQuantity:t=>t.q};
 assert.equal(pendingSheets(args),2);
 assert.throws(()=>pendingSheets({...args,journal:[row(-1)]}));
 assert.throws(()=>pendingSheets({...args,journal:[row(NaN)]}));
});


test('7200 mm requires manual segmentation and preserves total length and area',()=>{
 for(const mode of ['simple','advanced']) assert.throws(()=>model.specification(make(7200,mode),geometry.expand),/конструктор/);
 const w=make(7200,'advanced');
 w.parts[2].pieces=[{length:3000,depth:250},{length:3000,depth:250},{length:1200,depth:250}];
 let i=0;
 const parts=contour.contour(model.constructorNodes(w,()=>String(++i)));
 const spec=model.specification({...w,mode:'custom',parts},geometry.expand);
 assert.deepEqual(spec.map(p=>p.length),[3000,3000,1200,1400,1400]);
 assert.equal(spec.reduce((n,p)=>n+p.length,0),10000);
 assert.equal(spec.reduce((n,p)=>n+p.length*p.depth,0),2500000);
 const result=require('../cutting-engine.js').pack(spec,{width:3000,height:1500});
 assert.equal(result.unplaced.length,0);
 assert.equal(result.sheets.flatMap(s=>s.parts).reduce((n,p)=>n+p.length*p.depth,0),2500000);
});


test('allocation conserves stock across orders for every small inventory combination',()=>{
 require('../cutting-stock.js');
 const {allocate}=globalThis.OtCutStock;
 for(let available=0;available<=5;available++)for(let incoming=0;incoming<=5;incoming++)
 for(let a=0;a<=5;a++)for(let b=0;b<=5;b++){
  const demands=[{orderId:'a',required:a},{orderId:'b',required:b}];
  const rows=allocate({available,incoming,demands});
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  assert.equal(sum('onHand'),Math.min(available,a+b));
  assert.equal(sum('expected'),Math.min(incoming,Math.max(0,a+b-available)));
  assert.equal(sum('toPurchase'),Math.max(0,a+b-available-incoming));
  for(const row of rows)assert.equal(row.onHand+row.expected+row.toPurchase,row.required);
 }
});


test('prepared stock cannot be used as cutting raw material',()=>{
 require('../cutting-stock.js');
 assert.throws(()=>globalThis.OtCutStock.resolve({report:{issues:[]},location:'prepared:a',width:3000,height:1500}),/Готовые детали/);
});
test('prepared details are transferred without recognizing an expense',()=>{
 require('../prepared-stock.js');
 const row=globalThis.OtPreparedStock.prepare({kind:'stockOut',cutMovement:'detail',done:true,orderId:'a',location:'main',amount:500,price:100});
 assert.equal(row.kind,'stockMove');
 assert.equal(row.toLocation,'prepared:a');
 assert.equal(row.preparedOrderId,'a');
 assert.equal(row.orderId,null);
 assert.equal(row.amount,0);
});
test('duplicate installation movement is rejected',()=>{
 require('../prepared-stock.js');
 assert.throws(()=>globalThis.OtPreparedStock.consume({id:'x',orderId:'a',material:{id:'m'},unit:'м²',qty:1,date:'2026-11-27',brigadeId:'b',workId:'w'},{issues:[]},[{id:'install:x'}]),/Монтаж уже проведён/);
});


test('prepared consumption rejects excess and calculates weighted material cost',()=>{
 require('../prepared-stock.js');
 const old=globalThis.otMaterialCore;
 try {
 globalThis.otMaterialCore={units:()=>[{name:'м²',factor:6}]};
 const args={id:'x',orderId:'a',material:{id:'m',name:'Panel',unit:'шт'},unit:'м²',qty:3,date:'2026-11-27',brigadeId:'b',workId:'w'};
 const report={issues:[],rows:[{id:'m',average:1200,locations:{'prepared:a':0.5}}]};
 const consume=globalThis.OtPreparedStock.consume;
 assert.throws(()=>consume({...args,qty:3.01},report,[]),/Недостаточно/);
 const entry=consume(args,report,[]);
 assert.equal(entry.price,200);
 assert.equal(entry.amount,600);
 assert.equal(entry.orderId,'a');
 assert.equal(entry.location,'prepared:a');
 } finally {globalThis.otMaterialCore=old;}
});
test('existing salary accrual prevents duplicate stage wage',()=>{
 require('../brigade-stage.js');
 const old=globalThis.OtBrigadeWork;
 try {
 globalThis.OtBrigadeWork={confirm:()=>[]};
 const args={journal:[{kind:'salaryPlan',orderId:'a',workId:'w'}],materials:[],event:{id:'e',brigadeId:'b',workId:'w',qty:2},work:{id:'w',orderId:'a'},brigade:{id:'b',members:[]},rate:100};
 assert.throws(()=>globalThis.OtBrigadeStage.prepare(args),/существующее плановое начисление/);
 } finally {globalThis.OtBrigadeWork=old;}
});

test('two brigades complete 60 metres in stages without duplicate wages',()=>{
 require('../brigade-work.js');require('../brigade-stage.js');
 const work={id:'w',orderId:'a',name:'Белые откосы',qty:60,unit:'п/м'};
 const plan=globalThis.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'b1',qty:30},{brigadeId:'b2',qty:30}],brigadeIds:['b1','b2']});
 let journal=[],events=[];
 for(const [id,brigadeId,qty] of [['e1','b1',30],['e2','b2',15],['e3','b2',15]]){
 const event={id,workId:'w',brigadeId,qty,date:'2026-11-27'};
 const args={journal,materials:[],plan,events,event,work,brigade:{id:brigadeId,name:brigadeId,members:[]},rate:300,usage:[]};
 const result=globalThis.OtBrigadeStage.prepare(args);
 assert.equal(result.entries[0].amount,qty*300);
 journal.push(...result.entries);events.push(event);
 assert.throws(()=>globalThis.OtBrigadeStage.prepare({...args,journal,events}));
 }
 assert.equal(journal.reduce((n,t)=>n+t.qty,0),60);
 assert.equal(journal.reduce((n,t)=>n+t.amount,0),18000);
 assert.equal(new Set(journal.map(t=>t.id)).size,3);
 assert.throws(()=>globalThis.OtBrigadeWork.confirm({plan,events,event:{id:'e4',workId:'w',brigadeId:'b2',qty:1,date:'2026-11-27'}}));
});

test('stage preparation refuses an archived brigade before planning wages or stock',()=>{
 require('../brigade-work.js');require('../brigade-stage.js');
 const work={kind:'accrual',id:'w',orderId:'case',name:'Откосы',qty:4,unit:'п/м'};
 const brigade={id:'crew',name:'Бригада',members:[],archived:true};
 const plan=globalThis.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:4}],brigadeIds:[brigade.id]});
 const journal=[work],events=[];
 const args={plan,events,event:{id:'s',workId:work.id,brigadeId:brigade.id,qty:2,date:'2026-01-03'},
  work,brigade,rate:200,materials:[],journal,usage:[{materialId:'m',unit:'лист',qty:2}]};
 const before=JSON.stringify(args);
 assert.throws(()=>globalThis.OtBrigadeStage.prepare(args),/Бригада в архиве/);
 assert.equal(JSON.stringify(args),before);
});

test('only one unposted automatic wage budget may coexist with staged accruals',()=>{
 require('../order-finance-breakdown.js');
 require('../brigade-stage.js');
 const finance=globalThis.OtOrderFinanceBreakdown;
 const work={kind:'accrual',id:'w',orderId:'case',name:'Откосы',qty:4,unit:'п/м'};
 const budget={kind:'salaryPlan',id:'salary',orderId:'case',workId:'w',origin:finance.autoWageOrigin,
  person:'Монтажник',unit:'п/м',qty:4,price:150,amount:600,done:false,paid:false};
 const brigade={id:'crew',name:'Бригада',members:[]};
 const plan=globalThis.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:4}],brigadeIds:[brigade.id]});
 const args={plan,events:[],event:{id:'s',workId:work.id,brigadeId:brigade.id,qty:2,date:'2026-01-03'},
  work,brigade,rate:200,materials:[],journal:[work,budget]};
 const before=JSON.stringify(args.journal);
 const result=globalThis.OtBrigadeStage.prepare(args);
 assert.equal(result.budgetId,budget.id);
 assert.deepEqual(result.entries.map(t=>[t.done,t.amount,t.stageWageBudgetId]),[[true,400,budget.id]]);
 assert.equal(JSON.stringify(args.journal),before);
 for(const rows of [
  [{...budget,origin:'Вручную'}],
  [{...budget,done:true}],
  [{...budget,paid:true}],
  [{...budget,unit:'шт'}],
  [{...budget,qty:3}],
  [budget,{...budget,id:'second'}],
  [budget,{...result.entries[0],id:'earlier-wage',stageId:'earlier',stageWageBudgetId:'other'}],
 ]){
  assert.throws(()=>globalThis.OtBrigadeStage.prepare({...args,journal:[work,...rows]}),/существующее плановое начисление/);
 }
});

test('wage budget contributes only the unperformed volume after adjustment or reversal',()=>{
 require('../order-finance-breakdown.js');
 const engine=globalThis.OtOrderFinanceBreakdown;
 const work={kind:'accrual',id:'w',orderId:'case',qty:4,amount:4000,financeCentre:'slopes',unit:'п/м'};
 const draft={id:'salary',orderId:work.orderId,kind:'salaryPlan',workId:work.id,stageWageBudgetV1:true,
  amount:600,qty:4,unit:'п/м',done:false};
 const stage={id:'a',orderId:work.orderId,kind:'salaryPlan',workId:work.id,stageId:'a',qty:2,
  amount:400,done:true,stageWageBudgetId:draft.id};
 const ledger=[work,draft,stage];
 const cents=t=>Math.round(t.amount*100);
 const forecast=entries=>engine.previewJournal(entries,cents).detail.total.labour;
 assert.equal(forecast([work,draft]),60000);
 assert.equal(forecast(ledger),70000);
 assert.equal(forecast([work,{...draft,stageWageBudgetV1:undefined},stage]),100000);
 assert.equal(forecast([...ledger,{kind:'orderAdjustment',done:true,orderId:work.orderId,workId:work.id,remainingWorkQty:3}]),55000);
 // An execution reversal restores remaining plan volume but does not silently erase the posted wage.
 assert.equal(forecast([...ledger,{kind:'executionReversal',done:true,orderId:work.orderId,workId:work.id,executionId:stage.id}]),100000);
 assert.equal(forecast([{...work,done:true},draft,stage,{...stage,id:'b',stageId:'b',amount:300}]),70000);
});
test('quick profiles expand to the measured sides exactly once per physical opening',()=>{
 for(const [name,n,kind] of [['rectangle',3,'straight'],['square',4,'straight'],['house',4,'straight'],
  ['triangle',4,'straight'],['arch',3,'arch'],['halfarch',3,'halfarch']]){
  const parts=model.windowParts(name);
  assert.equal(parts.length,n);assert.equal(new Set(parts.map(p=>p.side)).size,n);
  assert.throws(()=>model.specification({id:'m',count:2,parts},geometry.expand),/размеры детали/);
  parts.forEach((p,i)=>{p.length=850+i*10;p.depth=200+i*5;});
  const spec=model.specification({id:'m',count:2,geometry:name,mode:'advanced',parts},geometry.expand);
  assert.equal(spec.length,n);assert.equal(spec[2].geometry,kind);
  assert.deepEqual(spec.map(s=>[s.side,s.linear,s.area]),parts.map(p=>[p.side,p.length*2/1000,p.length*p.depth*2/1e6]));
  assert.equal(model.windowParts(name)[0].length,0);
 }
 assert.throws(()=>model.windowParts('unknown'),/геометрия/);
});

test('derive common dimensions from sides without flattening an asymmetric, curved or jointed opening',()=>{
 const row={...make(2600,'simple'),geometry:'rectangle',width:2500,height:1500};
 assert.deepEqual(model.dimensions(row),{width:2600,height:1400,depth:250});
 assert.equal(model.uniformRectangle(row),true);
 assert.equal(row.width,2500);
 row.parts[0].length=1420;row.parts[1].depth=255;
 assert.equal(model.uniformRectangle(row),false);
 model.syncDimensions(row);
 assert.equal(row.width,2600);assert.equal(row.height,undefined);assert.equal(row.depth,undefined);
 row.parts[2].geometry='arch';assert.equal(model.dimensions(row).width,undefined);
 row.parts=make(2600,'simple').parts;
 row.parts[2].pieces=[{length:1200,depth:250},{length:1400,depth:200}];
 assert.equal(model.uniformRectangle(row),false);assert.equal(model.dimensions(row).depth,undefined);
 assert.deepEqual(model.dimensions({...row,mode:'custom'}),{});
});
