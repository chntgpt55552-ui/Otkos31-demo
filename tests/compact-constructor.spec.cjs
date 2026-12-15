const {test,expect}=require('@playwright/test');

const key='otkos31_orders_alzex_one_journal_v1';
const fixture={
 schemaVersion:1,devProjectsV1:true,
 orders:[{
  id:'compact',name:'Участок '+'Сверхдлинноеназвание'.repeat(6),parent:null,status:'В работе',
  importedSillsV1:[{label:'Самостоятельный замер',material:'Белый',length:1150,depth:200,count:1}],
  importedCostsV1:[['Материал','шт.',2,400]],
  quoteDraftsV1:{mode:'simple',simple:[['Работы','м',2,1000]],extended:[],fee:10,vat:0},
  windowTypes:[{
   id:'one',name:'Окно 1',mode:'simple',geometry:'rectangle',width:1000,height:1200,depth:200,count:2,
   parts:[{id:'l',side:'Левая',length:1200,depth:200,enabled:true},
    {id:'r',side:'Правая',length:1200,depth:200,enabled:true},
    {id:'t',side:'Верхняя',length:1000,depth:200,enabled:true}],
   cutPlanningV1:{useProfile:false}
  }]
 },{id:'child',name:'Дополнительный объект',parent:'compact',status:'В работе'}],
 journal:[{id:'paid',orderId:'compact',kind:'payment',name:'Аванс',amount:450,paid:true,done:true,account:'Наличные',date:'2026-03-07'}]
};

const snapshot=page=>page.evaluate(k=>({db:window.otDatabaseSnapshot(),stored:localStorage.getItem(k)}),key);

async function openConstructor(page){
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(([k,initial])=>{
  if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(initial));
 },[key,fixture]);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="compact"]').click();
 const card=page.locator('#ot-order-card');
 const before=await snapshot(page);
 const management=card.locator('#oc-management');
 if(!await management.evaluate(el=>el.open))await management.locator(':scope > summary').click();
 const entry=management.locator('[data-oc-route=constructor]');
 await entry.click();
 const panel=card.locator('#ot-project-constructor');
 const stage=panel.getByRole('combobox',{name:'Этап конструктора'});
 await expect(stage).toHaveValue('object');
 return {card,entry,panel,stage,before,errors};
}

async function fits(panel){
 const excess=await panel.evaluate(el=>Math.max(
  document.documentElement.scrollWidth-innerWidth,
  ...[el,...el.querySelectorAll('.oc-top,.constructor-body')].map(node=>node.scrollWidth-node.clientWidth)
 ));
 expect(excess).toBeLessThanOrEqual(1);
}

for(const width of [320,360,390,430,1024]){
 test.describe('UX-04 constructor at '+width+'px',()=>{
  test.use({viewport:{width,height:710},isMobile:width<=430,hasTouch:width<=430});
  test('one entry per shortcut, all stages fit and preview leaves the project unchanged',async({page})=>{
   const {entry,panel,stage,before,errors}=await openConstructor(page);
   await fits(panel);
   for(const route of ['windows','measurementImport','sills','plan','kp']){
    const control=panel.locator('button[data-constructor-route="'+route+'"]');
    await expect(control).toHaveCount(1);
    await expect(control).toBeVisible();
    expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(48);
   }
   await expect(panel.locator('[data-constructor-route="windows"]')).toBeInViewport({ratio:1});
   for(const name of ['measure','works','cut','cost','quote','review']){
    await panel.getByRole('button',{name:/^Далее ·/}).click();
    await expect(stage).toHaveValue(name);
    await fits(panel);
   }
   const final=panel.locator('dl').first();
   for(const [label,amount] of [['Окна и откосы','2 шт. · 6,8 п.м.'],['Черновик КП','2 000 ₽'],
    ['Плановая себестоимость','800 ₽'],['Комиссия','200 ₽'],['Прогноз прибыли','1 000 ₽']]){
    await expect(final.locator('div').filter({has:page.getByText(label,{exact:true})}).locator('dd')).toHaveText(amount);
   }
   await panel.getByRole('button',{name:'Вернуться к заказу',exact:true}).click();
   await expect(entry).toBeFocused();
   await expect(panel).toHaveCount(0);
   expect(await snapshot(page)).toEqual(before);
   expect(errors).toEqual([]);
  });
 });
}

