const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const adapter=require('../full-review-import.js'),fixture=require('./fixtures/full-review-synthetic.cjs');
const measurement=require('../measure-model.js'),geometry=require('../measure-geometry.js'),projects=require('../project-window-types.js');
const ctx={structuredClone};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../order-planning-shared.js'),'utf8'),ctx);
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../order-planning.js'),'utf8'),ctx);
globalThis.OtOrderPlanning=ctx.OtOrderPlanning;
const model=ctx.OtOrderPlanning;
const json=x=>JSON.parse(JSON.stringify(x));
test('full review retains exact parts, two fees, source and costs in the real core',()=>{
 const source=fixture(),review=adapter.preview(JSON.stringify(source)),o=review.order;
 assert.equal(o.status,'Просчёт');
 assert.deepEqual(o.quoteVersionsV1,[]);
 assert.deepEqual(o.fullReviewV1.source,source);
 assert.deepEqual(o.fullReviewV1.typed.provenance,source.источники);
 const spec=projects.projectWindowSpecification(o.windowTypes,measurement,geometry.expand);
 assert.equal(spec.parts.reduce((n,p)=>n+p.count,0),10);
 assert.equal(spec.parts.reduce((n,p)=>n+p.length*p.count,0),9400);
 assert.equal(o.importedSillsV1[0].length,1000);
 assert.equal(o.windowTypes[1].measurementKind,'parts');
 assert.equal(o.windowTypes[1].openingCount,null);
 assert.equal(o.windowTypes.at(-1).stockSource,'existing');
 const calculated=model.importedOrderFinance(o,ctx.OtOrderShared,spec);
 assert.deepEqual(json(calculated),{revenue:269,cost:175.4,fee:37.66,vat:0,profit:55.94,margin:55.94/269*100,perDay:null});
 const costs=model.calculationCostGroups(model.productionCostSource({order:o,spec},ctx.OtOrderShared));
 assert.equal(costs.groups.find(g=>g.id==='materials').total,14000);
 assert.equal(costs.groups.find(g=>g.id==='labour').total,2540);
 assert.equal(review.summary.knownCostCents,21306);
 assert.equal(review.summary.stockCostCents,null);
 assert.ok(Math.abs(review.summary.productionMetres-10.4)<1e-9);
 assert.equal(review.summary.knownOpeningCount,2);
 assert.equal(review.summary.unassignedPartCount,4);
 assert.deepEqual(o.importedTermsV1.commissionRowsV1.map(r=>[r.rate,r.amountCents]),[[4,1076],[10,2690]]);
 assert.equal(o.fullReviewV1.typed.geometry.maps['2000x3000'].parts,9);
 assert.equal(o.fullReviewV1.typed.geometry.maps['2000x3000'].placements[0].детали.length,9);
 assert.equal(o.fullReviewV1.typed.finance.expenses.find(r=>!r.included).amountCents,0);
 assert.ok(review.warnings.some(s=>s.includes('неизвестна')));
 assert.equal(adapter.freshness(o).fresh,true);
 assert.equal(adapter.freshness(json(o)).fresh,true);
 o.importedCostsV1[0][3]+=1;
 assert.equal(adapter.freshness(o).fresh,false);
 assert.match(adapter.freshness(o).label,/исторические/);
});
test('apply adds one draft and preserves existing ledger, stock and order bytes; replay never resets edits',()=>{
 const before={schemaVersion:1,orders:[{id:'old',name:'Existing synthetic',value:{keep:7}}],journal:[{id:'paid',kind:'payment',amount:3,done:true}],warehouse:{keep:true}};
 const original=JSON.stringify(before),review=adapter.preview(fixture()),r=adapter.apply(before,review);
 assert.equal(JSON.stringify(before),original);
 assert.equal(r.database.journal,before.journal);
 assert.equal(r.database.warehouse,before.warehouse);
 assert.equal(r.database.orders[0],before.orders[0]);
 assert.equal(r.database.orders.length,2);
 assert.equal(r.alreadyImported,false);
 r.database.orders[1].quoteDraftsV1.simple[0][2]=123;
 const again=adapter.apply(r.database,adapter.preview(json(fixture())));
 assert.equal(again.database,r.database);
 assert.equal(again.alreadyImported,true);
 assert.equal(again.database.orders[1].quoteDraftsV1.simple[0][2],123);
 const restored=json(r.database);
 assert.equal(adapter.apply(restored,review).alreadyImported,true);
 assert.equal(adapter.apply(restored,json(review)).alreadyImported,true);
});
test('same snapshot id with different source or existing order name never overwrites',()=>{
 const review=adapter.preview(fixture()),first=adapter.apply({orders:[],journal:[]},review);
 const changed=fixture();changed.границы='New metadata';
 assert.throws(()=>adapter.apply(first.database,adapter.preview(changed)),/другими данными/);
 assert.throws(()=>adapter.apply({orders:[{id:'different',name:review.order.name}],journal:[]},review),/уже существует/);
});
test('edits after preview require validation again',()=>{
 for(const change of [
  r=>{r.source.проект='Modified';},
  r=>{r.order.quoteDraftsV1.simple[0][3]=999;},
  r=>{r.summary.revenueCents=1;},
  r=>{r.warnings=[];}
 ]){
  const review=adapter.preview(fixture());change(review);
  assert.throws(()=>adapter.apply({orders:[],journal:[]},review),/Предпросмотр изменился/);
 }
});
test('missing geometry, overlapping cut map and corrupt finance block the entire transfer',()=>{
 for(const change of [
  s=>{s.геометрия.антрацит_раскрой[0].длина_мм=701;},
  s=>{s.геометрия.карты_без_пересечений['2000x3000'][0].детали[1].y_мм=0;},
  s=>{s.кп.позиции[0].сумма_руб='141';},
  s=>{delete s.кп.позиции[0].разница_пог_м;},
  s=>{s.финансы.утверждённый_расчёт.комиссия_банк_руб='11';},
  s=>{s.кп.фактически_получено_руб='10';},
  s=>{s.геометрия.углы.карта[0].фрагменты[0].длина_мм=500;}
 ]){
  const source=fixture();change(source);
  assert.throws(()=>adapter.preview(source));
 }
});
test('source envelope limits and unsafe keys are rejected without accepting unrelated snapshots',()=>{
 assert.throws(()=>adapter.preview({...fixture(),версия_формата:2}),/Неподдерживаемый/);
 assert.throws(()=>adapter.preview(' '.repeat(2000001)),/Размер/);
 const source=fixture();source.источники=JSON.parse('{"__proto__":{"unsafe":true}}');
 assert.throws(()=>adapter.preview(source),/Недопустимый ключ/);
 const titled=fixture();titled.снимок="Synthetic owner's source";
 assert.doesNotMatch(adapter.preview(titled).order.id,/[\s\"'&<>]/);
});

test('PDF supplement groups exactly the same marked pieces and retains source/stock ambiguity',()=>{
 const input=fixture.withSupplement(),original=fixture(),review=adapter.preview(input),o=review.order;
 assert.deepEqual(o.fullReviewV1.source,original);
 assert.equal(Object.hasOwn(o.fullReviewV1.source,'supplementalGeometryV1'),false);
 assert.deepEqual(o.fullReviewV1.supplementalGeometryV1,input.supplementalGeometryV1);
 assert.equal(review.summary.knownOpeningCount,4);
 assert.equal(review.summary.unassignedPartCount,0);
 assert.equal(o.windowTypes.length,3);
 const pooled=o.windowTypes.at(-1);
 assert.equal(pooled.parts.length,2);
 assert.ok(pooled.parts.every(p=>p.stockSource==='unassigned'&&p.sourcePool==='sides'));
 assert.equal(pooled.sourcePools[0].newCount,1);
 assert.equal(pooled.sourcePools[0].existingCount,1);
 const spec=projects.projectWindowSpecification(o.windowTypes,measurement,geometry.expand);
 assert.equal(spec.parts.reduce((n,p)=>n+p.count,0),10);
 assert.equal(spec.parts.reduce((n,p)=>n+p.length*p.count,0),9400);
 assert.equal(model.importedOrderFinance(o,ctx.OtOrderShared,spec).profit,55.94);
 const applied=adapter.apply({orders:[],journal:[]},json(review));
 assert.equal(adapter.apply(applied.database,review).alreadyImported,true);
 const initial=adapter.apply({orders:[],journal:[]},adapter.preview(original));
 assert.throws(()=>adapter.apply(initial.database,review),/другими данными/);
});
test('supplement cannot change dimensions, origin, source revision or marked piece coverage',()=>{
 for(const change of [
  s=>{s.supplementalGeometryV1.groups[0].parts[0].length=701;},
  s=>{s.supplementalGeometryV1.groups[0].newMarks=['A-0','A-0'];},
  s=>{s.supplementalGeometryV1.groups[1].sourcePools[0].existingCount=2;},
  s=>{s.supplementalGeometryV1.groups.pop();},
  s=>{s.supplementalGeometryV1.sourceSnapshotId='Other revision';},
  s=>{s.supplementalGeometryV1.provenance=[];}
 ]){
  const source=fixture.withSupplement();change(source);
  assert.throws(()=>adapter.preview(source));
 }
 const review=adapter.preview(fixture.withSupplement());
 review.supplementalGeometryV1.provenance[0].note='Changed after preview';
 assert.throws(()=>adapter.apply({orders:[],journal:[]},review),/Предпросмотр изменился/);
});
test('supplement preserves an explicitly segmented long side through the real measurement model',()=>{
 const source=fixture.withSupplement(),g=source.геометрия;
 g.антрацит_раскрой[0].длина_мм=1600;g.антрацит_раскрой[0].м2='.384';
 g.откосы_пог_м='11.2';g.сэндвич_площадь_нового_раскроя_м2='1.124';
 for(const p of g.карты_без_пересечений['2000x3000'][0].детали)if(p.цветовой_код==='A')p.длина_мм=p.проекция_x_мм=1600;
 source.кп.позиции[1].замер_пог_м='3.2';source.кп.позиции[1].разница_пог_м='-1.7';
 source.кп.замер_пог_м='12.2';source.кп.разница_пог_м='-1.3';
 source.зарплата[1].пог_м='4.4';source.зарплата[1].сумма_руб='13.20';
 Object.assign(source.финансы.утверждённый_расчёт,{зарплата_руб:'30.80',расходы_без_комиссий_руб:'180.80',затраты_руб:'218.46',прибыль_до_налогов_руб:'50.54'});
 source.supplementalGeometryV1.groups[0].parts=[{side:'Левая',length:3200,depth:120,source:'new',pieces:[{length:1600,depth:120},{length:1600,depth:120}]}];
 const review=adapter.preview(source),side=review.order.windowTypes[1].parts[0];
 assert.equal(side.length,3200);
 assert.equal(side.pieces.length,2);
 const spec=projects.projectWindowSpecification(review.order.windowTypes,measurement,geometry.expand);
 assert.equal(spec.parts.reduce((n,p)=>n+p.length*p.count,0),11200);
 assert.equal(spec.parts.reduce((n,p)=>n+p.count,0),10);
 assert.equal(model.importedOrderFinance(review.order,ctx.OtOrderShared,spec).profit,50.54);
});

test('order supplement preserves buyer and closed-invoice boundary without creating registry or accounting entries',()=>{
 const input=fixture.withSupplement();
 input.supplementalOrderV1={
  version:1,sourceSnapshotId:input.снимок,sourceSha256:'a'.repeat(64),customerName:'Учебный заказчик',
  note:'Новый учебный объём отдельным счётом; закрытый учебный счёт №7 не изменять.',
  provenance:[{name:'Synthetic invoice instruction.pdf',sha256:'c'.repeat(64),pages:[1]}]
 };
 const review=adapter.preview(input),order=review.order;
 assert.deepEqual(order.fullReviewV1.source,fixture());
 assert.equal(order.counterparty,'Учебный заказчик');
 assert.equal(order.customer,'Учебный заказчик');
 assert.equal(order.customerSame,true);
 assert.match(order.reviewOrderNoteV1,/№7/);
 assert.equal(order.phone,undefined);assert.equal(order.address,undefined);assert.equal(order.responsible,undefined);
 assert.ok(review.summary.lines.includes('Заказчик: Учебный заказчик'));
 assert.ok(review.summary.lines.some(line=>line.includes('№7')));
 const existing={orders:[],journal:[{id:'existing',amount:3}],directories:{counterparties:['Existing']},invoices:[{id:'closed',amount:4}]};
 const result=adapter.apply(existing,json(review));
 assert.equal(result.database.directories,existing.directories);
 assert.equal(result.database.invoices,existing.invoices);
 assert.equal(result.database.journal,existing.journal);
 assert.equal(result.database.orders.length,1);
 assert.equal(adapter.apply(result.database,review).alreadyImported,true);
 assert.equal(adapter.freshness(order).fresh,true);
 order.counterparty='Другое имя';
 assert.equal(adapter.freshness(order).fresh,false);
 const changed=adapter.preview(input);changed.supplementalOrderV1.note='Changed after preview';
 assert.throws(()=>adapter.apply(existing,changed),/Предпросмотр изменился/);
 const changedInput=json(input);changedInput.supplementalOrderV1.customerName='Another source buyer';
 assert.throws(()=>adapter.apply(result.database,adapter.preview(changedInput)),/другими данными/);
 const unsupported=json(input);unsupported.supplementalOrderV1.invoicePaid=true;
 assert.throws(()=>adapter.preview(unsupported),/Неподдерживаемые поля/);
});



