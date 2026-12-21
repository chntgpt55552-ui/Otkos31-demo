const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
async function openCardFinance(page){
 const button=page.locator('#oc-tab-finance');
 if(await button.getAttribute('aria-expanded')!=='true')await chooseCardView(page,'transactions');
 await expect(button).toHaveAccessibleName('Транзакции');
 await expect(button).toHaveAttribute('aria-expanded','true');
}
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});

async function expandCardSection(section){
 if(await section.getAttribute('open')===null)await section.locator(':scope > summary').click();
}
async function showCalculationBlock(page,key){
 const section=page.locator('#oc-sheet [data-calc-section="'+key+'"]');
 await expandCardSection(section);
 return section;
}
async function openMeasurementRoute(page,route){
 const measure=await showCalculationBlock(page,'measure');
 await measure.locator('[data-oc-route="'+route+'"]').click();
}
async function openEstimate(page){
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const analysis=await showCalculationBlock(page,'analysis');
 await analysis.getByRole('button',{name:'Просчёт и прибыль',exact:true}).click();
}
async function openQuoteTerms(page){
 const quote=await showCalculationBlock(page,'quote');
 await expandCardSection(quote.locator('[data-quote-actions]'));
 await quote.locator('[data-oc-route="kp"]').click();
}
async function expectInlineLedger(page){
 await expect(page.locator('#ot-order-card #az-app.az-inline')).toBeVisible();
 await expect(page.locator('#oc-operation-menu')).toHaveCount(1);
}
async function openCardOperation(page,route){
 await expectInlineLedger(page);
 const menu=page.locator('#oc-operation-menu');
 await expandCardSection(menu);
 await menu.locator('[data-oc-route="'+route+'"]').click();
}

test('mobile navigation and calendar',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const nav=page.locator('#ot-module-nav');
 await nav.locator('[data-ux-more]').click();
 await page.locator('#ot-ux-more-menu [data-ux-target=home]').click();
 await expect(page.locator('#ot-module-page')).toBeVisible();
 await expect(page.locator('.home-cal-grid button')).toHaveCount(new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate());
 await expect(page.locator('#ot-module-page')).not.toContainText('Ошибка главного экрана');
 for(const id of ['finance','stock','directories','home','orders']){
 if(id==='home'||id==='directories'){
  await nav.locator('[data-ux-more]').click();
  await page.locator('#ot-ux-more-menu [data-ux-target='+id+']').click();
 }else await nav.locator('[data-module='+id+']').click();
 await expect(nav.locator('[data-module='+id+']')).toHaveAttribute('aria-current','true');
 }
 await expect(page.locator('#ot-module-page')).toBeHidden();
 expect(errors).toEqual([]);
});

test('order card and reminder survive reload',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const order=page.locator('[data-orders-open]').first();
 await expect(order).toBeVisible();
 const id=await order.getAttribute('data-orders-open');
 await order.click();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await page.locator('#oc-management > summary').click();
 await page.locator('#oc-reminders summary').click();
 await page.locator('#oc-reminders button').filter({hasText:'+ Напоминание'}).click();
 const dialog=page.locator('dialog[open]');
 await dialog.locator('input[type=text]').first().fill('Smoke reminder');
 await dialog.locator('input[type=datetime-local]').fill('2027-01-15T10:00');
 await dialog.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(page.locator('#oc-reminders')).toContainText('Smoke reminder');
 await page.reload();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await expect(page.locator('#oc-reminders')).toContainText('Smoke reminder');
 await page.goBack();
 await expect(page.locator('#ot-order-card')).toBeHidden();
 await expect(page.locator('[data-orders-open="'+id+'"]')).toBeVisible();
 expect(errors).toEqual([]);
});

test('order tree toggles and finance preview',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const row=page.locator('[data-orders-open]').first();
 await expect(row).toBeVisible();
 const id=await page.locator('[data-orders-kids]:visible').first().getAttribute('data-orders-kids');
 const kids=page.locator('[data-orders-kids="'+id+'"]');
 const initial=await kids.textContent();
 await kids.click();
 await expect(kids).not.toHaveText(initial);
 await kids.click();
 await expect(kids).toHaveText(initial);
 const finance=page.locator('[data-orders-finance="'+id+'"]');
 await finance.click();
 await expect(page.locator('#az-app')).toHaveClass(/az-on/);
 await page.goBack();
 await expect(finance).toBeVisible();
 expect(errors).toEqual([]);
});

test('transaction editor opens and browser back cancels',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await openCardOperation(page,'quick:payment');
 await expect(page.locator('#az-modal')).toHaveClass(/az-visible/);
 await expect(page.locator('#az-modal-content #az-name')).toBeVisible();
 await page.goBack();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await expectInlineLedger(page);
 await expect(page.locator('#ot-order-card')).toBeVisible();
 expect(errors).toEqual([]);
});

test('PWA service worker and offline reload',async({page,context})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready});
 await page.reload();
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);
 try{
 await page.reload();
 expect(await page.evaluate(()=>typeof window.workAnalytics)).toBe('function');
 await page.locator('#ot-module-nav [data-ux-more]').click();
 await page.locator('#ot-ux-more-menu [data-ux-target=home]').click();
 await expect(page.locator('.home-cal-grid button').first()).toBeVisible();
 await expect(page.locator('#ot-module-page')).not.toContainText('Ошибка главного экрана');
 }finally{await context.setOffline(false)}
});

test('flat ledger separates accruals and payments',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 const headings=page.locator('#az-content .az-flat-heading');
 for(const name of ['Начисленная стоимость работ','Оплаты заказчиков','Начисления зарплаты','Выплаты зарплаты']){
 await expect(headings.filter({hasText:name})).toHaveCount(1);
 }
 await expect(headings.filter({hasText:/^Доходы/})).toHaveCount(0);
 await expect(headings.filter({hasText:/^Расходы/})).toHaveCount(0);
});

test('work analytics uses actual execution and only directly linked costs',async({page})=>{
 const key = 'otkos31_orders_alzex_one_journal_v1';
 await page.addInitScript(key=>{
  const first = {orderId:'analytics-a',date:'2026-11-20'};
  const second = {orderId:'analytics-b',date:'2026-11-21'};
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders:[
   {id:first.orderId,name:'Первый заказ',parent:null,status:'В работе'},
   {id:second.orderId,name:'Второй заказ',parent:null,status:'В работе'},
  ],journal:[
   {...first,id:'work-a',kind:'accrual',name:'Откосы',unit:'п/м',amount:1000,done:true},
   {...first,id:'discount',kind:'orderDiscount',workId:'work-a',amount:100,done:true},
   {...first,id:'wage',kind:'salaryPlan',workId:'work-a',amount:200,done:true},
   {...first,id:'material',kind:'stockOut',workId:'work-a',amount:50,stockCost:50,done:true},
   {...first,id:'direct',kind:'expense',workId:'work-a',amount:20,paid:true},
   {...first,id:'common',kind:'expense',amount:300,paid:true},
   {...first,id:'receipt',kind:'payment',amount:800,paid:true},
   {...first,id:'pay',kind:'salaryPay',amount:200,paid:true},
   {...second,id:'work-b',kind:'accrual',name:'Откосы',unit:'п/м',qty:4,amount:400,done:false},
   {...second,id:'stage',kind:'salaryPlan',workId:'work-b',stageId:'partial',qty:2,amount:60,done:true},
   {...second,id:'work-c',kind:'accrual',name:'Откосы',unit:'шт',amount:500,done:true},
   {...second,id:'missing-cost',kind:'stockOut',workId:'work-c',amount:50,done:true},
  ]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 const journalBefore = await page.evaluate(key=>localStorage.getItem(key),key);
 await page.locator('#ot-module-nav [data-module=finance]').click();
 const heading = page.getByText('Аналитика по видам работ',{exact:true});
 await heading.click();
 const report = heading.locator('..');
 const metres = report.locator('section',{has:page.getByText('Откосы · п/м',{exact:true})});
 await expect(metres).toContainText(/Стоимость работ: 1\s300,00\s₽/);
 await expect(metres).toContainText(/Начислено за выполнение: 1\s100,00\s₽/);
 await expect(metres).toContainText(/Результат по прямым затратам: 770,00\s₽/);
 const pieces = report.locator('section',{has:page.getByText('Откосы · шт',{exact:true})});
 await expect(pieces).toContainText('Результат по прямым затратам: нет себестоимости списания');
 expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(journalBefore);
});

test('flat ledger subtotals reconcile with individual rows',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 const groups=page.locator('#az-content .az-flat-group');
 const parse=s=>Math.round(Number(s.replace(/[^0-9,.]/g,'').replace(',','.'))*100);
 for(const name of ['Начисленная стоимость работ','Оплаты заказчиков','Начисления зарплаты','Выплаты зарплаты']){
 const group=groups.filter({has:page.locator('.az-flat-heading').filter({hasText:name})});
 await expect(group).toHaveCount(1);
 const amounts=await group.locator('.az-tx .az-amount').allTextContents();
 const subtotal=parse(await group.locator('.az-flat-heading .az-num').textContent());
 expect(subtotal).toBe(amounts.reduce((a,v)=>a+parse(v),0));
 }
});

test('pending payment can be created and edited',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await openCardOperation(page,'quick:payment');
 await page.locator('#az-name').selectOption({index:1});
 await page.locator('#az-amount').fill('1234.56');
 await page.locator('#az-comment').fill('Smoke payment persistence');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await page.locator('#az-app [data-mode=list]').click();
 const row=page.locator('.az-tx').filter({hasText:/1[^0-9]*234[,.]56/}).first();
 await expect(row).toBeVisible();
 await row.locator('.az-grow').click();
 await expect(page.locator('#az-comment')).toHaveValue('Smoke payment persistence');
 await page.locator('#az-amount').fill('1235.67');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await page.reload();
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 const savedRow=page.locator('.az-tx').filter({hasText:/1[^0-9]*235[,.]67/}).first();
 await expect(savedRow).toBeVisible();
 const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await snapshot();
 await savedRow.locator('.az-grow[data-edit]').click();
 await expect(page.locator('#az-comment')).toHaveValue('Smoke payment persistence');
 await page.reload();
 await expect(page.locator('#az-modal')).toHaveClass(/az-visible/);
 await expect(page.locator('#az-comment')).toHaveValue('Smoke payment persistence');
 await page.locator('#az-amount').fill('3333');
 await page.goBack();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await expectInlineLedger(page);
 await expect(page.locator('#oc-tab-finance')).toHaveAttribute('aria-expanded','true');
 expect(await snapshot()).toEqual(before);
});

test('pending payment persists after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await openCardOperation(page,'quick:payment');
 const before=await page.locator('#oc-summary').innerText();
 const name=page.locator('#az-name');
 await name.selectOption({index:1});
 await page.locator('#az-amount').fill('1234.56');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await page.locator('#az-app [data-mode=list]').click();
 const payment=page.locator('.az-flat-group').filter({has:page.locator('.az-flat-heading').filter({hasText:'Оплаты заказчиков'})});
 const row=payment.locator('.az-tx').filter({hasText:/1\s?234[,.]56/});
 await expect(row).toHaveCount(1);
 expect(await page.locator('#oc-summary').innerText()).toBe(before);
 await page.reload();
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 await expect(row).toHaveCount(1);
 await row.locator('.az-grow[data-edit]').click();
 await expect(page.locator('#az-modal')).toHaveClass(/az-visible/);
 await page.locator('#az-amount').fill('2345.67');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await expect(row).toHaveCount(0);
 await expect(payment.locator('.az-tx').filter({hasText:/2\s?345[,.]67/})).toHaveCount(1);
 expect(await page.locator('#oc-summary').innerText()).toBe(before);
});

test('posted payment updates cash and debt exactly once',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await openCardFinance(page);
 await openCardOperation(page,'quick:payment');
 const stat=async label=>Math.round(Number((await page.locator('#oc-summary .oc-stat').filter({hasText:label}).locator('b').innerText()).replace(/[^0-9,.]/g,'').replace(',','.'))*100);
 const received=await stat('Получено'), debt=await stat('Мне должны');
 await page.locator('#az-name').selectOption({index:1});
 await page.locator('#az-amount').fill('1234.56');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 await page.locator('#az-app [data-mode=list]').click();
 const row=page.locator('.az-flat-group').filter({has:page.locator('.az-flat-heading').filter({hasText:'Оплаты заказчиков'})}).locator('.az-tx').filter({hasText:/1[^0-9]*234[,.]56/});
 await expect(row).toHaveCount(1);
 await row.locator('input[data-check]').check();
 await expect.poll(()=>stat('Получено')).toBe(received+123456);
 await expect.poll(()=>stat('Мне должны')).toBe(Math.max(0,debt-123456));
 await row.locator('.az-grow[data-edit]').click();
 await expect(page.locator('#az-modal')).toHaveClass(/az-visible/);
 const amount=page.locator('#az-amount');
 if(await amount.isEditable()){
 await amount.fill('2345.67');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-error')).not.toBeEmpty();
 await expect(page.locator('#az-modal')).toHaveClass(/az-visible/);
 }else{
 await expect(amount).not.toBeEditable();
 }
 await page.goBack();
 await expect.poll(()=>stat('Получено')).toBe(received+123456);
 await expect.poll(()=>stat('Мне должны')).toBe(Math.max(0,debt-123456));

});

test('release cache replaces obsolete app cache without touching unrelated caches',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const source=await (await page.request.get('http://127.0.0.1:8080/sw.js')).text();
 const cacheName=source.match(/const CACHE='([^']+)'/)?.[1];
 expect(cacheName).toMatch(/^otkos31-demo-/);
 await page.evaluate(async()=>{
 await caches.open('otkos31-demo-obsolete-test');
 await caches.open('unrelated-test');
 const reg=await navigator.serviceWorker.ready;
 await reg.unregister();
 });
 await page.reload();
 await expect.poll(()=>page.evaluate(async(name)=>{const keys=await caches.keys();return keys.includes(name)&&!keys.includes('otkos31-demo-obsolete-test')&&keys.includes('unrelated-test')},cacheName)).toBe(true);
});

test('profit drilldown uses standard financial tree and list',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await showCalculationBlock(page,'analysis');
 await page.getByRole('button',{name:'Детализация текущей прибыли',exact:true}).click();
 await expect(page.locator('#az-stats')).not.toContainText('операций');
 await expect(page.locator('#az-content .az-nodehead').first()).toBeVisible();
 await page.locator('#az-app [data-mode=list]').click();
 await expect(page.locator('#az-content .az-flat-group').first()).toBeVisible();
 await page.locator('#ot-clear-branch').click();
 await expect(page.locator('#az-stats')).toContainText('Получено');
 expect(errors).toEqual([]);
});

test('original transaction status opens partial execution dialog without posting on cancel',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const work=await page.evaluate(()=>window.otStockJournal().find(t=>t.kind==='accrual'&&!t.done&&Number(t.qty)>0));
 expect(work).toBeTruthy();
 await page.locator('[data-orders-open="'+work.orderId+'"]').click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+work.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 const dialog=page.locator('dialog[open]');
 await expect(dialog).toContainText('Подтверждение исполнения');
 await expect(dialog).toContainText('Бригада');
 await dialog.getByRole('button',{name:'Частично',exact:true}).click();
 await expect(dialog.getByLabel('Объём работ за этап')).toHaveValue('');
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 expect(await page.evaluate(id=>window.otStockJournal().find(t=>t.id===id).done,work.id)).toBeFalsy();
});

test('partial execution posts wage and persists after reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(()=>{const key='otkos31_tx_directories_v1';const d=JSON.parse(window.otStorage.getItem(key)||'{}');d.brigadesV1=[{id:'test-crew',name:'Тестовая бригада',leader:'Монтажник',members:['Монтажник'],date:'2026-11-27',archived:false}];window.otStorage.setItem(key,JSON.stringify(d));});
 const work=await page.evaluate(()=>window.otStockJournal().find(t=>t.kind==='accrual'&&!t.done&&Number(t.qty)>0));
 await page.locator('[data-orders-open="'+work.orderId+'"]').click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+work.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 const dialog=page.locator('dialog[open]');
 await dialog.locator('select').selectOption('test-crew');
 await dialog.getByLabel('Объём работ за этап').fill(String(work.qty/2));
 await dialog.getByLabel('Тариф этапа').fill('300');
 page.on('dialog',async d=>{if(d.type()==='confirm')await d.accept();else await d.dismiss();});
 await dialog.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(dialog).toHaveCount(0);
 await page.reload();
 const rows=await page.evaluate(w=>window.otStockJournal().filter(t=>String(t.orderId)===String(w.orderId)&&String(t.workId)===String(w.id)&&t.stageId),work);
 expect(rows).toHaveLength(1);
 expect(rows[0].qty).toBe(work.qty/2);
 expect(rows[0].amount).toBe(Math.round(work.qty/2*300*100)/100);
 expect(rows[0].paid).toBe(false);
});

test('control order: partial wage survives repeated reload without duplication',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(()=>{const key='otkos31_tx_directories_v1';const d=JSON.parse(window.otStorage.getItem(key)||'{}');d.brigadesV1=[{id:'test-crew',name:'Тестовая бригада',leader:'Монтажник',members:['Монтажник'],date:'2026-11-27',archived:false}];window.otStorage.setItem(key,JSON.stringify(d));});
 const work=await page.evaluate(()=>window.otStockJournal().find(t=>t.kind==='accrual'&&!t.done&&Number(t.qty)>0));
 await page.locator('[data-orders-open="'+work.orderId+'"]').click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+work.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 const dialog=page.locator('dialog[open]');
 await dialog.locator('select').selectOption('test-crew');
 await dialog.getByLabel('Объём работ за этап').fill(String(work.qty/2));
 await dialog.getByLabel('Тариф этапа').fill('300');
 page.on('dialog',async d=>{if(d.type()==='confirm')await d.accept();else await d.dismiss();});
 await dialog.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(dialog).toHaveCount(0);
 await page.reload();
 const rows=await page.evaluate(w=>window.otStockJournal().filter(t=>String(t.orderId)===String(w.orderId)&&String(t.workId)===String(w.id)&&t.stageId),work);
 expect(rows).toHaveLength(1);
 expect(rows[0].qty).toBe(work.qty/2);
 expect(rows[0].amount).toBe(Math.round(work.qty/2*300*100)/100);
 expect(rows[0].paid).toBe(false);
 const ids=rows.map(t=>String(t.id));
 await page.reload();
 const again=await page.evaluate(w=>window.otStockJournal().filter(t=>String(t.orderId)===String(w.orderId)&&String(t.workId)===String(w.id)&&t.stageId),work);
 expect(again.map(t=>String(t.id))).toEqual(ids);
 expect(again.reduce((sum,t)=>sum+Number(t.amount),0)).toBe(rows[0].amount);
});

const stageDirectoryKey='otkos31_tx_directories_v1';
const stageDbKey='otkos31_orders_alzex_one_journal_v1';
const stageCrew={id:'stage-catalogue-crew',name:'Учебная бригада',members:['Учебный монтажник'],archived:false};
const stageWork={id:'catalogue-work',orderId:'catalogue-order',kind:'accrual',financeCentre:'slopes',name:'Белые откосы',
 qty:4,unit:'п/м',price:1000,amount:4000,done:false,date:'2026-01-02'};

async function openCatalogueStage(page){
 await page.addInitScript(({key,dirKey,crew,work})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(dirKey,JSON.stringify({brigadesV1:[crew]}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:work.orderId,name:'Учебный заказ',parent:null,status:'В работе'}],journal:[work]}));
 },{key:stageDbKey,dirKey:stageDirectoryKey,crew:stageCrew,work:stageWork});
 await page.goto('http://127.0.0.1:8080/');
 const stock=await page.evaluate(crew=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const purchase={id:'catalogue-purchase',kind:'purchase',qty:3,unit:material.unit,price:25,amount:75,
   done:true,paid:true,location:'Основной склад',date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,
   counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,material.id,null)});
  window.otAddStockMove(window.OtObjectStock.movement({id:'catalogue-move',material,unit:material.unit,
   qty:3,date:'2026-01-02',from:{type:'main'},to:{type:'brigade',id:crew.id}}));
  return {materialId:material.id,unit:material.unit,qty:2};
 },stageCrew);
 await page.locator('[data-orders-open="'+stageWork.orderId+'"]').click();
 await openCardFinance(page);
 await expectInlineLedger(page);
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+stageWork.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 const form=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 await form.locator('select').selectOption(stageCrew.id);
 await form.getByLabel('Объём работ за этап').fill('2');
 await form.getByLabel('Тариф этапа').fill('200');
 await form.getByLabel(/У бригады:/).fill('2');
 return {form,stock};
}

const stageState=(page,stock)=>page.evaluate(({key,stock,crewId})=>{
 const journal=window.otStockJournal();
 const report=window.otStockReport(journal,window.otMaterialCore.read().items);
 return {journal,stored:window.otStorage.getItem(key),cash:window.otCompanyCash(),
  custody:window.OtObjectStock.custody(report,crewId).find(x=>x.id===stock.materialId)?.qty??0};
},{key:stageDbKey,stock,crewId:stageCrew.id});

test('stage form rejects a brigade archived after opening in the real directory',async({page,context})=>{
 const {form,stock}=await openCatalogueStage(page);
 const before=await stageState(page,stock);
 const directory=await context.newPage();
 await directory.goto('http://127.0.0.1:8080/');
 await directory.locator('#ot-module-nav [data-ux-more]').click();
 await directory.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
 const panel=directory.locator('#ot-module-page');
 await panel.getByRole('button',{name:'Бригады ›',exact:true}).click();
 await panel.getByRole('button',{name:stageCrew.name,exact:true}).click();
 await panel.getByRole('button',{name:'Редактировать',exact:true}).click();
 await panel.locator('input[type=checkbox]').last().check();
 await panel.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(panel.getByRole('button',{name:stageCrew.name+' · Архив',exact:true})).toBeVisible();
 const alert=page.waitForEvent('dialog').then(async d=>{const message=d.message();await d.dismiss();return message;});
 await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
 expect(await alert).toMatch(/бригад/i);
 expect(await stageState(page,stock)).toEqual(before);
 await directory.close();
});

test('stage confirmation rechecks a brigade archived after the final preview',async({page})=>{
 const {form,stock}=await openCatalogueStage(page);
 const before=await stageState(page,stock);
 await page.evaluate(({key,crew})=>{
  window.confirm=()=>{
   const dirs=window.otDirectoryAPI.read();
   dirs.brigadesV1=window.OtBrigadeDirectory.change(dirs.brigadesV1,{...crew,archived:true,date:'2026-01-03'});
   window.otStorage.setItem(key,JSON.stringify(dirs));
   return true;
  };
  window.alert=message=>{window.stageRefusal=message;};
 },{key:stageDirectoryKey,crew:stageCrew});
 await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect.poll(()=>page.evaluate(()=>window.stageRefusal)).toMatch(/бригад.*архив/i);
 expect(await stageState(page,stock)).toEqual(before);
 await expect(form).toBeVisible();
 await page.reload();
 expect(await stageState(page,stock)).toEqual(before);
});

test('stage commit uses the current brigade directory, not submitted details',async({page})=>{
 const {stock}=await openCatalogueStage(page);
 const before=await stageState(page,stock);
 const args={key:stageDirectoryKey,crew:stageCrew,work:stageWork,stock};
 const result=await page.evaluate(({key,crew,work,stock})=>{
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:crew.id,qty:4}],brigadeIds:[crew.id]});
  const attempt=(id='current')=>window.otCommitBrigadeStage({plan,work,brigade:crew,rate:200,usage:[stock],
   event:{id:'catalogue-stage-'+id,workId:work.id,brigadeId:crew.id,qty:2,date:'2026-01-03'}});
  const dirs=window.otDirectoryAPI.read();
  const cases=[[],[{...crew,archived:true}]];
  const refused=cases.map((brigadesV1,i)=>{
   window.otStorage.setItem(key,JSON.stringify({...dirs,brigadesV1}));
   let error='';try{attempt(i);}catch(e){error=e.message;}
   return {error,journal:window.otStockJournal()};
  });
  if(refused.some(x=>!x.error))return {refused};
  const current={...crew,name:'Новое название',members:['Новый состав']};
  window.otStorage.setItem(key,JSON.stringify({...dirs,brigadesV1:[current]}));
  const entries=attempt().entries;
  let duplicateRefused=false;try{attempt();}catch(e){duplicateRefused=true;}
  return {refused,entries,duplicateRefused};
 },args);
 expect(result.refused.map(x=>x.error)).toEqual([expect.stringMatching(/бригад/i),expect.stringMatching(/бригад.*архив/i)]);
 for(const x of result.refused)expect(x.journal).toEqual(before.journal);
 expect(result.entries).toMatchObject([{kind:'salaryPlan',person:'Бригада: Новое название',brigadeMembers:['Новый состав'],amount:400,paid:false},
  {kind:'stockOut',qty:2,brigadeId:stageCrew.id}]);
 expect(result.duplicateRefused).toBe(true);
 const after=await stageState(page,stock);
 const [wage,issue]=result.entries;
 expect(after.journal).toEqual([...before.journal,wage,{...issue,price:25,amount:50,stockCost:50}]);
 expect(after.custody).toBe(1);
 expect(after.cash).toEqual(before.cash);
 await page.reload();
 expect(await stageState(page,stock)).toEqual(after);
});

// Exercise the real legacy conversion without depending on which demo order
// happens to be first. Only the first successful post confirms this estimate.
async function openLegacyStockStage(page){
 const work={...stageWork,origin:'Просчёт'};
 const wage={id:'stock-estimate',kind:'salaryPlan',orderId:work.orderId,name:work.name,
  qty:work.qty,unit:work.unit,price:300,person:'Учебный монтажник',origin:'Просчёт',done:false};
 await page.addInitScript(({key,work,wage})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:work.orderId,name:'Учебный заказ',parent:null,status:'В работе'}],journal:[work,wage]}));
 },{key:stageDbKey,work,wage});
 await page.goto('http://127.0.0.1:8080/');
}

test('real stage commit rejects insufficient stock without changing journal',async({page})=>{
 await openLegacyStockStage(page);
 const result=await page.evaluate(()=>{
  const journal=window.otStockJournal();
  const [work,confirmedLegacy]=journal;
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor>0));
  if(!work||!material)throw Error('Missing control fixture');
  const unit=window.otMaterialCore.units(material).find(u=>u.factor>0).name;
  const brigade={id:'atomic-test-empty-crew',name:'Контроль',members:['Монтажник']};
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({...window.otDirectoryAPI.read(),brigadesV1:[brigade]}));
  const qty=Number(work.qty)/2;
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty}],brigadeIds:[brigade.id]});
  let error='';
  try{window.otCommitBrigadeStage({plan,confirmedLegacy,event:{id:'atomic-test-stage',workId:work.id,brigadeId:brigade.id,qty,date:'2026-11-27'},work,brigade,rate:300,usage:[{materialId:material.id,unit,qty:1000000000}]});}catch(e){error=e.message;}
  return {error,unchanged:JSON.stringify(journal)===JSON.stringify(window.otStockJournal()),before:journal};
 });
 expect(result.error).toMatch(/Недостаток/);
 expect(result.unchanged).toBe(true);
 await page.reload();
 expect(await page.evaluate(()=>window.otStockJournal())).toEqual(result.before);
});

