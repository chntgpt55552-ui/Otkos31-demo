'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../r05-materials.js');
const {openPlan}=globalThis.OtR05Materials;
test('material demand uses the same open quantities for the card and the warehouse',()=>{
 const plan={orderId:0,kind:'materialPlan',qty:36,materialId:'profile'};
 const active={status:'В работе'};
 assert.ok(openPlan(plan,active));
 for(const patch of [{done:true},{qty:0},{customerOwned:true},{cutSource:'cut'},{orderId:null}])
  assert.equal(openPlan({...plan,...patch},active),false);
 for(const status of ['Исполнено','Выполнено','Закрыто','Отказ'])assert.equal(openPlan(plan,{status}),false);
 assert.equal(openPlan(plan,{archived:true}),false);
 assert.ok(openPlan({...plan,done:false},active));
});
