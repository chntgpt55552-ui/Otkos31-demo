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