test('stage consumes available brigade stock and posts wage once',async({page})=>{
 await openLegacyStockStage(page);
 const result=await page.evaluate(()=>{
  const materials=window.otMaterialCore.read().items;
  const journal=window.otStockJournal();
  const [work,confirmedLegacy]=journal;
  const material=materials.find(m=>window.otMaterialCore.units(m).some(u=>u.name===m.unit&&u.factor===1));
  if(!work||!material)throw Error('Missing work or material fixture');
  const brigade={id:'control-stock-crew',name:'Контроль',members:['Монтажник']};
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({...window.otDirectoryAPI.read(),brigadesV1:[brigade]}));
  const date=new Date().toLocaleDateString('sv-SE');
  const purchase={id:'control-stock-purchase',kind:'purchase',group:'Закупка материалов',article:'Основные материалы',qty:10,unit:material.unit,price:100,amount:1000,grossAmount:1000,discountAmount:0,discountMode:'percent',discountValue:0,account:window.otAccountRegistry.options()[0].id,location:'Основной склад',counterparty:'Контрольный поставщик',date,done:true,paid:true,origin:'Вручную'};
  Object.assign(purchase,window.otMaterialCore.bind(purchase,material.id,null));
  window.otAddStockPurchase(purchase);
  const row=window.otStockReport(window.otStockJournal(),materials).rows.find(r=>r.id===material.id);
  if(!row||row.locations['Основной склад']<5)throw Error('Control purchase did not create stock');
  const q=5;
  const move=window.OtObjectStock.movement({id:'control-stock-move',material,unit:material.unit,qty:q,date,from:{type:'main'},to:{type:'brigade',id:brigade.id}});
  window.otAddStockMove(move);
  const qty=Number(work.qty)/2;
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty}],brigadeIds:[brigade.id]});
  const args={plan,event:{id:'control-stock-stage',workId:work.id,brigadeId:brigade.id,qty,date},work,brigade,rate:300,usage:[{materialId:material.id,unit:material.unit,qty:q}]};
  const posted=window.otCommitBrigadeStage({...args,confirmedLegacy});
  const after=window.otStockJournal();
  let rejected=false;
  try{window.otCommitBrigadeStage(args)}catch(e){rejected=true}
  return {entries:posted.entries,rejected,unchanged:JSON.stringify(after)===JSON.stringify(window.otStockJournal()),after,qty,q,balance:window.otStockReport(after,materials).rows.find(r=>r.id===row.id).locations['brigade:'+brigade.id]||0};
 });
 expect(result.after[1]).toMatchObject({id:'stock-estimate',stageWageBudgetV1:true,done:false});
 expect(result.entries[0].stageWageBudgetId).toBe('stock-estimate');
 expect(result.entries).toHaveLength(2);
 expect(result.entries[0].amount).toBe(Math.round(result.qty*300*100)/100);
 expect(result.entries[1].qty).toBe(result.q);
 expect(result.entries[1].workId).toBe(result.entries[0].workId);
 expect(result.entries[1].stageId).toBe(result.entries[0].stageId);
 expect(result.balance).toBeCloseTo(0);
 expect(result.rejected).toBe(true);
 expect(result.unchanged).toBe(true);
 await page.reload();
 expect(await page.evaluate(()=>window.otStockJournal())).toEqual(result.after);
});

test('specification proposal drives two persisted partial stages',async({page})=>{
 await openLegacyStockStage(page);
 const result=await page.evaluate(()=>{
  const materials=window.otMaterialCore.read().items;
  const journal=window.otStockJournal();
  const [work,confirmedLegacy]=journal;
  const material=materials.find(m=>window.otMaterialCore.units(m).some(u=>u.name===m.unit&&u.factor===1));
  if(!work||!material)throw Error('Missing work or material fixture');
  const brigade={id:'control-stock-crew',name:'Контроль',members:['Монтажник']};
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({...window.otDirectoryAPI.read(),brigadesV1:[brigade]}));
  const date=new Date().toLocaleDateString('sv-SE');
  const purchase={id:'control-stock-purchase',kind:'purchase',group:'Закупка материалов',article:'Основные материалы',qty:10,unit:material.unit,price:100,amount:1000,grossAmount:1000,discountAmount:0,discountMode:'percent',discountValue:0,account:window.otAccountRegistry.options()[0].id,location:'Основной склад',counterparty:'Контрольный поставщик',date,done:true,paid:true,origin:'Вручную'};
  Object.assign(purchase,window.otMaterialCore.bind(purchase,material.id,null));
  window.otAddStockPurchase(purchase);
  const row=window.otStockReport(window.otStockJournal(),materials).rows.find(r=>r.id===material.id);
  if(!row||row.locations['Основной склад']<5)throw Error('Control purchase did not create stock');
  const q=10;
  const move=window.OtObjectStock.movement({id:'control-stock-move',material,unit:material.unit,qty:q,date,from:{type:'main'},to:{type:'brigade',id:brigade.id}});
  window.otAddStockMove(move);
  const qty=Number(work.qty)/2;
  const specification=[{kind:'stockOut',origin:'Спецификация',done:false,orderId:work.orderId,workId:work.id,materialId:material.id,unit:material.unit,qty:q}];
  const usage=window.OtMaterialUsagePlan.propose({work,completed:0,quantity:qty,specification,actual:window.otStockJournal()});
  if(usage.length!==1||usage[0].qty!==5)throw Error('Wrong first stage proposal');
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:Number(work.qty)}],brigadeIds:[brigade.id]});
  const args={plan,event:{id:'control-stock-stage',workId:work.id,brigadeId:brigade.id,qty,date},work,brigade,rate:300,usage};
  const posted=window.otCommitBrigadeStage({...args,confirmedLegacy});
  const first=window.otStockJournal();
  const secondUsage=window.OtMaterialUsagePlan.propose({work,completed:qty,quantity:qty,specification,actual:first});
  if(secondUsage.length!==1||secondUsage[0].qty!==5)throw Error('Wrong second stage proposal');
  const second=window.otCommitBrigadeStage({...args,event:{...args.event,id:'control-stock-stage-2'},usage:secondUsage});
  if(!second.fullyCompleted)throw Error('Work not completed');
  const summary=window.otFinancialSummary(work.orderId);
  if(summary.salaryAccrued!==work.qty*300||summary.salaryPaid!==0)throw Error('Budget counted as a wage or payment');
  const after=window.otStockJournal();
  let rejected=false;
  try{window.otCommitBrigadeStage(args)}catch(e){rejected=true}
  return {entries:posted.entries,rejected,unchanged:JSON.stringify(after)===JSON.stringify(window.otStockJournal()),after,qty,q,balance:window.otStockReport(after,materials).rows.find(r=>r.id===row.id).locations['brigade:'+brigade.id]||0};
 });
 expect(result.after[1]).toMatchObject({id:'stock-estimate',stageWageBudgetV1:true,done:false});
 expect(result.entries[0].stageWageBudgetId).toBe('stock-estimate');
 expect(result.entries).toHaveLength(2);
 expect(result.entries[0].amount).toBe(Math.round(result.qty*300*100)/100);
 expect(result.entries[1].qty).toBe(result.q/2);
 expect(result.entries[1].workId).toBe(result.entries[0].workId);
 expect(result.entries[1].stageId).toBe(result.entries[0].stageId);
 expect(result.balance).toBeCloseTo(0);
 expect(result.rejected).toBe(true);
 expect(result.unchanged).toBe(true);
 await page.reload();
 expect(await page.evaluate(()=>window.otStockJournal())).toEqual(result.after);
});

test('group purchase form saves once and persists across reload',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const fixture=await page.evaluate(()=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const db=JSON.parse(window.otStorage.getItem(key))||{schemaVersion:1,orders:window.otHomeData().orders,journal:window.otStockJournal()};
 const materials=window.otMaterialCore.read().items;
 const m=materials.find(m=>window.otMaterialCore.units(m).some(u=>u.name===m.unit&&u.factor===1));
 const order=db.orders.find(o=>!o.archived);
 const t={id:'group-test-demand',kind:'stockOut',orderId:order.id,group:'Материалы',article:'Основные материалы',name:m.name,qty:100000,unit:m.unit,price:0,amount:0,done:false,paid:false,origin:'Спецификация',date:new Date().toLocaleDateString('sv-SE'),location:'Основной склад'};
 Object.assign(t,window.otMaterialCore.bind(t,m.id,null));
 // Use a clean, isolated procurement fixture; legacy unbound rows are tested separately.
 db.journal=db.journal.filter(x=>!['stockOut','purchase','stockMove','stockReturn'].includes(x.kind));
 db.journal.push(t);
 window.otStorage.setItem(key,JSON.stringify(db));
 const dirs=window.otDirectoryAPI.read();
 dirs.counterparty=[...new Set([...(dirs.counterparty||[]),'CI Test Supplier'])];
 window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(dirs));
 return m.id;
 });
 await page.reload();
 const needs=await page.evaluate(()=>window.otPurchaseNeeds(window.otStockJournal(),window.otMaterialCore.read().items));
 expect(needs.issues).toEqual([]);
 expect(needs.rows.find(n=>n.id===fixture).deficit).toBeGreaterThan(0);
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await page.getByText(/^Потребность в закупках ·/).click();
 await page.getByRole('button',{name:'+ Групповая закупка',exact:true}).click();
 const form=page.locator('#ot-module-page');
 await expect(form.getByRole('heading',{name:'Групповая закупка'})).toBeVisible();
 await expect(form.locator('select').first().locator('option[value="CI Test Supplier"]')).toHaveCount(1);
 await form.locator('select').first().selectOption({value:'CI Test Supplier'});
 const prices=form.locator('input[type=number]');
 const count=await prices.count();
 expect(count).toBeGreaterThan(0);
 for(let i=1;i<count;i+=2)await prices.nth(i).fill('100');
 await form.getByRole('button',{name:'✓ Создать заявку'}).click();
 await expect(form.getByRole('heading',{name:'Групповая закупка'})).toHaveCount(0);
 const rows=await page.evaluate(()=>window.otStockJournal().filter(t=>t.purchaseGroupId));
 expect(rows.length).toBeGreaterThan(0);
 expect(new Set(rows.map(t=>t.purchaseGroupId)).size).toBe(1);
 expect(new Set(rows.map(t=>t.materialId)).size).toBe(rows.length);
 const afterNeeds=await page.evaluate(()=>window.otPurchaseNeeds(window.otStockJournal(),window.otMaterialCore.read().items));
 expect(afterNeeds.issues).toEqual([]);
 expect(afterNeeds.rows.find(n=>n.id===fixture)?.deficit||0).toBeCloseTo(0);
 const physical=await page.evaluate(id=>window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items).rows.find(r=>r.id===id)?.locations['Основной склад']||0,fixture);
 expect(physical).toBeCloseTo(0);
 expect(rows.every(t=>!t.done&&!t.paid)).toBe(true);
 const duplicate=await page.evaluate(rows=>{try{window.otAddPurchaseGroup({requestId:rows[0].purchaseGroupId,supplier:rows[0].counterparty,lines:rows});return false}catch(e){return true}},rows);
 expect(duplicate).toBe(true);
 await page.reload();
 expect(await page.evaluate(()=>window.otStockJournal().filter(t=>t.purchaseGroupId))).toEqual(rows);
 const replay=await page.evaluate(rows=>{try{window.otAddPurchaseGroup({requestId:rows[0].purchaseGroupId,supplier:rows[0].counterparty,lines:rows});return false}catch(e){return true}},rows);
 expect(replay).toBe(true);
 const freshIdReplay=await page.evaluate(rows=>{try{window.otAddPurchaseGroup({requestId:'fresh-replay-request',supplier:rows[0].counterparty,lines:rows.map((t,i)=>({...t,id:'fresh-replay-line-'+i,purchaseGroupId:undefined}))});return false}catch(e){return true}},rows);
 expect(freshIdReplay).toBe(true);
 expect(await page.evaluate(()=>window.otStockJournal().filter(t=>t.purchaseGroupId))).toEqual(rows);
});

test('development projects have correct hierarchy and seed only once',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const key='otkos31_orders_alzex_one_journal_v1';
 await expect.poll(()=>page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)||'{}').devProjectsV1,key)).toBe(true);
 const read=()=>page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)),key);
 const first=await read();
 const hospital=first.orders.filter(o=>o.name==='Больница — ТЕСТ'&&o.parent==null);
 expect(hospital).toHaveLength(1);
 const wings=first.orders.filter(o=>o.parent===hospital[0].id);
 expect(wings.map(o=>o.name).sort()).toEqual(['Левое крыло','Правое крыло']);
 for(const wing of wings)expect(first.orders.filter(o=>o.parent===wing.id).map(o=>o.name).sort()).toEqual(['1 этаж','2 этаж','3 этаж','4 этаж','5 этаж']);
 const cottage=first.orders.filter(o=>o.name==='Коттедж — ТЕСТ'&&o.parent==null);
 expect(cottage).toHaveLength(1);
 expect(first.orders.filter(o=>o.parent===cottage[0].id)).toHaveLength(0);
 await page.reload();
 expect((await read()).orders).toEqual(first.orders);
});

test('window catalog card creates and persists a type',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const key='otkos31_orders_alzex_one_journal_v1';
 await expect.poll(()=>page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)||'{}').devProjectsV1,key)).toBe(true);
 const id=await page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)).orders.find(o=>o.name==='Больница — ТЕСТ').id,key);
 await page.locator('[data-orders-open="'+id+'"]').click();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await showCalculationBlock(page,'measure');
 const panel=page.locator('[data-pass-group="windowTypes"]');
 await panel.locator('summary').click();
 const answers=['Тип 1','145'];
 page.on('dialog',d=>d.accept(answers.shift()));
 await panel.getByRole('button',{name:'+ Тип окна',exact:true}).click();
 await expect.poll(()=>page.evaluate(({k,id})=>JSON.parse(window.otStorage.getItem(k)).orders.find(o=>o.id===id).windowTypes?.[0]?.planned,{k:key,id})).toBe(145);
 await page.reload();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await showCalculationBlock(page,'measure');
 await expect(panel.locator('summary')).toContainText('1');
});

test('cutting map shows the same usable rectangle in the preview and saved cut',async({page})=>{
 const key = 'otkos31_orders_alzex_one_journal_v1';
 const orderId = 'cutting-map-order';
 await page.addInitScript(({key,orderId})=>{
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:orderId,name:'Проверка раскроя',parent:null,status:'В работе',
   cuttingSettings:{width:1000,height:700},
   windowTypes:[{id:'window',name:'Окно 1',mode:'simple',count:1,
    parts:[{side:'Верхняя',length:600,depth:200}]}],
  }]}));
 },{key,orderId});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+orderId+'"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const openCut=()=>openMeasurementRoute(page,'cut');
 const dialog = page.locator('dialog[open]');
 const map = dialog.getByRole('img',{name:'Карта раскроя · лист 1'});
 const outline = map.locator('rect[data-cutting-remnant]');

 await openCut();
 await expect(dialog.getByText('Цельный остаток · 800 × 700 мм')).toBeVisible();
 await expect(outline).toHaveAttribute('x','200');
 await expect(outline).toHaveAttribute('width','800');
 await expect(outline).toHaveAttribute('height','700');
 await expect(map.locator('rect')).toHaveCount(4);
 const mark = map.locator('text[data-cutting-mark="1"]');
 await expect(mark).toHaveText(/^№1\b/);
 await expect(mark).toHaveAttribute('transform',/^rotate\(-90 /);
 await mark.tap();
 await expect(dialog.locator('[data-sheet-parts] summary')).toContainText('№1 · 600 × 200 мм');
 await expect(map.locator('[data-cut-selected]')).toHaveCount(1);
 await page.evaluate(()=>{window.print=()=>{window.cuttingPrintCalled=true;};});
 await dialog.getByRole('button',{name:'Печать / PDF'}).click();
 expect(await page.evaluate(()=>window.cuttingPrintCalled)).toBe(true);
 const printReport = page.locator('[data-cutting-print-document]');
 await expect(printReport).toBeHidden();
 await page.emulateMedia({media:'print'});
 await expect(printReport).toBeVisible();
 await expect(dialog).toBeHidden();
 await expect(printReport.locator('h1')).toHaveText('Раскрой · Проверка раскроя');
 await expect(printReport.locator('details[open] table')).toContainText('600 × 200');
 await expect(printReport.locator('svg [data-cutting-remnant]')).toHaveAttribute('width','800');
 await expect(printReport.locator('tbody td').first()).toHaveText('1');
 await expect(printReport.locator('svg text[data-cutting-mark="1"]')).toHaveText(/^№1\b/);
 await expect(printReport.locator('[data-cut-selected],[data-sheet-parts],button')).toHaveCount(0);
 const pdf = await page.pdf({preferCSSPageSize:true,printBackground:true});
 expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
 expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.emulateMedia({media:'screen'});
 await expect(printReport).toHaveCount(0);
 await expect(dialog).toBeVisible();
 await expect(map.locator('[data-cut-selected]')).toHaveCount(1);
 await dialog.getByText('Список деталей · 1 шт.').click();
 await expect(dialog.getByRole('row',{name:/Окно 1.*Верхняя/})).toContainText('600 × 200');
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(page).toHaveURL(/#order-cutting-map-order$/);

 await page.evaluate(orderId=>{
  const parts = [{windowId:'Окно 1',side:'Верхняя',segment:1,length:600,depth:200,count:1}];
  const layout = window.OtCutting.pack(parts,{width:1000,height:700});
  const result = window.OtCuttingRemnants.classify(layout);
  window.otStorage.setItem('otRemnantsV1',JSON.stringify({items:[],cuts:[{
   orderId,date:'2026-11-25',movements:[],result,
  }]}));
 },orderId);
 await openCut();
 await expect(dialog.getByText(/Подтверждённый раскрой/)).toBeVisible();
 await expect(dialog.getByText('Цельный остаток · 800 × 700 мм')).toBeVisible();
 await expect(outline).toHaveAttribute('x','200');
 await expect(outline).toHaveAttribute('width','800');
 await expect(outline).toHaveAttribute('height','700');
 await expect(map.locator('rect')).toHaveCount(4);
 await expect(mark).toHaveText(/^№1\b/);
 await dialog.getByRole('button',{name:'Печать / PDF'}).click();
 await expect(printReport).toContainText('Подтверждённый раскрой');
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await dialog.getByText('Список деталей · 1 шт.').click();
 await expect(dialog.getByRole('row',{name:/Окно 1.*Верхняя/})).toContainText('600 × 200');
});

test('cutting map touch and keyboard use physical copies on the active sheet only',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await page.goto('http://127.0.0.1:8080/');
 const before=await page.evaluate(()=>{
  const result=window.OtCutting.pack([
   {windowId:'Тип А',side:'Правая',segment:2,length:600,depth:100,count:2,copyNos:[2,5]},
   {windowId:'Тип Б',side:'Верхняя',length:700,depth:50,material:'laminated',finish:'laminated',count:1},
   {windowId:'Не влезает',length:5000,depth:100,count:1},
  ],{width:1000,height:500,remnants:[{
   width:600,height:200,material:'white',key:'internal-reference',number:37,status:'available',
  }]});
  const dialog=document.createElement('dialog');
  dialog.className='oc-picker';
  dialog.dataset.orderCut='';
  document.body.append(dialog);
  window.touchLayout=result;
  const snapshot=[JSON.stringify(result),window.otDatabaseSnapshot(),localStorage.getItem('otRemnantsV1')];
  window.OtCuttingMap.mount(dialog,result);
  dialog.showModal();
  window.print=()=>{};
  return snapshot;
 });
 const dialog=page.locator('dialog[open]');
 const next=dialog.getByRole('button',{name:'Следующий лист'});
 const prev=dialog.getByRole('button',{name:'Предыдущий лист'});
 const list=dialog.locator('[data-sheet-parts]:visible');
 const summary=list.locator('summary');
 await expect(prev).toBeDisabled();
 await expect(dialog.locator('[data-sheet-stock]')).toHaveText('Складской остаток №37');
 await expect(dialog).not.toContainText('internal-reference');
 await expect(summary).toContainText('Детали листа · 2 шт.');
 const shapes=dialog.locator('svg:visible rect:has(title)');
 await shapes.first().tap({position:{x:6,y:6}});
 await expect(shapes.first()).toHaveAttribute('data-cut-selected','');
 await expect(summary).toContainText('Тип А · экз. 2 · Правая · Сегмент 2 · Белая');
 await expect(summary).toBeInViewport({ratio:1});
 await summary.press('Enter');
 await expect(list.getByRole('button')).toHaveCount(2);
 await expect(list.getByRole('button').first()).toHaveAttribute('aria-pressed','true');
 await list.getByRole('button',{name:/экз. 5/}).press('Enter');
 await expect(summary).toBeFocused();
 await expect(summary).toContainText('экз. 5');
 await expect(shapes.last()).toHaveAttribute('data-cut-selected','');
 await expect(dialog.locator('[data-cut-selected]')).toHaveCount(1);
 await next.tap();
 await expect(next).toBeDisabled();
 await expect(dialog.locator('[data-cut-selected]')).toHaveCount(0);
 await expect(dialog.locator('[data-sheet-stock]')).toBeHidden();
 await expect(summary).toContainText('Детали листа · 1 шт.');
 await dialog.locator('svg:visible text').tap();
 await expect(summary).toContainText('700 × 50 мм');
 await expect(summary).toContainText('Ламинация');
 await dialog.getByRole('button',{name:'Печать / PDF'}).click();
 const report=page.locator('[data-cutting-print-document]');
 await expect(report.locator('section:not([hidden])')).toHaveCount(2);
 await expect(report.locator('[data-cutting-screen],[data-cut-selected],button')).toHaveCount(0);
 await expect(report.locator('table')).toContainText('Не размещено · 1 шт.');
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await prev.tap();
 await expect(summary).toContainText('Детали листа · 2 шт.');
 await expect(dialog.locator('[data-cut-selected]')).toHaveCount(0);
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await page.evaluate(()=>[JSON.stringify(window.touchLayout),window.otDatabaseSnapshot(),localStorage.getItem('otRemnantsV1')])).toEqual(before);
});

test('saved catalog geometry drives cutting for an allocated subproject',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const root='catalog-project', floor='catalog-floor';
 await page.addInitScript(({key,root,floor})=>{
  const common={status:'В работе'};
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[
   {...common,id:root,name:'Объект с типовыми окнами',parent:null,
    windowTypes:[{id:'type-a',name:'Тип А',planned:8,revision:1,geometry:null},
     {id:'type-b',name:'Тип Б',planned:10,revision:1,geometry:null}],
    windowAllocations:[{projectId:floor,typeId:'type-a',quantity:2},
     {projectId:'other-floor',typeId:'type-a',quantity:3}]},
   {...common,id:floor,parent:root,name:'Первый этаж',windowTypes:[{
    id:'single',name:'Индивидуальная деталь',count:1,mode:'advanced',geometry:'rectangle',
    parts:[{side:'Верхняя',length:450,depth:200}],
   }]},
   {...common,id:'other-floor',parent:root,name:'Второй этаж'},
  ]}));
 },{key,root,floor});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+root+'"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'windows');
 const dialog=page.locator('dialog[open]');
 await dialog.locator('summary').filter({hasText:'Тип А · типовое окно'}).click();
 for(const [i,length] of [700,700,900].entries()){
  const input=dialog.getByLabel('Длина детали, мм',{exact:true}).nth(i);
  await input.fill(String(length));
  await input.blur();
  await dialog.getByLabel('Глубина, мм',{exact:true}).nth(i).fill('180');
 }
 await dialog.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const saved=await page.evaluate(({key,root})=>JSON.parse(localStorage.getItem(key)).orders.find(o=>o.id===root),{key,root});
 expect(saved.windowTypes[0]).toMatchObject({planned:8,revision:2,geometry:{parts:[
  {length:700,depth:180},{length:700,depth:180},{length:900,depth:180},
 ]}});
 expect(saved.windowTypes[1]).toMatchObject({geometry:null,revision:1});
 expect(saved.windowAllocations.map(a=>a.quantity)).toEqual([2,3]);

 await expect(page).toHaveURL(/#order-catalog-project$/);
 await page.goBack();
 const child=page.locator('[data-orders-open="'+floor+'"]');
 if(!await child.isVisible())await page.locator('[data-orders-kids="'+root+'"]').click();
 await child.click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'cut');
 await expect(dialog.getByText(/Размещено: 7 · Не размещено: 0/)).toBeVisible();
 const list=dialog.locator('[data-cutting-parts]');
 await list.getByText('Список деталей · 7 шт.').click();
 const typeRows=list.getByRole('row',{name:/Тип А/});
 await expect(typeRows).toHaveCount(3);
 for(const row of await typeRows.all())await expect(row.getByRole('cell').last()).toHaveText('2');
 await expect(list.getByRole('row',{name:/Индивидуальная деталь/}).getByRole('cell').last()).toHaveText('1');
});

test('cutting part list counts copies, finishes, segments and unplaced parts',async({page})=>{
 const orderId = 'cutting-parts-order';
 await page.addInitScript(id=>{
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id,name:'Список для цеха',parent:null,status:'В работе',cuttingSettings:{width:1000,height:700},
   windowTypes:[
    {id:'white',name:'Белое окно',mode:'simple',count:3,parts:[
     {side:'Левая',length:600,depth:200},{side:'Правая',length:600,depth:200},
     {side:'Верхняя',length:1600,depth:370},
    ]},
    {id:'laminated',name:'Окно с ламинацией',mode:'advanced',count:2,cuttingMaterial:'laminated',parts:[
     {side:'Верхняя',length:1200,depth:200,pieces:[{length:600},{length:600}]},
    ]},
   ],
  }]}));
 },orderId);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+orderId+'"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'cut');
 const dialog = page.locator('dialog[open]');
 await expect(dialog.getByText(/Размещено: 10 · Не размещено: 3/)).toBeVisible();
 const list = dialog.locator('[data-cutting-parts]');
 await list.getByText('Список деталей · 13 шт.').click();
 await expect(list).toContainText('Белые · 9 шт. · Ламинированные · 4 шт.');
 await expect(list.getByRole('row')).toHaveCount(6);
 const numbers = new Set();
 const checkMarks = async (row,copies) => {
  const number = await row.getByRole('cell').first().textContent();
  numbers.add(number);
  await expect(dialog.locator('text[data-cutting-mark="'+number+'"]')).toHaveCount(copies);
  return number;
 };
 for (const side of ['Левая','Правая']) {
  const row = list.getByRole('row',{name:new RegExp('Белое окно.*'+side)});
  await expect(row.getByRole('cell').last()).toHaveText('3');
  await checkMarks(row,3);
 }
 const missing = list.getByRole('row',{name:/Белое окно.*Верхняя/});
 await expect(missing).toContainText('Не размещено · 3 шт.');
 await expect(missing).toContainText('1600 × 370');
 const missingMark = await checkMarks(missing,0);
 for (const segment of [1,2]) {
  const row = list.getByRole('row',{name:new RegExp('Окно с ламинацией.*Сегмент '+segment)});
  await expect(row.getByRole('cell').last()).toHaveText('2');
  await checkMarks(row,2);
 }
 expect(numbers.size).toBe(5);

 await dialog.getByText('Формат, припуски и склад',{exact:true}).click();
 await dialog.getByLabel('Длина листа, мм').fill('1700');
 await dialog.getByRole('button',{name:'Рассчитать',exact:true}).click();
 await list.getByText('Список деталей · 13 шт.').click();
 await expect(missing.getByRole('cell').first()).toHaveText(missingMark);
 await expect(dialog.locator('text[data-cutting-mark="'+missingMark+'"]')).toHaveCount(3);
});

