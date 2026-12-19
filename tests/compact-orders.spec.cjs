const {test,expect}=require('@playwright/test');

const key='otkos31_orders_alzex_one_journal_v1';
const date='2026-03-07';
const longName='Корпус '+'Сверхдлинноеназвание'.repeat(7)+' Северное крыло';
const order=(id,name,extra={})=>({id,name,status:'В работе',date,parent:null,...extra});
const data={
 schemaVersion:1,devProjectsV1:true,
 orders:[
  order('main','Учебный проект',{counterparty:'Горизонт',installer:'Бригада А',category:'Балкон'}),
  order('child',longName,{parent:'main'}),
  order('empty','Учебный объект без начислений'),
  order('old','Учебный объект в феврале',{date:'2026-02-08'}),
  order('quote','Учебный черновик',{status:'Просчёт'}),
  order('archive','Учебный архив',{archived:true}),
 ],
 journal:[
  {id:'work',orderId:'main',kind:'accrual',name:'Откосы',amount:1200,qty:2,unit:'п.м.',done:false,date},
  {id:'paid',orderId:'main',kind:'payment',name:'Аванс',amount:450,paid:true,done:true,account:'Наличные',date},
  {id:'draft',orderId:'main',kind:'payment',name:'План',amount:80,paid:false,done:false,account:'Наличные',date},
  {id:'cost',orderId:'main',kind:'expense',name:'Доставка',amount:1600.25,liabilityConfirmed:true,paid:false,done:false,date},
  {id:'old-advance',orderId:'archive',kind:'payment',name:'Аванс',amount:30,paid:true,done:true,account:'Наличные',date},
  {id:'quote-advance',orderId:'quote',kind:'payment',name:'Аванс',amount:25,paid:true,done:true,account:'Наличные',date},
 ]
};

const snapshot=page=>page.evaluate(key=>({
 database:window.otDatabaseSnapshot(),stored:localStorage.getItem(key)
}),key);
const row=(page,id)=>page.locator('[data-orders-open="'+id+'"]');
const count=(page,n)=>expect(page.locator('#ot-orders-counter')).toHaveText(String(n));
async function openOrders(page){
 await page.addInitScript(({key,data})=>{
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(data));
 },{key,data});
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('#orders-screen')).toBeVisible();
}
async function checkTotals(page,n,cash){
 await count(page,n);
 const totals=page.locator('#orders-tree .ot-unified-totals');
 await totals.locator('summary').click();
 await expect(totals.locator('.az-orders-grand-title small')).toContainText(new RegExp('^'+n+'(?![0-9])'));
 await expect(totals.locator('.az-orders-grand-row').filter({hasText:'Поступления'}).locator('strong')).toHaveText(cash+' ₽');
 await totals.locator('summary').click();
}
async function fits(page){
 const overflow=await page.evaluate(()=>Math.max(document.documentElement.scrollWidth-innerWidth,
  ...Array.from(document.querySelectorAll('#orders-screen, #orders-tree, .az-project-head, #ot-v62-summary'),
   el=>el.scrollWidth-el.clientWidth)));
 expect(overflow).toBeLessThanOrEqual(1);
}

