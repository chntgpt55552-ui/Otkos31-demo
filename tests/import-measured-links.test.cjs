const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
require('node:vm').runInThisContext(readFileSync(require.resolve('../order-planning-shared.js'),'utf8'));
require('../order-planning.js');
const model=globalThis.OtOrderPlanning;
const spec={rows:[{id:'a',name:'Окно А',parts:[{id:'a-top'}]},{id:'b',name:'Окно Б',parts:[{id:'b-top'}]}],
 parts:[{partId:'a-top',length:1000,count:2},{partId:'b-top',length:1500,count:2}]};
const order={id:'house',importedCostsV1:[['Монтаж откосов','п.м.',3,300],['Монтаж подоконников','п.м.',1,400],['F-профиль','м',8,50]],
 importedSillsV1:[{label:'Зал',material:'Эконом',length:1700,depth:200,count:2}],importedTermsV1:{fee:0,vat:0},
 quoteVersionsV1:[{mode:'simple',version:1,total:5000,rows:[['Откосы','п.м.',5,1000]],vat:0}]};
const source=(items,label)=>items.find(g=>g.label.includes(label)).id;
const link=(i,source)=>({name:order.importedCostsV1[i][0],unit:order.importedCostsV1[i][1],source});

test('legacy work metres keep their history until explicitly mapped; forecasts use current slope and sill geometry',()=>{
 const groups=model.costMeasurementGroups(order,spec);
 assert.equal(model.productionCostSource({order}).total,170000);
 assert.equal(model.linkedImportedCosts(order),order.importedCostsV1);
 assert.equal(model.importedMetreWork(order.importedCostsV1[0]),true);
 assert.equal(model.importedMetreWork(order.importedCostsV1[2]),false);
 const linked={...order,importedCostLinksV1:[link(0,source(groups,'основная ставка')),link(1,source(groups,'Подоконники'))]};
 const before=JSON.stringify(linked);
 assert.deepEqual(model.linkedImportedCosts(linked,spec).map(r=>r[2]),[5,3.4,8]);
 assert.equal(model.productionCostSource({order:linked,spec}).total,326000);
 assert.equal(model.importedOrderFinance(linked,undefined,spec).profit,1740);
 const longer={...spec,parts:[spec.parts[0],{...spec.parts[1],length:2500}]};
 assert.deepEqual(model.linkedImportedCosts(linked,longer).map(r=>r[2]),[7,3.4,8]);
 assert.equal(JSON.stringify(linked),before);
});

test('separate window types may be assigned individually while overlapping scopes and lost bindings fail closed',()=>{
 const groups=model.costMeasurementGroups(order,spec),first=source(groups,'Окно А'),second=source(groups,'Окно Б'),all=source(groups,'основная ставка');
 const project=(links,details={})=>model.linkedImportedCosts({...order,...details,importedCostLinksV1:links},spec);
 assert.deepEqual(project([link(0,first),link(1,second)]).map(r=>r[2]),[2,3,8]);
 assert.throws(()=>project([link(0,all),link(1,first)]),/несколько раз/);
 assert.throws(()=>project([link(0,first),link(0,second)]),/несколько раз/);
 assert.throws(()=>project([link(0,'removed')]),/недоступна/);
 assert.throws(()=>project([link(0,all)],{importedCostsV1:[order.importedCostsV1[0],...order.importedCostsV1]}),/Уточните привязку/);
 assert.throws(()=>project([link(2,all)]),/Уточните привязку/);
 assert.throws(()=>model.productionCostSource({order:{...order,importedCostLinksV1:[link(0,all)]}}),/недоступна/);
});

test('an unidentified linear stock item can be classified as material without unlocking a measured installation or retaining its geometry link',()=>{
 const raw=['Контур Р-19','м',12,10],tag={name:raw[0],unit:raw[1]};
 const marked={...order,importedCostsV1:[...order.importedCostsV1,raw],importedMaterialRowsV1:[tag]};
 assert.equal(model.importedMetreWork(raw),true);
 assert.equal(model.importedCanSetMaterial(raw),true);
 assert.equal(model.importedMetreWork(raw,[tag]),false);
 assert.equal(model.productionCostSource({order:marked}).rows.at(-1).category,'materials');
 const revised={...marked,importedCostsV1:[...marked.importedCostsV1.slice(0,-1),[tag.name,tag.unit,10,10]]};
 assert.equal(model.productionCostSource({order:revised}).rows.at(-1).amount,10000);
 const sourceId=model.costMeasurementGroups(marked,spec)[0].id;
 assert.throws(()=>model.linkedImportedCosts({...marked,importedCostLinksV1:[{...tag,source:sourceId}]},spec),/привязку строки/);
 const wageTag={name:order.importedCostsV1[0][0],unit:order.importedCostsV1[0][1]};
 assert.equal(model.importedCanSetMaterial(order.importedCostsV1[0]),false);
 assert.equal(model.importedMetreWork(order.importedCostsV1[0],[wageTag]),true);
 assert.throws(()=>model.productionCostSource({order:{...order,importedMaterialRowsV1:[wageTag]}}),/назначение материала/);
 assert.throws(()=>model.productionCostSource({order:{...marked,importedCostsV1:[...marked.importedCostsV1,raw]}}),/назначение материала/);
});
