const {test}=require('node:test');const assert=require('node:assert/strict');
const {summarizeWindowTypes:s}=require('../project-window-types.js');
const orders=[{id:'h'},{id:'l',parent:'h'},{id:'f',parent:'l'},{id:'r',parent:'h'},{id:'c'}];
const types=[145,34,67,17].map((planned,i)=>({id:i+1,planned}));
test('hospital allocation counts each direct allocation once',()=>{const r=s(orders,'h',types,[{projectId:'f',typeId:1,quantity:100},{projectId:'r',typeId:1,quantity:45}]);assert.equal(r[0].remaining,0);assert.equal(r.reduce((n,t)=>n+t.planned,0),263);});
test('reject overflow, duplicates, foreign projects and invalid quantity',()=>{for(const a of [[{projectId:'f',typeId:1,quantity:146}],[{projectId:'c',typeId:1,quantity:1}],[{projectId:'f',typeId:1,quantity:0.5}],[{projectId:'f',typeId:1,quantity:1},{projectId:'f',typeId:1,quantity:2}]])assert.throws(()=>s(orders,'h',types,a));});
test('bottom-up unplanned type in cottage',()=>assert.deepEqual(s(orders,'c',[{id:1}],[{projectId:'c',typeId:1,quantity:3}]),[{typeId:'1',planned:null,allocated:3,remaining:null}]));
