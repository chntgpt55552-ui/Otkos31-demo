const test = require('node:test');
const assert = require('node:assert/strict');
const {fromOrder} = require('../ua-measurements.js');
const {projectMeasurementRows} = require('../project-window-types.js');
const model = require('../measure-model.js');
const {contour} = require('../measure-custom-contour.js');

test('exports effective allocated geometry and anonymizes matching window and sill labels', () => {
  const part = model.simpleParts(780, 1900, 170)[0];
  const type = {id:'private-type', name:'private-room', revision:1, planned:5,
    geometry:{mode:'advanced', geometry:'rectangle', width:780, height:1900,
      parts:[{...part, id:'private-part', enabled:true, pieces:[{length:900}, {length:1000, depth:190}]}]}};
  const parent = {id:'private-owner', windowTypes:[type],
    windowAllocations:[{projectId:'private-selected', typeId:type.id, quantity:3},
      {projectId:'private-other', typeId:type.id, quantity:2}]};
  const selected = {id:'private-selected', parent:parent.id,
    importedSillsV1:[{label:'private-room', material:'private-supplier', length:780, depth:230, count:3}]};
  const database = {orders:[parent, selected, {id:'private-other', parent:parent.id,
    windowTypes:[{name:'private-other', width:9988}]}]};
  const before = JSON.stringify(database);
  const result = fromOrder(selected, projectMeasurementRows(database, selected.id));
  assert.equal(result.windows.length, 1);
  assert.deepEqual(result.windows[0], {width:780, height:1900, count:3, mode:'advanced', geometry:'rectangle',
    parts:[{side:'Левая', length:1900, depth:170, geometry:'straight', enabled:true, pieces:[{length:900},{length:1000,depth:190}]}]});
  assert.deepEqual(result.sills, [{length:780, depth:230, count:3, materialRef:1}]);
  assert.deepEqual(result.labelGroups, [{windowRows:[1], sillRows:[1]}]);
  assert.doesNotMatch(JSON.stringify(result), /private|9988/);
  assert.equal(JSON.stringify(database), before);
});

test('allows only known contour geometry, finite dimensions and canonical enums', () => {
  const nodes = [{id:'secret-A', x:0, y:0, rise:-80, depth:140},
    {id:'secret-B', x:850, y:0, depth:180}, {id:'secret-C', x:800, y:960, depth:90, enabled:false}];
  const row = {mode:'custom', name:'secret', nodes, parts:contour(nodes), count:2,
    geometry:'secret-shape', cuttingMaterial:'secret-finish', width:NaN};
  const result = fromOrder({windowTypes:[row]});
  assert.equal(result.windows[0].parts[0].geometry, 'arch');
  assert.equal(result.windows[0].parts[0].rise, -80);
  assert.deepEqual(result.windows[0].parts[0].from, {x:0, y:0});
  assert.equal(result.windows[0].nodes[2].enabled, false);
  assert.equal(result.windows[0].width, undefined);
  assert.doesNotMatch(JSON.stringify(result), /secret/);
});

test('keeps canonical sill material and excludes empty or identity-only records', () => {
  const sill = {length:900, depth:160, count:2, label:'secret', material:'Danke'};
  assert.deepEqual(fromOrder({windowTypes:[{name:'secret'}, null], importedSillsV1:[sill]}),
    {sills:[{length:900, depth:160, count:2, material:'Danke'}]});
  assert.equal(fromOrder({windowTypes:[{name:'secret'}, {planned:4, geometry:{parts:[]}}]}), undefined);
});

test('exports independent drawing extents and canonical triangular or house part geometry', () => {
  for (const [geometry, direction] of [['triangle', 'in'], ['house', 'out']]) {
    const row = {mode:'advanced', geometry, count:5, width:975, height:1360,
      drawingWidth:1210, drawingHeight:1520,
      parts:[{geometry, direction, rise:175, length:1380, depth:160}]};
    const window = fromOrder({windowTypes:[row]}).windows[0];
    assert.deepEqual(window, {...row, parts:[{geometry, direction, rise:175, length:1380, depth:160}]});
    row.parts[0].direction = 'private-direction';
    assert.equal(fromOrder({windowTypes:[row]}).windows[0].parts[0].direction, undefined);
  }
});

test('missing geometry keeps 1-based window references aligned with effective norms and sill labels', () => {
  const {normsFor} = require('../ua-norms-cutting.js');
  const order = {windowTypes:[{name:'private-empty'}, {width:905, count:7, name:'private-room',
    cutPlanningV1:{length:12}}], importedSillsV1:[
    {length:905, depth:120, count:7, material:'Danke', label:'private-room'}]};
  const measurements = fromOrder(order);
  const override = normsFor(order, {rows:order.windowTypes}).windows[0];
  assert.equal(override.row, 2);
  assert.equal(measurements.windows[0], null);
  assert.equal(measurements.windows[override.row-1].count, 7);
  assert.deepEqual(measurements.labelGroups, [{windowRows:[override.row], sillRows:[1]}]);
});
