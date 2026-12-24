const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('function otReconcileImportedPaidWorks'),html.indexOf('function otChatOrderKey'));
const model=require('../measure-model.js'),geometry=require('../measure-geometry.js');
const context={structuredClone};for(const file of ['order-planning-shared.js','order-planning.js'])require('node:vm').runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8'),context);const planning=context.OtOrderPlanning;
const api=new Function('model','geometry','planning','crypto',`const window={OtMeasurementModel:model,OtMeasureGeometry:geometry,OtOrderPlanning:planning};const otWindowSpec=rows=>rows.flatMap(w=>model.specification(w,geometry.expand));${code};return {patch:otChatMeasurementPatch,totals:otChatQuoteTotals,mismatch:otChatQuoteMismatch,assertTotals:otChatAssertQuoteTotals};`)(model,geometry,planning,require('node:crypto'));
test('measurement replay is blocked after serialization, reordered rows or change from four to six fields',()=>{
 const raw=[['1400','1200','250','2'],['1500','1000','260','1','270','280']];
 const first=api.patch({id:'a',windowTypes:[]},raw);
 assert.equal(first.windowTypes.reduce((n,w)=>n+w.count,0),3);
 assert.equal(first.windowTypes[1].parts[2].depth,280);
 const restored=JSON.parse(JSON.stringify(first));const before=JSON.stringify(restored);
 assert.throws(()=>api.patch(restored,[[1500,1000,260,1,270,280],[1400,1200,250,1,250,250],[1400,1200,250,1]]),/уже импортированы/);
 assert.equal(JSON.stringify(restored),before);
 const edited={...restored,windowTypes:restored.windowTypes.map(w=>({...w,count:1}))};
 assert.throws(()=>api.patch(edited,raw),/уже импортированы/);
 assert.equal(api.patch({id:'another'},raw).windowTypes.length,2);
 const next=api.patch(restored,[[1600,1000,260,1]]);assert.equal(next.windowTypes.length,3);assert.equal(next.windowTypes[0].id,first.windowTypes[0].id);
 assert.equal(next.chatMeasurementImportsV1.length,2);
});
test('legacy order without receipts is protected against repeat; different depths are not silently conflated',()=>{
 const rows=[[1400,1200,250,2],[1500,1000,260,1,270,280]];
 const {windowTypes}=api.patch({},rows);assert.throws(()=>api.patch({windowTypes},rows),/уже импортированы/);
 const next=api.patch({windowTypes},[[1500,1000,260,1,270,281]]);assert.equal(next.windowTypes.length,3);
});
test('commercial preview uses real quote rounding, warns only when two complete totals differ, preserves optional alternative',()=>{
 const o={mode:'simple',vat:0,simple:[['Работы','шт.',2,500]],extended:[['Материал','шт.',1,400],['Работа','шт.',2,300]]};
 assert.deepEqual(api.totals(o),{simple:1000,extended:1000});assert.equal(api.mismatch(o),false);
 const wrong={...o,extended:[['Работы','шт.',1,1100]]};assert.equal(api.mismatch(wrong),true);assert.throws(()=>api.assertTotals({orders:[wrong]}),/импорт остановлен/);assert.doesNotThrow(()=>api.assertTotals({orders:[o]}));
 assert.equal(api.mismatch({...o,extended:[]}),false);assert.equal(api.mismatch({...o,extended:[['Работы','шт.',1,null]]}),false);
});

test('measurement classifier never discards additional order, sill or complex geometry fields',()=>{
 const ai=require('../multi-ai-exchange.js');const row={height:1400,width:1200,depth:250,count:2};const envelope={schemaVersion:1,units:'mm',windows:[row]};
 assert.equal(ai.classifyImport(JSON.stringify(envelope)).kind,'measurements');
 for(const field of ['sills','journal','cost'])assert.throws(()=>ai.classifyImport(JSON.stringify({...envelope,[field]:[]})),/Неподдерживаемые поля замеров/);
 for(const field of ['finish','segments','name'])assert.throws(()=>ai.classifyImport(JSON.stringify({...envelope,windows:[{...row,[field]:'x'}]})),/Неподдерживаемые поля замера/);
 assert.throws(()=>ai.classifyImport(JSON.stringify({...envelope,windows:[{...row,leftDepth:200,rightDepth:200,topDepth:200}]})),/Неподдерживаемые поля замера/);
});
