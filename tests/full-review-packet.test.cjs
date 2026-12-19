const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const syntheticReview=require('./fixtures/full-review-synthetic.cjs');
const adapter=require('../full-review-import.js');
const measurement=require('../measure-model.js');
const geometry=require('../measure-geometry.js');
const projects=require('../project-window-types.js');

const ctx={structuredClone,OtFullReviewImport:adapter};
for(const name of ['order-planning-shared.js','order-planning.js','calculation-packet.js']){
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),ctx);
}
globalThis.OtOrderPlanning=ctx.OtOrderPlanning;
const model=ctx.OtOrderPlanning,packet=ctx.OtCalcPacket;
const json=value=>JSON.parse(JSON.stringify(value));
const text=doc=>doc.blocks.flatMap(block=>block.text?[block.text]:[block.title||'',...(block.rows||[]).map(row=>row.join(' · '))]).join('\n');
const table=(doc,title)=>doc.blocks.find(block=>block.title===title);

function setup(source=syntheticReview()){
 const review=adapter.preview(source),order=review.order;
 const q={...model.draftQuote(order),version:1,approvedAt:'2026-01-02T10:00:00.000Z'};
 const calls={layout:0,stock:[]};
 const measure=()=>{
  const rows=projects.projectMeasurementRows({orders:[order],journal:[]},order.id);
  const spec=projects.projectWindowSpecification(rows,measurement,geometry.expand);
  let offset=0;
  for(const [i,row] of rows.entries())for(const _part of measurement.specification(row,geometry.expand))spec.parts[offset++].packetTypeIndex=i;
  return spec;
 };
 const sills=()=>model.validateNormalizedSills(order.importedSillsV1);
 const context={
  measure,sills,
  cost:()=>model.productionCostSource({order,spec:measure(),sills:sills()},ctx.OtOrderShared),
  layout(){calls.layout++;throw Error('An imported source map must not be replaced by an automatic layout');},
  stock(row){calls.stock.push(json(row));return {available:0,incoming:0};},
  facts:{performed:0,actualCost:0,actualProfit:0,received:0,customerRefunds:0,expensesPaid:0,salaryAccrued:0,salaryPaid:0}
 };
 const save=()=>{
  const snapshot=packet.snapshot(order,q,context);
  order.quoteVersionsV1.push(q);order.calcPacketsV1=[snapshot];
  return snapshot;
 };
 return {source,review,order,q,context,calls,save};
}

test('full review packet uses the exact source layout: 9 new parts, 10 measured parts, unchanged marks',()=>{
 const {source,order,q,context,calls}=setup();
 const before=JSON.stringify(order),snapshot=packet.snapshot(order,q,context);
 assert.equal(JSON.stringify(order),before);
 assert.equal(calls.layout,0);
 assert.equal(snapshot.sourceReview.fresh,true);
 assert.equal(snapshot.layout.origin,'review-source');
 assert.equal(snapshot.layout.format,'2000x3000');
 assert.equal(snapshot.spec.parts.reduce((n,p)=>n+p.count,0),10);
 assert.equal(snapshot.spec.parts.reduce((n,p)=>n+p.length*p.count,0),9400);
 assert.equal(snapshot.layout.items.length,9);
 assert.equal(snapshot.layout.sheets.flatMap(s=>s.parts).length,9);
 const original=source.геометрия.карты_без_пересечений['2000x3000'][0].детали;
 assert.deepEqual(json(snapshot.layout.items.map(p=>[p.sourceMark,p.x,p.y,p.w,p.h,p.sourceLength,p.sourceDepth,p.sourceColor])),original.map(p=>[p.марка,p.x_мм,p.y_мм,p.проекция_x_мм,p.проекция_y_мм,p.длина_мм,p.глубина_мм,p.цветовой_код]));
 assert.equal(snapshot.layout.items.filter(p=>p.finish==='laminated').length,3);
 assert.deepEqual(json(snapshot.layout.bars),[]);
 assert.equal(snapshot.sourceReview.incompleteCost,true);
});

