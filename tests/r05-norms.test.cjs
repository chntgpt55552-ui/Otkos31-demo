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
 const spec={rows:[{count:5}],parts:[{windowId:'Тип 1',side:'Верхняя',length:1000,depth:200,count:5,finish:'laminated'}]};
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
 const {calc,source,ctx}=harness([sill,film],[stock(sill,800),stock(film,400)],[purchase,expense]);
 const sills=ctx.OtOrderPlanning.validateSills([['Группа 1','ПВХ',1500,300,2],['Группа 2','другой',1500,300,5]]);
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
