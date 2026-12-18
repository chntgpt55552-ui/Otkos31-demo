const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');

function harness(items=[],rows=[],journal=[]){
 const ctx={structuredClone};
 for(const file of ['order-planning-shared.js','r05-materials.js','r05-norms.js','order-planning.js'])
  runInNewContext(readFileSync(file,'utf8'),ctx);
 ctx.OtR05Materials.snapshot=order=>ctx.OtR05Materials.create({order,items,journal,
  report:{rows,purchases:new Map(),issues:[]},units:m=>[{name:m.unit,factor:1}],
  baseQuantity:t=>t.qty,pendingQuantity:t=>t.qty,purchaseCents:t=>Math.round(t.qty*t.price*100),
  quantityExceeds:(a,b)=>a>b+1e-10});
 const spec={rows:[{count:5}],parts:[{windowId:'Тип 1',side:'Верхняя',length:1000,depth:200,count:5,finish:'white'}]};
 const calc=(order={},args={})=>ctx.OtOrderPlanning.measuredCostPlan({order,spec,...args});
 const source=variant=>ctx.OtOrderPlanning.productionCostSource({plan:variant});
 return {ctx,calc,source,spec};
}
const material=(id,name,unit,role,value)=>({id,name,unit,...(role?{usageNormV1:{role,value}}:{})});
const stock=(m,average)=>({id:m.id,unit:m.unit,qty:10,average});
const find=(v,id)=>v.costs.find(r=>r.materialId===id);

test('Directory norms, weighted prices, per-order and per-window overrides remain independent of old quotations',()=>{
 const foam=material('f','Монтажная пена','баллон','foam',2);
 const bags=material('b','Мешок','шт','bags',4);
 const panel=material('p','Панель 1,5','лист','panel',1500);
 const profile=material('pr','Профиль','шт','profile',2100);
 const items=[foam,bags,panel,profile];
 const rows=items.map((m,i)=>stock(m,[487.123456,5.25,1458,75][i]));
 const {source,calc,spec}=harness(items,rows);
 const order={id:1,quoteVersionsV1:[{total:987600}]},before=structuredClone({order,items,rows});
 const {variant:v}=calc(order);
 assert.equal(find(v,'f').qty,3);
 assert.equal(find(v,'f').amount,146137);
 assert.equal(find(v,'b').qty,2);
 assert.equal(find(v,'pr').qty,3);
 assert.equal(find(v,'p').qty,v.sheets.length);
 assert.equal(v.panel,145800*v.sheets.length);
 const line=source(v).rows.find(r=>r.materialId==='f');
 assert.equal(line.priceSource,'warehouse');
 assert.equal(line.costKey,'material:foam');
 assert.equal(line.price,487.123456);
 assert.equal(line.unit,'баллон');
 assert.equal(source(v).total,source(v).rows.reduce((n,r)=>n+r.amount,0));
 assert.deepEqual({order,items,rows},before);
 assert.equal(find(calc({...order,importedTermsV1:{norms:{foam:3}}}).variant,'f').qty,2);
 spec.rows[0].planningNorms={foam:1};
 assert.equal(find(calc(order).variant,'f').qty,5);
 const changes={'material:foam':{qty:7}};
 const manual=()=>find(calc({...order,normCostOverridesV1:{changes}}).variant,'f');
 rows[0].average=612.505;
 assert.equal(manual().qty,7);
 assert.equal(manual().price,612.505);
 assert.equal(manual().priceSource,'warehouse');
 changes['material:foam'].price=620;
 assert.equal(manual().priceSource,'manual');
 assert.equal(manual().amount,434000);
});

test('Additional per-metre, area and window norms scale with measurements, without repeating a manual item',()=>{
 const items=[material(1,'Грунтовка','л','area',0.3),material(2,'Герметик','г','metres',12),material(3,'Крепёж','шт','windows',3)];
 const {calc,spec}=harness(items,items.map(m=>stock(m,100)));
 const v=calc().variant;
 assert.equal(find(v,1).qty,0.3);
 assert.equal(find(v,2).qty,60);
 assert.equal(find(v,3).qty,15);
 spec.parts[0].length=1200;
 const added=[{name:'Грунтовка',id:'custom',unit:'л',price:35,qty:3,category:'Материалы'}];
 const changed=calc({normCostOverridesV1:{added}}).variant;
 assert.equal(changed.costs.filter(r=>r.name==='Грунтовка').length,1);
 assert.equal(changed.costs.find(r=>r.name==='Грунтовка').amount,10500);
 assert.equal(find(changed,2).qty,72);
});

