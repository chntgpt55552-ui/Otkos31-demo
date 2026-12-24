const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});

async function expandCalculation(card,id){
 const panel=card.locator('[data-calc-section="'+id+'"]');
 if(!await panel.evaluate(el=>el.open))await panel.locator(':scope > summary').click();
 await expect(panel).toHaveJSProperty('open',true);
 return panel;
}
async function openPlan(card){
 const measure=await expandCalculation(card,'measure');
 await measure.locator('[data-oc-route=plan]').click();
}
async function openPricing(card){
 const quote=await expandCalculation(card,'quote');
 await quote.getByRole('button',{name:'Цена и маржинальность',exact:true}).click();
}

test('synthetic Prometey Multi-AI import preview, confirmation and export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const draft={version:1,data:[{name:'Прометей UI синтетический',w:[[1700,1200,180,3,200,220]],windowLabels:['Актовый зал'],windowSegments:[[[[800,180],[900,180]],null,null]],windowPlanning:[{length:0,depth:0,useProfile:true,allowance:100}],sills:[['Актовый зал','Danke',1200,300,3]],paidWorks:[{id:'paid-ui',name:'Ранее оплаченный монтаж',quantity:1,unit:'п.м.',amount:300}],cost:[['Сэндвич','лист',2,2200]],simple:[['Откосы','п.м.',10,1000]],extended:[['Монтаж','п.м.',10,1000]],mode:'Расширенное',fee:16,vat:0,paid:0,format:2000}],cat:[]};
 await page.locator('#ot-module-nav [data-module=orders]').click();
 await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
 await page.getByRole('button',{name:'Импорт заказов из чата'}).click();
 const dialog=page.locator('dialog[open]');
 const input=dialog.getByRole('textbox',{name:'JSON расчёта заказа'});
 await input.fill(JSON.stringify({format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:draft}));
 await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы',includeHidden:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Проверить расчёт'}).click();
 await expect(dialog).toContainText('Прометей UI синтетический');
 await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы'})).toBeEnabled();
 page.once('dialog',async confirmation=>{if(confirmation.type()==='confirm')await confirmation.accept();});
 await dialog.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const cardUrl=page.url();
 const measure=await expandCalculation(page.locator('#ot-order-card'),'measure');
 await measure.locator('[data-oc-route=windows]:visible').click();
 const geometry=page.locator('dialog[open]');
 await geometry.getByText('Припуски и F-профиль',{exact:true}).click();
 await expect(geometry.getByLabel('Припуск F-профиля, мм')).toHaveValue('100');
 await expect(geometry.getByLabel('Припуск панели по длине, мм')).toHaveValue('0');
 await geometry.getByLabel('Оформление шва F-профилем').selectOption('no');
 await geometry.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(geometry).toHaveCount(0);
 await expect(page).toHaveURL(cardUrl);
 await page.goBack();
 await expect(page.locator('#ot-order-card')).toBeHidden();
 await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
 await page.getByRole('button',{name:'Экспорт заказа для ИИ'}).click();
 const exportDialog=page.locator('dialog[open]');
 await exportDialog.locator('select').selectOption({label:'Прометей UI синтетический'});
 await exportDialog.getByRole('button',{name:'Подготовить JSON',exact:true}).click();
 const output=exportDialog.locator('textarea');
 const context=JSON.parse(await output.inputValue());
 expect(context.intent).toBe('calculation-context');
 expect(context.payload.journal).toBeUndefined();
 expect(context.payload.id).toBeUndefined();
 await exportDialog.getByRole('button',{name:'Подготовить черновик для обратного импорта'}).click();
 const reverse=JSON.parse(await output.inputValue());
 expect(reverse.intent).toBe('import-draft');
 expect(reverse.payload.data[0].name).toBe('Прометей UI синтетический');
 expect(reverse.payload.data[0].paidWorks).toEqual(draft.data[0].paidWorks);
 expect(reverse.payload.data[0].windowPlanning).toEqual([{length:0,depth:0,useProfile:false,allowance:100}]);
 expect(errors).toEqual([]);
});

