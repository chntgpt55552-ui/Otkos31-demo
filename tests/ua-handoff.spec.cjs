const {test, expect} = require('@playwright/test');

const app = 'http://127.0.0.1:8080';
const databaseKey = 'otkos31_orders_alzex_one_journal_v1';
const orders = [
 {id:'private-order-a', name:'private-room-a', status:'Просчёт', parent:null},
 {id:'private-order-b', name:'private-room-b', status:'Просчёт', parent:null},
];
const journal = orders.map((o, i) => ({
 id:o.id + '-entry', orderId:o.id, kind:'accrual', financeCentre:'slopes',
 name:'private-client', qty:1, amount:i === 0 ? 153.42 : 87.65, done:true, date:'2026-01-01',
}));

async function enter(page, mobileMenu = false) {
 if (mobileMenu) {
  await page.getByRole('button', {name:'Ещё', exact:true}).click();
  await page.getByRole('group', {name:'Дополнительные разделы'}).getByRole('button', {name:'ОТКОС31 AI', exact:true}).click();
 } else {
  await page.locator('details.ot-create-menu').evaluate(menu => { menu.open = true; });
  await page.getByRole('button', {name:'ОТКОС31 AI', exact:true}).click();
 }
 return page.getByRole('dialog', {name:'ОТКОС31 AI', exact:true});
}

async function setup(page, width) {
 await page.setViewportSize({width, height:760});
 await page.addInitScript(({key, fixture, origin}) => {
  if (location.origin !== origin) return;
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
  window.uaClipboard = {deny:false, writes:[]};
  Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
   writeText:async text => {
    if (window.uaClipboard.deny) throw new DOMException('Denied', 'NotAllowedError');
    window.uaClipboard.writes.push(text);
   },
  }});
 }, {key:databaseKey, fixture:{schemaVersion:1, orders, journal}, origin:app});
 await page.goto(app);
}
function snapshot(page) {
 return page.evaluate(key => ({stored:localStorage.getItem(key), active:window.otDatabaseSnapshot()}), databaseKey);
}

async function prepareFinance(dialog) {
 await dialog.getByRole('combobox', {name:/^Заказ/}).selectOption(orders[0].id);
 for (const checkbox of await dialog.getByRole('checkbox').all()) {
  await checkbox.setChecked(await checkbox.inputValue() === 'finance');
 }
 await dialog.getByRole('button', {name:'Подготовить задание'}).click();
 const preview = await dialog.getByLabel('Предпросмотр задания').inputValue();
 expect(Object.keys(JSON.parse(preview).sections)).toEqual(['finance']);
 expect(JSON.parse(preview).sections.finance.classified.total.revenue).toBe(15342);
 expect(preview).not.toContain('private-');
 return preview;
}

async function addProvider(dialog, name, url) {
 await dialog.getByText('Добавить ИИ', {exact:true}).click();
 await dialog.getByLabel('Название ИИ').fill(name);
 await dialog.getByLabel('Адрес чата (необязательно)').fill(url);
 await dialog.getByRole('button', {name:'Сохранить ИИ'}).click();
 await expect(dialog.getByLabel('ИИ для передачи').locator('option:checked')).toHaveText(name);
}

async function expectMobileFit(dialog, width) {
 const bounds = await dialog.evaluate(el => ({
  width:el.getBoundingClientRect().width, overflow:el.scrollWidth - el.clientWidth,
 }));
 expect(bounds.width).toBeLessThanOrEqual(width + 1);
 expect(bounds.overflow).toBeLessThanOrEqual(1);
}

