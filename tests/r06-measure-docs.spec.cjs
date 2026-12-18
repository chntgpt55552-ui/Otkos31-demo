const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({viewport:{width:320,height:640},isMobile:true,hasTouch:true});

async function open(page,db=fixture){
 await page.addInitScript(data=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return page.locator('#ot-order-card');
}

for(const edit of [true,false]){
 test('A locked kit protects '+(edit?'edited':'new')+' measurements on Back and Escape',async({page})=>{
  const card=await open(page),before=await read(page);
  await card.locator('#r06-windows>summary').tap();
  await card.locator('[data-r06-go=measure]').tap();
  const openEditor=card.getByText(edit?'Редактировать замер':'Добавить проём',{exact:true});
  await openEditor.tap();
  const d=page.getByRole('dialog',{name:'Окна и размеры',exact:true});
  const width=(edit?d.locator('.wm-type[open]'):d).getByLabel('Ширина, мм',{exact:true});
  await expect(width).toHaveValue(edit?'2500':'');
  await width.fill('2300');
  if(!edit){
   await d.getByLabel('Высота, мм',{exact:true}).fill('1700');
   await d.getByLabel('Глубина откоса, мм',{exact:true}).fill('150');
  }
  await page.goBack();
  const guard=d.getByRole('alertdialog',{name:'Замер не сохранён'});
  await guard.getByText('Продолжить замер').tap();
  await expect(width).toHaveValue('2300');
  if(!edit)await expect(d.getByLabel('Высота, мм',{exact:true})).toHaveValue('1700');
  await page.keyboard.press('Escape');
  await guard.getByText('Выйти без сохранения').tap();
  await expect(d).toHaveCount(0);
  await openEditor.tap();
  await expect(width).toHaveValue(edit?'2500':'');
  await page.goBack();
  await expect(d).toHaveCount(0);
  expect(await read(page)).toEqual(before);
 });
}

test('Customer preview, PDF and clipboard fall back only when a saved quote has no name',async({page})=>{
 const db=structuredClone(fixture),order=db.orders[0];
 order.quoteVersionsV1.push({...order.quoteVersionsV1[0],version:5,project:'Исходное название'});
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedQuote=text;}}});
  const paint=CanvasRenderingContext2D.prototype.fillText;
  window.renderedHeaders=[];
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   if(String(text).includes(' · версия '))window.renderedHeaders.push(String(text));
   return paint.call(this,text,...args);
  };
 });
 const card=await open(page,db),before=await read(page);
 await card.locator('[data-r06-go=docs]').tap();
 await card.getByText('Открыть PDF и комплект документов').tap();
 const d=page.locator('dialog[open]').last();
 for(const [rev,title] of [['4',order.name],['5','Исходное название']]){
  const expected=title+' · версия '+rev;
  await d.getByLabel('Версия КП для PDF').selectOption(rev);
  await d.getByText('Копировать клиентское КП').tap();
  const copied=await page.evaluate(()=>window.copiedQuote);
  expect(copied).toContain(expected);
  expect(copied).toMatch(/Итого: 2\s525,00 ₽/);
  await d.getByText('Открыть предпросмотр').tap();
  await expect(d.getByAltText('Страница документа')).toBeVisible();
  expect(await page.evaluate(()=>window.renderedHeaders.splice(0))).toContain(expected);
  const [pdf]=await Promise.all([page.waitForEvent('download'),d.getByText('Скачать PDF',{exact:true}).tap()]);
  expect(await pdf.failure()).toBeNull();
  expect(await page.evaluate(()=>window.renderedHeaders.splice(0))).toContain(expected);
 }
 expect(await read(page)).toEqual(before);
});
