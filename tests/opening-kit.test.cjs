const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning.js');
const m=require('../measure-model.js'),geometry=require('../measure-geometry.js');
const types=require('../project-window-types.js'),kit=require('../opening-kit.js');
function project(n=3){
 const db={schemaVersion:10,orders:[{id:'p',parent:null,name:'Учебный проект',status:'Новый замер'},
  {id:'child',parent:'p',status:'Просчёт',extra:{keep:true}}],journal:[]};
 if(!n)return db;
 return types.addMeasuredWindowType(db,'child',{id:'a',name:'Окно 1',mode:'simple',geometry:'rectangle',
  width:1200,height:1440,depth:200,count:n,parts:m.simpleParts(1200,1440,200)});
}
const sill={length:1510,depth:300},lg={wall:'laminated',film:'Дуб · TEST-A',brand:'LG Hausys',sillFilm:'Серый · TEST-B'};
const spec=db=>types.projectWindowSpecification(types.projectMeasurementRows(db,'child'),m,geometry.expand);
test('combined entry, alternate finish per copy and roundtrip keep one measured quantity and the links',()=>{
 const db=project(),before=structuredClone(db);
 const first=kit.add(db,'child','a',3,sill,lg,lg);
 const draft=kit.getDraft(first,'child');
 const second=draft.groups[0].items[1];
 kit.apply(second,{wall:'laminated',film:'Дуб · TEST-C',seam:'plaster'});
 const next=JSON.parse(JSON.stringify(kit.save(first,'child',draft)));
 types.validateWindowVariants(next);
 assert.deepEqual(db,before);
 const measured=spec(next),tops=measured.parts.filter(p=>p.side==='Верхняя');
 assert.equal(measured.parts.reduce((n,p)=>n+p.count,0),9);
 assert.deepEqual(tops.map(p=>[p.filmLG,p.copyNos]),[[lg.film,[1,3]],['Дуб · TEST-C',[2]]]);
 assert.equal(tops[1].cutPlanningV1.useProfile,false);
 assert.equal(tops[0].cutPlanningV1,undefined);
 assert.equal(next.orders[1].importedSillsV1.length,3);
 assert.equal(next.orders[1].importedSillsV1[1].material,'LG Hausys · Серый · TEST-B');
 assert.deepEqual(global.OtOrderPlanning.validateNormalizedSills(next.orders[1].importedSillsV1),next.orders[1].importedSillsV1);
 assert.deepEqual(kit.inherited(next,'child'),lg);
 assert.deepEqual(kit.save(next,'child',kit.getDraft(next,'child')),next);
 assert.deepEqual(next.journal,[]);
});
test('resize one real copy in an inherited catalog, keep peers, IDs, total and template settings',()=>{
 const db=kit.add(project(),'child','a',3,sill,lg);
 const draft=kit.getDraft(db,'child'),item=draft.groups[0].items[1];
 const split=kit.resize(db,'child',draft,item,{width:1780,height:1540,depth:215});
 const saved=kit.save(split,'child',draft);
 types.validateWindowVariants(saved);
 assert.deepEqual(spec(saved).rows.map(r=>[r.width,r.count]),[[1200,2],[1780,1]]);
 assert.deepEqual(saved.orders[0].windowTypes.map(t=>t.planned),[2,1]);
 assert.deepEqual(saved.orders[1].openingKitV1.items.map(i=>[i.id,i.no,i.sill]),db.orders[1].openingKitV1.items.map(i=>[i.id,i.no,i.sill]));
 assert.equal(saved.orders[1].extra.keep,true);
 assert.equal(db.orders[0].windowTypes.length,1);
});
test('sill alone has no slope, no guessed links to legacy records, incomplete finish differs from absence',()=>{
 const db=project(0);
 db.orders[1].importedSillsV1=[{label:'Зал',material:'Прежний',...sill,count:1}];
 const next=kit.add(db,'child',null,1,sill,{});
 assert.deepEqual(spec(next).parts,[]);
 const draft=kit.getDraft(next,'child');
 assert.deepEqual(draft.other,db.orders[1].importedSillsV1);
 assert.equal(draft.groups[0].items[0].sill.material,'Не выбрано');
 assert.equal(next.orders[1].importedSillsV1.length,2);
 const wall=kit.add(project(1),'child','a',1,null,{wall:'white'});
 assert.equal(wall.orders[1].importedSillsV1,undefined);
 assert.equal(spec(wall).parts.length,3);
 assert.throws(()=>kit.add(db,'child',null,1,{length:1,depth:0},{}));
 assert.throws(()=>kit.add(db,'child',null,1,sill,{brand:'LG Hausys'}));
});
test('reject orphaned or altered links, duplicate IDs and stale counts before commit',()=>{
 const db=kit.add(project(),'child','a',3,sill,lg);
 for(const change of [
  b=>b.orders[1].importedSillsV1.pop(),
  b=>b.orders[1].importedSillsV1[1].length++,
  b=>b.orders[0].windowAllocations[0].quantity--,
  b=>b.orders[1].openingKitV1.items[1].id=b.orders[1].openingKitV1.items[0].id,
  b=>b.orders[1].openingKitV1.items[1].copy=1]){
  const other=structuredClone(db);change(other);assert.throws(()=>types.validateWindowVariants(other));
 }
 assert.doesNotThrow(()=>types.validateWindowVariants(db));
});
test('no change to approved quote, posted facts, completed or stock-bound order',()=>{
 for(const patch of [{quoteVersionsV1:[{version:1,total:10}]},{status:'Закрыто'},{reviewStockLinksV1:[{}]},{commercialOffer:{}},{}]){
  const db=project(1);Object.assign(db.orders[1],patch);if(!Object.keys(patch).length)db.journal.push({orderId:'child'});
  const before=structuredClone(db);assert.throws(()=>kit.add(db,'child','a',1,sill,lg),/черновике/);assert.deepEqual(db,before);
 }
});

