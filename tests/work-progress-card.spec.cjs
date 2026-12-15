const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:740},isMobile:true,hasTouch:true});

const date='2026-01-03';
const order={id:'root',status:'В работе',name:'Учебный проект',date,parent:null};
const child={...order,id:'child',name:'Второй этаж',parent:order.id};
const work={id:'w',orderId:child.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',done:false,date};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const enter=page=>page.locator('[data-orders-open="root"]').click();
async function open(page,journal=[work],orders=[order,child]){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[
   {id:'crew',name:'Бригада А',members:['Учебный монтажник']},
  ]}));
 },{schemaVersion:6,devProjectsV1:true,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
 await enter(page);
 return page.locator('#oc-progress');
}
async function stage(page,host,qty){
 await host.locator('[data-work-id=w]').getByRole('button',{name:'Отметить этап'}).click();
 const form=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 if(qty!==undefined)await form.getByLabel('Объём работ за этап').fill(String(qty));
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 await form.getByLabel('Тариф этапа').fill('240');
 return form;
}
async function post(page,form,accept=true){
 page.once('dialog',d=>accept?d.accept():d.dismiss());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
 if(accept)await expect(form).toHaveCount(0);
}
test('Card and installation share subproject stages, cancellation, balance and reload',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const panel=await open(page);
 const before=await read(page);
 await expect(panel.locator('article')).toHaveCount(0);
 await panel.locator('summary').click();
 await expect(panel).toContainText('Второй этаж');
 await expect(panel).toContainText('Осталось 2,5 п/м');
 expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const first=await stage(page,panel,1);
 await post(page,first,false);
 expect(await read(page)).toEqual(before);
 await post(page,first);
 await expect(panel).toContainText('Выполнено 1 из 2,5 п/м');
 await expect(panel).toContainText('Осталось 1,5 п/м');
 await expect(panel.locator('progress')).toHaveAttribute('value','40');
 await panel.locator('article summary').click();
 await expect(panel.getByText(/Бригада А/)).toContainText('Начислено 240 ₽');
 const partial=await read(page);
 expect(partial.journal).toHaveLength(2);
 expect(partial.journal[1]).toMatchObject({kind:'salaryPlan',workId:work.id,orderId:child.id,amount:240,paid:false,done:true});
 expect(partial.orders).toEqual(before.orders);
 await page.locator('#oc-management>summary').click();
 await page.locator('#oc-constructor').click();
 const wizard=page.locator('#ot-project-constructor');
 await wizard.getByRole('combobox',{name:'Этап конструктора'}).selectOption('works');
 await wizard.locator('[data-constructor-route=installation]').click();
 const installation=page.locator('dialog.ot-constructor-fullscreen[open]');
 await expect(installation).toContainText('Осталось 1,5 п/м');
 const last=await stage(page,installation);
 await expect(last.getByLabel('Объём работ за этап')).toHaveValue('1.5');
 await post(page,last);
 await expect(installation).toContainText('Выполнено 2,5 из 2,5 п/м');
 await expect(installation.getByText('Отметить этап')).toHaveCount(0);
 await installation.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(wizard).toBeVisible();
 await page.goBack();
 await expect(wizard).toHaveCount(0);
 await expect(panel.locator('progress')).toHaveAttribute('value','100');
 const after=await read(page);
 expect(after.journal).toHaveLength(3);
 expect(after.journal[0]).toMatchObject({id:work.id,done:true});
 expect(after.journal[2]).toMatchObject({orderId:child.id,workId:work.id,amount:360,paid:false,qty:1.5});
 await page.goto('http://127.0.0.1:8080/');
 await enter(page);
 await panel.locator('summary').click();
 await expect(panel).toContainText('Этапы · 2');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 expect(await read(page)).toEqual(after);
 expect(errors).toEqual([]);
});

test('No empty work controls before a sale is recorded',async({page})=>{
 const panel=await open(page,[]);
 await expect(panel).toBeHidden();
});

test('Incomplete quantities and locked subprojects cannot be marked from the overview',async({page})=>{
 const panel=await open(page,[work,{...work,orderId:order.id,id:'legacy',unit:''}],
  [order,{...child,status:'Закрыто'}]);
 const before=await read(page);
 await panel.locator('summary').click();
 await expect(panel.locator('[data-work-id=w]')).toContainText('Только просмотр');
 await expect(panel.locator('[data-work-id=legacy]')).toContainText('Сверьте работу');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});

test('A revised plan and a reversed stage stay consistent across the journal and overview',async({page})=>{
 const w={...work,orderId:order.id};
 const panel=await open(page,[w,{id:'earlier',kind:'salaryPlan',stageId:'earlier-stage',orderId:w.orderId,workId:w.id,
  qty:1,amount:80,done:true,name:w.name,unit:w.unit,date}],[order]);
 await panel.locator(':scope > summary').click();
 await expect(panel).toContainText('Осталось 1,5 п/м');
 async function operate(kind){
  await page.locator('#oc-tab-finance').click();
  await page.locator('#oc-operation-menu>summary').click();
  await page.locator('#oc-operation-menu [data-oc-route="order-operation"]').click();
  const dialog=page.locator('.ot-order-operation');
  await dialog.getByLabel('Тип операции').selectOption(kind);
  if(kind==='orderAdjustment')await dialog.getByLabel('Оставшиеся работы').selectOption('cancel');
  await dialog.getByLabel('Причина').fill('Учебная сверка');
  await dialog.getByRole('button',{name:'Предпросмотр'}).click();
  await dialog.getByRole('button',{name:'Провести'}).click();
  await expect(dialog).toHaveCount(0);
  await page.locator('#oc-tab-overview').click();
 }
 await operate('orderAdjustment');
 await expect(panel).toContainText('Выполнено 1 из 1 п/м');
 await expect(panel.getByText('Отметить этап')).toHaveCount(0);
 await operate('executionReversal');
 await expect(panel).toContainText('Осталось 1 п/м');
 await panel.locator('article summary').click();
 await expect(panel.getByText(/Сторно/)).toBeVisible();
 const form=await stage(page,panel);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1');
 await form.getByRole('button',{name:'Закрыть',exact:true}).click();
 expect((await read(page)).journal.map(t=>t.kind)).toEqual(['accrual','salaryPlan','orderAdjustment','executionReversal']);
});

test('An unresolved wage attachment cannot create a duplicate accrual',async({page})=>{
 const panel=await open(page,[work,{id:'manual',orderId:child.id,kind:'salaryPlan',workId:work.id,qty:2.5,
  name:work.name,unit:work.unit,price:200,amount:500,done:false,paid:false,date,person:'Учебный монтажник'}]);
 const before=await read(page);
 await panel.locator(':scope > summary').click();
 await panel.getByRole('button',{name:'Отметить этап'}).click();
 await expect(panel).toContainText('Сначала согласуйте существующее плановое начисление зарплаты');
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await read(page)).toEqual(before);
});
