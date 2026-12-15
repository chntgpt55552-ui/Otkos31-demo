const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../material-usage-plan.js');
const work={id:'w',orderId:'o',qty:40};
const row={workId:'w',orderId:'o',materialId:'foam',unit:'баллон',qty:20};
const propose=(patch={})=>globalThis.OtMaterialUsagePlan.propose({work,completed:0,quantity:10,specification:[row],actual:[],...patch});
test('first stage consumes proportional quantity',()=>assert.equal(propose()[0].qty,5));
test('next stage accounts for actual previous overuse',()=>assert.equal(propose({completed:10,actual:[{...row,qty:6,kind:'stockOut',done:true} ]})[0].qty,4));
test('final stage uses remaining specification',()=>assert.equal(propose({completed:30,actual:[{...row,qty:14,kind:'stockOut',done:true} ]})[0].qty,6));
test('excludes customer materials, cutting sources and unrelated works',()=>assert.deepEqual(propose({specification:[{...row,customerOwned:true},{...row,cutSource:true},{...row,workId:'other'}]}),[]));
test('already consumed material never generates negative usage',()=>assert.deepEqual(propose({actual:[{...row,qty:8,kind:'stockOut',done:true}]}),[]));
test('rejects excess work and invalid specification',()=>{assert.throws(()=>propose({completed:35}));assert.throws(()=>propose({specification:[{...row,qty:-1}]}));});
test('prepared material remains distinct from raw material',()=>assert.equal(propose({specification:[row,{...row,prepared:true}]}).length,2));
test('pending stock and damage do not count as productive consumption',()=>assert.equal(propose({actual:[{...row,qty:2,kind:'stockOut',done:false},{...row,qty:2,kind:'stockOut',done:true,materialAction:'damage'}]})[0].qty,5));

test('actual prepared consumption uses production journal marker',()=>assert.equal(propose({specification:[{...row,prepared:true}],actual:[{...row,qty:2,kind:'stockOut',done:true,preparedConsumption:true} ]})[0].qty,3));

test('specification linkage preserves original position and rejects cross-order links',()=>{const position={...row,workId:undefined,id:'p',kind:'stockOut',origin:'Спецификация',done:false};const args={position,work:{...work,kind:'accrual'},material:{id:'foam'},unit:'баллон'};const linked=globalThis.OtMaterialUsagePlan.link(args);assert.equal(linked.workId,'w');assert.equal(linked.id,'p');assert.equal(position.workId,undefined);assert.throws(()=>globalThis.OtMaterialUsagePlan.link({...args,work:{...args.work,orderId:'other'}}));assert.throws(()=>globalThis.OtMaterialUsagePlan.link({...args,position:{...position,done:true}}));});

test('journal linkage replaces exactly one position without mutation',()=>{const p={...row,id:'p',workId:undefined,kind:'stockOut',origin:'Спецификация',done:false};const w={...work,kind:'accrual'};const journal=[p,w];const args={journal,positionId:'p',workId:'w',materials:[{id:'foam'}]};const next=globalThis.OtMaterialUsagePlan.linkJournal(args);assert.equal(next.length,2);assert.equal(next[0].workId,'w');assert.equal(next[1],w);assert.equal(p.workId,undefined);assert.throws(()=>globalThis.OtMaterialUsagePlan.linkJournal({...args,journal:[p,p,w]}));assert.throws(()=>globalThis.OtMaterialUsagePlan.linkJournal({...args,workId:'missing'}));});

test('net use follows the original issue, including partial returns in any journal order',()=>{
 const issue={...row,kind:'stockOut',done:true,id:77,qty:6};
 const back={kind:'stockReturn',done:true,returnOf:'77',orderId:'o',materialId:'foam',unit:'баллон',qty:1};
 const actual=[{...back,id:'a'},issue,{...back,id:'b',qty:.5},
  {...back,id:'draft',done:false},{...back,id:'other',orderId:'other'},
  {...back,id:'unit',unit:'л'},{...back,id:'other-kind',materialId:'tape'},
  {...back,id:'orphan',returnOf:78},{...back,id:'foreign',workId:'another'}];
 const before=structuredClone(actual);
 assert.equal(propose({completed:10,actual})[0].qty,5.5);
 assert.deepEqual(actual,before);
 assert.equal(propose({actual:[issue,{...back,qty:6}]})[0].qty,5);
});
test('returns cannot increase usage beyond plan or offset unrelated issues',()=>{
 const issue={...row,kind:'stockOut',done:true,id:'i',qty:2};
 const back={...issue,kind:'stockReturn',id:'r',returnOf:'i'};
 for(const qty of [-1,NaN,Infinity,3])assert.throws(()=>propose({actual:[issue,{...back,qty}]}),/возврат/i);
 assert.throws(()=>propose({actual:[issue,back,{...back,id:'r2'}]}),/возврат/i);
 assert.throws(()=>propose({actual:[issue,issue,back]}),/списани/i);
});
