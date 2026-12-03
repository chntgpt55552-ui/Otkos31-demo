const assert=require('node:assert/strict');
require('../order-finance-breakdown.js');
const calc=globalThis.OtOrderFinanceBreakdown.breakdown;
const rows=[
 {id:'income-s',centre:'slopes',kind:'revenue',amount:100000},
 {id:'income-w',centre:'sills',kind:'revenue',amount:30000},
 {id:'panel',centre:'slopes',kind:'cost',amount:20000},
 {id:'sill',centre:'sills',kind:'cost',amount:12000},
 {id:'transport',centre:'slopes',kind:'cost',amount:5000}
];
const result=calc(rows);
assert.deepEqual(result.slopes,{revenue:100000,cost:25000,profit:75000});
assert.deepEqual(result.sills,{revenue:30000,cost:12000,profit:18000});
assert.deepEqual(result.total,{revenue:130000,cost:37000,profit:93000});
assert.equal(calc([]).total.profit,0);
assert.deepEqual(rows[0],{id:'income-s',centre:'slopes',kind:'revenue',amount:100000});
for(const invalid of [
 [...rows,rows[0]],
 [{id:'x',centre:'shared',kind:'cost',amount:100}],
 [{id:'x',centre:'slopes',kind:'cost',amount:1.5}],
 [{id:'x',centre:'sills',kind:'cost',amount:-1}],
 [{id:'x',centre:'sills',kind:'payment',amount:1}],
 [{id:'x',centre:'sills',kind:'cost',amount:Number.MAX_SAFE_INTEGER},{id:'y',centre:'sills',kind:'cost',amount:1}]
])assert.throws(()=>calc(invalid));
console.log('Finance breakdown invariants passed');
