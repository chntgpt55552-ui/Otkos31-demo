const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {normsFor, resolvePlan, cuttingFor} = require('../ua-norms-cutting.js');
const {pack} = require('../cutting-engine.js');
const {classify} = require('../cutting-remnants.js');

globalThis.OtOrderShared = vm.runInNewContext(
 fs.readFileSync(require.resolve('../order-planning-shared.js'), 'utf8') + '\nOtOrderShared;'
);

function measurements() {
 const local = {length:7, allowance:0, useProfile:false};
 return {
  rows:[{name:'PRIVATE-ROOM', count:1, cutPlanningV1:local}],
  parts:[{windowId:'PRIVATE-WINDOW', side:'PRIVATE-SIDE', finish:'white', length:900,
   depth:200, count:1, cutPlanningV1:local}],
 };
}

test('planning and warehouse allowances preserve explicit zero, per-window overrides and effective source', () => {
 const spec = measurements();
 const order = {id:'PRIVATE-ORDER'};
 const parent = {foam:11, length:15, depth:4, phone:999999999};
 const inherited = normsFor(order, spec, parent, {length:8, depth:3, note:'PRIVATE'});
 assert.equal(inherited.source, 'parent');
 assert.equal(inherited.foam, 11);
 assert.equal(inherited.profile, globalThis.OtOrderPlanning.terms().norms.profile);
 assert.deepEqual(inherited.windows, [{row:1, length:7, allowance:0, useProfile:false}]);
 assert.deepEqual(inherited.stockCutAllowance, {length:8, depth:3});
 order.calculationV1 = {terms:{norms:{length:0, depth:12}}, measurements:JSON.stringify(spec)};
 const own = normsFor(order, spec, parent, {length:50,depth:5});
 assert.equal(own.source, 'order');
 assert.deepEqual(own.stockCutAllowance, {length:0,depth:12});
 assert.equal(JSON.stringify(inherited).includes('PRIVATE'), false);
 assert.equal(JSON.stringify(inherited).includes('999999999'), false);
});

test('accepted plan exports the chosen real core layout, current imports use their declared format', () => {
 const spec = measurements();
 const order = {id:'PRIVATE-ORDER', calculationV1:{measurements:JSON.stringify(spec), terms:{}, chosen:1}};
 const before = JSON.stringify({order,spec});
 const chosen = resolvePlan(order, spec);
 const cut = cuttingFor(order, spec, {width:3000,height:2000,sourceId:'PRIVATE-SOURCE'}, [], chosen);
 assert.equal(cut.status, 'planned');
 const sheet = cut.layouts[0].sheets[0];
 assert.deepEqual([sheet.width,sheet.height], [3000,2000]);
 const p = sheet.parts[0];
 assert.deepEqual([p.width,p.height].sort((a,b)=>a-b), [200,907]);
 assert.deepEqual([p.partRow,p.copy,p.piece], [1,1,1]);
 assert.ok(sheet.free.length > 0);
 assert.equal(JSON.stringify(cut).includes('PRIVATE'), false);
 assert.equal(JSON.stringify({order,spec}), before);
 assert.equal(resolvePlan({importedTermsV1:{format:1500}}, spec).format.width, 1500);
 spec.rows[0].count = 2;
 assert.equal(resolvePlan(order, spec), undefined);
 assert.equal(cuttingFor(order, spec, {width:3000,height:2000}).status, 'measurements-changed');
 assert.equal(resolvePlan({importedTermsV1:{format:555}}, spec), undefined);
});

test('actual posted maps precede the plan and project only safe geometry', () => {
 const specs = measurements();
 const map = classify(pack([{...specs.parts[0], note:'PRIVATE-PART'}], {width:1600,height:1100}));
 const history = [{id:'PRIVATE-CONFIRMATION', orderId:'PRIVATE-ORDER', location:'PRIVATE-SITE',
  costs:{white:9999999}, result:map}];
 const before = JSON.stringify(history);
 const cut = cuttingFor({id:'PRIVATE-ORDER'}, specs, {width:2500,height:1100}, history);
 assert.equal(cut.status, 'confirmed');
 const sheet = cut.layouts[0].sheets[0];
 assert.equal(sheet.width, 1600);
 assert.ok(sheet.free[0].cells.length);
 assert.equal(JSON.stringify(cut).includes('PRIVATE'), false);
 assert.equal(JSON.stringify(cut).includes('9999999'), false);
 assert.equal(JSON.stringify(history), before);
});

