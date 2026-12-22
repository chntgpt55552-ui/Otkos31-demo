'use strict';
// Cross-layer regression of the actual sketch projection, ledger read model,
// exact-owner marks and history restoration. All data below is synthetic.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
require('../order-planning.js');
require('../order-finance-breakdown.js');
require('../constructor-journal.js');
const types=require('../project-window-types.js'),kit=require('../opening-kit.js');
const measurement=require('../measure-model.js'),geometry=require('../measure-geometry.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=read('index.html');
const extract=(name,next)=>{
 const a=html.indexOf('function '+name+'('),b=html.indexOf(next,a);
 assert.ok(a>=0&&b>a,name);
 return html.slice(a,b);
};
const window={addEventListener(){},OtOrderPlanning,OtOrderFinanceBreakdown,OtOpeningProgress,
 OtOpeningKit:kit,OtMeasurementModel:measurement,OtMeasureGeometry:geometry};
const document={createElement:()=>({}),querySelectorAll:()=>[],querySelector:()=>null,
 addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(read('order-site.js'),{window,document});
const api=window.OtOrderSite;
const plain=v=>JSON.parse(JSON.stringify(v));
function project(db){
 const ctx={window,document,database:db,console,...types};
 const source=[
  extract('otWorkModels','// The list and the overview'),
  extract('otStageAccess','window.otCalculationCard.pathEditable'),
  extract('otSiteSketchGallery','// One read-only stage projection'),
  extract('otMeasureGallery','// R04 shows company receipts'),
  extract('otWindowSpec','function otProjectSillSpec'),
  extract('otProjectSpec','function otParentPlanningNorms'),
  extract('otInternalOrderTitle','function ordersBranch'),
  '({gallery:otSiteSketchGallery,spec:otProjectSpec})'
 ].join('\n');
 const core=vm.runInNewContext(source,ctx);
 const root=db.orders.find(o=>o.id==='root');
 const sills=db.orders.flatMap(o=>(o.importedSillsV1??[]).map(s=>({...s,orderId:o.id,orderName:o.name})));
 const gallery=core.gallery(null,root,core.spec(root.id),sills);
 const entries=api.catalogue({gallery});
 return {gallery,entries,index:api.indexSketchOpenings(entries)};
}
const row={id:'type',name:'Окно',number:1,revision:1,planned:6,
 geometry:{mode:'simple',geometry:'rectangle',parts:measurement.simpleParts(2500,1500,200)}};
const work=(id,owner)=>({id,orderId:owner,kind:'accrual',name:'Белые откосы',financeCentre:'slopes',
 qty:16.5,unit:'п/м',price:1000,amount:16500,done:false});
const date='2026-01-03';
const stage=(db,w,ids)=>{
 const selection=OtOpeningProgress.select(db,w,ids);
 const t={id:'wage',stageId:'stage',orderId:w.orderId,workId:w.id,kind:'salaryPlan',name:w.name,
 unit:w.unit,done:true,date,paid:false,...selection};
 db.journal.push(t);return t;
};
const issue=(owner,qty)=>({id:'issue',stageId:'stage',orderId:owner,workId:'work',kind:'stockOut',done:true,
 materialId:'foam',name:'Пена',unit:'бал.',qty,stockCost:qty*100,amount:qty*100,date});
const returned=(owner,qty)=>({id:'return',orderId:owner,kind:'stockReturn',done:true,
 returnOf:'issue',materialId:'foam',unit:'бал.',qty,amount:-qty*100,date});
const owner=id=>({id,name:'Учебный проект',status:'В работе',openingKitV1:{items:[1,2,3].map(n=>({
 id:'phys-'+n,no:n,copy:n,rowId:'type',choice:{wall:'white'}}))}});
function fixture(){
 const root={...owner('root'),windowTypes:[structuredClone(row)],
 windowAllocations:['root','child'].map(projectId=>({projectId,typeId:'type',quantity:3}))};
 const child={...owner('child'),parent:'root'};
 const a=work('work','root'),b=work('work','child');
 const db={orders:[root,child],journal:[a,b]};
 stage(db,a,['phys-1','phys-2']);stage(db,b,['phys-2']);
 db.journal.push(issue('root',4),issue('child',2),returned('root',1));
 return {db,a,b};
}
const exact=(index,owner,id)=>api.exactSketchOpening(index,owner,id)?.opening;
const key=(owner,id)=>JSON.stringify([owner,id]);
test('real gallery reflects exact progress and actual material history with colliding IDs in two owners',()=>{
 const {db,a,b}=fixture(),before=structuredClone(db);
 const {index,entries,gallery}=project(db);
 assert.equal(gallery.projects.length,2);
 assert.equal(exact(index,'root','phys-1').status,'done');
 assert.equal(exact(index,'child','phys-1').status,'open');
 assert.equal(exact(index,'child','phys-2').status,'done');
 assert.equal(exact(index,'root','phys-3').status,'open');
 assert.equal(OtOpeningProgress.stageMaterials(db,'root',['phys-1']).stages[0].shared,true);
 assert.equal(OtOpeningProgress.stageMaterials(db,'root',['phys-1','phys-2']).stages[0].lines[0].cost,300);
 assert.equal(OtOpeningProgress.stageMaterials(db,'child',['phys-2']).stages[0].lines[0].cost,200);
 assert.equal(OtOpeningProgress.stageMaterials(db,'child',['phys-1']).stages.length,0);
 assert.throws(()=>OtOpeningProgress.select(db,a,['phys-1']));
 assert.deepEqual(OtOpeningProgress.select(db,b,['phys-1']).openingIdsV1,['phys-1']);
 const marked=new Map([[key('root','phys-3'),exact(index,'root','phys-3')]]);
 const eligible=new Map(['root','child'].map(o=>[key(o,'phys-3'),exact(index,o,'phys-3')]));
 assert.equal(api.reconcileSketchMarks(marked,eligible,'child').size,0);
 const saved={filter:'child',selection:{projectId:'child',instance:'phys-1'}};
 const selection=api.resolveSketchScope([...entries].reverse(),gallery.projects,saved);
 assert.equal(selection.instance,'phys-1');
 assert.equal(selection.project,'child');
 OtOpeningProgress.validate(db);
 assert.deepEqual(db,before);
});
test('reloading and reversing one owner preserves other progress and explicitly returned stock',()=>{
 const {db}=fixture();
 db.journal.push({id:'reversal',kind:'executionReversal',orderId:'root',workId:'work',executionId:'wage',
 qty:11,manualQty:0,done:true,date}, {...returned('root',3),id:'return2'});
 const copy=plain(db);copy.orders.reverse();copy.orders.forEach(o=>o.openingKitV1.items.reverse());
 const before=structuredClone(copy),{index}=project(copy);
 assert.equal(exact(index,'root','phys-1').status,'open');
 assert.equal(exact(index,'child','phys-2').status,'done');
 const root=OtOpeningProgress.stageMaterials(copy,'root',['phys-1','phys-2']).stages[0];
 assert.equal(root.reversed,true);assert.equal(root.lines[0].net,0);assert.equal(root.lines[0].cost,0);
 const child=OtOpeningProgress.stageMaterials(copy,'child',['phys-2']).stages[0];
 assert.equal(child.reversed,false);assert.equal(child.lines[0].net,2);assert.equal(child.lines[0].cost,200);
 OtOpeningProgress.validate(copy);assert.deepEqual(copy,before);
});
test('a locked child remains visibly identifiable but cannot become an eligible sketch stage',()=>{
 const {db}=fixture();db.orders.find(o=>o.id==='child').status='Закрыто';
 const {index}=project(db);
 assert.equal(exact(index,'child','phys-3').stageAllowed,false);
 assert.equal(exact(index,'root','phys-3').stageAllowed,true);
 assert.equal(exact(index,'child','phys-2').status,'done');
});
