'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
require('../order-planning.js');
const kit=require('../opening-kit.js'),types=require('../project-window-types.js'),m=require('../measure-model.js');
const {pack}=require('../cutting-engine.js'),{expand}=require('../measure-geometry.js');
const order=(id,parent,name=id)=>({id,parent,name,status:'Замеры'});
const row=(id,height,width,depth,count)=>({id,name:'Окно '+id,mode:'simple',geometry:'rectangle',
 width,height,depth,count,parts:m.simpleParts(width,height,depth)});
const itemList=(db,id)=>db.orders.find(o=>o.id===id).openingKitV1?.items??[];
const numbers=(db,id)=>itemList(db,id).map(i=>i.no).sort((a,b)=>a-b);
function sample(){
 let db={schemaVersion:10,journal:[],orders:[order('root',null,'Объект'),order('a','root','Этаж 1'),
  order('b','root','Этаж 2'),order('hall','b','Зал'),order('other',null),order('other-1','other')]};
 const data=[[1420,1200,210,13],[1420,2200,210,1],[1450,2200,450,1],[1420,1210,450,8]];
 data.forEach((v,i)=>{db=types.addMeasuredWindowType(db,'root',row(String(i+1),...v));});
 const draft=kit.getDraft(db,'root');
 for(const item of draft.kit.items){
  if(item.no<=8)kit.apply(item,{wall:'white'});
  else kit.apply(item,{wall:'laminated',film:'Дуб'});
  if(item.no%2===0)item.sill=kit.linkedSill(item,1500,300);
 }
 return kit.save(db,'root',draft);
}
test('UX-04: project choices include the root and siblings, skip archived branches and independent catalogs',()=>{
 let db=sample();
 db.orders.push({...order('closed','root'),archived:true},order('inside','closed'),order('nested','root'),order('deep','nested'));
 db.orders.at(-2).windowTypes=[{id:'separate',planned:0}];
 assert.deepEqual(kit.projectChoices(db,'a'),[{id:'root',name:'Объект'},{id:'b',name:'Этаж 2'},{id:'hall',name:'Зал'}]);
 assert.deepEqual(kit.projectChoices(db,'inside'),[]);
 assert.deepEqual(kit.projectChoices(db,'deep'),[{id:'nested',name:'nested'}]);
 assert.deepEqual(kit.projectChoices(db,'hall').map(p=>p.id),['root','a','b']);
 for(const target of ['other','other-1','closed','inside','nested','deep','root','absent'])
  assert.throws(()=>kit.assignProject(db,'root',target,[itemList(db,'root')[0].id]),/доступный проект/);
 db.orders[0].archived=true;
 assert.deepEqual(kit.projectChoices(db,'a'),[]);
 assert.throws(()=>kit.assignProject(db,'root','a',[itemList(db,'root')[0].id]));
});
test('UX-04: 23 windows, mixed selection and return preserve physical identity, material, sills and 95.06 metres',()=>{
 const db=sample(),before=structuredClone(db),selected=[2,4,13,14,15,20,22];
 const ids=itemList(db,'root').filter(i=>selected.includes(i.no)).map(i=>i.id);
 const next=JSON.parse(JSON.stringify(kit.assignProject(db,'root','hall',ids)));
 assert.deepEqual(db,before);
 assert.deepEqual(numbers(next,'hall'),selected);
 assert.equal(numbers(next,'root').length,16);
 assert.equal(next.orders[3].importedSillsV1.length,5);
 assert.equal(next.orders[0].importedSillsV1.length,6);
 assert.deepEqual(next.orders[0].windowTypes,db.orders[0].windowTypes);
 assert.deepEqual(next.journal,db.journal);
 types.validateWindowVariants(next);
 const all=['root','hall'].flatMap(id=>types.projectMeasurementRows(next,id));
 assert.equal(all.reduce((s,r)=>s+r.count,0),23);
 assert.equal(all.reduce((s,r)=>s+r.count*(2*r.height+r.width),0),95060);
 assert.deepEqual(all.filter(r=>r.cuttingMaterial==='white').reduce((s,r)=>s+r.count,0),8);
 assert.throws(()=>kit.assignProject(next,'root','hall',ids),/больше не входит/);
 const restored=kit.assignProject(next,'hall','root',ids);
 types.validateWindowVariants(restored);
 const stable=b=>itemList(b,'root').map(({copy,...i})=>i).sort((a,b)=>a.no-b.no);
 assert.deepEqual(stable(restored),stable(db));
 assert.deepEqual(numbers(restored,'hall'),[]);
});
test('UX-04: variant and base allocation move together without merging conflicting destination variants',()=>{
 let db=sample();
 db=kit.assignProject(db,'root','b',[itemList(db,'root')[12].id]);
 delete db.orders[0].openingKitV1;
 delete db.orders[0].importedSillsV1;
 db=types.updateProjectWindowVariant(db,'root','1',{id:'opt',name:'Ламинация',quantity:4,cuttingMaterial:'laminated'});
 db=types.updateProjectWindowVariant(db,'b','1',{id:'opt',name:'Белые',quantity:1,cuttingMaterial:'white'});
 db.orders[2].openingKitV1.items[0].rowId=types.projectBaseMeasurementRows(db,'b')[0].id;
 const d=kit.getDraft(db,'root');
 const base=d.groups.find(g=>g.row.id==='1').items[0],variant=d.groups.find(g=>g.row.cuttingMaterial==='laminated').items[1];
 db=kit.save(db,'root',d);
 const next=kit.assignProject(db,'root','b',[variant.id,base.id]);
 types.validateWindowVariants(next);
 const index=new Map(types.projectBaseMeasurementRows(next,'b').map(r=>[r.id,r]));
 const moved=itemList(next,'b');
 assert.equal(index.get(moved.find(i=>i.id===variant.id).rowId).cuttingMaterial,'laminated');
 assert.equal(moved.find(i=>i.id===base.id).rowId,'1');
 assert.equal(index.get(moved[0].rowId).cuttingMaterial,'white');
});
test('UX-04: a conflict in the second type or protected facts cannot store a partial transfer',()=>{
 for(const guard of [
  b=>b.orders[1].importedSillsV1=[{label:'Проём №14',length:1200,depth:300,material:'Отдельный',count:1}],
  b=>b.orders[1].reviewStockLinksV1=[{}],
  b=>b.orders[1].quoteVersionsV1=[{}],
  b=>b.orders[0].jointEstimateV1={status:'confirmed'},
  b=>b.journal.push({done:true,orderId:'root',kind:'stockOut'}),
 ]){
  const db=sample(),items=itemList(db,'root');
  guard(db);const before=structuredClone(db);
  assert.throws(()=>kit.assignProject(db,'root','a',[items[1].id,items[13].id]),/Перенос/);
  assert.deepEqual(db,before);
 }
});
test('UX-04: invalid selection, sill alone and legacy geometry without a catalog binding are rejected',()=>{
 const db=kit.add(sample(),'root',null,1,{length:1500,depth:300},{}),items=itemList(db,'root');
 const first=items[0].id,before=structuredClone(db);
 for(const ids of [undefined,[],first,[first,first],[first,'missing'],[first,items.at(-1).id]])
  assert.throws(()=>kit.assignProject(db,'root','a',ids));
 assert.deepEqual(db,before);
 const raw={journal:[],orders:[{...order(1,null),windowTypes:[row('old',1200,1400,210,1)]},order(2,1)]};
 const old=kit.save(raw,1,kit.getDraft(raw,1));
 assert.deepEqual(kit.projectChoices(old,'1'),[{id:'2',name:'2'}]);
 assert.throws(()=>kit.assignProject(old,1,2,[itemList(old,1)[0].id]),/каталоге/);
});
test('UX-04: browser scripts resolve native catalog helpers without CommonJS',()=>{
 const ctx=vm.createContext({structuredClone,crypto});
 for(const name of ['project-window-types','opening-kit','order-planning'])
  vm.runInContext(fs.readFileSync(require.resolve('../'+name+'.js'),'utf8'),ctx);
 const db=sample(),ids=itemList(db,'root').slice(0,13).map(i=>i.id);
 const next=ctx.OtOpeningKit.assignProject(db,'root','a',ids);
 assert.deepEqual(numbers(JSON.parse(JSON.stringify(next)),'a'),Array.from({length:13},(_,i)=>i+1));
 assert.equal(itemList(next,'root').length,10);
 assert.equal(itemList(db,'root').length,23);
});
test('DEV-006: cut marks follow the numbered openings after transfers, reordered finishes and JSON reload',()=>{
 let db=sample();
 const selected=[2,4,13,14,15,20,22];
 const ids=itemList(db,'root').filter(i=>selected.includes(i.no)).map(i=>i.id);
 db=kit.assignProject(db,'root','hall',ids);
 const draft=kit.getDraft(db,'hall');
 kit.apply(draft.kit.items.find(i=>i.no===4),{wall:'laminated',film:'Дуб'});
 kit.apply(draft.kit.items.find(i=>i.no===13),{wall:'white'});
 db=JSON.parse(JSON.stringify(kit.save(db,'hall',draft)));
 function check(project){
  const source=db.orders.find(o=>o.id===project).openingKitV1;
  const spec=types.projectWindowSpecification(types.projectMeasurementRows(db,project),m,expand);
  const before=structuredClone({source,spec});
  const parts=kit.withOpeningNumbers(spec,source);
  if(project==='hall'){
   assert.deepEqual(parts[0].copyNos,[1,3]);
   assert.deepEqual(parts[0].openingNos,[2,13]);
  }
  const result=pack(JSON.parse(JSON.stringify(parts)));
  assert.deepEqual({source,spec},before);
  assert.deepEqual(result.unplaced,[]);
  const actual=result.sheets.flatMap(s=>s.parts);
  assert.equal(actual.length,source.items.length*3);
  for(const item of source.items){
   const group=actual.filter(p=>p.openingNo===item.no);
   assert.deepEqual(group.map(p=>p.side).sort(),['Верхняя','Левая','Правая']);
   assert.ok(group.every(p=>p.copy===item.copy&&p.finish===item.choice.wall&&
     p.windowId==='Окно '+item.rowId&&!('openingNos' in p)));
  }
 }
 check('hall');
 db=kit.assignProject(db,'hall','root',ids);
 check('root');
});
test('DEV-006: disabled sides, segments and unlinked copies preserve the stock slot and legacy data',()=>{
 const w=row('old',1400,1200,200,3);
 w.parts[0].enabled=false;
 w.parts[1].pieces=[{length:800},{length:600}];
 const spec=types.projectWindowSpecification([w],m,expand);
 const link={rowId:'old',copy:2,no:1201};
 assert.equal(kit.withOpeningNumbers(spec),spec.parts);
 assert.equal(kit.withOpeningNumbers(spec,{items:[{no:9,sill:{}}]}),spec.parts);
 assert.equal(kit.withOpeningNumbers(spec,{items:[{...link,rowId:'other'}]}),spec.parts);
 const numbered=kit.withOpeningNumbers(spec,{items:[link]});
 assert.equal(numbered.length,3);
 for(const p of numbered)assert.deepEqual(p.openingNos,[null,1201,null]);
 const skipped=pack(numbered,{width:500,height:100}).unplaced;
 assert.equal(skipped.length,9);
 assert.ok(skipped.every(p=>p.copy===2?p.openingNo===1201:!('openingNo' in p)));
 assert.throws(()=>kit.withOpeningNumbers({...spec,parts:spec.parts.slice(1)},{items:[link]}),/сопоставить/);
 assert.throws(()=>kit.withOpeningNumbers(spec,{items:[link,{...link,no:9}]}),/номера/);
 for(const invalid of [[1,2],[-1,null,3],[2,null,2],[null,'7',null],false])
  assert.throws(()=>pack([{...numbered[0],openingNos:invalid}]),/номера проёмов/);
});