test('a joint map exports only identified pieces of the selected order, excluding shared free space', () => {
 const result = pack([{orderId:'a', length:500, depth:80, count:1}, {orderId:'b',length:333, depth:100, count:1}]);
 const cuts = [{orderId:'joint-root', participantIds:['a','b'], result}];
 const cut = cuttingFor({id:'a'}, undefined, undefined, cuts);
 assert.equal(cut.layouts[0].scope, 'order-parts');
 assert.equal(cut.layouts[0].sheets.flatMap(s=>s.parts).length, 1);
 assert.equal(cut.layouts[0].sheets[0].free, undefined);
 assert.equal(JSON.stringify(cut).includes('333'), false);
 assert.equal(cuttingFor({id:'joint-root'}, undefined, undefined, cuts), undefined);
 assert.equal(cuttingFor({id:'unrelated'}, undefined, undefined, cuts), undefined);
});

test('a damaged stored confirmation cannot turn into a planned or partial map', () => {
 const spec = measurements();
 const order = {id:'a', importedTermsV1:{format:1500}};
 const damaged = {orderId:'a', result:{sheets:[{width:3000,height:1500,parts:[{x:0,y:'private',w:100,h:50}]}]}};
 assert.deepEqual(cuttingFor(order, spec, undefined, [damaged]), {status:'invalid-confirmed-layout'});
 assert.equal(cuttingFor(order, spec, undefined, [{...damaged,orderId:'other'}]).status, 'planned');
});

test('sheet source, material and stable measured part references preserve privacy', () => {
 const spec = measurements();
 Object.assign(spec.parts[0], {partId:'PRIVATE-ID', segment:1, material:'laminated', finish:'laminated'});
 const options = {width:1500,height:900,remnants:[{key:'PRIVATE-STOCK-KEY',number:299987,
  status:'available',width:1200,height:600,material:'laminated'}]};
 const map = classify(pack(spec.parts,options));
 const history = [{orderId:'a',result:map}];
 const exported = cuttingFor({id:'a'},spec,undefined,history);
 const sheet = exported.layouts[0].sheets[0];
 assert.equal(sheet.material, 'laminated');
 assert.equal(sheet.source, 'remnant');
 assert.equal(sheet.parts[0].partRow, 1);
 assert.equal(sheet.parts[0].copy, 1);
 assert.equal(sheet.parts[0].rotated, map.sheets[0].parts[0].rotated);
 assert.equal(sheet.parts[0].finish, 'laminated');
 assert.doesNotMatch(JSON.stringify(exported), /PRIVATE|299987/);
 map.sheets[0].material = 'PRIVATE-MATERIAL';
 delete map.sheets[0].remnantKey;
 spec.parts.push({...spec.parts[0]});
 const ambiguous = cuttingFor({id:'a'},spec,undefined,history).layouts[0].sheets[0];
 assert.equal(ambiguous.material, undefined);
 assert.equal(ambiguous.source, 'new');
 assert.equal(ambiguous.parts[0].partRow, undefined);
 map.sheets[0].parts[0].x = map.sheets[0].width;
 assert.equal(cuttingFor({id:'a'},spec,undefined,history).status,'invalid-confirmed-layout');
});

test('planned map reports rotation in the chosen format including the individual allowance', () => {
 const spec = measurements();
 const order = {calculationV1:{measurements:JSON.stringify(spec), chosen:0,
  terms:{formats:[{length:300,width:1000,cost:0,sale:0,discount:0}]}}};
 const sheet = cuttingFor(order,spec).layouts[0].sheets[0];
 assert.equal(sheet.source, 'new');
 assert.equal(sheet.parts[0].rotated,true);
 assert.equal(sheet.parts[0].width,200);
 assert.equal(sheet.parts[0].height,907);
});
