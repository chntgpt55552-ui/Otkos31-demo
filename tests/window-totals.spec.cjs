const {test, expect} = require('@playwright/test');

const key = 'otkos31_orders_alzex_one_journal_v1';
const order = {id:'root', parent:null, name:'Учебный замер', status:'В работе'};
const geometry = {
 mode:'simple', geometry:'rectangle', height:1500, width:1200, depth:200,
 parts:['Левая','Правая','Верхняя'].map((side,i)=>({side,length:i===2?1200:1500,depth:200})),
};
const snapshot = page => page.evaluate(k=>({db:window.otDatabaseSnapshot(), stored:localStorage.getItem(k)}),key);

async function open(page, orders, id='root', schemaVersion=1){
 const db={schemaVersion,devProjectsV1:true,orders,journal:[
  {id:'payment',orderId:'root',kind:'payment',name:'Аванс',amount:100,paid:true,done:true,account:'Наличные',date:'2026-01-03'}
 ]};
 await page.addInitScript(([k,initial])=>{
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(initial));
 },[key,db]);
 await page.goto('http://127.0.0.1:8080/');
 const entry=page.locator('[data-orders-open="'+id+'"]');
 if(id!=='root'&&!await entry.isVisible())await page.locator('[data-orders-kids="root"]').click();
 await entry.click();
 return page.getByRole('dialog',{name:'Окна и размеры',exact:true});
}

async function cancel(page,editor,before,dirty=false){
 await editor.getByRole('button',{name:'Отмена',exact:true}).click();
 if(dirty)await editor.getByRole('alertdialog').getByText('Выйти без сохранения').click();
 await expect(editor).toHaveCount(0);
 await expect(page.locator('#oc-volume')).toBeFocused();
 expect(await snapshot(page)).toEqual(before);
}

test.describe('Measurement totals and editor actions',()=>{
 test.use({viewport:{width:320,height:680},isMobile:true,hasTouch:true});

 test('three identical windows keep their allocation through preview, edit and cancellation',async({page})=>{
  const editor=await open(page,[order]);
  const baseline=await snapshot(page);
  const height=editor.getByLabel('Высота, мм',{exact:true});
  await page.locator('#oc-add-window').click();
  await height.fill('1500');
  await editor.getByLabel('Ширина, мм',{exact:true}).fill('1200');
  await editor.getByLabel('Глубина откоса, мм',{exact:true}).fill('200');
  await editor.getByLabel('Одинаковых окон, шт.',{exact:true}).fill('3');
  await expect(editor.getByRole('status')).toContainText('12,6 п.м.');
  await editor.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator('#oc-add-window')).toBeFocused();
  const saved=await snapshot(page);
  expect(saved.db.orders[0].windowTypes).toHaveLength(1);
  expect(saved.db.orders[0].windowAllocations).toEqual([
   {projectId:'root',typeId:saved.db.orders[0].windowTypes[0].id,quantity:3}
  ]);
  expect(saved.db.journal).toEqual(baseline.db.journal);
  const volume=page.locator('#oc-volume');
  await expect(volume).toContainText('3 окна · 12,6 п.м.');
  await volume.click();
  const total=editor.getByRole('status');
  await expect(total).toContainText('Окон 3 · Деталей 9 · 12,6 п.м. · 2,52 м²');
  if(!await height.isVisible())await editor.locator('summary').filter({hasText:'Окно 1'}).first().click();
  await height.fill('1600');
  await expect(total).toContainText('Окон 3 · Деталей 9 · 13,2 п.м. · 2,64 м²');
  const sides=editor.getByText('Размеры по сторонам и стыки',{exact:true});
  const first=editor.getByLabel('Длина детали, мм',{exact:true}).first();
  await expect(first).toBeHidden();
  await sides.click();
  await expect(first).toHaveValue('1600');
  await first.fill('1700');
  await expect(total).toContainText('13,5 п.м. · 2,7 м²');
  await first.blur();
  await expect(first).toBeVisible();
  expect(await snapshot(page)).toEqual(saved);
  await cancel(page,editor,saved,true);
  await expect(volume).toContainText('3 окна · 12,6 п.м.');
 });

 test('long window editor keeps save and cancel in view and directs focus to a new type',async({page})=>{
  const editor=await open(page,[{...order,windowTypes:[{id:'one',name:'Окно 1',count:1,...geometry}]}]);
  const before=await snapshot(page);
  await page.locator('#oc-volume').click();
  const actions=async()=>{
   for(const name of ['Сохранить замеры','Отмена']){
    const btn=editor.getByRole('button',{name,exact:true});
    await expect(btn).toBeInViewport({ratio:1});
    expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(48);
   }
   expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  };
  await actions();
  await editor.getByRole('button',{name:'+ Добавить тип окна',exact:true}).click();
  const added=editor.locator('details[open]').filter({has:page.locator(':scope > summary').filter({hasText:'Окно 2'})});
  await expect(added).toHaveCount(1);
  await expect.poll(()=>added.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  await expect(added.locator(':scope > summary')).toBeInViewport();
  await actions();
  await cancel(page,editor,before,true);
 });
});