test('Sills and lamination require a direct purchase for the current order, including for stock on hand',()=>{
 const sill=material('sill','Подоконник ПВХ','п.м.','sill');
 const film=material('film','Ламинация откосов','м²','lamination');
 const purchase={id:88,kind:'purchase',orderId:40,materialId:'sill',price:515.2,qty:6,unit:'п.м.'};
 const expense={kind:'expense',serviceId:'lamination',qty:1,unit:'м²',price:145,orderId:42};
 const {calc,source,ctx,spec}=harness([sill,film],[stock(sill,800),stock(film,400)],[purchase,expense]);
 spec.parts[0].finish='laminated';
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2]]);
 const order={id:42,importedSillsV1:sills,importedTermsV1:{norms:{depth:20,length:10}}};
 const s=source(calc(order).variant);
 assert.equal(s.incomplete,true);
 assert.equal(s.missingMaterials.length,2);
 const missing=id=>s.missingMaterials.find(r=>r.materialId===id);
 assert.equal(missing('sill').qty,3);
 assert.equal(missing('film').qty,1.111);
 assert.ok(s.missingMaterials.every(r=>r.direct===true&&r.price===null&&r.amount===null));
 assert.throws(()=>ctx.OtOrderPlanning.manualMaterialsPreview({order,source:s}),/цен/);
 const changes={[missing('sill').costKey]:{qty:3.2,price:315},[missing('film').costKey]:{qty:0}};
 const explicit=source(calc({...order,normCostOverridesV1:{changes}}).variant);
 assert.equal(explicit.incomplete,undefined);
 assert.equal(explicit.total,s.total+100800);
 assert.equal(explicit.rows.find(r=>r.materialId==='sill').priceSource,'manual');
 assert.equal(explicit.rows.some(r=>r.materialId==='film'),false);
 purchase.orderId=order.id;expense.manualRate=true;
 const priced=calc(order).variant;
 assert.equal(find(priced,'sill').priceSource,'order');
 assert.ok(Math.abs(find(priced,'sill').price-515.2)<1e-10);
 assert.equal(find(priced,'film').price,145);
 assert.equal(find(priced,'film').priceSource,'order');
 assert.equal(source(priced).incomplete,undefined);
});

test('An omitted decor stays incomplete across groups until this order has a price, without duplicating known costs',()=>{
 const sill=material('sill','Подоконник ПВХ','п.м.','sill');
 const decor=material('other','Подоконник Декор','п.м.','sill');
 const film=material('film','Ламинация откосов','м²','lamination');
 const items=[sill,film],rows=[stock(sill,800),stock(film,400)];
 const purchase={id:88,kind:'purchase',orderId:42,materialId:'sill',price:515.2,qty:3,unit:'п.м.'};
 const journal=[purchase,{kind:'expense',serviceId:'lamination',qty:1,unit:'м²',price:145,orderId:42,manualRate:true}];
 const {ctx,calc,source,spec}=harness(items,rows,journal);
 spec.parts[0].finish='laminated';
 const sills=ctx.OtOrderPlanning.validateSills([
  ['Группа 1','ПВХ',1500,300,2],['Группа 2','Декор',1500,300,2],['Группа 3','Декор',1500,300,3]
 ]);
 const order={id:42,importedSillsV1:sills,importedTermsV1:{norms:{depth:20,length:10}}};
 const before=structuredClone(order);
 const read=()=>source(calc(order).variant);
 function checkMissing(){
  const s=read();
  assert.equal(s.incomplete,true);
  assert.equal(s.missingMaterials.length,1);
  const [missing]=s.missingMaterials;
  assert.match(missing.name,/декор/i);
  assert.equal(missing.qty,7.5);
  assert.equal(missing.amount,null);
  assert.equal(missing.price,null);
  assert.equal(s.rows.filter(r=>r.materialId==='sill').length,1);
  assert.equal(s.rows.find(r=>r.materialId==='sill').qty,3);
  assert.equal(s.rows.some(r=>r.materialId==='other'),false);
  assert.equal(s.total,624470);
  assert.throws(()=>ctx.OtOrderPlanning.manualMaterialsPreview({order,source:s}));
 }
 checkMissing();
 items.push(decor);
 rows.push(stock(decor,620));
 checkMissing();
 journal.push({...purchase,id:99,materialId:'other',qty:7.5,price:500,orderId:43});
 checkMissing();
 journal.at(-1).orderId=order.id;
 const priced=read();
 assert.equal(priced.incomplete,undefined);
 assert.equal(priced.rows.filter(r=>r.materialId==='other').length,1);
 const line=priced.rows.find(r=>r.materialId==='other');
 assert.equal(line.priceSource,'order');
 assert.equal(line.qty,7.5);
 assert.equal(line.amount,375000);
 assert.equal(priced.total,999470);
 assert.deepEqual(read(),priced);
 assert.deepEqual(structuredClone(order),before);
});

