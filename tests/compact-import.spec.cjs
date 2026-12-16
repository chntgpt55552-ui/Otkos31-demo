const {test,expect}=require('@playwright/test');
const synthetic=require('./fixtures/full-review-synthetic.cjs');
const key='otkos31_orders_alzex_one_journal_v1';
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const jsonFile=(source,name='расчёт.json')=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});

async function start(page,width=320){
 await page.setViewportSize({width,height:640});
 await page.addInitScript(key=>localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[
  {id:'retained',name:'Сохранённый учебный заказ',parent:null,status:'В работе'}
 ]})),key);
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('.ot-create-menu')).not.toHaveAttribute('open','');
 await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Импорт заказов из чата'});
 const file=dialog.locator('input[type=file]');
 const raw=dialog.getByLabel('JSON расчёта заказа');
 const apply=dialog.getByRole('button',{name:'Добавить проверенные заказы',includeHidden:true});
 const check=dialog.getByRole('button',{name:'Проверить расчёт',includeHidden:true});
 return {dialog,file,raw,apply,check,before:await snapshot(page)};
}

for(const width of [320,390,430]){
 test('file shows the checked plan once with reachable warnings and a pinned action '+width,async({page})=>{
  const {dialog,file,raw,apply,check,before}=await start(page,width);
  const review=synthetic();
  review.ограничения=Array.from({length:10},(_,i)=>'Учебное ограничение '+i+' '+ 'ДлиннаяСтрока'.repeat(12));
  await file.setInputFiles(jsonFile(review));
  await expect(apply).toBeEnabled();
  await expect(apply).toBeInViewport({ratio:1});
  await expect(check).toBeHidden();
  await expect(raw).toBeHidden();
  const totals=dialog.locator('article strong');
  await expect(totals).toHaveText(['269,00 ₽','213,06 ₽','55,94 ₽']);
  await expect(totals.last()).toBeInViewport({ratio:1});
  await expect(dialog.getByText(/Себестоимость существующей складской детали неизвестна/)).toBeVisible();
  const position=await apply.boundingBox();
  await dialog.getByText('Подробности расчёта',{exact:true}).click();
  await expect(dialog.getByText(/Проёмы \/ узлы с указанным количеством: 2/)).toBeVisible();
  await expect(dialog.getByText(/269,00 ₽/)).toHaveCount(1);
  await dialog.getByText(/^Предупреждения · /).click();
  await expect(dialog.getByText(/Учебное ограничение/)).toHaveCount(10);
  await dialog.getByText('Исходный JSON · расчёт.json',{exact:true}).click();
  await raw.scrollIntoViewIfNeeded();
  await expect(raw).toHaveValue(JSON.stringify(review));
  expect(await dialog.locator('.ci-body').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs((await apply.boundingBox()).y-position.y)).toBeLessThanOrEqual(1);
  expect(await snapshot(page)).toEqual(before);
  await apply.click();
  await expect(dialog).toHaveCount(0);
  const after=await snapshot(page);
  expect(after.journal).toEqual(before.journal);
  expect(after.orders).toHaveLength(2);
  expect(after.orders[0]).toEqual(before.orders[0]);
  expect(after.orders[1].quoteVersionsV1).toEqual([]);
 });
}

test('replacing JSON or changing the database invalidates a verified preview',async({page})=>{
 const {dialog,file,raw,apply,check,before}=await start(page);
 await file.setInputFiles(jsonFile(synthetic()));
 await expect(apply).toBeEnabled();
 await dialog.getByText('Исходный JSON · расчёт.json',{exact:true}).click();
 await raw.fill('{');
 await expect(apply).toBeDisabled();
 await expect(dialog.locator('article')).toHaveCount(0);
 await check.click();
 await expect(dialog.getByRole('status')).toContainText('Ошибка JSON');
 await raw.fill(JSON.stringify(synthetic()));
 await check.click();
 await expect(apply).toBeEnabled();
 await raw.evaluate(el=>el.value='{}');
 await apply.click();
 await expect(apply).toBeDisabled();
 await expect(dialog.getByRole('status')).toContainText('Данные изменились');
 await raw.fill(JSON.stringify(synthetic()));
 await check.click();
 await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({...window.otDatabaseSnapshot(),updated:true})),key);
 await apply.click();
 await expect(dialog.getByRole('status')).toContainText('База изменилась');
 await expect(apply).toBeDisabled();
 expect(await snapshot(page)).toEqual(before);
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).updated,key)).toBe(true);
});

