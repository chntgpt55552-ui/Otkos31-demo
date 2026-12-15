const {test}=require('node:test');const assert=require('node:assert/strict');
const {summarizeWindowTypes:s}=require('../project-window-types.js');
const orders=[{id:'h'},{id:'l',parent:'h'},{id:'f',parent:'l'},{id:'r',parent:'h'},{id:'c'}];
const types=[145,34,67,17].map((planned,i)=>({id:i+1,planned}));
test('hospital allocation counts each direct allocation once',()=>{const r=s(orders,'h',types,[{projectId:'f',typeId:1,quantity:100},{projectId:'r',typeId:1,quantity:45}]);assert.equal(r[0].remaining,0);assert.equal(r.reduce((n,t)=>n+t.planned,0),263);});
test('reject overflow, duplicates, foreign projects and invalid quantity',()=>{for(const a of [[{projectId:'f',typeId:1,quantity:146}],[{projectId:'c',typeId:1,quantity:1}],[{projectId:'f',typeId:1,quantity:0.5}],[{projectId:'f',typeId:1,quantity:1},{projectId:'f',typeId:1,quantity:2}]])assert.throws(()=>s(orders,'h',types,a));});
test('bottom-up unplanned type in cottage',()=>assert.deepEqual(s(orders,'c',[{id:1}],[{projectId:'c',typeId:1,quantity:3}]),[{typeId:'1',planned:null,allocated:3,remaining:null}]));

const {setWindowAllocation:set,snapshotWindowType:snapshot}=require('../project-window-types.js');
test('edit allocation atomically with arbitrary project names',()=>{const tree=orders.map(o=>({...o,name:'Произвольное название'}));const a=[{projectId:'f',typeId:'1',quantity:100}];assert.throws(()=>set(tree,'h',types,a,{projectId:'r',typeId:1,quantity:46}));assert.equal(a.length,1);const b=set(tree,'h',types,a,{projectId:'f',typeId:1,quantity:90});assert.equal(s(tree,'h',types,b)[0].remaining,55);assert.equal(a[0].quantity,100);assert.deepEqual(set(tree,'h',types,b,{projectId:'f',typeId:1,quantity:0}),[]);});
test('completed geometry snapshot does not follow later type edits',()=>{const t={id:1,revision:1,geometry:{depth:200}};const old=snapshot(t);t.geometry.depth=300;t.revision++;assert.equal(old.geometry.depth,200);assert.equal(old.revision,1);});

const {projectWindowCatalog:catalog,updateProjectWindowAllocation:update}=require('../project-window-types.js');
test('nested project inherits catalog and updates owner without touching journal',()=>{const db={orders:orders.map(o=>o.id==='h'?{...o,windowTypes:types}:o),journal:[{id:'posted'}]};assert.equal(catalog(db,'f').rootId,'h');const next=update(db,'f',1,10);assert.equal(catalog(next,'r').allocations[0].quantity,10);assert.equal(catalog(db,'f').allocations.length,0);assert.equal(next.journal,db.journal);assert.throws(()=>update(next,'c',1,1));});

const {addProjectWindowType:add}=require('../project-window-types.js');
test('create type only in catalog owner, reject duplicate and invalid plan',()=>{const db={orders,journal:[]};const next=add(db,'h',{id:'t',name:'Тип 1',planned:145});assert.equal(catalog(next,'f').types[0].planned,145);assert.equal(catalog(db,'h').types.length,0);assert.throws(()=>add(next,'f',{id:'x',name:'Тип 2'}));assert.throws(()=>add(next,'h',{id:'t',name:'Повтор'}));assert.throws(()=>add(next,'h',{id:'x',name:'Тип 2',planned:-1}));});

const {projectMeasurementRows:measurements}=require('../project-window-types.js');
test('cutting uses local measurements with only the current allocation of each inherited type',()=>{
 const individual={id:'single',name:'Индивидуальное',count:1,geometry:'rectangle',parts:[{length:480,depth:210}]};
 const geometry={mode:'advanced',geometry:'rectangle',parts:[{length:1600,depth:370}]};
 const types=[{id:'t',name:'Тип 1',planned:145,revision:2,geometry},
  {id:'empty',name:'Ещё без замера',planned:12,revision:1,geometry:null}];
 const allocations=[{projectId:'f',typeId:'t',quantity:17},{projectId:'r',typeId:'t',quantity:30}];
 const db={orders:orders.map(o=>o.id==='h'?{...o,windowTypes:types,windowAllocations:allocations}:
  o.id==='f'?{...o,windowTypes:[individual]}:o),journal:[]};
 assert.equal(catalog(db,'f').rootId,'h');
 assert.deepEqual(measurements(db,'f'),[individual,{...geometry,id:'t',name:'Тип 1',count:17}]);
 assert.equal(measurements(db,'r')[0].count,30);
 assert.deepEqual(measurements(db,'h'),[]);
 assert.deepEqual(measurements(db,'l'),[]);
 assert.throws(()=>measurements(update(db,'f','empty',1),'f'),/Сохраните размеры типа «Ещё без замера»/);
});

