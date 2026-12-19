const {test,expect}=require('@playwright/test');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(root,name)=>root.getByRole('button',{name,exact:true});

async function create(page){
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 page.once('dialog',dialog=>dialog.accept('Учебный замер'));
 await page.locator('#ot-project-fab').tap();
 const start=page.locator('#ot-project-constructor');
 await expect(start).toBeVisible();
 await expect(start.getByLabel('Этап конструктора')).toHaveCount(0);
 await expect(button(start,'Ввести замеры')).toBeInViewport();
 await expect(button(start,'Добавить работы вручную')).toBeInViewport();
 expect(await start.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 expect(await read(page)).toMatchObject({orders:[{name:'Учебный замер',status:'Просчёт'}],journal:[]});
 return start;
}

for(const width of [320,390])test.describe('Quick start '+width,()=>{
 test.use({viewport:{width,height:width===320?640:844},isMobile:true,hasTouch:true});

 test('measurement opens the work price action and keeps one order through reload',async({page},testInfo)=>{
  const start=await create(page);
  await button(start,'Ввести замеры').tap();
  const dialog=page.locator('dialog[open]').last();
  for(const [name,value] of [['Высота, мм','1500'],['Ширина, мм','2000'],['Глубина откоса, мм','200'],['Одинаковых окон, шт.','2']])
   await dialog.getByLabel(name,{exact:true}).fill(value);
  await button(dialog,'Сохранить замеры').tap();
  const progress=page.locator('#oc-progress');
  const compact=testInfo.project.name==='R06';
  const next=compact?page.locator('#r06-first-price'):progress;
  if(compact)await expect(page.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
  const price=button(next,'Указать цену работ');
  await expect(price).toBeInViewport({ratio:0.98});
  await expect(next).toContainText('2 окна · 10 п.м.');
  await expect(start).toHaveCount(0);
  const measured=await read(page);
  expect(measured).toMatchObject({orders:[{windowTypes:[{geometry:{width:2000,height:1500,depth:200},planned:2}],windowAllocations:[{quantity:2}]}],journal:[]});
  await price.tap();
  const line=dialog.locator('[data-quote-draft]').first();
  await expect(line.getByLabel('Количество')).toHaveValue('10');
  await expect(line.getByLabel('Количество')).toHaveAttribute('readonly','');
  await line.getByLabel('Цена, ₽').fill('1000');
  await button(dialog,'Сохранить черновик и вернуться').tap();
  await expect(button(progress,'Указать заказчика')).toBeInViewport({ratio:0.98});
  const priced=await read(page);
  expect(priced).toMatchObject({orders:[{id:measured.orders[0].id,status:'Просчёт',quoteDraftsV1:{simple:[['Белые откосы','п/м',10,1000]]}}],journal:[]});
  await page.reload();
  await expect(button(progress,'Указать заказчика')).toBeVisible();
  expect(await read(page)).toEqual(priced);
 });

 test('manual price without measurements and back from a cancelled measurement',async({page})=>{
  const start=await create(page);
  const before=await read(page);
  await button(start,'Ввести замеры').tap();
  await expect(page.locator('dialog[open]').last()).toBeVisible();
  await page.goBack();
  const progress=page.locator('#oc-progress');
  await expect(button(progress,'Ввести замеры')).toBeVisible();
  expect(await read(page)).toEqual(before);
  await button(progress,'Добавить работы вручную').tap();
  const form=page.getByRole('dialog',{name:'Цена работ'});
  await form.getByLabel('Название').fill('Отделка');
  await form.getByLabel('Количество').fill('2,5');
  await form.getByLabel('Цена, ₽').fill('1000');
  await button(form,'Сохранить черновик и вернуться').tap();
  await expect(button(progress,'Указать заказчика')).toBeVisible();
  const after=await read(page);
  expect(after.journal).toEqual([]);
  expect(after.orders).toHaveLength(1);
  expect(after.orders[0].windowTypes).toBeUndefined();
  expect(after.orders[0].quoteDraftsV1.simple[0]).toEqual(['Отделка',expect.any(String),2.5,1000]);
 });

 test('manual shortcut works and the full constructor remains in order management',async({page})=>{
  const start=await create(page);
  const before=await read(page);
  await button(start,'Добавить работы вручную').tap();
  await expect(page.getByRole('dialog',{name:'Цена работ'})).toBeVisible();
  await page.goBack();
  await expect(page.locator('#oc-progress')).toBeVisible();
  await page.locator('#oc-console [data-view=overview]').tap();
  if(await page.locator('#r06-pass').isVisible())await page.locator('#r06-pass > summary').tap();
  await page.locator('#oc-management > summary').tap();
  await page.locator('#oc-constructor').tap();
  await expect(start.getByLabel('Этап конструктора').locator('option')).toHaveCount(7);
  expect(await read(page)).toEqual(before);
 });
});