test('SIMPLE-001 R2 through chat import, editable cost, baseline and approved quote history',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const draft={version:1,data:[{name:'Контрольный заказ R2',w:[[1550,1800,280,6],[2300,2950,280,1]],
  cost:[['Сэндвич','лист',3,2200],['Пена','шт.',3,500],['Cosmofen','шт.',1,441],
   ['Лента','шт.',1,166.5],['Перлфикс','шт.',1,680],['Монтаж','п.м.',36.95,300]],
  simple:[['Белые откосы под штукатурку','п.м.',36.95,32496.03/36.95]],extended:[],
  mode:'Простое',fee:0,vat:0,paid:0,format:2000}],cat:[]};
 const json=JSON.stringify({format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:draft});
 const card=page.locator('#ot-order-card');
 const active=page.locator('dialog[open]');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const find=db=>db.orders.find(o=>o.name==='Контрольный заказ R2');
 const before=await read();
 async function preview(){
  await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
  await page.getByRole('button',{name:'Импорт заказов из чата'}).click();
  await active.getByRole('textbox',{name:'JSON расчёта заказа'}).fill(json);
  await active.getByRole('button',{name:'Проверить расчёт'}).click();
 }
 await preview();
 expect(find(await read())).toBeUndefined();
 await expect(active).toContainText('Контрольный заказ R2');
 page.once('dialog',d=>d.accept());
 await active.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(card).toBeVisible();
 const imported=find(await read());
 expect(imported.windowTypes.map(w=>w.count)).toEqual([6,1]);
 expect(imported.quoteVersionsV1).toEqual([]);
 expect((await read()).journal).toEqual(before.journal);
 await expect(card.locator('#oc-profit')).toContainText(/20\s472,50 ₽/);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const overview=card.locator('#oc-calculation-overview');
 await expect(card.locator('.cc-head[aria-label="Сводка расчёта"]')).toBeVisible();
 await expandCalculation(card,'measure');
 await expect(overview).toBeVisible();
 await expect(overview).toContainText('7 шт. · 2 группы');
 await expect(overview).toContainText('36,95 п.м.');
 await expect(overview).toContainText('3 лист. · 21 дет.');
 await overview.getByText('Сверить все группы окон',{exact:true}).click();
 await expect(overview.getByRole('row')).toHaveCount(3);
 await expect(overview.getByRole('table')).toContainText(/1\s800 × 1\s550 × 280/);
 expect(find(await read())).toEqual(imported);
 await openPricing(card);
 await active.getByText('Объём для сравнения цены',{exact:true}).click();
 await active.getByLabel('Оплачиваемый объём всего КП, п.м.').fill('36.95');
 await active.getByLabel('Окон в этом КП, шт.').fill('7');
 await active.getByLabel('Целевая маржинальность, %',{exact:true}).fill('37');
 await expect(active.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('32496.03');
 await active.getByRole('button',{name:'Применить к черновику КП'}).click();
 await active.getByRole('button',{name:'Зафиксировать версию КП'}).click();
 expect(find(await read()).quoteVersionsV1).toEqual([]);
 await active.getByRole('button',{name:'Подтвердить новую версию КП'}).click();
 const saved=find(await read()).quoteVersionsV1[0];
 expect(saved.total).toBe(32496.03);
 await active.getByRole('button',{name:'Листы и затраты',exact:true}).click();
 await expect(active.locator('[data-cost-row]').first()).toContainText(/3 лист × 2\s200,00 ₽ = 6\s600,00 ₽/);
 await active.getByRole('button',{name:'Закрыть',exact:true}).click();
 const comparison=card.locator('[data-cost-compare]');
 await expect(comparison).not.toHaveAttribute('open','');
 await expandCalculation(card,'analysis');
 await comparison.locator('summary').click();
 expect(find(await read()).costCompareBaselineV1).toMatchObject({quoteCents:3249603,costCents:2047250,profitCents:1202353});
 await expect(comparison).toContainText(/Исходная плановая прибыль\s+12\s023,53 ₽/);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openPlan(card);
 await active.locator('[data-cost-row]').first().locator('summary').click();
 const edited=active.locator('[data-cost-row]').first().getByLabel('Цена, ₽');
 await edited.fill('2000');
 const costBefore=await read();
 const review=active.locator('[data-cost-save-review]');
 await active.getByRole('button',{name:'Предпросмотр плановых затрат'}).click();
 await expect(review).toContainText(/20\s472,50 ₽ → 19\s872,50 ₽/);
 await expect(review).toContainText(/12\s023,53 ₽ → 12\s623,53 ₽/);
 expect(await read()).toEqual(costBefore);
 await edited.fill('2100');
 await expect(review.getByRole('button',{name:'Сохранить плановые затраты'})).toHaveCount(0);
 await edited.fill('2000');
 await active.getByRole('button',{name:'Предпросмотр плановых затрат'}).click();
 await review.getByRole('button',{name:'Сохранить плановые затраты'}).click();
 await active.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expandCalculation(card,'analysis');
 await comparison.locator('summary').click();
 await expect(comparison).toContainText(/Экономия \/ перерасход\s+600 ₽/);
 const savedPrice=card.locator('[data-oc-quote-history]');
 await expect(savedPrice).toContainText(/Цена за п.м.\s+879,46 ₽/);
 await expect(savedPrice).toContainText(/Средняя цена за окно\s+4\s642,29 ₽/);
 expect(find(await read()).quoteVersionsV1).toEqual([saved]);
 expect((await read()).journal).toEqual(before.journal);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(comparison).toContainText(/Текущая себестоимость\s+19\s872,5 ₽/);
 await openPricing(card);
 await active.getByLabel('Цена заказчику, ₽',{exact:true}).fill('33000');
 await expect(active.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('33000');
 await active.getByRole('button',{name:'Применить к черновику КП'}).click();
 await active.getByRole('button',{name:'Зафиксировать версию КП'}).click();
 expect(find(await read()).quoteVersionsV1).toEqual([saved]);
 await active.getByRole('button',{name:'Подтвердить новую версию КП'}).click();
 expect(find(await read()).quoteVersionsV1.map(q=>q.total)).toEqual([32496.03,33000]);
 await active.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
 await active.getByRole('combobox',{name:'Версия КП для PDF'}).selectOption('1');
 await page.evaluate(()=>{
  const lines=[];
  const original=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){lines.push(text);return original.call(this,text,...args);};
  window.otTestPdfLines=lines;
  window.otTestRestorePdf=()=>{CanvasRenderingContext2D.prototype.fillText=original;};
 });
 await active.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
 await expect(active.getByAltText('Страница документа')).toBeVisible();
 const pdfTexts=await page.evaluate(()=>{window.otTestRestorePdf();return window.otTestPdfLines.join(' ');});
 expect(pdfTexts).toContain('Окон в КП: 7');
 expect(pdfTexts).toContain('Оплачиваемый объём: 36,95 п.м.');
 expect(pdfTexts).toMatch(/Средняя цена за окно: 4\s642,29 ₽/);
 expect(pdfTexts).not.toMatch(/себестоимость|прибыль|комиссия|зарплата/i);
 await active.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(comparison).toContainText(/Текущее КП\s+33\s000 ₽/);
 await expect(comparison).toContainText(/Исходное КП\s+32\s496,03 ₽/);

 expect(find(await read()).costCompareBaselineV1.costCents).toBe(2047250);
 await chooseCardView(page,'transactions');
 await expect(card.locator('#oc-full')).toContainText(/Фактическая себестоимость\s+—/);
 await expect(card.locator('#oc-full')).toContainText(/Фактическая прибыль\s+—/);
 await expect(card.locator('#oc-full')).toContainText(/Прогноз прибыли\s+13\s127,5 ₽/);
 await page.locator('#oc-back').click();
 await preview();
 page.once('dialog',d=>d.accept());
 await active.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(active).toContainText('Заказ уже существует');
 expect((await read()).orders.filter(o=>o.name===draft.data[0].name)).toHaveLength(1);
 expect((await read()).journal).toEqual(before.journal);
 expect(errors).toEqual([]);
});

