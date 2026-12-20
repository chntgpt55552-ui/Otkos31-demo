const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const url='http://127.0.0.1:8080/';
const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true};
test.use(mobile);
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const inspect=page=>page.evaluate(()=>{
 const db=window.otDatabaseSnapshot(),stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
 const {summary,production}=window.otJointAnalytics('root');
 return {summary,production,stock:stock.rows.map(r=>[r.id,r.qty]).sort(),issues:[...window.otJournalIntegrity(db),...stock.issues],
  cash:window.otCompanyCash().balance,openings:window.OtOpeningProgress.read(db,db.journal[0]).completed};
});

async function restore(page,browser,db,snapshot){
 await page.goto(url);
 await page.locator('#ot-backup-button').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
 const buffer=require('node:fs').readFileSync(await download.path());
 expect(JSON.parse(buffer).database).toEqual(db);
 const target=await browser.newPage(mobile);
 try {
  await target.goto(url);
  const upload=()=>target.locator('#ot-import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer});
  await target.locator('#ot-backup-button').click();
  const before=await read(target);
  for(const mutation of ['return','reversal']){
   const copy=JSON.parse(buffer),rows=copy.database.journal;
   if(mutation==='return')rows.find(t=>t.kind==='stockReturn').workId='missing';
   else{
    const undo=rows.find(t=>t.kind==='executionReversal');
    undo.paymentId=undo.executionId;delete undo.executionId;
   }
   await target.locator('#ot-import-file').setInputFiles({
    name:mutation+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))
   });
   await expect(target.locator('#ot-backup-message')).toContainText('Импорт остановлен');
   expect(await read(target)).toEqual(before);
  }
  target.once('dialog',d=>d.accept());
  await Promise.all([target.waitForEvent('load'),upload()]);
  expect(await read(target)).toEqual(db);
  expect(await inspect(target)).toEqual(snapshot);
  await target.locator('#ot-backup-button').click();
  target.once('dialog',d=>d.accept());
  await upload();
  await expect(target.locator('#ot-backup-message')).toContainText('Эта копия уже восстановлена');
  await target.reload();
  expect(await read(target)).toEqual(db);
  expect(await inspect(target)).toEqual(snapshot);
 } finally {await target.close();}
}