test.describe('Allocated catalogue quantities',()=>{
 test.use({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
 test('a floor with only inherited windows opens measurements without making a local copy',async({page})=>{
  const editor=await open(page,[
   {...order,windowTypes:[{id:'type',name:'Тип А',planned:4,revision:1,geometry:{
    mode:'advanced',geometry:'rectangle',parts:[{side:'Верхняя',length:1200,depth:200}]
   }}],windowAllocations:[{typeId:'type',projectId:'floor',quantity:2}]},
   {...order,id:'floor',parent:'root',name:'Учебный этаж'}
  ],'floor');
  const before=await snapshot(page);
  const volume=page.locator('#oc-volume');
  await expect(volume).toContainText('2 окна · 2,4 п.м.');
  await volume.click();
  await expect(editor.getByRole('status')).toContainText('Окон 2 · Деталей 2 · 2,4 п.м. · 0,48 м²');
  await expect(editor.getByText('Из родительского проекта',{exact:true})).toBeVisible();
  await expect(editor.getByText(/Тип А/)).toBeVisible();
  await expect(editor.getByLabel('Название типа',{exact:true})).toHaveCount(0);
  await expect(editor.getByRole('button',{name:'+ Добавить тип окна',exact:true})).toBeVisible();
  await cancel(page,editor,before);
 });

 // Nine planned, two assigned here and three assigned to a floor (one with a variant).
 // The floor also has an individual 900 × 100 mm part.
 for(const [id,card,total] of [
  ['root','2 окна · 8,4 п.м.','Окон 2 · Деталей 6 · 8,4 п.м. · 1,68 м²'],
  ['floor','4 окна · 13,5 п.м.','Окон 4 · Деталей 10 · 13,5 п.м. · 2,61 м²'],
 ])test('only assigned quantities and own rows count in '+id,async({page})=>{
  const editor=await open(page,[
   {...order,windowTypes:[{id:'template',name:'Тип А',planned:9,revision:1,geometry}],
    windowAllocations:[
     {projectId:'root',typeId:'template',quantity:2},
     {projectId:'floor',typeId:'template',quantity:3,variantsV1:[
      {id:'f',name:'С профилем',quantity:1,cutPlanningV1:{useProfile:true}}
     ]},
    ]},
   {...order,id:'floor',parent:'root',name:'Учебный этаж',windowTypes:[
    {id:'individual',name:'Отдельный замер',mode:'advanced',geometry:'rectangle',count:1,
     parts:[{side:'Верхняя',length:900,depth:100}]}
   ]}
  ],id,5);
  const before=await snapshot(page);
  const volume=page.locator('#oc-volume');
  await expect(volume).toContainText(card);
  await volume.click();
  await expect(editor.getByRole('status')).toContainText(total);
  await cancel(page,editor,before);
 });
});

test('individual parts carry no invented opening count',async({page})=>{
 const editor=await open(page,[{...order,windowTypes:[
  {id:'row',name:'Верхние планки',measurementKind:'parts',openingCount:null,count:3,
   mode:'advanced',geometry:'rectangle',parts:[{side:'Верхняя',length:900,depth:200}]},
  {id:'one',name:'Окно 1',count:1,...geometry}
 ]}]);
 const before=await snapshot(page);
 await page.locator('#oc-volume').click();
 await expect(editor.getByRole('status')).toContainText('Проёмов 1 + детали · Деталей 6 · 6,9 п.м. · 1,38 м²');
 await editor.locator('summary').filter({hasText:'Верхние планки'}).click();
 await expect(editor.getByLabel('Количество, шт.',{exact:true})).toHaveValue('3');
 await cancel(page,editor,before);
});