test('calculation overview keeps Prometey geometry, quote and a hypothetical purchase price separate',async({page})=>{
 const {fixtures,source}=require('./ua04-reference-fixtures.cjs');
 const original={...source(fixtures.find(f=>f.key==='prometey')),status:'В работе'};
 const key='otkos31_orders_alzex_one_journal_v1';
 const journal=[{id:'separate-payment',orderId:'separate-order',kind:'payment',amount:3,done:true,date:'2026-01-01'}];
 await page.addInitScript(({key,original,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders:[original,{id:'separate-order',name:'Контроль журнала',parent:null,status:'В работе'}],journal}));
 },{key,original,journal});
 await page.setViewportSize({width:320,height:844});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+original.id+'"]').click();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot()), before=await read();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const overview=card.locator('#oc-calculation-overview');
 await expect(overview).toContainText('117,3 п.м.');
 await expect(overview).toContainText('17,7 п.м.');
 await expect(overview).toContainText('10 лист. · 60 дет.');
 const costs=card.locator('[data-calc-costs]');
 await expect(costs).toHaveCount(1);
 await expect(overview.locator('[data-calc-costs]')).toHaveCount(0);
 await expect(costs).not.toHaveAttribute('open','');
 await costs.locator(':scope > summary').click();
 // Saved quote and 1 ₽ draft differ. Only the draft's 16 kopeck fee belongs in this live total.
 await expect(costs.locator('[data-cc=cost]')).toHaveText(/86\s185,25 ₽/);
 await expect(costs.locator(':scope > summary > b')).toHaveText(/86\s185,41 ₽/);
 const live=card.locator('.cc-head');
 await expect(live.locator('[data-cc=profit]')).toHaveText(/-86\s184,41 ₽/);
 for(const metric of ['profit','margin']){
  await expect(live.locator('[data-cc="'+metric+'"]')).toHaveClass(/cc-red/);
 }
 await expect(live.getByRole('img')).toHaveAccessibleName(/Убыток/);
 expect(await live.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 for(const [id,title,match] of [
  ['labour','Зарплата','Монтаж откосов'],
  ['materials','Материалы и сэндвич','Сэндвич 2000×3000'],
  ['transport','Транспорт','Доставка'],
 ]){
  const group=costs.locator('[data-cost-group="'+id+'"]'), heading=group.locator(':scope > summary');
  await expect(heading).toContainText(title);
  expect(await heading.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
  await expect(group.getByText(match,{exact:false})).toBeHidden();
  await heading.press('Enter');
  await expect(group.getByText(match,{exact:false})).toBeVisible();
  await heading.click();
  await expect(group.getByText(match,{exact:false})).toBeHidden();
 }
 await expect(costs.locator('[data-cost-group=unassigned]')).toHaveCount(0);
 const quote=await expandCalculation(card,'quote');
 const history=quote.locator('[data-oc-quote-history]');
 await history.locator(':scope > summary').click();
 await history.getByText('Линейные позиции утверждённого КП',{exact:true}).click();
 for(const volume of ['41,4 п.м.','60,6 п.м.','16,2 п.м.'])await expect(history.getByText(volume,{exact:true})).toBeVisible();
 expect(await history.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const measure=await expandCalculation(card,'measure');
 expect(await overview.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await measure.getByRole('button',{name:'Открыть раскрой и плановые затраты'}).click();
 const dialog=page.locator('dialog[open]');
 const material=dialog.locator('[data-cost-row]').filter({hasText:'Перлфикс'});
 await material.locator('summary').click();
 await material.getByLabel('Цена, ₽').fill('670');
 await dialog.getByRole('button',{name:'Предпросмотр плановых затрат'}).click();
 const review=dialog.locator('[data-cost-save-review]');
 await expect(review).toContainText(/86\s185,25 ₽ → 86\s135,25 ₽/);
 await expect(review).toContainText(/86\s194,51 ₽ → 86\s244,51 ₽/);
 await expect(review).toContainText(/205\s214,00 ₽ · без изменений/);
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await read()).toEqual(before);
 expect(errors).toEqual([]);
});

async function openIndependentEstimates(page,changes={}){
 const {fixtures,source}=require('./ua04-reference-fixtures.cjs');
 const simple=[['Откосы под ключ','заказ',1,7250]];
 const extended=[['Монтаж по смете','п.м.',5,800],['Пена по смете','балл.',5,650]];
 const order={...source(fixtures.find(f=>f.key==='ternovka')),id:'independent-estimates',name:'Две сметы',
  status:'В работе',importedCostsV1:[['Зарплата монтажника','п.м.',5,300],['Пена закупка','балл.',3,550]],
  quoteDraftsV1:{mode:'extended',simple,extended,fee:0,vat:0},
  quoteVersionsV1:[{version:1,project:'Две сметы',rows:extended,total:7250,mode:'extended',fee:0,vat:0}],
  ...changes};
 await page.addInitScript(order=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders:[order],journal:[]}));
 },order);
 await page.goto('http://127.0.0.1:8080/');
 if(order.archived){
  await page.locator('#ot-filter-caption').click();
  await page.locator('#ot-archive-filter').selectOption('archived');
 }
 await page.locator('[data-orders-open="independent-estimates"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 return {order,card,dialog:page.locator('dialog[open][data-order-planning]'),
  read:()=>page.evaluate(()=>window.otDatabaseSnapshot().orders.find(o=>o.id==='independent-estimates'))};
}

for(const [title,versions,message] of [
 ['lost quote history',[],'Исходная версия КП отсутствует'],
 ['missing original quote',[2],'Исходная версия КП отсутствует'],
 ['ambiguous original quote',[1,1,2],'Номер исходной версии КП повторяется'],
]){
 test(`cost comparison rejects a ${title} even when the totals match`,async({page})=>{
  const {order,card,read}=await openIndependentEstimates(page,{
   costCompareBaselineV1:{schema:1,quoteCents:725000,costCents:315000,profitCents:410000,sourceId:'quote:1'},
   quoteVersionsV1:versions.map(version=>({version,rows:[['Монтаж','заказ',1,7250]],total:7250,mode:'simple',vat:0,fee:0})),
  });
  const before=await read();
  const comparison=card.locator('[data-cost-compare]');
  await expandCalculation(card,'analysis');
  await comparison.locator('summary').click();
  await expect(comparison).toContainText(message);
  await expect(comparison).not.toContainText('Экономия / перерасход');
  expect(before.costCompareBaselineV1).toEqual(order.costCompareBaselineV1);
  expect(await read()).toEqual(before);
 });
}

