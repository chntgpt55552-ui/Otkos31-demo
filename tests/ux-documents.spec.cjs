const {test,expect}=require('@playwright/test');
const {readFileSync}=require('node:fs');
const fixture=require('./fixtures/calc-ui-r04.json');
const home=process.env.OT_UX_DOCUMENTS_URL||'http://127.0.0.1:8080/';
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());

for(const width of [320,390,430]){
 test('Documents share one version across individual PDF, packet and draft at '+width,async({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const data=structuredClone(fixture);
  const versions=data.orders[0].quoteVersionsV1;
  versions.push({...versions[0],version:5,total:800,rows:[['Особая позиция редакции 5','шт.',1,800]]});
  data.orders[0].quoteDraftsV1.simple=[['Позиция черновика','шт.',1,257]];
  await page.setViewportSize({width,height:760});
  await page.addInitScript(db=>{
   localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
   window.documentPrint=[];
   const draw=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(text,...args){
    window.documentPrint.push(String(text));return draw.call(this,text,...args);
   };
  },data);
  await page.goto(home);
  await page.locator('[data-orders-open="calc-ui-r04"]').click();
  const before=await snapshot(page);
  const card=page.locator('#ot-order-card');
  await card.getByRole('tab',{name:'Расчёт'}).click();
  const section=card.locator('[data-calc-section=docs]');
  await section.locator('summary').click();
  await expect(section.locator('select,[data-packet]')).toHaveCount(0);
  await section.locator('[data-oc-route=docs]').click();
  const dialog=page.getByRole('dialog',{name:'Предпросмотр PDF'});
  const version=dialog.getByLabel('Версия КП для PDF',{exact:true});
  const type=dialog.getByLabel('Документ PDF',{exact:true});
  const inspect=()=>page.evaluate(()=>window.documentPrint.splice(0).join(' '));
  const download=async(button,name)=>{
   const pending=page.waitForEvent('download');
   await button.click();
   const file=await pending;
   expect(file.suggestedFilename()).toContain(name);
   expect(readFileSync(await file.path()).subarray(0,5).toString()).toBe('%PDF-');
   const printed=await inspect();
   expect(printed).not.toMatch(/Зарплата|Прибыль|Себестоимость|Комиссия/);
   return printed;
  };
  await expect(version).toHaveValue('5');
  await expect(type.locator('option')).toHaveCount(6);
  await dialog.getByRole('button',{name:'Открыть предпросмотр'}).click();
  await expect(dialog.getByAltText('Страница документа')).toBeVisible();
  expect(await inspect()).toContain('Особая позиция редакции 5');
  await type.selectOption('packet');
  await expect(dialog.getByAltText('Страница документа')).toHaveCount(0);
  await expect(dialog.getByText('Копировать клиентское КП')).toBeHidden();
  await expect(dialog.locator('select:visible')).toHaveCount(2);
  await expect(dialog.locator('.ot-packet-warning')).toContainText('внутренние данные');
  const customer=dialog.locator('[data-packet="0"]');
  expect(await download(customer,'КП-5')).toContain('Особая позиция редакции 5');
  await version.selectOption('4');
  await expect(type).toHaveValue('packet');
  await expect(dialog.locator('[data-packet]')).toHaveCount(9);
  const text=await download(customer,'КП-4');
  expect(text).toContain('Белые откосы');
  expect(text).not.toMatch(/Особая позиция|Позиция черновика/);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await version.selectOption('draft');
  await expect(type).toHaveValue('0');
  await expect(type.locator('option[value=packet]')).toHaveJSProperty('disabled',true);
  await expect(dialog.locator('[data-packet]')).toHaveCount(0);
  expect(await download(dialog.getByRole('button',{name:'Скачать PDF',exact:true}),'Черновик')).toContain('Позиция черновика');
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole('tab',{name:'Расчёт'})).toHaveAttribute('aria-selected','true');
  expect(await snapshot(page)).toEqual(before);
  expect(errors).toEqual([]);
 });
}