function siblings(n=3){
 const db=project(n);
 db.orders.push({id:'dst',parent:'p',status:'Просчёт'});
 return db;
}
test('DEV-006 P0: transfer a chosen opening, not an adjacent one, with its complete sill and stable number',()=>{
 const db=kit.add(siblings(),'child','a',3,sill,lg);
 const first=db.orders[1],items=first.openingKitV1.items;
 first.importedSillsV1.push({label:'Отдельный',material:'Белый',length:900,depth:200,count:1});
 const before=structuredClone(db),move=types.transferProjectWindowAllocation;
 assert.throws(()=>move(db,'child','dst','a',1),/Выберите номера/);
 const next=move(db,'child','dst','a',1,null,[items[1].id]);
 assert.deepEqual(next.orders[1].openingKitV1.items, [items[0],{...items[2],copy:2}]);
 assert.deepEqual(next.orders[2].openingKitV1.items,[{...items[1],copy:1}]);
 assert.deepEqual(next.orders[2].importedSillsV1,[items[1].sill]);
 assert.deepEqual(next.orders[1].importedSillsV1,[items[0].sill,items[2].sill,first.importedSillsV1.at(-1)]);
 assert.equal(next.journal,db.journal);
 assert.deepEqual(db,before);
 types.validateWindowVariants(JSON.parse(JSON.stringify(next)));
 assert.equal(spec(next).parts.reduce((sum,p)=>sum+p.count,0),6);
 assert.equal(types.projectMeasurementRows(next,'dst')[0].count,1);
 assert.throws(()=>move(next,'child','dst','a',1,null,[items[1].id]),/Выберите номера|больше не входит/);
 const all=move(next,'child','dst','a',2);
 assert.deepEqual(all.orders[2].openingKitV1.items.map(i=>[i.id,i.no]),[items[1],items[0],items[2]].map(i=>[i.id,i.no]));
 assert.deepEqual(all.orders[1].importedSillsV1,[first.importedSillsV1.at(-1)]);
 types.validateWindowVariants(all);
});
test('DEV-006 P0: conflicting marks, confirmed plans and posted facts prevent physical transfer without any mutation',()=>{
 for(const guard of [
  b=>b.journal.push({id:'fact',orderId:'child',kind:'stockOut',done:true}),
  b=>b.journal.push({id:'cash',orderId:'dst',kind:'paymentIn',done:true}),
  b=>b.orders[1].quoteVersionsV1=[{version:1}],
  b=>b.orders[2].reviewStockLinksV1=[{}],
  b=>b.orders[0].jointEstimateV1={status:'confirmed',snapshot:{keep:true}},
  b=>b.orders[0].jointQuoteVersionsV1=[{version:1}],
  b=>b.orders[2].importedSillsV1=[{label:'Проём №1',material:'Прежний',...sill,count:1}],
 ]){
  const db=kit.add(siblings(1),'child','a',1,sill,lg);
  guard(db);
  const before=structuredClone(db);
  assert.throws(()=>types.transferProjectWindowAllocation(db,'child','dst','a',1),/Перенос/);
  assert.deepEqual(db,before);
 }
});
test('DEV-006 P0: rebind to the destination variant without replacing its independently edited configuration',()=>{
 let db=siblings(4);
 db=types.transferProjectWindowAllocation(db,'child','dst','a',2);
 db=types.updateProjectWindowVariant(db,'child','a',{id:'opt',name:'А',quantity:1,cuttingMaterial:'laminated'});
 db=types.updateProjectWindowVariant(db,'dst','a',{id:'opt',name:'Б',quantity:1,cuttingMaterial:'white'});
 const sourceVariant=types.projectBaseMeasurementRows(db,'child')[1];
 db=kit.add(db,'child',sourceVariant.id,1,sill,lg);
 const original=db.orders[1].openingKitV1.items.find(i=>i.rowId===sourceVariant.id);
 const next=types.transferProjectWindowAllocation(db,'child','dst','a',1,'opt',[original.id]);
 const moved=next.orders[2].openingKitV1.items[0];
 assert.deepEqual(moved,{...original,rowId:JSON.stringify(['window-variant','a','opt~2']),copy:1});
 assert.deepEqual(types.projectBaseMeasurementRows(next,'dst').map(r=>[r.name,r.count]),[['Окно 1',1],['Окно 1 · Б',1],['Окно 1 · А',1]]);
 types.validateWindowVariants(next);
});