test('cost comparison keeps the saved baseline when the current estimate is unavailable',async({page})=>{
 const {card,read}=await openIndependentEstimates(page,{
  importedCostsV1:[],
  costCompareBaselineV1:{schema:1,quoteCents:725000,costCents:315000,profitCents:410000,sourceId:'quote:1'},
 });
 const before=await read();
 const comparison=card.locator('[data-cost-compare]');
 await expandCalculation(card,'analysis');
 await expect(comparison).toBeVisible();
 await comparison.locator('summary').click();
 await expect(comparison).toContainText(/Исходная себестоимость\s+3\s150 ₽/);
 await expect(comparison).toContainText(/Исходная плановая прибыль\s+4\s100 ₽/);
 await expect(comparison).toContainText(/Текущая себестоимость\s+—/);
 await expect(comparison).toContainText(/Изменение плановой прибыли\s+—/);
 expect(await read()).toEqual(before);
});

for(const fee of [undefined,16]){
 test(`historical comparison uses the original commission only if it exists in the original quote (${fee})`,async({page})=>{
  const original={version:1,rows:[['Монтаж','заказ',1,7250]],total:7250,mode:'simple',vat:20,fee};
  const {card,read}=await openIndependentEstimates(page,{
   importedTermsV1:{fee:5,vat:0},
   quoteVersionsV1:[original,{...original,version:2,vat:0,fee:5}],
   costCompareBaselineV1:{schema:1,quoteCents:725000,costCents:315000,sourceId:'quote:1'},
  });
  const before=await read();
  const comparison=card.locator('[data-cost-compare]');
  await expandCalculation(card,'analysis');
  await comparison.locator('summary').click();
  await expect(comparison).toContainText(/Текущая плановая прибыль\s+3\s737,5 ₽/);
  await expect(comparison).toContainText(fee===undefined?/Исходная плановая прибыль\s+—/:/Исходная плановая прибыль\s+1\s731,67 ₽/);
  expect(await read()).toEqual(before);
 });
}

test('procurement and wages change planned profit while commercial drafts and approved rows stay independent',async({page})=>{
 const {order,card,dialog,read}=await openIndependentEstimates(page);
 await openPlan(card);
 const pay=dialog.locator('[data-cost-row]').filter({hasText:'Зарплата монтажника'});
 const foam=dialog.locator('[data-cost-row]').filter({hasText:'Пена закупка'});
 await pay.locator('summary').click();
 await pay.getByLabel('Цена, ₽',{exact:true}).fill('350');
 await foam.locator('summary').click();
 await foam.getByLabel('Количество',{exact:true}).fill('4');
 await dialog.getByRole('button',{name:'Предпросмотр плановых затрат'}).click();
 const review=dialog.locator('[data-cost-save-review]');
 await expect(review).toContainText(/3\s150,00 ₽ → 3\s950,00 ₽/);
 await expect(review).toContainText(/4\s100,00 ₽ → 3\s300,00 ₽/);
 await review.getByRole('button',{name:'Сохранить плановые затраты'}).click();
 expect((await read()).quoteDraftsV1).toEqual(order.quoteDraftsV1);
 expect((await read()).quoteVersionsV1).toEqual(order.quoteVersionsV1);
 await dialog.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await dialog.getByText('Корректировка коммерческой стоимости',{exact:true}).click();
 await dialog.getByRole('button',{name:'Сравнить стоимость'}).click();
 const adjustment=dialog.locator('[data-quote-adjustment]');
 await expect(adjustment).toContainText(/Себестоимость · 3\s950,00 ₽ → 3\s950,00 ₽/);
 await expect(adjustment).toContainText(/Прогноз прибыли · 3\s300,00 ₽ → 3\s300,00 ₽/);
 await dialog.getByRole('button',{name:'Подобрать цену',exact:true}).click();
 await dialog.getByText('Объём для сравнения цены',{exact:true}).click();
 await dialog.getByLabel('Оплачиваемый объём всего КП, п.м.').fill('5');
 await dialog.getByLabel('Окон в этом КП, шт.').fill('2');
 await dialog.getByLabel('Целевая маржинальность, %',{exact:true}).fill('50');
 const proposal=dialog.locator('[data-price-proposal]');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('7900');
 await expect(dialog.getByRole('spinbutton',{name:'За оплачиваемый п.м., ₽',exact:true})).toHaveValue('1580');
 await expect(dialog.getByRole('spinbutton',{name:'За окно в КП, ₽',exact:true})).toHaveValue('3950');
 await expect(dialog.getByRole('button',{name:'Открыть затраты заказа',exact:true})).toContainText(/Себестоимость · 3\s950,00 ₽/);
 await expect(proposal.locator('[data-price-row]').filter({has:page.getByText('Прогноз прибыли',{exact:true})})).toContainText(/3\s950,00 ₽/);
 await expect(proposal.getByText('Комиссия',{exact:true})).toHaveCount(0);
 await expect(proposal).toContainText(/Зафиксированное КП №1 · 7\s250,00 ₽/);
 const unchanged=await read();
 expect(unchanged.importedCostsV1).toEqual([['Зарплата монтажника','п.м.',5,350],['Пена закупка','балл.',4,550]]);
 expect(unchanged.quoteDraftsV1).toEqual(order.quoteDraftsV1);
 await dialog.getByRole('button',{name:'Применить к черновику КП'}).click();
 const stored=await read();
 expect(stored.importedCostsV1).toEqual(unchanged.importedCostsV1);
 expect(stored.quoteVersionsV1).toEqual(order.quoteVersionsV1);
 expect(stored.quoteDraftsV1.simple).toEqual(order.quoteDraftsV1.simple);
 expect(stored.quoteDraftsV1.extended.map(r=>r.slice(0,3))).toEqual(order.quoteDraftsV1.extended.map(r=>r.slice(0,3)));
 expect(stored.quoteDraftsV1.extended.reduce((sum,row)=>sum+Math.round(row[2]*row[3]*100),0)).toBe(790000);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual([]);
 await dialog.getByRole('button',{name:'Подобрать цену',exact:true}).click();
 await dialog.getByLabel('Цена заказчику, ₽',{exact:true}).fill('9000');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('9000');
 expect((await read()).quoteVersionsV1[0].total).toBe(7250);
 expect(await read()).toEqual(stored);
 await dialog.getByRole('button',{name:'К позициям КП',exact:true}).click();
 await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
 await dialog.getByLabel('Версия КП для PDF').selectOption('1');
 const customerDocument=await page.evaluate(()=>{
  const printed=[], original=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){printed.push(text);return original.call(this,text,...args);};
  try{
   Array.from(document.querySelectorAll('dialog[open] button')).find(e=>e.textContent==='Открыть предпросмотр').click();
  }finally{CanvasRenderingContext2D.prototype.fillText=original;}
  return printed.join(' ');
 });
 expect(customerDocument).toMatch(/Пена по смете балл\. 5 650 3250/);
 expect(customerDocument).toContain('7250.00');
 expect(customerDocument).not.toMatch(/закупк|зарплата|себестоимость|прибыль|комиссия/i);
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const overview=card.locator('#oc-pricing-summary[data-saved-pricing]');
 await expect(overview).toContainText(/Сохранённая цена\s*7\s900/);
 await expect(overview).toContainText(/Прогноз прибыли\s*3\s950/);
 await expect(overview).toContainText(/Маржинальность\s*50/);
 await expect(card.locator('[data-commercial-draft]')).toHaveCount(0);
 expect((await read()).quoteDraftsV1).toEqual(stored.quoteDraftsV1);
 expect((await read()).quoteVersionsV1).toEqual(stored.quoteVersionsV1);
});

