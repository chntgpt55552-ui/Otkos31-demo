const {test,expect}=require('@playwright/test');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(root,name)=>root.getByRole('button',{name,exact:true});
test.use({isMobile:true,hasTouch:true});

async function create(page,width){
 await page.setViewportSize({width,height:width===320?640:844});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 page.once('dialog',d=>d.accept('Учебный замер'));
 await page.locator('#ot-project-fab').tap();
 await button(page,'Ввести замеры').tap();
 const dialog=page.locator('dialog[open]').last();
 const field=name=>dialog.getByLabel(name,{exact:true});
 await field('Низ окна').selectOption('sill');
 await field('Длина подоконника, мм').fill('1600');
 await field('Глубина подоконника, мм').fill('300');
 await field('Одинаковых подоконников, шт.').fill('3');
 await expect(dialog).toContainText('3 шт. · 4,8 п.м. · 1,44 м²');
 await button(dialog,'Сохранить замеры').tap();
 const card=page.locator('#ot-order-card'),section=card.locator('#r06-first-price');
 const start=button(card,'Указать цену работ');
 await expect(card.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(section).toContainText('Подоконники 3 шт. · 4,8 п.м. · 1,44 м²');
 await expect(start).toHaveCount(1);
 await expect(start).toBeInViewport({ratio:0.98});
 const before=await read(page);
 await start.tap();
 await expect(dialog).toHaveAccessibleName('Цена работ');
 const type=field('Вид цены'),unit=field('Единица'),price=field('Цена, ₽'),qty=field('Количество');
 await expect(unit).toHaveValue('п/м');
 await expect(qty).toHaveValue('4,8');
 await expect(qty).toHaveAttribute('readonly','');
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 return {start,dialog,field,before,type,unit,price,qty};
}
for(const [width,role,u,name,count,total,category] of [
 [320,'install','шт.','Монтаж подоконников',3,'3 000,00','work'],
 [390,'product','м²','Подоконники (изделие)',1.44,'1 440,00','material'],
 [430,'combined','п/м','Подоконники',4.8,'4 800,00','work']
]){
 test('Подоконники после замера · '+name+' · '+u,async({page})=>{
  const {dialog,before,type,unit,price,qty}=await create(page,width);
  await price.fill('750');
  await type.selectOption(role);
  if(role!=='combined')await expect(price).toHaveValue('');
  await price.fill('800');
  await unit.selectOption(u);
  if(u!=='п/м')await expect(price).toHaveValue('');
  await expect(qty).toHaveValue(String(count).replace('.',','));
  await price.fill('1000');
  await expect(dialog.locator('output')).toContainText(total+' ₽');
  const label=u==='п/м'?'п.м.':u;
  await expect(dialog.locator('[data-sill-formula]')).toHaveText(String(count).replace('.',',')+' '+label+' × 1 000 ₽ = '+total+' ₽');
  expect(await read(page)).toEqual(before);
  await button(dialog,'Сохранить черновик и вернуться').tap();
  await expect(dialog).toBeHidden();
  const after=await read(page);
  expect(after.journal).toEqual([]);
  expect(after.orders[0].quoteDraftsV1.simple).toEqual([[name,u,count,1000]]);
  expect(after.orders[0].quoteDraftsV1.categories.simple).toEqual([category]);
  expect(after.orders[0].importedSillsV1).toEqual(before.orders[0].importedSillsV1);
  await page.reload();
  expect(await read(page)).toEqual(after);
 });
}
test('Отмена цены возвращает в Расчёт, повторное добавление замера не удваивает КП',async({page})=>{
 const {start,dialog,before,type,unit,price}=await create(page,390);
 await price.fill('1000');
 await page.goBack();
 await expect(start).toBeVisible();
 expect(await read(page)).toEqual(before);
 await start.tap();
 await expect(price).toHaveValue('');
 await type.selectOption('install');await unit.selectOption('шт.');
 await price.fill('1000');
 await unit.selectOption('м²');await expect(price).toHaveValue('');
 await unit.selectOption('шт.');await expect(price).toHaveValue('1000');
 await button(dialog,'Полное КП').tap();
 await button(dialog,'Добавить объём работ').tap();
 await expect(dialog.locator('[data-quote-draft] input[aria-label="Цена, ₽"]')).toHaveCount(1);
 await button(dialog,'Сохранить черновик и вернуться').tap();
 await expect(dialog).toBeHidden();
 const after=await read(page);
 expect(after.orders[0].quoteDraftsV1.simple).toEqual([['Монтаж подоконников','шт.',3,1000]]);
 expect(after.journal).toEqual([]);
});