test('edit inherited depths without freezing defaults or replacing the sill label, number or template metadata',()=>{
 const db=kit.add(project(),'child','a',3,sill,lg);
 db.orders[0].cuttingSettings={cuttingMaterial:'white',cutPlanningV1:{length:50,depth:20}};
 const type=db.orders[0].windowTypes[0];
 Object.assign(type.geometry,{comment:'Проверить',customField:{keep:1},cutPlanningV1:{length:35}});
 db.orders[1].openingKitV1.items[1].sill.label=db.orders[1].importedSillsV1[1].label='П-07';
 const before=structuredClone(db),draft=kit.getDraft(db,'child'),{row,items}=draft.groups[0];
 const seed=kit.editableType(db,'child',row);
 assert.deepEqual(seed.cutPlanningV1,{length:35});assert.equal(row.cutPlanningV1.depth,20);
 seed.mode='advanced';seed.parts[1].depth=275;seed.comment='overwrite';seed.cuttingMaterial='laminated';
 items[1].sill=kit.linkedSill(items[1],1720,320);
 const saved=kit.save(kit.reshape(db,'child',draft,items[1],seed),'child',draft);
 types.validateWindowVariants(saved);
 const [first,second]=saved.orders[0].windowTypes;
 assert.deepEqual(first.geometry,type.geometry);assert.equal(second.geometry.comment,'Проверить');
 assert.deepEqual(second.geometry.customField,{keep:1});assert.equal(second.geometry.cuttingMaterial,undefined);
 assert.equal(second.geometry.depth,undefined);assert.deepEqual(second.geometry.cutPlanningV1,{length:35});
 assert.deepEqual(second.geometry.parts.map(p=>p.depth),[200,275,200]);
 assert.deepEqual(saved.orders[1].openingKitV1.items.map(i=>[i.id,i.no,i.sill.label]),db.orders[1].openingKitV1.items.map(i=>[i.id,i.no,i.sill.label]));
 assert.equal(saved.orders[1].importedSillsV1[1].length,1720);
 assert.equal(spec(saved).parts.reduce((n,p)=>n+p.count,0),9);
 assert.deepEqual(db,before);
});