test('estimate uses allocated measurements and saves one planned lamination expense',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const root='estimate-project', floor='estimate-floor';
 await page.addInitScript(({key,root,floor})=>{
  const common={status:'В работе'};
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[
   {...common,id:root,name:'Объект для просчёта',parent:null,
    windowTypes:[{id:'laminated-type',name:'Ламинированное окно',planned:8,revision:2,
     geometry:{mode:'advanced',geometry:'rectangle',cuttingMaterial:'laminated',
      parts:[{side:'Верхняя',length:1000,depth:300}]}}],
    windowAllocations:[{projectId:floor,typeId:'laminated-type',quantity:2},
     {projectId:'estimate-other',typeId:'laminated-type',quantity:3}]},
   {...common,id:floor,parent:root,name:'Подпроект для просчёта',windowTypes:[
    {id:'single',name:'Белое окно',count:1,mode:'advanced',geometry:'rectangle',
     parts:[{side:'Верхняя',length:600,depth:200}]},
   ]},
   {...common,id:'estimate-other',parent:root,name:'Другой подпроект'},
  ]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({expenseServicesV1:[
   {id:'lamination',name:'Ламинация',unit:'м²',rate:500},
  ]}));
 },{key,root,floor});
 await page.goto('http://127.0.0.1:8080/');
 const child=page.locator('[data-orders-open="'+floor+'"]');
 if(!await child.isVisible())await page.locator('[data-orders-kids="'+root+'"]').click();
 await child.click();
 const dialog=page.locator('dialog[open]');
 const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 await openEstimate(page);
 await expect(dialog.getByText('По замерам · Окна 3 шт. · 2,6 п/м · 0,72 м² деталей')).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Подставить по прайсу'})).toBeDisabled();
 for(const [label,value] of [['Стоимость работ и материалов','4000'],['Себестоимость материалов','1100'],
  ['Зарплата','500'],['Дополнительные расходы (без ламинации)','100']]){
  await dialog.getByLabel(label,{exact:true}).fill(value);
 }
 await expect(dialog.getByText(/Ламинация: 0,6 м² · 300 ₽ .*Затраты: 2\s000 ₽.*Прогноз чистой прибыли: 2\s000 ₽/)).toBeVisible();
 expect((await saved()).journal).toEqual([]);
 await dialog.getByRole('button',{name:'Сохранить просчёт',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await openEstimate(page);
 await expect(dialog.getByText(/Ламинация: 0,6 м² · 300 ₽/)).toBeVisible();
 await dialog.getByRole('button',{name:'Сохранить просчёт',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const result=await saved();
 expect(result.orders.find(o=>o.id===floor).preEstimate).toMatchObject({revenue:4000,extras:100});
 expect(result.journal).toHaveLength(1);
 expect(result.journal[0]).toMatchObject({id:'lamination:'+floor,orderId:floor,kind:'expense',
  unit:'м²',qty:0.6,price:500,amount:300,done:false,paid:false});
});

test('slope price list fills a new estimate and preserves a saved negotiated amount',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const directoriesKey='otkos31_tx_directories_v1';
 const orderId='price-list-order';
 await page.addInitScript(({key,directoriesKey,orderId})=>{
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:orderId,name:'Заказ по прайсу',status:'В работе',parent:null,
   windowTypes:[
    {id:'white',name:'Белое окно',count:2,parts:[{side:'Верхняя',length:1000,depth:250}]},
    {id:'laminated',name:'Ламинированное окно',count:1,cuttingMaterial:'laminated',
     parts:[{side:'Верхняя',length:1500,depth:250}]},
   ],
  }]}));
  localStorage.setItem(directoriesKey,JSON.stringify({expenseServicesV1:[
   {id:'lamination',name:'Ламинация',unit:'м²',rate:500},
  ]}));
 },{key,directoriesKey,orderId});
 await page.goto('http://127.0.0.1:8080/');
 const nav=page.locator('#ot-module-nav');
 await nav.locator('[data-ux-more]').click();
 await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
 await page.getByRole('button',{name:'Расценки откосов ›',exact:true}).click();
 for(const [name,price,wage] of [['Белые откосы','1000','300'],['Ламинированные откосы','1300','400']]){
  const card=page.getByRole('heading',{name,exact:true}).locator('..');
  await card.getByLabel('Цена заказчику за п/м, ₽').fill(price);
  await card.getByLabel('Ставка монтажника за п/м, ₽').fill(wage);
 }
 await page.getByRole('button',{name:'Сохранить расценки',exact:true}).click();
 await expect(page.getByRole('status').filter({hasText:'Расценки сохранены'})).toBeVisible();
 const readRates=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).slopeRatesV1,directoriesKey);
 const rates=await readRates();
 expect(rates).toEqual({white:{unit:'п/м',customer:1000,installer:300},
  laminated:{unit:'п/м',customer:1300,installer:400}});

 await nav.locator('[data-module="orders"]').click();
 await page.locator('[data-orders-open="'+orderId+'"]').click();
 const dialog=page.locator('dialog[open]');
 const revenue=dialog.getByLabel('Стоимость работ и материалов',{exact:true});
 const salary=dialog.getByLabel('Зарплата',{exact:true});
 await openEstimate(page);
 await expect(revenue).toHaveValue('3950');
 await expect(salary).toHaveValue('1200');
 await revenue.fill('4200');
 await salary.fill('1250');
 await dialog.getByRole('button',{name:'Сохранить просчёт',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await openEstimate(page);
 await expect(revenue).toHaveValue('4200');
 await expect(salary).toHaveValue('1250');
 await expect(dialog.getByText(/По прайсу откосов · Стоимость 3\s950 ₽ · Плановая зарплата 1\s200 ₽/)).toBeVisible();
 await dialog.getByRole('button',{name:'Подставить по прайсу',exact:true}).click();
 await expect(revenue).toHaveValue('3950');
 await expect(salary).toHaveValue('1200');
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 const saved=await page.evaluate(({key,orderId})=>JSON.parse(localStorage.getItem(key)).orders.find(o=>o.id===orderId).preEstimate,{key,orderId});
 expect(saved).toMatchObject({revenue:4200,salary:1250});
 expect(await readRates()).toEqual(rates);
});

test('estimate compares a target price with fixed and percentage fees',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const orderId='target-margin-order';
 await page.addInitScript(({key,orderId})=>{
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:orderId,name:'Целевая маржа заказа',status:'В работе',parent:null,
   preEstimate:{revenue:1500,discount:50,materials:1000,commission:100,tax:50},
  }]}));
 },{key,orderId});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+orderId+'"]').click();
 const dialog=page.locator('dialog[open]');
 const target=dialog.getByLabel('Целевая маржа, %',{exact:true});
 const targetLine=dialog.locator('[data-estimate-variant="target"]');
 const apply=dialog.getByRole('button',{name:'Подставить целевую цену'});
 const revenue=dialog.getByLabel('Стоимость работ и материалов',{exact:true});
 await openEstimate(page);
 await expect(dialog.locator('[data-estimate-variant="current"]')).toContainText(/Затраты 1\s150 ₽/);
 await target.fill('20');
 await expect(targetLine).toContainText(/Цена 1\s487,5 ₽/);
 await dialog.getByLabel('Комиссия · способ расчёта',{exact:true}).selectOption('percent');
 await dialog.getByLabel('Комиссия, %',{exact:true}).fill('10');
 await dialog.getByLabel('Налоги · способ расчёта',{exact:true}).selectOption('percent');
 await dialog.getByLabel('Налоги, %',{exact:true}).fill('5');
 await expect(targetLine).toContainText(/Цена 1\s588,47 ₽ · Затраты 1\s230,77 ₽ · Прибыль 307,7 ₽ · Маржа 20\.00%/);
 await apply.click();
 await expect(revenue).toHaveValue('1588.47');
 await target.fill('85');
 await expect(targetLine).toContainText('должны в сумме быть меньше 100%');
 await expect(apply).toBeDisabled();
 await target.fill('20');
 await dialog.getByRole('button',{name:'Сохранить просчёт',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 await openEstimate(page);
 await expect(revenue).toHaveValue('1588.47');
 await expect(target).toHaveValue('20');
 await expect(dialog.getByLabel('Комиссия, %',{exact:true})).toHaveValue('10');
 await expect(dialog.getByLabel('Налоги, %',{exact:true})).toHaveValue('5');
});

test('confirmed commercial offer keeps the chosen estimate and exposes only customer prices',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const orderId='proposal-order';
 await page.addInitScript(({key,orderId})=>{
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:orderId,name:'Заказ для КП',counterparty:'Заказчик КП',status:'В работе',parent:null,
   windowTypes:[
    {id:'white',name:'Белое окно',count:2,parts:[{side:'Верхняя',length:1000,depth:250}]},
    {id:'laminated',name:'Ламинированное окно',count:1,cuttingMaterial:'laminated',
     parts:[{side:'Верхняя',length:1500,depth:250}]},
   ],
   preEstimate:{revenue:7500,discount:299.99,materials:1200,salary:950,extras:100,commission:140,tax:35},
  }]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
   slopeRatesV1:{white:{unit:'п/м',customer:1000},laminated:{unit:'п/м',customer:1300}},
   expenseServicesV1:[{id:'lamination',name:'Ламинация',unit:'м²',rate:500}],
  }));
 },{key,orderId});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+orderId+'"]').click();
 const dialog=page.locator('dialog[open]');
 const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 const order=db=>db.orders.find(o=>o.id===orderId);
 const savePrice=async(price)=>{
  await openEstimate(page);
  await dialog.getByLabel('Стоимость работ и материалов',{exact:true}).fill(price);
  await dialog.getByRole('button',{name:'Сохранить просчёт',exact:true}).click();
  await expect(dialog).toHaveCount(0);
 };
 const openOffer=async()=>{
  await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await openQuoteTerms(page);
  const legacy=dialog.locator('details:has(> summary:text-is("КП из сохранённого просчёта"))');
  if(await legacy.getAttribute('open')===null)await legacy.locator('summary').click();
 };
 const transfer=dialog.getByRole('button',{name:'Перенести из просчёта',exact:true});
 const offer=dialog.locator('[data-commercial-offer]');
 await savePrice('7900');
 const firstJournal=(await read()).journal;
 await openOffer();
 await transfer.click();
 await expect(offer).toContainText('Предпросмотр КП');
 await expect(offer).toContainText(/Белые откосы · 2 п\/м · 4\s000 ₽/);
 await expect(offer).toContainText(/Ламинированные откосы · 1,5 п\/м · 3\s900 ₽/);
 await expect(offer).toContainText(/Итого 7\s600,01 ₽/);
 expect(order(await read()).commercialOffer).toBeUndefined();
 await offer.getByRole('button',{name:'Подтвердить КП',exact:true}).click();
 await expect(offer).toContainText('Сохранённое КП');
 const saved=order(await read()).commercialOffer;
 expect(saved).toMatchObject({gross:790000,discount:29999,total:760001});
 expect((await read()).journal).toEqual(firstJournal);
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
   writeText:async text=>{window.copiedOffer=text;},
  }});
 });
 await offer.getByRole('button',{name:'Скопировать КП',exact:true}).click();
 await expect(dialog.locator('details:has(> summary:text-is("КП из сохранённого просчёта"))').getByRole('status')).toHaveText('КП скопировано');
 const copied=await page.evaluate(()=>window.copiedOffer);
 expect(copied).toMatch(/Итого 7\s600,01 ₽/);
 expect(copied).not.toMatch(/себестоимость|зарплата|прибыль|комиссия|налоги/i);

 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await savePrice('9000');
 await openOffer();
 await expect(offer).toContainText(/Итого 7\s600,01 ₽/);
 await transfer.click();
 await expect(offer).toContainText(/Итого 8\s700,01 ₽/);
 expect(order(await read()).commercialOffer).toEqual(saved);
 await offer.getByRole('button',{name:'Заменить сохранённое КП',exact:true}).click();
 expect(order(await read()).commercialOffer.total).toBe(870001);
});

test('project children and transactions are mutually exclusive',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const id=await page.evaluate(()=>window.otHomeData().orders.find(o=>o.name==='Больница — ТЕСТ').id);
 const kids=page.locator('[data-orders-kids="'+id+'"]');
 const finance=page.locator('[data-orders-finance="'+id+'"]');
 // Normalize the initial state: active filters can auto-expand projects.
 if(await kids.evaluate(el=>el.classList.contains('az-active')))await kids.click();
 await expect(kids).not.toHaveClass(/az-active/);
 await kids.click();
 await expect(kids).toHaveClass(/az-active/);
 await finance.click();
 await expect(page.locator('#az-app')).toHaveClass(/az-on/);
 await page.goBack();
 await expect(kids).toBeVisible();
 if(await kids.evaluate(el=>el.classList.contains('az-active')))await kids.click();
 await expect(kids).not.toHaveClass(/az-active/);
 await kids.click();
 await expect(kids).toHaveClass(/az-active/);
 });

test('constructor returns one level and reopens the same project',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 const row=page.locator('[data-orders-open]').first();
 const id=await row.getAttribute('data-orders-open');
 await row.click();
 await expandCardSection(page.locator('#oc-management'));
 const entry=page.locator('[data-oc-route="constructor"]');
 await expect(entry).toBeVisible();
 await entry.click();
 const constructor=page.locator('#ot-project-constructor');
 await expect(constructor).toBeVisible();
 await expect(constructor.locator('.constructor-summary')).toHaveCount(0);
 const stages=constructor.getByRole('combobox',{name:'Этап конструктора'});
 await expect(stages.locator('option')).toHaveCount(7);
 await expect(stages).toHaveValue('object');
 await constructor.getByRole('button',{name:/Структура проекта/}).click();
 await expect(page.locator('.ot-section-card:not(#ot-project-constructor)')).toBeVisible();
 await page.goBack();
 await expect(constructor).toBeVisible();
 await stages.selectOption('review');
 await constructor.getByRole('button',{name:'Вернуться к заказу',exact:true}).click();
 await expect(constructor).toHaveCount(0);
 await expect(entry).toBeVisible();
 await entry.click();
 await expect(constructor).toBeVisible();
 await page.goBack();
 await expect(entry).toBeVisible();
 await page.goBack();
 await expect(page.locator('[data-orders-open="'+id+'"]')).toBeVisible();
 expect(errors).toEqual([]);
});

 test('floating project button creates exactly one project and opens constructor',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const before=await page.evaluate(()=>window.otHomeData().orders.length);
 const fab=page.getByRole('button',{name:'Новый проект',exact:true});
 await expect(fab).toBeVisible();
 page.once('dialog',d=>d.accept('FAB smoke project'));
 await fab.click();
 await expect(page.locator('#ot-project-constructor')).toBeVisible();
 expect(await page.evaluate(()=>window.otHomeData().orders.length)).toBe(before+1);
 await page.goBack();
 await expandCardSection(page.locator('#oc-management'));
 await expect(page.locator('[data-oc-route="constructor"]')).toBeVisible();
 });

 test('seasonal project button follows all local calendar seasons',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const fab=page.locator('#ot-project-fab');
 for(const [month,season] of [[0,'winter'],[1,'winter'],[2,'spring'],[4,'spring'],[5,'summer'],[7,'summer'],[8,'autumn'],[10,'autumn'],[11,'winter']]){
 await page.evaluate(m=>{const original=Date.prototype.getMonth;try{Date.prototype.getMonth=()=>m;window.dispatchEvent(new Event('focus'));}finally{Date.prototype.getMonth=original;}},month);
 await expect(fab).toHaveAttribute('data-season',season);
 await expect.poll(()=>fab.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(fab).toHaveAccessibleName('Новый проект');
 await expect(fab).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(fab).toBeVisible();
 }
 });

test('constructor measurement editor fills viewport and returns to same constructor',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open]').first().click();
 await expandCardSection(page.locator('#oc-management'));
 await page.locator('[data-oc-route="constructor"]').click();
 const constructor=page.locator('#ot-project-constructor');
 await constructor.getByRole('button',{name:/^Далее ·/}).click();
 await constructor.getByRole('button',{name:/Замеры и эскизы|Ввести замеры/}).click();
 const editor=page.locator('dialog.ot-constructor-fullscreen[open]');
 await expect(editor).toBeVisible();
 const bounds=await editor.boundingBox();
 const viewport=page.viewportSize();
 expect(Math.abs(bounds.width-viewport.width)).toBeLessThan(3);
 expect(Math.abs(bounds.height-viewport.height)).toBeLessThan(3);
 await page.goBack();
 await expect(editor).toHaveCount(0);
 await expect(constructor).toBeVisible();
 await expect(constructor.getByRole('combobox',{name:'Этап конструктора'})).toHaveValue('measure');
});

test('constructor preserves measurement modes and confirmed saves across steps and reload',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const windowTypes=[1,2,3].map(n=>({
   id:'type-'+n,name:'Контрольный тип '+n,count:1,mode:'simple',geometry:'rectangle',
   width:1800,height:1550,depth:280,
   parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:n+':'+i,side,length:i===2?1800:1550,depth:280,enabled:true})),
  }));
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:'wizard-fixture',name:'Проект для конструктора',parent:null,status:'В работе',windowTypes,
  }]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="wizard-fixture"]').click();
 await expandCardSection(page.locator('#oc-management'));
 await page.locator('[data-oc-route="constructor"]').click();
 const constructor=page.locator('#ot-project-constructor');
 const stages=constructor.getByRole('combobox',{name:'Этап конструктора'});
 const editor=page.locator('dialog.ot-constructor-fullscreen[open]');
 const openMeasurements=()=>constructor.getByRole('button',{name:/Замеры и эскизы|Ввести замеры/}).click();
 const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await snapshot();
 await stages.selectOption('measure');
 await openMeasurements();
 for(const [name,mode] of [['Контрольный тип 2','advanced'],['Контрольный тип 3','custom']]){
  const row=editor.locator(`details:has(> summary:has-text("${name} · 1 шт."))`);
  await row.locator(':scope > summary').click();
  await row.getByRole('button',{name:mode==='custom'?'Контур пальцем':'Вид детали и стыки',exact:true}).click();
 }
 await editor.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(editor).toHaveCount(0);
 await expect(stages).toHaveValue('measure');
 expect((await snapshot()).orders[0].windowTypes.map(w=>w.mode)).toEqual(['simple','advanced','custom']);
 await constructor.getByRole('button',{name:/^Далее ·/}).click();
 await expect(stages).toHaveValue('works');
 await constructor.getByRole('button',{name:'Предыдущий этап'}).click();
 await expect(stages).toHaveValue('measure');
 await stages.selectOption('quote');
 const openQuote=async()=>{
  await constructor.getByRole('button',{name:/Коммерческое предложение/}).click();
  await expect(editor.getByRole('heading',{name:'Просчёт и коммерческие предложения'})).toBeVisible();
 };
 await openQuote();
 await editor.getByRole('button',{name:'Добавить объём работ'}).click();
 await editor.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 await expect(editor.getByRole('status')).toContainText('Черновик сохранён');
 await editor.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(stages).toHaveValue('quote');
 await page.reload();
 await expect(stages).toHaveValue('quote');
 await openQuote();
 await expect(editor.getByText('Позиции черновика', {exact:true})).toBeVisible();
 await page.goBack();
 await expect(editor).toHaveCount(0);
 await expect(stages).toHaveValue('quote');
 const saved=await snapshot();
 expect(saved.orders.map(o=>o.id)).toEqual(before.orders.map(o=>o.id));
 expect(saved.orders[0].quoteDraftsV1.simple).toHaveLength(1);
 expect(saved.orders[0].quoteVersionsV1??[]).toEqual([]);
 expect(saved.journal).toEqual(before.journal);
});

test('project trash persists across reload and restores original identity',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 await page.addInitScript(key=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{id:'trash-test',name:'Проект для корзины',status:'В работе',parent:null}]}));},key);
 await page.goto('http://127.0.0.1:8080/');
 const row=page.locator('[data-orders-open="trash-test"]');
 await row.click({button:'right'});
 const menu=page.locator('dialog.ot-project-context[open]');
 await expect(menu).toBeVisible();
 page.once('dialog',d=>d.accept());
 await menu.getByRole('button',{name:'Удалить',exact:true}).click();
 await expect(row).toHaveCount(0);
 await expect(page.getByRole('button',{name:'ОТМЕНИТЬ',exact:true})).toBeVisible();
 await page.reload();
 await page.locator('.ot-create-menu summary').click();
 await page.getByRole('button',{name:'Корзина проектов',exact:true}).click();
 await menu.getByRole('button',{name:'Восстановить: Проект для корзины',exact:true}).click();
 await expect(row).toBeVisible();
 const db=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 expect(db.orders.filter(o=>o.id==='trash-test')).toHaveLength(1);
 expect(db.projectTrash).toEqual([]);
 expect(db.projectActions.map(a=>a.action)).toEqual(['Удаление в корзину','Восстановление']);
 expect(db.journal).toEqual([]);
 if(await page.locator('.ot-create-menu').getAttribute('open')===null)await page.locator('.ot-create-menu summary').click();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Повторить действие',exact:true}).click();
 await expect(row).toHaveCount(0);
 await page.getByRole('button',{name:'Отменить действие',exact:true}).click();
 await expect(row).toBeVisible();
 const restored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 expect(restored.orders.filter(o=>o.id==='trash-test')).toHaveLength(1);
 expect(restored.journal).toEqual([]);
});

test('project edit history supports consecutive undo and redo',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>{
 const a={id:'a',action:'Редактирование'},b={id:'b',action:'Редактирование'};
 const u={id:'u',action:'Отмена редактирования',targetActionId:'b'};
 const v={id:'v',action:'Отмена редактирования',targetActionId:'a'};
 const redo={id:'r',action:'Редактирование',redoOf:'v'};
 const db={projectActions:[a,b,u,v]};
 return [otPendingProjectEdit({projectActions:[a,b,u]})?.id,otPendingProjectEdit(db)?.id??null,otPendingProjectRedo(db)?.id,otPendingProjectRedo({projectActions:[a,b,u,v,redo]})?.id,otPendingProjectRedo({projectActions:[a,b,u,v,{id:'new',action:'Редактирование'}]})?.id??null];
 });
 expect(result).toEqual(['a',null,'v','u',null]);
});

test('empty project history disables undo and redo',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('.ot-create-menu summary').click();
 await page.getByRole('button',{name:'Журнал действий с проектами',exact:true}).click();
 const dialog=page.locator('dialog.ot-project-context[open]');
 await expect(dialog).toContainText('История пока пуста');
 await expect(dialog.getByRole('button',{name:'↶ Отменить',exact:true})).toBeDisabled();
 await expect(dialog.getByRole('button',{name:'↷ Повторить',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(dialog).toHaveCount(0);
});

test('order card reconciles a partial stage and shows an unresolved duplicate after reload',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const id='stage-finance-test';
 const stage={id:'wage-a',orderId:id,kind:'salaryPlan',workId:'work-a',stageId:'stage-a',
  qty:4,amount:80,done:true};
 const fixture={schemaVersion:1,devProjectsV1:true,
  orders:[{id,name:'Тест этапов',parent:null,status:'В работе',
   quoteVersionsV1:[{rows:[['Откосы','п.м.',10,200]],version:1,total:2000,mode:'simple',vat:0,fee:16}],
   importedCostsV1:[['Панели','шт.',1,700]],
  }],
  journal:[{id:'work-a',orderId:id,kind:'accrual',name:'Откосы',financeCentre:'slopes',
   unit:'п.м.',qty:10,amount:1000,done:false},stage]};
 await page.addInitScript(({key,fixture})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },{key,fixture});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+id+'"]').click();
 await openCardFinance(page);
 const finance=page.locator('#oc-full');
 await expect(finance).toContainText('Прогноз прибыли 980 ₽');
 await expect(finance).toContainText('Прогноз по начислениям 920 ₽');
 await expect(finance).toContainText('Фактическая прибыль 320 ₽');
 const panel=page.locator('#oc-full [data-finance-breakdown]');
 await expect(panel).toContainText('Откосы · выполнено п.м. 4');
 await expect(panel).toContainText('Откосы · фактическая выручка за п.м. 100 ₽');
 await expect(panel).toContainText('Откосы · фактическая себестоимость за п.м. 20 ₽');
 await expect(panel).toContainText('Откосы · фактическая прибыль за п.м. 80 ₽');
 const summary=()=>page.evaluate(id=>window.otFinancialSummary(id),id);
 expect(await summary()).toMatchObject({performed:400,actualCost:80,currentProfit:320,finalMargin:920});
 const duplicate={...stage,id:'retry'};
 await page.evaluate(({key,duplicate})=>{
  const db=JSON.parse(localStorage.getItem(key));
  db.journal.push(duplicate);
  localStorage.setItem(key,JSON.stringify(db));
 },{key,duplicate});
 await page.reload();
 await openCardFinance(page);
 await expect(panel).toContainText('Расчёт требует сверки');
 expect(await summary()).toMatchObject({accrued:1000,performed:null,actualCost:null,currentProfit:null,finalMargin:null,customerAdvances:null});
 await expect(page.locator('#oc-full')).toContainText('Доля исполненных работ —');
 expect(await page.evaluate(()=>window.otDatabaseSnapshot().journal)).toEqual([...fixture.journal,duplicate]);
});