test('source map numeric strings become numbers before canvas coordinates are used',()=>{
 const source=syntheticReview();
 for(const p of source.геометрия.карты_без_пересечений['2000x3000'][0].детали){
  for(const key of ['длина_мм','глубина_мм','x_мм','y_мм','проекция_x_мм','проекция_y_мм'])p[key]=String(p[key]);
 }
 const {order,q,context}=setup(source),saved=packet.snapshot(order,q,context);
 for(const part of saved.layout.items)for(const key of ['x','y','w','h','sourceLength','sourceDepth'])assert.equal(typeof part[key],'number');
 assert.equal(saved.layout.items[1].y,100);
 assert.equal(saved.layout.items[1].y+saved.layout.items[1].h/2,150);
});

test('full review report keeps both commissions and labels all incomplete cost totals honestly',()=>{
 const {order,q,context}=setup(),snapshot=packet.snapshot(order,q,context);
 const report=packet.report({...snapshot,q,planOrder:order});
 assert.deepEqual(json(report.fees),[['Банк 4 %',10.76],['Посредник 10 %',26.9]]);
 assert.equal(Math.round(report.fees.reduce((n,row)=>n+row[1],0)*100),3766);
 assert.equal(report.full,213.06);
 assert.equal(report.result.cost,175.4);
 assert.equal(report.result.profit,55.94);
 assert.equal(report.incompleteCost,true);
 const labels=report.tables[0].rows.map(row=>row[0]);
 assert.ok(labels.includes('Известные затраты с комиссиями'));
 assert.ok(labels.includes('Прибыль по известным затратам'));
 assert.ok(!labels.includes('Себестоимость с комиссиями'));
 assert.ok(!labels.includes('Прибыль до налога на прибыль'));
 assert.ok(snapshot.warnings.some(w=>/складской детали неизвестна/.test(w)));
});

test('full review packet documents retain source marks, separate fees and unknown cost notes without leaking customer costs',()=>{
 const {order,q,context,calls,save}=setup();save();
 const docs=packet.dossier(order,q,context);
 assert.equal(docs.length,7);
 assert.equal(calls.layout,0);
 const parts=table(docs[4],'Ведомость деталей').rows;
 assert.equal(parts.length,9);
 assert.deepEqual(json(parts.map(row=>row[0])),['W-S0','W-S1','W-S2','W-S3','W-T0','W-T1','A-0','A-1','B-0']);
 assert.equal(docs[4].blocks.filter(block=>block.sheet).length,1);
 assert.deepEqual(json(table(docs[3],'Ламинируемые заготовки').rows.map(row=>row[0])),['A-0','A-1','B-0']);
 assert.deepEqual(json(table(docs[3],'Ламинируемые заготовки').rows.map(row=>row[1])),['антрацит','антрацит','базальт']);
 for(const i of [3,4])assert.match(text(docs[i]),/Только новые детали; готовая складская деталь в раскрой не включена/);
 for(const i of [2,5,6])assert.match(text(docs[i]),/Себестоимость существующей складской детали неизвестна/);
 assert.match(text(docs[5]),/Банк 4 %/);
 assert.match(text(docs[5]),/Посредник 10 %/);
 for(const i of [0,1]){
  const customer=text(docs[i]);
  assert.match(customer,/269,00/);
  assert.doesNotMatch(customer,/себестоим|прибыл|марж|комисси|175,40|213,06|55,94|10,76|26,90/iu);
  assert.ok(!docs[i].blocks.some(block=>block.sheet||block.sketch));
 }
});

test('full review procurement never turns lump-sum money into piece quantities',()=>{
 const {order,q,context,calls,save}=setup();save();
 const docs=packet.dossier(order,q,context),purchase=table(docs[2],'Материалы без внутренних цен');
 assert.deepEqual(json(purchase.rows),[['Пена · уп.','1','0','0','1']]);
 assert.deepEqual(calls.stock.map(row=>[row.name,row.unit,row.qty]),[['Пена','уп.',1]]);
 const financialOnly=['Сэндвич 2000×3000, один учебный лист','Ламинация цветных деталей','Подоконники с основой'];
 for(const name of financialOnly){
  assert.ok(!purchase.rows.some(row=>row[0].includes(name)));
  assert.ok(text(docs[2]).includes(name));
 }
 assert.match(text(docs[2]),/Сумма не преобразуется в количество закупки/);
 assert.equal(table(docs[5],'Детализация затрат').rows.length,order.importedCostsV1.length);
});

