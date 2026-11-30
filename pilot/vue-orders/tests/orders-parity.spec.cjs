const { expect, test } = require('@playwright/test');
const { PNG } = require('pngjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

const candidateFile = pathToFileURL(resolve(__dirname, '../dist/index.html'));
const referenceFile = pathToFileURL(resolve(__dirname, '../dist/baseline.html'));
let server;
let baseURL;

test.beforeAll(async () => {
  const [candidate, baseline] = await Promise.all([readFile(candidateFile), readFile(referenceFile)]);
  server = createServer((request, response) => {
    const html = request.url === '/' ? candidate : request.url === '/baseline.html' ? baseline : null;
    if (!html) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseURL = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

const order = (page, id) => page.locator(`[data-orders-open="pilot-${id}"]`);
const expand = (page, id) => page.locator(`[data-orders-kids="pilot-${id}"]`).click();
const finance = (page, id) => page.locator(`[data-orders-finance="pilot-${id}"]`).click();
const key = 'otkos31_orders_alzex_one_journal_v1';

async function open(page, url) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL(url, baseURL).href);
  await expect(order(page, 'root')).toBeVisible();
  return errors;
}

async function select(page, id, value) {
  await page.locator(id).evaluate((element, selection) => {
    element.value = selection;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function compareImages(reference, candidate, name, testInfo) {
  const baseline = await reference.locator('#orders-tree').screenshot({ animations: 'disabled' });
  const preview = await candidate.locator('#orders-tree').screenshot({ animations: 'disabled' });
  await testInfo.attach(`${name}-baseline.png`, { body: baseline, contentType: 'image/png' });
  await testInfo.attach(`${name}-vue.png`, { body: preview, contentType: 'image/png' });
  const old = PNG.sync.read(baseline);
  const next = PNG.sync.read(preview);
  expect([next.width, next.height]).toEqual([old.width, old.height]);
  expect(next.data.equals(old.data), `${name}: tree pixel mismatch`).toBe(true);
}

for (const width of [390, 1280]) {
  test(`matches the legacy tree in the ${width}px viewport`, async ({ page, context }, testInfo) => {
    const reference = await context.newPage();
    await page.setViewportSize({ width, height: 900 });
    await reference.setViewportSize({ width, height: 900 });
    const errors = await open(page, '/');
    const baselineErrors = await open(reference, '/baseline.html');
    for (const screen of [page, reference]) {
      await select(screen, '#ot-orders-status', 'all');
      await expand(screen, 'root');
      await expand(screen, 'wing');
      await expect(order(screen, 'measure')).toContainText('Новый замер');
      await expect(order(screen, 'floor')).toContainText(/Цена 12\s000 ₽/);
      await expect(order(screen, 'floor')).toContainText(/Получено 3\s200 ₽/);
      await expect(order(screen, 'floor')).toContainText('Работы: 60%');
      await finance(screen, 'floor');
      const preview = screen.locator('[data-preview-order="pilot-floor"]');
      await expect(preview.getByText('Аванс заказчика')).toBeVisible();
      await preview.locator('[data-toggle="Оплата заказчика"]').click();
      await expect(preview.getByText('Аванс заказчика')).toHaveCount(0);
      await preview.locator('[data-toggle="Оплата заказчика"]').click();
      await expect(preview.getByText('Аванс заказчика')).toBeVisible();
    }
    await compareImages(reference, page, `tree-${width}`, testInfo);
    expect(await page.locator('#orders-tree').innerText()).toBe(await reference.locator('#orders-tree').innerText());
    for (const screen of [page, reference]) {
      await order(screen, 'floor').click();
      await expect(screen.locator('#oc-name')).toHaveText('Первый этаж · белые откосы');
      await expect(screen.locator('#oc-summary')).toContainText(/8\s800 ₽/);
      await screen.goBack();
      await expect(order(screen, 'floor')).toBeVisible();
    }
    expect(errors).toEqual([]);
    expect(baselineErrors).toEqual([]);
  });
}

test('agrees on all group views, status aliases, search, archive and empty results', async ({ page, context }) => {
  const reference = await context.newPage();
  await open(page, '/');
  await open(reference, '/baseline.html');
  for (const view of ['categories', 'counterparties', 'installers', 'date', 'status']) {
    for (const screen of [page, reference]) {
      await select(screen, '#ot-orders-status', 'all');
      await select(screen, '#ot-orders-view', view);
    }
    expect(await page.locator('#orders-tree').innerText()).toBe(await reference.locator('#orders-tree').innerText());
  }
  for (const screen of [page, reference]) {
    await select(screen, '#ot-orders-view', 'projects');
    await select(screen, '#ot-orders-status', 'measure');
    await expect(order(screen, 'measure')).toBeVisible();
    await expect(order(screen, 'floor')).toHaveCount(0);
    await select(screen, '#ot-orders-status', 'all');
    await screen.locator('#ot-orders-query').evaluate(input => {
      input.value = 'не найдено';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(screen.locator('#orders-tree')).toContainText('По выбранным фильтрам объектов нет');
    await screen.locator('#ot-orders-query').evaluate(input => {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await select(screen, '#ot-archive-filter', 'archived');
    await expect(order(screen, 'archive')).toContainText('Архив');
    await expect(order(screen, 'root')).toHaveCount(0);
  }
  expect(await page.locator('#orders-tree').innerText()).toBe(await reference.locator('#orders-tree').innerText());
});

test('keeps the production browser data, orders and transaction journal untouched', async ({ page }) => {
  await page.addInitScript(databaseKey => {
    const actual = window.localStorage;
    actual.setItem(databaseKey, 'Existing browser database');
    window.readActualOrdersDatabase = () => actual.getItem(databaseKey);
  }, key);
  await open(page, '/');
  const database = () => page.evaluate(k => window.localStorage.getItem(k), key);
  const original = await database();
  await select(page, '#ot-orders-status', 'all');
  await page.locator('[data-archive-order="pilot-root"]').dispatchEvent('click');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expand(page, 'root');
  await expand(page, 'wing');
  await finance(page, 'floor');
  const payment = page.locator('[data-preview-order="pilot-floor"] [data-check="pilot-payment"]');
  await expect(payment).toBeChecked();
  await payment.dispatchEvent('click');
  await expect(payment).toBeChecked();
  expect(await database()).toBe(original);
  expect(await page.evaluate(() => window.readActualOrdersDatabase())).toBe('Existing browser database');
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
});

test('opens the standalone HTML from disk', async ({ page }) => {
  const errors = await open(page, candidateFile.href);
  await select(page, '#ot-orders-status', 'all');
  await expand(page, 'root');
  await expect(order(page, 'wing')).toBeVisible();
  expect(errors).toEqual([]);
});
