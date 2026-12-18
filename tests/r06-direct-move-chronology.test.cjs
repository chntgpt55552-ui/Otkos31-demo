'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
// Exercise the exact inline production warehouse core, with its real decimal,
// receipt and direct-material modules. No copied valuation implementation.
const html=fs.readFileSync('index.html','utf8');
const scripts=Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi),m=>m[1]);
const shared=scripts.find(s=>s.includes('const otWarehouseKinds ='));
const stock=scripts.find(s=>s.includes('function otPostedStock(t)'));
const ctx=vm.createContext({});ctx.window=ctx;
for(const file of ['decimal-money.js','cutting-stock.js','r05-materials.js'])
 vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
vm.runInContext(shared.slice(shared.indexOf('const otCashKinds ='),shared.indexOf('function txStatusText(t)'))+
 shared.slice(shared.indexOf('const otHasId ='),shared.indexOf('function otProtectPosted(')),ctx);
vm.runInContext(stock,ctx,{filename:'index-stock-core.js'});
const m={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const loc='Основной склад',site='object:a';
const common={name:m.name,materialId:m.id,unit:m.unit,materialBaseUnit:m.unit,materialFactor:1,location:loc};
const receipt=(id,owner)=>({...common,id,kind:'purchase',orderId:null,procurementOrderIdV1:owner,
 qty:2,price:100,amount:200,date:'2026-01-01',stockReceived:true,stockReceivedOn:'2026-01-01',done:false,paid:false});
const issue={...common,id:'old',kind:'stockOut',orderId:'a',qty:2,price:100,amount:200,stockCost:200,
 date:'2026-01-03',done:true,paid:false};
const returned={...common,id:'returned',kind:'stockReturn',orderId:'a',qty:2,price:100,amount:-200,
 returnOf:'old',date:'2026-01-04',comment:'Возврат',done:true,paid:false};
const move=(owner,qty=1)=>({...common,id:'movement',kind:'stockMove',orderId:null,orderMoveV1:owner,
 toLocation:site,qty,price:0,amount:0,date:'2026-01-02',done:true,paid:false});
const baseline=()=>[receipt('pa','a'),receipt('pb','b'),issue];
const freeze=(old,next)=>ctx.otFreezeStockCosts(next,old,[m]);
const report=rows=>ctx.otStockReport(rows,[m]);
for(const restore of [false,true])test('backdated move cannot displace legacy address consumption'+(restore?' even after later return':''),()=>{
 const old=baseline();if(restore)old.push(returned);
 const saved=JSON.stringify(old);
 assert.equal(report(old).issues.length,0);
 const next=structuredClone([...old,move('a')]);
 assert.throws(()=>freeze(old,next),/Сверьте.*перемещен/i);
 assert.equal(JSON.stringify(old),saved);
 assert.equal(JSON.stringify(next.slice(0,old.length)),saved);
});
test('backdated move for a different order with its own residual stock is valid',()=>{
 const old=baseline(),next=structuredClone([...old,move('b')]);
 const result=freeze(old,next).after;
 assert.equal(result.issues.length,0);
 assert.equal(result.directStock.get(m.id).get('a').qty,0);
 assert.equal(result.directStock.get(m.id).get('b').locations[site],1);
 assert.equal(result.rows[0].value,200);
 assert.deepEqual(next.slice(0,old.length),old);
});
test('a previous mixed custody conflict is not silently repaired or enlarged by a new move',()=>{
 const legacy={...move('a'),id:'legacy-move'};delete legacy.orderMoveV1;
 const old=[receipt('pa','a'),receipt('pb','b'),legacy,issue];
 const next=structuredClone([...old,{...move('b',.5),date:'2026-01-05'}]);
 const before=JSON.stringify(old);
 assert.equal(report(old).issues.length,0);
 assert.doesNotThrow(()=>freeze(old,next));
 assert.equal(JSON.stringify(old),before);
});