test('creating a reusable type preserves older individual measurements',()=>{
 const individual={id:'single',count:2,parts:[{length:400,depth:200}]};
 const db={orders:orders.map(o=>o.id==='c'?{...o,windowTypes:[individual]}:o),journal:[]};
 const next=add(db,'c',{id:'type',name:'Типовое'});
 assert.deepEqual(measurements(next,'c'),[individual]);
 assert.deepEqual(catalog(next,'c').types.map(t=>t.id),['type']);
});

test('XPS-000003 optional name and stable catalog number',()=>{const db={orders,journal:[]};const a=add(db,'h',{id:'a',planned:4});const b=add(a,'h',{id:'b',name:'  Север  ',planned:2});assert.deepEqual(catalog(b,'h').types.map(t=>[t.id,t.number,t.name]),[['a',1,'Тип 1'],['b',2,'Север']]);assert.equal(catalog(a,'h').types.length,1);assert.equal(b.journal,db.journal);});

test('XPS measured type allocates once in nested project and preserves journal',()=>{const {addMeasuredWindowType:addMeasured}=require('../project-window-types.js');const db={orders,journal:[{id:'posted'}]};const row={id:'measured',name:'',count:3,parts:[{length:1200,depth:200}]};const next=addMeasured(db,'f',row);assert.equal(catalog(next,'f').types.length,1);assert.equal(measurements(next,'f')[0].count,3);assert.equal(measurements(next,'h').length,0);assert.equal(next.journal,db.journal);assert.equal(catalog(db,'f').types.length,0);assert.throws(()=>addMeasured(next,'f',row));});

test('XPS r6 explicit merge preserves identity, allocations and journal',()=>{
 const {addMeasuredWindowType:addMeasured,measuredWindowMatches:matches,mergeMeasuredWindowType:merge}=require('../project-window-types.js');
 const db={orders,journal:[{id:'posted'}]};
 const row={id:'a',name:'Первый',count:3,parts:[{length:1200,depth:200}]};
 const a=addMeasured(db,'f',row),b={...row,id:'b',name:'Другой',count:2};
 assert.deepEqual(matches(a,'r',b).map(t=>t.id),['a']);
 const next=merge(a,'r',b,'a');
 assert.equal(catalog(next,'h').types[0].planned,5);
 assert.equal(measurements(next,'f')[0].count,3);
 assert.equal(measurements(next,'r')[0].count,2);
 assert.equal(catalog(a,'h').types[0].planned,3);
 assert.equal(next.journal,db.journal);
 assert.throws(()=>merge(a,'r',{...b,parts:[{length:1200,depth:300}]},'a'));
});

test('XPS r8 atomic partial and full transfer preserves totals, journal and source database',()=>{
 const {transferProjectWindowAllocation:move,addMeasuredWindowType:addMeasured}=require('../project-window-types.js');
 const db=addMeasured({orders,journal:[{id:'posted'}],quote:{approved:true}},'f',{id:'t',count:5,parts:[{length:1200,depth:200}]});
 const before=JSON.stringify(db);
 const a=move(db,'f','r','t',2);
 assert.equal(measurements(a,'f')[0].count,3);
 assert.equal(measurements(a,'r')[0].count,2);
 assert.deepEqual(s(a.orders,'h',catalog(a,'h').types,catalog(a,'h').allocations),s(db.orders,'h',catalog(db,'h').types,catalog(db,'h').allocations));
 const b=move(a,'f','r','t',3);
 assert.equal(measurements(b,'f').length,0);
 assert.equal(measurements(b,'r')[0].count,5);
 assert.equal(b.journal,db.journal);assert.equal(b.quote,db.quote);
 assert.equal(JSON.stringify(db),before);
 for(const args of [['f','r','t',6],['f','c','t',1],['f','f','t',1],['f','r','t',0],['f','r','t',1.5],['f','r','missing',1]])assert.throws(()=>move(db,...args));
 const archived={...db,orders:db.orders.map(o=>o.id==='r'?{...o,archived:true}:o)};
 assert.throws(()=>move(archived,'f','r','t',1));
 assert.equal(JSON.stringify(db),before);
});

test('XPS r8 copy measured type creates independent geometry and new volume only',()=>{
 const {copyMeasuredWindowType:copy,addMeasuredWindowType:addMeasured}=require('../project-window-types.js');
 const db=addMeasured({orders,journal:[{id:'posted'}],quote:{approved:true}},'f',{id:'a',count:3,parts:[{length:1200,depth:200}]});
 const before=JSON.stringify(db);
 const next=copy(db,'r','a',{id:'b',count:2,parts:[{length:1300,depth:250}]});
 assert.equal(measurements(next,'f')[0].parts[0].length,1200);
 assert.equal(measurements(next,'r')[0].parts[0].length,1300);
 assert.equal(measurements(next,'r')[0].count,2);
 assert.equal(catalog(next,'h').types.length,2);
 assert.equal(next.journal,db.journal);assert.equal(next.quote,db.quote);
 assert.equal(JSON.stringify(db),before);
 assert.throws(()=>copy(db,'r','a',{id:'a',count:1}));
 assert.throws(()=>copy(db,'r','a',{id:'b',count:1,parts:[{length:0,depth:200}]}));
 assert.throws(()=>copy(db,'c','a',{id:'b',count:1}));
});

