const {test,expect}=require('@playwright/test');
test.use({isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
const date='2026-01-03';
const order={id:'root',status:'В работе',name:'Учебный проект',date,parent:null};
const a={id:'first',name:'А',members:['А1','А2']};
const b={id:'other',name:'Б',members:['Б1']};
const work={id:'w',orderId:order.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',
 done:false,date,wageRecipient:'Бригада: А',brigadeName:a.name,brigadeMembers:a.members,brigadeSplitMode:'equal',wageRateOverride:200};
const budget={id:'wage-plan',kind:'salaryPlan',name:work.name,person:work.wageRecipient,orderId:work.orderId,
 workId:work.id,origin:'Автоматически по продаже работ',price:200,qty:2.5,unit:work.unit,
 amount:500,done:false,paid:false,date,stageWageBudgetV1:true};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 await page.addInitScript(({db,crews,tariff})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:crews}));
  localStorage.setItem('otkos31_wage_tariffs_v1',JSON.stringify([tariff]));
 },{db:{schemaVersion:6,devProjectsV1:true,orders:[order],journal:[work,budget]},crews:[a,b],
    tariff:{person:'Бригада: Б',work:work.name,unit:work.unit,rate:300}});
 await page.goto('http://127.0.0.1:8080/');
 const chip=page.locator('#ot-status-chips [data-value=all]');
 if(!await chip.isVisible())await page.locator('#ot-status-summary').tap();
 await chip.tap();
 await page.locator('[data-orders-open="root"]').tap();
 await page.locator('#oc-console [data-view=progress]').tap();
 return page.locator('#oc-progress [data-work-id=w]');
}

test('Switching the stage crew does not transfer a typed rate or the payment confirmation',async({page})=>{
 const row=await open(page);
 const before=await read(page);
 await row.getByRole('button',{name:'Отметить этап'}).tap();
 const dialog=page.locator('dialog[open]');
 const crew=dialog.getByLabel('Бригада',{exact:true}),rate=dialog.getByLabel('Тариф этапа');
 await expect(crew).toHaveValue(a.id);
 await expect(rate).toHaveValue('200');
 await rate.fill('333');
 await dialog.getByRole('switch',{name:'Зарплата выплачена'}).check();
 await dialog.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 await crew.selectOption(b.id);
 await expect(rate).toHaveValue('300');
 await expect(dialog.getByRole('switch',{name:'Зарплата выплачена'})).not.toBeChecked();
 await expect(dialog.getByLabel('Счёт выплаты')).toBeHidden();
 await crew.selectOption(a.id);
 await expect(rate).toHaveValue('200');
 expect(await read(page)).toEqual(before);
});

test('Two actual stage recipients keep their own rates, members and partial payments',async({page})=>{
 await open(page);
 const before=await read(page);
 const post=(id,brigadeId,qty,rate,amount)=>page.evaluate(({work,date,id,brigadeId,qty,rate,amount})=>{
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'first',qty:1},{brigadeId:'other',qty:1.5}],brigadeIds:['first','other']});
  return window.otCommitBrigadeStage({plan,event:{id,workId:work.id,date,qty,brigadeId},work,rate,
   payment:{account:window.otAccountRegistry.options()[0].id,amount}});
 },{work,date,id,brigadeId,qty,rate,amount});
 const first=await post('s1',a.id,1,200,100);
 expect(first.entries[1].brigadeAllocation.members).toEqual([['А1',5000],['А2',5000]]);
 const partial=await read(page);
 expect(partial.schemaVersion).toBe(6);
 const second=await post('s2',b.id,1.5,300,150);
 expect(second.entries[0]).toMatchObject({brigadeId:b.id,brigadeMembers:b.members,amount:450});
 expect(second.entries[1]).toMatchObject({person:'Бригада: Б',stageWageIdV1:second.entries[0].id,amount:150});
 expect(second.entries[1].brigadeAllocation.members.some(([name])=>a.members.includes(name))).toBe(false);
 const saved=await read(page);
 expect(saved.schemaVersion).toBe(11);
 expect(saved.journal[1]).toEqual(before.journal[1]);
 expect(saved.journal.slice(2,4)).toEqual(partial.journal.slice(2));
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({salaryAccrued:650,salaryPaid:250,salaryOwed:400});
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 await page.reload();
 expect(await read(page)).toEqual(saved);
});
