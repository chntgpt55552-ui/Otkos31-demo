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
