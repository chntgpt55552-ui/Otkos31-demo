const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({hasTouch:true,isMobile:true});
async function open(page,width,custom=()=>{}){
 await page.setViewportSize({width,height:width===320?568:844});
 const db=structuredClone(fixture);
 custom(db.orders[0]);
 await page.addInitScript(db=>localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db)),db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return page.locator('#ot-order-card');
}
async function constructor(card){
 await card.locator('#oc-management > summary').tap();
 await card.locator('#oc-constructor').tap();
 return card.locator('#ot-project-constructor');
}
for(const width of [320,390])test('R04 measurement register and fee-inclusive constructor at '+width+'px',async({page})=>{
 const card=await open(page,width),before=await read(page);
 await expect(card.locator('#oc-plan-link b')).toHaveText('1 352,50 ₽');
 await chooseCardView(page,'measure','tap');
 await expect(card.getByRole('heading',{name:'Ведомость замеров'})).toBeVisible();
 await expect(card.locator('.mg-list button')).toHaveCount(3);
 const catalog=card.locator('[data-pass-group=windowTypes]');
 await expect(catalog.locator('summary')).toHaveText('Каталог типов проекта');
 await catalog.locator('summary').tap();
 await expect(catalog.locator('small')).toContainText('распределения окон');
 await expect(catalog.getByRole('button',{name:'+ Тип окна'})).toBeVisible();
 await card.locator('[data-view=overview]').tap();
 const panel=await constructor(card),step=panel.getByLabel('Этап конструктора');
 for(const stage of ['object','cost','review']){
  await step.selectOption(stage);
  await expect(step).toHaveValue(stage);
  expect(await panel.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
  if(stage!=='review'){
   const button=panel.locator('[data-constructor-route=plan]');
   await expect(button.locator('.amount')).toHaveText('1 352,5 ₽');
   await expect(button.locator('.constructor-cost-basis')).toHaveText('Без комиссий 1 100 ₽ · комиссия 252,5 ₽');
  }
 }
 const totals=panel.locator('dl').first();
 for(const [label,amount] of [['Без комиссий','1 100 ₽'],['Комиссия','252,5 ₽'],['Себестоимость с комиссиями','1 352,5 ₽'],['Прогноз прибыли','1 172,5 ₽']]){
  await expect(totals.locator('div').filter({has:page.getByText(label,{exact:true})}).locator('dd')).toHaveText(amount);
 }
 await panel.getByRole('button',{name:'Вернуться к заказу'}).tap();
 expect(await read(page)).toEqual(before);
});

test('Constructor keeps the base cost without inferring fees when no quote is available',async({page})=>{
 const card=await open(page,320,o=>{delete o.quoteVersionsV1;delete o.quoteDraftsV1;});
 const before=await read(page);
 const panel=await constructor(card),cost=panel.locator('[data-constructor-route=plan]');
 await expect(cost.locator('.amount')).toHaveText('1 100 ₽');
 await expect(cost.locator('.constructor-cost-basis')).toHaveText('Без комиссий');
 await panel.getByLabel('Этап конструктора').selectOption('review');
 await expect(panel.getByText('Себестоимость с комиссиями')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
