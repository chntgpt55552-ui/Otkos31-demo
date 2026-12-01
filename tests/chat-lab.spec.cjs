const {test, expect} = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const url = process.env.OTKOS_LAB_URL || 'http://127.0.0.1:8080/chat-lab/';
const payload = {
  schemaVersion: 1, units: 'mm',
  windows: [
    {height: 1420, width: 1200, depth: 210, count: 13},
    {height: 1420, width: 2200, depth: 210, count: 1},
    {height: 1450, width: 2200, depth: 450, count: 1},
    {height: 1420, width: 1210, depth: 450, count: 8}
  ]
};
test.use({viewport:{width:360,height:800}, isMobile:true, hasTouch:true, acceptDownloads:true});

test('mobile order completes from measurements to PDF, payments and restored history', async ({page}, testInfo) => {
  const pageErrors = [], dialogs = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
  await page.addInitScript(() => {
    window.pdfDrawnText = {};
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (y === 75) this.canvas.dataset.documentTitle = text;
      const title = this.canvas.dataset.documentTitle;
      if (title) (window.pdfDrawnText[title] ??= []).push(String(text));
      return fillText.call(this,text,x,y,...rest);
    };
  });
  await page.goto(url);

  const button = name => page.getByRole('button',{name,exact:true});
  const section = name => page.locator('summary').getByText(name,{exact:true});
  const textBox = name => page.getByRole('textbox',{name,exact:true});
  const assertWidth = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  };
  await page.getByPlaceholder('Название проекта').fill('Контрольный заказ');
  await button('Новый проект').click();
  await textBox('JSON замеров из чата').fill(JSON.stringify(payload));
  await button('Проверить и импортировать замеры').click();
  expect(dialogs.at(-1)).toContain('95.06');
  await section('Раскрой и варианты закупки').click();
  await button('Сравнить форматы листов').click();
  await expect(page.getByText(/1500×3000 · 8 лист/)).toContainText('12384.00 ₽');
  await expect(page.getByText(/2000×3000 · 6 лист/)).toContainText('13200.00 ₽');
  await button('Рассчитать 1500×3000').click();
  await expect(page.getByText(/Листов: 8/)).toContainText('деталей: 69 · 95.06 п.м. · 28.9626 м²');
  await expect(page.getByRole('img',{name:/Раскрой листа/})).toHaveCount(8);
  await section('Детали листа 1').click();
  await expect(page.locator('.diagram-grid figure').first().getByRole('listitem').first()).toHaveText(/Окно \d+ · .+ · \d+×\d+ мм/);
  await assertWidth();

  await section('Справочник, затраты и КП').click();
  await section('Черновики КП').click();
  await button('Расширенное КП').click();
  const offer = page.getByRole('region',{name:'Расширенное КП'});
  const positions = [
    ['Панель 2000×3000', '6', '3550'], ['Пена', '12', '540'],
    ['Жидкий пластик', '8', '490'], ['Лента', '4', '185'],
    ['Мешки', '23', '17'], ['Очиститель', '1', '535'],
    ['Угол', '40', '140'], ['Монтаж', '96.3', '800'], ['Доставка', '1', '2000']
  ];
  for (const [name, quantity, price] of positions) {
    await offer.getByRole('button',{name:'Добавить',exact:true}).click();
    const row = offer.locator('.editable-row').last();
    await row.getByLabel('Название',{exact:true}).fill(name);
    if (name==='Монтаж') await row.getByLabel('Единица',{exact:true}).fill('п.м.');
    await row.getByLabel('Количество',{exact:true}).fill(quantity);
    await row.getByLabel('Цена',{exact:true}).fill(price);
  }
  await page.getByLabel('Комиссия %',{exact:true}).fill('16');
  await page.getByLabel('НДС в расчёте %',{exact:true}).fill('22');
  await expect(page.getByText(/Выручка 118006.00 ₽ · Расходы плана/)).toContainText('Комиссия 18880.96 ₽ · НДС 21279.77 ₽');
  await section('Затраты заказа').click();
  const costs = page.getByRole('region',{name:'Ручные затраты'});
  await costs.getByRole('button',{name:'Добавить',exact:true}).click();
  await costs.getByLabel('Название',{exact:true}).fill('Внутренняя доставка, контрольная строка');
  await costs.getByLabel('Цена',{exact:true}).fill('154.32');
  await section('Документы').click();
  await button('Зафиксировать расчёт и создать PDF').click();
  await expect(page.locator('#latest-documents')).toBeVisible();
  const pdfText = await page.evaluate(() => window.pdfDrawnText);
  expect(Object.keys(pdfText)).toHaveLength(5);
  expect(pdfText['Коммерческое предложение'].join(' ')).toContain('118006.00');
  expect(pdfText['Коммерческое предложение'].join(' ')).not.toMatch(/Внутренняя доставка|Расходы|18880.96/);
  expect(pdfText['Внутренний расчёт'].join(' ')).toContain('Внутренняя доставка');


  async function download(name, filename) {
    const event = page.waitForEvent('download');
    await button(name).click();
    const file = await event;
    const target = testInfo.outputPath(filename);
    await fs.mkdir(path.dirname(target), {recursive:true});
    await file.saveAs(target);
    return fs.readFile(target);
  }
  for (const [i, label] of ['КП','Раскрой','Внутренний расчёт','Заявка поставщику','Справочник'].entries()) {
    const pdf = await download(label+' №1 / PDF','document-'+i+'.pdf');
    expect(pdf.subarray(0,8).toString()).toBe('%PDF-1.4');
    expect(pdf.length).toBeGreaterThan(2000);
    expect(pdf.subarray(-6).toString()).toBe('%%EOF\n');
  }
  await button('Согласовать КП №1').click();
  await section('Оплаты, задолженность и прибыль').click();
  await page.getByLabel('Сумма оплаты').fill('20000');
  await page.getByPlaceholder('Назначение платежа').fill('Аванс');
  await button('Записать оплату').click();
  await expect(page.getByText('Мне должны по КП №1: 98006.00 ₽')).toBeVisible();
  await page.getByLabel('Вид оплаты').selectOption('payment');
  await page.getByLabel('Обязательство').selectOption({label:'Сэндвич 1500×3000 · остаток 12384.00'});
  await page.getByLabel('Сумма оплаты').fill('1000');
  await page.getByPlaceholder('Назначение платежа').fill('Частичная выплата поставщику');
  await button('Записать оплату').click();
  await expect(page.getByText('Выплачено: 1000.00 ₽')).toBeVisible();
  await expect(page.getByLabel('Обязательство').locator('option', {hasText:'Сэндвич 1500×3000'})).toHaveText(/11384.00/);

  await page.getByLabel('Выручка',{exact:true}).fill('118006');
  await page.getByLabel('Себестоимость',{exact:true}).fill('53150.40');
  await page.getByLabel('Комиссия',{exact:true}).fill('18880.96');
  await page.getByLabel('Налог',{exact:true}).fill('0');
  await button('Признать выполненные работы').click();
  await expect(page.getByText('Фактическая прибыль: 45974.64 ₽')).toBeVisible();

  await page.getByLabel('НДС в расчёте %',{exact:true}).fill('0');
  await button('Простое КП').click();
  await page.getByLabel('В КП из справочника',{exact:true}).selectOption({label:'Монтаж откосов'});
  await button('В КП из справочника').click();
  await expect(page.getByText(/Выручка 800.00 ₽ · Расходы плана/)).toBeVisible();
  await expect(page.getByText('Мне должны по КП №1: 98006.00 ₽')).toBeVisible();
  await button('Расширенное КП').click();
  await offer.locator('.editable-row').last().getByLabel('Цена',{exact:true}).fill('3000');
  await expect(page.getByText('Мне должны по КП №1: 98006.00 ₽')).toBeVisible();
  await expect(page.getByText(/Выручка 119006.00/)).toBeVisible();
  await button('Рассчитать 2000×3000').click();
  expect(dialogs.at(-1)).toMatch(/оплаченной закупки/);
  await expect(page.getByText(/Листов: 8/)).toBeVisible();
  await page.getByLabel('Высота',{exact:true}).first().fill('1421');
  await button('Зафиксировать расчёт и создать PDF').click();
  expect(dialogs.at(-1)).toMatch(/Замеры изменились/);
  await expect(page.getByRole('img',{name:/Раскрой листа/})).toHaveCount(0);

  await page.getByRole('link',{name:'Резервные копии'}).click();
  const backup = await download('Скачать JSON','database.json');
  const db = JSON.parse(backup);
  expect(db.state.quoteVersions['1'][0]).toMatchObject({total:118006,vat:0});
  expect(db.state.documentSets['1'][0].costs.some(r=>r[2].startsWith('Внутренняя доставка'))).toBe(true);
  expect(db.state.documentSets['1'][0].quote.rows.flat().join(' ')).not.toContain('Внутренняя доставка');

  await page.reload();
  await section('Документы').click();
  await expect(button('КП №1 / PDF')).toBeVisible();
  await page.getByPlaceholder('Название проекта').fill('Лишний проект');
  await button('Новый проект').click();
  await page.getByRole('link',{name:'Резервные копии'}).click();
  const input = page.getByLabel('Файл базы JSON');
  await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await expect(page.locator('#backup [role=status]')).toContainText('Ошибка');
  await expect(button('Подтвердить восстановление')).toBeDisabled();
  await input.setInputFiles(testInfo.outputPath('database.json'));
  await expect(button('Подтвердить восстановление')).toBeEnabled();
  await button('Подтвердить восстановление').click();
  await expect(page.locator('#backup [role=status]')).toHaveText('База восстановлена');
  await expect(page.locator('#projects')).not.toContainText('Лишний проект');
  await section('Оплаты, задолженность и прибыль').click();
  await expect(page.getByText('Фактическая прибыль: 45974.64 ₽')).toBeVisible();
  await expect(page.getByText('Мне должны по КП №1: 98006.00 ₽')).toBeVisible();
  await assertWidth();
  expect(pageErrors).toEqual([]);
});