test('UA-02 at 320px keeps a local model and supports manual copy when clipboard is denied', async ({page}) => {
 await setup(page, 320);
 const before = await snapshot(page);
 let dialog = await enter(page);
 await addProvider(dialog, 'Локальная тестовая модель', '');
 const text = await prepareFinance(dialog);
 await expectMobileFit(dialog, 320);
 await expect(dialog.getByRole('link', {name:'Открыть чат'})).toHaveCount(0);
 await page.evaluate(() => { window.uaClipboard.deny = true; });
 await dialog.getByRole('button', {name:'Скопировать задание'}).click();
 const output = dialog.getByLabel('Предпросмотр задания');
 await expect(output).toBeFocused();
 expect(await output.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(text);
 expect(await page.evaluate(() => window.uaClipboard.writes)).toEqual([]);
 await expect(dialog).toContainText(/вручную/i);
 await dialog.getByRole('combobox', {name:/^Заказ/}).selectOption(orders[1].id);
 await expect(output).toHaveValue('');
 await expect(dialog.getByRole('button', {name:'Скопировать задание'})).toBeDisabled();
 await dialog.getByRole('button', {name:'Подготовить задание'}).click();
 expect(JSON.parse(await output.inputValue()).sections.finance.classified.total.revenue).toBe(8765);
 await dialog.locator('input[value="finance"]').uncheck();
 await expect(output).toHaveValue('');
 await dialog.getByRole('button', {name:'Закрыть'}).click();
 expect(await snapshot(page)).toEqual(before);
 await page.reload();
 dialog = await enter(page);
 await expect(dialog.getByLabel('ИИ для передачи').locator('option:checked')).toHaveText('Локальная тестовая модель');
 await expect(dialog.getByLabel('Предпросмотр задания')).toHaveValue('');
 expect(await snapshot(page)).toEqual(before);
});

test('UA-02 at 430px copies and downloads the reviewed text and opens only the chosen URL', async ({page, context}) => {
 const target = 'https://ai-handoff.test/chat';
 const requests = [];
 await context.route('https://ai-handoff.test/**', async route => {
  const request = route.request();
  requests.push({url:request.url(), method:request.method(), body:request.postData(), referer:request.headers().referer});
  await route.fulfill({contentType:'text/html', body:'<!doctype html><title>Тестовый чат</title>'});
 });
 await setup(page, 430);
 const before = await snapshot(page);
 const dialog = await enter(page, true);
 await addProvider(dialog, 'Тестовый чат', target);
 const text = await prepareFinance(dialog);
 await expectMobileFit(dialog, 430);
 await dialog.getByRole('button', {name:'Скопировать задание'}).click();
 expect(await page.evaluate(() => window.uaClipboard.writes)).toEqual([text]);
 const [download] = await Promise.all([
  page.waitForEvent('download'), dialog.getByRole('button', {name:'Скачать JSON'}).click(),
 ]);
 const chunks = [];
 for await (const chunk of await download.createReadStream()) chunks.push(chunk);
 expect(Buffer.concat(chunks).toString('utf8')).toBe(text);
 expect(requests).toEqual([]);
 const [popup] = await Promise.all([
  context.waitForEvent('page'), dialog.getByRole('link', {name:'Открыть чат'}).click(),
 ]);
 await popup.waitForLoadState();
 await expect(popup).toHaveURL(target);
 expect(await popup.evaluate(() => [document.referrer, window.opener])).toEqual(['', null]);
 expect(requests[0]).toEqual({url:target, method:'GET', body:null, referer:undefined});
 await popup.close();
 await expect(dialog).toBeVisible();
 expect(await snapshot(page)).toEqual(before);
});

test('UA-02 blocks a stale preview after another tab changes the synthetic database', async ({page, context}) => {
 await setup(page, 375);
 const dialog = await enter(page);
 await prepareFinance(dialog);
 const writer = await context.newPage();
 await writer.goto(app);
 const newer = await writer.evaluate(key => {
  const db = JSON.parse(localStorage.getItem(key));
  db.journal[0].amount = 999;
  const raw = JSON.stringify(db);
  localStorage.setItem(key, raw);
  return raw;
 }, databaseKey);
 await dialog.getByRole('button', {name:'Скопировать задание'}).click();
 await expect(dialog.getByLabel('Предпросмотр задания')).toHaveValue('');
 await expect(dialog.getByRole('status')).toContainText('База изменилась в другой вкладке');
 expect(await page.evaluate(() => window.uaClipboard.writes)).toEqual([]);
 await expect(dialog.getByRole('button', {name:'Скачать JSON'})).toBeDisabled();
 expect(await page.evaluate(key => localStorage.getItem(key), databaseKey)).toBe(newer);
 await writer.close();
});
