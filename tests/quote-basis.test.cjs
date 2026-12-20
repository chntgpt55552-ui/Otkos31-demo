'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
globalThis.OtOrderShared=vm.runInNewContext(fs.readFileSync(require.resolve('../order-planning-shared.js'),'utf8')+'\nOtOrderShared');
require('../order-planning.js');
require('../calculation-packet.js');
const model=globalThis.OtOrderPlanning;
function offer(sill=false){
 const rows=[['Белые откосы','п.м.',4,1100],['Ламинированные откосы','п.м.',4,2200],['Монтаж откосов','п.м.',8,750]];
 if(sill)rows.push(['Подоконники','п.м.',2.4,1200]);
 const tags=rows.map(([name,unit],i)=>({name,unit,role:['slopes','slopes','slopes:metres','sills:metres'][i]}));
 const q={...model.quote(rows,{mode:'extended',version:1,project:'Учебный проект',vat:0}),fee:16,customerFormV1:tags};
 q.pricingVolumeV1=model.quotePricingVolume(q,null,tags);
 return q;
}
function report(q,sill=false){
 const spec={rows:[{count:2}],parts:[{length:1500,count:4},{length:1000,count:2}]};
 const sills=sill?[{length:1200,depth:300,count:2}]:[];
 const r=globalThis.OtCalcPacket.report({q,spec,sills});
 const rows=title=>r.tables.find(t=>t.title===title).rows;
 return {length:r.linear,volume:rows('Откосы и подоконники'),rate:rows('Выручка на погонный метр'),total:r.result.revenue};
}
for(const sill of [false,true])test('Report counts explicitly grouped sale and installation metres once'+(sill?' with sills':''),()=>{
 const q=offer(sill),copy=structuredClone(q),actual=report(q,sill);
 const simple=model.customerQuoteForms(q,q.customerFormV1).simple;
 assert.equal(actual.length,sill?10.4:8);
 assert.equal(actual.total,sill?22080:19200);
 assert.equal(actual.volume[0][1],'8 / 8');
 assert.equal(actual.rate[0][1].replace(/\s/g,''),'2400,00₽');
 assert.deepEqual(actual,report(simple,sill));
 assert.deepEqual(q,copy);
});
test('Explicit paid volume governs overall commercial rate even if measurement differs',()=>{
 const q=offer();
 q.pricingVolumeV1.metres=10;
 const r=report(q);
 assert.equal(r.length,10);
 assert.equal(r.volume.at(-1)[1],'10 / 8');
 assert.equal(r.rate.at(-1)[1].replace(/\s/g,''),'1920,00₽');
 assert.equal(r.rate.at(-1)[2].replace(/\s/g,''),'2400,00₽');
});
