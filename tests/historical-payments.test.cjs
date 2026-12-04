const assert=require('node:assert/strict');
require('../order-finance-breakdown.js');
const {historicalPayments}=globalThis.OtOrderFinanceBreakdown;

test('historical payments separate linked and unresolved rows without posting',()=>{
 const rows=[
  {id:'p1',orderId:'o1',amount:100,paid:true,date:'2026-12-01'},
  {id:'p2',amount:50,done:true,date:'2026-12-02'},
  {id:'p3',orderId:'o2',amount:25,paid:true,date:'2026-12-03'}
 ];
 assert.deepEqual(historicalPayments(rows,['o1']),{
  count:3,totalCents:17500,linkedCents:10000,unlinkedCents:7500,
  unlinked:['p2','p3'],requiresReconciliation:true
 });
});

test('historical payment validation rejects duplicates, drafts and invalid amounts',()=>{
 assert.throws(()=>historicalPayments([{id:'p',amount:10,paid:true},{id:'p',amount:5,paid:true}]),/историческую оплату/);
 assert.throws(()=>historicalPayments([{id:'p',amount:10,paid:false}]),/не подтверждена/);
 assert.throws(()=>historicalPayments([{id:'p',amount:10.001,paid:true}]),/историческую оплату/);
 assert.throws(()=>historicalPayments([{id:'p',amount:10,paid:true,date:'01.12.2026'}]),/дату/);
});
console.log('Historical payment reconciliation passed');