test('a generated simple quote can be edited independently of its source rows and internal metres',async({page})=>{
 const extended=[['Монтаж','п.м.',5,800],['Пена','шт.',2,500]];
 const simple=[['Первый черновик','усл.',1,42]];
 const customerFormV1=[{name:'Монтаж',unit:'п.м.',role:'slopes:metres'},{name:'Пена',unit:'шт.',role:'slopes'}];
 const {card,dialog,read,order}=await openIndependentEstimates(page,{
  quoteDraftsV1:{mode:'extended',simple,extended,customerFormV1,vat:0}
 });
 const quote=await expandCalculation(card,'quote');
 await quote.locator('[data-quote-actions] > summary').click();
 await quote.locator('[data-oc-route=kp]').click();
 await dialog.getByText('Две формы из продажной сметы',{exact:true}).click();
 const edit=dialog.getByRole('button',{name:'Редактировать как отдельное простое КП'});
 page.once('dialog',d=>d.dismiss());await edit.click();
 expect((await read()).quoteDraftsV1.simple).toEqual(simple);
 page.once('dialog',d=>d.accept());await edit.click();
 const line=dialog.locator('[data-quote-draft] > details').first();
 await line.locator('summary').click();
 await line.getByLabel('Количество',{exact:true}).fill('8');
 await line.getByLabel('Цена, ₽',{exact:true}).fill('900');
 await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 const saved=await read();
 expect(saved.quoteDraftsV1.simple).toEqual([['Откосы под ключ','п.м.',8,900]]);
 expect(await page.evaluate(o=>window.OtOrderPlanning.draftQuote(o).pricingVolumeV1.metres,saved)).toBe(8);
 expect(saved.quoteDraftsV1.extended).toEqual(extended);
 expect(saved.quoteVersionsV1).toEqual(order.quoteVersionsV1);
 expect(saved.importedCostsV1).toEqual(order.importedCostsV1);
});

test('commercial draft without approved version does not turn an unknown cost into full margin',async({page})=>{
 const {card}=await openIndependentEstimates(page,{importedCostsV1:[],quoteVersionsV1:[]});
 const live=card.locator('.cc-head');
 await expect(card.locator('[data-calc-section=quote] > summary .cc-current-source')).toHaveText('Черновик КП');
 await expect(card.locator('[data-calc-section=quote] > summary [data-cc=revenue]')).toHaveText(/7\s250 ₽/);
 await expect(live.locator('[data-cc=profit]')).toHaveText('—');
 await expect(live.locator('[data-cc=margin]')).toHaveText('—');
 await expect(card.locator('[data-oc-quote-history]')).toHaveCount(0);
});

test('older commercial editor preserves the draft saved by a second editor',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 await page.evaluate(()=>{
  const api=window.OtOrderPlanningUI;
  const open=api.open;
  api.open=(ctx,tab)=>{
   api.open=open;
   window.openSecondQuoteEditor=()=>open(ctx,'quote');
   return open(ctx,tab);
  };
 });
 await openPlan(card);
 await dialog.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await page.evaluate(()=>{window.openSecondQuoteEditor();});
 await expect(dialog).toHaveCount(2);
 const second=dialog.last();
 const foam=second.locator('[data-quote-draft] > details').filter({hasText:'Пена по смете'});
 await foam.locator('summary').click();
 await foam.getByLabel('Количество',{exact:true}).fill('7');
 await second.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 await expect(second.getByRole('status')).toContainText('Черновик сохранён');
 const latest=await read();
 expect(latest.quoteDraftsV1.extended[1][2]).toBe(7);
 await second.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(dialog).toHaveCount(1);
 await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 await expect(dialog.getByRole('status')).toContainText(/изменил(ся|ись)/);
 expect(await read()).toEqual(latest);
});

test('opening the other quote form on an older single-mode draft preserves its commercial rows',async({page})=>{
 const priceRows=[['Историческая продажная строка','шт.',2,215]];
 const {card,dialog,read}=await openIndependentEstimates(page,{
  quoteDraftsV1:{mode:'extended',extended:priceRows,vat:0},quoteVersionsV1:[]
 });
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await openPlan(card);
 await dialog.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await dialog.getByRole('button',{name:'Простое КП',exact:true}).click();
 await expect(dialog.locator('[data-quote-state]')).toContainText('Добавьте позиции КП');
 await dialog.getByRole('button',{name:'Расширенное КП',exact:true}).click();
 await expect(dialog.locator('[data-quote-draft]')).toContainText('Историческая продажная строка');
 expect((await read()).quoteDraftsV1.extended).toEqual(priceRows);
 expect(errors).toEqual([]);
});

