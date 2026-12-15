'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const test=require('node:test'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..');
const load=f=>require(path.join(src,f+'.js'));
const read=f=>fs.readFileSync(path.join(src,f),'utf8');
const shared=vm.runInNewContext(read('order-planning-shared.js')+';OtOrderShared');
load('order-planning');
const importer=load('full-review-import'),m=load('measure-model'),types=load('project-window-types'),expand=load('measure-geometry').expand,kit=load('opening-kit');
globalThis.OtCutConfirmation=load('cutting-confirmation');
globalThis.OtCuttingRemnants=load('cutting-remnants');
globalThis.OtMaterialCost=load('cutting-material-cost');
globalThis.otMaterialCore={units:()=>[{name:'м²',factor:6}]};
load('cutting-posting');load('cutting-journal');
const html=read('index.html');
const validate=vm.runInNewContext(html.slice(html.indexOf('function otValidateBackupLedger('),html.indexOf('function otBackupSummary('))+';otValidateBackupLedger',{window:{OtFullReviewImport:importer,OtCutJournal}});
function fixture({mixed=false,legacy=false,allowance=0}={}){
const order=(id,parent)=>({id,parent,name:id,status:'В работе'});
const root=order('root',null),kids=['a','b'].map(id=>order(id,root.id));
const db={orders:[root,...kids],journal:[],schemaVersion:10};
root.windowTypes=[{id:'common',name:'Общий тип',revision:1,planned:3,geometry:{parts:[{side:'Верхняя',length:1000,depth:200}]}}];
root.windowAllocations=kids.map((o,i)=>({projectId:o.id,typeId:'common',quantity:2-i}));
kids.forEach((o,j)=>o.openingKitV1={items:(j?[23]:[7,13]).map((no,i)=>({id:'phys-'+no,no,copy:i+1,rowId:'common',choice:{}}))});
if(mixed||legacy)delete kids[1].openingKitV1;
if(legacy)delete kids[0].openingKitV1;
const spec=id=>types.projectWindowSpecification(types.projectMeasurementRows(db,id),m,expand);
const snaps=vm.runInNewContext(html.slice(html.indexOf('function otJointOpeningRefs('),html.indexOf('function otJointCutPreview('))+';otJointSnapshot',{database:db,otProjectSpec:spec});
const rows=[],parts=[];
for(const o of kids){
 const s=spec(o.id);rows.push(...s.rows);parts.push(...kit.withOpeningNumbers(s,o.openingKitV1).map(p=>({...p,orderId:o.id,windowId:o.name+' / '+p.windowId})));
}
const cfg=OtOrderPlanning.terms({norms:{length:allowance,depth:allowance}});
const variant=OtOrderPlanning.compare({rows,parts},cfg,shared).variants[1];
const plan=root.jointEstimateV1={id:'plan',terms:cfg,orderIds:['a','b'],snapshot:snaps(kids),format:variant.format,sheets:variant.sheets,status:'confirmed',cutId:'joint:plan',postedAt:'2026-12-15T12:05:00.000Z'};
const sheets=structuredClone(variant.sheets).map(s=>({...s,material:'white',width:variant.format.length,height:variant.format.width}));
const bindings={white:'panel'},location='Основной склад';
const posting=OtCutPosting.commit({joint:true,result:{sheets,unplaced:[]},ledger:{items:[]},orderId:root.id,cutId:plan.cutId,costs:{white:100}},{stock:{white:4},location,bindings});
const entries=OtCutJournal.entries(posting,{materials:[{id:'panel',unit:'лист',name:'Панель'}],bindings,orderId:root.id,jointOrderIds:plan.orderIds,date:'2026-12-15',location});
db.journal.push(...entries.map(t=>({...t,jointEstimateId:plan.id})));
load('brigade-work');load('brigade-stage');
const work={id:'w-a',kind:'accrual',orderId:'a',name:'Монтаж',qty:2,unit:'п/м',price:1000,amount:2000,done:false,date:'2026-12-15'};
const brigade={id:'s',name:'Учебная',members:['Учебный монтажник']};
const assignment=OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:2}],brigadeIds:[brigade.id]});
const event={id:'s-1',workId:work.id,brigadeId:brigade.id,date:'2026-12-15',qty:1};
db.journal.push(work);
const partial=OtBrigadeStage.prepare({journal:db.journal,materials:[],plan:assignment,events:[],event,work,brigade,rate:300});
db.journal.push(...partial.entries);
return JSON.parse(JSON.stringify({db,l:posting.ledger}));
}
test('Joint backup keeps the original openings and partial work without reposting stock or salary',()=>{
 for(const args of [{},{legacy:true},{mixed:true},{allowance:20}]){
  const {db,l}=fixture(args);
  const plan=db.orders[0].jointEstimateV1,parts=l.cuts[0].result.sheets.flatMap(s=>s.parts);
  assert.deepEqual(parts.map(p=>p.openingNo).filter(Boolean).sort((a,b)=>a-b),args.legacy?[]:args.mixed?[7,13]:[7,13,23]);
  const wage=db.journal.at(-1);
  assert.deepEqual([wage.kind,wage.qty,wage.amount],['salaryPlan',1,300]);
  db.orders[1].name='Новое название';
  db.orders[1].openingKitV1?.items.reverse();
  plan.sheets[0].parts.reverse();
  db.orders.reverse();
  const before=structuredClone({db,l});
  for(let i=0;i<2;i++){types.validateWindowVariants(db);validate(db,l);}
  assert.deepEqual({db,l},before);
 }
});
test('Reject damaged physical links even at equal area and when the plan and the ledger agree',()=>{
 const original=fixture();
 for(const damage of [
  p=>p.openingNo=777,p=>p.orderId='b',p=>p.copy=2,p=>p.side='Левая',p=>delete p.openingNo,
  (p,s)=>s.openingNo=777,(p,s)=>p.openingNo=s.openingNo=13,
  (p,s)=>p.orderId=s.orderId='b',(p,s)=>p.copy=s.copy=2,(p,s)=>p.side=s.side='Левая',
  (p,s)=>p.partId=s.partId='wrong',(p,s)=>p.segment=s.segment=2,
  (p,s)=>p.label=s.label='Подмена',(p,s)=>{p.w=s.w=500;p.h=s.h=400;},
  (p,s,db)=>db.orders[1].openingKitV1.items[0].no=777,
  (p,s,db)=>db.orders[1].openingKitV1.items[0].id='other',
  (p,s,db)=>delete db.orders[0].jointEstimateV1,
  (p,s,db)=>delete db.orders[0].jointEstimateV1.postedAt,
  (p,s,db)=>db.orders[0].jointEstimateV1.orderIds.reverse(),
  (p,s,db)=>db.orders[0].jointEstimateV1.snapshot='[]',
  (p,s,db)=>db.journal[0].jointEstimateId='other',
  (p,s,db)=>db.orders[0].id='other',
  (p,s,db,l)=>l.cuts[0].result.sheets[0].parts[1].id=p.id,
 ]){
  const {db,l}=structuredClone(original);
  damage(l.cuts[0].result.sheets[0].parts[0],db.orders[0].jointEstimateV1.sheets[0].parts[0],db,l);
  const before=structuredClone({db,l});
  assert.throws(()=>validate(db,l),/совместного раскроя/,String(damage));
  assert.deepEqual({db,l},before);
 }
});
test('A posted numbered plan cannot silently become an unposted or empty cut',()=>{
 const {db,l}=fixture();
 assert.throws(()=>validate({...db,journal:db.journal.filter(t=>!t.cutMovement)},{items:[]}),/совместного раскроя/);
 const plan=db.orders[0].jointEstimateV1;
 for(const sheets of [plan.sheets,l.cuts[0].result.sheets])for(const s of sheets)for(const p of s.parts)delete p.openingNo;
 assert.throws(()=>validate(db,l),/совместного раскроя/);
 delete plan.postedAt;delete plan.cutId;
 validate({orders:db.orders,journal:[]},{items:[]});
});
