'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pack}=require('../cutting-engine.js');
globalThis.OtCutConfirmation=require('../cutting-confirmation.js');
globalThis.OtCuttingRemnants=require('../cutting-remnants.js');
globalThis.OtMaterialCost=require('../cutting-material-cost.js');
globalThis.otMaterialCore={units:()=>[{name:'м²',factor:6}]};
require('../prepared-stock.js');
require('../cutting-posting.js');
require('../cutting-journal.js');
const {entries,validateBackupLedger}=globalThis.OtCutJournal;

function posted({joint=false,prepareDetails=true}={}){
 const orderId='root',bindings={white:'panel'},location='main';
 const ids=joint?['a','b']:[orderId];
 const result=pack(ids.map(id=>({orderId:id,length:600,depth:200,count:1})),{width:1000,height:700});
 const posting=globalThis.OtCutPosting.commit({
  result,ledger:{items:[]},orderId,cutId:'раскрой №1 / 20%',costs:{white:100},joint,
 },{bindings,location,stock:{white:4}});
 const journal=entries(posting,{materials:[{id:'panel',unit:'лист',name:'Панель'}],
  bindings,orderId,date:'2026-01-03',location,prepareDetails,jointOrderIds:joint?ids:null});
 return JSON.parse(JSON.stringify({journal,ledger:posting.ledger}));
}

test('ordinary, joint and legacy cutting backups match the posted journal without mutations',()=>{
 for(const joint of [false,true])for(const prepareDetails of [false,true]){
  const {ledger,journal}=posted({joint,prepareDetails});
  assert.ok(ledger.items.length);
  for(const legacy of [false,true]){
   if(legacy){
    for(const row of journal)row.id='cut:'+decodeURIComponent(row.id.slice(4));
    delete ledger.cuts[0].participantIds;
   }
   const before=structuredClone({ledger,journal});
   validateBackupLedger(ledger,journal);
   assert.deepEqual({ledger,journal},before);
  }
 }
 validateBackupLedger({items:[]},[{kind:'payment',id:'unrelated'}]);
});

test('incomplete or duplicated cutting data cannot silently pass backup validation',()=>{
 for(const damage of [
  (l,j)=>j.pop(), (l,j)=>j.push({...j[0]}), (l,j)=>{j[0].qty+=0.1},
  (l,j)=>{j[0].preparedOrderId='other'}, (l,j)=>{j[0].materialId='other'},
  l=>{l.cuts='missing'}, l=>{l.cuts=[];l.confirmed=[]}, l=>{l.confirmed=[]},
  l=>l.cuts.push(l.cuts[0]), l=>l.cuts[0].movements.pop(),
  l=>{l.cuts[0].participantIds=['a','a']}, l=>{l.cuts[0].result.sheets[0].parts[0].w++},
  l=>l.items.pop(), l=>{l.items[0].number++},
 ]){
  const {ledger,journal}=posted({joint:true});
  damage(ledger,journal);
  assert.throws(()=>validateBackupLedger(ledger,journal),/Карты раскроя/,String(damage));
 }
});

const review=require('../full-review-import.js');
const fixture=require('./fixtures/review-stock-issue.cjs');
const types=require('../project-window-types.js');
const model=require('../measure-model.js');
const {expand}=require('../measure-geometry.js');

function cutWithReservation(copy){
 const f=fixture(),order=f.db.orders[0],links=order.reviewStockLinksV1;
 const free=review.changeStockLink({order,orders:[order],ledger:f.ledger,targetId:links[0].targetId,remove:true});
 const group=free.order.windowTypes.find(t=>t.sourcePools?.length);
 group.count=group.openingCount=2;group.sourcePools[0].newCount=3;
 const right=review.stockTargets(free.order).targets.find(t=>t.side==='Правая'&&t.copyNo===copy);
 const catalog=[{id:f.stock.materialId,unit:'лист',name:'Панель'}];
 const bound=review.changeStockLink({...free,orders:[free.order],catalog,targetId:right.id,stockKey:f.stock.key});
 const spec=types.projectWindowSpecification(bound.order.windowTypes,model,expand);
 const filtered=review.newCutParts(bound.order,spec,bound.ledger);
 const bindings={white:f.stock.materialId},location=f.stock.location,orderId=f.orderId;
 const posting=globalThis.OtCutPosting.commit({result:pack(filtered,{width:3000,height:2000}),
  ledger:bound.ledger,orderId,cutId:'order:'+orderId,costs:{white:100}},{bindings,location,stock:{white:1}});
 const journal=[...f.db.journal,...entries(posting,{materials:catalog,bindings,orderId,date:'2026-01-03',location,prepareDetails:true})];
 return JSON.parse(JSON.stringify({orders:[bound.order],ledger:posting.ledger,journal,right}));
}
for(const reserved of [1,2])test('confirmed recut and backup cover the other copy exactly once, stock on '+reserved,()=>{
 const {orders,ledger,journal,right}=cutWithReservation(reserved);
 const parts=l=>l.cuts[0].result.sheets.flatMap(s=>s.parts);
 const left=parts(ledger).filter(p=>p.partId.startsWith(right.typeId+':')&&p.side==='Левая');
 assert.equal(left.length,2);
 assert.deepEqual(parts(ledger).filter(p=>p.partId===right.partId).map(p=>p.copy),[3-reserved]);
 const before=structuredClone({orders,ledger,journal});
 const check=l=>review.validateStockReservationLedger(orders,l,journal);
 check(ledger);validateBackupLedger(ledger,journal);
 const legacy=structuredClone(ledger);
 delete legacy.cuts[0].participantIds;
 for(const p of parts(legacy))p.windowId='Старое название';
 check(legacy);validateBackupLedger(legacy,journal);
 for(const patch of [{copy:reserved},{copy:0},{copy:undefined},{partId:'foreign'},
   {side:'Левая'},{segment:2},{orderId:'other'},{partId:left[0].partId,side:left[0].side}]){
  const damaged=structuredClone(ledger);
  Object.assign(parts(damaged).find(p=>p.partId===right.partId),patch);
  // Same area, same amounts, incorrect ownership. Checking costs alone cannot detect this.
  validateBackupLedger(damaged,journal);
  assert.throws(()=>check(damaged),/Карта раскроя/);
 }
 const elsewhere=structuredClone(ledger);
 elsewhere.cuts[0].participantIds=['other'];
 parts(elsewhere).find(p=>p.partId===right.partId).copy=reserved;
 // An unrelated participant can use identical part IDs. A root can own a child-only plan.
 elsewhere.cuts[0].movements.forEach(m=>m.orderId='other');
 check(elsewhere);
 assert.deepEqual({orders,ledger,journal},before);
});

test('a live reserved number must be unique, a historical number can be reused',()=>{
 const f=fixture(),check=()=>review.validateStockReservationLedger(f.db.orders,f.ledger,f.db.journal);
 f.ledger.items[1].number=f.stock.number;
 for(const status of ['available','reserved']){
  f.ledger.items[1].status=status;
  assert.throws(check,/Повтор номера/);
 }
 f.ledger.items[1].status='used';
 check();
});
