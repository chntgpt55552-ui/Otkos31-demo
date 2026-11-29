const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const sampleOrders=JSON.parse(html.match(/const sampleOrders=(\[.*?\]);/)[1]);
const code=html.split('// One-time development fixture;')[1].split('// v28:')[0];
function run(database,storageRecovery=null){
 let calls=0;
 const execute=new Function('database','storageRecovery','sampleOrders','window','commitDatabase','renderOrders','console',code.slice(code.indexOf('window.addEventListener'))+'\nreturn database;');
 const result=execute(database,storageRecovery,sampleOrders,{addEventListener:(_,fn)=>fn()},()=>calls++,()=>{},console);
 return {result,calls};
}
test('existing projects preserved and test tree added once',()=>{
 const original={orders:[{id:'real',name:'Existing',parent:null}],journal:[{id:1,orderId:'real'}]};
 const {result,calls}=run(original);
 assert.equal(calls,1);assert.equal(result.orders.length,15);
 assert.deepEqual(result.orders[0],original.orders[0]);assert.deepEqual(result.journal,original.journal);
 const ids=new Set(result.orders.map(o=>o.id));
 for(const o of result.orders)if(o.parent!=null)assert.ok(ids.has(o.parent));
 assert.equal(run(result).calls,0);
 assert.equal(run({...result,orders:original.orders}).calls,0);
});
test('fresh fixture not duplicated; recovery does not write',()=>{
 const db={orders:sampleOrders,journal:[]};
 assert.equal(run(db).result.orders.length,14);
 assert.equal(run(db,'backup').calls,0);
 assert.equal(run(db,'blocked').calls,0);
});