test('a descendant refund requires reopening the closed project first',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1',date='2026-10-10',account='Наличные';
 const root={id:'reopen-root',name:'Закрытый проект',parent:null,status:'Закрыто',
  statusHistory:[{from:'Исполнено',to:'Закрыто',reason:'Первичная приёмка',date}]};
 const workOrder={id:'reopen-work-order',name:'Сданный этаж',parent:root.id,status:'Закрыто'};
 const refundOrder={id:'reopen-old-order',name:'Прежний подпроект',parent:root.id,status:'Отказ'};
 const journal=[
  {id:'reopen-work',kind:'accrual',name:'Откосы',orderId:workOrder.id,qty:10,unit:'п.м.',amount:1000,done:true,date},
  {id:'reopen-receipt',kind:'payment',name:'Историческая оплата',orderId:refundOrder.id,amount:1000,done:true,paid:true,account,date},
 ];
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders,journal}));
 },{key,orders:[root,workOrder,refundOrder],journal});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const original=await read();
 const summary=()=>page.evaluate(id=>window.otJointAnalytics(id).summary,root.id);
 const status=page.locator('#oc-status'), modal=page.getByRole('dialog',{name:'Операция по заказу'});
 const statusMenu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
 const changeStatus=async(to,reason)=>{
  await status.click();
  page.once('dialog',d=>d.accept(reason));
  await statusMenu.getByRole('button',{name:to==='Закрыто'?'Закрыть заказ':to+' · Доступно',exact:true}).click();
  await expect(status).toHaveText(to);
 };
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="all"]').click();
 const journalButton=page.locator('[data-orders-finance="'+refundOrder.id+'"]');
 if(!await journalButton.isVisible())await page.locator('[data-orders-kids="'+root.id+'"]').click();
 await journalButton.click();
 await page.getByRole('button',{name:'Корректировка и возврат'}).click();
 await modal.getByLabel('Тип операции').selectOption('customerRefund');
 await expect(modal.getByRole('button',{name:'Предпросмотр'})).toBeDisabled();
 await expect(modal).toContainText('Сначала повторно откройте закрытый проект');
 expect(await read()).toEqual(original);
 await modal.getByRole('button',{name:'Отмена',exact:true}).click();
 await page.locator('#az-back').click();
 await page.locator('[data-orders-open="'+root.id+'"]').click();
 await changeStatus('Исполнено','Повторно открыт для возврата');
 expect((await read()).journal).toEqual(original.journal);
 expect(await summary()).toMatchObject({accrued:1000,received:1000,receivable:0});
 await openCardFinance(page);
 await openCardOperation(page,'order-operation');
 await modal.getByLabel('Тип операции').selectOption('customerRefund');
 await expect(modal.getByLabel('Исходная запись')).toHaveValue('reopen-receipt');
 await modal.getByLabel('Сумма, ₽').fill('125.25');
 await modal.getByLabel('Причина').fill('Частичный возврат после повторного открытия');
 await modal.getByRole('button',{name:'Предпросмотр'}).click();
 await expect(modal).toContainText('0 ₽ → 125,25 ₽');
 await modal.getByRole('button',{name:'Провести'}).click();
 await expect(modal).toHaveCount(0);
 expect(await summary()).toMatchObject({accrued:1000,received:874.75,receivable:125.25});
 await status.click();
 await expect(statusMenu.getByRole('button',{name:'Закрыть заказ · Заблокировано',exact:true})).toBeDisabled();
 await statusMenu.getByRole('button',{name:'Отмена',exact:true}).click();
 await openCardOperation(page,'quick:payment');
 await page.locator('#az-name').selectOption({index:1});
 await page.locator('#az-amount').fill('125.25');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 const payment=(await read()).journal.at(-1);
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-app input[data-check="'+payment.id+'"]').check();
 await expect(page.locator('#az-app input[data-check="'+payment.id+'"]')).toBeEnabled();
 await expectInlineLedger(page);
 await changeStatus('Закрыто','Расчёт завершён');
 const final=await read();
 expect(final.orders[0].statusHistory.map(h=>[h.from,h.to,h.reason])).toEqual([
  ['Исполнено','Закрыто','Первичная приёмка'],['Закрыто','Исполнено','Повторно открыт для возврата'],
  ['Исполнено','Закрыто','Расчёт завершён'],
 ]);
 expect(final.orders.slice(1)).toEqual(original.orders.slice(1));
 expect(final.journal.slice(0,2)).toEqual(original.journal);
 expect(final.journal).toHaveLength(4);
 expect(final.journal[2]).toMatchObject({kind:'customerRefund',orderId:refundOrder.id,paymentId:'reopen-receipt',amount:125.25});
 expect(final.journal[3]).toMatchObject({kind:'payment',orderId:root.id,amount:125.25,paid:true});
 expect(await summary()).toMatchObject({accrued:1000,received:1000,receivable:0});
 await page.reload();
 expect(await read()).toEqual(final);
 expect(errors).toEqual([]);
});

test('closing a project respects parent payments and blocks reopened debt after a refund',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1', date='2026-10-10',account='Наличные';
 const root={id:'close-root',name:'Проект для закрытия',parent:null,status:'Исполнено'},
  child={id:'close-floor',name:'Закрытый этаж',parent:root.id,status:'Закрыто'},
  paidRoot={id:'close-paid',name:'Полностью оплаченный проект',parent:null,status:'Исполнено'},
  paidChild={id:'close-paid-floor',name:'Исполненный этаж',parent:paidRoot.id,status:'Исполнено'};
 const work={id:'close-work',orderId:child.id,kind:'accrual',name:'Откосы',amount:1000,qty:10,unit:'п.м.',financeCentre:'slopes',done:true,date};
 const advance={id:'close-advance',orderId:root.id,kind:'payment',name:'Аванс родителя',amount:1000,done:true,paid:true,account,date};
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders,journal}));
 },{key,orders:[root,child,paidRoot,paidChild],journal:[work,advance,
  {...work,id:'paid-floor-work',orderId:paidChild.id}, {...advance,id:'paid-root-advance',orderId:paidRoot.id},
 ]});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const original=await read();
 const status=page.locator('#oc-status'), menu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус · Исполнено'});
 const open=id=>page.locator('[data-orders-open="'+id+'"]').click();
 const setClosed=async()=>{
  const action=menu.getByRole('button',{name:'Закрыть заказ',exact:true});
  await expect(action).toBeEnabled();
  page.once('dialog',d=>d.accept('Расчёт подтверждён'));
  await action.click();
  await expect(status).toHaveText('Закрыто');
 };
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="Исполнено"]').click();
 await open(root.id);
 await openCardFinance(page);
 await openCardOperation(page,'order-operation');
 const refund=page.getByRole('dialog',{name:'Операция по заказу'});
 await refund.getByLabel('Тип операции').selectOption('customerRefund');
 await refund.getByLabel('Сумма, ₽').fill('125.25');
 await refund.getByLabel('Причина').fill('Возвращена часть аванса');
 await refund.getByRole('button',{name:'Предпросмотр'}).click();
 await refund.getByRole('button',{name:'Провести'}).click();
 await expect(refund).toHaveCount(0);
 const beforeClose=await read();
 await status.click();
 await expect(menu.getByRole('button',{name:'Закрыть заказ · Заблокировано',exact:true})).toBeDisabled();
 await expect(menu).toContainText('Долг заказчика по проекту: 125,25 ₽');
 expect(await read()).toEqual(beforeClose);
 await menu.getByRole('button',{name:'Отмена',exact:true}).click();
 await openCardOperation(page,'quick:payment');
 await page.locator('#az-name').selectOption({index:1});
 await page.locator('#az-amount').fill('125.25');
 await page.locator('#az-save').click();
 await expect(page.locator('#az-modal')).not.toHaveClass(/az-visible/);
 const payment=(await read()).journal.at(-1);
 expect(payment).toMatchObject({kind:'payment',orderId:root.id,amount:125.25});
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-app input[data-check="'+payment.id+'"]').check();
 await expect(page.locator('#az-app input[data-check="'+payment.id+'"]')).toBeEnabled();
 await expectInlineLedger(page);
 const settled=await read();
 await status.click();
 await setClosed();
 await page.locator('#oc-back').click();
 const childRow=page.locator('[data-orders-open="'+paidChild.id+'"]');
 if(!await childRow.isVisible())await page.locator('[data-orders-kids="'+paidRoot.id+'"]').click();
 await open(paidChild.id);
 await status.click();
 await setClosed();
 const closed=await read();
 expect(closed.orders.map(o=>o.status)).toEqual(['Закрыто','Закрыто','Исполнено','Закрыто']);
 expect(closed.journal).toEqual(settled.journal);
 expect(closed.journal.slice(0,original.journal.length)).toEqual(original.journal);
 expect(closed.journal.slice(original.journal.length).map(t=>[t.orderId,t.kind,t.amount,t.paid])).toEqual([
  [root.id,'customerRefund',125.25,true],[root.id,'payment',125.25,true],
 ]);
 await page.reload();
 expect(await read()).toEqual(closed);
 expect(errors).toEqual([]);
});

test('project debt includes earlier payments without clearing the journal date filter',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1', oldDate='2026-10-10', date='2026-11-02', account='Наличные';
 const order=(id,name,parent=null)=>({id,name,parent,status:'В работе',date:oldDate});
 const root=order('dated-root','Проект с историей');
 const first={...order('dated-floor-a','Текущий этаж',root.id),date};
 const second=order('dated-floor-b','Предыдущий этаж',root.id);
 const work=(orderId,amount)=>({id:orderId+'-work',orderId,kind:'accrual',name:'Откосы',amount,qty:10,unit:'п.м.',financeCentre:'slopes',done:true,date:oldDate});
 const advance={id:'dated-advance',orderId:root.id,kind:'payment',name:'Аванс за октябрь',amount:900,done:true,paid:true,account,date:oldDate};
 const journal=[work(first.id,600),work(second.id,400),advance,
  {...advance,id:'dated-refund',kind:'customerRefund',name:'Возврат в ноябре',paymentId:advance.id,amount:125.25,comment:'Часть аванса возвращена',date},
  {...advance,id:'dated-draft',name:'Неподтверждённая оплата',amount:300,done:false,paid:false,date},
  {id:'dated-expense',orderId:first.id,kind:'expense',name:'Текущая доставка',amount:50,done:true,paid:true,account,date},
 ];
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders,journal}));
 },{key,orders:[root,first,second],journal});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 const period=page.locator('#orders-screen [data-ot-datebar]');
 await period.locator('[data-date-open]').click();
 await period.locator('[data-date-mode="custom"]').click();
 await period.locator('[data-date-start]').fill(date);
 await period.locator('[data-date-end]').fill(date);
 await period.locator('[data-date-apply]').click();
 const selectedPeriod=await period.locator('[data-date-open]').textContent();
 expect(selectedPeriod).toContain('02.11.2026');
 await page.locator('[data-orders-open="'+root.id+'"]').click();
 const debtCard=page.locator('#oc-summary [data-oc-fin="receivable"]');
 const finance=page.locator('#az-app'), content=finance.locator('#az-content');
 const rows=id=>content.locator('[data-edit="'+id+'"]');
 await expect(debtCard.locator('b')).toHaveText('225,25 ₽');
 await debtCard.click();
 await expect(finance.locator('#az-stats strong')).toHaveText('225,25 ₽');
 await expect(finance).toContainText('Долг за всё время');
 await expect(finance.locator('[data-ot-datebar]')).toBeHidden();
 await expect(finance.getByRole('button',{name:'Просчёт',exact:true})).toBeHidden();
 await finance.getByRole('button',{name:'Все операции',exact:true}).click();
 for(const id of ['dated-floor-a-work','dated-floor-b-work','dated-advance','dated-refund'])await expect(rows(id).first()).toBeVisible();
 await expect(rows('dated-draft')).toHaveCount(0);
 await expect(rows('dated-expense')).toHaveCount(0);
 await finance.getByRole('button',{name:'Все транзакции ›'}).click();
 await expect(finance.locator('[data-date-open]')).toHaveText(selectedPeriod);
 await expect(rows('dated-refund').first()).toBeVisible();
 await expect(rows('dated-draft').first()).toBeVisible();
 await expect(rows('dated-advance')).toHaveCount(0);
 await finance.locator('#az-back').click();
 await expect(debtCard.locator('b')).toHaveText('225,25 ₽');
 await page.locator('#oc-back').click();
 await expect(period.locator('[data-date-open]')).toHaveText(selectedPeriod);
 const child=page.locator('[data-orders-open="'+first.id+'"]');
 if(!await child.isVisible())await page.locator('[data-orders-kids="'+root.id+'"]').click();
 await child.click();
 await expect(debtCard).toContainText('По проекту целиком');
 await expect(debtCard.locator('b')).toHaveText('225,25 ₽');
 await debtCard.click();
 await expect(finance.locator('#az-stats strong')).toHaveText('225,25 ₽');
 await expect(finance).toContainText(root.name);
 expect(await read()).toEqual(before);
 expect(errors).toEqual([]);
});

test('payment filters settle a parent advance and refund once for the whole project',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',date='2026-12-01',account='Наличные';
 const orders=[
  {id:'payment-root',name:'Проект с авансом',parent:null,status:'В работе'},
  {id:'payment-floor-a',name:'Этаж А',parent:'payment-root',status:'В работе'},
  {id:'payment-floor-b',name:'Этаж Б',parent:'payment-root',status:'В работе'},
  {id:'payment-peer-debt',name:'Самостоятельный непогашенный заказ',parent:null,status:'В работе'},
  {id:'payment-peer-extra',name:'Самостоятельная переплата',parent:null,status:'В работе'},
 ];
 const accrual=(orderId,amount)=>({id:orderId+'-work',orderId,kind:'accrual',name:'Откосы',financeCentre:'slopes',unit:'п.м.',qty:10,amount,done:true,date});
 const paid=(orderId,amount)=>({id:orderId+'-advance',orderId,kind:'payment',name:'Аванс',amount,done:true,paid:true,account,date});
 const journal=[accrual('payment-floor-a',600),accrual('payment-floor-b',400),paid('payment-root',1000),
  accrual('payment-peer-debt',300),accrual('payment-peer-extra',100),paid('payment-peer-extra',250)];
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders,journal}));
 },{key,orders,journal});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 const root=page.locator('[data-orders-open="payment-root"]');
 const unpaid=page.locator('[data-orders-open="payment-peer-debt"]');
 const overpaid=page.locator('[data-orders-open="payment-peer-extra"]');
 const debt=page.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Мне должны'});
 const summary=()=>page.evaluate(()=>window.otJointAnalytics('payment-root').summary);
 const filter=page.locator('#ot-orders-payment');
 const heading=page.locator('#ot-filter-caption');
 if(await heading.locator('..').getAttribute('open')===null)await heading.click();
 expect(await summary()).toMatchObject({accrued:1000,received:1000,receivable:0});
 await filter.selectOption('paid');
 await expect(root).toBeVisible();
 await expect(unpaid).toHaveCount(0);
 await expect(overpaid).toBeVisible();
 await expect(debt.locator('strong')).toHaveText('0 ₽');
 await filter.selectOption('unpaid');
 await expect(root).toHaveCount(0);
 await expect(unpaid).toBeVisible();
 await expect(debt.locator('strong')).toHaveText('300 ₽');
 await filter.selectOption('all');
 const execution=value=>page.locator('#ot-orders-execution').evaluate((select,value)=>{
  select.value=value;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 },value);
 await execution('attention');
 await expect(root).toHaveCount(0);
 await expect(unpaid).toBeVisible();
 await execution('all');
 expect(await read()).toEqual(before);

 await filter.selectOption('paid');
 await page.locator('[data-orders-finance="payment-root"]').click();
 await page.getByRole('button',{name:'Корректировка и возврат'}).click();
 const dialog=page.getByRole('dialog',{name:'Операция по заказу'});
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 await dialog.getByLabel('Причина').fill('Возвращена часть аванса');
 await dialog.getByLabel('Сумма, ₽').fill('125.25');
 await dialog.getByRole('button',{name:'Предпросмотр'}).click();
 await expect(dialog).toContainText('0 ₽ → 125,25 ₽');
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Провести'}).click();
 await expect(dialog).toHaveCount(0);
 expect(await summary()).toMatchObject({accrued:1000,received:874.75,receivable:125.25});
 await page.locator('#az-back').click();
 await expect(root).toHaveCount(0);
 await expect(overpaid).toBeVisible();
 await filter.selectOption('unpaid');
 await expect(root).toBeVisible();
 await expect(unpaid).toBeVisible();
 await expect(overpaid).toHaveCount(0);
 await expect(debt.locator('strong')).toHaveText('425,25 ₽');
 await page.locator('#ot-orders-query').fill('Этаж Б');
 await expect(root).toBeVisible();
 await expect(page.locator('[data-orders-open="payment-floor-a"]')).toHaveCount(0);
 await expect(debt.locator('strong')).toHaveText('125,25 ₽');
 await expect(debt).toContainText('По проектам целиком');
 await filter.selectOption('paid');
 await expect(root).toHaveCount(0);
 await filter.selectOption('all');
 await execution('attention');
 await expect(root).toBeVisible();
 await expect(debt.locator('strong')).toHaveText('125,25 ₽');
 const after=await read();
 expect(after.orders).toEqual(before.orders);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'customerRefund',orderId:'payment-root',paymentId:'payment-root-advance',amount:125.25});
 expect(errors).toEqual([]);
});

test('orders use the same journal forecast as the card after cancelling unfinished work',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',date='2026-12-01';
 const orders=[
  {id:'forecast-ledger',name:'Сверка · журнал',parent:null,status:'В работе'},
  {id:'forecast-plan',name:'Сверка · план',parent:null,status:'В работе',
   quoteVersionsV1:[{rows:[['Откосы','п.м.',10,200]],version:1,total:2000,mode:'simple',vat:0,fee:16}],
   importedCostsV1:[['Панели','шт.',1,700]]},
  {id:'forecast-unknown',name:'Требует сверки',parent:null,status:'В работе'},
 ];
 const work={id:'forecast-work',orderId:'forecast-ledger',kind:'accrual',name:'Откосы',financeCentre:'slopes',unit:'п.м.',qty:10,amount:1000,done:false,date};
 const wage={id:'forecast-wage',orderId:work.orderId,kind:'salaryPlan',workId:work.id,stageId:'forecast-stage',qty:4,amount:80,done:true,date};
 const uncertain={...work,id:'unresolved-work',orderId:'forecast-unknown'};
 const uncertainWage={...wage,id:'unresolved-wage',workId:uncertain.id,orderId:uncertain.orderId};
 const journal=[work,wage,
  {id:'forecast-wage-planned',orderId:work.orderId,kind:'salaryPlan',workId:work.id,amount:100,done:false,date},
  {id:'forecast-tax',orderId:work.orderId,kind:'tax',amount:35.25,done:false,date},
  {id:'forecast-cancel',orderId:work.orderId,kind:'orderAdjustment',workId:work.id,amount:0,remainingWorkQty:4,done:true,comment:'Отмена невыполненного остатка',date},
  uncertain,uncertainWage,{...uncertainWage,id:'unresolved-duplicate'},
 ];
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders,journal}));
 },{key,orders,journal});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 const list=page.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Прогноз чистой прибыли'});
 const filters=page.locator('#ot-filter-caption');
 if(await filters.locator('..').getAttribute('open')===null)await filters.click();
 const query=page.locator('#ot-orders-query');
 await query.fill('Сверка · журнал');
 const forecast=()=>list.locator('strong');
 expect(await page.evaluate(()=>window.otFinancialSummary('forecast-ledger'))).toMatchObject({accrued:400,performed:400,finalMargin:244.75});
 await expect(forecast()).toHaveText('244,75 ₽');
 await page.locator('[data-orders-open="forecast-ledger"]').click();
 const card=page.locator('#ot-order-card');
 await openCardFinance(page);
 await expect(card.locator('#oc-full')).toContainText('Прогноз прибыли 244,75 ₽');
 await page.locator('#oc-back').click();
 await query.fill('Сверка · план');
 await expect(forecast()).toHaveText('980 ₽');
 await query.fill('Сверка ·');
 await expect(forecast()).toHaveText(/1\s224,75 ₽/);
 await query.fill('');
 await expect(forecast()).toHaveText('—');
 await expect(list).toContainText('Проверьте этапы работ и стоимость складских списаний');
 await expect(page.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Мне должны'}).locator('strong')).toHaveText(/1\s400 ₽/);
 expect(await read()).toEqual(before);
 expect(errors).toEqual([]);
});

test('a cash refund changes settlement but leaves the approved plan and partial work intact',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1',id='plan-fact-refund',date='2026-12-01',account='Наличные';
 const order={id,name:'План, факт и возврат',parent:null,status:'В работе',
  quoteVersionsV1:[{rows:[['Откосы','п.м.',10,200]],version:1,total:2000,mode:'simple',vat:0,fee:16}],
  importedCostsV1:[['Панели','шт.',1,700]],
  costCompareBaselineV1:{schema:1,sourceId:'quote:1',quoteCents:200000,costCents:70000,profitCents:98000}};
 const journal=[
  {id:'work',orderId:id,kind:'accrual',name:'Откосы',financeCentre:'slopes',unit:'п.м.',qty:10,amount:1000,done:false,date},
  {id:'wage',orderId:id,kind:'salaryPlan',workId:'work',stageId:'stage',qty:4,amount:80,done:true,date},
  {id:'advance',orderId:id,kind:'payment',name:'Аванс',amount:500,done:true,paid:true,account,date},
  {id:'transport',orderId:id,kind:'expense',name:'Доставка',amount:40,account,paid:true,done:true,date},
 ];
 await page.addInitScript(({key,order,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal}));
 },{key,order,journal});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(id=>({db:window.otDatabaseSnapshot(),summary:window.otFinancialSummary(id),
  cash:window.otAccountReport().balances['Наличные']}),id);
 const before=await read();
 const unchanged={accrued:1000,performed:400,salaryAccrued:80,actualCost:120,currentProfit:280,finalMargin:880};
 expect(before.summary).toMatchObject({...unchanged,received:500,receivable:500,customerAdvances:100,cashIncome:500,
  customerRefunds:0,expensesPaid:40,actualMargin:460});
 const card=page.locator('#ot-order-card');
 const tab=name=>card.getByRole('tab',{name,exact:true}).click();
 const metric=(scope,label)=>scope.locator('.oc-metric').filter({hasText:new RegExp('^'+label+' ')}).locator('b');
 const checkPlan=async()=>{
  await tab('Расчёт');
  await showCalculationBlock(page,'analysis');
  const comparison=card.locator('[data-cost-compare]');
  if(await comparison.getAttribute('open')===null)await comparison.locator('summary').click();
  for(const [label,value] of [['Исходное КП',/2\s000 ₽/],['Текущее КП',/2\s000 ₽/],
   ['Текущая себестоимость','700 ₽'],['Текущая плановая прибыль','980 ₽'],['Изменение плановой прибыли','0 ₽']])
   await expect(metric(comparison,label)).toHaveText(value);
  await openCardFinance(page);
  const finance=card.locator('#oc-full');
  for(const [label,value] of [['Фактическая себестоимость','120 ₽'],['Фактическая прибыль','280 ₽'],
   ['Прогноз прибыли','980 ₽'],['Прогноз по начислениям','880 ₽']])await expect(metric(finance,label)).toHaveText(value);
  const details=finance.locator('.oc-finance-details').first();
  if(await details.getAttribute('open')===null)await details.locator('summary').click();
  await expect(metric(details,'Исполнено работ')).toHaveText('400 ₽');
  await expect(metric(details,'Доля исполненных работ')).toHaveText('40 %');
  return details;
 };
 await page.locator('[data-orders-open="'+id+'"]').click();
 await checkPlan();
 await openCardOperation(page,'order-operation');
 const dialog=page.getByRole('dialog',{name:'Операция по заказу'});
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 await dialog.getByLabel('Сумма, ₽').fill('125.25');
 await dialog.getByLabel('Причина').fill('Возврат части аванса');
 await dialog.getByRole('button',{name:'Предпросмотр'}).click();
 await expect(dialog).toContainText('500 ₽ → 374,75 ₽');
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Провести'}).click();
 await expect(dialog).toHaveCount(0);
 const after=await read();
 expect(after.summary).toMatchObject({...unchanged,received:374.75,receivable:625.25,customerAdvances:0,
  cashIncome:500,customerRefunds:125.25,expensesPaid:165.25,actualMargin:334.75});
 expect(after.cash).toBe(334.75);
 expect(after.db.orders).toEqual(before.db.orders);
 expect(after.db.journal.slice(0,-1)).toEqual(before.db.journal);
 expect(after.db.journal.at(-1)).toMatchObject({kind:'customerRefund',orderId:id,paymentId:'advance',amount:125.25});
 const details=await checkPlan();
 await expect(card.locator('#oc-summary').getByRole('button',{name:/Получено/})).toContainText('374,75 ₽');
 await expect(metric(details,'Оплаченные расходы')).toHaveText('165,25 ₽');
 await expect(metric(details,'В том числе возвраты заказчику')).toHaveText('125,25 ₽');
 await page.locator('#oc-back').click();
 await page.locator('[data-orders-finance="'+id+'"]').click();
 const footer=page.locator('#az-content .az-total-footer').filter({hasText:'Денежный остаток'});
 for(const mode of ['Дерево','Все операции']){
  await page.getByRole('button',{name:mode,exact:true}).click();
  await expect(footer.locator('strong')).toHaveText('334,75 ₽');
  await expect(footer).toContainText('Поступления 500 ₽ − оплаченные расходы 165,25 ₽');
  await expect(footer).toContainText('В расходах учтены возвраты заказчику: 125,25 ₽');
 }
 await page.reload();
 expect(await read()).toEqual(after);
 expect(errors).toEqual([]);
});