test('a late file read cannot replace manually verified text',async({page})=>{
 const {dialog,file,raw,apply,check,before}=await start(page);
 const review=synthetic();
 await page.evaluate(()=>{
  const original=File.prototype.text;
  File.prototype.text=function(){
   if(this.name!=='slow.json')return original.call(this);
   return new Promise(resolve=>{window.finishRead=()=>resolve('{}');});
  };
 });
 await file.setInputFiles(jsonFile(review,'slow.json'));
 await expect(apply).toBeDisabled();
 await raw.fill(JSON.stringify(review));
 await check.click();
 await expect(apply).toBeEnabled();
 await page.evaluate(()=>window.finishRead());
 await expect(dialog.locator('article h4')).toHaveText(review.проект);
 await expect(raw).toHaveValue(JSON.stringify(review));
 await file.setInputFiles({name:'oversize.json',mimeType:'application/json',buffer:Buffer.alloc(2000001)});
 await expect(apply).toBeDisabled();
 await expect(dialog.getByRole('status')).toContainText('2 МБ');
 await dialog.getByRole('button',{name:'Закрыть'}).click();
 expect(await snapshot(page)).toEqual(before);
});

test('pasted orders show independent totals and cancellation leaves every order untouched',async({page})=>{
 const {dialog,raw,check,apply,before}=await start(page);
 const order={name:'Учебный А',mode:'Простое',w:[[1200,1000,100,2]],
  simple:[['Откосы','шт.',1,1200]],extended:[],cost:[['Панель','шт.',1,1000]],
  vat:20,fee:10,paid:0,format:2000};
 const second={...order,name:'Учебный Б',vat:0,fee:0};
 const data={version:1,data:[order,second],cat:[]};
 await raw.fill(JSON.stringify(data));
 await check.click();
 await expect(raw).toBeHidden();
 await expect(dialog.getByRole('status')).toContainText('Заказов — 2');
 const cards=dialog.locator('article');
 await expect(cards).toHaveCount(2);
 await expect(cards.first().locator('strong')).toHaveText(['1 200,00 ₽','1 000,00 ₽','120,00 ₽','200,00 ₽','-120,00 ₽']);
 await expect(cards.last().locator('strong').last()).toHaveText('200,00 ₽');
 page.once('dialog',d=>d.dismiss());
 await apply.click();
 await expect(apply).toBeEnabled();
 expect(await snapshot(page)).toEqual(before);
 page.once('dialog',d=>d.accept());
 await apply.click();
 await expect(dialog).toHaveCount(0);
 const after=await snapshot(page);
 expect(after.orders.slice(-2).map(o=>o.name)).toEqual([order.name,second.name]);
 expect(after.orders[0]).toEqual(before.orders[0]);
 expect(after.journal).toEqual(before.journal);
});

test('Known costs match import, the live plan and material edits without posting the draft',async({page})=>{
 const {file,apply,before}=await start(page);
 const review=synthetic();
 await file.setInputFiles(jsonFile(review));
 await apply.click();
 const card=page.locator('#ot-order-card');
 const known=card.locator('#oc-plan-link');
 await expect(known).toContainText('Себестоимость');
 await expect(card.locator('#oc-plan-basis')).toContainText('С комиссиями · Неполная себестоимость. Итоги предварительные.');
 await expect(known.locator('b')).toHaveText('213,06 ₽');
 await expect(card.locator('#oc-forecast-link')).toContainText('55,94 ₽');
 await known.click();
 await expect(card.locator('[data-cc=planned]')).toHaveText('213,06 ₽');
 await expect(card.locator('[data-cc=cost]')).toHaveText('175,40 ₽');
 await card.getByLabel('Разрешить корректировку затрат').check();
 await card.locator('[data-calc-jump=materials]').click();
 await card.locator('[data-edit-list=materials]').click();
 const editor=page.locator('#cc-editor');
 await editor.getByText('＋ Материал').click();
 const added=editor.locator('article').last();
 await added.getByLabel('Наименование').fill('Лента');
 const save=editor.getByText('Сохранить материалы');
 await expect(save).toBeDisabled();
 await added.getByLabel('Цена закупки, ₽').fill('0,05');
 await expect(editor.getByRole('status')).toContainText('без комиссий');
 await expect(editor.getByRole('status')).toContainText('55,89 ₽');
 await save.click();
 await card.locator('#oc-tab-overview').click();
 await expect(known.locator('b')).toHaveText('213,11 ₽');
 await expect(card.locator('#oc-forecast-link')).toContainText('55,89 ₽');
 const after=await snapshot(page);
 expect(after.orders[1].fullReviewV1.source).toEqual(review);
 expect(after.orders[1].fullReviewV1.summary.stockCostCents).toBeNull();
 expect(after.orders[1].quoteVersionsV1).toEqual([]);
 expect(after.journal).toEqual(before.journal);
 expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
});