test('Missing lamination rule reports the finished blank area once and leaves ordinary white work complete',()=>{
 const {ctx,calc,source,spec}=harness();
 const order={id:42,importedTermsV1:{norms:{depth:20,length:10}}};
 const plain=source(calc(order).variant);
 assert.equal(plain.incomplete,undefined);
 spec.parts[0].finish='laminated';
 const {plan,variant}=calc(order);
 for(const v of plan.variants.filter(v=>v.sheets)){
  const s=source(v);
  assert.equal(s.incomplete,true);
  assert.equal(s.missingMaterials.length,1);
  const [missing]=s.missingMaterials;
  assert.match(missing.name,/ламинац/i);
  assert.equal(missing.qty,1.111);
  assert.equal(missing.unit,'м²');
  assert.equal(missing.amount,null);
  assert.equal(missing.price,null);
  assert.equal(s.total,s.rows.reduce((sum,r)=>sum+r.amount,0));
 }
 assert.throws(()=>ctx.OtOrderPlanning.manualMaterialsPreview({order,source:source(variant)}));
 spec.parts[0].finish='white';
 assert.deepEqual(source(calc(order).variant),plain);
});

test('An archived rule cannot price a missing decor and manual prices stay with their own decor after reordering',()=>{
 const old=material('old','Подоконник Ясень','п.м.','sill');
 const purchase={id:1,kind:'purchase',orderId:42,materialId:old.id,price:200,qty:2,unit:old.unit};
 const {ctx,calc,source}=harness([old],[stock(old,650)],[purchase]);
 ctx.otDirectoryAPI={read:()=>({}),archived:(d,type,id)=>id===old.id};
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','Ясень',2000,300,1],['Группа 2','Орех',1500,300,2]]);
 const order={id:42};
 const base=source(calc(order,{sills}).variant);
 assert.equal(base.incomplete,true);
 assert.equal(base.missingMaterials.length,2);
 const ash=base.missingMaterials.find(m=>m.name.includes('Ясень'));
 const walnut=base.missingMaterials.find(m=>m.name.includes('Орех'));
 assert.ok(ash.costKey&&walnut.costKey);
 assert.notEqual(ash.costKey,walnut.costKey);
 assert.equal(ash.qty,2);
 assert.equal(walnut.qty,3);
 const changes={[ash.costKey]:{price:500}};
 const read=()=>source(calc({...order,normCostOverridesV1:{changes}},{sills:[...sills].reverse()}).variant);
 const partial=read();
 assert.equal(partial.incomplete,true);
 assert.equal(partial.total,base.total+100000);
 assert.equal(partial.missingMaterials.length,1);
 assert.equal(partial.missingMaterials[0].costKey,walnut.costKey);
 changes[walnut.costKey]={price:300};
 const full=read();
 assert.equal(full.incomplete,undefined);
 assert.equal(full.total,base.total+190000);
 assert.equal(full.rows.filter(r=>r.priceSource==='manual').length,2);
});

test('A sill-only order uses the assigned square metres and manual rate without sheet or labour costs',()=>{
 const sill=material('sill','Подоконник ПВХ','м²','sill');
 const panel=material('sheet','Лист ПВХ','лист','panel',1500);
 const {ctx,calc,source}=harness([sill,panel],[stock(sill,900),stock(panel,1500)]);
 const spec={rows:[],parts:[]};
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2]]);
 const order={id:42};
 const draft=source(calc(order,{spec,sills}).variant);
 assert.equal(draft.incomplete,true);
 assert.equal(draft.rows.length,0);
 assert.equal(draft.missingMaterials.length,1);
 const [row]=draft.missingMaterials;
 assert.equal(row.unit,'м²');
 assert.equal(row.qty,0.9);
 assert.equal(row.price,null);
 const changes={[row.costKey]:{price:600}};
 const read=()=>source(calc({...order,normCostOverridesV1:{changes}},{spec,sills}).variant);
 const priced=read();
 assert.equal(priced.incomplete,undefined);
 assert.equal(priced.rows.length,1);
 assert.equal(priced.rows[0].priceSource,'manual');
 assert.equal(priced.total,54000);
 sills[0].depth=400;
 const changed=read();
 assert.equal(changed.rows.length,1);
 assert.equal(changed.rows[0].qty,1.2);
 assert.equal(changed.total,72000);
});

