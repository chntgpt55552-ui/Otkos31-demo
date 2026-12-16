const {test,expect}=require('@playwright/test');
test.use({hasTouch:true,isMobile:true});
const date='2026-01-03';
const root={id:'root',status:'В работе',name:'Учебный проект',date,parent:null};
const child={...root,id:'child',name:'Этаж',parent:root.id};
const other={...root,id:'other',name:'Другой проект'};
const work={id:'w',orderId:child.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',done:true,date};
const advance={id:'advance',orderId:root.id,kind:'payment',name:'Оплата заказчика',purpose:'Аванс',
 amount:400.25,qty:1,unit:'шт',price:400.25,account:'Наличные',done:true,paid:true,date};
const stage=(id,qty)=>({...work,id,workId:'w',kind:'salaryPlan',person:'Бригада: Учебная',brigadeId:'crew',
 brigadeMembers:[],stageId:id,qty,price:100,amount:qty*100,paid:false});
const journal=page=>page.evaluate(()=>window.otDatabaseSnapshot().journal);
async function open(page,rows,accepted=false){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },{schemaVersion:6,devProjectsV1:true,orders:[root,accepted?{...child,status:'Исполнено'}:child,other],journal:rows});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="root"]').tap();
 await page.locator('#oc-console [data-view=finance]').tap();
 return page.locator('#oc-cash-panel');
}
async function payment(page,cash){
 await cash.getByRole('button',{name:/Внести оплату/}).tap();
 const modal=page.locator('#az-modal');
 await expect(modal.locator('#az-status-caption')).toHaveText('Не оплачено');
 return modal;
}
for(const [width,height] of [[320,568],[390,844]]){
 test('R04 customer partial then final payment across subprojects '+width,async({page})=>{
  await page.setViewportSize({width,height});
  const pending={...advance,id:'pending',paid:false,done:false};
  const cash=await open(page,[work,advance,pending],true);
  const due=cash.locator('.oc-r04-pair').filter({hasText:'Мне должны'});
  await expect(due).toContainText('2 099,75 ₽');
  const modal=await payment(page,cash);
  const purpose=modal.locator('#az-purpose');
  await modal.locator('#az-amount').fill('1000');
  await expect(purpose).toHaveValue('Частичная оплата');
  await modal.getByRole('button',{name:'Получено',exact:true}).tap();
  await expect(modal.locator('#az-status-caption')).toHaveText('Оплачено');
  expect(await journal(page)).toHaveLength(3);
  await modal.locator('#az-save').tap();
  await expect(modal).toBeHidden();
  await expect(due).toContainText('1 099,75 ₽');
  await payment(page,cash);
  await modal.locator('#az-use-balance').tap();
  await expect(modal.locator('#az-amount')).toHaveValue('1099.75');
  await expect(purpose).toHaveValue('Окончательный расчёт');
  await expect(modal.locator('#az-status-caption')).toHaveText('Не оплачено');
  await modal.getByRole('button',{name:'Получено',exact:true}).tap();
  expect(await modal.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await modal.locator('#az-save').tap();
  await expect(due.locator('strong')).toHaveText('0 ₽');
  const payments=(await journal(page)).filter(t=>t.kind==='payment');
  expect(payments.map(t=>[t.purpose,t.amount,t.paid])).toEqual([
   ['Аванс',400.25,true],['Аванс',400.25,false],['Частичная оплата',1000,true],['Окончательный расчёт',1099.75,true]
  ]);
 });
 test('R04 balance opens only the selected unpaid stage '+width,async({page})=>{
  await page.setViewportSize({width,height});
  const cash=await open(page,[work,stage('s1',1),stage('s2',1.5)],true);
  const before=await journal(page);
  await expect(cash.locator('.oc-r04-pair').filter({hasText:'Я должен'})).toContainText('250 ₽');
  await cash.getByText('Выплаты бригадам · 2').tap();
  expect(await cash.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await cash.locator('[data-pay-stage=s2]').tap();
  const panel=page.locator('#oc-progress');
  await expect(panel.locator('[data-stage-payment-id=s1]')).toHaveAttribute('aria-expanded','false');
  await expect(panel.locator('[data-stage-payment-id=s2]')).toHaveAttribute('aria-expanded','true');
  await expect(panel.locator('input[aria-label="Сумма выплаты"]:visible')).toHaveValue('150');
  expect(await journal(page)).toEqual(before);
 });
}
test('R04 first payment after completion, advance before work, manual override survives project and type changes',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 const cash=await open(page,[work,{...work,id:'unstarted',orderId:other.id,done:false}]);
 const before=await journal(page);
 const modal=await payment(page,cash);
 const purpose=modal.locator('#az-purpose'),project=modal.locator('#az-project');
 await modal.locator('#az-amount').fill('50');
 await expect(purpose).toHaveValue('Частичная оплата');
 await project.selectOption(other.id);
 await modal.locator('#az-use-balance').tap();
 await expect(purpose).toHaveValue('Аванс');
 await project.selectOption(child.id);
 await expect(purpose).toHaveValue('Окончательный расчёт');
 await purpose.selectOption('Частичная оплата');
 await project.selectOption(other.id);
 await modal.locator('#az-amount').fill('25');
 await expect(purpose).toHaveValue('Частичная оплата');
 await modal.locator('#az-payment-operations summary').tap();
 await modal.locator('[data-txtype=expense]').tap();
 await modal.locator('[data-txtype=income]').tap();
 await expect(purpose).toHaveValue('Частичная оплата');
 await modal.locator('#az-modal-close').tap();
 await expect(modal).toBeHidden();
 expect(await journal(page)).toEqual(before);
});
test('R04 existing payment retains its saved purpose after completion',async({page})=>{
 await page.setViewportSize({width:320,height:568});
 const cash=await open(page,[work,advance],true);
 const before=await journal(page);
 await page.locator('#oc-console [data-view=transactions]').tap();
 await page.locator('#az-app [data-mode=list]').tap();
 await page.locator('#az-content .az-grow[data-edit=advance]').tap();
 const modal=page.locator('#az-modal');
 await expect(modal.locator('#az-purpose')).toHaveValue('Аванс');
 await modal.locator('#az-amount').fill('2099.75');
 await expect(modal.locator('#az-purpose')).toHaveValue('Аванс');
 await modal.locator('#az-modal-close').tap();
 await expect(modal).toBeHidden();
 expect(await journal(page)).toEqual(before);
});
