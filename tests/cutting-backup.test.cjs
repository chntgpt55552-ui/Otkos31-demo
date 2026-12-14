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