test('a project reconciles partial work, parent payments and returns in the same journal',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const order=(id,parent=null)=>({id,parent,name:id,status:'В работе'});
 const orders=[order('ledger-root'),order('ledger-floor','ledger-root'),
  order('ledger-work','ledger-floor'),order('other-project')];
 const date='2026-12-01',account='Наличные';
 const work={id:'work',orderId:'ledger-work',kind:'accrual',name:'Откосы',financeCentre:'slopes',
  qty:10,unit:'п.м.',amount:1000,done:false,date};
 const advance={id:'advance',orderId:'ledger-root',kind:'payment',amount:500,done:true,date,account};
 const fixture={schemaVersion:1,orders,journal:[work,advance,
  {...advance,id:'draft',amount:99,paid:false},
  {id:'ledger-wage-paid',orderId:work.orderId,kind:'salaryPay',
   person:'Бригада: Тест',amount:50,date,account,paid:true,done:true},
  {...work,id:'other-work',orderId:'other-project',qty:2,amount:200,done:true},
  {...advance,id:'other-payment',orderId:'other-project',amount:250,paid:true}]};
 await page.addInitScript(({key,fixture})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },{key,fixture});
 await page.goto('http://127.0.0.1:8080/');
 const entries=await page.evaluate(({work,date,account})=>{
  const materials=window.otMaterialCore.read().items;
  const material=materials.find(m=>window.otMaterialCore.units(m).some(u=>u.name===m.unit&&u.factor===1));
  const location='Основной склад';
  const purchase={id:'ledger-purchase',kind:'purchase',qty:10,unit:material.unit,price:10,amount:100,
   done:true,paid:true,location,date,account,counterparty:'Тестовый поставщик'};
  Object.assign(purchase,window.otMaterialCore.bind(purchase,material.id,null));
  window.otAddStockPurchase(purchase);
  const brigade={id:'ledger-brigade',name:'Тест',members:['Тестовый монтажник']};
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({...window.otDirectoryAPI.read(),brigadesV1:[brigade]}));
  window.otAddStockMove(window.OtObjectStock.movement({id:'ledger-move',material,unit:material.unit,
   qty:4,date,from:{type:'main'},to:{type:'brigade',id:brigade.id}}));
  const event={id:'ledger-stage',workId:work.id,brigadeId:brigade.id,qty:4,date};
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:4}],brigadeIds:[brigade.id]});
  const stage={plan,event,work,brigade,rate:20,usage:[{materialId:material.id,unit:material.unit,qty:4}]};
  const [,issue]=window.otCommitBrigadeStage(stage).entries;
  window.otReturnStock(issue.id,1,location,date,'Излишек');
  const supplierReturn=window.otReturnToSupplier({id:'ledger-supplier-return',purchaseId:purchase.id,
   qty:2,unit:material.unit,location,date,reason:'Излишек'});
  const refund={id:'ledger-refund',returnId:supplierReturn.id,account,amount:20,date};
  window.otReceiveSupplierRefund(refund);
  const journal=window.otStockJournal();
  const attempts=[()=>window.otCommitBrigadeStage(stage),
   ()=>window.otReturnStock(issue.id,4,location,date,'Превышение'),
   ()=>window.otReceiveSupplierRefund({...refund,id:'refund-retry'})];
  const rejected=attempts.map(attempt=>{try{attempt();return false;}catch{return true;}});
  const stock=window.otStockReport(journal,materials).rows.find(r=>r.id===material.id);
  return {journal,after:window.otStockJournal(),rejected,stock,integrity:window.otJournalIntegrity(window.otDatabaseSnapshot())};
 },{work,date,account});
 expect(entries.rejected).toEqual([true,true,true]);
 expect(entries.after).toEqual(entries.journal);
 expect(entries.integrity).toEqual([]);
 expect(entries.stock).toMatchObject({qty:5,value:50});
 expect(entries.journal.filter(t=>t.kind==='stockReturn')).toMatchObject([{amount:-10,returnOf:'stage:ledger-stage:material:0'}]);
 await page.locator('[data-orders-open="ledger-root"]').click();
 await expect(page.locator('#oc-summary [data-oc-fin="receivable"] b')).toHaveText('500 ₽',{timeout:3000});
 await expect(page.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Мне должны'}).locator('strong')).toHaveText('500 ₽');
 await expect(page.locator('#ot-orders-financial-stats .ot-finance-card').filter({hasText:'Приходы'}).locator('strong')).toHaveText('770 ₽');
 await page.locator('#oc-summary [data-oc-fin="receivable"]').click();
 await expect(page.locator('#az-stats strong')).toHaveText('500 ₽');
 await page.reload();
 await expect(page.locator('#az-stats strong')).toHaveText('500 ₽');
 const report=await page.evaluate(()=>{
  const journal=window.otStockJournal();
  return {journal,project:window.otJointAnalytics('ledger-root').summary,
   company:window.otFinancialSummary(),money:window.otFinanceReconciliation(journal),
   direct:window.otFinancialSummary('ledger-work')};
 });
 expect(report.journal).toEqual(entries.journal);
 expect(report.project).toMatchObject({accrued:1000,performed:400,received:500,plannedIncome:99,
  receivable:500,customerAdvances:100,salaryAccrued:80,salaryPaid:50,salaryOwed:30,currentProfit:290,finalMargin:890});
 expect(report.direct).toMatchObject({received:0,receivable:1000,currentProfit:290});
 expect(report.company).toMatchObject({received:750,receivable:500,customerAdvances:150,supplierRefunds:20,
  supplierReceivable:0,stockIssues:[],actualMargin:620});
 expect(report.money).toMatchObject({income:770,netExpenses:150,balance:620,consistent:true});
});

test('joint production reconciles saved offers against a single shared estimate on mobile',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const child=(id,name,total)=>({id,name,parent:'combined-plan',status:'В работе',
  importedCostsV1:[['Индивидуальная смета','шт.',1,9999]],
  quoteVersionsV1:[{rows:[[name,'п.м.',1,total]],project:name,version:1,total,mode:'simple',vat:0,fee:16}],
 });
 const root={id:'combined-plan',name:'Проект для совместной сметы',parent:null,status:'В работе',
  jointEstimateV1:{version:1,id:'plan',orderIds:['slopes','sills'],total:110000,individual:[],
   costs:[{name:'Панели и расходники',category:'Материалы',qty:1,unit:'компл.',price:800,amount:80000},
    {name:'Доставка',category:'Прочие расходы',qty:1,unit:'услуга',price:300,amount:30000}],
  },
 };
 const slopes=child('slopes','Откосы проекта',2000),sills=child('sills','Подоконники проекта',1000);
 const journal=[{id:'advance',kind:'payment',orderId:root.id,amount:999,done:true,paid:true}];
 await page.addInitScript(({key,fixture})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },{key,fixture:{schemaVersion:1,devProjectsV1:true,orders:[root,slopes,sills],journal}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const open=async()=>{
  const card=page.locator('#ot-order-card');
  if(!await card.evaluate(el=>el.classList.contains('open')))
   await page.locator('[data-orders-open="combined-plan"]').click();
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  const joint=page.getByRole('button',{name:'Единое КП подпроектов',exact:true});
  await showCalculationBlock(page,'quote');
  await joint.click();
 };
 await page.goto('http://127.0.0.1:8080/');
 await open();
 const dialog=page.locator('dialog[open]');
 await dialog.getByRole('button',{name:'Предпросмотр',exact:true}).click();
 await expect(dialog).toContainText(/Итого 3\s000 ₽/);
 const panel=dialog.locator('[data-production-finance]');
 await panel.getByText('Себестоимость по видам работ',{exact:true}).click();
 await panel.getByRole('button',{name:'Загрузить позиции расчёта'}).click();
 const button=panel.getByRole('button',{name:'Сверить себестоимость и КП'});
 await button.click();
 await expect(panel).toContainText(/Себестоимость без комиссии · 1\s100,00 ₽/);
 await expect(panel).toContainText(/Прибыль до НДС · 1\s420,00 ₽/);
 await expect(panel).toContainText('Осталось распределить');
 await panel.getByText('Коммерческие позиции',{exact:true}).click();
 for(const [name,centre] of [[slopes.name,'slopes'],[sills.name,'sills']]){
  await panel.getByText(name+' · КП 1',{exact:true}).click();
  await panel.getByLabel(new RegExp(name+' · 1')).selectOption(centre);
 }
 await panel.getByText('Позиции сметы и закупки',{exact:true}).click();
 const line=panel.locator('details').filter({has:page.getByText('Панели и расходники · 800,00 ₽',{exact:true})}).last();
 await line.locator('summary').first().click();
 await line.getByLabel('Вид работ',{exact:true}).selectOption('common');
 await panel.getByText('Метраж и общие затраты',{exact:true}).click();
 await panel.getByLabel('Откосы · оплачиваемые п.м.').fill('2');
 await panel.getByLabel('Подоконники · оплачиваемые п.м.').fill('1');
 await panel.getByLabel('Распределение общих затрат').selectOption('meters');
 await button.click();
 await expect(panel.getByText('На погонный метр · 3 п.м.',{exact:true})).toBeVisible();
 await expect(panel).not.toContainText('Осталось распределить');
 const pdf=page.waitForEvent('download');
 await panel.getByRole('button',{name:'Скачать КП · Откосы',exact:true}).click();
 const savedPdf=await pdf;
 expect(savedPdf.suggestedFilename()).toMatch(/Откосы.*\.pdf$/);
 const bytes=require('node:fs').readFileSync(await savedPdf.path());
 expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
 await dialog.getByRole('button',{name:'Сохранить версию единого КП'}).click();
 await expect(dialog).toContainText('Версия сохранена');
 const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 const stored=await read();
 expect(stored.journal).toEqual(journal);
 expect(stored.orders.find(row=>row.id===slopes.id).quoteVersionsV1).toEqual(slopes.quoteVersionsV1);
 expect(stored.orders.find(row=>row.id===root.id).jointQuoteVersionsV1).toHaveLength(1);
 await dialog.getByRole('button',{name:'Сохранить версию единого КП'}).click();
 expect(await read()).toEqual(stored);
 await page.reload();
 await open();
 await dialog.getByText(/Версия 1 · 3\s000 ₽/).click();
 await dialog.getByRole('button',{name:'Открыть сохранённую версию'}).click();
 await expect(dialog).toContainText(/Итого 3\s000 ₽/);
 expect(errors).toEqual([]);
});

test('single-order production uses the selected confirmed or draft quote without posting costs',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const id='single-planning';
 const saved={rows:[['Откосы','п.м.',2,1000]],version:1,total:2000,mode:'simple',vat:0,fee:16};
 const order={id,name:'Смета одного заказа',parent:null,status:'В работе',quoteVersionsV1:[saved],
  quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м.',2,750]],extended:[],vat:0,fee:0},
  importedCostsV1:[['Панели','шт.',1,700]],
  importedPaidWorksV1:[{id:'historical',name:'Монтаж другого этапа',quantity:1,unit:'п.м.',amount:500}],
 };
 await page.addInitScript(({key,fixture})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },{key,fixture:{schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="single-planning"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openQuoteTerms(page);
 const panel=page.locator('dialog[open] [data-production-finance]');
 await panel.getByText('Себестоимость по видам работ',{exact:true}).click();
 await panel.getByRole('button',{name:'Загрузить позиции расчёта'}).click();
 const calculate=panel.getByRole('button',{name:'Сверить себестоимость и КП'});
 await calculate.click();
 await expect(panel).toContainText('Исторически оплаченные работы требуют сверки');
 await expect(panel).toContainText(/Выручка по КП · 2\s000,00 ₽/);
 await expect(panel).toContainText('Комиссия · 320,00 ₽');
 await panel.getByLabel('Версия для сверки').selectOption('draft');
 await calculate.click();
 await expect(panel).toContainText(/Выручка по КП · 1\s500,00 ₽/);
 await expect(panel).toContainText('Комиссия · 0,00 ₽');
 const after=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 expect(after.journal).toEqual([]);
 expect(after.orders[0].quoteVersionsV1).toEqual([saved]);
});

test('mobile order operations independently revise, reverse and refund through the same journal',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1', date='2026-12-01', account='Наличные';
 const root={id:'refund-root',name:'Тест возврата',status:'В работе'};
 const child={id:'refund-work',name:'Тест работ',status:'В работе',parent:root.id};
 const work={id:'work-refund',kind:'accrual',orderId:child.id,financeCentre:'slopes',
  name:'Белые откосы',amount:1000,qty:10,unit:'п/м',done:false,date};
 const stage={id:'stage-refund',kind:'salaryPlan',orderId:child.id,workId:work.id,stageId:'stage-refund-id',
  name:work.name,amount:80,qty:4,done:true,unit:'п/м',date};
 const payment={id:'payment-refund',kind:'payment',orderId:root.id,name:'Аванс',
  amount:500,done:true,paid:true,account,date};
 const cashExpense={id:'transport-refund',kind:'expense',orderId:child.id,name:'Доставка',
  amount:40,account,paid:true,done:true,date};
 const journal=[work,stage,payment,cashExpense,{...payment,id:'draft-refund',name:'Черновик оплаты',paid:false}];
 await page.addInitScript(({key,orders,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders,journal}));
 },{key,orders:[root,child],journal});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8080/');
 const summary=()=>page.evaluate(id=>window.otJointAnalytics(id).summary,root.id);
 const workLedger=page.locator('[data-orders-finance="refund-work"]');
 if(!await workLedger.isVisible())await page.locator('[data-orders-kids="refund-root"]').click();
 await workLedger.click();
 const dialog=page.locator('.ot-order-operation');
 const open=()=>page.getByRole('button',{name:'Корректировка и возврат'}).click();
 const preview=()=>dialog.getByRole('button',{name:'Предпросмотр'}).click();
 const post=()=>dialog.getByRole('button',{name:'Провести'}).click();
 const postAndWait=async()=>{
  await post();
  // Web Locks can still be waiting for the journal after the click returns.
  await expect(dialog).toHaveCount(0);
 };
 const reason=(value)=>dialog.getByLabel('Причина').fill(value);
 await open();
 await dialog.getByLabel('Вид работ',{exact:true}).fill('Подоконники');
 await dialog.getByLabel('Объём',{exact:true}).fill('3');
 await dialog.getByLabel('Стоимость оставшихся работ, ₽').fill('900');
 await dialog.getByLabel('Раздел аналитики').selectOption('sills');
 await reason('Согласован новый остаток работ');
 await preview();
 await expect(dialog).toContainText('1\u00a0000 ₽ → 1\u00a0300 ₽');
 expect(await summary()).toMatchObject({accrued:1000,performed:400,received:500,currentProfit:280});
 await postAndWait();
 expect(await summary()).toMatchObject({accrued:1300,performed:400,received:500,currentProfit:280,finalMargin:1180});
 await open();
 await dialog.getByLabel('Тип операции').selectOption('executionReversal');
 await reason('Ошибочно подтверждён этап');
 await preview();
 await expect(dialog).toContainText('400 ₽ → 0 ₽');
 await postAndWait();
 expect(await summary()).toMatchObject({accrued:1300,performed:0,received:500,currentProfit:-120,finalMargin:1180});
 await open();
 await dialog.getByLabel('Тип операции').selectOption('executionReversal');
 await expect(dialog.getByRole('button',{name:'Предпросмотр'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Отмена'}).click();
 await page.locator('#az-back').click();
 await page.locator('[data-orders-finance="refund-root"]').click();
 await open();
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 await expect(dialog.getByLabel('Исходная запись').locator('option')).toHaveCount(1);
 await dialog.getByLabel('Сумма, ₽').fill('500.01');
 await reason('Первая часть возврата аванса');
 await preview();
 await expect(dialog).toContainText('в пределах подтверждённой оплаты');
 await expect(dialog.getByRole('button',{name:'Провести'})).toBeDisabled();
 await dialog.getByLabel('Сумма, ₽').fill('125.25');
 await preview();
 await expect(dialog).toContainText('500 ₽ → 374,75 ₽');
 await postAndWait();
 expect(await summary()).toMatchObject({accrued:1300,performed:0,received:374.75,
  receivable:925.25,currentProfit:-120,finalMargin:1180,customerRefunds:125.25});
 await open();
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 const refundAmount=dialog.getByLabel('Сумма, ₽');
 await refundAmount.fill('375');
 await reason('Проверка лимита остатка');
 await preview();
 await expect(dialog).toContainText('в пределах подтверждённой оплаты');
 await refundAmount.fill('374.75');
 await reason('Возврат остатка аванса');
 await preview();
 await expect(dialog).toContainText('374,75 ₽ → 0 ₽');

 const addBalance=(tab,id,account)=>tab.evaluate(({id,account,date})=>{
  window.otAddMoneyOperation({id,kind:'openingBalance',orderId:null,account,date,amount:10,done:true,paid:true});
 },{id,account,date});
 await addBalance(page,'same-tab-balance','Р/с с НДС');
 await post();
 await expect(dialog.getByRole('alert')).toHaveText('Журнал изменился. Обновите предпросмотр.');
 await expect(dialog.getByRole('button',{name:'Провести'})).toBeDisabled();
 expect((await summary()).customerRefunds).toBe(125.25);
 await refundAmount.fill('374.75');
 await preview();

 const other=await page.context().newPage();
 await other.goto('http://127.0.0.1:8080/');
 await addBalance(other,'other-tab-balance','Р/с без НДС');
 await post();
 await expect(dialog.getByRole('alert')).toContainText('База изменилась в другой вкладке');
 await expect(dialog.getByRole('button',{name:'Провести'})).toBeDisabled();
 expect(await other.evaluate(id=>window.otJointAnalytics(id).summary.customerRefunds,root.id)).toBe(125.25);
 await page.reload();
 await expect(page.locator('#az-app')).toBeVisible();
 await open();
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 await refundAmount.fill('374.75');
 await reason('Возврат остатка аванса');
 await preview();

 await other.locator('[data-orders-finance="refund-root"]').click();
 await other.getByRole('button',{name:'Корректировка и возврат'}).click();
 const otherDialog=other.getByRole('dialog',{name:'Операция по заказу'});
 await otherDialog.getByLabel('Тип операции').selectOption('customerRefund');
 await otherDialog.getByLabel('Сумма, ₽').fill('374.75');
 await otherDialog.getByLabel('Причина').fill('Возврат остатка аванса');
 await otherDialog.getByRole('button',{name:'Предпросмотр'}).click();
 await Promise.all([
  dialog.getByRole('button',{name:'Провести'}).evaluate(button=>{button.click();button.click();}),
  otherDialog.getByRole('button',{name:'Провести'}).evaluate(button=>button.click()),
 ]);
 await expect.poll(async()=>await dialog.count()+await otherDialog.count()).toBe(1);
 const rejected=await dialog.count()?dialog:otherDialog;
 await expect(rejected.getByRole('alert')).toContainText('База изменилась в другой вкладке');
 await other.close();
 await page.reload();
 expect(await summary()).toMatchObject({accrued:1300,performed:0,received:0,
  receivable:1300,currentProfit:-120,finalMargin:1180,customerRefunds:500});
 await open();
 await dialog.getByLabel('Тип операции').selectOption('customerRefund');
 await expect(dialog.getByRole('button',{name:'Предпросмотр'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Отмена'}).click();

 await page.locator('#az-back').click();
 if(!await workLedger.isVisible())await page.locator('[data-orders-kids="refund-root"]').click();
 await workLedger.click();
 await open();
 const source=dialog.getByLabel('Исходная запись');
 await source.selectOption(await source.locator('option').filter({hasText:'Подоконники'}).getAttribute('value'));
 await dialog.getByLabel('Оставшиеся работы').selectOption('cancel');
 await expect(dialog.getByLabel('Вид работ',{exact:true})).toBeHidden();
 await reason('Согласована отмена остатка работ');
 await preview();
 await expect(dialog).toContainText('1\u00a0300 ₽ → 400 ₽');
 await postAndWait();
 expect(await summary()).toMatchObject({accrued:400,performed:0,received:0,
  receivable:400,currentProfit:-120,finalMargin:280,customerRefunds:500});

 const snapshot=()=>page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  return {journal:db.journal,account:window.otAccountReport().balances['Наличные'],
   reconciliation:window.otFinanceReconciliation(db.journal),integrity:window.otJournalIntegrity(db)};
 });
 const saved=await snapshot();
 expect(saved.journal.slice(0,journal.length)).toEqual(journal);
 const operations=saved.journal.slice(journal.length);
 expect(operations.map(t=>t.kind)).toEqual([
  'orderAdjustment','accrual','executionReversal','customerRefund','openingBalance',
  'openingBalance','customerRefund','orderAdjustment',
 ]);
 expect(operations[2]).toMatchObject({executionId:stage.id,comment:'Ошибочно подтверждён этап'});
 expect(operations[6]).toMatchObject({paymentId:payment.id,amount:374.75,comment:'Возврат остатка аванса'});
 expect(operations[7]).toMatchObject({workId:operations[1].id,comment:'Согласована отмена остатка работ'});
 expect(saved).toMatchObject({account:-40,integrity:[],reconciliation:{consistent:true,balance:-40}});
 await page.reload();
 expect(await snapshot()).toEqual(saved);
 expect(errors).toEqual([]);
});

test('warehouse purchase receipt and payment are independent persisted operations',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('devProjectsV1','true'));
 await page.goto('http://127.0.0.1:8080/');
 const fixture=await page.evaluate(()=>{
  const m=window.otMaterialCore.read().items[0], account=window.otAccountRegistry.options()[0].id;
  const purchase={kind:'purchase',qty:4,unit:m.unit,price:25,amount:100,account,location:'Регрессия Q-001',
   counterparty:'Синтетический поставщик',date:'2026-01-01',paid:false,done:false,stockReceived:false,origin:'Вручную'};
  Object.assign(purchase,window.otMaterialCore.bind(purchase,m.id,null));
  const baseline=window.otAccountReport().balances[account];
  window.otAddStockPurchase({...purchase,id:'q001-paid-first',qty:7,amount:175,paid:true,done:true});
  window.otAddStockPurchase({...purchase,id:'q001-received-first',stockReceived:true,stockReceivedOn:'2026-01-02'});
  return {id:m.id,account,baseline,location:purchase.location};
 });
 const snapshot=()=>page.evaluate(({id,account,location,baseline})=>{
  const journal=window.otStockJournal(), materials=window.otMaterialCore.read().items;
  const stock=window.otStockReport(journal,materials);
  const {name,unit,materialId,materialBaseUnit,materialFactor}=journal.find(t=>t.id==='q001-paid-first');
  const needs=window.otPurchaseNeeds([...journal,{id:'q001-demand',kind:'stockOut',name,unit,materialId,materialBaseUnit,materialFactor,qty:50,done:false}],materials);
  return {stock:stock.rows.find(x=>x.id===id)?.locations[location]||0,issues:stock.issues,
   paid:baseline-window.otAccountReport().balances[account],
   pending:window.OtCutStock.pendingSheets({journal,material:{id},location,baseQuantity:t=>t.qty}),
   incoming:needs.rows.find(x=>x.id===id)?.incoming,
   rows:journal.filter(t=>String(t.id).startsWith('q001-')).map(t=>[t.paid,t.stockReceived,t.stockReceivedOn])};
 },fixture);
 const first=await snapshot();
 expect(first).toMatchObject({stock:4,paid:175,pending:7,incoming:7,issues:[]});
 expect(await page.evaluate(()=>{
  const before=JSON.stringify(window.otStockJournal());
  const attempts=[
   ()=>window.otEditWarehouseEntry('q001-paid-first',{qty:9},{receive:true,receiveOn:'2026-01-03'}),
   ()=>window.otEditWarehouseEntry('q001-paid-first',{},{receive:true,receiveOn:'2025-12-31'}),
   ()=>window.otEditWarehouseEntry('q001-received-first',{price:30},{pay:true}),
   ()=>window.otReversePurchase({id:'invalid-reversal',purchaseId:'q001-received-first',date:'2026-01-04',location:'Регрессия Q-001',reason:'Проверка'}),
  ];
  const rejected=attempts.map(run=>{try{run();return false;}catch(_){return true;}});
  return {rejected,unchanged:JSON.stringify(window.otStockJournal())===before};
 })).toEqual({rejected:[true,true,true,true],unchanged:true});
 const purchaseCard=id=>page.evaluate(id=>window.otOpenWarehouseCard(id),id);
 await purchaseCard('q001-paid-first');
 const card=page.locator('#az-modal');
 await expect(card.getByLabel('Оплачено',{exact:true})).toBeDisabled();
 await card.getByLabel('Получено на склад',{exact:true}).check();
 await card.getByLabel('Дата получения',{exact:true}).fill('2026-01-03');
 await card.locator('#ot-warehouse-save').click();
 await expect(card).toBeHidden();
 expect(await snapshot()).toMatchObject({stock:11,paid:175,pending:0,incoming:0,issues:[]});
 await purchaseCard('q001-received-first');
 await expect(card.getByLabel('Получено на склад',{exact:true})).toBeDisabled();
 await card.getByLabel('Оплачено',{exact:true}).check();
 await card.locator('#ot-warehouse-save').click();
 await expect(card).toBeHidden();
 const last=await snapshot();
 expect(last).toMatchObject({stock:11,paid:275,pending:0,incoming:0,issues:[],rows:[[true,true,'2026-01-03'],[true,true,'2026-01-02']]});
 expect(await page.evaluate(()=>{
  const before=JSON.stringify(window.otStockJournal());
  let rejected=false;
  try{window.otEditWarehouseEntry('q001-paid-first',{},{receive:true,receiveOn:'2026-01-03'});}catch(_){rejected=true;}
  return rejected&&JSON.stringify(window.otStockJournal())===before;
 })).toBe(true);
 await page.reload();
 expect(await snapshot()).toEqual(last);
});

