'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const api=require('../multi-ai-exchange.js');
require('../order-planning.js');
const shared=vm.runInNewContext(fs.readFileSync(require.resolve('../order-planning-shared.js'),'utf8')+';OtOrderShared');
const model=globalThis.OtOrderPlanning;
const clean={
 name:'Учебный заказ',
 windowTypes:[{name:'Тип А',count:2,height:1350,width:1100,depth:200,mode:'advanced',geometry:'rectangle',
  cutPlanningV1:{length:0,depth:0,useProfile:false,allowance:0},
  parts:[
   {side:'Левая',enabled:true,length:1350,depth:200,pieces:[{length:750,depth:190},{length:600,depth:210}]},
   {side:'Правая',enabled:true,length:1350,depth:215},
   {side:'Верхняя',enabled:true,length:1100,depth:230}
  ]}],
 importedCostsV1:[['Материал','шт.',2,421.25]],
 importedPaidWorksV1:[{id:'p1',unit:'шт.',amount:157.9,quantity:1,name:'Подготовка'}],
 importedSillsV1:[{label:'П1',material:'Белый',length:1200,depth:300,count:2}],
 quoteDraftsV1:{mode:'simple',fee:4,vat:0,simple:[['Монтаж','шт.',2,1100.25]],extended:[['Монтаж','шт.',2,950.25],['Подоконники','шт.',2,150]],
  categories:{simple:['slopes'],extended:['slopes','sills']},
  customerFormV1:[{name:'Монтаж',unit:'шт.',role:'slopes'},{name:'Подоконники',unit:'шт.',role:'sills'}],
  pricingVolumeV1:{simple:{metres:7.6,openings:2}}},
 importedTermsV1:{fee:4,vat:0,format:2000,norms:{length:0,depth:0},prices:{labor:200},formats:[{length:3000,width:2000,cost:1200,sale:1800,discount:0}],
  commissionRowsV1:[{name:'Банк',rate:4,amountCents:8802},{name:'Посредник',rate:0,amountCents:0}]}
};
const data=structuredClone(clean),marker='PRIVATE_SENTINEL';let positions=0;
function inject(x){
 if(!x||typeof x!=='object')return;
 for(const v of Object.values(x))inject(v);
 for(const key of ['phone','address','journal','payment','contact','customer','owner','arbitrary','attachment','email','token']){
  x[key]=[{value:marker}];positions++;
 }
 x.toJSON=()=>{throw Error('toJSON called')};
 Object.defineProperty(x,'secret',{get(){throw Error('getter called')},enumerable:true});
}
inject(data);data.windowTypes[0].id=marker;data.windowTypes[0].parts[0].id=marker;
data.quoteDraftsV1.adjustments=[{reason:marker}];data.quoteDraftsV1.customerPaymentTermsV1=marker;
const result=api.exportOrder(data);
assert.deepEqual(result.payload,clean);
assert.equal(JSON.stringify(result).includes(marker),false);
const draft=api.draftFromContext(JSON.stringify(result),model.previewChatOrders);
const parsed=api.inspect(draft,model.previewChatOrders).orders[0];
assert.deepEqual(parsed.windows,[[1350,1100,200,2,215,230]]);
assert.deepEqual(parsed.windowSegments[0][0],clean.windowTypes[0].parts[0].pieces);
assert.deepEqual(parsed.windowPlanning,[clean.windowTypes[0].cutPlanningV1]);
assert.deepEqual(parsed.cost,clean.importedCostsV1);assert.deepEqual(parsed.paidWorks,clean.importedPaidWorksV1);
assert.deepEqual(parsed.sills,clean.importedSillsV1);assert.equal(parsed.paid,0);
for(const mode of ['simple','extended']){
 assert.deepEqual(parsed[mode],clean.quoteDraftsV1[mode]);
 assert.equal(model.quote(parsed[mode],{mode,vat:0},shared).total,2200.5);
}
result.payload.windowTypes[0].parts[0].pieces[0].depth=400;
assert.equal(data.windowTypes[0].parts[0].pieces[0].depth,190);
for(const mutation of [
 x=>x.windowTypes[0].parts[1].depth={phone:marker},
 x=>x.importedPaidWorksV1[0].id=[{private:marker}],
 x=>x.importedCostsV1[0].push(marker),
 x=>x.quoteDraftsV1.simple[0][2]={journal:marker},
 x=>x.quoteDraftsV1.extended[0][0]={name:marker},
 x=>x.importedTermsV1.vat=NaN,
 x=>x.importedSillsV1[0].material={phone:marker},
 x=>Object.defineProperty(x.windowTypes[0],'name',{get(){throw Error('getter called')}}),
 x=>x.quoteDraftsV1.customerFormV1[0].role={snapshot:marker}
]){
 const sample=structuredClone(clean);mutation(sample);assert.throws(()=>api.exportOrder(sample),/структуру расчётных/);
}
const contour={name:'Контур',windowTypes:[{name:'А',mode:'custom',nodes:[{x:0,y:0,depth:220,rise:45}],parts:[{from:{x:50,y:10},to:{x:20,y:10},angle:1.5,radius:100}],copyNos:[1,3],filmLG:'Тест'}]};
const withMetadata=structuredClone(contour);inject(withMetadata);assert.deepEqual(api.exportOrder(withMetadata).payload,contour);
const stock={name:'Тест',windowTypes:[{sourcePools:[{id:marker,newCount:1,existingCount:2,length:800,depth:120,phone:marker}],
 parts:[{stockSource:'unassigned',sourcePool:marker}]}]};
const stockRow=api.exportOrder(stock).payload.windowTypes[0];
assert.equal(stockRow.sourcePools[0].id,stockRow.parts[0].sourcePool);
assert.equal(JSON.stringify(stockRow).includes(marker),false);
assert.equal(stock.windowTypes[0].sourcePools[0].id,marker);
console.log('H-06 OK. Metadata probes '+positions+' (including custom contour), 9 malformed inputs rejected, draft round trip using previewChatOrders, both quotes 2200.50.');