test('price preview before the first sales row supports touch, precision input and cancellation at 320px',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 const {fixtures}=require('./ua04-reference-fixtures.cjs');
 const reference=fixtures.find(f=>f.key==='ternovka');
 const {card,dialog,read}=await openIndependentEstimates(page,{
  importedCostsV1:reference.cost,
  quoteDraftsV1:{mode:'simple',simple:[],extended:[],fee:0,vat:0},quoteVersionsV1:[]
 });
 const before=await read();
 await expandCalculation(card,'quote');
 const start=card.getByRole('button',{name:'Цена и маржинальность',exact:true});
 await expect(start).toHaveCount(1);
 await start.click();
 await expect(dialog).toHaveAccessibleName('Цена и маржинальность');
 const margin=dialog.getByRole('spinbutton',{name:'Целевая маржинальность, %',exact:true});
 const slider=dialog.getByRole('slider',{name:'Изменить маржинальность',exact:true});
 await margin.fill('37');
 await expect(slider).toHaveValue('37');
 const preview=dialog.locator('[data-price-proposal]');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('32496.03');
 await expect(preview).toContainText(/12\s023,53 ₽/);
 const basis=dialog.getByText('Объём для сравнения цены',{exact:true});
 await basis.click();
 await dialog.getByRole('button',{name:/Взять метраж откосов из замеров/}).click();
 await dialog.getByRole('button',{name:/Взять все окна из замеров/}).click();
 await expect(dialog.getByLabel('Оплачиваемый объём всего КП, п.м.')).toHaveValue('36.95');
 await expect(dialog.getByLabel('Окон в этом КП, шт.')).toHaveValue('7');
 await expect(dialog.getByLabel('За оплачиваемый п.м., ₽')).toHaveValue('879.46');
 await expect(dialog.getByLabel('За окно в КП, ₽')).toHaveValue('4642.29');
 await basis.click();
 await slider.press('ArrowRight');
 expect(Number(await margin.inputValue())).toBeGreaterThan(37);
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).not.toHaveValue('32496.03');
 await margin.fill('37.35');
 await expect(margin).toHaveValue('37.35');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('32677.57');
 await expect(dialog.getByRole('button',{name:'Добавить позиции КП'})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Применить к черновику КП'})).toHaveCount(0);
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await read()).toEqual(before);
 await Promise.all([page.waitForEvent('dialog').then(d=>d.dismiss()),page.goBack()]);
 await expect(dialog).toHaveCount(0);
 await expect(card.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
 expect(await read()).toEqual(before);
});

test('one pricing editor applies manual price, commission and inclusive VAT only to the sales draft',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 const before=await read();
 await openPricing(card);
 await dialog.getByRole('spinbutton',{name:'Цена заказчику, ₽',exact:true}).fill('12000');
 await dialog.getByText('Комиссия и НДС',{exact:true}).click();
 const commission=dialog.getByRole('spinbutton',{name:'Комиссия, %',exact:true});
 await commission.fill('10');
 await expect(dialog.getByRole('slider',{name:'Изменить комиссию',exact:true})).toHaveValue('10');
 await dialog.getByRole('spinbutton',{name:'НДС, %',exact:true}).fill('20');
 const preview=dialog.locator('[data-price-proposal]');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('12000');
 for(const [label,amount] of [['Комиссия',/1\s200,00 ₽/],['Включённый НДС',/2\s000,00 ₽/],['Прогноз прибыли',/5\s650,00 ₽/]]){
  await expect(preview.locator('[data-price-row]').filter({has:page.getByText(label,{exact:true})})).toContainText(amount);
 }
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Применить к черновику КП',exact:true}).click();
 await expect(dialog).toHaveAccessibleName('Коммерческое предложение');
 const saved=await read();
 expect(saved.quoteDraftsV1).toMatchObject({fee:10,vat:20,mode:'extended',simple:before.quoteDraftsV1.simple});
 expect(saved.quoteDraftsV1.extended.map(r=>r.slice(0,3))).toEqual(before.quoteDraftsV1.extended.map(r=>r.slice(0,3)));
 expect(saved.quoteDraftsV1.extended.reduce((sum,r)=>sum+Math.round(r[2]*r[3]*100),0)).toBe(1200000);
 expect(saved.quoteVersionsV1).toEqual(before.quoteVersionsV1);
 expect(saved.importedCostsV1).toEqual(before.importedCostsV1);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual([]);
 await dialog.getByRole('button',{name:'Подобрать цену',exact:true}).click();
 await expect(dialog).toHaveAccessibleName('Цена и маржинальность');
 await dialog.getByText('Комиссия и НДС',{exact:true}).click();
 await expect(commission).toHaveValue('10');
 await expect(dialog.getByRole('spinbutton',{name:'НДС, %',exact:true})).toHaveValue('20');
 await dialog.getByRole('spinbutton',{name:'Целевая маржинальность, %',exact:true}).fill('90');
 await expect(preview).toContainText(/меньше 100%/);
 expect(await read()).toEqual(saved);
 await dialog.getByRole('button',{name:'К позициям КП',exact:true}).click();
 await dialog.getByText('История корректировок · 1',{exact:true}).click();
 page.once('dialog',d=>d.accept());
 await dialog.getByRole('button',{name:'Отменить последнюю корректировку',exact:true}).click();
 expect(await read()).toEqual(saved);
 await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 const restored=await read();
 expect(restored.quoteDraftsV1).toMatchObject(before.quoteDraftsV1);
 expect(restored.quoteDraftsV1.adjustments[0].undone).toBe(true);
 expect(restored.quoteVersionsV1).toEqual(before.quoteVersionsV1);
});

test('stale pricing preview refuses to apply after a second editor saves new internal costs',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 await page.evaluate(()=>{
  const api=window.OtOrderPlanningUI;
  const open=api.open;
  api.open=(ctx,tab)=>{
   api.open=open;
   window.openSecondCostEditor=()=>open(ctx,'plan');
   return open(ctx,tab);
  };
 });
 await openPricing(card);
 await dialog.getByLabel('Целевая маржинальность, %',{exact:true}).fill('50');
 await expect(dialog.getByLabel('Цена заказчику, ₽',{exact:true})).toHaveValue('6300');
 await page.evaluate(()=>window.openSecondCostEditor());
 await expect(dialog).toHaveCount(2);
 const second=dialog.last();
 const foam=second.locator('[data-cost-row]').filter({hasText:'Пена закупка'});
 await foam.locator('summary').click();
 await foam.getByLabel('Цена, ₽',{exact:true}).fill('600');
 await second.getByRole('button',{name:'Предпросмотр плановых затрат'}).click();
 await second.getByRole('button',{name:'Сохранить плановые затраты'}).click();
 const saved=await read();
 expect(saved.importedCostsV1[1]).toEqual(['Пена закупка','балл.',3,600]);
 await second.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(dialog).toHaveCount(1);
 await dialog.getByRole('button',{name:'Применить к черновику КП',exact:true}).click();
 await expect(dialog).toHaveAccessibleName('Цена и маржинальность');
 await expect(dialog.getByRole('status').filter({hasText:/изменились/})).toBeVisible();
 expect(await read()).toEqual(saved);
});

