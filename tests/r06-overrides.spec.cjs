const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');

async function measured(page){
 const db=structuredClone(fixture);
 delete db.orders[0].importedCostsV1;
 delete db.orders[0].importedTermsV1;
 await page.setViewportSize({width:320,height:780});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await chooseCardView(page,'calculator');
 const sheet=page.locator('#oc-sheet');
 const open=async name=>{
  const tab=sheet.locator('[data-r06-section=materials]');
  if(await tab.getAttribute('aria-expanded')!=='true')await tab.click();
  const row=sheet.locator('.r05-entry').filter({has:page.locator('.r06-name',{hasText:name})});
  if(await row.getAttribute('open')===null)await row.locator('summary').click();
  return {row,qty:row.getByLabel(/^В плане/),price:row.getByLabel(/^Закупка/)};
 };
 const save=async()=>{
  await sheet.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
  await page.reload();
 };
 const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 return {open,save,snapshot};
}

test('Смена товара и единицы исключает прежние количество и цену даже при повторном редактировании',async({page})=>{
 const {open,save,snapshot}=await measured(page);
 const foam=await open('Пена SOUDAL');
 await foam.qty.fill('4');await foam.price.fill('555');
 await save();
 const before=await snapshot();
 await page.evaluate(()=>{
  const d=window.otDirectoryAPI.read();
  d.materialsV1=[{id:'alt',name:'Пена коробками',unit:'коробка',usageNormV1:{role:'foam',value:30}}];
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(d));
  const db=window.otDatabaseSnapshot(),account=window.otAccountRegistry.options()[0].id;
  const t={id:'p',kind:'purchase',qty:2,unit:'коробка',price:4000,amount:8000,paid:true,
   done:true,account,date:new Date().toLocaleDateString('sv-SE'),location:'Основной склад',counterparty:'Тест'};
  db.journal.push({...t,...window.otMaterialCore.bind(t,'alt',null)});
  window.otStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
 });
 await page.reload();
 const box=await open('Пена коробками');
 await expect(box.qty).toHaveValue('1');
 await expect(box.price).toHaveValue('4000');
 await expect(box.row).toContainText('Прежняя поправка не применена');
 await expect(box.row.locator('.r06-deficit')).toBeHidden();
 const interim=await snapshot();
 expect(interim.orders).toEqual(before.orders);
 await box.row.getByRole('button',{name:'Убрать прежнюю поправку'}).click();
 await expect(box.qty).toHaveValue('1');
 await expect(box.price).toHaveValue('4000');
 await box.row.getByRole('button',{name:'Отменить возврат'}).click();
 await expect(box.row.locator('.r05-heading')).toContainText('Сверьте поправку');
 await box.qty.fill('2');
 await expect(box.row.getByRole('button',{name:'Убрать прежнюю поправку'})).toHaveCount(0);
 await save();
 await open('Пена коробками');
 await expect(box.qty).toHaveValue('2');
 await expect(box.price).toHaveValue('4000');
 await expect(box.row).not.toContainText('Прежняя поправка');
 const final=await snapshot();
 expect(final.orders[0].normCostOverridesV1.changes).toEqual({'material:foam':{qty:2}});
 expect(final.journal).toEqual(interim.journal);
});

test('Подоконник и ламинация с нулевым расходом остаются доступны для возврата по норме',async({page})=>{
 const {open,save,snapshot}=await measured(page);
 const before=await snapshot();
 const rows=['Подоконник Учебная основа','Ламинация откосов'];
 for(const name of rows){
  const {qty,price}=await open(name);
  await expect(price).toHaveValue('');
  await qty.fill('0');
 }
 await save();
 const zero=await snapshot();
 expect(Object.values(zero.orders[0].normCostOverridesV1.changes)).toEqual([{qty:0},{qty:0}]);
 for(const name of rows){
  const {qty,price,row}=await open(name);
  await expect(qty).toHaveValue('0');
  await expect(row).toContainText('Исключено из плана');
  await row.getByRole('button',{name:'Вернуть количество по норме'}).click();
  await expect(qty).toHaveValue(name===rows[0]?'2,5':'1,21');
  await expect(price).toHaveValue('');
  await expect(row).toContainText('Нужна цена');
 }
 await save();
 const final=await snapshot();
 expect(final.orders[0].normCostOverridesV1.changes).toEqual({});
 delete final.orders[0].normCostOverridesV1;
 expect(final).toEqual(before);
});