test('reject invalid, unbound, posted or empty edits before changing peers, ignore mode-only changes',()=>{
 const db=kit.add(project(),'child','a',3,sill,lg),draft=kit.getDraft(db,'child'),{row,items}=draft.groups[0];
 const before=structuredClone({db,draft});
 const seed=kit.editableType(db,'child',row);seed.mode='advanced';
 const apply=edit=>kit.reshape(db,'child',draft,items[1],edit);
 assert.equal(apply(seed),db);
 for(const patch of [{id:'wrong'},{count:2},{parts:[]},{parts:[{length:1,depth:0}]},{parts:[{depth:20,length:4200}]},
   {parts:seed.parts.map(p=>({...p,enabled:false}))},{mode:'custom',nodes:[]},{parts:[{depth:20,length:50,pieces:[{length:20}]}]}])
  assert.throws(()=>apply({...seed,...patch}));
 assert.throws(()=>kit.reshape(db,'child',draft,{...items[1]},seed));
 assert.deepEqual({db,draft},before);
 for(const i of [0,1]){
  const locked=structuredClone(db);
  locked.journal.push({orderId:locked.orders[i].id});
  assert.equal(kit.editableType(locked,'child',row),null);
  assert.throws(()=>kit.reshape(locked,'child',draft,items[1],seed));
 }
 assert.deepEqual({db,draft},before);
});

test('one custom contour recalculates from nodes, retains a disabled bottom, and does not change quantity',()=>{
 const db=kit.add(project(),'child','a',3,sill,lg),draft=kit.getDraft(db,'child'),{row,items}=draft.groups[0];
 const seed=kit.editableType(db,'child',row);
 seed.nodes=m.constructorNodes(seed,()=>crypto.randomUUID());seed.mode='custom';
 seed.nodes[1].x=1280;seed.nodes[1].depth=254;
 const result=kit.save(kit.reshape(db,'child',draft,items[0],seed),'child',draft);
 types.validateWindowVariants(result);
 const g=result.orders[0].windowTypes[1].geometry;
 assert.deepEqual(g.nodes,JSON.parse(JSON.stringify(seed.nodes)));assert.equal(g.parts[0].length,1280);
 assert.equal(g.parts[1].depth,254);assert.equal(g.parts[2].enabled,false);
 assert.equal(spec(result).parts.reduce((n,p)=>n+p.count,0),9);
 assert.deepEqual(result.orders[1].importedSillsV1,db.orders[1].importedSillsV1);
});

test('one remeasured sketch updates linked labour without rewriting the quoted price or journal',()=>{
 require('node:vm').runInThisContext(require('node:fs').readFileSync(require.resolve('../order-planning-shared.js'),'utf8'));
 const plan=globalThis.OtOrderPlanning;
 const db=kit.add(project(),'child','a',3,{length:1650,depth:300},{wall:'white'});
 const order=db.orders[1];
 order.importedCostsV1=[['Монтаж откосов','п.м.',1,300],['Монтаж подоконников','п.м.',1,400]];
 const groups=plan.costMeasurementGroups(order,spec(db));
 order.importedCostLinksV1=order.importedCostsV1.map(([name,unit],i)=>({name,unit,
  source:groups.find(g=>g.label.includes(i?'Подоконники':'основная ставка')).id}));
 order.quoteDraftsV1={mode:'simple',simple:[['Откосы','п.м.',12.24,1000]],extended:[],fee:0,vat:0};
 const before=structuredClone(db),draft=kit.getDraft(db,'child'),{row,items}=draft.groups[0];
 const seed=kit.withDimensions(kit.editableType(db,'child',row),{width:1400,height:1440,depth:200});
 seed.mode='advanced';seed.parts[1].depth=275;
 items[1].sill=kit.linkedSill(items[1],1820,300);
 const cost=d=>plan.productionCostSource({order:d.orders[1],spec:spec(d)}).total;
 assert.equal(cost(db),565200);
 const next=kit.save(kit.reshape(db,'child',draft,items[1],seed),'child',draft);
 types.validateWindowVariants(next);
 const after=next.orders[1];
 assert.deepEqual(plan.linkedImportedCosts(after,spec(next)).map(r=>r[2]),[12.44,5.12]);
 assert.equal(cost(next),578000);
 assert.equal(plan.orderQuote(after).total,12240);
 assert.deepEqual(after.quoteDraftsV1,order.quoteDraftsV1);
 assert.deepEqual(after.importedCostsV1,order.importedCostsV1);
 assert.deepEqual(after.openingKitV1.items.map(i=>i.id),order.openingKitV1.items.map(i=>i.id));
 for(const i of [0,2])assert.deepEqual(after.importedSillsV1[i],order.importedSillsV1[i]);
 assert.deepEqual(next.journal,db.journal);
 assert.deepEqual(db,before);
});