test('XPS r8 catalog rows inherit nearest existing cutting allowance and preserve explicit overrides',()=>{
 const {addMeasuredWindowType:addMeasured}=require('../project-window-types.js');
 const tree=orders.map(o=>o.id==='h'?{...o,cuttingSettings:{allowance:{length:50,depth:20}}}:o.id==='l'?{...o,cuttingSettings:{allowance:{length:30,depth:10}}}:o);
 const db=addMeasured({orders:tree,journal:[{id:'posted'}]},'f',{id:'a',count:2,parts:[{length:1200,depth:200}],cutPlanningV1:{length:0,useProfile:false}});
 const before=JSON.stringify(db);
 const next=update(db,'r','a',0);
 assert.deepEqual(measurements(next,'f')[0].cutPlanningV1,{length:0,depth:10,useProfile:false});
 const moved=require('../project-window-types.js').transferProjectWindowAllocation(db,'f','r','a',1);
 assert.deepEqual(measurements(moved,'r')[0].cutPlanningV1,{length:0,depth:20,useProfile:false});
 assert.deepEqual(catalog(moved,'h').types[0].geometry.cutPlanningV1,{length:0,useProfile:false});
 assert.equal(moved.journal,db.journal);assert.equal(JSON.stringify(db),before);
});

const {
 addMeasuredWindowType:addMeasured,updateProjectWindowVariant:variant,
 transferProjectWindowAllocation:move,validateWindowVariants:validate,hasWindowVariants,
}=require('../project-window-types.js');
const measured={
 id:'t', name:'Прямое окно', count:20, mode:'simple', geometry:'rectangle', width:1000, height:1200,
 parts:[
  {id:'left',side:'Левая',length:1200,depth:200,enabled:true},
  {id:'right',side:'Правая',length:1200,depth:200,enabled:true},
  {id:'top',side:'Верхняя',length:1000,depth:200,enabled:true},
 ],
 cutPlanningV1:{allowance:40},
};
const agreedQuote={project:'Учебный объект',version:1,mode:'simple',vat:0,total:68000,rows:[['Откосы','п.м.',68,1000]]};
function variantFixture(){
 const tree=orders.map(o=>o.id==='h'?{...o,cuttingSettings:{allowance:{length:50,depth:20}}}:
  o.id==='l'?{...o,cuttingSettings:{allowance:{length:30,depth:10}}}:o.id==='f'?{...o,quoteVersionsV1:[agreedQuote]}:o);
 return addMeasured({orders:tree,journal:[{id:'paid',kind:'payment',orderId:'f',amount:500,paid:true}]},'f',measured);
}
const noProfile={id:'no-f',name:'Без F',quantity:5,cutPlanningV1:{length:0,useProfile:false}};
const counts=(db,p)=>measurements(db,p).map(r=>r.count);
const allocation=(db,p)=>catalog(db,p).allocations.find(a=>a.projectId===p);
test('XPS r8 20 = 15 + 5; variants contain no geometry and repeated save is a no-op',()=>{
 const original=variantFixture(),before=JSON.stringify(original);
 const db=variant(original,'f','t',noProfile);
 assert.deepEqual(counts(db,'f'),[15,5]);
 const [base,individual]=measurements(db,'f');
 assert.notEqual(base.id,individual.id);
 assert.equal(base.parts,individual.parts);
 assert.deepEqual(individual.cutPlanningV1,{length:0,depth:10,allowance:40,useProfile:false});
 assert.deepEqual(base.cutPlanningV1,{length:30,depth:10,allowance:40});
 assert.deepEqual(allocation(db,'f').variantsV1,[noProfile]);
 assert.equal(catalog(db,'h').types[0].planned,20);
 assert.equal(variant(db,'f','t',noProfile),db);
 assert.equal(JSON.stringify(original),before);
 assert.equal(db.journal,original.journal);
 assert.equal(db.orders.find(o=>o.id==='f').quoteVersionsV1[0],agreedQuote);
});

