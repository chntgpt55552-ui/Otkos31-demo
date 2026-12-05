const test = require('node:test');
const assert = require('node:assert/strict');
const exchange = require('../multi-ai-exchange.js');
const { describe } = require('../ua-import-schema.js');
require('../order-planning.js');
const preview = value => exchange.inspect(JSON.stringify(value), globalThis.OtOrderPlanning.previewChatOrders);

test('the UA example passes the real exchange and planning validators', () => {
  const descriptor = describe(exchange);
  const { schema, example } = descriptor;
  assert.equal(schema.properties.format.const, example.format);
  assert.equal(schema.properties.version.const, example.version);
  assert.equal(schema.properties.intent.const, example.intent);
  assert.deepEqual(Object.keys(example.payload.data[0]).sort(), [...schema.$defs.order.required].sort());
  assert.equal(preview(example).orders.length, 1);
  assert.throws(() => preview(descriptor));
  example.payload.data[0].name = 'private-order-name';
  assert.ok(!JSON.stringify(describe(exchange)).includes('private-order-name'));
});

test('both quote modes and all optional order fields round-trip through core preview', () => {
  const { schema, example } = describe(exchange);
  const order = Object.assign(example.payload.data[0], {
    w: [[4000, 1100, 180, 2, 220, 210]],
    windowLabels: ['Тип 1'],
    windowSegments: [[[[2000, 180], [2000, 180]], [[1800, 220], [2200, 220]], null]],
    windowPlanning: [{ length: 0, depth: 2, allowance: 0, useProfile: false }],
    sills: [['Окно 1', 'Модель 1', 1200, 300, 2]],
    paidWorks: [{ id: 'W1', name: 'Работа 1', quantity: 1, unit: 'м', amount: 1.01 }],
    cost: [['Материал 1', 'лист', 1, 200]],
    simple: [['Работа 1', 'м', 1, '']],
    extended: [['Работа 1', 'м', 3.9, 100]],
    mode: 'Расширенное'
  });
  example.payload.cat = [['Материал 1', 'лист', 200, 300]];
  assert.deepEqual(Object.keys(order).sort(), Object.keys(schema.$defs.order.properties).sort());
  const imported = preview(example);
  assert.deepEqual(imported.orders[0].windowPlanning[0], order.windowPlanning[0]);
  assert.deepEqual(imported.orders[0].windows[0], order.w[0]);
  assert.equal(imported.orders[0].simple[0][3], null);
  assert.equal(imported.orders[0].paidWorks[0].amount, 1.01);
  assert.deepEqual(imported.catalog, example.payload.cat);
  order.mode = 'Простое';
  assert.throws(() => preview(example), /активное КП/);
});

test('unknown keys, mismatched sides, duplicate names and nonzero payments fail real preview', () => {
  const { schema } = describe(exchange);
  for (const spec of [schema, schema.properties.payload, schema.$defs.order, schema.$defs.planning, schema.$defs.paidWork]) {
    assert.equal(spec.additionalProperties, false);
  }
  for (const mutate of [
    (envelope, order) => { order.phone = 'private'; },
    (envelope, order) => { order.windowSegments = [[[[1, 200]], null, null]]; },
    (envelope, order) => { envelope.payload.data.push({ ...order }); },
    (envelope, order) => { order.paid = 10; }
  ]) {
    const { example } = describe(exchange);
    mutate(example, example.payload.data[0]);
    assert.throws(() => preview(example));
  }
});
