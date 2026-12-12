const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const key='otkos31_orders_alzex_one_journal_v1';
const home='http://127.0.0.1:8080/';
const db=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('button',{name:'Открыть КП №4',exact:true}).click();
 return page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
}
for(const width of [320,390,430]){
 test('CALC UI R04: independent commercial draft on '+width+'px',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height:800});
  await page.addInitScript(([k,initial])=>{
   if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(initial));
  },[key,fixture]);
  await page.goto(home);
  let dialog=await open(page);
  const readMetric=(name,value)=>expect(dialog.locator('[data-quote-plan-metric="'+name+'"]')).toContainText(value);
  await readMetric('quote',/2\s525,00/);
  await readMetric('linear','16,50');
  await readMetric('measured','14,50');
  await readMetric('cost',/1\s100,00/);
  await readMetric('fee','252,50');
  await readMetric('profit',/1\s172,50/);
  await readMetric('margin','46.44');
  const before=await db(page);
  const row=()=>dialog.locator('[data-quote-draft] > details').filter({has:page.locator('summary').filter({hasText:'Белые откосы'})});
  await row().locator('summary').click();
  await row().getByLabel('Количество',{exact:true}).fill('11,25');
  await readMetric('quote',/2\s625,00/);
  await readMetric('linear','17,50');
  await readMetric('measured','14,50');
  await readMetric('cost',/1\s100,00/);
  await readMetric('fee','262,50');
  await readMetric('profit',/1\s262,50/);
  await readMetric('margin','48.10');
  expect(await db(page)).toEqual(before);
  await row().getByLabel('Количество',{exact:true}).fill('не число');
  await expect(dialog.locator('[data-quote-state]')).toContainText('Проверьте черновик');
  await expect(dialog.locator('[data-quote-plan-metric]')).toHaveCount(0);
  await row().getByLabel('Количество',{exact:true}).fill('11.25');
  await readMetric('quote',/2\s625,00/);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await row().getByLabel('Количество',{exact:true}).evaluate(el=>{
   const field=el.getBoundingClientRect(), body=el.closest('.ot-planning-body').getBoundingClientRect();
   return field.width>0&&field.height>=48&&field.left>=body.left&&field.right<=body.right+1;
  })).toBe(true);
  await page.goBack();
  await page.goto(home);
  dialog=await open(page);
  await readMetric('quote',/2\s525,00/);
  await row().locator('summary').click();
  await row().getByLabel('Количество',{exact:true}).fill('11,25');
  await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
  await page.goto(home);
  dialog=await open(page);
  await readMetric('quote',/2\s625,00/);
  await readMetric('measured','14,50');
  const after=await db(page);
  expect(after.journal).toEqual(before.journal);
  for(const field of ['windowTypes','importedSillsV1','importedCostsV1','quoteVersionsV1']){
   expect(after.orders[0][field]).toEqual(before.orders[0][field]);
  }
  expect(after.orders[0].quoteDraftsV1.simple[0][2]).toBe(11.25);
  expect(errors).toEqual([]);
 });
}
