const {test,expect}=require('@playwright/test');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
test('synthetic Prometey Multi-AI import preview, confirmation and export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const draft={version:1,data:[{name:'Прометей UI синтетический',w:[[1700,1200,180,3,200,220]],windowLabels:['Актовый зал'],windowSegments:[[[[800,180],[900,180]],null,null]],windowPlanning:[{length:0,depth:0,useProfile:true,allowance:100}],sills:[['Актовый зал','Danke',1200,300,3]],paidWorks:[{id:'paid-ui',name:'Ранее оплаченный монтаж',quantity:1,unit:'п.м.',amount:300}],cost:[['Сэндвич','лист',2,2200]],simple:[['Откосы','п.м.',10,1000]],extended:[['Монтаж','п.м.',10,800]],mode:'Расширенное',fee:16,vat:0,paid:0,format:2000}],cat:[]};
 await page.locator('#ot-module-nav [data-module=orders]').click();
 await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
 await page.getByRole('button',{name:'Импорт заказов из чата'}).click();
 const dialog=page.locator('dialog[open]');
 const input=dialog.getByRole('textbox',{name:'JSON расчёта заказа'});
 await input.fill(JSON.stringify({format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:draft}));
 await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Проверить расчёт'}).click();
 await expect(dialog).toContainText('Прометей UI синтетический');
 await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы'})).toBeEnabled();
 page.once('dialog',async confirmation=>{if(confirmation.type()==='confirm')await confirmation.accept();});
 await dialog.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const cardUrl=page.url();
 await page.locator('[data-oc-section=measure] [data-oc-route=windows]:visible').click();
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
 await expect(card.locator('#oc-profit')).toContainText(/20\s472,5 ₽/);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const overview=card.locator('#oc-calculation-overview');
 await expect(overview.getByRole('heading',{name:'Сводка расчёта'})).toBeVisible();
 await expect(overview).toContainText('7 шт. · 2 группы');
 await expect(overview).toContainText('36,95 п.м.');
 await expect(overview).toContainText('3 лист. · 21 дет.');
 await overview.getByText('Сверить все группы окон',{exact:true}).click();
 await expect(overview.getByRole('row')).toHaveCount(3);
 await expect(overview.getByRole('table')).toContainText(/1\s550 × 1\s800 × 280/);
 expect(find(await read())).toEqual(imported);
 await card.locator('[data-oc-section=analysis] [data-oc-route="section:analysis"]').click();
 await card.getByRole('button',{name:'Просчёт и прибыль',exact:true}).click();
 await active.getByText('Подбор продажной цены',{exact:true}).click();
 await active.getByText('Объём для сравнения цены',{exact:true}).click();
 await active.getByLabel('Оплачиваемый объём всего КП, п.м.').fill('36.95');
 await active.getByLabel('Окон в этом КП, шт.').fill('7');
 await active.getByLabel('Маржинальность или договорная цена').fill('37');
 await active.getByRole('button',{name:'Сравнить предлагаемую цену'}).click();
 await expect(active).toContainText(/Текущий черновик 32\s496,03 ₽ → 32\s496,03 ₽/);
 await active.getByRole('button',{name:'Применить к черновику цены'}).click();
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
 await comparison.locator('summary').click();
 expect(find(await read()).costCompareBaselineV1).toMatchObject({quoteCents:3249603,costCents:2047250,profitCents:1202353});
 await expect(comparison).toContainText(/Исходная плановая прибыль\s+12\s023,53 ₽/);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await card.locator('[data-oc-section=cost] [data-oc-route=plan]').first().click();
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
 await comparison.locator('summary').click();
 await expect(comparison).toContainText(/Экономия \/ перерасход\s+600 ₽/);
 await expect(card.locator('#oc-calculation')).toContainText(/Цена за п.м.\s+879,46 ₽/);
 await expect(card.locator('#oc-calculation')).toContainText(/Средняя цена за окно\s+4\s642,29 ₽/);
 expect(find(await read()).quoteVersionsV1).toEqual([saved]);
 expect((await read()).journal).toEqual(before.journal);
 await page.reload();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(comparison).toContainText(/Текущая себестоимость\s+19\s872,5 ₽/);
 await card.locator('[data-oc-route="section:analysis"]').click();
 await card.getByRole('button',{name:'Просчёт и прибыль',exact:true}).click();
 await active.getByText('Подбор продажной цены',{exact:true}).click();
 await active.getByLabel('Способ расчёта цены').selectOption('manual');
 await active.getByLabel('Маржинальность или договорная цена').fill('33000');
 await active.getByRole('button',{name:'Сравнить предлагаемую цену'}).click();
 await expect(active).toContainText(/32\s496,03 ₽ → 33\s000,00 ₽/);
 await active.getByRole('button',{name:'Применить к черновику цены'}).click();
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
 await card.getByRole('tab',{name:'Финансы',exact:true}).click();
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
 const costs=overview.locator('[data-calc-costs]');
 await expect(costs.locator(':scope > summary > b')).toContainText(/86\s185,25 ₽/);
 for(const [id,title,match] of [
  ['labour','Зарплата','Монтаж откосов'],
  ['materials','Материалы и сэндвич','Сэндвич 2000×3000'],
  ['extras','Прочие расходы','Доставка'],
 ]){
  const group=costs.locator('[data-cost-group="'+id+'"]'), heading=group.locator('summary');
  await expect(heading).toContainText(title);
  expect(await heading.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
  await expect(group.getByText(match,{exact:false})).toBeHidden();
  await heading.press('Enter');
  await expect(group.getByText(match,{exact:false})).toBeVisible();
  await heading.click();
  await expect(group.getByText(match,{exact:false})).toBeHidden();
 }
 await expect(costs.locator('[data-cost-group=unassigned]')).toHaveCount(0);
 await overview.getByText('Линейные позиции утверждённого КП',{exact:true}).click();
 for(const volume of ['41,4 п.м.','60,6 п.м.','16,2 п.м.'])await expect(overview.getByText(volume,{exact:true})).toBeVisible();
 expect(await overview.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await overview.getByRole('button',{name:'Открыть раскрой и плановые затраты'}).click();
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
 await page.locator('[data-orders-open="independent-estimates"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 return {order,card,dialog:page.locator('dialog[open][data-order-planning]'),
  read:()=>page.evaluate(()=>window.otDatabaseSnapshot().orders.find(o=>o.id==='independent-estimates'))};
}

test('procurement and wages change planned profit while commercial drafts and approved rows stay independent',async({page})=>{
 const {order,card,dialog,read}=await openIndependentEstimates(page);
 await card.locator('[data-oc-section=cost] [data-oc-route=plan]').first().click();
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
 await dialog.getByText('Объём для сравнения цены',{exact:true}).click();
 await dialog.getByLabel('Оплачиваемый объём всего КП, п.м.').fill('5');
 await dialog.getByLabel('Окон в этом КП, шт.').fill('2');
 await dialog.getByText('Подбор продажной цены',{exact:true}).click();
 await dialog.getByLabel('Маржинальность или договорная цена').fill('50');
 const proposal=dialog.locator('[data-price-proposal]');
 await expect(proposal).toContainText(/Текущий черновик 7\s250,00 ₽ → 7\s900,00 ₽/);
 await expect(proposal).toContainText(/за оплачиваемый п.м. · 1\s450,00 ₽ → 1\s580,00 ₽/);
 await expect(proposal).toContainText(/за окно в КП · 3\s625,00 ₽ → 3\s950,00 ₽/);
 const unchanged=await read();
 expect(unchanged.importedCostsV1).toEqual([['Зарплата монтажника','п.м.',5,350],['Пена закупка','балл.',4,550]]);
 expect(unchanged.quoteDraftsV1).toEqual(order.quoteDraftsV1);
 await dialog.getByRole('button',{name:'Применить к черновику цены'}).click();
 await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 const stored=await read();
 expect(stored.importedCostsV1).toEqual(unchanged.importedCostsV1);
 expect(stored.quoteVersionsV1).toEqual(order.quoteVersionsV1);
 expect(stored.quoteDraftsV1.simple).toEqual(order.quoteDraftsV1.simple);
 expect(stored.quoteDraftsV1.extended.map(r=>r.slice(0,3))).toEqual(order.quoteDraftsV1.extended.map(r=>r.slice(0,3)));
 expect(stored.quoteDraftsV1.extended.reduce((sum,row)=>sum+Math.round(row[2]*row[3]*100),0)).toBe(790000);
 await dialog.getByText('Подбор продажной цены',{exact:true}).click();
 await dialog.getByLabel('Способ расчёта цены').selectOption('manual');
 await dialog.getByLabel('Маржинальность или договорная цена').fill('9000');
 await expect(proposal).toContainText(/Зафиксированное КП №1 · 7\s250,00 ₽/);
 await expect(proposal).toContainText(/Текущий черновик 7\s900,00 ₽ → 9\s000,00 ₽/);
 expect(await read()).toEqual(stored);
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
 const overview=card.locator('[data-commercial-draft]');
 await expect(overview).toContainText(/Черновик продажной сметы\s*7\s900/);
 await expect(overview).toContainText(/Плановая прибыль по черновику\s*3\s950/);
 await expect(overview).toContainText(/Маржинальность по черновику\s*50/);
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
 await card.getByRole('button',{name:'Проверить позиции КП',exact:true}).click();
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
 const draft=card.locator('[data-commercial-draft]');
 await expect(draft).toContainText(/Черновик продажной сметы\s*7\s250/);
 await expect(draft).toContainText(/Плановая прибыль по черновику\s*—/);
 await expect(draft).toContainText(/Маржинальность по черновику\s*—/);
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
 await card.locator('[data-oc-section=cost] [data-oc-route=plan]').first().click();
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
 await card.locator('[data-oc-section=cost] [data-oc-route=plan]').first().click();
 await dialog.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await dialog.getByRole('button',{name:'Простое КП',exact:true}).click();
 await expect(dialog.locator('[data-quote-state]')).toContainText('Добавьте позиции КП');
 await dialog.getByRole('button',{name:'Расширенное КП',exact:true}).click();
 await expect(dialog.locator('[data-quote-draft]')).toContainText('Историческая продажная строка');
 expect((await read()).quoteDraftsV1.extended).toEqual(priceRows);
 expect(errors).toEqual([]);
});