test('project names open cards, with mutually exclusive branches at each level', async ({page}) => {
  await page.goto(url);
  const title = page.getByPlaceholder('Название проекта');
  const parent = page.getByLabel('Родительский проект');
  for (const [name, id] of [['Объект','0'],['Корпус','1'],['Этаж','2']]) {
    await title.fill(name);
    await parent.selectOption(id);
    await page.getByRole('button',{name:'Новый проект'}).click();
  }
  const building = page.getByRole('button',{name:'Корпус — подпроекты'});
  const child = page.getByRole('button',{name:/Этаж.*Новый замер/});
  await expect(child).toBeVisible();
  await page.getByRole('button',{name:'Корпус — транзакции'}).click();
  await expect(child).toHaveCount(0);
  await expect(building).toHaveAttribute('aria-expanded','false');
  await expect(page.getByText('Операций пока нет')).toBeVisible();
  await building.click();
  await child.click();
  await expect(page.locator('#order h2')).toHaveText('Этаж');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('43 windows: purchase, stock issue and six customer/production documents', async ({page}, testInfo) => {
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('dialog', d=>d.accept());
  await page.goto(url);
  const btn = name=>page.getByRole('button',{name,exact:true});
  const section = name=>page.locator('summary').getByText(name,{exact:true});
  const field = name=>page.getByLabel(name,{exact:true});
  await page.getByPlaceholder('Название проекта').fill('Контроль 43 окна');
  await btn('Новый проект').click();
  await field('JSON замеров из чата').fill('1420×1000×380×43');
  await btn('Проверить и импортировать замеры').click();
  await section('Раскрой и варианты закупки').click();
  await btn('Сравнить форматы листов').click();
  await expect(page.getByText(/1500×3000 · 17 лист/)).toContainText('26316.00');
  await expect(page.getByText(/2000×3000 · 12 лист/)).toContainText('26400.00');
  await btn('Рассчитать 2000×3000').click();
  await expect(page.getByText(/Листов: 12/)).toContainText('деталей: 129 · 165.12 п.м. · 62.7456 м²');
  await expect(page.getByText(/Горизонтальный — .*Вертикальный — .*Смешанный — 12 лист/).last()).toBeVisible();

  await section('Справочник, затраты и КП').click();
  await section('Черновики КП').click();
  await field('В КП из справочника').selectOption({label:'Монтаж откосов'});
  await btn('В КП из справочника').click();
  const offer = page.getByRole('region',{name:'Простое КП'});
  await offer.getByLabel('Количество',{exact:true}).fill('165.12');
  await offer.getByLabel('Цена',{exact:true}).fill('1000');
  await field('Комиссия %').fill('16');
  await expect(page.getByText(/Выручка 165120.00 ₽/)).toContainText('Прогноз прибыли 45842.40 ₽');
  await section('Документы').click();
  await btn('Зафиксировать расчёт и создать PDF').click();
  await expect(page.locator('#latest-documents')).toBeVisible();
  await btn('Согласовать КП №1').click();
  await section('Заявки по дефициту').click();
  await field('Поставщик для заявки').fill('Контрольный поставщик');
  await btn('Создать заявку на дефицит').click();
  await expect(page.locator('#order')).toContainText('№1 · Контрольный поставщик · Ожидается');

  await page.getByRole('link',{name:'Склад',exact:true}).click();
  await field('Материал склада').selectOption({label:'Сэндвич 2000×3000 · лист'});
  await field('Связанная заявка').selectOption('1');
  await field('Количество склада').fill('12');
  await field('Номер документа / движения').fill('Счёт 01');
  await btn('Провести складскую операцию').click();
  await expect(page.locator('#stock')).toContainText('12 лист · 2200.00 ₽');
  await field('Тип складской операции').selectOption('issue');
  await field('Материал склада').selectOption({label:'Сэндвич 2000×3000 · лист'});
  await field('Количество склада').fill('12');
  await field('Номер документа / движения').fill('Списание 01');
  await btn('Провести складскую операцию').click();
  await expect(page.locator('#stock')).toContainText('0 лист');

  await section('Оплаты, задолженность и прибыль').click();
  await field('Сумма оплаты').fill('20000');
  await page.getByPlaceholder('Назначение платежа').fill('Аванс #01');
  await btn('Записать оплату').click();
  await expect(page.getByText('Мне должны по КП №1: 145120.00 ₽')).toBeVisible();
  await field('Выручка').fill('165120');
  await field('Себестоимость').fill('66458.40');
  await field('Комиссия').fill('26419.20');
  await field('Налог').fill('0');
  await page.getByRole('checkbox',{name:/Включить непризнанные списания/}).check();
  await btn('Признать выполненные работы').click();
  await expect(page.getByText('Фактическая прибыль: 45842.40 ₽')).toBeVisible();

  await page.locator('summary').getByText(/Выполненные работы/).click();
  await field('Выполнено по позиции 1').fill('100');
  await btn('Сохранить выполненные объёмы').click();
  const labels=['КП №1','Раскрой №1','Внутренний расчёт №1','Заявка поставщику №1','Справочник №1','Отчёт заказчику'];
  for(const [index,label] of labels.entries()){
    const download=page.waitForEvent('download');
    await btn(label+' / PDF').click();
    const file=await download;
    const dest=testInfo.outputPath('43-'+index+'.pdf');
    await fs.mkdir(path.dirname(dest),{recursive:true});
    await file.saveAs(dest);
    const buffer=await fs.readFile(dest);
    expect(buffer.subarray(0,8).toString()).toBe('%PDF-1.4');
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});