test('DEV-006 receives grouped supplier lines in parts without duplicating cash or stock',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1';
 const supplier='Поставщик CI DEV-006';
 await page.goto('http://127.0.0.1:8080/');
 const fixture=await page.evaluate(({key,supplier})=>{
  const [a,b]=window.otMaterialCore.read().items.filter(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const d=window.otDirectoryAPI.read(),account=window.otAccountRegistry.options()[0].id;
  d.counterparty=[...(d.counterparty??[]),supplier];
  d.purchaseOffers=[{materialId:a.id,unit:a.unit,supplier,price:25,discount:20,mode:'percent',account},
   {materialId:b.id,unit:b.unit,supplier,price:12,discount:1,mode:'fixed',account}];
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(d));
  const orderId='dev006-synthetic',today=new Date().toLocaleDateString('sv-SE'),location='Основной склад';
  const order={id:orderId,name:'Синтетический заказ DEV-006',status:'В работе',parent:null};
  const make=(m,data)=>{const entry={qty:1,unit:m.unit,location,date:today,done:false,paid:false,...data};return {...entry,...window.otMaterialCore.bind(entry,m.id,null)};};
  const seed=make(a,{id:'opening-purchase',kind:'purchase',qty:2,price:10,amount:20,paid:true,done:true,account,counterparty:supplier});
  const journal=[seed,...[[a,6],[b,3]].map(([m,qty],i)=>make(m,{id:'need-'+i,kind:'stockOut',orderId,qty,price:0,amount:0,origin:'Спецификация'}))];
  window.otStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal}));
  return {a,b,today,location,orderId,account};
 },{key,supplier});
 await page.reload();
 const nav=page.locator('#ot-module-nav'),panel=page.locator('#ot-module-page');
 const showStock=()=>nav.locator('[data-module=stock]').click();
 const metric=id=>panel.locator('[data-module-metric="'+id+'"] dd');
 const stockTotals=async(stockValue,due,count)=>{
  const summary=panel.getByRole('region',{name:'Остатки и закупки'});
  await expect(summary.locator('dl>div')).toHaveCount(2);
  await expect(summary.getByText('К оплате за закупки',{exact:true})).toHaveCount(1);
  await expect(metric('stock-value')).toHaveText(stockValue+' ₽');
  await expect(metric('purchase-due')).toContainText(due+' ₽');
  await expect(metric('purchase-due').locator('small')).toHaveText(count+' поз.');
  expect(await summary.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 };
 const financeTotals=async(value)=>{
  const before=await page.evaluate(()=>window.otDatabaseSnapshot());
  await nav.locator('[data-module=finance]').click();
  await expect(panel.getByText('Оплаты за материалы за вычетом сторно',{exact:true})).toBeVisible();
  await expect(metric('paid-materials')).toHaveText(value+' ₽');
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 };
 await showStock();
 await page.getByText(/^Потребность в закупках · 2/).click();
 await page.getByRole('button',{name:'+ Групповая закупка',exact:true}).click();
 await page.getByLabel('Поставщик',{exact:true}).selectOption(supplier);
 await expect(page.getByLabel('Цена за единицу, ₽',{exact:true})).toHaveCount(2);
 await page.getByRole('button',{name:'✓ Создать заявку'}).click();
 const rows=await page.evaluate(()=>window.otStockJournal().filter(t=>t.purchaseGroupId));
 const a=rows.find(t=>t.materialId===fixture.a.id),b=rows.find(t=>t.materialId===fixture.b.id);
 expect(rows).toHaveLength(2);
 expect(a).toMatchObject({qty:4,amount:80,paid:false,stockReceived:false,purchaseGroupId:b.purchaseGroupId});
 expect(b).toMatchObject({qty:3,amount:35,paid:false,stockReceived:false});
 await stockTotals('20,00','115,00',2);
 const stockView=()=>page.evaluate(({a,b,location,key})=>{
  const j=window.otStockJournal(),m=window.otMaterialCore.read().items,s=window.otStockReport(j,m),n=window.otPurchaseNeeds(j,m);
  return {j,issues:[...s.issues,...n.issues],cash:window.otCompanyCash(),a:s.rows.find(x=>x.id===a.id),b:s.rows.find(x=>x.id===b.id),
   local:s.rows.find(x=>x.id===a.id)?.locations[location],needs:n.rows,schema:JSON.parse(window.otStorage.getItem(key)).schemaVersion};
 },{...fixture,key});
 const confirmEntry=(id,step)=>page.evaluate(([id,step])=>window.otConfirmWarehouseEntry(id,step),[id,step]);
 await confirmEntry(a.id,{pay:true});
 expect((await stockView()).cash.purchases).toBe(100);
 await page.reload();
 await showStock();
 await stockTotals('20,00','35,00',1);
 await financeTotals('100,00');
 await showStock();
 await page.locator('#ot-module-page summary').filter({hasText:/^Закупки$/}).click();
 await page.getByText(/^Заявки поставщикам · 1/).click();
 await page.locator('#ot-module-page summary').filter({hasText:new RegExp('^'+supplier)}).click();
 await page.getByRole('button',{name:/осталось 4.*Ожидает получения.*Оплачено/}).click();
 const modal=page.locator('#az-modal');
 await modal.getByLabel('Получено на склад',{exact:true}).check();
 await modal.getByLabel('Количество к получению',{exact:true}).fill('1');
 await modal.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(modal).not.toHaveClass(/az-visible/);
 const partial=await stockView();
 expect(partial.issues).toEqual([]);
 expect(partial.schema).toBe(3);
 expect(partial.a).toMatchObject({qty:3,value:40});
 expect(partial.a.average).toBeCloseTo(40/3);
 expect(partial.b).toBeUndefined();
 expect(partial.needs.find(n=>n.id===fixture.a.id)).toMatchObject({available:3,incoming:3,deficit:0});
 expect(partial.needs.find(n=>n.id===fixture.b.id)).toMatchObject({available:0,incoming:3,deficit:0});
 expect(partial.cash.purchases).toBe(100);
 await stockTotals('40,00','35,00',1);
 const part=partial.j.find(t=>t.id===a.id).stockReceiptsV1[0];
 await expect(confirmEntry(a.id,{receive:true,receiveQty:1,expectedReceived:0,receiptId:'stale-form',receiveOn:fixture.today})).rejects.toThrow(/остаток изменился/);
 await expect(confirmEntry(a.id,{receive:true,receiveQty:1,expectedReceived:1,receiptId:part.id,receiveOn:fixture.today})).rejects.toThrow(/уже проведено/);
 await expect(confirmEntry(a.id,{receive:true,receiveQty:4,expectedReceived:1,receiptId:'over-limit',receiveOn:fixture.today})).rejects.toThrow(/не превышать остаток/);
 await expect(confirmEntry(a.id,{pay:true})).rejects.toThrow(/уже проведён/);
 await expect(page.evaluate(({a,b})=>window.otAddPurchaseGroup({requestId:'another-group',supplier:a.counterparty,
  lines:[{...a,id:'repeat-a'},{...b,id:'repeat-b'}]}),{a,b})).rejects.toThrow(/Потребность изменилась/);
 expect(await stockView()).toEqual(partial);
 const move=await page.evaluate(({a,location,today,orderId})=>{
  const t={id:'dev006-move',kind:'stockMove',qty:1,unit:a.unit,location,toLocation:'Тестовый склад Б',date:today,done:true,paid:false,amount:0};
  window.otAddStockMove({...t,...window.otMaterialCore.bind(t,a.id,null)});
  const s=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items).rows.find(r=>r.id===a.id);
  const issue=window.otPostStockOut({id:'dev006-issue',orderId,materialId:a.id,qty:1,unit:a.unit,location:t.toLocation,date:today});
  return {s,issue};
 },fixture);
 expect(move.s).toMatchObject({qty:3,value:40,locations:{[fixture.location]:2,'Тестовый склад Б':1}});
 expect(move.issue).toMatchObject({stockCost:13.33,orderId:fixture.orderId});
 await confirmEntry(a.id,{receive:true,receiveOn:fixture.today,receiptId:'last-a',expectedReceived:1});
 await confirmEntry(b.id,{receive:true,receiveOn:fixture.today});
 const received=await stockView();
 expect(received.a).toMatchObject({qty:5,value:86.67});
 expect(received.b).toMatchObject({qty:3,value:35});
 expect(received.cash.purchases).toBe(100);
 expect(received.j.filter(t=>t.purchaseGroupId)).toHaveLength(2);
 await confirmEntry(b.id,{pay:true});
 const done=await stockView();
 expect(done.cash.purchases).toBe(135);
 expect(done.issues).toEqual([]);
 expect(done.j.find(t=>t.id==='dev006-issue').stockCost).toBe(13.33);
 await page.reload();
 expect(await stockView()).toEqual(done);
 await showStock();
 await stockTotals('121,67','0,00',0);
 await financeTotals('135,00');
});

test('DEV-007 project analytics only uses dated stages consistent with confirmed work',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const project={id:'kpi-root',name:'Проект проверки выработки',parent:null,status:'В работе'};
 const child={id:'kpi-child',name:'Подпроект проверки выработки',parent:project.id,status:'В работе'};
 const work=(id,qty)=>({id,orderId:child.id,kind:'accrual',name:'Белые откосы',unit:'п/м',qty,price:100,amount:qty*100,done:false,date:'2026-03-01'});
 const stage=(id,workId,qty,date,brigade)=>({id,orderId:child.id,kind:'salaryPlan',name:'Белые откосы',unit:'п/м',qty,price:10,amount:qty*10,
  done:true,workId,stageId:id,brigadeId:brigade,person:brigade,date});
 const journal=[work('first-work',10),work('second-work',20),
  stage('first-stage','first-work',15,'2026-03-01','Первая бригада CI'),stage('second-stage','second-work',5,'2026-03-02','Вторая бригада CI')];
 const initial={schemaVersion:1,devProjectsV1:true,orders:[project,child],journal};
 await page.addInitScript(({key,initial})=>{
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(initial));
 },{key,initial});
 await page.goto('http://127.0.0.1:8080/');
 const report=()=>page.evaluate(id=>window.otJointAnalytics(id).production,project.id);
 const before=await page.evaluate(key=>window.otStorage.getItem(key),key);
 const invalid=await report();
 // An over-plan stage must not produce a monetary KPI. Retain the valid
 // brigade's day count and require the reconciled scenario below to recover.
 expect(invalid).toMatchObject({days:1,profit:null,profitPerDay:null,coverage:false});
 expect(invalid.brigades.map(b=>b.name)).toEqual(['Вторая бригада CI']);
 const openReport=async()=>{
  await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await openMeasurementRoute(page,'cut');
  await page.getByRole('button',{name:'Сводная аналитика проекта',exact:true}).click();
  const dialog=page.locator('dialog[open]').filter({has:page.getByRole('heading',{name:'Сводная аналитика проекта'})});
  await dialog.getByText(/^Производительность ·/).click();
  return dialog;
 };
 await page.locator('[data-orders-open="kpi-root"]').click();
 const dialog=await openReport();
 await expect(dialog.getByText('Прибыль за рабочий день · —',{exact:true})).toBeVisible();
 await expect(dialog.getByText(/Недостаточно подтверждённой выработки/)).toBeVisible();
 expect(JSON.parse(await page.evaluate(key=>window.otStorage.getItem(key),key))).toEqual(JSON.parse(before));
 await page.evaluate(key=>{
  const db=JSON.parse(window.otStorage.getItem(key));
  Object.assign(db.journal.find(t=>t.id==='first-stage'),{qty:8,amount:80});
  window.otStorage.setItem(key,JSON.stringify(db));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 expect(await report()).toMatchObject({days:2,profit:1170,profitPerDay:585,coverage:true});
});

test('first WORK candidate: one order preserves the salary budget through stage postings and settlement on mobile',async({page})=>{
 page.setDefaultTimeout(4500);
 const key='otkos31_orders_alzex_one_journal_v1', id='release-order';
 const name='Синтетический заказ для выпуска';
 const brigade={id:'rc-crew',name:'Контрольная бригада',members:['Контрольный монтажник']};
 const order={id,name,parent:null,status:'Просчёт',counterparty:'Тестовый заказчик',
  preEstimate:{revenue:4000,discount:0,materials:100,salary:600,extras:0,commission:0,tax:0}};
 await page.addInitScript(({key,order,brigade})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({slopeRatesV1:{white:{unit:'п/м',customer:1000}},person:brigade.members,counterparty:['Тестовый поставщик'],brigadesV1:[{...brigade,leader:brigade.members[0],date:'2026-01-03',archived:false}]}));
 },{key,order,brigade});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const project=()=>page.evaluate(id=>window.otJointAnalytics(id).summary,id);
 const card=()=>page.locator('[data-orders-open="'+id+'"]').click();
 const finance=()=>openCardFinance(page);
 const menu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
 const status=page.locator('#oc-status');
 const changeStatus=async to=>{
  await status.click();
  const action=menu.getByRole('button',{name:to==='Закрыто'?'Закрыть заказ':to+' · Доступно',exact:true});
  await expect(action).toBeEnabled();
  page.once('dialog',d=>d.accept('Контрольный переход'));
  await action.click();
  await expect(status).toHaveText(to);
 };
 const modal=page.locator('#az-modal');
 const transaction=async(kind,fill)=>{
  const before=await read();
  await finance();
  await openCardOperation(page,'quick:payment');
  await modal.locator('#az-kind').selectOption(kind);
  await modal.locator('#az-name').selectOption({label:'Белые откосы'});
  await fill();
  await modal.locator('#az-save').click();
  await expect(modal.locator('#az-error')).toBeEmpty();
  await expect(modal).not.toHaveClass(/az-visible/);
  const entry=(await read()).journal.slice(before.journal.length).find(t=>t.kind===kind);
  expect(entry).toMatchObject({kind,orderId:id});
  return entry;
 };
 const postMoney=async (kind,amount,person)=>{
  const t=await transaction(kind,async()=>{
   await modal.locator('#az-amount').fill(String(amount));
   if(person)await modal.locator('#az-person').selectOption({label:person});
  });
  const az=page.locator('#az-app');
  await az.locator('[data-mode=list]').click();
  await az.locator('input[data-check="'+t.id+'"]').check();
  await expect(az.locator('input[data-check="'+t.id+'"]')).toBeEnabled();
  await expectInlineLedger(page);
  return t.id;
 };
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="all"]').click();
 await card();
 await changeStatus('Новый замер');
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'windows');
 const measurements=page.getByRole('dialog',{name:'Окна и размеры'});
 await measurements.getByLabel('Высота, мм').fill('1400');
 await measurements.getByLabel('Ширина, мм').fill('1200');
 await measurements.getByLabel('Глубина откоса, мм').fill('250');
 await expect(measurements.getByRole('status')).toHaveText('Откосы · 4 п.м.');
 await measurements.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(measurements).toHaveCount(0);
 await openMeasurementRoute(page,'cut');
 const cutting=page.getByRole('dialog',{name:'Раскрой заказа'});
 await expect(cutting.getByText(/Размещено: 3 · Не размещено: 0/)).toBeVisible();
 await cutting.getByRole('button',{name:'Закрыть',exact:true}).click();

 const dialog=page.locator('dialog[open]');
 await openQuoteTerms(page);
 const legacy=dialog.locator('details:has(> summary:text-is("КП из сохранённого просчёта"))');
 if(await legacy.getAttribute('open')===null)await legacy.locator('summary').click();
 await legacy.getByRole('button',{name:'Перенести из просчёта',exact:true}).click();
 await legacy.getByRole('button',{name:'Подтвердить КП',exact:true}).click();
 const saved=(await read()).orders[0].commercialOffer;
 expect(saved).toMatchObject({gross:400000,total:400000});
 expect((await read()).journal).toEqual([]);
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);

 const work=await transaction('accrual',async()=>{
  if(!await modal.locator('#az-qty').isVisible())await modal.locator('#az-toggle-quantity').click();
  await modal.locator('#az-qty').fill('4');
  await modal.locator('#az-price').fill('1000');
  await modal.locator('#az-finance-centre').selectOption('slopes');
  await modal.locator('#az-person').selectOption({label:'Контрольный монтажник'});
  await modal.locator('#az-wage-rate').fill('150');
 });
 expect(work).toMatchObject({qty:4,amount:4000,done:false});
 const planned=(await read()).journal;
 expect(planned).toHaveLength(2);
 expect(planned[1]).toMatchObject({kind:'salaryPlan',stageWageBudgetV1:true,amount:600,done:false,workId:work.id});
 expect(await project()).toMatchObject({salaryAccrued:0,salaryOwed:0,finalMargin:3400});
 await expectInlineLedger(page);
 await page.locator('#oc-back').click();
 const chooser=page.locator('#ot-choose-directory');
 const toolsMenu=chooser.locator('xpath=ancestor::details[1]');
 if(await toolsMenu.getAttribute('open')===null)await toolsMenu.locator('summary').click();
 // The directory route must persist the same validated transition as the order card.
 const prompts=[];
 const acceptDirectory=async d=>{
  prompts.push(d.type());
  if(d.type()==='prompt')await d.accept(prompts.length===1?'1':'Согласованные работы');
  else await d.dismiss();
 };
 page.on('dialog',acceptDirectory);
 await chooser.click();
 page.off('dialog',acceptDirectory);
 expect(prompts).toEqual(['prompt','prompt']);
 await expect(status).toHaveText('В работе');
 expect((await read()).orders[0].statusHistory.at(-1)).toMatchObject({from:'Новый замер',to:'В работе',reason:'Согласованные работы'});
 expect((await read()).journal).toEqual(planned);

 const advance=await postMoney('payment',1500);
 expect(await project()).toMatchObject({accrued:4000,performed:0,received:1500,receivable:2500});
 await page.locator('#oc-back').click();
 const nav=page.locator('#ot-module-nav'),warehouse=page.locator('#ot-module-page');
 await nav.locator('[data-module=stock]').click();
 const openSection=async(parent,summary)=>{
  const trigger=parent.locator('summary').filter({hasText:summary});
  const section=trigger.locator('..');
  if(await section.getAttribute('open')===null)await trigger.click();
  return section;
 };
 const purchases=()=>openSection(warehouse,/^Закупки$/);
 await (await purchases()).getByRole('button',{name:'+ Закупка материалов',exact:true}).click();
 const form=warehouse.locator('.ot-ux07-purchase');
 const material=await page.evaluate(()=>window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit)));
 await form.getByLabel('Материал',{exact:true}).selectOption(material.id);
 await form.getByLabel('Единица',{exact:true}).selectOption(material.unit);
 await form.getByLabel('Поставщик',{exact:true}).selectOption({label:'Тестовый поставщик'});
 await form.getByLabel('Количество',{exact:true}).fill('4');
 await form.getByLabel('Цена за единицу до скидки, ₽',{exact:true}).fill('25');
 await form.getByLabel('Дата',{exact:true}).fill('2026-01-01');
 await form.getByRole('button',{name:'✓ Сохранить',exact:true}).click();
 await expect(form).toHaveCount(0);
 const stock=()=>page.evaluate(materialId=>{
  const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  return {qty:report.rows.find(row=>row.id===materialId)?.qty??0,purchases:window.otCompanyCash().purchases,issues:report.issues};
 },material.id);
 const openPurchase=async()=>{
  const requests=await openSection(await purchases(),/^Заявки поставщикам/);
  const supplier=await openSection(requests,/^Тестовый поставщик ·/);
  await supplier.getByRole('button').filter({hasText:material.name+' · осталось'}).click();
  await expect(modal).toHaveClass(/az-visible/);
 };
 const savePurchase=async()=>{
  await modal.locator('#ot-warehouse-save').click();
  await expect(modal).not.toHaveClass(/az-visible/);
 };
 await openPurchase();
 await modal.getByLabel('Оплачено',{exact:true}).check();
 await savePurchase();
 expect(await stock()).toEqual({qty:0,purchases:100,issues:[]});
 for(const total of [2,4]){
  await openPurchase();
  await modal.getByLabel('Получено на склад',{exact:true}).check();
  await modal.getByLabel('Дата получения',{exact:true}).fill('2026-01-02');
  await modal.getByLabel('Количество к получению',{exact:true}).fill('2');
  await savePurchase();
  expect(await stock()).toEqual({qty:total,purchases:100,issues:[]});
 }
 const moves=await openSection(warehouse,/^Перемещения$/);
 await moves.getByRole('button',{name:'+ Перемещение',exact:true}).click();
 const move=warehouse.locator('.ot-ux07-move');
 await move.getByLabel('Материал',{exact:true}).selectOption(material.id);
 await move.getByLabel('Единица',{exact:true}).selectOption(material.unit);
 await move.getByLabel('Количество',{exact:true}).fill('4');
 await move.getByLabel('Откуда',{exact:true}).selectOption({label:'Основной склад'});
 await move.getByLabel('Куда',{exact:true}).selectOption({label:'Бригада · '+brigade.name});
 await move.getByLabel('Дата',{exact:true}).fill('2026-01-03');
 await move.getByLabel('Статус',{exact:true}).selectOption({label:'Исполнено'});
 await move.getByRole('button',{name:'✓ Сохранить',exact:true}).click();
 await expect(move).toHaveCount(0);
 const custody=()=>page.evaluate(({materialId,brigadeId})=>{
  const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  return window.OtObjectStock.custody(report,brigadeId).find(row=>row.id===materialId)?.qty??0;
 },{materialId:material.id,brigadeId:brigade.id});
 expect(await custody()).toBe(4);
 expect(await stock()).toEqual({qty:4,purchases:100,issues:[]});
 await warehouse.locator('.ot-material-name').filter({has:page.getByText(material.name,{exact:true})}).click();
 const materialCard=page.locator('#ot-material-dialog[open]');
 await expect(materialCard.getByRole('heading',{name:material.name,exact:true})).toBeVisible();
 await expect(materialCard).toContainText('Стоимость остатка: 100.00 ₽');
 const locations=await openSection(materialCard,/^Места хранения$/);
 await expect(locations).toContainText('Бригада · '+brigade.name+' · 4.000 '+material.unit);
 const history=await openSection(materialCard,/^Транзакции ·/);
 await expect(history).toContainText('stockMove');
 await materialCard.getByRole('button',{name:'Закрыть',exact:true}).click();
 await nav.locator('[data-module=orders]').click();
 await card();
 const budget=planned[1];
 const applyStage=async(rate,qty)=>{
  await finance();
  await expectInlineLedger(page);
  const az=page.locator('#az-app');
  await az.locator('[data-mode=list]').click();
  await az.locator('.az-flat-group').filter({hasText:'План зарплаты'}).locator('[data-edit="'+budget.id+'"]').first().waitFor();
  await az.locator('#az-content .az-grow[data-edit="'+work.id+'"]').click();
  await modal.locator('#az-status-toggle').click();
  await modal.locator('#az-status-menu [data-status="confirmed"]').click();
  const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
  await stage.locator('select').selectOption(brigade.id);
  await stage.getByLabel('Объём работ за этап').fill(String(qty));
  await stage.getByLabel('Тариф этапа').fill(String(rate));
  await stage.getByLabel(/У бригады:/).fill(String(qty));
  page.once('dialog',d=>d.accept());
  await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
  await expect(stage).toHaveCount(0);
  await expect(modal).not.toHaveClass(/az-visible/);
  await expectInlineLedger(page);
  return (await read()).journal.findLast(t=>t.kind==='salaryPlan'&&t.stageId);
 };
 const first=await applyStage(200,2);
 expect(first).toMatchObject({stageWageBudgetId:budget.id,qty:2,amount:400,workId:work.id,done:true,paid:false});
 expect(await project()).toMatchObject({performed:2000,received:1500,receivable:2500,
  salaryAccrued:400,salaryOwed:400,currentProfit:1550,finalMargin:3250});
 expect(await custody()).toBe(2);
 const partial=await read();
 expect(partial.journal.find(t=>t.id===budget.id)).toEqual(budget);
 expect(partial.journal.filter(t=>t.stageId===first.stageId)).toHaveLength(2);
 await expect(page.evaluate(({work,brigade,first})=>{
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:4}],brigadeIds:[brigade.id]});
  return window.otCommitBrigadeStage({plan,work,brigade,rate:first.price,
   event:{id:first.stageId,workId:work.id,brigadeId:brigade.id,qty:first.qty,date:first.date}});
 },{work,brigade,first})).rejects.toThrow();
 expect(await read()).toEqual(partial);
 await page.reload();
 expect(await read()).toEqual(partial);
 const second=await applyStage(150,2);
 expect(await custody()).toBe(0);
 expect(second).toMatchObject({stageWageBudgetId:budget.id,qty:2,amount:300,workId:work.id,done:true,paid:false});
 expect(await stock()).toEqual({qty:0,purchases:100,issues:[]});
 expect(await project()).toMatchObject({performed:4000,salaryAccrued:700,salaryOwed:700,currentProfit:3200,finalMargin:3200});
 await changeStatus('Исполнено');
 await status.click();
 await expect(menu.getByRole('button',{name:'Закрыть заказ · Заблокировано',exact:true})).toBeDisabled();
 await expect(menu).toContainText('Долг заказчика по проекту');
 await expect(menu).toContainText('Не оплачены обязательства');
 await menu.getByRole('button',{name:'Отмена',exact:true}).click();

 const remainder=await postMoney('payment',2500);
 const wage=await postMoney('salaryPay',700,first.person);
 expect(await project()).toMatchObject({accrued:4000,performed:4000,received:4000,receivable:0,
  actualCost:800,salaryAccrued:700,salaryPaid:700,salaryOwed:0,obligations:0,currentProfit:3200});
 await changeStatus('Закрыто');
 const closed=await read();
 expect(closed.orders).toHaveLength(1);
 expect(closed.orders[0]).toMatchObject({id,status:'Закрыто',commercialOffer:saved,windowTypes:[{planned:1,geometry:{width:1200,height:1400,depth:250}}]});
 expect(closed.orders[0].windowAllocations).toEqual([{projectId:id,typeId:closed.orders[0].windowTypes[0].id,quantity:1}]);
 expect(closed.schemaVersion).toBe(4);
 expect(closed.journal.find(t=>t.id===budget.id)).toEqual(budget);
 expect(closed.journal.filter(t=>t.kind==='payment').map(t=>t.id)).toEqual([advance,remainder]);
 expect(closed.journal.filter(t=>t.kind==='salaryPay').map(t=>t.id)).toEqual([wage]);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();
 expect(await read()).toEqual(closed);
 expect(errors).toEqual([]);
});


test('DEV-006 partial brigade return preserves value and rejects excess and duplicate movement',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const main='Основной склад', brigade={type:'brigade',id:'synthetic-return'};
  const core=window.OtObjectStock, reporter=window.otStockReport, materials=[material];
  const purchase={id:'return-purchase',kind:'purchase',qty:4,unit:material.unit,price:25,amount:100,done:true,paid:true,location:main,date:'2026-01-01'};
  const journal=[{...purchase,...window.otMaterialCore.bind(purchase,material.id,null)}];
  const args={material,unit:material.unit,date:'2026-01-02'};
  journal.push(core.validateMovement({...args,id:'issue',qty:4,from:{type:'main'},to:brigade},journal,materials,reporter));
  const partial={...args,id:'partial-return',qty:2,from:brigade,to:{type:'main'}};
  journal.push(core.validateMovement(partial,journal,materials,reporter));
  const before=JSON.stringify(journal);
  const rejects=input=>{try{core.validateMovement(input,journal,materials,reporter);return false;}catch{return true;}};
  const excess=rejects({...partial,id:'excess-return',qty:3});
  const duplicate=rejects(partial);
  const report=reporter(journal,materials), row=report.rows.find(r=>r.id===material.id);
  return {excess,duplicate,unchanged:before===JSON.stringify(journal),issues:report.issues,qty:row.qty,value:row.value,main:row.locations[main],brigade:row.locations[core.brigadeLocation(brigade.id)],entries:journal.length,paid:journal.filter(t=>t.paid).reduce((sum,t)=>sum+t.amount,0)};
 });
 expect(result).toEqual({excess:true,duplicate:true,unchanged:true,issues:[],qty:4,value:100,main:2,brigade:2,entries:3,paid:100});
});

