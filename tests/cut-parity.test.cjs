'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const root='../';
globalThis.OtOrderShared=vm.runInNewContext(fs.readFileSync(require.resolve(root+'order-planning-shared.js'),'utf8')+'\nOtOrderShared');
require(root+'order-planning.js');
const plan=globalThis.OtOrderPlanning;
const engine=require(root+'cutting-engine.js');
const geometry=require(root+'measure-geometry.js');
const measure=require(root+'measure-model.js');
const catalog=require(root+'project-window-types.js');
const kit=require(root+'opening-kit.js');
function check(sheets,expected){
 const observed=sheets.flatMap(s=>s.parts);
 assert.equal(observed.length,9);
 assert.deepEqual(Array.from(observed,x=>x.id).sort(),expected.map(x=>x.id).sort());
 for(const s of sheets){
  let area=0;
  for(const [i,t] of s.parts.entries()){
   const origin=expected.find(p=>p.id===t.id);
   assert.ok(t.x>=0&&t.y>=0&&t.x+t.w<=3000&&t.y+t.h<=2000);
   assert.ok(t.w===origin.w&&t.h===origin.h||origin.rotate&&t.w===origin.h&&t.h===origin.w);
   area+=t.w*t.h;
   for(const q of s.parts.slice(0,i))assert.ok(t.x+t.w<=q.x||q.x+q.w<=t.x||t.y+t.h<=q.y||q.y+q.h<=t.y);
  }
  assert.equal(area+s.free.reduce((v,r)=>v+r.w*r.h,0),6000000);
 }
}
for(const [width,height,depth] of [[1000,1400,450],[1400,1500,400]]){
 test('Planning and production, three openings, no remnants '+[width,height,depth].join('×'),()=>{
  const rows=[{id:'W1',name:'Окна',count:3,width,height,geometry:'rectangle',mode:'simple',parts:measure.simpleParts(width,height,depth)}];
  const spec=catalog.projectWindowSpecification(rows,measure,geometry.expand),norms={length:50,depth:20};
  const orderKit={items:[1,2,3].map(copy=>({copy,rowId:'W1',no:copy}))};
  const r=plan.compare(spec,{norms,formats:[{length:3000,width:1500,cost:1620,sale:1750,discount:0},{length:3000,width:2000,cost:2200,sale:3600,discount:0}]});
  const v=r.variants[1];
  check(v.sheets,r.items);
  const production=kit.withOpeningNumbers(spec,orderKit).map(pt=>({...pt,...plan.panelDimensions(pt,norms)}));
  const pack=engine.pack(production,{width:3000,height:2000,remnants:[]});
  assert.equal(pack.unplaced.length,0);
  for(const s of pack.sheets)for(const t of s.parts){
   assert.equal(t.openingNo,t.copy);
   t.id=(production.findIndex(pt=>pt.partId===t.partId)+1)+'-'+t.copy;
  }
  check(pack.sheets,r.items);
  assert.deepEqual([v.sheets.length,pack.sheets.length,v.panel],[1,1,220000]);
 });
}