test('Missing stock prices remain incomplete through changes, panel cost restored on entry, archival and integrity checks',()=>{
 const panel=material('sheet','Лист ПВХ','шт.','panel',1500);
 const foam=material('foam','Заполнитель','баллон','foam',4);
 const {calc,source,ctx}=harness([panel,foam]);
 const {variant}=calc();
 assert.equal(variant.panel,null);
 assert.equal(variant.missingMaterials.length,2);
 const changes={'panel:1500×3000':{price:1000},'material:foam':{qty:5}};
 const modified=calc({normCostOverridesV1:{changes}}).variant;
 assert.equal(modified.panel,modified.sheets.length*100000);
 assert.equal(source(modified).missingMaterials.length,1);
 assert.equal(source(modified).missingMaterials[0].qty,5);
 assert.throws(()=>calc({normCostOverridesV1:{changes:{'material:foam':{price:-2}}}}),/цен/);
 assert.throws(()=>ctx.OtR05Norms.rules([foam,{...foam,id:'duplicate'}]),/дважды/);
 assert.throws(()=>ctx.OtR05Norms.rules([material(2,'Клей','шт','glue',0)]),/норм/);
 assert.throws(()=>ctx.OtR05Norms.rules([material(2,'Ламинация','шт','lamination')]),/м²/);
 ctx.otDirectoryAPI={read:()=>({}),archived:(d,type,id)=>id==='foam'};
 assert.equal(calc().variant.missingMaterials.length,1);
});

test('No bound directory items preserves existing measured totals and known legacy prices',()=>{
 const {calc,ctx,spec}=harness();
 const order={importedTermsV1:{prices:{foam:700}}};
 const {variant}=calc(order);
 const current=ctx.OtOrderPlanning.compare(spec,order.importedTermsV1).variants[0];
 assert.equal(variant.total,current.total);
 assert.equal(variant.costs.find(r=>r.costKey==='material:foam').price,700);
 assert.equal(variant.missingMaterials,undefined);
});

test('Existing imported lamination keeps its material tag and historical price alongside the order purchase',()=>{
 const film=material('film','Ламинация цветных деталей','м²','lamination');
 const order={id:'a',importedCostsV1:[[film.name,film.unit,2,350]],
  importedMaterialRowsV1:[{name:film.name,unit:film.unit}]};
 const before=structuredClone(order);
 const {ctx}=harness([film],[stock(film,400)]);
 const plan=ctx.OtOrderPlanning.productionCostSource({order});
 assert.equal(plan.total,70000);
 assert.equal(plan.rows[0].category,'materials');
 const direct=ctx.OtR05Materials.snapshot(order).lookup(plan.rows[0]);
 assert.equal(direct.direct,true);
 assert.equal(direct.price,null);
 assert.equal(direct.deficit,2);
 assert.deepEqual(order,before);
});

test('A manually added material covers its measured line once, a separate expense with the same name does not',()=>{
 const {calc,source,ctx}=harness();
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','Декор',1500,300,2]]);
 const order={id:42,importedSillsV1:sills};
 const base=source(calc(order).variant);
 const [row]=base.missingMaterials;
 const added=[{id:'separate',name:row.name,unit:row.unit,qty:3,price:200,category:'Материалы'}];
 const read=()=>source(calc({...order,normCostOverridesV1:{added}}).variant);
 const full=read();
 assert.equal(full.incomplete,undefined);
 assert.equal(full.rows.filter(r=>r.name===row.name).length,1);
 assert.equal(full.total,base.total+60000);
 added[0].category='Прочие расходы';
 assert.equal(read().incomplete,true);
});