for(const width of [320,360,390,430,1024]){
 test.describe('Compact orders '+width+'px',()=>{
  test.use({viewport:{width,height:800},isMobile:width<=430,hasTouch:width<=430});
  test.beforeEach(async({page})=>openOrders(page));

  test('shows the list, signed forecast and real payments before scrolling',async({page})=>{
   const before=await snapshot(page);
   const list=page.locator('#orders-screen');
   const main=row(page,'main'),child=row(page,'child');
   const search=list.locator('#ot-orders-query'),clear=list.locator('#ot-clear-query');
   const launch=list.locator('#ot-orders-import');
   const metric=label=>list.locator('#ot-v62-summary .ot-v62-box').filter({hasText:label}).locator('strong');
   await expect(search).toHaveAttribute('type','search');
   await expect(clear).toBeHidden();
   for(const node of [launch,search,main,list.locator('#ot-status-summary'),list.locator('#ot-filter-caption')]){
    await expect(node).toBeInViewport({ratio:1});
   }
   expect((await main.boundingBox()).y).toBeLessThan(455);
   const fab=list.locator('#ot-project-fab');
   const nav=page.locator('#ot-module-nav');
   const rect=await fab.boundingBox();
   expect(rect.width).toBe(56);
   expect(rect.y).toBeGreaterThanOrEqual((await nav.boundingBox()).y);
   expect(await fab.evaluate(el=>{
    const b=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
   })).toBe(true);
   for(const link of await nav.locator('button:visible').all()){
    const b=await link.boundingBox();
    expect(b.x+b.width).toBeLessThanOrEqual(rect.x);
   }
   await count(page,4);
   await expect(row(page,'archive')).toHaveCount(0);
   await expect(row(page,'quote')).toHaveCount(0);
   await expect(main).toContainText(/Начислено\s*1\s200 ₽/);
   await expect(main).toContainText(/Получено\s*450 ₽/);
   await expect(row(page,'empty')).toBeVisible();
   await expect(row(page,'empty')).not.toContainText(/Цена|Начислено|Получено/);
   await expect(metric('Мне должны')).toHaveText('750 ₽');
   await expect(metric('Я должен')).toHaveText('1 600,25 ₽');
   const forecast=metric('Прогноз');
   await expect(forecast).toHaveText('-400,25 ₽');
   await expect(forecast).toBeVisible();
   const [red,green]=await forecast.evaluate(el=>getComputedStyle(el).color.match(/\d+/g).map(Number));
   expect(red).toBeGreaterThan(green);
   await fits(page);
   await launch.click();
   const dialog=page.getByRole('dialog',{name:'Импорт заказов из чата'});
   await expect(dialog).toBeVisible();
   await dialog.getByRole('button',{name:'Закрыть'}).click();
   await expect(dialog).toHaveCount(0);

   await search.fill('СЕВЕРНОЕ КРЫЛО');
   await expect(clear).toBeVisible();
   // The parent remains as context. Only one order matched the search.
   await count(page,1);
   await expect(main).toBeVisible();
   await expect(child).toContainText(longName);
   await expect(row(page,'empty')).toHaveCount(0);
   await expect(metric('Мне должны')).toHaveText('750 ₽');
   await fits(page);
   await child.click();
   await expect(page.locator('#oc-title')).toHaveText(longName);
   await page.locator('#oc-back').click();
   await expect(search).toHaveValue('СЕВЕРНОЕ КРЫЛО');
   await count(page,1);
   await clear.click();
   await expect(search).toHaveValue('');
   await expect(search).toBeFocused();
   await expect(clear).toBeHidden();
   await count(page,4);
   const expand=list.locator('[data-orders-kids="main"]');
   await expand.click();
   await expect(child).toHaveCount(0);
   await expand.click();
   await expect(child).toBeVisible();
   await list.locator('[data-orders-finance="main"]').click();
   await expect(page.locator('#az-app.az-on')).toBeVisible();
   await page.locator('#az-back').click();
   await expect(main).toBeVisible();
   await expect(forecast).toHaveText('-400,25 ₽');
   expect(await snapshot(page)).toEqual(before);
  });

  test('keeps date, status and search independent of additional filters',async({page})=>{
   const before=await snapshot(page);
   const screen=page.locator('#orders-screen');
   const field=id=>screen.locator('#ot-orders-'+id);
   const status=screen.locator('#ot-status-summary'),chips=screen.locator('#ot-status-chips');
   const filters=screen.locator('#ot-filter-caption'),archive=screen.locator('#ot-archive-filter');
   const period=screen.locator('[data-ot-datebar]');
   await expect(status).toHaveAccessibleName('Все статусы · выбрано В работе');
   await expect(screen.locator('[data-quick-status="В работе"]')).toHaveAttribute('aria-pressed','true');
   await status.click();
   await chips.locator('[data-value=all]').click();
   await expect(field('status')).toHaveValue('all');
   await count(page,5);
   await period.locator('[data-date-open]').click();
   await period.locator('[data-date-mode=custom]').click();
   await period.locator('[data-date-start]').fill(date);
   await period.locator('[data-date-end]').fill(date);
   await period.locator('[data-date-apply]').click();
   await count(page,4);
   await field('query').fill('Учебный');
   await count(page,3);
   await filters.click();
   const criteria=[field('execution'),field('payment'),field('party'),field('worker'),field('category'),archive];
   for(const control of criteria)await expect(control).toBeVisible();
   await archive.selectOption('archived');
   await count(page,1);
   await expect(row(page,'archive')).toBeVisible();
   await archive.selectOption('all');
   await count(page,4);
   await field('payment').selectOption('unpaid');
   await count(page,1);
   await field('execution').selectOption('pending');
   for(const [id,value] of [['party','Горизонт'],['worker','Бригада А'],['category','Балкон']]){
    await field(id).fill(value);
    await field(id).blur();
   }
   await expect(row(page,'main')).toBeVisible();
   await fits(page);
   await status.click();
   await expect(chips).toBeVisible();
   await expect(field('payment')).toBeHidden();
   await expect(field('query')).toBeVisible();
   await expect(chips.locator('[data-value=all]')).toHaveAttribute('aria-pressed','true');
   await filters.click();
   await expect(chips).toBeHidden();
   await expect(field('payment')).toBeVisible();
   const values=()=>Promise.all(criteria.map(control=>control.inputValue()));
   expect(await values()).toEqual(['pending','unpaid','Горизонт','Бригада А','Балкон','all']);
   await count(page,1);
   await screen.locator('#ot-clear-filters').click();
   expect(await values()).toEqual(['all','all','','','','active']);
   await expect(screen.locator('#ot-clear-filters')).toBeDisabled();
   await expect(field('status')).toHaveValue('all');
   await expect(period.locator('[data-date-open]')).toContainText('07.03.2026');
   await expect(field('query')).toHaveValue('Учебный');
   await count(page,3);
   await screen.locator('#ot-filters-done').click();
   await expect(filters).toBeFocused();
   await expect(field('execution')).toBeHidden();
   await expect(row(page,'old')).toHaveCount(0);
   await expect(row(page,'quote')).toBeVisible();
   await field('query').fill('Нет такого заказа');
   await count(page,0);
   await expect(screen.locator('[data-orders-open]')).toHaveCount(0);
   await screen.locator('#ot-clear-query').click();
   await count(page,4);
   await expect(row(page,'archive')).toHaveCount(0);
   await fits(page);
   expect(await snapshot(page)).toEqual(before);
  });
 });
}