test('returning to pricing refreshes the inherited price and preserves an explicitly typed scenario',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 const before=await read();
 const manual=dialog.getByLabel('Цена заказчику, ₽',{exact:true});
 const returnToPricing=dialog.getByRole('button',{name:'Подобрать цену',exact:true});
 async function changeSaleRate(rate){
  await dialog.getByRole('button',{name:'К позициям КП',exact:true}).click();
  const foam=dialog.locator('[data-quote-draft] > details').filter({hasText:'Пена по смете'});
  await foam.locator('summary').click();
  await foam.getByLabel('Цена, ₽',{exact:true}).fill(rate);
  await returnToPricing.click();
 }
 await openPricing(card);
 await expect(manual).toHaveValue('7250');
 await changeSaleRate('700');
 await expect(manual).toHaveValue('7500');
 await manual.fill('8500');
 await changeSaleRate('720');
 await expect(manual).toHaveValue('8500');
 expect(await read()).toEqual(before);
});

test('an approved partial quote without a commercial quantity never uses the entire measured order for unit prices',async({page})=>{
 const {card}=await openIndependentEstimates(page,{
  quoteDraftsV1:{mode:'extended',simple:[],extended:[],fee:0,vat:0},
  quoteVersionsV1:[{version:1,mode:'extended',rows:[['Панель по КП','шт.',3,1500]],total:4500,fee:0,vat:0}]
 });
 const overview=card.locator('#oc-calculation-overview');
 await expect(overview).toContainText('7 шт. · 2 группы');
 await expect(card.locator('.cc-current-source')).toHaveText('Утверждённое КП №1');
 const quote=await expandCalculation(card,'quote');
 const history=quote.locator('[data-oc-quote-history]');
 await history.locator(':scope > summary').click();
 const pricing=history.locator('#oc-pricing-summary');
 await expect(pricing).toContainText(/Утверждённое КП\s*4\s500/);
 await expect(pricing).not.toContainText('Цена за п.м.');
 await expect(pricing).not.toContainText('Средняя цена за окно');
});

test('saving target margin before sales rows survives reopening and reload, while closing cancels later edits',async({page})=>{
 const {fixtures}=require('./ua04-reference-fixtures.cjs');
 const reference=fixtures.find(f=>f.key==='ternovka');
 const {card,dialog,read}=await openIndependentEstimates(page,{
  importedCostsV1:reference.cost,
  quoteDraftsV1:{mode:'simple',simple:[],extended:[],fee:0,vat:0},quoteVersionsV1:[]
 });
 const before=await read(), journal=await page.evaluate(()=>window.otDatabaseSnapshot().journal);
 const margin=dialog.getByLabel('Целевая маржинальность, %',{exact:true});
 const price=dialog.getByLabel('Цена заказчику, ₽',{exact:true});
 const close=dialog.getByRole('button',{name:'Закрыть',exact:true});
 await openPricing(card);
 await expect(margin).toBeVisible();await expect(price).toBeVisible();
 await margin.fill('37');
 expect(Number(await price.inputValue())).toBe(32496.03);
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Сохранить расчёт',exact:true}).click();
 const saved=await read();
 expect(saved).not.toEqual(before);
 expect(saved.quoteDraftsV1).toEqual(before.quoteDraftsV1);
 expect(saved.quoteVersionsV1).toEqual(before.quoteVersionsV1);
 expect(saved.importedCostsV1).toEqual(before.importedCostsV1);
 expect(saved.windowTypes).toEqual(before.windowTypes);
 await close.click();
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(card.locator('[data-oc-quote-history] [data-saved-pricing]')).toContainText(/32\s496,03/);
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await expect(card.locator('#oc-profit')).not.toContainText(/32\s496,03/);
 await expect(card.locator('[data-oc-quote-history]')).toBeHidden();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openPricing(card);
 expect(Number(await margin.inputValue())).toBe(37);
 expect(Number(await price.inputValue())).toBe(32496.03);
 await price.fill('30000.01');
 expect(Number(await margin.inputValue())).toBeCloseTo((30000.01-20472.5)*100/30000.01,2);
 await margin.fill('50');
 expect(Number(await price.inputValue())).toBe(40945);
 await Promise.all([page.waitForEvent('dialog').then(d=>d.dismiss()),close.click()]);
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 await openPricing(card);
 expect(Number(await margin.inputValue())).toBe(37);
 expect(Number(await price.inputValue())).toBe(32496.03);
 expect(await read()).toEqual(saved);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual(journal);
});

test('mobile calculation separates live draft, saved price and approved quote without writing data',async({page})=>{
 await page.setViewportSize({width:320,height:780});
 const {card,read}=await openIndependentEstimates(page,{
  pricingScenarioV1:{activeMode:'extended',extended:{method:'manual',value:9100,fee:0,vat:0}},
  quoteVersionsV1:[{version:1,mode:'extended',rows:[['Монтаж','п.м.',5,1080]],total:5400,fee:0,vat:0}]
 });
 const before=await read(), journal=await page.evaluate(()=>window.otDatabaseSnapshot().journal);
 const live=card.locator('.cc-head'), history=card.locator('[data-oc-quote-history]');
 await expect(card.locator('[data-calc-section=quote] > summary .cc-current-source')).toHaveText('Черновик КП');
 await expect(card.locator('[data-calc-section=quote] > summary [data-cc=revenue]')).toHaveText(/7\s250 ₽/);
 await expect(live.locator('[data-cc=margin]')).toHaveText('56,55 %');
 await expect(live).not.toContainText(/9\s100|5\s400/);
 await expect(history).not.toHaveAttribute('open','');
 await expect(history.locator('[data-saved-pricing]')).toBeHidden();
 const quote=await expandCalculation(card,'quote');
 await expect(quote.getByRole('button',{name:'Цена и маржинальность',exact:true})).toBeVisible();
 await expect(card.locator('.vc-nav')).toHaveCount(0);
 expect((await live.boundingBox()).y).toBeLessThan((await quote.boundingBox()).y);
 const rate=card.locator('[data-cc-field="quote-0-3"]');
 await rate.fill('900');
 await expect(card.locator('[data-calc-section=quote] > summary [data-cc=revenue]')).toHaveText(/7\s750 ₽/);
 await history.locator(':scope > summary').press('Enter');
 await expect(history.locator('[data-saved-pricing]')).toBeVisible();
 await expect(history.locator('[data-saved-pricing]')).toContainText(/Сохранённая цена\s*9\s100 ₽/);
 await history.getByText('Сверить с утверждённым КП',{exact:true}).click();
 await expect(history.getByText(/5\s400 ₽/)).toBeVisible();
 await expect(card.locator('[data-calc-section=quote] > summary [data-cc=revenue]')).toHaveText(/7\s750 ₽/);
 expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
 expect(await read()).toEqual(before);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual(journal);
});