test('reordered shape fields do not split an opening, but changed segment order does',()=>{
 const db=kit.add(project(2),'child','a',2,sill,lg);
 const g=db.orders[0].windowTypes[0].geometry;
 g.mode='advanced';
 g.parts[2].pieces=[{length:700,depth:220},{length:500,depth:250}];
 const draft=kit.getDraft(db,'child'),{row,items}=draft.groups[0],seed=kit.editableType(db,'child',row);
 const before=structuredClone(draft);
 const old=seed.parts[2];
 seed.parts[2]={pieces:old.pieces.map(({length,depth})=>({depth,length})),...Object.fromEntries(Object.entries(old).filter(([k])=>k!=='pieces').reverse())};
 assert.equal(kit.reshape(db,'child',draft,items[1],seed),db);
 assert.deepEqual(draft,before);
 seed.parts[2].pieces.reverse();
 const next=kit.save(kit.reshape(db,'child',draft,items[1],seed),'child',draft);
 assert.deepEqual(next.orders[0].windowTypes.map(t=>t.planned),[1,1]);
 assert.deepEqual(next.orders[0].windowTypes.map(t=>t.geometry.parts[2].pieces.map(p=>p.length)),[[700,500],[500,700]]);
 assert.deepEqual(next.orders[1].importedSillsV1,db.orders[1].importedSillsV1);
 assert.deepEqual(next.journal,db.journal);
});

test('one bottom per opening, switching to the fourth slope removes only its own sill and preserves the film',()=>{
 const raw=project(1),order=raw.orders[1],legacy={label:'Отдельный',material:'Без привязки',length:720,depth:300,count:2};
 order.importedSillsV1=[legacy];
 const db=kit.add(raw,'child','a',1,sill,lg),before=structuredClone(db);
 const draft=kit.getDraft(db,'child'),{row,items:[one]}=draft.groups[0];
 const seed=kit.editableType(db,'child',row);
 seed.mode='advanced';seed.geometry='square';seed.parts=m.simpleParts(1200,1440,200,true);
 assert.throws(()=>kit.reshape(db,'child',draft,one,seed),/нижний откос/);
 kit.removeSill(one);
 const next=kit.save(kit.reshape(db,'child',draft,one,seed),'child',draft);
 assert.deepEqual(next.orders[1].importedSillsV1,[legacy]);
 const copy=next.orders[1].openingKitV1.items[0];
 assert.equal(copy.id,before.orders[1].openingKitV1.items[0].id);
 assert.deepEqual(copy.choice,{wall:lg.wall,film:lg.film});
 assert.equal(spec(next).parts.length,4);
 assert.throws(()=>kit.add(next,'child',copy.rowId,1,sill,lg),/нижний откос/);
 assert.deepEqual(db,before);
 const only=kit.add(project(0),'child',null,1,sill,lg);
 assert.throws(()=>kit.removeSill(only.orders[1].openingKitV1.items[0]),/единственное/);
});
test('a contour only counts the enabled horizontal lower edge',()=>{
 const nodes=[{x:0,y:0},{x:1200,y:0},{x:1200,y:1400,enabled:false},{x:0,y:1400}];
 assert.equal(kit.hasLowerSlope({mode:'custom',nodes}),false);
 nodes[2].enabled=true;
 assert.equal(kit.hasLowerSlope({mode:'custom',nodes}),true);
});