test('expanded order totals include only direct matches in the selected status and archive',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 await openOrders(page);
 const before=await snapshot(page);
 const selectStatus=async id=>{
  await page.locator('#ot-status-summary').click();
  await page.locator('#ot-status-chips [data-value="'+id+'"]').click();
 };
 await checkTotals(page,4,450);
 await page.locator('#ot-orders-query').fill('Северное крыло');
 await checkTotals(page,1,0);
 await expect(row(page,'main')).toBeVisible();
 await page.locator('#ot-clear-query').click();
 await selectStatus('Просчёт');
 await checkTotals(page,1,25);
 await expect(row(page,'quote')).toBeVisible();
 await expect(row(page,'quote')).toContainText('Получено 25 ₽');
 await expect(row(page,'quote')).not.toContainText(/Цена|Начислено/);
 await expect(row(page,'main')).toHaveCount(0);
 await selectStatus('all');
 await checkTotals(page,5,475);
 await page.locator('#ot-filter-caption').click();
 const archive=page.locator('#ot-archive-filter');
 await archive.selectOption('archived');
 await checkTotals(page,1,30);
 await expect(row(page,'archive')).toBeVisible();
 await archive.selectOption('all');
 await checkTotals(page,6,505);
 await fits(page);
 expect(await snapshot(page)).toEqual(before);
});

test('grouped lists show each matching order once and restore the project tree',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 await openOrders(page);
 const before=await snapshot(page);
 const views=page.locator('#ot-orders-view');
 const search=page.locator('#ot-orders-query');
 const visibleIds=()=>page.locator('#orders-tree [data-orders-open]').evaluateAll(nodes=>
  nodes.map(node=>node.dataset.ordersOpen).sort());
 await page.locator('#ot-filter-caption').click();
 await expect(views).toBeVisible();
 for(const mode of ['categories','counterparties','installers','date','status']){
  await views.selectOption(mode);
  await expect(page.locator('#orders-tree .ot-view-group').first()).toBeVisible();
  await count(page,4);
  expect(await visibleIds(),mode).toEqual(['child','empty','main','old']);
  await fits(page);
  await search.fill('Северное крыло');
  await count(page,1);
  expect(await visibleIds(),mode).toEqual(['child']);
  await page.locator('#ot-clear-query').click();
  await expect(views).toHaveValue(mode);
 }
 await page.locator('#ot-clear-filters').click();
 await expect(views).toHaveValue('projects');
 await expect(page.locator('#orders-tree .ot-view-group')).toHaveCount(0);
 await page.locator('#ot-filters-done').click();
 await expect(page.locator('[data-orders-kids="main"]')).toBeVisible();
 expect(await visibleIds()).toEqual(['child','empty','main','old']);
 expect(await snapshot(page)).toEqual(before);
});