test('XPS r8 multiple variants, edit and return to base with no count leakage',()=>{
 const db=variant(variantFixture(),'f','t',noProfile),before=JSON.stringify(db);
 const two=variant(db,'f','t',{id:'shallow',name:'Глубина без припуска',quantity:3,cutPlanningV1:{depth:0}});
 assert.deepEqual(counts(two,'f'),[12,5,3]);
 assert.throws(()=>variant(two,'f','t',{...noProfile,quantity:18}),/больше/);
 assert.throws(()=>update(two,'f','t',7),/больше/);
 assert.throws(()=>update(two,'f','t',0),/больше/);
 for(const bad of [{...noProfile,quantity:-1},{...noProfile,quantity:1.5},
  {...noProfile,cutPlanningV1:{useProfile:'false'}},{...noProfile,cutPlanningV1:{length:3001}},
  {...noProfile,cutPlanningV1:{parts:[]}},{...noProfile,name:' '}])assert.throws(()=>variant(two,'f','t',bad));
 const resized=variant(two,'f','t',{...noProfile,quantity:6});
 assert.deepEqual(counts(resized,'f'),[11,6,3]);
 const reverted=variant(variant(resized,'f','t',{id:'shallow',quantity:0}),'f','t',{id:'no-f',quantity:0});
 assert.deepEqual(counts(reverted,'f'),[20]);
 assert.equal(hasWindowVariants(reverted),false);
 assert.equal(JSON.stringify(db),before);
});

test('XPS r8 splitting and moving allocations preserves explicit settings, including independently edited copies',()=>{
 const original=variant(variantFixture(),'f','t',noProfile);
 for(const [qty,id] of [[2,undefined],[16,null],[6,'no-f'],[1,'missing']])
  assert.throws(()=>move(original,'f','r','t',qty,id));
 const partial=move(original,'f','r','t',2,'no-f');
 assert.deepEqual(counts(partial,'f'),[15,3]);
 assert.deepEqual(counts(partial,'r'),[2]);
 assert.deepEqual(measurements(partial,'r')[0].cutPlanningV1,{length:0,depth:20,allowance:40,useProfile:false});
 const complete=move(partial,'f','r','t',18);
 assert.deepEqual(counts(complete,'r'),[15,5]);
 assert.deepEqual(counts(complete,'f'),[]);
 assert.equal(catalog(complete,'r').types.length,1);
 assert.equal(complete.journal,original.journal);
 assert.equal(complete.orders.find(o=>o.id==='f').quoteVersionsV1[0],agreedQuote);
 const changed=variant(partial,'r','t',{...noProfile,quantity:2,cutPlanningV1:{useProfile:true}});
 const conflict=move(changed,'f','r','t',18);
 assert.deepEqual(counts(conflict,'r'),[15,2,3]);
 assert.deepEqual(measurements(conflict,'r').slice(1).map(w=>w.cutPlanningV1.useProfile),[true,false]);
 assert.notEqual(measurements(conflict,'r')[1].id,measurements(conflict,'r')[2].id);
 const withBase=move(partial,'f','r','t',5,null);
 assert.deepEqual(counts(withBase,'f'),[10,3]);
 assert.deepEqual(counts(withBase,'r'),[5,2]);
});

test('XPS r8 backup roundtrip preserves definitions and rejects invalid imports',()=>{
 const next=variant(variantFixture(),'f','t',noProfile);
 const round=()=>JSON.parse(JSON.stringify({version:2,database:next})).database;
 const restored=round();
 validate(restored);
 assert.deepEqual(measurements(restored,'f'),measurements(next,'f'));
 for(const damage of [
  a=>a.variantsV1.push({...noProfile}),
  a=>a.variantsV1[0].quantity=21,
  a=>a.variantsV1[0].parts=measured.parts,
  a=>a.variantsV1[0].cutPlanningV1={useProfile:null},
  a=>a.variantsV1=null,
  a=>a.projectId='c',
 ]){
  const corrupt=round();damage(allocation(corrupt,'f'));assert.throws(()=>validate(corrupt));
 }
});

