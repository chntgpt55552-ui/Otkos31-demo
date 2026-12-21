'use strict';
const {test,expect}=require('@playwright/test');
const key='otkos31_orders_alzex_one_journal_v1',date='2026-03-08';
const order={id:'p',name:'Учебный заказ',parent:null,date,status:'В работе'};
const work={id:'work',orderId:'p',kind:'accrual',name:'Откосы',date,qty:10,unit:'п/м',price:1000,amount:10000,done:true};
const stage={id:'wage',stageId:'s',orderId:'p',workId:work.id,kind:'salaryPlan',name:work.name,date,qty:5,unit:work.unit,price:100,amount:500,done:true,paid:false,person:'Учебный монтажник'};
const payment={id:'paid',orderId:'p',kind:'payment',name:'Оплата',date,amount:10000,account:'Наличные',done:true,paid:true};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test.use({isMobile:true,hasTouch:true});
for(const width of [320,430])for(const scenario of ['duplicate','over-plan','valid'])test(`stage verification keeps sale and history but blocks invalid closure · ${scenario} · ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:800});
 const qty=scenario==='over-plan'?6:5;
 const second={...stage,id:'wage2',stageId:scenario==='duplicate'?'s':'s2',qty,amount:100*qty};
 const wagesPaid=stage.amount+second.amount;
 const wagePayment={id:'wages-paid',orderId:'p',kind:'salaryPay',name:'Выплата',person:stage.person,date,qty:1,price:wagesPaid,amount:wagesPaid,account:'Наличные',done:true,paid:true};
 const journal=[work,stage,second,payment,wagePayment];
 const closing=width===430;
 const db={schemaVersion:12,devProjectsV1:true,orders:[{...order,status:closing?'Исполнено':'В работе'}],journal};
 await page.addInitScript(({key,db})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(db));},{key,db});
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page);
 const financial=await page.evaluate(()=>window.otFinancialSummary('p'));
 expect(financial).toMatchObject({accrued:10000,performed:10000,received:10000,receivable:0,
  salaryOwed:0,currentProfit:scenario==='valid'?9000:null,finalMargin:scenario==='valid'?9000:null});
 // The default list filters "В работе". Open the actual completed-orders
 // quick filter before testing the legal transition from accepted to closed.
 if(closing){
  const filter=page.locator('[data-quick-status="Исполнено"]');
  await filter.tap();
  await expect(filter).toHaveAttribute('aria-pressed','true');
 }
 await page.locator('[data-orders-open=p]').tap();
 await page.locator('#oc-status').tap();
 const dialog=page.locator('dialog.ot-status-menu');
 if(scenario==='valid')await expect(dialog.getByRole('button',{name:closing?'Закрыть заказ':'Исполнено · Доступно',exact:true})).toBeEnabled();
 else{
  await expect(dialog.getByRole('button',{name:(closing?'Закрыть заказ':'Исполнено')+' · Заблокировано',exact:true})).toBeDisabled();
  await expect(dialog).toContainText('Этапы требуют сверки');
 }
 await dialog.getByRole('button',{name:'Отмена',exact:true}).tap();
 expect(await read(page)).toEqual(before);
 await page.reload();
 expect(await read(page)).toEqual(before);
});