test('saved full review packet freezes source maps, costs and both commissions after current-order edits',()=>{
 const {order,q,context,save}=setup(),snapshot=save();
 const frozen=json(snapshot),before=json(packet.dossier(order,q,context));
 order.windowTypes[0].parts[0].length+=200;
 order.importedCostsV1[0][3]=777;
 order.importedTermsV1.fee=1;
 order.quoteDraftsV1.simple[0][3]=99;
 order.fullReviewV1.typed.geometry.maps['2000x3000'].placements[0].детали[0].x_мм=7;
 order.fullReviewV1.typed.finance.commissions[0].rate=8;
 order.fullReviewV1.typed.finance.commissions[0].amountCents=9999;
 assert.equal(adapter.freshness(order).fresh,false);
 const unavailable=()=>{throw Error('Current plan must not replace a saved quote packet');};
 const after=packet.dossier(order,q,{...context,measure:unavailable,sills:unavailable,cost:unavailable,layout:unavailable});
 assert.deepEqual(json(snapshot),frozen);
 assert.deepEqual(json(after),before);
 assert.deepEqual(json(snapshot.sourceReview.commissions.map(c=>[c.rate,c.amountCents])),[[4,1076],[10,2690]]);
 assert.equal(snapshot.layout.items[0].x,0);
 assert.equal(snapshot.finance.profit,55.94);
});

test('stale full review keeps source history and refuses a fabricated automatic map for the new plan',()=>{
 const {order,q,context,calls}=setup();
 const history=json(order.fullReviewV1.typed.geometry.maps);
 order.windowTypes[0].parts[0].length+=100;
 assert.equal(adapter.freshness(order).fresh,false);
 const snapshot=packet.snapshot(order,q,context);
 assert.equal(snapshot.sourceReview.fresh,false);
 assert.equal(snapshot.layout,null);
 assert.deepEqual(json(snapshot.sourceReview.maps),{});
 assert.equal(calls.layout,0);
 assert.ok(snapshot.warnings.some(w=>/Нужна новая проверенная карта/.test(w)));
 assert.deepEqual(json(order.fullReviewV1.typed.geometry.maps),history);
 order.quoteVersionsV1=[q];
 const docs=packet.dossier(order,q,context);
 assert.equal(calls.layout,0);
 assert.equal(table(docs[4],'Ведомость деталей').rows.length,0);
 assert.equal(table(docs[3],'Ламинируемые заготовки').rows.length,0);
 assert.equal(docs[4].blocks.filter(block=>block.sheet).length,0);
 for(const i of [3,4]){
  assert.match(text(docs[i]),/Карта нового плана не подтверждена/);
  assert.match(text(docs[i]),/Нет проверенной карты/);
 }
});

test('Frozen discount reconciles the client, accounting, analysis and transfer documents',()=>{
 const {order,q,context,save}=setup();
 q.discount=19;q.total=250;save();
 const before=JSON.stringify(order);
 const docs=packet.dossier(order,q,context);
 for(const i of [0,1]){
  assert.match(text(docs[i]),/Скидка\s+19,00/);
  assert.match(text(docs[i]),/Итого\s+250,00/);
  assert.doesNotMatch(text(docs[i]),/комисси|прибыл|себестоим/iu);
 }
 const rows=table(docs[6],'Доходы после комиссий').rows;
 const total=rows.reduce((n,[,v])=>n+Math.round(Number(v.replace(/[\s₽]/g,'').replace(',','.'))*100),0);
 assert.equal(total,21500);
 assert.match(text(docs[5]),/Скидка.*-19,00/);
 assert.equal(JSON.stringify(order),before);
});
