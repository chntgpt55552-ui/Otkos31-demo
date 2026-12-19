const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08';
const order={id:'p',name:'Учебный проект',date,status:'В работе',parent:null};
const sale=(id,name,qty,done=false)=>({id,name,qty,done,kind:'accrual',orderId:'p',unit:'п/м',
 date,amount:qty*1000,price:1000,wageRateOverride:300});
async function open(page,orders,journal){
 await page.addInitScript(db=>{
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
   brigadesV1:[{id:'crew',name:'Учебная',members:['Учебный монтажник']}]}));
 },{schemaVersion:10,devProjectsV1:true,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
 return {row:page.locator('[data-orders-open=p]'),card:page.locator('#ot-order-card')};
}

test('R06 list, overview and editor never round a remaining metre up to completion',async({page})=>{
 const {row,card}=await open(page,[order],[sale('a','Подготовка',199,true),sale('b','Остаток',1)]);
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 await expect(row.locator('.ot-progress-line small')).toHaveText('По метрам 99,5%');
 await row.tap();
 await expect(card.locator('#r06-work-value')).toHaveText('99,5%');
 await card.locator('[data-r06-go=progress]').tap();
 await expect(card.locator('#r06-percent')).toHaveText('99,5%');
 await expect(card.locator('#r06-left')).toHaveText('1 п.м.');
 await expect(card.locator('[data-progress-unit=constructions]')).toBeDisabled();
 await card.locator('[data-work-id=a] .r06-work-row').tap();
 await expect(card.locator('.r04-fact-mode')).toBeHidden();
 await card.locator('[data-work-id=b] .r06-work-row').tap();
 await expect(card.locator('.r04-fact-mode')).toBeVisible();
 expect(await read()).toEqual(before);
});

test('R06 mixed project counts all metres in both summaries and keeps one volume per row',async({page})=>{
 const type={id:'t',name:'Тип А',mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,count:2,
  parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,
   geometry:'straight',length:i===2?2500:1500,depth:200}))};
 const {row,card}=await open(page,[{...order,windowTypes:[type]},{...order,id:'s',name:'Секция',parent:'p'}],
  [sale('a','Белые откосы',11),{...sale('b','Подготовка',25),orderId:'s'}]);
 await expect(row.locator('.ot-row-metrics')).toContainText('Суммы без подпроектов');
 await row.tap();
 await card.locator('[data-r06-go=progress]').tap();
 const work=card.locator('[data-work-id=a]');
 const toggle=work.locator('.r06-work-row');
 const post=async()=>{
  await toggle.tap();
  await work.locator('[data-progress-fact]').fill('1');
  await work.getByRole('button',{name:'Отметить этап'}).tap();
  const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
  await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
  page.once('dialog',d=>d.accept());
  await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
  await expect(form).toHaveCount(0);
 };
 await post();
 await toggle.tap();
 await expect(toggle.locator('b')).toBeVisible();
 await expect(toggle).toContainText('1 / 2 шт.');
 await expect(toggle).toContainText('Осталось 1 шт.');
 await expect(work.locator('.r06-row-duplicate:visible')).toHaveCount(0);
 await toggle.tap();
 await post();
 await expect(card.locator('#r06-percent')).toHaveText('По метрам · 31%');
 await expect(card.locator('#r06-left')).toHaveText('25 п.м.');
 await expect(card.locator('#r06-partial')).toContainText('Конструкции · 2 / 2 шт.');
 await expect(card.locator('#r06-partial')).toContainText('Вне расчёта по конструкциям 1 из 2');
 await card.locator('[data-progress-unit=metres]').tap();
 await expect(card.locator('#r06-done')).toHaveText('11 / 36 п.м.');
 await expect(card.locator('#r06-partial')).toContainText('Конструкции · 2 / 2 шт.');
 await card.locator('#oc-tab-overview').tap();
 await expect(card.locator('#r06-work-value')).toHaveText('31%');
 await expect(card.locator('#r06-work-scope')).toHaveText('По метрам');
 await card.locator('#oc-back').tap();
 await expect(row.locator('.ot-progress-line small')).toHaveText('По метрам 31%');
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});

test('R06 preserves unposted volume on cancelled debt, child and Back transitions',async({page})=>{
 const {row,card}=await open(page,[order,{...order,id:'s',name:'Секция',parent:'p'}],[sale('a','Подготовка',7)]);
 await row.tap();
 const db=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await db();
 const names=['Обзор','Расчёт','Ход работ','Финансы'];
 const tab=name=>card.getByRole('tab',{name,exact:true});
 await card.locator('#r06-expand').tap();
 await expect(card.getByRole('tab')).toHaveText(names);
 await card.locator('#r06-expand').tap();
 await expect(card.getByRole('tab')).toHaveText(names);
 await tab('Ход работ').tap();
 const work=card.locator('[data-work-id=a]');
 await work.locator('.r06-work-row').tap();
 const input=work.locator('[data-progress-fact]');
 await input.fill('3');
 const prompts=[];
 page.on('dialog',async d=>{prompts.push(d.message());if(prompts.length===4)await d.accept();else await d.dismiss();});
 await tab('Финансы').tap();
 await card.locator('[data-oc-fin=receivable]').tap();
 await expect.poll(()=>prompts.length).toBe(1);
 await expect(card).toBeVisible();
 await tab('Обзор').tap();
 await card.locator('#r06-children>summary').tap();
 await card.locator('#r06-child-list').getByText('Секция').tap();
 await expect.poll(()=>prompts.length).toBe(2);
 await expect(card.locator('#oc-title')).toHaveText(order.name);
 await tab('Ход работ').tap();
 await expect(input).toHaveValue('3');
 await page.goBack();
 await expect.poll(()=>prompts.length).toBe(3);
 await expect(input).toHaveValue('3');
 await card.locator('#oc-back').tap();
 await expect(row).toBeVisible();
 expect(prompts).toEqual(Array(4).fill('Объём работ ещё не проведён. Выйти и сбросить введённые значения?'));
 await row.tap();
 await tab('Ход работ').tap();
 await expect(input).toHaveValue('');
 expect(await db()).toEqual(before);
});