test('UX-04 object shortcuts open their editors directly and Back restores the initiating control',async({page})=>{
 await page.setViewportSize({width:360,height:640});
 const {entry,panel,stage,before,errors}=await openConstructor(page);
 const dialog=page.locator('dialog.ot-constructor-fullscreen[open]');
 for(const [route,title] of [
  ['windows','Окна и размеры'],['measurementImport','Замеры из чата'],['sills','Подоконники'],
  ['plan','Раскрой и плановая себестоимость'],['kp','Просчёт и коммерческие предложения']
 ]){
  const control=panel.locator('button[data-constructor-route="'+route+'"]');
  await control.click();
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await expect(panel).toBeHidden();
  if(route==='kp')await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
  else await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(stage).toHaveValue('object');
  await expect(control).toBeFocused();
  await expect(control).toBeInViewport();
 }
 // The last editor was opened from Object, not via a detour to the quote stage.
 await page.goForward();
 await expect(dialog.getByRole('heading',{name:'Просчёт и коммерческие предложения'})).toBeVisible();
 await page.reload();
 await expect(dialog).toHaveCount(1);
 await expect(dialog.getByRole('heading',{name:'Просчёт и коммерческие предложения'})).toBeVisible();
 await page.goBack();
 await expect(stage).toHaveValue('object');
 await expect(panel).toBeVisible();
 await page.goBack();
 await expect(entry).toBeFocused();
 expect(await snapshot(page)).toEqual(before);
 expect(errors).toEqual([]);
});

test('UX-04 Back from comparison preserves open material details and the scrolled stage',async({page})=>{
 await page.setViewportSize({width:320,height:480});
 const {card,panel,stage,before,errors}=await openConstructor(page);
 await stage.selectOption('cut');
 const region=panel.getByRole('region',{name:'Потребность в материалах'});
 const toggle=region.getByText('Дополнительные материалы · проверить',{exact:true});
 await toggle.click();
 const item=region.getByText('Перлфикс',{exact:true});
 await expect(item).toBeVisible();
 const compare=panel.getByRole('button',{name:'Сравнить форматы и нормы',exact:true});
 await compare.scrollIntoViewIfNeeded();
 const scroll=()=>card.evaluate(el=>el.scrollTop);
 const position=await scroll();
 expect(position).toBeGreaterThan(0);
 await compare.click();
 await expect(page.locator('dialog[data-order-planning][open]')).toBeVisible();
 await page.goBack();
 await expect(stage).toHaveValue('cut');
 await expect(item).toBeVisible();
 await expect(compare).toBeFocused();
 await expect.poll(scroll).toBe(position);
 expect(await snapshot(page)).toEqual(before);
 expect(errors).toEqual([]);
});

test('UX-04 full-screen editor titles and planning actions stay inside a 320px viewport',async({page})=>{
 await page.setViewportSize({width:320,height:680});
 const {panel,stage,before,errors}=await openConstructor(page);
 const editor=page.locator('dialog.ot-constructor-fullscreen[open]');
 for(const [id,route,title] of [
  ['works','installation',/^Монтаж/],['cost','plan',/^Раскрой и плановая себестоимость/],
  ['quote','docs',/^Документы заказа/]
 ]){
  await stage.selectOption(id);
  const action=panel.locator('button[data-constructor-route="'+route+'"]');
  await action.click();
  await expect(editor.getByRole('heading',{name:title})).toBeVisible();
  const overflow=await editor.evaluate(el=>Math.max(
   ...[el,...el.querySelectorAll('h3,.ot-planning-nav,.ot-planning-nav>button')]
    .map(node=>node.scrollWidth-node.clientWidth)
  ));
  expect(overflow).toBeLessThanOrEqual(1);
  await page.goBack();
  await expect(editor).toHaveCount(0);
  await expect(stage).toHaveValue(id);
  await expect(action).toBeFocused();
 }
 expect(await snapshot(page)).toEqual(before);
 expect(errors).toEqual([]);
});

test('UX-04: measurement step opens sketch, assignment and existing sizes without losing the stage',async({page})=>{
 await page.setViewportSize({width:320,height:640});
 const {panel,stage,before,errors}=await openConstructor(page);
 await stage.selectOption('measure');await fits(panel);
 const row=route=>panel.locator('[data-constructor-route="'+route+'"]');
 for(const [route,kind] of [['addWindow','ot-first-window'],['openingKit','ok-board'],['windows','ot-window-editor']]){
  const control=row(route);
  await expect(control).toHaveCount(1);
  expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(48);
  await control.click();
  const dialog=page.locator('dialog.'+kind+'[open]');
  await expect(dialog).toHaveCount(1);await expect(panel).toBeHidden();
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.goBack();
  await expect(stage).toHaveValue('measure');
  await expect(control).toBeFocused();
 }
 expect(await snapshot(page)).toEqual(before);expect(errors).toEqual([]);
});