test('Rework by a second crew preserves partial pay and net consumption through restore',async({page,browser})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1',date='2026-01-03';
  if(localStorage.getItem(key))return;
  const order={id:'root',status:'В работе',name:'Учебный проект',date,parent:null,
   windowTypes:[{id:'type1',name:'Окно',mode:'simple',geometry:'rectangle',width:2000,height:1500,depth:350,count:2,
    parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,geometry:'straight',length:i===2?2000:1500,depth:350}))}]};
  const brigadesV1=[{id:'crew',name:'А',members:['А1','А2']},{id:'other',name:'Б',members:['Б1']}];
  const sale={id:'w',orderId:'root',kind:'accrual',name:'Белые откосы',amount:10000,price:1000,qty:10,unit:'п/м',
   done:false,date,wageRecipient:'Бригада: А',brigadeName:'А',brigadeMembers:brigadesV1[0].members,
   brigadeSplitMode:'equal',wageRateOverride:200,financeCentre:'slopes'};
  const budget={...sale,id:'budget',kind:'salaryPlan',person:sale.wageRecipient,workId:sale.id,
   origin:'Автоматически по продаже работ',price:200,amount:2000,paid:false,stageWageBudgetV1:true};
  const materialsV1=[{name:'Пена',id:'foam',unit:'бал.'},{name:'Лента',id:'tape',unit:'рул.'}];
  const stock=materialsV1.flatMap(({name,id,unit},i)=>{
   const price=i?10:25,qty=i?2:4,material={date,name,materialId:id,unit,price};
   return [
    {...material,kind:'purchase',orderId:null,id:'buy-'+id,qty:10,amount:10*price,done:true,paid:true,
     stockReceived:true,stockReceivedOn:date,location:'Основной склад',account:'Наличные'},
    {...material,kind:'materialPlan',orderId:'root',id:'need-'+id,qty,amount:qty*price,done:false}
   ];
  });
  localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[order],journal:[sale,budget,...stock]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1,brigadesV1}));
 });
 const panel=page.locator('#oc-progress'),form=page.locator('dialog.ot-stage');
 const history=async()=>{
  const log=panel.locator('article details').first();
  if(!await log.evaluate(e=>e.open))await log.locator('summary').first().click();
 };
 const pay=async(wage,amount,remaining)=>{
  await history();
  await panel.locator('[data-stage-payment-id="'+wage.id+'"]').click();
  const box=panel.locator('[aria-label="Сумма выплаты"]:visible');
  await expect(box).toHaveValue(String(remaining));await box.fill(String(amount));
  await panel.locator('[aria-label="Счёт выплаты"]:visible').selectOption({label:'Наличные'});
  page.once('dialog',d=>d.accept());
  await panel.getByRole('button',{name:'Записать выплату'}).evaluate(b=>{b.click();b.click();});
  await expect(panel.getByRole('button',{name:'Записать выплату'})).toBeHidden();
  expect((await read(page)).journal.at(-1)).toMatchObject({kind:'salaryPay',stageWageIdV1:wage.id,person:wage.person,amount});
 };
 const stage=async(crew,rate,tape)=>{
  await panel.getByRole('button',{name:'Отметить этап'}).click();
  await form.getByLabel('Количество проёмов').fill('2');
  await form.getByLabel('Бригада',{exact:true}).selectOption(crew);
  await form.getByLabel('Тариф этапа').fill(rate);
  await form.getByRole('button',{name:'Заполнить по спецификации'}).click();
  await expect(form.getByLabel(/Основной склад: Пена/)).toHaveValue('4');
  await expect(form.getByLabel(/Основной склад: Лента/)).toHaveValue(tape);
  page.once('dialog',d=>d.accept());
  await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
  await expect(form).toHaveCount(0);
  return (await read(page)).journal.findLast(t=>t.kind==='salaryPlan'&&t.stageId);
 };
 await page.goto(url);
 await page.locator('[data-orders-open="root"]').click();
 await chooseCardView(page,'progress');
 const first=await stage('crew','200','2');
 await pay(first,375.25,2000);
 const before=await read(page);
 await history();
 await panel.getByRole('button',{name:'Сторнировать этап'}).click();
 const undo=page.getByRole('dialog',{name:'Сторно этапа'});
 await undo.getByLabel('Причина').fill('Сверка рабочих объёмов');
 await undo.getByRole('button',{name:'Предпросмотр'}).click();
 await undo.getByRole('button',{name:'Подтвердить сторно'}).click();
 await expect(undo).toHaveCount(0);
 const after=await read(page);
 expect(after.journal.slice(0,-1)).toEqual(before.journal);
 expect(after.journal.at(-1)).toMatchObject({kind:'executionReversal',executionId:first.id,qty:10});
 expect(await inspect(page)).toMatchObject({summary:{performed:0,salaryAccrued:2000,salaryPaid:375.25,salaryOwed:1624.75,actualCost:2120},openings:0,issues:[]});
 const back=(material,qty)=>page.evaluate(([issue,n])=>window.otReturnStock(issue.id,n,'Основной склад',issue.date,'Остаток'),
  [after.journal.find(t=>t.kind==='stockOut'&&t.materialId===material),qty]);
 await back('foam',1);
 expect(await inspect(page)).toMatchObject({summary:{actualCost:2095},stock:[['foam',7],['tape',8]]});
 await back('foam',3);await back('tape',1);
 expect(await inspect(page)).toMatchObject({summary:{actualCost:2010},stock:[['foam',10],['tape',9]],issues:[]});
 const returns=await read(page);
 await expect(back('foam',1)).rejects.toThrow(/остаток возврата/);
 expect(await read(page)).toEqual(returns);
 await page.reload();
 expect(await read(page)).toEqual(returns);
 await chooseCardView(page,'progress');
 const second=await stage('other','300','1');
 expect(second.openingIdsV1).toEqual(first.openingIdsV1);
 expect(await inspect(page)).toMatchObject({summary:{performed:10000,salaryAccrued:5000,salaryPaid:375.25,salaryOwed:4624.75,
  actualCost:5120,currentProfit:4880},openings:2,issues:[],stock:[['foam',6],['tape',8]]});
 await pay(second,3000,3000);await pay(first,1624.75,1624.75);
 const final=await read(page),snapshot=await inspect(page);
 expect(final.journal.filter(t=>t.kind==='salaryPay')).toHaveLength(3);
 expect(final.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId)).toHaveLength(2);
 expect(final.journal.slice(0,returns.journal.length)).toEqual(returns.journal);
 expect(snapshot).toMatchObject({summary:{performed:10000,salaryAccrued:5000,salaryPaid:5000,salaryOwed:0,actualCost:5120,currentProfit:4880},
  production:{days:1,brigades:[{id:'other',stages:1,units:[{unit:'п/м',qty:10}]}]},openings:2,issues:[],cash:-5350,stock:[['foam',6],['tape',8]]});
 await restore(page,browser,final,snapshot);
 // Crew cards must agree with the order after reversal and returns.
 const board=page.locator('#ot-module-page');
 for(const name of ['А','Б']){
  await page.goto(url);
  await page.locator('#ot-module-nav [data-ux-more]').click();
  await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
  await board.getByRole('button',{name:'Бригады ›',exact:true}).click();
  await board.getByRole('button',{name,exact:true}).click();
  await board.locator('select').selectOption('all');
  await expect(board.locator('summary').filter({hasText:/ · 0$/})).toHaveCount(0);
  expect(await board.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  await expect(board).toContainText('Прямые списания материалов за вычетом возвратов · '+(name==='А'?10:110)+' ₽');
  await expect(board).toContainText('Дней с работами · '+(name==='А'?0:1));
  const usage=board.locator('details').filter({has:page.locator('summary',{hasText:'Фактический расход'})});
  await expect(usage).toContainText('Лента · 1 · рул.');
  if(name==='Б'){
   await expect(board).toContainText('Белые откосы · 10 п/м');
   await expect(usage).toContainText('Пена · 4 · бал.');
   await expect(board).not.toContainText('Стоимость выполненных работ · 0');
  }else{
   await expect(usage).not.toContainText('Пена');
   await expect(board).not.toContainText('Белые откосы · 10 п/м');
  }
 }
 expect(await read(page)).toEqual(final);
});
