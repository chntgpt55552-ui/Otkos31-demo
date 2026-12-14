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




function reviewStockFixture(){
 const api=require('../full-review-import.js'),source=require('./fixtures/full-review-synthetic.cjs').withSupplement();
 const order=api.preview(source).order,catalog=[{id:'basalt'}];
 const item={key:'ready-a',number:1,materialId:'basalt',location:'Главный склад',width:600,height:100,status:'available'};
 const ledger={items:[item,{...item,key:'ready-b',number:2,color:'basalt'}]};
 return {api,order,orders:[order],catalog,ledger};
}
function reviewStockProjectSpec(order){
 const model=require('../measure-model.js'),geo=require('../measure-geometry.js');
 const rows=order.windowTypes;
 return {rows,parts:rows.flatMap(row=>model.specification(row,geo.expand))};
}
test('explicit stock and side selection reserves one exact item without replacing source or the other side',()=>{
 const f=reviewStockFixture(),{api,order,ledger}=f,plan=api.stockTargets(order);
 const [left,right]=plan.targets;
 assert.equal(plan.required,1);assert.deepEqual([left.side,right.side],['Левая','Правая']);
 const args={...f,targetId:right.id};
 assert.deepEqual(api.stockCandidates(args).map(x=>x.key),['ready-a','ready-b']);
 assert.throws(()=>api.changeStockLink(args),/конкретную/);
 assert.throws(()=>api.changeStockLink({...args,stockKey:'ready-a'}),/цвет и направление/);
 assert.throws(()=>api.newCutParts(order,reviewStockProjectSpec(order),ledger),/сопоставить/);
 const bound=api.changeStockLink({...args,stockKey:'ready-b'});
 assert.equal(bound.order.fullReviewV1,order.fullReviewV1);assert.equal(bound.order.windowTypes,order.windowTypes);
 assert.equal(api.freshness(bound.order).fresh,true);
 assert.equal(bound.ledger.items[0],ledger.items[0]);
 assert.deepEqual(bound.ledger.items[1].reviewStockReservationV1,{orderId:order.id,targetId:right.id});
 assert.equal(bound.ledger.items[1].status,'reserved');
 const filtered=api.newCutParts(bound.order,reviewStockProjectSpec(bound.order),bound.ledger);
 assert.equal(filtered.reduce((n,p)=>n+p.count,0),9);
 assert.ok(filtered.some(p=>p.partId===left.partId));assert.ok(!filtered.some(p=>p.partId===right.partId));
 assert.deepEqual(api.stockCandidates({...f,order:bound.order,ledger:bound.ledger,targetId:left.id}),[]);
 assert.throws(()=>api.newCutParts(bound.order,reviewStockProjectSpec(bound.order),ledger),/изменилась/);
 const moved={...bound.order,windowTypes:structuredClone(bound.order.windowTypes)};
 moved.windowTypes.find(x=>x.id===right.typeId).parts[1].side='Верхняя';
 assert.throws(()=>api.validateStockLinks([moved]),/не соответствует стороне/);
 const orderedElsewhere={...bound.order,id:'another-order'};
 assert.throws(()=>api.validateStockLinks([bound.order,orderedElsewhere]),/другому заказу/);
 const cut={orderId:order.id};
 assert.throws(()=>api.changeStockLink({...f,order:bound.order,ledger:{...bound.ledger,cuts:[cut]},targetId:right.id,remove:true}),/Раскрой уже проведён/);
 const released=api.changeStockLink({...f,order:bound.order,ledger:bound.ledger,targetId:right.id,remove:true});
 assert.deepEqual(released.ledger,ledger);assert.deepEqual(released.order.reviewStockLinksV1,[]);
 assert.equal(order.reviewStockLinksV1,undefined);
});
test('stock matching requires dimensions, solid rectangular geometry, unique number, valid material and availability',()=>{
 const f=reviewStockFixture(),{api,order,ledger}=f,t=api.stockTargets(order).targets[0],p=ledger.items[0];
 const inventory=[p,{...p,key:'wrong-material',number:3,materialId:'other'},
  {...p,key:'wrong-finish',number:4,color:'anthracite'}, {...p,key:'rotated',number:5,width:100,height:600},
  {...p,key:'not-whole',number:6,cells:[{x:0,y:0,w:560,h:100}]},{...p,key:'not-available',number:7,status:'used'},
  {...p,key:'duplicate-no-1',number:8},{...p,key:'duplicate-no-2',number:8},
  {...p,key:'duplicate-key',number:9},{...p,key:'duplicate-key',number:10},
  {...p,key:'other-location',number:11,location:'prepared:a'},
  {...p,key:'overlap',number:12,cells:[{x:0,y:0,w:400,h:100},{x:200,y:0,w:200,h:100}]}];
 assert.deepEqual(api.stockCandidates({...f,targetId:t.id,ledger:{items:inventory}}).map(x=>x.key),[p.key]);
});
for(const reservedCopy of [1,2]){
test('a reservation on opening '+reservedCopy+' preserves the other opening number on the new cutting map',()=>{
 const f=reviewStockFixture(),{api,order}=f,group=order.windowTypes.find(t=>t.sourcePools?.length);
 group.count=2;group.openingCount=2;group.sourcePools[0].newCount=3;
 const right=api.stockTargets(order).targets.find(t=>t.side==='Правая'&&t.copyNo===reservedCopy);
 const bound=api.changeStockLink({...f,targetId:right.id,stockKey:'ready-b'});
 const regrouped={...bound.order,windowTypes:[...bound.order.windowTypes].reverse()};
 const {links,targets}=api.readStockLinks(regrouped);
 assert.deepEqual(links,bound.order.reviewStockLinksV1);
 assert.equal(targets.get(links[0].targetId).copyNo,reservedCopy);
 const parts=api.newCutParts(regrouped,reviewStockProjectSpec(regrouped),bound.ledger);
 const actual=parts.filter(p=>p.partId.startsWith(group.id+':')).map(p=>[p.side,p.count]);
 assert.deepEqual(actual,[['Левая',2],['Правая',1]]);
 const pack=require('../cutting-engine.js').pack;
 const mapParts=pack(parts,{width:3000,height:2000}).sheets.flatMap(s=>s.parts);
 assert.deepEqual(mapParts.filter(p=>p.partId===right.partId).map(p=>p.copy),[3-reservedCopy]);
 assert.deepEqual(mapParts.filter(p=>p.partId.startsWith(group.id+':')&&p.side==='Левая').map(p=>p.copy).sort(),[1,2]);
 assert.equal(regrouped.fullReviewV1,order.fullReviewV1);
 assert.equal(bound.ledger.items[1].status,'reserved');
});
}

