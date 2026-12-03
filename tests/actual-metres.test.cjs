const {test}=require('node:test');const assert=require('node:assert/strict');require('../order-finance-breakdown.js');const {ledgerMetres}=globalThis.OtOrderFinanceBreakdown;
const work={id:'w',orderId:'o',kind:'accrual',financeCentre:'slopes',unit:'п.м.',qty:10,done:false};
const stage={kind:'salaryPlan',orderId:'o',workId:'w',stageId:'s',done:true,qty:4};
test('partial actual metres',()=>assert.deepEqual(ledgerMetres([work,stage],true),{slopes:4,sills:0}));
test('planned metres unchanged',()=>assert.equal(ledgerMetres([work,stage]).slopes,10));
test('foreign order excluded',()=>assert.equal(ledgerMetres([work,{...stage,orderId:'other'}],true).slopes,0));
test('cap at contract',()=>assert.equal(ledgerMetres([work,{...stage,qty:20}],true).slopes,10));
test('invalid stage unknown',()=>assert.equal(ledgerMetres([work,{...stage,qty:-1}],true).slopes,null));
test('completed work not counted twice',()=>assert.equal(ledgerMetres([{...work,done:true},stage],true).slopes,10));