test('manual sales price with kopecks updates a negative margin and keeps each quote form independent',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 const before=await read();
 const price=dialog.getByLabel('Цена заказчику, ₽',{exact:true});
 const margin=dialog.getByLabel('Целевая маржинальность, %',{exact:true});
 const save=dialog.getByRole('button',{name:'Сохранить расчёт',exact:true});
 const quote=dialog.getByRole('button',{name:'К позициям КП',exact:true});
 const pricing=dialog.getByRole('button',{name:'Подобрать цену',exact:true});
 await openPricing(card);
 await price.fill('2100.25');
 expect(Number(await margin.inputValue())).toBeCloseTo((2100.25-3150)*100/2100.25,2);
 await save.click();
 await quote.click();
 await dialog.getByRole('button',{name:'Простое КП',exact:true}).click();
 await pricing.click();
 expect(Number(await price.inputValue())).toBe(7250);
 await margin.fill('50');
 expect(Number(await price.inputValue())).toBe(6300);
 await save.click();
 await quote.click();
 await dialog.getByRole('button',{name:'Расширенное КП',exact:true}).click();
 await pricing.click();
 expect(Number(await price.inputValue())).toBe(2100.25);
 expect(Number(await margin.inputValue())).toBeCloseTo((2100.25-3150)*100/2100.25,2);
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 const saved=await read();
 for(const key of ['simple','extended'])expect(saved.quoteDraftsV1[key]).toEqual(before.quoteDraftsV1[key]);
 expect(saved.quoteVersionsV1).toEqual(before.quoteVersionsV1);
 expect(saved.importedCostsV1).toEqual(before.importedCostsV1);
});

test('manual pricing with unknown cost persists the price and leaves the margin undefined',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page,{importedCostsV1:[],quoteVersionsV1:[]});
 const price=dialog.getByLabel('Цена заказчику, ₽',{exact:true});
 const margin=dialog.getByLabel('Целевая маржинальность, %',{exact:true});
 await openPricing(card);
 await price.fill('1275.41');
 await expect(margin).toHaveValue('');
 await expect(dialog.locator('[data-price-row]').filter({hasText:'Прогноз прибыли'})).toContainText('—');
 await dialog.getByRole('button',{name:'Сохранить расчёт',exact:true}).click();
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openPricing(card);
 expect(Number(await price.inputValue())).toBe(1275.41);
 await expect(margin).toHaveValue('');
 expect((await read()).importedCostsV1).toEqual([]);
});

test('price selected before the first quote row can be saved on back from the quote positions screen',async({page})=>{
 await page.setViewportSize({width:360,height:580});
 const {card,dialog,read}=await openIndependentEstimates(page,{
  importedCostsV1:[['Материалы и работы','компл.',1,4476.8]],
  quoteDraftsV1:{mode:'simple',simple:[],extended:[],fee:0,vat:0},quoteVersionsV1:[]
 });
 const margin=dialog.getByLabel('Целевая маржинальность, %',{exact:true});
 const price=dialog.getByLabel('Цена заказчику, ₽',{exact:true});
 await openPricing(card);
 await margin.click();
 await page.keyboard.type('50');
 await expect(margin).toHaveValue('50');
 await expect(price).toHaveValue('8953.6');
 await margin.fill('87.58');
 await expect(price).toHaveValue('36045.09');
 const before=await read();
 await dialog.getByRole('button',{name:'Добавить позиции КП',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Сохранить расчёт',exact:true})).toBeVisible();
 await Promise.all([
  page.waitForEvent('dialog').then(d=>{expect(d.message()).toMatch(/сохранить расчёт/i);return d.accept();}),
  page.goBack()
 ]);
 await expect(page).toHaveURL(/#order-independent-estimates$/);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openPricing(card);
 await expect(margin).toHaveValue('87.58');
 await expect(price).toHaveValue('36045.09');
 const saved=await read();
 expect(saved.quoteDraftsV1).toEqual(before.quoteDraftsV1);
 expect(saved.quoteVersionsV1).toEqual(before.quoteVersionsV1);
 expect(saved.importedCostsV1).toEqual(before.importedCostsV1);
});

test('a concurrent pricing save keeps the newer scenario when an older editor tries to replace it',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page);
 const before=await read();
 await page.evaluate(()=>{
  const api=window.OtOrderPlanningUI,open=api.open;
  api.open=(ctx,tab)=>{
   api.open=open;
   window.openSecondPricingEditor=()=>open(ctx,'pricing');
   return open(ctx,tab);
  };
 });
 await openPricing(card);
 await dialog.getByLabel('Целевая маржинальность, %',{exact:true}).fill('30');
 await page.evaluate(()=>window.openSecondPricingEditor());
 const second=dialog.last();
 await second.getByLabel('Цена заказчику, ₽',{exact:true}).fill('4242.42');
 await second.getByRole('button',{name:'Сохранить расчёт',exact:true}).click();
 const saved=await read();
 expect(saved).not.toEqual(before);
 expect(saved.quoteDraftsV1).toEqual(before.quoteDraftsV1);
 await second.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(dialog).toHaveCount(1);
 await dialog.getByRole('button',{name:'Сохранить расчёт',exact:true}).click();
 await expect(dialog.getByRole('status').filter({hasText:/расчёт изменился/i})).toBeVisible();
 expect(await read()).toEqual(saved);
});

test('the pricing editor cannot save to an archived order or its quote',async({page})=>{
 const {card,dialog,read}=await openIndependentEstimates(page,{archived:true});
 const before=await read();
 await openPricing(card);
 await dialog.getByLabel('Цена заказчику, ₽',{exact:true}).fill('1200.23');
 for(const name of ['Сохранить расчёт','Применить к черновику КП']){
  await dialog.getByRole('button',{name,exact:true}).click();
  await expect(dialog.getByRole('status').filter({hasText:/карточка заказа изменилась/i})).toBeVisible();
  expect(await read()).toEqual(before);
 }
});