test('XPS r8 real cutting, cost and draft quote engines receive the same 20 windows exactly once',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const context={structuredClone};
 for(const file of ['order-planning-shared.js','order-planning.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),context);
 const engine=context.OtOrderPlanning;
 const model=require('../measure-model.js');
 const {expand}=require('../measure-geometry.js');
 const spec=(db,...ps)=>{
  const rows=ps.flatMap(p=>measurements(db,p).map(w=>({...w,orderId:p})));
  return {rows,parts:rows.flatMap(w=>model.specification(w,expand).map(part=>({
   ...part,orderId:w.orderId,cutPlanningV1:w.cutPlanningV1,finish:'white',
  })))};
 };
 const db=variantFixture(),split=variant(db,'f','t',noProfile);
 const nice=engine.measuredCostPlan({order:{},spec:spec(split,'f')});
 const initial=engine.measuredCostPlan({order:{},spec:spec(db,'f')});
 assert.equal(nice.plan.count,20);
 assert.equal(nice.plan.meters,68);
 assert.equal(nice.plan.items.length,60);
 assert.equal(nice.plan.items.filter(p=>p.profileLength===null).length,15);
 assert.equal(nice.plan.items.filter(p=>p.w===1200).length,10);
 assert(nice.plan.bars.length<initial.plan.bars.length);
 assert.equal(nice.variant.costs.find(r=>r.costKey==='material:bags').qty,20);
 assert.equal(nice.variant.costs.find(r=>r.qtyLocked).qty,68);
 assert.equal(nice.variant.sheets.flatMap(s=>s.parts).length,60);
 const moved=move(split,'f','r','t',2,'no-f');
 const separate=['f','r'].map(p=>engine.compare(spec(moved,p))).reduce((n,plan)=>n+plan.count,0);
 const joint=engine.compare(spec(moved,'h','f','r'));
 assert.equal(separate,joint.count);
 assert.equal(joint.count,20);
 assert.equal(joint.meters,68);
 assert.equal(joint.items.filter(p=>p.profileLength===null).length,15);
 const draft=engine.quote([['Откосы','п.м.',joint.meters,1000]],{project:'Учебный объект',version:2,mode:'simple',vat:0});
 assert.equal(draft.total,68000);
 assert.equal(moved.orders.find(o=>o.id==='f').quoteVersionsV1[0],agreedQuote);
});

test('XPS r8 an editable copy of a custom contour has independent nodes, segments and volume',()=>{
 const {measuredWindowCopyDraft}=require('../project-window-types.js');
 const {contour}=require('../measure-custom-contour.js');
 const {specification}=require('../measure-model.js');
 const {expand}=require('../measure-geometry.js');
 const nodes=[
  {id:'a',x:0,y:0,depth:200,rise:100},
  {id:'b',x:1000,y:0,depth:180,pieces:[{length:500,depth:170},{length:700,depth:180}]},
  {id:'c',x:1000,y:1200,depth:200},
  {id:'d',x:0,y:1200,depth:200,enabled:false},
 ];
 const db=addMeasured({orders,journal:[]},'f',{id:'custom',name:'Арка',count:2,geometry:'rectangle',mode:'custom',nodes,parts:contour(nodes)});
 const source=catalog(db,'f').types[0],stored=JSON.stringify(source);
 const draft=measuredWindowCopyDraft(source,'copy');
 draft.nodes[0].rise=150;
 draft.nodes[1].pieces[0].depth=210;
 draft.parts=contour(draft.nodes);
 draft.count=3;
 const copied=addMeasured(db,'f',draft);
 assert.equal(JSON.stringify(source),stored);
 assert.equal(catalog(copied,'f').types[0],source);
 assert.deepEqual(counts(copied,'f'),[2,3]);
 const parts=specification(measurements(copied,'f')[1],expand);
 assert.equal(parts[0].geometry,'arch');
 assert.equal(parts.length,4);
 assert.equal(parts[1].depth,210);
 assert.equal(parts[2].length,700);
 assert.equal(catalog(copied,'f').types[1].geometry.nodes[0].rise,150);
 assert.equal(db.journal,copied.journal);
});

test('XPS r8 project → nested project → type → variant resolves explicit false, white and zero per field',()=>{
 const {updateProjectWindowDefaults:setDefaults,hasInheritedWindowConfiguration:needsSix}=require('../project-window-types.js');
 const old=variantFixture(),legacy={id:'legacy',count:1,parts:measured.parts,cuttingMaterial:'white'};
 old.orders.find(o=>o.id==='f').windowTypes=[legacy];
 const initial=JSON.stringify(old);
 const root={cutPlanningV1:{length:45,useProfile:false,allowance:80},cuttingMaterial:'laminated'};
 const configured=setDefaults(setDefaults(old,'h',root),'l',{cutPlanningV1:{depth:0}});
 assert.equal(needsSix(old),false);
 assert.equal(needsSix(configured),true);
 assert.equal(setDefaults(configured,'h',root),configured);
 const testVariant={id:'personal',name:'Белые со швом',quantity:5,cutPlanningV1:{length:0,useProfile:true},cuttingMaterial:'white'};
 const split=variant(configured,'f','t',testVariant);
 assert.equal(measurements(split,'f')[0],legacy);
 const [,base,individual]=measurements(split,'f');
 assert.deepEqual([base.count,individual.count],[15,5]);
 assert.deepEqual(base.cutPlanningV1,{length:30,depth:0,allowance:40,useProfile:false});
 assert.equal(base.cuttingMaterial,'laminated');
 assert.deepEqual(individual.cutPlanningV1,{length:0,depth:0,allowance:40,useProfile:true});
 assert.equal(individual.cuttingMaterial,'white');
 const moved=move(split,'f','r','t',2,'personal');
 const [destination]=measurements(moved,'r');
 assert.deepEqual(destination.cutPlanningV1,{length:0,depth:20,allowance:40,useProfile:true});
 assert.equal(destination.cuttingMaterial,'white');
 assert.strictEqual(destination.parts,base.parts);
 assert.deepEqual(catalog(moved,'h').types[0].geometry.cutPlanningV1,{allowance:40});
 const cleared=setDefaults(configured,'l',{});
 assert.equal(measurements(cleared,'f')[1].cutPlanningV1.depth,10);
 assert.equal(moved.journal,old.journal);
 assert.equal(moved.orders.find(o=>o.id==='f').quoteVersionsV1[0],agreedQuote);
 assert.equal(JSON.stringify(old),initial);

 const restored=JSON.parse(JSON.stringify(moved));
 validate(restored);
 assert.deepEqual(measurements(restored,'r'),measurements(moved,'r'));
 const config=restored.orders.find(o=>o.id==='h').cuttingSettings;
 config.cuttingMaterial='invalid';
 assert.throws(()=>validate(restored),/вид откосов/);
 assert.throws(()=>variant(old,'f','t',{...testVariant,cuttingMaterial:null}),/вид откосов/);
 assert.throws(()=>setDefaults(old,'h',{cutPlanningV1:{useProfile:0}}),/F-профиль/);
});

test('XPS r8 production adapter drives panel dimensions, finish and measured cost for both project scopes',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const context={structuredClone};
 for(const file of ['order-planning-shared.js','order-planning.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),context);
 const engine=context.OtOrderPlanning;
 const {projectWindowSpecification:spec,updateProjectWindowDefaults:setDefaults}=require('../project-window-types.js');
 const measurement=require('../measure-model.js'),{expand}=require('../measure-geometry.js');
 const db=setDefaults(variantFixture(),'h',{cutPlanningV1:{useProfile:false},cuttingMaterial:'laminated'});
 const split=variant(db,'f','t',{id:'white',name:'Белые с F',quantity:5,cutPlanningV1:{useProfile:true,allowance:0},cuttingMaterial:'white'});
 const next=move(split,'f','r','t',2,'white'),stable=JSON.stringify(next);
 const separate=['f','r'].map(id=>{
  const project=next.orders.find(o=>o.id===id);
  const local=spec(measurements(next,id),measurement,expand);
  return {id,local,...engine.measuredCostPlan({order:project,spec:local})};
 });
 const joint=engine.compare({
  rows:separate.flatMap(({local})=>local.rows),
  parts:separate.flatMap(({id,local})=>local.parts.map(p=>({...p,orderId:id}))),
 });
 assert.deepEqual(separate.map(p=>p.plan.count),[18,2]);
 assert.equal(joint.count,20);
 assert.equal(joint.items.length,60);
 assert.equal(joint.items.filter(p=>p.finish==='laminated'&&p.profileLength===null).length,45);
 assert.equal(joint.items.filter(p=>p.finish==='white'&&p.profileLength!==null).length,15);
 assert.equal(joint.items.filter(p=>p.orderId==='r'&&p.h===220).length,6);
 assert.equal(joint.variants[0].sheets.flatMap(s=>s.parts).length,60);
 assert.equal(joint.meters,68);
 assert.equal(joint.variants[0].costs.find(r=>r.costKey==='material:bags').qty,20);
 const labours=joint.variants[0].costs.filter(r=>r.qtyLocked);
 assert.equal(labours.reduce((n,r)=>n+r.amount,0),2040000);
 const draft=engine.quote([['Откосы','п.м.',joint.meters,1000]],{mode:'simple',vat:0});
 assert.equal(draft.total,68000);
 assert.equal(JSON.stringify(next),stable);
});

test('DEV-006 P0: partial execution blocks ambiguous legacy transfers in both directions; independent geometry copy changes only new planned volume',()=>{
 const api=require('../project-window-types.js'),model=require('../measure-model.js'),{expand}=require('../measure-geometry.js');
 require('../order-finance-breakdown.js');const finance=globalThis.OtOrderFinanceBreakdown;
 const geometry={mode:'advanced',geometry:'rectangle',width:1500,height:1400,depth:200,parts:model.simpleParts(1500,1400,200)};
 const work={id:'w',orderId:'f',kind:'accrual',qty:8.6,unit:'п/м',amount:8600,done:false};
 const stage={id:'e',orderId:'f',kind:'salaryPlan',workId:'w',stageId:'s1',qty:4.3,unit:'п/м',amount:1290,done:true};
 const stock={id:'s',orderId:'f',kind:'stockOut',qty:1,amount:500,done:true};
 const payment={id:'p',orderId:'f',kind:'payment',amount:1000,paid:true,done:true};
 const tree=orders.map(o=>o.id==='f'?{...o,status:'В работе',quoteVersionsV1:[{version:1,total:8600}]}:o);
 const db=api.addMeasuredWindowType({orders:tree,journal:[work,stage,stock,payment]},'f',{...geometry,id:'a',name:'Окно А',count:2});
 const snapshot=structuredClone(db);
 const progress=finance.workProgress(db.journal).get(work);
 assert.equal(progress.performed,4.3);assert.equal(progress.complete,false);
 assert.throws(()=>api.transferProjectWindowAllocation(db,'f','r','a',1),/проведённый факт/);
 // Copy on the receiving project is an entirely new type, not a transfer of an executed item.
 const draft=api.measuredWindowCopyDraft(api.projectWindowCatalog(db,'r').types[0],'new');
 draft.name='Дополнительный объём';draft.parts[2].length=1600;draft.parts[1].depth=250;
 const copy=api.normalizeMeasuredWindowCopy(draft);
 assert.equal(copy.width,1600);assert.equal(copy.height,1400);assert.equal(copy.depth,undefined);
 const next=api.addMeasuredWindowType(db,'r',copy);
 assert.deepEqual(api.projectMeasurementRows(next,'f'),api.projectMeasurementRows(db,'f'));
 assert.equal(api.projectMeasurementRows(next,'r')[0].count,1);
 assert.equal(next.journal,db.journal);
 assert.deepEqual(finance.workProgress(next.journal).get(work),progress);
 assert.equal(next.orders.find(o=>o.id==='f').quoteVersionsV1,db.orders.find(o=>o.id==='f').quoteVersionsV1);
 const spec=id=>api.projectWindowSpecification(api.projectMeasurementRows(next,id),model,expand);
 assert.ok(Math.abs(spec('f').parts.reduce((sum,p)=>sum+p.linear,0)-8.6)<1e-8);
 assert.ok(Math.abs(spec('r').parts.reduce((sum,p)=>sum+p.linear,0)-4.4)<1e-8);
 assert.throws(()=>api.transferProjectWindowAllocation(next,'r','f','new',1),/проведённый факт/);
 api.validateWindowVariants(JSON.parse(JSON.stringify(next)));
 assert.deepEqual(db,snapshot);
});

test('DEV-006 P0: history guard includes unbound opening-kit rows, ancestors, stock preparation and reversal; payment alone is not execution',()=>{
 const api=require('../project-window-types.js');
 const db=api.addMeasuredWindowType({orders,journal:[]},'f',{id:'a',count:2,parts:[{length:1200,depth:200}]});
 for(const row of [
  {kind:'salaryPlan',stageId:'s',orderId:'f',done:true},
  {kind:'accrual',orderId:'r',done:true},
  {kind:'stockOut',orderId:'l',done:true},
  {kind:'stockOut',orderId:'warehouse',preparedOrderId:'f',done:true},
  {kind:'executionReversal',orderId:'f',done:true},
  {kind:'orderAdjustment',orderId:'h',done:true}
 ]){
  const before={...db,journal:[row]},snapshot=structuredClone(before);
  assert.throws(()=>api.transferProjectWindowAllocation(before,'f','r','a',1),/Перенос отменён/);
  assert.deepEqual(before,snapshot);
 }
 const protectedDb={...db,orders:db.orders.map(o=>o.id==='h'?{...o,jointEstimateV1:{status:'confirmed'}}:o)};
 assert.throws(()=>api.transferProjectWindowAllocation(protectedDb,'f','r','a',1),/подтверждённый раскрой/);
 const blankKit={...db,orders:db.orders.map(o=>o.id==='f'?{...o,openingKitV1:{items:[]}}:o),journal:[{kind:'stockOut',orderId:'f',done:true}]};
 assert.throws(()=>api.transferProjectWindowAllocation(blankKit,'f','r','a',1),/Перенос отменён/);
 const unpaid={...db,journal:[{kind:'accrual',orderId:'f',done:false},{kind:'payment',orderId:'f',done:true,paid:true}]};
 assert.equal(api.transferProjectWindowAllocation(unpaid,'f','r','a',1).journal,unpaid.journal);
 assert.throws(()=>api.transferProjectWindowAllocation(db,'f','r','a',1,'x',{}));
});

test('DEV-006 P0: programmatic copy validates segments and clears stale rectangle dimensions',()=>{
 const api=require('../project-window-types.js'),model=require('../measure-model.js');
 const source={id:'a',count:1,mode:'advanced',geometry:'rectangle',width:1500,height:1400,depth:200,parts:model.simpleParts(1500,1400,200)};
 const db=api.addMeasuredWindowType({orders,journal:[]},'f',source);
 const parts=source.parts.map((p,i)=>({...p,length:i===2?1700:p.length,depth:i===0?250:p.depth}));
 const next=api.copyMeasuredWindowType(db,'r','a',{id:'copy',count:1,parts});
 const copied=api.projectMeasurementRows(next,'r')[0];
 assert.equal(copied.width,1700);assert.equal(copied.height,1400);assert.equal(copied.depth,undefined);
 assert.equal(api.projectMeasurementRows(db,'f')[0].width,1500);
 const draft={...source,id:'broken',parts:source.parts.map((p,i)=>i===2?{...p,pieces:[{length:400}]}:p)};
 assert.throws(()=>api.normalizeMeasuredWindowCopy(draft),/Сумма составляющих/);
});

test('DEV-006 P0: changed custom contour copy derives arc and segment dimensions from independent nodes',()=>{
 const api=require('../project-window-types.js'),{contour}=require('../measure-custom-contour.js');
 const nodes=[{id:'a',x:0,y:0,depth:200,rise:100},{id:'b',x:1000,y:0,depth:200},
  {id:'c',x:1000,y:1200,depth:200},{id:'d',x:0,y:1200,depth:200,enabled:false}];
 const db=api.addMeasuredWindowType({orders,journal:[]},'f',{id:'arc',count:2,mode:'custom',geometry:'rectangle',width:1000,height:1200,depth:200,nodes,parts:contour(nodes)});
 const source=api.projectWindowCatalog(db,'f').types[0],snapshot=structuredClone(source);
 const edited=api.measuredWindowCopyDraft(source,'copy');
 edited.nodes[0].rise=150;
 const row=api.normalizeMeasuredWindowCopy(edited);
 assert.equal(row.parts[0].rise,150);assert.ok(row.parts[0].length>source.geometry.parts[0].length);
 assert.equal(row.width,undefined);assert.equal(row.height,undefined);assert.equal(row.depth,undefined);
 assert.equal(row.parts[3].enabled,false);
 assert.deepEqual(source,snapshot);
 assert.throws(()=>api.copyMeasuredWindowType(db,'r','arc',{id:'p',count:1,parts:row.parts}),/узлы контура/);
});

test('finish selection follows one shared type and its variants, scoped by project, without repricing a sibling or creating transactions',()=>{
 const api=require('../project-window-types.js'),model=require('../measure-model.js'),{expand}=require('../measure-geometry.js');
 const fresh={orders:orders.map(o=>({...o,status:'Просчёт',name:'Учебный '+o.id})),journal:[]};
 const db=move(variant(addMeasured(fresh,'f',measured),'f','t',noProfile),'f','r','t',3,null);
 const mixed=addMeasured(db,'f',{...measured,id:'second',count:1});
 const prior=structuredClone(mixed);
 const selection=api.projectWindowFinishPlan(mixed,'h');
 const options=selection.options();
 assert.equal(options.length,2);
 const key=options[0][0];
 const all=selection.preview(null,key);
 assert.equal(all.slopes,20);
 assert.equal(all.sills,0);
 assert.equal(selection.preview('f',key).slopes,17);
 assert.equal(selection.preview('f').slopes,18);
 assert.throws(()=>selection.preview('c',key).apply({wall:'white'}),/Нет подходящих/);
 assert.throws(()=>all.apply({wall:'laminated',film:''}),/артикул/);
 assert.deepEqual(mixed,prior);
 const patch={wall:'laminated',film:'Тёмный дуб · UQ901-U4'};
 const next=all.apply(patch);
 assert.deepEqual(mixed,prior);
 assert.equal(next.journal,mixed.journal);
 assert.equal(next.orders[0],mixed.orders[0]);
 assert.deepEqual(measurements(next,'f').map(r=>[r.count,r.filmLG]),[[12,patch.film],[5,patch.film],[1,undefined]]);
 const spec=api.projectWindowSpecification(measurements(next,'r'),model,expand);
 assert.equal(spec.parts.length,3);
 assert.ok(spec.parts.every(p=>p.finish==='laminated'&&p.filmLG===patch.film&&p.count===3));
 const again=api.projectWindowFinishPlan(next,'h');
 assert.equal(again.preview(null,key).apply(patch),next);
 const local=again.preview('r').apply({wall:'white'});
 assert.equal(measurements(local,'r')[0].cuttingMaterial,'white');
 assert.equal(measurements(local,'r')[0].filmLG,undefined);
 assert.equal(measurements(local,'f')[1].filmLG,patch.film);
 assert.equal(local.orders.find(o=>o.id==='f'),next.orders.find(o=>o.id==='f'));
 api.validateWindowVariants(local);
});

test('bulk finishes protect locked branches and parent facts, skip archived and independent catalogs, never group local rows by matching labels or IDs',()=>{
 const api=require('../project-window-types.js');
 const db={orders:orders.map(o=>({...o,status:'Новый замер',name:'Учебный '+o.id,
  ...(['f','r','l'].includes(o.id)?{windowTypes:[{...measured,id:'local',count:2}]}:{}),
  ...(o.id==='f'?{quoteVersionsV1:[agreedQuote]}:{}),
 })),journal:[]};
 db.orders.push({id:'arch',parent:'h',status:'Просчёт',archived:true,windowTypes:[{...measured,count:8}]});
 const other=addMeasured(db,'c',{...measured,count:1});
 other.orders.find(o=>o.id==='c').parent='h';
 const plan=api.projectWindowFinishPlan(other,'h');
 assert.equal(plan.options().length,3);
 assert.equal(plan.preview().slopes,6);
 const before=structuredClone(other);
 assert.throws(()=>plan.preview().apply({wall:'white'}),/КП/);
 assert.deepEqual(other,before);
 const next=plan.preview(null,plan.options('r')[0][0]).apply({wall:'white'});
 assert.equal(measurements(next,'f')[0].cuttingMaterial,undefined);
 assert.equal(measurements(next,'l')[0].cuttingMaterial,undefined);
 assert.equal(measurements(next,'r')[0].cuttingMaterial,'white');
 const issued={...other,journal:[{kind:'stockOut',orderId:'h',done:true}]};
 assert.throws(()=>api.projectWindowFinishPlan(issued,'r').preview('r').apply({wall:'white'}),/операций/);
 const prior={...other,journal:[{kind:'salaryPlan',orderId:'h',done:true,stageId:0}]};
 assert.throws(()=>api.projectWindowFinishPlan(prior,'r').preview('r').apply({wall:'white'}),/операций/);
});