test('DEV-006 a specification cannot consume either of two tracked pieces without an identified cutting source',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 const main='Основной склад',materialId='detail-panel',crew={id:'detail-crew',name:'Учебная бригада',members:[]};
 const orderId='detail-order',work={id:'detail-work',orderId,kind:'accrual',name:'Монтаж',qty:1,unit:'п/м',price:1000,amount:1000,done:false,date:'2026-01-03'};
 const spec={id:'detail-spec',orderId,kind:'stockOut',origin:'Спецификация',name:'Учебная панель',materialId,qty:1.5,unit:'м²',
  location:main,amount:0,price:0,done:false,prepared:true,date:'2026-01-03'};
 await page.addInitScript(({key,dirKey,crew,materialId,orderId,work,spec})=>{
  if(localStorage.getItem(key))return;
  const orders=['detail-source-a','detail-source-b',orderId].map(id=>({id,name:id,parent:null,status:'В работе'}));
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders,journal:[work,spec]}));
  localStorage.setItem(dirKey,JSON.stringify({brigadesV1:[crew],materialsV1:[{id:materialId,name:spec.name,unit:'лист',alt:'м²',factor:6}]}));
 },{key,dirKey,crew,materialId,orderId,work,spec});
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(({key,ledgerKey,main,materialId,crew,orderId,work,spec})=>{
  const materials=window.otMaterialCore.read().items,material=materials.find(m=>m.id===materialId),bindings={white:materialId};
  const date='2026-01-04';
  const purchase={id:'detail-purchase',kind:'purchase',qty:2,unit:'лист',price:600,amount:1200,done:true,paid:true,
   location:main,date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,materialId,null)});
  const cut=(id,cutOrder,parts,onlyKey=null)=>{
   const expected=window.otStorage.getItem(ledgerKey),ledger=JSON.parse(expected||'{"items":[],"next":1}');
   const stock=window.OtCutStock.resolve({materials,report:window.otStockReport(window.otStockJournal(),materials),bindings,ledger,location:main,width:3000,height:2000});
   const result=window.OtCutting.pack(parts,{width:3000,height:2000,remnants:onlyKey?stock.remnants.filter(x=>x.key===onlyKey):[]});
   const posting=window.OtCutPosting.commit({result,ledger,orderId:cutOrder,cutId:id,costs:stock.costs},{stock:stock.stock,bindings,location:main});
   const entries=window.OtCutJournal.entries(posting,{materials,bindings,orderId:cutOrder,date,location:main,prepareDetails:!!onlyKey});
   window.otCommitCutting(posting,entries,expected);
  };
  for(const tag of ['a','b'])cut('detail-cut-'+tag,'detail-source-'+tag,[{id:'large-'+tag,length:3000,depth:1500,count:1,material:'white',fixed:true}]);
  const selected=window.otLinkSpecification({positionId:spec.id,workId:work.id,prepared:true});
  const snapshot=()=>[window.otStorage.getItem(key),window.otStorage.getItem(ledgerKey)];
  const before=snapshot(),available=JSON.parse(before[1]).items.filter(x=>x.status==='available');
  const direct={id:'unidentified-issue',orderId,materialId,qty:spec.qty,unit:spec.unit,location:main,date};
  const move={id:'unidentified-move',kind:'stockMove',location:main,toLocation:'Учебная кладовая',qty:spec.qty,unit:spec.unit,date,done:true,paid:false,amount:0};
  const rejected=[];
  for(const run of [()=>window.otPostStockOut(direct),()=>window.otAddStockMove({...move,...window.otMaterialCore.bind(move,materialId,null)})]){
   let error;try{run();}catch(e){error=e.message;}
   rejected.push({error,unchanged:JSON.stringify(snapshot())===JSON.stringify(before)});
   if(!error)return {rejected,available};
  }
  const chosen=available[1],left=available[0];
  cut('detail-chosen',orderId,[{id:spec.id,length:3000,depth:500,count:1,material:'white',fixed:true}],chosen.key);
  const prepared=window.OtPreparedStock.location(orderId);
  const proposal=window.OtMaterialUsagePlan.propose({work,completed:0,quantity:1,specification:[selected],actual:window.otStockJournal()});
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:crew.id,qty:1}],brigadeIds:[crew.id]});
  const record=()=>window.otCommitBrigadeStage({plan,work,rate:200,usage:proposal,
   event:{id:'detail-install',workId:work.id,brigadeId:crew.id,qty:1,date:'2026-01-05'}});
  record();const after=snapshot();
  let duplicate;try{record();}catch(e){duplicate=e.message;}
  const journal=window.otStockJournal(),report=window.otStockReport(journal,materials),row=report.rows.find(x=>x.id===materialId);
  const ledger=JSON.parse(after[1]);
  return {available,rejected,chosen:ledger.items.find(x=>x.key===chosen.key),left,remaining:ledger.items.find(x=>x.key===left.key),
   linked:journal.find(x=>x.id===spec.id),installed:journal.filter(x=>x.stageId==='detail-install'),
   prepared:row.locations[prepared],main:row.locations[main],value:row.value,issues:report.issues,
   duplicate,unchanged:JSON.stringify(snapshot())===JSON.stringify(after),after};
 },{key,ledgerKey,main,materialId,crew,orderId,work,spec});
 expect(result.available.map(x=>[x.width,x.height,x.status])).toEqual([[3000,500,'available'],[3000,500,'available']]);
 expect(result.rejected).toEqual(Array(2).fill({error:expect.stringMatching(/остат/iu),unchanged:true}));
 expect(result.chosen.status).toBe('used');
 expect(result.remaining).toEqual(result.left);
 expect(result.linked).toMatchObject({workId:work.id,done:false,prepared:true});
 expect(result.installed).toMatchObject([{kind:'salaryPlan',amount:200},{kind:'stockOut',qty:1.5,stockCost:150,preparedConsumption:true}]);
 expect(result).toMatchObject({prepared:0,main:0.25,value:150,issues:[],duplicate:expect.any(String),unchanged:true});
 await page.reload();
 expect(await page.evaluate(keys=>keys.map(k=>window.otStorage.getItem(k)),[key,ledgerKey])).toEqual(result.after);
});

test('DEV-006 a pending specification does not block physical cutting confirmation in the order UI',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',id='spec-cut-order',materialId='material:сэндвич-панель';
 const order={id,name:'Учебный раскрой',parent:null,status:'В работе',cuttingSettings:{materialId,width:3000,height:2000,allowance:{length:0,depth:0}},
  windowTypes:[{id:'type',name:'Учебное окно',count:1,mode:'advanced',geometry:'rectangle',parts:[{side:'Верхняя',length:900,depth:200}]}]};
 const spec={id:'pending-cut-spec',orderId:id,kind:'stockOut',origin:'Спецификация',materialId,name:'Сэндвич-панель',
  unit:'м²',qty:0.18,price:0,amount:0,done:false,date:'2026-01-02',location:'Основной склад',prepared:true};
 await page.addInitScript(({key,order,spec})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[spec]}));
 },{key,order,spec});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(id=>{
  const t={id:'panel-source',kind:'purchase',qty:1,unit:'лист',price:600,amount:600,paid:true,done:true,
   location:'Основной склад',date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...t,...window.otMaterialCore.bind(t,id,null)});
 },materialId);
 await page.locator('[data-orders-open="'+id+'"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'cut');
 const dialog=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await dialog.getByText('Формат, припуски и склад',{exact:true}).click();
 await dialog.getByLabel('Место хранения').selectOption({label:'Основной склад'});
 const button=dialog.getByRole('button',{name:'Подтвердить раскрой',exact:true});
 await expect(button).toBeEnabled();
 page.once('dialog',d=>d.accept());
 await button.click();
 await expect(dialog).not.toContainText('По материалу уже есть списание');
 expect(await page.evaluate(()=>window.otStockJournal().filter(t=>t.cutMovement))).toMatchObject([
  {kind:'stockMove',preparedOrderId:id,toLocation:'prepared:'+id,cutMovement:'detail',qty:0.18,amount:0,done:true},
 ]);
 await expect(dialog).toContainText('Раскрой проведён');
 await expect(button).toHaveCount(0);
 expect(await page.evaluate(id=>window.otStockJournal().find(t=>t.id===id),spec.id)).toMatchObject({done:false,prepared:true});
 await page.reload();
 expect(await page.evaluate(()=>window.otStockJournal().filter(t=>t.cutMovement==='detail').length)).toBe(1);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-backup-button').click();
 const [download]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.locator('#ot-export').click()]);
 const payload=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
 expect(payload.database.schemaVersion).toBeLessThan(8);
 expect(payload.version).toBe(3);
 expect(payload.cuttingLedger).toEqual(await page.evaluate(()=>JSON.parse(window.otStorage.getItem('otRemnantsV1'))));
 expect(payload.cuttingLedger.cuts).toHaveLength(1);
 const legacy={...payload,version:2};
 delete legacy.cuttingLedger;
 const upload=()=>page.locator('#ot-import-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
 page.once('dialog',d=>d.accept());
 await upload();
 await expect(page.locator('#ot-backup-message')).toContainText('Эта копия уже восстановлена');
 await page.evaluate(()=>window.otStorage.removeItem('otRemnantsV1'));
 await upload();
 await expect(page.locator('#ot-backup-message')).toContainText('Импорт остановлен');
 await page.locator('#ot-export').click();
 await expect(page.locator('#ot-backup-message')).toContainText('Ошибка копии');
 expect(await page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)),key)).toEqual(payload.database);
});

test('DEV-006 joint cut, two crews and project settlement survive backup, recovery and reopening',async({page,browser})=>{
 test.setTimeout(80000);
 page.setDefaultTimeout(8000);
 await page.setViewportSize({width:320,height:844});
 const url='http://127.0.0.1:8080/';
 const key='otkos31_orders_alzex_one_journal_v1',dirKey='otkos31_tx_directories_v1',date='2026-01-02';
 const ledgerKey='otRemnantsV1',main='Основной склад',materialId='material:сэндвич-панель';
 const root={id:'review-tree-root',name:'Учебный проект',status:'В работе',parent:null,
  windowTypes:[{id:'common',name:'Общий тип',revision:1,planned:3,
   geometry:{parts:[{side:'Верхняя',length:1000,depth:200}]}}],
  quoteVersionsV1:[{project:'Учебный проект',version:1,mode:'simple',vat:0,total:2600,rows:[['Монтаж откосов','п.м.',2,1300]]}]};
 const kids=['А','Б'].map((name,i)=>({id:'review-tree-child-'+i,name:'Учебный участок '+name,status:'Новый замер',customer:'Учебный заказчик',parent:root.id}));
 root.windowAllocations=kids.map((o,i)=>({projectId:o.id,typeId:'common',quantity:2-i}));
 kids[1].windowTypes=[{id:'individual',name:'Отдельный замер',mode:'advanced',geometry:'rectangle',
  count:1,parts:[{side:'Верхняя',length:750,depth:245}]}];
 const marks=[[7,23],[13,42]];
 kids.forEach((kid,i)=>{
  kid.openingKitV1={items:marks[i].map((no,j)=>({
   id:'physical-'+no,no,rowId:i===1&&j===1?'individual':'common',copy:i===0?j+1:1,choice:{},
  }))};
 });
 const marksOf=sheets=>kids.map(kid=>sheets.flatMap(s=>s.parts).filter(p=>p.orderId===kid.id).map(p=>p.openingNo).sort((a,b)=>a-b));
 const crews=['А','Б'].map((name,i)=>({id:'review-tree-crew-'+i,name:'Учебная бригада '+name,members:['Учебный монтажник '+name]}));
 const work=kids.map((o,i)=>({id:'review-tree-work-'+i,orderId:o.id,kind:'accrual',name:'Монтаж откосов',financeCentre:'slopes',
  amount:i===0?1000:1600,price:i===0?250:800,qty:i===0?4:2,unit:'п/м',done:false,date}));
 const advance={id:'review-tree-advance',orderId:root.id,kind:'payment',name:'Аванс проекта',date,amount:500,done:true,paid:true,account:'Наличные'};
 await page.addInitScript(({key,dirKey,crews,db})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
  if(!localStorage.getItem(dirKey))localStorage.setItem(dirKey,JSON.stringify({brigadesV1:crews}));
 },{key,dirKey,crews,db:{schemaVersion:6,devProjectsV1:true,orders:[root,...kids],journal:[...work,advance]}});
 const card=page.locator('#ot-order-card'),status=card.locator('#oc-status'),az=page.locator('#az-app'),modal=page.locator('#az-modal');
 const menu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
 const read=(target=page)=>target.evaluate(({id,ledgerKey})=>{
  const db=window.otDatabaseSnapshot(),a=window.otJointAnalytics(id);
  const stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger:JSON.parse(window.otStorage.getItem(ledgerKey)),summary:a.summary,byOrder:a.rows.map(r=>({id:r.id,summary:r.summary})),cash:window.otCompanyCash(),stock:stock.rows,
   issues:window.otJournalIntegrity(db),stockIssues:stock.issues};
 },{id:root.id,ledgerKey});
 const open=async order=>{
  await page.goto(url);
  const chip=page.locator('#ot-status-chips button[data-value="all"]');
  if(!await chip.isVisible())await page.locator('#ot-status-summary').click();
  await chip.click();
  const row=page.locator('[data-orders-open="'+order.id+'"]');
  if(order.parent&&!await row.isVisible())await page.locator('[data-orders-kids="'+order.parent+'"]').click();
  await row.click();
 };
 const change=async(value)=>{
  await status.click();
  page.once('dialog',d=>d.accept('Учебная сверка'));
  await menu.getByRole('button',{name:value==='Закрыто'?'Закрыть заказ':value+' · Доступно',exact:true}).click();
  await expect(status).toHaveText(value);
 };
 const blocked=async(value,...reasons)=>{
  const before=await read();
  await status.click();
  await expect(menu.getByRole('button',{name:(value==='Закрыто'?'Закрыть заказ':value)+' · Заблокировано',exact:true})).toBeDisabled();
  for(const reason of reasons)await expect(menu).toContainText(reason);
  await menu.getByRole('button',{name:'Отмена',exact:true}).click();
  expect(await read()).toEqual(before);
 };
 const finance=()=>openCardFinance(page);
 const complete=async(i,qty,rate)=>{
  await open(kids[i]);await finance();
  await expectInlineLedger(page);
  await az.locator('[data-mode=list]').click();
  await az.locator('#az-content .az-grow[data-edit="'+work[i].id+'"]').click();
  await modal.locator('#az-status-toggle').click();
  await modal.locator('#az-status-menu [data-status="confirmed"]').click();
  const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
  await stage.getByLabel('Бригада',{exact:true}).selectOption(crews[i].id);
  await stage.getByLabel('Объём работ за этап').fill(String(qty));
  await stage.getByLabel('Тариф этапа').fill(String(rate));
  page.once('dialog',d=>d.accept());
  await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
  await expect(stage).toHaveCount(0);
  await expectInlineLedger(page);
 };
 const pay=async(order,amount,crew)=>{
  await open(order);await finance();
  await openCardOperation(page,'quick:payment');
  await modal.locator('#az-kind').selectOption(crew?'salaryPay':'payment');
  await modal.locator('#az-name').selectOption({label:work[0].name});
  await modal.locator('#az-amount').fill(String(amount));
  if(crew)await modal.locator('#az-person').selectOption({label:'Бригада: '+crew.name});
  else await modal.locator('#az-purpose').selectOption('Окончательный расчёт');
  await modal.locator('#az-save').click();
  await expect(modal).not.toHaveClass(/az-visible/);
  const draft=(await read()).db.journal.at(-1);
  expect(draft).toMatchObject({orderId:order.id,kind:crew?'salaryPay':'payment',amount});
  await az.locator('[data-mode=list]').click();
  await az.locator('input[data-check="'+draft.id+'"]').check();
  await expect(az.locator('input[data-check="'+draft.id+'"]')).toBeEnabled();
  await expect(az.locator('input[data-check="'+draft.id+'"]')).toBeChecked();
 };
 await open(root);
 const supply=await page.evaluate(({date,main,materialId})=>{
  const material=window.otMaterialCore.read().items.find(m=>m.id!==materialId&&window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  if(!material)throw Error('Missing synthetic consumable');
  for(const [id,mid,qty,unit,price] of [
   ['review-tree-panel',materialId,3,'лист',600],['review-tree-supply',material.id,5,material.unit,20],
  ]){
   const t={id,kind:'purchase',qty,unit,price,amount:qty*price,paid:true,done:true,
    location:main,date,account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
   window.otAddStockPurchase({...t,...window.otMaterialCore.bind(t,mid,null)});
  }
  return material;
 },{date,main,materialId});
 const uncut=await read();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'cut');
 const cutUI=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await cutUI.getByRole('button',{name:'Совместный раскрой подпроектов',exact:true}).click();
 const joint=page.locator('dialog[open]').filter({has:page.getByRole('heading',{name:'Совместный раскрой · предварительно',exact:true})});
 await expect(joint.getByRole("checkbox",{name:kids[0].name,exact:true})).toBeChecked();
 await expect(joint.getByRole("checkbox",{name:kids[1].name,exact:true})).toBeChecked();
 const compare=joint.getByRole('button',{name:'Общий расчёт материалов и работ',exact:true});
 await compare.click();
 await expect(joint.getByText(/^4 окон · 3.75 п.м./)).toBeVisible();
 await joint.getByRole("checkbox",{name:kids[0].name,exact:true}).uncheck();
 await compare.click();
 await expect(joint.getByText(/^2 окон · 1.75 п.м./)).toBeVisible();
 expect(await read()).toEqual(uncut);
 await joint.getByRole("checkbox",{name:kids[0].name,exact:true}).check();
 await compare.click();
 await joint.locator('summary').filter({hasText:/^2000×3000 ·/}).click();
 await joint.getByRole('button',{name:'Сохранить предварительный расчёт',exact:true}).click();
 await expect(joint.getByText(/Предварительный расчёт сохранён/)).toBeVisible();
 const draft=(await read()).db.orders[0].jointEstimateV1;
 expect(draft.orderIds).toEqual(kids.map(o=>o.id));
 expect(draft.sheets).toHaveLength(1);
 expect(marksOf(draft.sheets)).toEqual(marks);
 const parts=draft.sheets.flatMap(s=>s.parts);
 expect(parts.map(p=>p.orderId).sort()).toEqual(kids.flatMap(o=>[o.id,o.id]).sort());
 expect(new Set(parts.map(p=>p.id)).size).toBe(4);
 expect(JSON.parse(draft.snapshot).map(p=>p.spec.rows.map(r=>[r.id,r.count]))).toEqual([
  [['common',2]],[['individual',1],['common',1]],
 ]);
 const openJoint=()=>joint.getByRole('button',{name:'Открыть сохранённый расчёт',exact:true}).click();
 await joint.getByRole('button',{name:'Закрыть',exact:true}).click();
 await cutUI.getByRole('button',{name:'Совместный раскрой подпроектов',exact:true}).click();
 await openJoint();
 page.once('dialog',d=>d.accept());
 await joint.getByRole('button',{name:'Подтвердить производственный план',exact:true}).click();
 await openJoint();
 const confirmed=await read();
 expect(confirmed.db.orders[0].jointEstimateV1.status).toBe('confirmed');
 expect(confirmed.db.journal).toEqual(uncut.db.journal);
 expect(confirmed.ledger).toEqual(uncut.ledger);
 const panelStock=joint.getByText('Проверка запаса панелей',{exact:true}).locator('..');
 await panelStock.locator(':scope > summary').click();
 await panelStock.locator('select').nth(0).selectOption(materialId);
 await panelStock.locator('select').nth(1).selectOption(main);
 await joint.getByRole('button',{name:'Проверить наличие',exact:true}).click();
 await expect(joint.getByText(/В наличии: 3 · Дефицит: 0/)).toBeVisible();
 expect(await read()).toEqual(confirmed);
 const preview=joint.getByRole('button',{name:'Предпросмотр проведения панелей'});
 const post=joint.getByRole('button',{name:'Подтвердить списание панелей'});
 await preview.click();
 await expect(post).toBeEnabled();
 expect(await read()).toEqual(confirmed);
 page.once('dialog',d=>d.accept());
 await post.click();
 await expect(joint.getByText(/Панели списаны/)).toBeVisible();
 const start=await read();
 const plan=start.db.orders[0].jointEstimateV1;
 expect(start.ledger.confirmed).toEqual([plan.cutId]);
 expect(start.ledger.cuts[0]).toMatchObject({id:plan.cutId,orderId:root.id});
 expect([...start.ledger.cuts[0].participantIds].sort()).toEqual(kids.map(o=>o.id));
 expect(start.ledger.cuts[0].result.sheets.flatMap(s=>s.parts)).toHaveLength(4);
 expect(marksOf(start.ledger.cuts[0].result.sheets)).toEqual(marks);
 const cuts=start.db.journal.filter(t=>t.jointEstimateId===plan.id);
 expect(cuts.filter(t=>t.cutMovement==='detail').map(t=>t.orderId).sort()).toEqual(kids.map(o=>o.id));
 expect(cuts.every(t=>t.done&&t.kind==='stockOut'&&t.materialId===materialId&&t.location===main)).toBe(true);
 expect(new Set(cuts.map(t=>t.id)).size).toBe(cuts.length);
 const panel=state=>state.stock.find(x=>x.id===materialId);
 expect(panel(start).locations[main]).toBeLessThan(panel(uncut).locations[main]);
 expect(panel(uncut).locations[main]-panel(start).locations[main]).toBeCloseTo(cuts.reduce((n,t)=>n+t.qty,0)/6,7);
 await preview.click();
 await expect(post).toBeDisabled();
 await expect(joint.getByText('План недоступен для проведения',{exact:true})).toBeVisible();
 expect(await read()).toEqual(start);
 for(const child of kids){await open(child);await change('В работе');}
 // Joint panels are posted directly. The crews separately receive and spend consumables.
 const supplyStock=state=>state.stock.find(x=>x.id===supply.id);
 const issued=await page.evaluate(({crews,supply,date})=>crews.map((crew,i)=>{
  const move=window.OtObjectStock.movement({id:'review-tree-issue-'+i,material:supply,unit:supply.unit,
   qty:2,date,from:{type:'main'},to:{type:'brigade',id:crew.id}});
  window.otAddStockMove(move);
  return move;
 }),{crews,supply,date});
 const withCustody=await read();
 expect(issued.map(t=>t.toLocation)).toEqual(crews.map(c=>'brigade:'+c.id));
 expect(supplyStock(withCustody).locations).toMatchObject({
  [main]:1,...Object.fromEntries(issued.map(t=>[t.toLocation,2])),
 });
 expect(withCustody.cash).toEqual(start.cash);
 await complete(0,2,100);
 // Export from a second tab so the original crew's card stays open for the next stage.
 await test.step('DEV-006 P0 partial joint cut, numbered openings and linked photo survive v4 restore once',async()=>{
  const partial=await read();
  expect(partial.summary).toMatchObject({performed:500,salaryAccrued:200,received:500});
  const source=await page.context().newPage();
  const restored=await browser.newPage({viewport:{width:320,height:844},isMobile:true,hasTouch:true});
  restored.setDefaultTimeout(8000);
  try {
   await source.goto(url);
   await source.evaluate(async orderId=>{
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=40;
    const g=canvas.getContext('2d');g.fillStyle='#809fc0';g.fillRect(0,0,80,40);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
    const api=window.otOrderPhotos,store=new api.PhotoStore();
    const item=await api.compress(blob,{target:{orderId,typeId:'common'},stage:'measurement',caption:'Учебный замер',takenOn:'2026-12-14'});
    try {await store.add([item]);} finally {await store.close();}
   },root.id);
   await source.locator('#ot-backup-button').click();
   const [download]=await Promise.all([source.waitForEvent('download'),source.locator('#ot-export-full').click()]);
   const file=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
   expect(file.version).toBe(4);
   expect(file.database).toEqual(partial.db);
   expect(file.cuttingLedger).toEqual(partial.ledger);
   expect(file.photos.items).toMatchObject([{target:{orderId:root.id,typeId:'common'},caption:'Учебный замер'}]);

   await restored.goto(url);
   const inspect=()=>restored.evaluate(async keys=>{
    const store=new window.otOrderPhotos.PhotoStore(),db=window.otDatabaseSnapshot();
    const stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
    try {return {raw:keys.map(k=>window.otStorage.getItem(k)),stock:stock.rows,photos:(await store.archive()).items};}
    finally {await store.close();}
   },[key,ledgerKey,dirKey]);
   const upload=data=>restored.locator('#ot-import-file').setInputFiles({name:'training-v4.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
   const message=restored.locator('#ot-backup-message');
   await restored.locator('#ot-backup-button').click();
   const initial=await inspect(),bad=structuredClone(file);
   bad.cuttingLedger.cuts[0].result.sheets[0].parts[0].openingNo=99;
   await upload(bad);
   await expect(message).toContainText('совместного раскроя');
   expect(await inspect()).toEqual(initial);

   const duplicate=structuredClone(file);
   const wage=duplicate.database.journal.find(t=>t.kind==='salaryPlan'&&t.stageId);
   expect(wage.amount).toBe(200);
   duplicate.database.journal.push({...wage,id:'retry-'+wage.id});
   await upload(duplicate);
   await expect(message).toContainText('Повтор начисления за этап');
   expect(await inspect()).toEqual(initial);

   restored.once('dialog',d=>d.accept());
   await Promise.all([restored.waitForEvent('load'),upload(file)]);
   expect(await read(restored)).toEqual(partial);
   const after=await inspect();
   expect(after.photos).toEqual(file.photos.items);
   await restored.locator('#ot-backup-button').click();
   restored.once('dialog',d=>d.accept());
   await upload(file);
   await expect(message).toContainText('Эта копия уже восстановлена');
   expect(await inspect()).toEqual(after);
   expect(await read(restored)).toEqual(partial);
  } finally {await restored.close();await source.close();}
 });
 for(const i of [0,1]){
  const before=await read();
  await page.evaluate(({i,orderId,materialId,unit,location})=>{
   window.otPostStockOut({id:'review-tree-consume-'+i,orderId,materialId,qty:2,unit,location,
    date:new Date().toLocaleDateString('sv-SE')});
  },{i,orderId:kids[i].id,materialId:supply.id,unit:supply.unit,location:issued[i].toLocation});
  const after=await read();
  expect(after.db.journal).toHaveLength(before.db.journal.length+1);
  expect(after.db.journal.at(-1)).toMatchObject({kind:'stockOut',orderId:kids[i].id,location:issued[i].toLocation,
   qty:2,stockCost:40,done:true});
  expect(supplyStock(after).locations[issued[i].toLocation]||0).toBe(0);
  expect(after.cash).toEqual(start.cash);
 }
 expect((await read()).summary).toMatchObject({performed:500,salaryAccrued:200,received:500});
 await blocked('Исполнено','Не выполнены работы');
 await complete(0,2,100);await change('Исполнено');
 await open(root);await blocked('Исполнено','Не завершены подпроекты');
 await complete(1,2,300);await change('Исполнено');
 const accepted=await read();
 expect(accepted.cash).toEqual(start.cash);
 expect(accepted.summary).toMatchObject({accrued:2600,performed:2600,received:500,receivable:2100,salaryAccrued:1000,salaryOwed:1000});
 const wages=accepted.db.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId);
 expect(wages).toMatchObject([...[200,200].map(amount=>({orderId:kids[0].id,workId:work[0].id,person:'Бригада: '+crews[0].name,amount})),
  {orderId:kids[1].id,workId:work[1].id,person:'Бригада: '+crews[1].name,amount:600}]);
 expect(new Set(wages.map(t=>t.stageId)).size).toBe(3);
 await open(root);await change('Исполнено');
 await blocked('Закрыто','Не завершены подпроекты','Долг заказчика по проекту: 2\u00a0100 ₽');
 await pay(kids[0],400,crews[0]);
 await pay(kids[1],200,crews[1]);
 const partPaid=await read();
 expect(partPaid.byOrder.slice(1).map(r=>r.summary.salaryOwed)).toEqual([0,400]);
 expect(partPaid.summary).toMatchObject({salaryPaid:600,salaryOwed:400,receivable:2100});
 await open(kids[0]);await blocked('Закрыто','Долг заказчика по проекту: 2\u00a0100 ₽');
 await pay(root,2100);
 const customerPaid=await read();
 expect(customerPaid.summary).toMatchObject({received:2600,receivable:0,salaryOwed:400});
 expect(customerPaid.db.journal.filter(t=>t.kind==='payment')).toEqual([advance,expect.objectContaining({orderId:root.id,paid:true,amount:2100})]);
 await open(kids[0]);await change('Закрыто');
 await open(kids[1]);await blocked('Закрыто','Не оплачены обязательства: 400 ₽');
 await open(root);await blocked('Закрыто','Не завершены подпроекты');
 await pay(kids[1],400,crews[1]);
 const paid=await read();
 expect(paid.summary).toMatchObject({received:2600,receivable:0,salaryAccrued:1000,salaryPaid:1000,salaryOwed:0,obligations:0});
 expect(paid.cash.balance).toBe(start.cash.balance+2100-1000);
 await open(kids[1]);await change('Закрыто');
 await open(root);await change('Закрыто');
 const closed=await read();
 expect(closed.db.orders).toEqual(paid.db.orders.map(o=>o.status==='Закрыто'?o:{...o,status:'Закрыто',
  statusHistory:[...o.statusHistory,{from:'Исполнено',to:'Закрыто',reason:'Учебная сверка',date:expect.any(String)}]}));
 expect(closed.db.journal).toEqual(paid.db.journal);
 expect(closed).toMatchObject({summary:paid.summary,cash:paid.cash,stock:paid.stock,issues:[],stockIssues:[]});
 expect(closed.db.orders[0].quoteVersionsV1).toEqual(root.quoteVersionsV1);
 expect(closed.ledger).toEqual(start.ledger);
 expect(closed.db.journal.filter(t=>t.cutMovement)).toEqual(cuts);
 await open(root);await expect(status).toHaveText('Закрыто');
 expect(await read()).toEqual(closed);

 await page.goto(url);
 await page.locator('#ot-backup-button').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
 const buffer=require('node:fs').readFileSync(await download.path());
 const payload=JSON.parse(buffer);
 expect(payload.version).toBe(3);
 expect(payload.database).toEqual(closed.db);
 expect(payload.cuttingLedger).toEqual(closed.ledger);
 expect(payload.directories.brigadesV1).toEqual(crews);

 const target=await browser.newPage({viewport:{width:320,height:844},isMobile:true,hasTouch:true});
 try {
  await target.goto(url);
  await target.locator('#ot-backup-button').click();
  const upload=()=>target.locator('#ot-import-file').setInputFiles({name:'training-project.json',mimeType:'application/json',buffer});
  const readAll=()=>target.evaluate(([key,ledgerKey,dirKey])=>[key,ledgerKey,dirKey].map(k=>JSON.parse(window.otStorage.getItem(k))),[key,ledgerKey,dirKey]);
  target.once('dialog',d=>d.accept());
  await Promise.all([target.waitForEvent('load'),upload()]);
  expect(await readAll()).toEqual([closed.db,closed.ledger,payload.directories]);
  expect(await read(target)).toEqual(closed);
  await target.locator('#ot-backup-button').click();
  target.once('dialog',d=>d.accept());
  await upload();
  await expect(target.locator('#ot-backup-message')).toContainText('Эта копия уже восстановлена');
  expect(await readAll()).toEqual([closed.db,closed.ledger,payload.directories]);
  await target.goto(url);
  const closedChip=target.locator('#ot-status-chips button[data-value="Закрыто"]');
  if(!await closedChip.isVisible())await target.locator('#ot-status-summary').click();
  await closedChip.click();
  await target.locator('[data-orders-open="'+root.id+'"]').click();
  const targetStatus=target.locator('#oc-status');
  await expect(targetStatus).toHaveText('Закрыто');
  const targetMenu=target.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
  for(const value of ['Исполнено','Закрыто']){
   await targetStatus.click();
   target.once('dialog',d=>d.accept('Учебная повторная сверка'));
   await targetMenu.getByRole('button',{name:value==='Закрыто'?'Закрыть заказ':value+' · Доступно',exact:true}).click();
   await expect(targetStatus).toHaveText(value);
   const reopened=await read(target);
   expect(reopened).toMatchObject({ledger:closed.ledger,summary:closed.summary,byOrder:closed.byOrder,
    cash:closed.cash,stock:closed.stock,issues:[],stockIssues:[]});
   expect(reopened.db.journal).toEqual(closed.db.journal);
   expect(reopened.db.orders[0].quoteVersionsV1).toEqual(root.quoteVersionsV1);
  }
 }finally{await target.close()}
});

