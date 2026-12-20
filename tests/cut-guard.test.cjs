'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../cutting-engine.js');
const shared=require('../chat-lab/cut.mjs');
const stock=require('../cutting-remnants.js');
const dims={width:3000,height:2000};
const base=()=>[1550,1550,1450].map((length,i)=>({length,depth:420,count:3,copyNos:[2,4,8],openingNos:[11,33,66],side:['left','right','top'][i],partId:'P'+i,orderId:'ORDER',finish:i?'laminated':'white',segment:i+1}));
test('Preserve copy numbers, assigned openings, segments, finish and order on alternative map',()=>{
 const source=base(),before=structuredClone(source);
 const out=engine.pack(source,dims);assert.equal(out.sheets.length,1);assert.deepEqual(source,before);
 for(const item of out.sheets[0].parts){
  const origin=source.find(p=>p.partId===item.partId);
  assert.equal(item.openingNo,origin.openingNos[origin.copyNos.indexOf(item.copy)]);
  for(const key of ['side','finish','orderId','segment','length','depth'])assert.equal(item[key],origin[key]);
  assert.equal(item.rotated,item.w!==item.length);
 }
 const classified=stock.classify(out);
 assert.equal(classified.sheets.length,1);
 assert.equal(classified.sheets[0].free.reduce((n,r)=>n+r.area,0),6000000-(1550*6+1450*3)*420);
});
test('Keep available remnants and distinct materials separate',()=>{
 const r=engine.pack(base(),{...dims,remnants:[{status:'available',width:1550,height:420,key:'A',number:1,material:'white'}]});
 assert.equal(r.sheets[0].remnantKey,'A');assert.equal(r.sheets[0].parts.length,1);
 const parts=base();parts[0].material='other';
 const out=engine.pack(parts,dims);assert.ok(out.sheets.length>=2);
 for(const s of out.sheets)assert.ok(s.parts.every(p=>p.material===s.material));
});
test('Keep fixed arcs and oversized items, reject duplicate copy numbers',()=>{
 const r=engine.pack([{length:1650,depth:2500,geometry:'arch',count:1}],dims);
 assert.equal(r.unplaced.length,1);assert.equal(r.sheets.length,0);
 assert.throws(()=>engine.pack([{...base()[0],copyNos:[2,2,8]}],dims),/номера/);
});
test('Invalid cheaper candidate is discarded, including overlapping cells',()=>{
 const saved=globalThis.OtOrderShared;
 try{
  globalThis.OtOrderShared={compareCuts(items,w,h){const r=shared.compareCuts(items,w,h);r.sheets[0].parts[1].x=r.sheets[0].parts[0].x;r.sheets[0].parts[1].y=r.sheets[0].parts[0].y;return r;}};
  const r=engine.pack(base(),dims);assert.equal(r.sheets.length,2);
 }finally{globalThis.OtOrderShared=saved;}
});
test('Leave tie-breaking, small work orders and minimum-by-area cases unchanged',()=>{
 const saved=globalThis.OtOrderShared;
 let calls=0;
 try{
  globalThis.OtOrderShared={compareCuts(){calls++;throw Error('unexpected');}};
  const r=engine.pack([{length:600,depth:200,count:1}],{width:1000,height:700});
  assert.equal(r.sheets[0].parts[0].rotated,true);assert.equal(r.sheets[0].free[0].h,100);
  assert.equal(engine.pack([{length:3000,depth:2000,count:2}],dims).sheets.length,2);
  assert.equal(calls,0);
 }finally{globalThis.OtOrderShared=saved;}
});
