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