test('a numbered part retains its source opening when rows are reordered and rejects substituted source grouping',()=>{
 const f=require('./fixtures/review-stock-issue.cjs')(),api=require('../full-review-import.js');
 const original=f.db.orders[0],link=original.reviewStockLinksV1[0];
 const reordered={...original,windowTypes:[...original.windowTypes].reverse().map(r=>({...r,name:r.name+' · новое название'}))};
 assert.doesNotThrow(()=>api.validateStockReservationLedger([reordered],f.ledger,f.db.journal));
 assert.deepEqual(api.readStockLinks(reordered).links,[link]);
 const source=original.windowTypes.find(r=>r.id===f.target.typeId);
 const other=original.windowTypes.find(r=>r.supplementalGroupId&&r.id!==source.id);
 for(const replacement of [other.supplementalGroupId,undefined]){
  const changed={...original,windowTypes:original.windowTypes.map(r=>r===source?{...r,supplementalGroupId:replacement}:r)};
  assert.throws(()=>api.validateStockReservationLedger([changed],f.ledger,f.db.journal),/исходная группа проёма/);
 }
});

test('numbered issue transfers one binding and refuses duplicate, foreign or orphan lifecycle records',()=>{
 const fixture=require('./fixtures/review-stock-issue.cjs')(),api=require('../full-review-import.js');
 const order=fixture.db.orders[0],link=order.reviewStockLinksV1[0],journal=fixture.db.journal;
 const args={order,link,ledger:fixture.ledger,journal,material:{id:fixture.stock.materialId,unit:'лист',name:'Панель'},
  unit:{name:'м²',factor:6},date:'2026-01-03'};
 const issued=api.issueStockDetail(args);
 assert.equal(issued.entry.amount,0);assert.equal(issued.entry.qty,.06);assert.equal(issued.entry.orderId,null);
 assert.equal(issued.entry.preparedOrderId,order.id);
 assert.equal(issued.ledger.items[1],fixture.ledger.items[1]);
 const after=[...journal,issued.entry];
 assert.equal(api.stockLifecycle(order,link,issued.ledger,after).status,'issued');
 assert.doesNotThrow(()=>api.validateStockReservationLedger([order],issued.ledger,after));
 assert.throws(()=>api.issueStockDetail({...args,ledger:issued.ledger,journal:after}),/уже выдана/);
 assert.throws(()=>api.issueStockDetail({...args,order:{...order,id:'other'}}),/не принадлежит/);
 assert.throws(()=>api.validateStockReservationLedger([order],issued.ledger,journal),/Нет связанной записи выдачи/);
 assert.throws(()=>api.validateStockReservationLedger([order],issued.ledger,[...after,{...issued.entry,id:'new-id'}]),/без привязки/);
 assert.throws(()=>api.changeStockLink({order,orders:[order],ledger:issued.ledger,journal:after,targetId:link.targetId,remove:true}),/верните выданную/);
});

