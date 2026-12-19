const {test,expect}=require('@playwright/test');
const dbKey='otkos31_orders_alzex_one_journal_v1',dirKey='otkos31_tx_directories_v1';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
const catalog=p=>p.evaluate(()=>window.otMaterialCore.read().items);
const button=(root,name)=>root.getByRole('button',{name,exact:true});
test.use({viewport:{width:320,height:740},isMobile:true,hasTouch:true});

async function start(page,seed={}){
 await page.addInitScript(({dbKey,dirKey,seed})=>{
  if(localStorage.getItem(dbKey)!==null)return;
  localStorage.setItem(dbKey,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:seed.orders??[],journal:seed.journal??[]}));
  if(seed.dir)localStorage.setItem(dirKey,JSON.stringify(seed.dir));
 },{dbKey,dirKey,seed});
 await page.goto('http://127.0.0.1:8080/');
}
async function measure(page){
 await start(page);
 page.once('dialog',d=>d.accept('Учебный замер'));
 await page.locator('#ot-project-fab').tap();
 await button(page,'Ввести замеры').tap();
 const dialog=page.locator('dialog[open]').last();
 for(const [name,value] of [['Высота, мм','1500'],['Ширина, мм','2000'],['Глубина откоса, мм','200'],['Одинаковых окон, шт.','2']])
  await dialog.getByLabel(name,{exact:true}).fill(value);
 await button(page,'Сохранить замеры').tap();
 await button(page,'Указать цену работ').tap();
 await page.locator('[data-quote-draft]').first().getByLabel('Цена, ₽',{exact:true}).fill('1000');
 await button(page,'Сохранить черновик и вернуться').tap();
 await button(page,'Указать заказчика').tap();
 page.once('dialog',d=>d.accept('Учебный заказчик'));
 await button(page,'+ Создать').tap();
}
const link=p=>p.locator('[data-stock-link]:visible').first();
const picker=p=>p.getByRole('dialog',{name:'Связь со складом'});
test('Из замера в справочник и заявку без изменения заказа или фиктивного прихода',async({page})=>{
 await measure(page);
 const before=await read(page),items=await catalog(page);
 await expect(page.locator('#oc-progress')).toContainText('Без связи со складом · 6');
 await button(page,'Проверить материалы').tap();
 await expect(page.locator('.r05-heading:visible .r06-deficit')).toHaveText(Array(6).fill('Нет связи со складом'));
 await link(page).tap();
 const dlg=picker(page);
 await expect(dlg.getByRole('checkbox')).toHaveCount(6);
 expect(await dlg.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await button(dlg,'Отмена').tap();
 expect(await read(page)).toEqual(before);expect(await catalog(page)).toEqual(items);
 await link(page).tap();
 await button(dlg,'Добавить в справочник').tap();
 await expect(dlg).toBeHidden();
 await expect(page.locator('.r05-heading:visible .r06-deficit')).toHaveCount(6);
 await expect(page.locator('.r05-heading:visible .r06-deficit').first()).toContainText('Дефицит');
 await expect(link(page)).toHaveCount(0);
 const updated=await catalog(page);
 expect(updated.slice(0,items.length)).toEqual(items);
 expect(updated).toHaveLength(items.length+6);
 expect(await read(page)).toEqual(before);
 await button(page,'Закупка по дефициту').tap();
 await expect(page.locator('dialog[open] .r05-request-line')).toHaveCount(6);
 const supply=page.getByRole('dialog',{name:'Закупка по дефициту'});
 page.once('dialog',d=>d.accept('Учебный поставщик'));
 await button(supply,'+ Поставщик').tap();
 await button(page.locator('dialog[open]').last(),'Сохранить').tap();
 await expect(supply.getByLabel('Поставщик',{exact:true})).toHaveValue('Учебный поставщик');
 expect(await read(page)).toEqual(before);
 await page.reload();
 expect(await catalog(page)).toEqual(updated);expect(await read(page)).toEqual(before);
});

test('Черновик и параллельное изменение справочника защищены',async({page})=>{
 await measure(page);
 await button(page,'Проверить материалы').tap();
 const price=page.locator('.r05-entry:visible').first();
 await price.locator('summary').tap();
 const field=price.getByLabel(/Закупка,/);
 const prev=await field.inputValue();
 await field.fill('727');
 await expect(link(page)).toBeDisabled();
 await field.fill(prev);
 await link(page).tap();
 const before=await read(page),items=await catalog(page);
 await page.evaluate(key=>{const d=window.otDirectoryAPI.read();d.other='keep';localStorage.setItem(key,JSON.stringify(d));},dirKey);
 await button(picker(page),'Добавить в справочник').tap();
 await expect(picker(page).getByRole('alert')).toContainText('изменил');
 expect(await catalog(page)).toEqual(items);expect(await read(page)).toEqual(before);
 expect(await page.evaluate(()=>window.otDirectoryAPI.read().other)).toBe('keep');
});

test('Частичный и полный приход сразу обновляют заявку и остаток без сброса поиска',async({page})=>{
 const material={id:'foam',name:'Пена',unit:'баллон'};
 const purchase={id:'p',kind:'purchase',orderId:null,qty:3,unit:'баллон',price:160,amount:480,done:false,
  materialId:'foam',name:'Пена',paid:false,stockReceived:false,account:'Наличные',location:'Основной склад',
  counterparty:'Учебный поставщик',date:'2026-01-03'};
 await start(page,{dir:{counterparty:['Учебный поставщик'],materialsV1:[material]},journal:[purchase]});
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const stock=page.locator('#ot-module-page');
 const search=stock.getByLabel('Поиск материала');
 await search.fill('пен');
 const quantity=stock.locator('.ot-material-name small').first();
 await expect(quantity).toHaveText('0 баллон');
 for(const re of [/^Закупки$/,/^Заявки поставщикам/,/^Учебный поставщик/]){
  const summary=stock.locator('summary').filter({hasText:re}).first();
  if(!await summary.evaluate(x=>x.parentNode.open))await summary.tap();
 }
 const line=stock.getByRole('button',{name:/Пена · осталось/});
 const dialog=page.locator('#az-modal');
 for(const amount of [1,2]){
  await line.tap();
  await dialog.getByLabel('Получено на склад',{exact:true}).check();
  await dialog.getByLabel('Количество к получению',{exact:true}).fill(String(amount));
  await dialog.locator('#ot-warehouse-save').tap();
  await expect(dialog).not.toHaveClass(/az-visible/);
  await expect(search).toHaveValue('пен');
  await expect(quantity).toHaveText(amount===1?'1 баллон':'3 баллон');
  if(amount===1)await expect(line).toContainText('осталось 2 баллон');
 }
 await expect(line).toHaveCount(0);
 await expect(stock.getByText('Нет ожидающих закупок')).toBeVisible();
 expect((await read(page)).journal).toMatchObject([{paid:false,stockReceived:true,stockReceiptsV1:[{qty:1},{qty:2}]}]);
});

for(const spent of [false,true])test('Пояснение прибыли в закрытом заказе при расходе '+(spent?'по плану':'ноль'),async({page})=>{
 const order={id:'o',name:'Учебный',status:'Исполнено',date:'2026-01-03',parent:null};
 const base={orderId:'o',date:order.date},foam={...base,name:'Пена',materialId:'foam',qty:2,unit:'шт.',price:1649.05,amount:3298.10};
 const journal=[
  {...base,id:'a',kind:'accrual',name:'Откосы',amount:7000,qty:7,price:1000,unit:'п/м',done:true},
  {...base,id:'p',kind:'payment',name:'Аванс',amount:7000,done:true,paid:true,account:'Наличные'},
  {...foam,id:'m',kind:'materialPlan',done:false},
  {...foam,id:'b',kind:'purchase',orderId:null,done:false,paid:false,stockReceived:true,stockReceivedOn:order.date,location:'Основной склад'}
 ];
 if(spent)journal.push({...foam,id:'s',kind:'stockOut',done:true,stockCost:foam.amount,materialFactor:1,materialBaseUnit:'шт.',location:'Основной склад'});
 await start(page,{orders:[order],journal,dir:{materialsV1:[{id:'foam',name:'Пена',unit:'шт.'}]}});
 await page.locator('#ot-status-summary').tap();
 await page.locator('#ot-status-chips button[data-value="Исполнено"]').tap();
 await page.locator('[data-orders-open="o"]').tap();
 const before=await read(page);
 await page.locator('#oc-status').tap();
 page.once('dialog',d=>d.accept('Проверено'));
 await button(page,'Закрыть заказ').tap();
 if(!spent)await button(page,'Подтверждаю нулевой расход').tap();
 await expect(page.locator('#oc-status')).toHaveText('Закрыто');
 await page.reload();
 await page.getByRole('tab',{name:'Обзор',exact:true}).tap();
 const notice=page.locator('#r06-main .oc-stock-warning');
 const profit=page.locator('#r06-result');
 expect(await profit.evaluate(n=>{
  const range=document.createRange();
  range.selectNodeContents(n);
  return new Set([...range.getClientRects()].map(r=>r.top)).size;
 })).toBe(1);
 if(spent)await expect(notice).toHaveCount(0);
 else{
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Расход материалов 0 ₽ · план 3 298,1 ₽');
  const amount=await profit.boundingBox();
  expect((await notice.boundingBox()).y).toBeGreaterThanOrEqual(amount.y+amount.height);
 }
 expect(await page.locator('#ot-order-card').evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await page.getByRole('tab',{name:'Финансы',exact:true}).tap();
 await page.locator('#r06-money-tools').tap();
 const line=page.locator('#oc-cash-panel .oc-stock-warning');
 if(spent)await expect(line).toHaveCount(0);else await expect(line).toBeVisible();
 expect((await read(page)).journal).toEqual(before.journal);
 expect(await page.evaluate(()=>window.otJointAnalytics('o').summary.currentProfit)).toBeCloseTo(spent?3701.90:7000,2);
});

test('Сверка не подменяет архив, конфликт единиц, прямые затраты и прежние движения',async({page})=>{
 const order={id:'verify',name:'Сверка',status:'В работе',parent:null,
  importedCostsV1:[['Пена','шт.',2,100],['Лента','рул.',1,10],['Подоконник ПВХ','м',2,200],
   ['F-профиль','шт.',1,25],['F-профиль','шт.',2,25],['Сэндвич 1500×3000','лист',1,60]]};
 const items=[{id:'p',name:'Пена',unit:'баллон'},{id:'t',name:'Лента',unit:'рул.'}];
 const historical={id:'old',kind:'purchase',orderId:null,qty:1,unit:'лист',price:60,amount:60,done:false,
  name:'Сэндвич 1500×3000',paid:false,stockReceived:false,account:'Наличные',location:'Основной склад',date:'2026-01-03'};
 await start(page,{orders:[order],journal:[historical],dir:{materialsV1:items,archiveV1:{material:[{value:'t',archived:true}]}}});
 await page.locator('[data-orders-open="verify"]').tap();
 await page.locator('[data-r06-go=materials]').tap();
 const before=await read(page);
 await link(page).tap();
 const dialog=picker(page);
 await expect(dialog.getByRole('checkbox')).toHaveCount(2);
 await expect(dialog).toContainText('в архиве');
 await expect(dialog).toContainText('сверьте название и единицу');
 await expect(dialog).toContainText('проверьте норму и декор');
 await button(dialog,'Добавить в справочник').tap();
 await expect(dialog.getByRole('alert')).toContainText('прежние движения');
 expect(await catalog(page)).toEqual(items);
 await dialog.getByLabel(/Сэндвич 1500×3000/).uncheck();
 await button(dialog,'Добавить в справочник').tap();
 await expect(dialog).toBeHidden();
 const updated=await catalog(page);
 expect(updated).toHaveLength(3);
 expect(updated.at(-1)).toMatchObject({name:'F-профиль',unit:'шт.'});
 expect(await read(page)).toEqual(before);
});
