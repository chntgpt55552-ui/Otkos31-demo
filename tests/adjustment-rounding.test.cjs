'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning-shared.js');
require('../order-planning.js');
const {adjustmentPreview}=globalThis.OtOrderPlanning;
for(const domain of ['commercial','purchase','wage']){
 for(const [mode,qty,value,expected] of [['percent',1,4.1,41021],['unit',0.15,6.70,101],['fixed',1,1.005,101]]){
  test('Adjustment rounds half a kopeck up · '+domain+' · '+mode,()=>{
   const base=1000500;
   const source=[{id:'one',domain,amount:base,qty,unit:'п.м.'}];
   const sign=domain==='wage'?1:-1;
   const rule={id:'a',domain,mode,kind:sign>0?'increase':'discount',base:'original',value,reason:'Сверка'};
   const result=adjustmentPreview(source,[rule]);
   assert.equal(result.history[0].changes[0].delta,sign*expected);
   assert.equal(result.totals[domain].after,base+sign*expected);
   assert.equal(source[0].amount,base);
  });
 }
}
test('An agreed wage increase can exceed 100 percent',()=>{
 const source=[{id:'one',domain:'wage',amount:10000,qty:1,unit:'шт.'}];
 const rule={id:'a',domain:'wage',mode:'percent',kind:'increase',base:'current',value:125,reason:'Сверка'};
 assert.equal(adjustmentPreview(source,[rule]).totals.wage.after,22500);
});
test('Equal remainders keep source order when a fixed discount is split',()=>{
 const rows=[100,300,1000].map((amount,i)=>({id:String(i),domain:'commercial',amount,qty:1,unit:'шт.'}));
 const rule={id:'a',domain:'commercial',mode:'fixed',kind:'discount',base:'current',value:0.02,reason:'Сверка'};
 const result=adjustmentPreview(rows,[rule]);
 assert.deepEqual(result.rows.map(r=>r.amount),[100,299,999]);
 assert.equal(result.totals.commercial.after,1398);
});
