const {test,expect}=require('@playwright/test');
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page,width,withDraft=true){
 const order={id:'nav',name:'Учебный объект',parent:null,status:'В работе'};
 if(withDraft)Object.assign(order,{
  importedSillsV1:[{label:'Самостоятельный замер',material:'Белый',length:1150,depth:200,count:1}],
  importedCostsV1:[['Материал','шт.',2,400]],
  quoteDraftsV1:{mode:'simple',simple:[['Работы','м',2,1000]],extended:[],fee:10,vat:0}
 });
 await page.setViewportSize({width,height:620});
 await page.addInitScript(order=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
 },order);
 await page.goto(process.env.OT_NAV_URL||'http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="nav"]').click();
 const card=page.locator('#ot-order-card');
 const tab=name=>card.getByRole('tab',{name,exact:true});
 const openWizard=async()=>{
  await tab('Обзор').click();
  const management=card.locator('#oc-management');
  if(!await management.evaluate(d=>d.open))await management.locator(':scope > summary').click();
  await card.locator('#oc-constructor').click();
 };
 const wizard=card.locator('#ot-project-constructor');
 return {card,tab,openWizard,wizard,before:await snapshot(page)};
}

for(const width of [320,430,1024]){
 test('Shared sill editor restores its own card or constructor origin at '+width+'px',async({page})=>{
  const {card,tab,openWizard,wizard,before}=await start(page,width);
  await expect(card.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await tab('Расчёт').click();
  const measure=card.locator('[data-calc-section="measure"]');
  await measure.locator(':scope > summary').click();
  const fromCard=measure.locator('[data-oc-route="sills"]');
  await fromCard.click();
  const editor=page.locator('dialog[open]');
  await expect(editor).toHaveCount(1);
  await expect(editor.getByRole('heading',{name:'Подоконники',exact:true})).toBeVisible();
  await expect(page).toHaveURL(/#order-nav\/sills$/);
  const target=page.url();
  await page.reload();
  await expect(editor).toHaveCount(1);
  await page.goBack();
  await expect(editor).toHaveCount(0);
  await expect(tab('Расчёт')).toHaveAttribute('aria-selected','true');
  await expect(fromCard).toBeFocused();
  await openWizard();
  const fromWizard=wizard.locator('[data-constructor-route="sills"]');
  await fromWizard.click();
  await expect(page).toHaveURL(target);
  await expect(editor).toHaveCount(1);
  await expect(editor.getByRole('heading',{name:'Подоконники',exact:true})).toBeVisible();
  await editor.getByRole('button',{name:'Закрыть',exact:true}).click();
  await expect(fromWizard).toBeFocused();
  await expect(fromWizard).toBeInViewport();
  expect(await snapshot(page)).toEqual(before);
 });
}

test('Constructor returns to the single costs form and Forward cannot discard an unsaved draft',async({page})=>{
 const {card,tab,openWizard,wizard,before}=await start(page,360);
 await openWizard();
 const stage=wizard.getByRole('combobox',{name:'Этап конструктора'});
 await stage.selectOption('cost');
 await wizard.getByRole('button',{name:'Затраты в расчёте заказа',exact:true}).click();
 await expect(tab('Расчёт')).toHaveAttribute('aria-selected','true');
 await expect(wizard).toHaveCount(0);
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 const costs=card.locator('[data-calc-section="costs"]');
 await expect(costs).toHaveCount(1);
 await expect(costs.locator(':scope > summary')).toBeFocused();
 await expect(costs).toHaveJSProperty('open',true);
 await card.locator('[data-calc-section="quote"] > summary').click();
 const price=card.locator('[data-cc-field="quote-0-3"]');
 await price.fill('1111');
 await page.goForward();
 await expect(card.locator('#oc-notice')).toBeVisible();
 await expect(price).toHaveValue('1111');
 await expect(wizard).toHaveCount(0);
 expect(await snapshot(page)).toEqual(before);
});

test('A saved pre-update cardQuote history entry can still be reopened and dismissed',async({page})=>{
 const {card,before}=await start(page,320);
 await page.evaluate(()=>{
  const key='otkos31RoutesV1261';
  const layers=window.history.state[key];
  history.pushState({[key]:[...layers,{screen:'cardQuote',id:'nav',tab:'overview',position:0,overview:true}]},'','#order-nav/quote');
 });
 await page.reload();
 await expect(page.getByRole('dialog',{name:'Коммерческое предложение'})).toBeVisible();
 await page.goBack();
 await expect(card.locator('#oc-next-action')).toBeFocused();
 expect(await snapshot(page)).toEqual(before);
});

test('Saved card routes from the previous console select the right primary tab without changing any order',async({page})=>{
 const {card,tab,before}=await start(page,320);
 const nav=card.locator('#oc-console');
 for(const [route,view,section] of [
  [{pane:'finance'},'transactions','Финансы'],
  [{pane:'finance',consoleView:'finance'},'finance','Финансы'],
  [{consoleView:'analysis'},'analysis','Финансы'],
  [{consoleView:'progress'},'progress','Ход работ'],
  [{consoleView:'quote'},'quote','Расчёт'],
  [{},'overview','Обзор'],
 ]){
  await page.evaluate(route=>{
   const key='otkos31RoutesV1261';
   const layers=history.state[key].slice(0,-1);
   history.replaceState({[key]:[...layers,{screen:'card',id:'nav',...route}]},'','#order-nav');
  },route);
  await page.reload();
  await expect(tab(section)).toHaveAttribute('aria-selected','true');
  await expect(nav.getByRole('tab',{selected:true})).toHaveCount(1);
  await expect(nav.locator('[aria-current=true]')).toHaveAttribute('data-view',view);
  await expect(nav.locator('[aria-current=true]')).toBeVisible();
  await expect(card.locator('#az-app.az-inline')).toHaveCount(view==='transactions'?1:0);
  expect(await snapshot(page)).toEqual(before);
 }
});

test('An order without a draft keeps its preliminary estimate editor and Back cancels the entry',async({page})=>{
 const {card,tab,openWizard,wizard,before}=await start(page,390,false);
 await openWizard();
 const stage=wizard.getByRole('combobox',{name:'Этап конструктора'});
 await stage.selectOption('cost');
 const fromWizard=wizard.locator('[data-constructor-route="estimateCalc"]');
 await fromWizard.click();
 const editor=page.locator('dialog[open]');
 await expect(editor.getByRole('heading',{name:'Предварительный просчёт'})).toBeVisible();
 await expect(page).toHaveURL(/#order-nav\/estimate$/);
 const target=page.url();
 await page.goBack();
 await expect(fromWizard).toBeFocused();
 await page.goBack();
 await tab('Расчёт').click();
 const analysis=card.locator('[data-calc-section="analysis"]');
 await analysis.locator(':scope > summary').click();
 const fromCard=analysis.locator('[data-oc-route="estimateCalc"]');
 await fromCard.click();
 await expect(page).toHaveURL(target);
 await editor.getByLabel('Стоимость работ и материалов',{exact:true}).fill('1200');
 await page.goBack();
 await expect(fromCard).toBeFocused();
 await expect(editor).toHaveCount(0);
 expect(await snapshot(page)).toEqual(before);
});

for(const width of [320,390,430]){
 test('Money restores its journal and folds it back without duplicate estimate actions or database changes at '+width,async({page})=>{
  const {card,tab,before}=await start(page,width,false);
  const disclosure=card.getByRole('button',{name:'Транзакции',exact:true});
  await expect(card.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await expect(disclosure).toBeHidden();
  await tab('Финансы').click();
  await expect(disclosure).toHaveAttribute('aria-expanded','false');
  await expect(card.getByRole('button',{name:'Открыть расчёт',exact:true})).toHaveCount(0);
  await disclosure.click();
  await expect(card.locator('#az-app.az-inline')).toBeVisible();
  await expect(disclosure).toHaveAttribute('aria-expanded','true');
  await page.reload();
  await expect(tab('Финансы')).toHaveAttribute('aria-selected','true');
  await expect(disclosure).toHaveAttribute('aria-expanded','true');
  await expect(card.locator('#az-app.az-inline')).toBeVisible();
  await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded','false');
  await expect(tab('Финансы')).toHaveAttribute('aria-selected','true');
  await expect(card.locator('#oc-cash-panel')).toBeVisible();
  await expect(page.locator('#az-app')).toBeHidden();
  await tab('Обзор').click();
  await expect(tab('Обзор')).toHaveAttribute('aria-selected','true');
  await expect(card.locator('#oc-management')).toBeVisible();
  await expect(page.locator('#az-app')).toBeHidden();
  await expect(card.locator('#oc-add-window')).toBeInViewport();
  expect(await snapshot(page)).toEqual(before);
 });
}