test('A measured sill and a manual line in equivalent metres create a single material plan on confirmation and replay',()=>{
 const sill=material('sill','Подоконник ПВХ','п.м.','sill');
 const purchase={id:1,kind:'purchase',orderId:42,materialId:sill.id,price:200,qty:3,unit:sill.unit};
 const journal=[purchase];
 const {ctx,calc,source}=harness([sill],[stock(sill,650)],journal);
 for(const file of ['order-finance-breakdown.js','constructor-journal.js'])
  runInNewContext(readFileSync(file,'utf8'),ctx);
 const spec={rows:[],parts:[]};
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2]]);
 const added=[{id:'manual',name:sill.name,unit:'м',qty:3,price:200,category:'Материалы'}];
 const order={id:42,name:'Пример',status:'Просчёт',normCostOverridesV1:{added},
  quoteDraftsV1:{mode:'simple',vat:0,simple:[['Монтаж подоконников','п.м.',3,800]]}};
 const before=structuredClone({order,journal});
 const costs=()=>source(calc(order,{spec,sills}).variant);
 const build=()=>ctx.OtConstructorJournal.build({db:{orders:[order],journal},order,
  cost:costs(),catalog:[sill],date:'2026-12-18'});
 const plan=build();
 assert.equal(plan.needs.length,1);
 assert.equal(plan.needs[0].materialId,sill.id);
 assert.equal(plan.needs[0].qty,3);
 assert.equal(plan.needs[0].amount,600);
 assert.equal(plan.works[0].constructorBudgetV1.cost,60000);
 assert.equal(plan.total,2400);
 assert.deepEqual({order,journal},before);
 journal.splice(0,journal.length,...plan.journal);
 order.status='В работе';
 const confirmed=structuredClone(journal);
 assert.equal(build(),null);
 assert.deepEqual(structuredClone(journal),confirmed);
 assert.equal(journal.filter(t=>t.kind==='materialPlan').length,1);
});

test('Manual sill cost resolves only the matching decor, category and dimension without a purchase',()=>{
 const {ctx,calc,source}=harness();
 const spec={rows:[],parts:[]};
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2]]);
 const row={id:'manual',name:'Подоконник ПВХ',unit:'м',qty:3,price:205,category:'Материалы'};
 const read=change=>source(calc({id:42,normCostOverridesV1:{added:[{...row,...change}]}},{spec,sills}).variant);
 for(const unit of ['м','п.м.','м/п','пог. м','метр','погонный метр']){
  const cost=read({unit});
  assert.equal(cost.incomplete,undefined,unit);
  assert.equal(cost.total,61500);
  assert.equal(cost.rows.length,1);
 }
 assert.equal(read({name:'  ПОДОКОННИК   ПВХ '}).incomplete,undefined);
 for(const change of [{unit:'м²'},{unit:'шт.'},{name:'Подоконник Декор'},{category:'Прочие расходы'}]){
  const cost=read(change);
  assert.equal(cost.incomplete,true);
  assert.equal(cost.missingMaterials.length,1);
  assert.equal(cost.missingMaterials[0].qty,3);
 }
});

test('Manual override keeps the directory unit and only the incoming quantity for this order, without changing either source',()=>{
 const sill=material('sill','Подоконник ПВХ','п.м.','sill');
 const purchase={id:1,kind:'purchase',orderId:42,materialId:sill.id,price:200,qty:1,unit:sill.unit};
 const journal=[purchase,{...purchase,id:2,qty:20,orderId:99,price:100}];
 const {ctx,calc,source}=harness([sill],[stock(sill,600)],journal);
 const spec={rows:[],parts:[]};
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2]]);
 const added=[{id:'one',name:'Подоконник   ПВХ',unit:'м',qty:3,price:205,category:'Материалы'}];
 const order={id:42,normCostOverridesV1:{added}};
 const before=structuredClone({order,journal});
 const {plan,variant}=calc(order,{spec,sills});
 const {rows,total}=source(variant);
 assert.equal(rows.length,1);
 assert.equal(rows[0].costKey,'added:one');
 assert.equal(rows[0].priceSource,'manual');
 assert.equal(rows[0].unit,sill.unit);
 assert.equal(rows[0].materialId,sill.id);
 assert.equal(total,61500);
 const info=ctx.OtR05Materials.snapshot(order).lookup(rows[0]);
 assert.equal(info.direct,true);
 assert.equal(info.incoming,1);
 assert.equal(info.deficit,2);
 const restored=ctx.OtOrderPlanning.applyMeasuredCostOverrides(plan.variants[0],{added:[]});
 assert.equal(restored.costs.length,1);
 assert.equal(restored.total,60000);
 assert.equal(restored.costs[0].priceSource,'order');
 assert.deepEqual({order,journal},before);
});
