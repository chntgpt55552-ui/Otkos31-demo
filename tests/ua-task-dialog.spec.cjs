const {test, expect} = require('@playwright/test');

const databaseKey = 'otkos31_orders_alzex_one_journal_v1';

function orderFixture(tag, width, purchase) {
 const privateText = 'UA_PRIVATE_' + tag;
 const height = 1440, depth = 215;
 return {
  id: privateText + '_order', name: privateText + '_customer', status: 'Просчёт', parent: null,
  address: privateText + '_address', phone: privateText + '_phone',
  windowTypes: [{
   id: privateText + '_window', name: privateText + '_room', mode: 'simple', geometry: 'rectangle',
   count: 2, width, height, depth,
   parts: ['Левая', 'Правая', 'Верхняя'].map((side, index) => ({
    id: privateText + '_part' + index, side, length: index === 2 ? width : height, depth, enabled: true,
   })),
  }],
  importedCostsV1: [[privateText + '_material', 'лист', 1, purchase]],
  quoteDraftsV1: {mode: 'simple', simple: [[privateText + '_material', 'лист', 1, 2999]], extended: []},
  quoteVersionsV1: [{version: 1, mode: 'simple', rows: [[privateText + '_service', 'шт.', 1, 2999]],
   project: privateText + '_project', total: 2999}],
  importedTermsV1: {fee: 16, vat: 0, format: 2000},
 };
}

for (const width of [320, 430]) {
 test(`UA-01 preview respects order and section selection at ${width}px`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  const first = orderFixture('A', 1371, 1183);
  const second = orderFixture('B', 1723, 2287);
  const orders = [first, second];
  const journal = orders.map((order, i) => ({
   id: order.id + '_journal', orderId: order.id, kind: 'accrual', financeCentre: 'slopes',
   name: order.name, qty: 1, amount: i === 0 ? 123.45 : 678.90, done: true, date: '2026-01-01',
  }));
  await page.addInitScript(({key, fixture}) => {
   if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(fixture));
  }, {key: databaseKey, fixture: {schemaVersion: 1, orders, journal}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:8080/');
  const snapshot = () => page.evaluate(key => ({
   active: window.otDatabaseSnapshot(), stored: localStorage.getItem(key),
  }), databaseKey);
  const before = await snapshot();
  expect(before.active.orders.map(order => order.id)).toEqual(expect.arrayContaining(orders.map(order => order.id)));
  await page.locator('details.ot-create-menu').evaluate(element => { element.open = true; });
  await page.getByRole('button', {name: 'Экспорт заказа для ИИ'}).click();
  const dialog = page.locator('dialog[open]');
  const output = dialog.locator('textarea');
  const prepare = dialog.getByRole('button', {name: /UA-01/});
  await dialog.locator('select').selectOption(first.id);
  await expect(output).toHaveValue('');
  await prepare.click();
  const fullText = await output.inputValue();
  expect(fullText).not.toContain('UA_PRIVATE_');
  const full = JSON.parse(fullText);
  expect(full.requiresReview).toBe(true);
  expect(full.sections.finance.classified.total.revenue).toBe(12345);
  expect(full.sections.purchasePrices.map(row => row.unitPrice)).toEqual([1183]);
  expect(full.sections.importSchema.format).toBe('otkos31-ai-exchange');
  expect(full.sections.documents).toContainEqual(expect.objectContaining({kind: 'quote', state: 'saved', version: 1, mode: 'simple'}));
  expect(Object.keys(full.sections)).toEqual(expect.arrayContaining(['measurements', 'norms', 'cutting']));
  const [download] = await Promise.all([
   page.waitForEvent('download'), dialog.getByRole('button', {name: 'Сохранить JSON'}).click(),
  ]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString('utf8')).toBe(fullText);
  const checks = dialog.getByRole('checkbox');
  for (const checkbox of await checks.all()) {
   if (await checkbox.inputValue() !== 'finance') await checkbox.uncheck();
  }
  await expect(output).toHaveValue('');
  await prepare.click();
  const onlyFinance = JSON.parse(await output.inputValue());
  expect(Object.keys(onlyFinance.sections)).toEqual(['finance']);
  expect(onlyFinance.missing).toEqual([]);
  expect(onlyFinance.sections.finance).toEqual(full.sections.finance);
  await dialog.locator('select').selectOption(second.id);
  await expect(output).toHaveValue('');
  await prepare.click();
  const secondText = await output.inputValue();
  expect(secondText).not.toContain('UA_PRIVATE_');
  const secondPreview = JSON.parse(secondText);
  expect(Object.keys(secondPreview.sections)).toEqual(['finance']);
  expect(secondPreview.sections.finance.classified.total.revenue).toBe(67890);
  await dialog.getByRole('button', {name: 'Закрыть', exact: true}).click();
  await expect(dialog).toHaveCount(0);
  expect(await snapshot()).toEqual(before);
  expect(errors).toEqual([]);
 });
}