test('joint plans preserve the 23 openings and project labels in both formats without changing placement or cost',()=>{
 const db=sample(),selected=[2,4,13,14,15,20,22];
 const ids=itemList(db,'root').filter(i=>selected.includes(i.no)).map(i=>i.id);
 const next=kit.assignProject(db,'root','hall',ids),snapshot=structuredClone(next);
 const shared=vm.runInNewContext(fs.readFileSync('order-planning-shared.js','utf8')+';OtOrderShared');
 const rows=[],parts=[],plain=[],expected=new Map();
 for(const orderId of ['root','hall']){
  const spec=types.projectWindowSpecification(types.projectMeasurementRows(next,orderId),m,expand);
  const items=itemList(next,orderId);
  for(const item of items)expected.set(item.no,[orderId,item.copy]);
  const include=p=>({...p,orderId,windowId:orderId+' / '+p.windowId});
  rows.push(...spec.rows);plain.push(...spec.parts.map(include));
  parts.push(...kit.withOpeningNumbers(spec,{items}).map(include));
 }
 const options=globalThis.OtOrderPlanning.terms();
 const run=parts=>JSON.parse(JSON.stringify(globalThis.OtOrderPlanning.compare({rows,parts},options,shared)));
 const original=run(plain),numbered=run(parts);
 assert.equal(numbered.variants.length,2);
 for(const [index,variant] of numbered.variants.entries()){
  const base=original.variants[index];
  assert.ok(variant.sheets?.length,variant.error);
  assert.deepEqual(variant.costs,base.costs);assert.equal(variant.total,base.total);
  const positions=v=>v.sheets.map(s=>s.parts.map(({id,x,y,w,h,orderId})=>[id,x,y,w,h,orderId]));
  assert.deepEqual(positions(variant),positions(base));
  const all=variant.sheets.flatMap(s=>s.parts);
  assert.equal(all.length,69);
  for(const [no,ref] of expected){
   const three=all.filter(p=>p.openingNo===no);
   assert.deepEqual(three.map(p=>p.side).sort(),['Верхняя','Левая','Правая']);
   for(const p of three){
    assert.deepEqual([p.orderId,p.copy],ref);assert.ok(p.windowId.startsWith(ref[0]+' / '));
    assert.equal(p.w*p.h,p.length*p.depth);
   }
  }
 }
 assert.deepEqual(next,snapshot);
});