test('numbered return reverses only the current issue and preserves the reservation through reissue or release',()=>{
 const fixture=require('./fixtures/review-stock-issue.cjs')(),api=require('../full-review-import.js');
 const order=fixture.db.orders[0],link=order.reviewStockLinksV1[0];
 const args={order,link,ledger:fixture.ledger,journal:fixture.db.journal,
  material:{id:fixture.stock.materialId,unit:'лист',name:'Панель'},unit:{name:'м²',factor:6},date:'2026-01-03'};
 const issue=api.issueStockDetail(args),issued={...args,ledger:issue.ledger,journal:[...args.journal,issue.entry]};
 assert.equal(api.hasPendingStockIssue(order.id,args.journal),false);
 assert.equal(api.hasPendingStockIssue(order.id,issued.journal),true);
 assert.equal(api.hasPendingStockIssue('other-order',issued.journal),false);
 const install={id:api.lifecycleId('install',order.id,link.key),reviewStockPhase:'install',reviewStockKey:link.key,
  reviewStockTarget:link.targetId,reviewStockIssueId:issue.entry.id,date:issue.entry.date};
 assert.equal(api.hasPendingStockIssue(order.id,[...issued.journal,install]),false);
 assert.throws(()=>api.returnStockDetail({...issued,date:'2026-01-02'}),/раньше выдачи/);
 assert.throws(()=>api.returnStockDetail({...issued,order:{...order,archived:true}}),/недоступен/);
 const returned=api.returnStockDetail(issued),after={...issued,ledger:returned.ledger,journal:[...issued.journal,returned.entry]};
 assert.equal(api.hasPendingStockIssue(order.id,after.journal),false);
 assert.equal(returned.entry.correctionOf,issue.entry.id);
 assert.deepEqual(returned.ledger,fixture.ledger);
 assert.equal(returned.entry.location,issue.entry.toLocation);
 assert.equal(returned.entry.toLocation,issue.entry.location);
 assert.equal(returned.entry.amount,0);assert.equal(returned.entry.qty,issue.entry.qty);
 assert.equal(api.stockLifecycle(order,link,after.ledger,after.journal).status,'reserved');
 assert.throws(()=>api.returnStockDetail(after),/только для выданной/);
 for(const patch of [{reviewStockIssueId:'other'},{qty:.05},{toLocation:'other'},{materialFactor:1},{reviewStockTarget:'other'}])
  assert.throws(()=>api.validateStockReservationLedger([order],after.ledger,[...issued.journal,{...returned.entry,...patch}]),/неверной историей/);
 assert.throws(()=>api.validateStockReservationLedger([order],after.ledger,[...after.journal,returned.entry]),/неверной историей/);
 assert.throws(()=>api.validateStockReservationLedger([order],after.ledger,[...args.journal,returned.entry]),/неверной историей/);
 const released=api.changeStockLink({...after,orders:[order],targetId:link.targetId,remove:true});
 assert.equal(released.ledger.items[0].status,'available');
 assert.doesNotThrow(()=>api.validateStockReservationLedger([released.order],released.ledger,after.journal));
 const again=api.issueStockDetail(after);
 assert.notEqual(again.entry.id,issue.entry.id);
 const reissued={...after,ledger:again.ledger,journal:[...after.journal,again.entry]};
 assert.equal(api.hasPendingStockIssue(order.id,reissued.journal),true);
 const returnedAgain=api.returnStockDetail(reissued);
 assert.notEqual(returnedAgain.entry.id,returned.entry.id);
 assert.equal(returnedAgain.entry.correctionOf,again.entry.id);
 assert.doesNotThrow(()=>api.validateStockReservationLedger([order],returnedAgain.ledger,[...reissued.journal,returnedAgain.entry]));
});

test('DEV-006 P0: a finish split excludes the reserved physical copy and rejects repeated copy numbers',()=>{
 const f=reviewStockFixture(),{api,order}=f,group=order.windowTypes.find(t=>t.sourcePools?.length);
 group.count=2;group.openingCount=2;group.sourcePools[0].newCount=3;
 const right=api.stockTargets(order).targets.find(t=>t.side==='Правая'&&t.copyNo===2);
 const bound=api.changeStockLink({...f,targetId:right.id,stockKey:'ready-b'});
 const before=structuredClone(bound);
 const rows=bound.order.windowTypes.flatMap(row=>row.id!==group.id?[row]:[2,1].map(n=>({...row,count:1,copyNos:[n]})));
 const types=require('../project-window-types.js'),model=require('../measure-model.js'),geo=require('../measure-geometry.js');
 const spec=types.projectWindowSpecification(rows,model,geo.expand);
 assert.deepEqual(api.newCutParts(bound.order,spec,bound.ledger).filter(p=>p.partId===right.partId).map(p=>p.copyNos),[[1]]);
 const invalid=structuredClone(spec);
 invalid.parts.find(p=>p.partId===right.partId&&p.copyNos[0]===2).copyNos=[1];
 assert.throws(()=>api.newCutParts(bound.order,invalid,bound.ledger),/Повтор экземпляра/);
 assert.deepEqual(bound,before);
});
