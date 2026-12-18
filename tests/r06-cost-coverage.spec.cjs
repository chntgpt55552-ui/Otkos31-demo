const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:740},isMobile:true,hasTouch:true});

const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const tab=(card,name)=>card.getByRole('tab',{name,exact:true}).tap();

async function measuredQuote(page,kind){
 // Supply the customer up front so only an incomplete cost can block this plan.
 await page.addInitScript(otherDecor=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  const orders=[{id:'coverage',name:'Учебный',status:'Просчёт',customer:'Учебный заказчик'}];
  const materialsV1=otherDecor?[{id:'other',name:'Danke · 101 · Белый глянец',unit:'м²',usageNormV1:{role:'sill'}}]:[];
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders,journal:[]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1}));
 },kind==='wrong decor');
 await page.goto('http://127.0.0.1:8080/');
 await button(page,'Замеры').tap();
 await page.locator('[data-orders-open="coverage"]').tap();
 const card=page.locator('#ot-order-card'),dialog=page.locator('dialog[open]').last();
 const field=name=>dialog.getByLabel(name,{exact:true});
 const alone=kind==='sill only',sill=alone||kind==='sill'||kind==='wrong decor';
 await tab(card,'Ход работ');
 await button(card,'Ввести замеры').tap();
 if(kind==='lamination'){
  await field('Откосы').selectOption('laminated');
  await field('Плёнка откосов').selectOption({index:1});
 }
 if(sill){
  await field('Низ окна').selectOption(alone?'sill':'both');
  await field('Марка подоконника').selectOption({label:'Danke'});
  await field('Декор · Danke').selectOption({index:2});
  await field('Длина подоконника, мм').fill('2100');
  await field('Глубина подоконника, мм').fill('300');
 }
 if(alone)await field('Одинаковых подоконников, шт.').fill('2');
 else for(const [name,value] of [['Высота, мм','1500'],['Ширина, мм','2000'],['Глубина откоса, мм','200'],['Одинаковых окон, шт.','2']])
  await field(name).fill(value);
 await button(dialog,'Сохранить замеры').tap();
 await button(card,'Указать цену работ').tap();
 const prices=dialog.locator('[data-quote-draft]').getByLabel('Цена, ₽',{exact:true});
 await expect(prices).toHaveCount(sill&&!alone?2:1);
 await prices.first().fill('1000');
 if(sill)await prices.last().fill('800');
 await button(dialog,'Сохранить черновик и вернуться').tap();
 const before=await read(page);
 expect(before.journal).toEqual([]);
 expect(before.orders[0].quoteDraftsV1.simple.map(row=>row.slice(2))).toEqual(alone?[[4.2,800]]:sill?[[10,1000],[4.2,800]]:[[10,1000]]);
 return {card,before,dialog,progress:card.locator('#oc-progress'),sheet:card.locator('#oc-sheet')};
}

for(const kind of ['lamination','sill','wrong decor','sill only']){
 test('R06 incomplete measured costs block both routes into work — '+kind,async({page})=>{
  const {card,before,dialog,progress,sheet}=await measuredQuote(page,kind);
  const check=button(progress,'Проверить расчёт');
  const name=kind==='lamination'?'Ламинация откосов':'Danke · 102';
  await expect(check).toBeVisible();
  await page.reload();
  await expect(check).toBeVisible();
  await expect(progress).toContainText(name);
  await expect(button(progress,'Передать в работу')).toHaveCount(0);
  await card.locator('#oc-status').tap();
  await expect(button(dialog,'В работе · Заблокировано')).toBeDisabled();
  await button(dialog,'Закрыть').tap();
  await check.tap();
  await expect(sheet.locator('[data-r06-section=materials]')).toHaveAttribute('aria-expanded','true');
  const row=sheet.locator('.r05-entry').filter({has:page.locator('.r06-name',{hasText:name})});
  await expect(row).toHaveCount(1);
  if(kind==='sill only')await expect(sheet.locator('.r05-entry')).toHaveCount(1);
  const rate=row.getByLabel(/^Закупка/);
  await expect(rate).toBeInViewport();
  await expect(rate).toHaveValue('');
  await expect(row.locator('.r06-qty')).toHaveText(kind==='lamination'?'2 м²':'4,2 п.м.');
  await expect(row.locator('.r06-price-unit')).toHaveText('—');
  await expect(row.locator('.r06-amount')).toHaveText('—');
  expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
  await sheet.locator('[data-r06-section=pricing]').tap();
  for(const label of ['Плановая прибыль','Рекомендуемая цена'])
   await expect(sheet.locator('.r06-price-line',{hasText:label}).locator('strong')).toHaveText('—');
  await tab(card,'Обзор');
  await expect(card.locator('#r06-result')).toHaveText('—');
  expect(await read(page)).toEqual(before);
  if(kind!=='lamination')return;

  // A single saved rate resolves the missing line without changing the sale.
  await card.locator('[data-r06-go=materials]').tap();
  if(await row.getAttribute('open')===null)await row.locator('summary').tap();
  await rate.fill('500');
  await button(sheet,'Сохранить черновик').tap();
  await page.reload();
  await expect(row).toHaveCount(1);
  await expect(row.locator('.r06-amount')).toHaveText('1 000 ₽');
  await tab(card,'Ход работ');
  const priced=await read(page);
  expect(priced.journal).toEqual([]);
  expect(priced.orders[0].quoteDraftsV1).toEqual(before.orders[0].quoteDraftsV1);
  page.once('dialog',d=>d.accept());
  await button(progress,'Передать в работу').tap();
  await expect(card.locator('#oc-status')).toHaveText('В работе');
  const {journal}=await read(page);
  expect(journal.filter(t=>t.name===name)).toEqual([expect.objectContaining({kind:'materialPlan',qty:2,unit:'м²',price:500,amount:1000})]);
  expect(journal.every(t=>['accrual','salaryPlan','materialPlan'].includes(t.kind))).toBe(true);
 });
}

test('R06 the same white openings without extra finishes retain a complete plan',async({page})=>{
 const {card,before,progress}=await measuredQuote(page,'white');
 await expect(button(progress,'Передать в работу')).toBeEnabled();
 await tab(card,'Обзор');
 await expect(card.locator('#r06-result')).toHaveText(/\d[\d\s,]* ₽/);
 expect(await read(page)).toEqual(before);
});