test('DEV-006 a numbered reserve requires separate cutting in both joint planning routes',async({page,browser})=>{
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1';
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 const root={id:'reserved-joint-root',name:'Учебный проект',status:'В работе',parent:null};
 const ordinary={id:'reserved-joint-ordinary',name:'Участок с новым материалом',parent:root.id,status:'Новый замер',
  windowTypes:[{id:'one',name:'Обычное окно',mode:'advanced',geometry:'rectangle',
   count:1,parts:[{side:'Верхняя',length:750,depth:245}]}]};
 const reserved={...fixture.db.orders[0],parent:root.id,status:'Новый замер'};
 const db={...fixture.db,orders:[root,ordinary,reserved]};
 await page.addInitScript(({key,ledgerKey,db,ledger})=>{
  if(localStorage.getItem(key)!==null)return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem(ledgerKey,JSON.stringify(ledger));
 },{key,ledgerKey,db,ledger:fixture.ledger});
 await page.goto('http://127.0.0.1:8080/');
 const snapshot=()=>page.evaluate(([k,l])=>[k,l].map(x=>window.otStorage.getItem(x)),[key,ledgerKey]);
 const before=await snapshot();
 await page.locator('[data-orders-open="'+root.id+'"]').click();
 await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openMeasurementRoute(page,'cut');
 await page.getByRole('button',{name:'Совместный раскрой подпроектов',exact:true}).click();
 const joint=page.locator('dialog[open]').filter({has:page.getByRole('heading',{name:'Совместный раскрой · предварительно',exact:true})});
 for(const name of ['Рассчитать','Общий расчёт материалов и работ']){
  await joint.getByRole('button',{name,exact:true}).click();
  await expect(joint.getByText('Для заказа со складскими деталями используйте отдельную карту раскроя: '+reserved.name,{exact:true})).toBeVisible();
  await expect(joint.getByRole('button',{name:'Сохранить предварительный расчёт',exact:true})).toHaveCount(0);
  expect(await snapshot()).toEqual(before);
 }
 await joint.getByRole('checkbox',{name:reserved.name,exact:true}).uncheck();
 await joint.getByRole('button',{name:'Общий расчёт материалов и работ',exact:true}).click();
 await expect(joint.getByText(/^1 окон · 0.75 п.м./)).toBeVisible();
 expect(await snapshot()).toEqual(before);
 await joint.locator('summary').filter({hasText:/^2000×3000 ·/}).click();
 await joint.getByRole('button',{name:'Сохранить предварительный расчёт',exact:true}).click();
 await expect(joint.getByText(/Предварительный расчёт сохранён/)).toBeVisible();
 const saved=JSON.parse((await snapshot())[0]);
 // An older build could save a joint plan while a participant had a numbered reservation.
 for(const confirmed of [false,true]){
  const stale=structuredClone(saved),plan=stale.orders[0].jointEstimateV1;
  plan.orderIds.push(reserved.id);
  if(confirmed)plan.status='confirmed';
  const target=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
   await target.addInitScript(({key,ledgerKey,stale,ledger})=>{
    if(localStorage.getItem(key)!==null)return;
    localStorage.setItem(key,JSON.stringify(stale));
    localStorage.setItem(ledgerKey,JSON.stringify(ledger));
   },{key,ledgerKey,stale,ledger:fixture.ledger});
   const read=()=>target.evaluate(([k,l])=>[k,l].map(x=>window.otStorage.getItem(x)),[key,ledgerKey]);
   await target.goto('http://127.0.0.1:8080/');
   const original=await read();
   await target.locator('[data-orders-open="'+root.id+'"]').click();
   await target.getByRole('tab',{name:'Расчёт',exact:true}).click();
   await openMeasurementRoute(target,'cut');
   await target.getByRole('button',{name:'Совместный раскрой подпроектов',exact:true}).click();
   const oldPlan=target.locator('dialog[open]').filter({has:target.getByRole('heading',{name:'Совместный раскрой · предварительно',exact:true})});
   await oldPlan.getByRole('button',{name:'Открыть сохранённый расчёт',exact:true}).click();
   if(confirmed)await oldPlan.getByText('Проверка запаса панелей',{exact:true}).click();
   await oldPlan.getByRole('button',{name:confirmed?'Предпросмотр проведения панелей':'Подтвердить производственный план',exact:true}).click();
   await expect(oldPlan.getByText('Для заказа со складскими деталями используйте отдельную карту раскроя: '+reserved.name,{exact:true})).toBeVisible();
   expect(await read()).toEqual(original);
  }finally{await target.close()}
 }
});

test('joint quote forms and optional sketches stay fixed after approval of a new child quote',async({page})=>{
 await page.setViewportSize({width:320,height:844});
 const key='otkos31_orders_alzex_one_journal_v1';
 const root={id:'joint-forms-root',name:'Учебный проект КП',parent:null,status:'В работе'};
 const salesA=[['Монтаж откосов','п.м.',3.25,123.45],['Панель продажная','шт.',2,71.13]];
 const salesB=[['Монтаж подоконников','п.м.',2.5,240.10],['Подоконник продажный','шт.',1.25,57.64],['Доставка','усл.',1,99.99]];
 const child=(id,name,rows,total,roles)=>({id,name,parent:root.id,status:'В работе',
  importedCostsV1:[['Внутренняя закупочная строка','шт.',1,7948]],
  quoteDraftsV1:{mode:'extended',extended:[['Несогласованный черновик','шт.',1,1]],vat:0},
  quoteVersionsV1:[{rows,project:name,version:2,total,mode:'extended',vat:0,fee:16,
   customerFormV1:rows.map(([name,unit],i)=>({name,unit,role:roles[i]}))}],
 });
 const a=child('joint-form-a','Участок А',salesA,543.47,['slopes:metres','slopes']);
 const b=child('joint-form-b','Участок Б',salesB,772.29,['sills:metres','sills','separate']);
 const paymentA='Аванс после заявки.';
 const paymentB='Оплата после приёмки.';
 const newPaymentA='Оплата по акту.';
 const originalTimeA='Монтаж в течение 10 рабочих дней.';
 const changedTimeA='Монтаж в согласованную дату.';
 const warrantyB='Условия гарантии по договору.';
 a.quoteVersionsV1[0].customerPaymentTermsV1=paymentA;
 b.quoteVersionsV1[0].customerPaymentTermsV1=paymentB;
 a.quoteVersionsV1[0].customerWorkTimelineV1=originalTimeA;
 b.quoteVersionsV1[0].customerWarrantyTermsV1=warrantyB;
 const window=(id,name,width,height)=>({id,name,count:1,mode:'simple',geometry:'rectangle',width,height,depth:210,
  parts:[{side:'Левая',length:height,depth:210},{side:'Правая',length:height,depth:210},{side:'Верхняя',length:width,depth:210}]});
 const packet=(o,rows,sills=[])=>({reference:o.quoteVersionsV1[0],spec:{rows,parts:[]},sills});
 a.windowTypes=[window('live-a','Добавленное окно А',1555,1777)];
 a.calcPacketsV1=[packet(a,[window('old-a','Замер окна А',1280,1460)])];
 b.calcPacketsV1=[packet(b,[],[
  {label:'Замер подоконника Б',length:1530,depth:310,count:2,orderId:b.id},
  {label:'Подоконник другого подпроекта',length:2666,depth:370,count:1,orderId:'unselected-sill'},
 ])];
 const journal=[{id:'quote-prior-payment',kind:'payment',orderId:root.id,amount:500,done:true,paid:true,date:'2026-01-02',account:'Наличные'}];
 await page.addInitScript(({key,fixture})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  window.quoteCanvasLines=[];
  window.jointClipboardWrites=[];
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.jointClipboardWrites.push(text);}}});
  const inner=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   window.quoteCanvasLines.push(String(text));return inner.call(this,text,...args);
  };
  window.jointSketches=0;
  const stroke=CanvasRenderingContext2D.prototype.stroke;
  CanvasRenderingContext2D.prototype.stroke=function(...args){window.jointSketches++;return stroke.apply(this,args);};
 },{key,fixture:{schemaVersion:1,devProjectsV1:true,orders:[root,a,b],journal}});
 const card=page.locator('#ot-order-card');
 const open=async()=>{
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="'+root.id+'"]').click();
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  const button=card.getByRole('button',{name:'Единое КП подпроектов',exact:true});
  await showCalculationBlock(page,'quote');
  await button.click();
 };
 const read=()=>page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  return {db,cash:window.otCompanyCash(),stock:window.otStockReport(db.journal,window.otMaterialCore.read().items).rows};
 });
 await open();const initial=await read();
 const dialog=page.locator('dialog[open]').filter({hasText:'Единое коммерческое предложение'});
 const format=dialog.getByRole('combobox',{name:'Форма сводного КП'});
 const preview=dialog.getByRole('button',{name:'Предпросмотр',exact:true});
 const save=dialog.getByRole('button',{name:'Сохранить версию единого КП'});
 const copy=dialog.getByRole('button',{name:'Копировать клиентское КП',exact:true});
 const sketches=dialog.getByRole('checkbox',{name:'Размеры и эскизы в PDF'});
 const writes=()=>page.evaluate(()=>window.jointClipboardWrites.map(s=>s.replace(/[\u00a0\u202f]/g,' ')));
 const total=/Итого 1\s315,76 ₽/;
 const pdf=async expected=>{
  await page.evaluate(()=>{window.quoteCanvasLines=[];window.jointSketches=0;});
  await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
  await expect(dialog.getByAltText('Страница КП',{exact:true})).toBeVisible();
  const lines=await page.evaluate(()=>window.quoteCanvasLines.join('\n'));
  expect(lines).toContain(expected);
  expect(lines).toMatch(/Итого: 1315\.76 ₽/);
  expect(lines).not.toMatch(/Несогласованный черновик|Внутренняя закупочная строка|7948|Комиссия|Прибыль/);
  return lines;
 };
 const appendices=async()=>{
  await sketches.check();
  const text=await pdf('Приложение · размеры и эскизы');
  expect(text).toContain('Участок А / Замер окна А · 1 шт.');
  expect(text).toContain('Участок Б / Замер подоконника Б · 2 шт.');
  expect(text).toContain('1280 × 1460 мм');
  expect(text).toContain('1530 × 310 мм');
  expect(text).not.toMatch(/1555 × 1777|чужой подпроект|Подоконник другого подпроекта|2666/);
  expect(await page.evaluate(()=>window.jointSketches)).toBe(2);
  const bytes=await downloadPdf();
  await sketches.uncheck();
  await expect(dialog.getByAltText('Страница КП',{exact:true})).toHaveCount(0);
  return bytes;
 };
 const downloadPdf=async()=>{
  const pending=page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Скачать единое КП (PDF)',exact:true}).click();
  const file=await pending;
  const bytes=require('node:fs').readFileSync(await file.path());
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
  return bytes;
 };
 await expect(copy).toBeDisabled({timeout:4000});
 await expect(sketches).toBeDisabled();
 await expect(sketches).not.toBeChecked();
 await format.selectOption('simple');await preview.click();
 await expect(dialog).toContainText(total);
 await expect(dialog).toContainText('Участок А / Откосы под ключ');
 await expect(dialog).toContainText('Участок Б / Подоконники под ключ');
 await expect(dialog).not.toContainText('Панель продажная');
 const simple=(await pdf('Откосы под ключ'));
 expect(simple).not.toContain('Панель продажная');
 expect(simple).toContain('Участок А — '+paymentA);
 expect(simple).toContain('Участок Б — '+paymentB);
 expect(simple).toContain('Сроки выполнения по подпроектам:\nУчасток А — '+originalTimeA);
 expect(simple).toContain('Гарантийные условия по подпроектам:\nУчасток Б — '+warrantyB);
 expect(simple).not.toContain('Приложение · размеры и эскизы');
 await copy.click();
 const simpleText=(await writes()).at(-1);
 expect(simpleText).toContain('Итого: 1 315,76 ₽');
 expect(simpleText).toContain('Участок А / Откосы под ключ');
 expect(simpleText).toContain('Участок А — '+paymentA);
 expect(simpleText).toContain('Участок Б — '+paymentB);
 expect(simpleText).toContain('Сроки выполнения по подпроектам:\nУчасток А — '+originalTimeA);
 expect(simpleText).toContain('Гарантийные условия по подпроектам:\nУчасток Б — '+warrantyB);
 expect(simpleText).not.toMatch(/Панель продажная|Несогласованный черновик|Внутренняя закупочная строка|7948|себестоимость|комиссия|прибыль|зарплата/i);
 const simpleBytes=await downloadPdf();
 const simpleWithSketches=await appendices();
 expect(await read()).toEqual(initial);
 await save.click();
 const savedSimple=await read();
 expect(savedSimple.db.orders[0].jointQuoteVersionsV1).toMatchObject([{version:1,format:'simple',mode:'simple',total:1315.76}]);
 await format.selectOption('extended');
 await expect(copy).toBeDisabled();
 expect(await writes()).toHaveLength(1);
 await save.click();
 await expect(dialog).toContainText('Повторите предпросмотр');
 expect(await read()).toEqual(savedSimple);
 await preview.click();
 await expect(dialog).toContainText(total);
 await expect(dialog).toContainText('Участок А / Панель продажная');
 await expect(dialog).toContainText('Участок Б / Подоконник продажный');
 await expect(dialog).not.toContainText('Откосы под ключ');
 const extended=await pdf('Панель продажная');
 expect(extended).toContain('Участок А — '+paymentA);
 expect(extended).toContain('Участок Б — '+paymentB);
 expect(extended).toContain('Сроки выполнения по подпроектам:\nУчасток А — '+originalTimeA);
 expect(extended).toContain('Гарантийные условия по подпроектам:\nУчасток Б — '+warrantyB);
 await copy.click();
 const extendedText=(await writes()).at(-1);
 expect(extendedText).toContain('Участок А / Панель продажная · 2 шт. × 71,13 ₽ = 142,26 ₽');
 expect(extendedText).toContain('Итого: 1 315,76 ₽');
 expect(extendedText).not.toMatch(/Откосы под ключ|Несогласованный черновик|Внутренняя закупочная строка|7948|себестоимость|комиссия|прибыль|зарплата/i);
 const extendedBytes=await downloadPdf();
 const extendedWithSketches=await appendices();
 expect(await read()).toEqual(savedSimple);
 await save.click();
 const saved=await read(),versions=saved.db.orders[0].jointQuoteVersionsV1;
 expect(versions).toMatchObject([{version:1,format:'simple',total:1315.76},{version:2,format:'extended',total:1315.76}]);
 expect(versions[0]).toEqual(savedSimple.db.orders[0].jointQuoteVersionsV1[0]);
 expect(versions[0].sources).toEqual(versions[1].sources);
 expect(versions[0].customerGeometryV1).toEqual(versions[1].customerGeometryV1);
 expect(versions[0].sources.map(s=>[s.id,s.version,s.quote.rows])).toEqual([[a.id,2,salesA],[b.id,2,salesB]]);
 expect(saved).toMatchObject({cash:initial.cash,stock:initial.stock,db:{journal:initial.db.journal}});
 expect(saved.db.orders.slice(1)).toEqual(initial.db.orders.slice(1));

 // Approve an actual new sales version through the child order editor.
 await page.goto('http://127.0.0.1:8080/');
 const childRow=page.locator('[data-orders-open="'+a.id+'"]');
 if(!await childRow.isVisible())await page.locator('[data-orders-kids="'+root.id+'"]').click();
 await childRow.click();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openQuoteTerms(page);
 const editor=page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
 const line=editor.locator('[data-quote-draft] > details').first();
 await line.locator('summary').click();
 await line.getByLabel('Название',{exact:true}).fill('Монтаж · новая редакция');
 await line.getByLabel('Цена, ₽',{exact:true}).fill('700');
 await editor.getByLabel('Условия оплаты для клиента',{exact:true}).fill(newPaymentA);
 await editor.getByLabel('Сроки выполнения для клиента',{exact:true}).fill(changedTimeA);
 await editor.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await editor.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 await expect(editor).toContainText('КП №3 зафиксировано');
 const childApproved=await read();
 const fresh=childApproved.db.orders[1].quoteVersionsV1.at(-1);
 expect(fresh).toMatchObject({version:3,mode:'extended',total:700,customerPaymentTermsV1:newPaymentA,
  customerWorkTimelineV1:changedTimeA,rows:[['Монтаж · новая редакция','шт.',1,700]]});
 expect(childApproved.db.orders[1].quoteVersionsV1.slice(0,-1)).toEqual(a.quoteVersionsV1);
 expect(childApproved.db.orders[0]).toEqual(saved.db.orders[0]);
 expect(childApproved.db.orders[2]).toEqual(saved.db.orders[2]);
 expect(childApproved).toMatchObject({cash:saved.cash,stock:saved.stock,db:{journal:saved.db.journal}});

 await open();
 for(const [number,label,bytes,oldText,withSketches] of [
  [1,'Откосы под ключ',simpleBytes,simpleText,simpleWithSketches],
  [2,'Панель продажная',extendedBytes,extendedText,extendedWithSketches],
 ]){
  const heading=dialog.locator('summary').filter({hasText:new RegExp('^Версия '+number+' · 1\\s315,76 ₽')});
  await heading.click();
  await heading.locator('..').getByRole('button',{name:'Открыть сохранённую версию'}).click();
  await expect(dialog).toContainText(total);
  expect(await pdf(label)).not.toContain('новая редакция');
  expect((await downloadPdf()).equals(bytes)).toBe(true);
  expect((await appendices()).equals(withSketches)).toBe(true);
  await copy.click();
  expect((await writes()).at(-1)).toBe(oldText);
 }
 expect(await read()).toEqual(childApproved);
 await format.selectOption('extended');await preview.click();
 await expect(dialog).toContainText(/Итого 1\s472,29 ₽/);
 await expect(dialog).toContainText('Монтаж · новая редакция');
 await sketches.check();
 await page.evaluate(()=>{window.quoteCanvasLines=[];window.jointSketches=0;});
 await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
 const newPDF=await page.evaluate(()=>window.quoteCanvasLines.join('\n'));
 expect(newPDF).toContain('Участок А / Добавленное окно А');
 expect(newPDF).toContain('1555 × 1777 мм');
 expect(newPDF).not.toContain('1280 × 1460 мм');
 expect(newPDF).toContain('Участок А — '+newPaymentA);
 expect(newPDF).toContain('Участок Б — '+paymentB);
 expect(newPDF).not.toContain(paymentA);
 expect(newPDF).toContain('Сроки выполнения по подпроектам:\nУчасток А — '+changedTimeA);
 expect(newPDF).toContain('Гарантийные условия по подпроектам:\nУчасток Б — '+warrantyB);
 expect(newPDF).not.toContain(originalTimeA);
 expect(await read()).toEqual(childApproved);
 await save.click();
 const rebuilt=await read(),all=rebuilt.db.orders[0].jointQuoteVersionsV1;
 expect(all.slice(0,2)).toEqual(versions);
 expect(all[2]).toMatchObject({version:3,format:'extended',total:1472.29,sources:[
  {id:a.id,version:3,quote:{rows:fresh.rows}},{id:b.id,version:2,quote:{rows:salesB}},
 ]});
 expect(rebuilt).toMatchObject({cash:saved.cash,stock:saved.stock,db:{journal:saved.db.journal}});
 expect(rebuilt.db.orders.slice(1)).toEqual(childApproved.db.orders.slice(1));
 await open();
 expect(await read()).toEqual(rebuilt);
});

test('joint PDF reports a missing geometry snapshot without reading live or excluded subprojects',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',id='joint-geometry-missing';
 const quote={project:'Участок без снимка',version:1,mode:'simple',vat:0,total:500,rows:[['Монтаж','шт.',1,500]]};
 const a={id:'missing-child',name:quote.project,parent:id,status:'В работе',quoteVersionsV1:[quote],windowTypes:[
  {id:'live-window',name:'Только текущий замер',count:1,mode:'simple',geometry:'rectangle',width:2333,height:1999,depth:200,
   parts:[{side:'Верхняя',length:2333,depth:200}]},
 ]};
 const b={id:'excluded-child',name:'Исключённый участок',parent:id,status:'В работе',quoteVersionsV1:[{...quote,project:'Исключённый участок'}]};
 const historical={project:'Учебный проект',version:1,mode:'extended',vat:0,total:500,grouped:false,
  rows:[[a.name+' / Монтаж','шт.',1,500]],sources:[{id:a.id,name:a.name,version:1,quote}]};
 const root={id,name:'Учебный проект',parent:null,status:'В работе',jointQuoteVersionsV1:[historical]};
 await page.addInitScript(({key,orders})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders,journal:[]}));
  window.missingGeometryLines=[];
  const inner=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.missingGeometryLines.push(String(text));return inner.call(this,text,...args);};
 },{key,orders:[root,a,b]});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+id+'"]').click();
 const card=page.locator('#ot-order-card');await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const button=card.getByRole('button',{name:'Единое КП подпроектов',exact:true});
 await showCalculationBlock(page,'quote');
 await button.click();
 const dialog=page.locator('dialog[open]').filter({hasText:'Единое коммерческое предложение'});
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 const render=async()=>{
  await page.evaluate(()=>window.missingGeometryLines=[]);
  await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
  await expect(dialog.getByAltText('Страница КП',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.missingGeometryLines.join('\n'))).not.toMatch(/размеры и эскизы|2333|1999|Только текущий замер|Исключённый участок/);
  const info=dialog.getByText(/^Нет сохранённых размеров для:/);
  await expect(info).toContainText('Участок без снимка · КП №1');
  await expect(info).not.toContainText('Исключённый участок');
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 };
 await dialog.getByText(/Версия 1 · 500 ₽/).click();
 await dialog.getByRole('button',{name:'Открыть сохранённую версию'}).click();
 await dialog.getByRole('checkbox',{name:'Размеры и эскизы в PDF'}).check();
 await render();
 await dialog.getByRole('checkbox',{name:/Исключённый участок/}).uncheck();
 await dialog.getByRole('button',{name:'Предпросмотр',exact:true}).click();
 await render();
});
