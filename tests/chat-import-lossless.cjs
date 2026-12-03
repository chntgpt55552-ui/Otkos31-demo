const assert=require('node:assert/strict');
require('../order-planning-shared.js');
require('../order-planning.js');
const preview=globalThis.OtOrderPlanning.previewChatOrders;
const make=(count)=>({version:1,data:[{name:'Synthetic '+count,w:[[1420,1000,380,count]],cost:[['Panel','sheet',1,2200]],simple:[['Work','m',count,1000]],extended:[],mode:'Простое',fee:16,vat:0,paid:0,format:2000}],cat:[]});
for(const count of [23,43]) assert.equal(preview(make(count)).orders[0].windows[0][3],count);
for(const field of ['rooms','parts','leftDepth']){const p=make(23);p.data[0][field]=[];assert.throws(()=>preview(p),/Неподдерживаемые поля/);}
const paid=make(43);paid.data[0].paid=100;assert.throws(()=>preview(paid),/сверки платежей/);
const extra=make(23);extra.revision=1;assert.throws(()=>preview(extra),/Неподдерживаемые поля/);
console.log('Chat import loss prevention passed');
const advanced=make(23);advanced.data[0].w=[[1420,1200,180,23,240,220]];assert.deepEqual(preview(advanced).orders[0].windows[0],[1420,1200,180,23,240,220]);
for(const invalid of [[1420,1200,180,23,240],[1420,1200,180,23,0,220]]){const p=make(23);p.data[0].w=[invalid];assert.throws(()=>preview(p));}
const named=make(23);named.data[0].windowLabels=['Кабинет 1 / Тип A'];assert.deepEqual(preview(named).orders[0].windowLabels,['Кабинет 1 / Тип A']);
assert.deepEqual(preview(make(43)).orders[0].windowLabels,['Тип 1']);
for(const labels of [[],[' '],['A','B'],[42]]){const p=make(23);p.data[0].windowLabels=labels;assert.throws(()=>preview(p),/названия типов/);}
const segmented=make(23);segmented.data[0].windowSegments=[[[[700,180],[720,280]],null,null]];
assert.deepEqual(preview(segmented).orders[0].windowSegments[0][0],[{length:700,depth:180},{length:720,depth:280}]);
for(const pieces of [[[700,180]],[[700,0],[720,280]],[]]){const p=make(23);p.data[0].windowSegments=[[pieces,null,null]];assert.throws(()=>preview(p));}
assert.deepEqual(preview(make(43)).orders[0].windowSegments,[null]);
const sill=make(23);sill.data[0].sills=[['Кабинет','Danke',1450,350,2]];
assert.deepEqual(preview(sill).orders[0].sills,[{label:'Кабинет',material:'Danke',length:1450,depth:350,count:2}]);
assert.deepEqual(preview(make(43)).orders[0].sills,[]);
for(const row of [['A','',1450,350,2],['A','Danke',0,350,2],['A','Danke',1450,350,1.5]]){const p=make(23);p.data[0].sills=[row];assert.throws(()=>preview(p));}
const validate=globalThis.OtOrderPlanning.validateSills;
assert.deepEqual(validate([[' A ',' Danke ','1450','350','2']]),preview({...make(23),data:[{...make(23).data[0],sills:[[' A ',' Danke ','1450','350','2']]}]}).orders[0].sills);
for(const value of [true,'',Infinity,-1])assert.throws(()=>validate([['A','Danke',value,350,2]]));
assert.throws(()=>validate(Array.from({length:301},()=>['A','Danke',1450,350,2])));

const historical=make(23);historical.data[0].paidWorks=[{id:'w1',name:'Work',quantity:2,unit:'m',amount:100.25}];assert.deepEqual(preview(historical).orders[0].paidWorks,historical.data[0].paidWorks);
assert.deepEqual(preview(make(23)).orders[0].paidWorks,[]);