test('joint plans notice equal-size opening exchanges and keep legacy snapshots readable',()=>{
 const html=fs.readFileSync('index.html','utf8'),database=sample();
 const extract=html.slice(html.indexOf('function otJointOpeningRefs('),html.indexOf('function otJointCutPreview('));
 const ctx=vm.createContext({database,otProjectSpec:id=>types.projectWindowSpecification(types.projectMeasurementRows(database,id),m,expand)});
 vm.runInContext(extract,ctx);
 const orders=database.orders.slice(0,1),saved=ctx.otJointSnapshot(orders);
 const [p]=JSON.parse(saved);
 assert.equal(p.openingRefsV1.length,23);
 assert.equal(ctx.otJointMeasurementsMatch(p),true);
 const {openingRefsV1,...plain}=p,old=JSON.stringify([plain]);
 assert.equal(ctx.otJointSnapshot(orders,old),old);
 const items=itemList(database,'root');
 items.reverse();orders[0].name='Новое название объекта';
 assert.equal(ctx.otJointSnapshot(orders,saved),saved);
 [items[0].copy,items[1].copy]=[items[1].copy,items[0].copy];
 assert.equal(ctx.otJointMeasurementsMatch(p),false);
 assert.notEqual(ctx.otJointSnapshot(orders,saved),saved);
 assert.equal(ctx.otJointMeasurementsMatch(plain),true);
});
