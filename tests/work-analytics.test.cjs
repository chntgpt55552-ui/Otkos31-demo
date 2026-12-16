const test=require('node:test'), assert=require('node:assert/strict');
const {workAnalytics}=require('../work-analytics.js');
test('only explicit same-order links enter work analytics',()=>{
 const entries=[{id:1,orderId:10,kind:'accrual',name:'Откосы',unit:'м',amount:100},{id:1,orderId:20,kind:'accrual',name:'Откосы',unit:'м',amount:200},{orderId:10,kind:'salaryPlan',workId:1,amount:30},{orderId:20,kind:'payment',workId:1,amount:200},{orderId:10,kind:'expense',amount:40}];
 const before=JSON.stringify(entries);
 const result=workAnalytics(entries,rows=>({earned:rows[0].amount,planned:rows[0].amount,current:rows[0].amount-rows.slice(1).reduce((s,t)=>s+t.amount,0)}));
 assert.deepEqual(result,[{name:'Откосы',unit:'м',earned:300,planned:300,directResult:270,workCount:2}]);
 assert.equal(JSON.stringify(entries),before);
});
test('unknown direct cost remains unknown',()=>{
 const result=workAnalytics([{id:1,orderId:1,kind:'accrual'}],()=>({earned:0,planned:0,current:null}));
 assert.equal(result[0].directResult,null);
});

test('a legacy return only credits the original issue in the same order',()=>{
 const work={kind:'accrual',id:'w',orderId:'a',name:'Откосы',amount:100};
 const issue={kind:'stockOut',id:'issue',workId:'w',orderId:'a',amount:30,done:true};
 const refund={kind:'stockReturn',returnOf:'issue',orderId:'a',amount:-20,done:true};
 const data=[work,issue,refund,{...refund,orderId:'b'}];
 const result=workAnalytics(data,rows=>({earned:100,planned:100,current:100-rows.slice(1).reduce((s,t)=>s+t.amount,0)}));
 assert.equal(result[0].directResult,90);
 assert.equal(refund.workId,undefined);
});

test('confirmed output excludes reversed stages even when the sale still names the original crew',()=>{
 require('../order-finance-breakdown.js');
 const {productionFacts}=require('../work-analytics.js');
 const sale={kind:'accrual',id:'w',orderId:'o',brigadeId:'a',qty:5,done:true};
 const stage={kind:'salaryPlan',orderId:'o',id:'paid',stageId:'one',workId:'w',date:'2026-01-03',qty:5,brigadeId:'a',done:true};
 const undo={kind:'executionReversal',orderId:'o',workId:'w',executionId:stage.id,manualQty:0,done:true};
 const redo={...stage,id:'again',stageId:'two',date:'2026-01-04',brigadeId:'b'};
 assert.equal(productionFacts([sale]).direct[0].qty,5);
 const facts=productionFacts([sale,stage,undo,redo]);
 assert.deepEqual(facts.direct,[]);
 assert.deepEqual(facts.confirmed,[{work:sale,entry:redo,qty:5}]);
 assert.equal(productionFacts([sale,stage,undo]).confirmed.length,0);
});
