'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/',key='otkos31_orders_alzex_one_journal_v1';
const date='2026-03-08',account='Наличные',name='Учебный заказчик';
const root={id:'root',parent:null,name:'Учебный объект',date,status:'В работе',
 customerGroupId:'g1',contractPartyId:'p1',counterparty:name};
const floor={id:'floor',name:'Этаж',date,parent:'root',status:'В работе'};
const room={...floor,id:'room',name:'Кабинет',parent:'floor'};
const work={id:'w',orderId:'room',kind:'accrual',name:'Откосы',financeCentre:'slopes',
 qty:10,unit:'п.м.',price:1200,amount:12000,done:true,date};
const advance={id:'advance',orderId:'root',kind:'payment',name:'Оплата заказчика',
 amount:12000,done:true,paid:true,account,date};
async function open(page,orders,journal){
 const dirs={person:['Сотрудник'],counterparty:[name],
  partyGroups:[{id:'g1',name:'Учебная группа',memberIds:['p1'],members:[name]}],
  partyProfiles:[{id:'p1',name}]};
 await page.addInitScript(({key,orders,journal,dirs})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(dirs));
 },{key,orders,journal,dirs});
 await page.goto(url);
}
const read=page=>page.evaluate(()=>({
 summary:window.otJointAnalytics('root').summary,group:window.otGroupDebtReport('g1'),
 company:window.otFinancialSummary(),db:window.otDatabaseSnapshot()
}));

// Settle each project independently even when the customer and legal party are the same.
for(const amount of [6000,12000])test('Группа учитывает аванс только своего проекта · '+amount,async({page})=>{
 const extra={...root,id:'other',name:'Вторая стройка'};
 const refund={id:'return',orderId:'root',kind:'customerRefund',paymentId:advance.id,
  amount:125.25,paid:true,done:true,account,date,comment:'Частичный возврат'};
 await open(page,[root,floor,room,extra],[work,{...advance,amount},
  {...advance,id:'outside',orderId:extra.id,amount:30000},...(amount===6000?[refund]:[])]);
 const data=await read(page),debt=amount===6000?6125.25:0;
 expect(data.summary.receivable).toBe(debt);
 expect(data.company.receivable).toBe(debt);
 expect(data.group).toEqual([{partyId:'p1',orders:4,contract:12000,received:42000-debt,debt}]);
 await page.locator('[data-ux-more]').tap();
 await page.locator('#ot-ux-more-menu').getByText('Справочники').tap();
 await page.locator('[data-add-record="Контрагенты"]').tap();
 const details=page.locator('#ot-module-page details').filter({hasText:'Участники'});
 await details.locator('summary').tap();
 await expect(details).toContainText('Мне должны: '+debt.toLocaleString('ru-RU')+' ₽');
 await page.reload();
 expect((await read(page)).db).toEqual(data.db);
});

test('Премия родителя попадает в фактические расходы ровно один раз при работах подпроекта',async({page})=>{
 const orders=[root,floor,room].map((o,i)=>({...o,status:i?'Закрыто':'Исполнено'}));
 const bonus={id:'bonus',orderId:root.id,kind:'salaryPlan',person:'Сотрудник',name:'Премия',
  origin:'Вручную',article:'Премии',group:'Начисление зарплаты',amount:111.25,done:false,date};
 const pay={...bonus,id:'pay',kind:'salaryPay',name:'Выплата зарплаты',
  group:'Выплата зарплаты',article:bonus.person,account,paid:true,done:true};
 await open(page,orders,[work,advance,bonus,pay]);
 const before=await read(page);
 const expected={performed:12000,salaryAccrued:111.25,salaryPaid:111.25,salaryOwed:0,
  actualMargin:11888.75,finalMargin:11888.75,actualCost:111.25,currentProfit:11888.75};
 expect(before.summary).toMatchObject(expected);
 expect(before.company).toMatchObject(expected);
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="Исполнено"]').click();
 await page.locator('[data-orders-open="root"]').click();
 await page.locator('#oc-status').click();
 page.once('dialog',d=>d.accept('Расчёт подтверждён'));
 await page.getByRole('button',{name:'Закрыть заказ',exact:true}).click();
 await expect(page.locator('#oc-status')).toHaveText('Закрыто');
 await page.reload();
 const after=await read(page);
 expect(after.db.journal).toEqual(before.db.journal);
 expect(after.db.orders[0].status).toBe('Закрыто');
 expect(after.summary).toMatchObject(expected);
});
