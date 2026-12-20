const {test,expect}=require('@playwright/test');
test.use({isMobile:true,hasTouch:true,viewport:{width:320,height:640}});

const date='2026-01-03';
const order={id:'root',status:'Исполнено',name:'Учебный проект',date,parent:null};
const child={...order,id:'child',name:'Второй этаж',status:'В работе',parent:order.id};
const work={id:'w',orderId:child.id,kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',done:false,date};
const crew={id:'crew',name:'А',members:['Учебный монтажник']};
const other={id:'other',name:'Б',members:[]};
const wage={id:'first-wage',kind:'salaryPlan',name:work.name,person:'Бригада: А',orderId:work.orderId,
 workId:work.id,stageId:'first',origin:'Ход работ',brigadeId:crew.id,price:200,qty:1,unit:work.unit,
 amount:200,done:true,paid:false,date};
const advance={id:'advance',kind:'salaryPay',orderId:work.orderId,person:wage.person,date,amount:75.25,
 account:'Наличные',paid:true,done:true,brigadeAllocation:{unallocated:0,advance:7525,members:[]}};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function enter(page,archived=false){
 const card=page.locator('#ot-order-card');
 if(!await card.isVisible()){
  const chip=page.locator('#ot-status-chips [data-value=all]');
  if(!await chip.isVisible())await page.locator('#ot-status-summary').tap();
  await chip.tap();
  if(archived){
   await page.locator('#ot-filter-caption').tap();
   await page.locator('#ot-archive-filter').selectOption('all');
   await page.locator('#ot-filter-caption').tap();
  }
  await page.locator('[data-orders-open="root"]').tap();
 }
 await page.locator('#oc-console [data-view=progress]').tap();
 const row=page.locator('#oc-progress [data-work-id=w]');
 await expect(row).toBeVisible();
 return row;
}
async function open(page,{orders=[order,child],journal=[work,wage,advance],crews=[crew]}={}){
 await page.addInitScript(({db,crews})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:crews}));
 },{db:{schemaVersion:6,devProjectsV1:true,orders,journal},crews});
 await page.goto('http://127.0.0.1:8080/');
 return enter(page,orders[0].archived);
}
for(const [width,status] of [[320,'Исполнено'],[390,'Выполнено']]){
 test('Accepted project · pay remaining wage by stage at '+width,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});
  const row=await open(page,{orders:[{...order,status},child]});
  const before=await read(page);
  await expect(row.getByText('Отметить этап')).toHaveCount(0);
  await expect(row.getByText('Сторнировать этап')).toHaveCount(0);
  const payment=row.getByRole('button',{name:'Отметить выплату'});
  await expect(payment).toBeVisible();
  await expect(payment).toHaveAttribute('data-stage-payment-id',wage.id);
  await expect(row).toContainText('к выплате 124,75 ₽');
  const attempt=await page.evaluate(work=>{
   try{window.otCommitBrigadeStage({work,event:{brigadeId:'crew',id:'repeat',qty:1,date:'2026-03-16',workId:work.id}});}
   catch(e){return e.message;}
  },work);
  expect(attempt).toMatch(/статусе заказа/);
  const start=async value=>{
   await payment.tap();
   await expect(row.getByLabel('Сумма выплаты')).toHaveValue(value);
   await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
   expect(await row.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  };
  await start('124.75');
  const post=row.getByRole('button',{name:'Записать выплату'});
  const amount=row.getByLabel('Сумма выплаты');
  await amount.fill('124.76');await post.tap();
  await expect(row.getByRole('alert')).toContainText('превышает остаток');
  await amount.fill('100');
  page.once('dialog',d=>d.dismiss());await post.tap();
  expect(await read(page)).toEqual(before);
  page.once('dialog',d=>d.accept());
  await post.evaluate(b=>{b.click();b.click();});
  await expect(row).toContainText('к выплате 24,75 ₽');
  await start('24.75');
  page.once('dialog',d=>d.accept());await post.tap();
  await expect(payment).toHaveCount(0);
  const after=await read(page);
  expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
  expect(after.journal.slice(before.journal.length).map(t=>[t.orderId,t.kind,t.amount,t.stageWageIdV1]))
   .toEqual([[child.id,'salaryPay',100,wage.id],[child.id,'salaryPay',24.75,wage.id]]);
  expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:200,salaryPaid:200,salaryOwed:0});
  expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
  await page.reload();await enter(page);
  await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
  expect(await read(page)).toEqual(after);
 });
}
for(const status of ['Закрыто','Отказ','Архив']){
 test(status+' · locked ancestor prevents settlement and execution',async({page})=>{
  const locked=status==='Архив'?{...order,archived:true}:{...order,status};
  const row=await open(page,{orders:[locked,child]});
  await expect(row.locator('[data-stage-payment-id],[data-stage-entry]')).toHaveCount(0);
  await expect(row.getByText('Сторнировать этап')).toHaveCount(0);
 });
}
test('A general payment covering the entire crew debt cannot be paid twice',async({page})=>{
 const row=await open(page,{journal:[work,wage,{...advance,amount:200,brigadeAllocation:{...advance.brigadeAllocation,advance:20000}}]});
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 await expect(row).toContainText('Выплата · Исполнено');
});
for(const [scenario,journal,crews,selected] of [
 ['sole active crew',[work],[crew],crew.id],
 ['same work',[work,wage],[crew,other],crew.id],
 ['two confirmed crews',[work,wage,{...wage,id:'second-wage',stageId:'second',brigadeId:other.id,person:'Бригада: Б'}],[crew,other],''],
 ['only one crew after reversal',[work,wage,
  {...wage,id:'second-wage',stageId:'second',brigadeId:other.id,person:'Бригада: Б'},
  {kind:'executionReversal',id:'undo',workId:work.id,orderId:work.orderId,executionId:'second-wage',
   done:true,qty:1,manualQty:0,date,amount:0,comment:'Сверка'}],[crew,other],crew.id],
 ['archived crew',[work,wage],[{...crew,archived:true},other],'']
]){
 test('Crew selection · '+scenario,async({page})=>{
  const row=await open(page,{orders:[{...order,status:'В работе'},child],journal,crews});
  const before=await read(page);
  await row.getByRole('button',{name:'Отметить этап'}).tap();
  await expect(page.locator('dialog[open]').getByLabel('Бригада',{exact:true})).toHaveValue(selected);
  expect(await read(page)).toEqual(before);
 });
}

test('Shared crew payment is not presented as a separate debt for each stage',async({page})=>{
 const second={...wage,id:'second-wage',stageId:'second'};
 const third={...wage,id:'other-wage',stageId:'third',person:'Бригада: Б',brigadeId:other.id,qty:0.5,amount:100};
 const general={...advance,amount:275,brigadeAllocation:{...advance.brigadeAllocation,advance:27500}};
 const row=await open(page,{journal:[work,wage,second,third,general],crews:[crew,other]});
 const before=await read(page);
 await expect(row.getByText('Весь объём учтён.',{exact:false})).toHaveCount(1);
 await expect(row.locator('[data-stage-entry]')).toHaveCount(0);
 await expect(row.locator('[data-crew-balance]')).toHaveCount(1);
 await expect(row.getByText('Общие выплаты без привязки к этапам.',{exact:false})).toHaveCount(1);
 await expect(row.getByText('Остаток по бригаде: 125 ₽',{exact:false})).toHaveCount(1);
 await expect(row.getByText('максимум для этого этапа: 125 ₽',{exact:false})).toHaveCount(2);
 await expect(row.getByText('к выплате 125 ₽',{exact:false})).toHaveCount(0);
 await expect(row.getByText('к выплате 100 ₽',{exact:false})).toHaveCount(1);
 await row.locator('[data-stage-payment-id="second-wage"]').tap();
 await row.locator('[data-stage-payment-id="first-wage"]').tap();
 await expect(row.locator('[data-stage-payment-id][aria-expanded=true]')).toHaveCount(1);
 await expect(row.locator('input[aria-label="Сумма выплаты"]:visible')).toHaveCount(1);
 await expect(row.getByLabel('Сумма выплаты').first()).toHaveValue('125');
 await row.getByLabel('Счёт выплаты').first().selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Записать выплату'}).first().tap();
 await expect(row.locator('[data-stage-payment-id="first-wage"],[data-stage-payment-id="second-wage"]')).toHaveCount(0);
 await expect(row.locator('[data-stage-payment-id="other-wage"]')).toHaveCount(1);
 await expect(row.getByText('общий долг погашен, без привязки к этапу',{exact:false})).toHaveCount(2);
 const after=await read(page);
 expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
 expect(after.journal.slice(before.journal.length)).toMatchObject([{kind:'salaryPay',person:wage.person,stageWageIdV1:wage.id,amount:125}]);
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:500,salaryPaid:400,salaryOwed:100});
 await page.reload();await enter(page);
 expect(await read(page)).toEqual(after);
 await expect(row.locator('[data-stage-payment-id="other-wage"]')).toHaveCount(1);
});
test('A replacement crew must not distribute wages to the planned crew',async({page})=>{
 const plan={...work,wageRecipientMode:'brigade',wageRecipient:wage.person,brigadeName:'А',
  brigadeMembers:crew.members,brigadeSplitMode:'equal',brigadeShares:[]};
 const replacement={...other,members:['Другой монтажник']};
 const stage={...wage,brigadeId:other.id,person:'Бригада: Б',brigadeMembers:replacement.members};
 const row=await open(page,{journal:[plan,stage],crews:[crew,replacement]});
 await row.locator('[data-stage-payment-id]').click();
 await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Записать выплату'}).click();
 await expect(row.getByRole('button',{name:'Записать выплату'})).toBeHidden();
 const pay=(await read(page)).journal.at(-1);
 expect(pay).toMatchObject({kind:'salaryPay',person:stage.person,amount:200});
 expect(pay.brigadeAllocation.members.map(([name])=>name)).not.toContain(crew.members[0]);
});
test('A wage previously distributed to the planned crew stays settled after a switch',async({page})=>{
 const plan={...work,wageRecipientMode:'brigade',wageRecipient:wage.person,brigadeName:'А',
  brigadeMembers:crew.members,brigadeSplitMode:'equal',brigadeShares:[]};
 const replacement={...other,members:['Другой монтажник']};
 const stage={...wage,brigadeId:other.id,person:'Бригада: Б',brigadeMembers:replacement.members};
 const paid={...advance,stageWageIdV1:stage.id,person:stage.person,amount:200,
  brigadeAllocation:{unallocated:0,members:[[crew.members[0],20000]],advance:0}};
 const row=await open(page,{journal:[plan,stage,paid],crews:[crew,replacement]});
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:200,salaryPaid:200,salaryOwed:0});
 expect((await read(page)).journal.at(-1)).toMatchObject(paid);
});
test('Without crew replacement the explicit split is retained',async({page})=>{
 const plan={...work,wageRecipientMode:'brigade',wageRecipient:wage.person,brigadeName:'А',
  brigadeMembers:crew.members,brigadeSplitMode:'equal',brigadeShares:[]};
 const stage={...wage,brigadeMembers:crew.members};
 const row=await open(page,{journal:[plan,stage],crews:[crew]});
 await row.locator('[data-stage-payment-id]').click();
 await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Записать выплату'}).click();
 await expect(row.getByRole('button',{name:'Записать выплату'})).toBeHidden();
 const pay=(await read(page)).journal.at(-1);
 expect(pay).toMatchObject({kind:'salaryPay',person:stage.person,amount:200,brigadeAllocation:{members:[[crew.members[0],20000]]}});
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:200,salaryPaid:200,salaryOwed:0});
});

test('An orphan is shown once, never offered as a payable stage, and cannot close a settled order',async({page})=>{
 const sale={...work,orderId:order.id,done:true};
 const orphan={...wage,orderId:order.id,workId:undefined,name:'Старое название'};
 const income={kind:'payment',id:'income',orderId:order.id,date,amount:sale.amount,paid:true,done:true,account:'Наличные'};
 const settled={...advance,orderId:order.id,amount:200,brigadeAllocation:{unallocated:20000,members:[],advance:0}};
 const row=await open(page,{orders:[order],journal:[sale,orphan,income,settled]});
 const before=await read(page);
 const review=page.locator('#oc-progress [data-stage-review]');
 await expect(review).toHaveCount(1);
 await expect(review).toContainText('Старое название');
 await expect(review).toContainText('Начислено 200 ₽');
 await expect(review).toContainText('ID first-wage');
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.otFinancialSummary('root'))).toMatchObject({
  salaryAccrued:200,salaryPaid:200,salaryOwed:0,receivable:0,currentProfit:null,actualCost:null});
 await page.locator('#oc-status').tap();
 await expect(page.getByRole('button',{name:'Закрыть заказ · Заблокировано'})).toBeDisabled();
 await expect(page.locator('dialog[open]')).toContainText('этап без связи с работой');
 expect(await read(page)).toEqual(before);
});
test('Finance directs an unlinked wage to review without losing a valid linked payment',async({page})=>{
 const orphan={...wage,id:'legacy',workId:undefined,stageId:0,person:'Бригада: Б',brigadeId:other.id};
 await open(page,{journal:[work,wage,orphan],crews:[crew,other]});
 const before=await read(page);
 await page.locator('#oc-console [data-view=finance]').tap();
 const cash=page.locator('#oc-cash-panel');
 await expect(cash).toContainText('Без связи с работой: 1');
 await expect(cash.locator('[data-pay-stage]')).toHaveCount(1);
 await cash.locator('[data-pay-stage="first-wage"]').tap();
 await expect(page.locator('#oc-progress [data-stage-payment-id="first-wage"]')).toHaveAttribute('aria-expanded','true');
 expect(await read(page)).toEqual(before);
});
test('An ambiguous common payment does not identify a crew by a reused name',async({page})=>{
 const older={...wage,id:'previous',stageId:'earlier',brigadeId:'old-crew'};
 const row=await open(page,{journal:[work,wage,older,advance]});
 await expect(row).toContainText('Сверьте общую выплату одноимённым бригадам');
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
});

test('A partial frozen payment to members of the former crew requires review before paying again',async({page})=>{
 const plan={...work,wageRecipient:wage.person,brigadeMembers:crew.members,brigadeSplitMode:'equal'};
 const stage={...wage,brigadeId:other.id,person:'Бригада: Б',brigadeMembers:['Б1']};
 const paid={...advance,stageWageIdV1:stage.id,person:stage.person,amount:75.25,
  brigadeAllocation:{unallocated:0,members:[[crew.members[0],7525]],advance:0}};
 const row=await open(page,{journal:[plan,stage,paid],crews:[crew,other]});
 await expect(row).toContainText('Сверьте прежнее распределение');
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:200,salaryPaid:75.25,salaryOwed:124.75});
 expect((await read(page)).journal.at(-1)).toEqual(paid);
});

test('A fully paid but ambiguous legacy crew balance stays in review and cannot close after reload',async({page})=>{
 const sale={...work,orderId:order.id,qty:2,amount:2000,done:true};
 const first={...wage,orderId:order.id};
 const second={...first,id:'second-wage',stageId:'second',brigadeId:'old-crew'};
 const legacy={...advance,id:'legacy-general',orderId:order.id,amount:400};
 delete legacy.brigadeAllocation;
 const income={kind:'payment',id:'income',orderId:order.id,date,amount:sale.amount,
  paid:true,done:true,account:'Наличные'};
 const prompts=[];
 page.on('dialog',async d=>{prompts.push(d.message());await d.dismiss();});
 const journal=[sale,first,second,legacy,income];
 const row=await open(page,{orders:[order],journal,crews:[crew]});
 const before=await read(page);
 expect(before.journal).toEqual(journal);
 expect(prompts).toEqual([]);
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 await page.locator('#oc-console [data-view=finance]').tap();
 const cash=page.locator('#oc-cash-panel');
 await expect(cash).toContainText('Я должен · требуется сверка');
 await expect(cash).toContainText('Сверьте общую выплату одноимённым бригадам');
 await page.locator('#oc-status').tap();
 await expect(page.getByRole('button',{name:'Закрыть заказ · Заблокировано'})).toBeDisabled();
 await expect(page.locator('dialog[open]')).toContainText('Сверьте общую выплату одноимённым бригадам');
 await page.locator('dialog[open]').getByRole('button',{name:'Отмена',exact:true}).tap();
 await page.reload();await enter(page);
 expect(await read(page)).toEqual(before);
 expect(prompts).toEqual([]);
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
});

test('Two same-named crews with only exact stage payment links do not trigger common-payment review',async({page})=>{
 const older={...wage,id:'previous',stageId:'earlier',brigadeId:'old-crew'};
 const linked={...advance,stageWageIdV1:older.id,amount:200,
  brigadeAllocation:{unallocated:20000,members:[],advance:0}};
 const row=await open(page,{journal:[work,wage,older,linked]});
 await expect(row.getByText('Сверьте общую выплату одноимённым бригадам',{exact:false})).toHaveCount(0);
 await expect(row.locator('[data-stage-payment-id="previous"]')).toHaveCount(0);
 await expect(row.locator('[data-stage-payment-id="first-wage"]')).toHaveCount(1);
 await row.locator('[data-stage-payment-id="first-wage"]').tap();
 await expect(row.getByLabel('Сумма выплаты')).toHaveValue('200');
 await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
 page.once('dialog',d=>d.accept());
 await row.getByRole('button',{name:'Записать выплату'}).tap();
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({
  salaryAccrued:400,salaryPaid:400,salaryOwed:0
 });
});

test('An ambiguous restored general payment stays unchanged and blocks stage settlement',async({page})=>{
 const older={...wage,id:'previous',stageId:'earlier',brigadeId:'old-crew'};
 const journal=[work,wage,older,advance];
 await open(page,{journal:[work,wage]});
 const before=await read(page);
 const restored={...before,journal};
 const data={format:'otkos31-backup',version:3,wageTariffs:[],database:restored,
  directories:{brigadesV1:[crew]},cuttingLedger:{items:[]}};
 page.once('dialog',d=>d.accept());
 await Promise.all([page.waitForEvent('load'),page.locator('#ot-import-file').setInputFiles({
  name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
 })]);
 const row=await enter(page);
 expect(await read(page)).toEqual(restored);
 await expect(row).toContainText('Сверьте общую выплату одноимённым бригадам');
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
});

test('Exact payments isolate same-named crews with different historical member splits',async({page})=>{
 const plan={...work,wageRecipientMode:'brigade',wageRecipient:wage.person,brigadeId:crew.id,
  brigadeMembers:crew.members,brigadeSplitMode:'equal',brigadeShares:[]};
 const first={...wage,brigadeMembers:crew.members};
 const replacement={id:'old-crew',name:crew.name,members:['Другой учебный монтажник']};
 const second={...first,id:'second-wage',stageId:'second',brigadeId:replacement.id,
  brigadeMembers:replacement.members,brigadeSplitMode:'none'};
 const row=await open(page,{journal:[plan,first,second],crews:[crew]});
 const before=await read(page);
 const submit=async(id,value)=>{
  await row.locator('[data-stage-payment-id="'+id+'"]').tap();
  const amount=row.getByLabel('Сумма выплаты').filter({visible:true});
  await amount.fill(String(value));
  await row.getByLabel('Счёт выплаты').filter({visible:true}).selectOption({label:'Наличные'});
  page.once('dialog',d=>d.accept());
  await row.getByRole('button',{name:'Записать выплату'}).filter({visible:true}).tap();
  await expect(row.getByRole('button',{name:'Записать выплату'})).toBeHidden();
 };
 await submit(first.id,100);
 let snapshot=await read(page);
 expect(snapshot.journal.at(-1)).toMatchObject({stageWageIdV1:first.id,amount:100,
  brigadeAllocation:{unallocated:0,members:[[crew.members[0],10000]],advance:0}});
 await submit(second.id,200);
 snapshot=await read(page);
 expect(snapshot.journal.at(-1)).toMatchObject({stageWageIdV1:second.id,amount:200,
  brigadeAllocation:{unallocated:20000,members:[],advance:0}});
 await expect(row.locator('[data-stage-payment-id="'+second.id+'"]')).toHaveCount(0);
 await submit(first.id,100);
 snapshot=await read(page);
 expect(snapshot.journal.slice(0,before.journal.length)).toEqual(before.journal);
 expect(snapshot.journal.at(-1).brigadeAllocation).toEqual({unallocated:0,members:[[crew.members[0],10000]],advance:0});
 expect(await page.evaluate(()=>window.otFinancialSummary('child'))).toMatchObject({salaryAccrued:400,salaryPaid:400,salaryOwed:0});
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 await page.reload();await enter(page);
 expect(await read(page)).toEqual(snapshot);
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
});

test('A legacy frozen linked payment with a wrong same-name crew allocation is preserved for review',async({page})=>{
 const plan={...work,wageRecipientMode:'brigade',wageRecipient:wage.person,brigadeId:crew.id,
  brigadeMembers:crew.members,brigadeSplitMode:'equal',brigadeShares:[]};
 const first={...wage,brigadeMembers:crew.members};
 const second={...first,id:'second-wage',stageId:'second',brigadeId:'old-crew',
  brigadeMembers:['Другой учебный монтажник'],brigadeSplitMode:'none'};
 const old={...advance,stageWageIdV1:first.id,amount:100,
  brigadeAllocation:{unallocated:10000,members:[],advance:0}};
 const journal=[plan,first,second,old];
 const row=await open(page,{journal});
 const before=await read(page);
 await expect(row).toContainText('распределение связанных выплат');
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 expect(before.journal).toEqual(journal);
 await page.locator('#oc-console [data-view=finance]').tap();
 await expect(page.locator('#oc-cash-panel')).toContainText('Я должен · требуется сверка');
 await page.reload();await enter(page);
 expect(await read(page)).toEqual(before);
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
});

test('P0 overview and both card sections show the same scoped historical review without allocating payments',async({page})=>{
 const older={...wage,id:'old-wage',stageId:'earlier',brigadeId:'old-crew'};
 const legacy={...advance,id:'legacy-review',amount:400};
 delete legacy.brigadeAllocation;
 const orphan={...wage,id:'orphan-review',workId:undefined,stageId:0,person:'Бригада: Б',brigadeId:other.id};
 const outside={...order,id:'outside',name:'Другой заказ'};
 const externalWork={...work,id:'outside-work',orderId:outside.id};
 const externalWage={...wage,id:'outside-wage',stageId:'outside-stage',workId:externalWork.id,orderId:outside.id};
 const externalPay={...advance,id:'outside-pay',orderId:outside.id,stageWageIdV1:externalWage.id};
 delete externalPay.brigadeAllocation;
 const journal=[work,wage,older,legacy,orphan,externalWork,externalWage,externalPay];
 const row=await open(page,{orders:[order,child,outside],journal,crews:[crew,other]});
 const before=await read(page);
 expect(before.journal).toEqual(journal);
 const progress=page.locator('#oc-progress');
 const review=panel=>panel.locator('[data-crew-payment-review]');
 const assertEvidence=async(panel)=>{
  const box=review(panel);
  const entry=box.locator('[data-review-entry]');
  await expect(entry).toHaveCount(1);
  await expect(entry).toHaveAttribute('data-review-entry',legacy.id);
  await expect(entry).toContainText('Второй этаж');
  await expect(entry).toContainText('Выплачено 400 ₽');
  await expect(entry).toContainText('Счёт Наличные');
  await expect(entry).toContainText('Без связи с этапом');
  await expect(entry).toContainText('ID legacy-review');
  await expect(box).not.toContainText('outside-pay');
  return entry.textContent();
 };
 await review(progress).locator('summary').tap();
 const evidence=await assertEvidence(progress);
 await expect(progress.locator('[data-stage-review] [data-review-entry]')).toHaveAttribute('data-review-entry',orphan.id);
 await expect(row.locator('[data-stage-payment-id]')).toHaveCount(0);
 await page.locator('#oc-console [data-view=overview]').tap();
 const debt=page.locator('#oc-summary [data-oc-fin=obligations]');
 await expect(debt.locator('b')).toHaveText('—');
 await expect(debt).toContainText('Требуется сверка');
 await debt.tap();
 const cash=page.locator('#oc-cash-panel');
 await expect(cash).toBeVisible();
 await expect(cash).toContainText('Я должен · требуется сверка');
 await expect(review(cash)).toHaveAttribute('open','');
 expect(await assertEvidence(cash)).toBe(evidence);
 const missing=cash.locator('[data-stage-review]');
 await missing.locator('summary').tap();
 await expect(missing.locator('[data-review-entry]')).toHaveAttribute('data-review-entry',orphan.id);
 await expect(missing).toContainText('Начислено 200 ₽');
 await expect(cash.locator('[data-pay-stage]')).toHaveCount(0);
 expect(await cash.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await read(page)).toEqual(before);
 await page.reload();
 await page.locator('#oc-console [data-view=overview]').tap();
 await expect(debt.locator('b')).toHaveText('—');
 await debt.tap();
 expect(await assertEvidence(cash)).toBe(evidence);
 expect(await read(page)).toEqual(before);
});

test('P0 debt remains an all-time balance while journal dates and project scope change',async({page})=>{
 const payment={...advance,id:'later-pay',date:'2026-02-02',stageWageIdV1:wage.id};
 delete payment.brigadeAllocation;
 const journal=[work,wage,payment];
 await open(page,{orders:[order,child],journal});
 const before=await read(page);
 await page.locator('#oc-console [data-view=overview]').tap();
 const card=page.locator('#ot-order-card'),ledger=page.locator('#az-app');
 const debt=card.locator('[data-oc-fin=obligations] b');
 await expect(debt).toHaveText('124,75 ₽');
 await card.locator('#oc-back').tap();
 const list=page.locator('#orders-screen');
 const metric=list.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Я должен'}).locator('strong');
 const datebar=list.locator('[data-ot-datebar]');
 await datebar.locator('[data-date-open]').tap();
 await datebar.locator('[data-date-mode=custom]').tap();
 await datebar.locator('[data-date-start]').fill(date);
 await datebar.locator('[data-date-end]').fill(date);
 await datebar.locator('[data-date-apply]').tap();
 await expect(metric).toHaveText('124,75 ₽');
 await list.locator('[data-orders-finance=root]').tap();
 await ledger.getByRole('button',{name:'С подпроектами',exact:true}).tap();
 const stat=ledger.locator('#az-stats .az-stat').filter({hasText:'Я должен'});
 await expect(stat).toContainText('за всё время');
 await expect(stat.locator('strong')).toHaveText('124,75 ₽');
 await ledger.locator('[data-mode=list]').tap();
 await expect(ledger.locator('#az-content')).not.toContainText('02.02.2026');
 await ledger.getByRole('button',{name:'Только проект',exact:true}).tap();
 await expect(stat.locator('strong')).toHaveText('0 ₽');
 await ledger.locator('#az-back').tap();
 await list.locator('[data-orders-open=root]').tap();
 await expect(debt).toHaveText('124,75 ₽');
 await debt.tap();
 await expect(ledger.locator('#az-stats strong')).toHaveText('124,75 ₽');
 await expect(ledger.locator('[data-ot-datebar]')).toBeHidden();
 await ledger.locator('[data-mode=list]').tap();
 await expect(ledger.locator('#az-content')).toContainText('02.02.2026');
 await expect(ledger.locator('#az-content')).toContainText('75,25 ₽');
 await ledger.getByRole('button',{name:'Все транзакции ›'}).tap();
 await expect(ledger.locator('[data-ot-datebar]')).toBeVisible();
 await expect(ledger.locator('#az-content')).not.toContainText('02.02.2026');
 expect(await read(page)).toEqual(before);
});

test('P0 ambiguous historical wages stay under review in filtered register, ledger and company finance',async({page})=>{
 const older={...wage,id:'old-wage',stageId:'earlier',brigadeId:'old-crew',date:'2026-01-02'};
 const legacy={...advance,id:'legacy-review',amount:400,date:'2026-02-02'};
 delete legacy.brigadeAllocation;
 const outside={...order,id:'outside',name:'Независимый заказ',status:'В работе'};
 const externalWork={...work,id:'outside-work',orderId:outside.id};
 const externalWage={...wage,id:'outside-wage',stageId:'outside-stage',workId:externalWork.id,orderId:outside.id};
 const journal=[work,wage,older,legacy,externalWork,externalWage];
 await open(page,{orders:[order,child,outside],journal,crews:[crew,other]});
 const before=await read(page),card=page.locator('#ot-order-card');
 await card.locator('#oc-back').tap();
 const list=page.locator('#orders-screen'),ledger=page.locator('#az-app');
 const metric=list.locator('#ot-v62-summary .ot-v62-box').filter({hasText:'Я должен'});
 await expect(metric.locator('strong')).toHaveText('—');
 await expect(metric).toContainText('Требуется сверка');
 const search=list.locator('#ot-orders-query');
 await search.fill('Независимый заказ');
 await expect(metric.locator('strong')).toHaveText('200 ₽');
 await search.fill('Второй этаж');
 await expect(metric.locator('strong')).toHaveText('—');
 const datebar=list.locator('[data-ot-datebar]');
 await datebar.locator('[data-date-open]').tap();
 await datebar.locator('[data-date-mode=custom]').tap();
 await datebar.locator('[data-date-start]').fill(date);
 await datebar.locator('[data-date-end]').fill(date);
 await datebar.locator('[data-date-apply]').tap();
 await expect(metric.locator('strong')).toHaveText('—');
 await list.locator('[data-orders-finance=child]').tap();
 const stat=ledger.locator('#az-stats .az-stat').filter({hasText:'Я должен'});
 await expect(stat.locator('strong')).toHaveText('—');
 const review=ledger.locator('#az-content [data-crew-payment-review]');
 await review.locator('summary').tap();
 await expect(review.locator('[data-review-entry]')).toHaveCount(1);
 await expect(review.locator('[data-review-entry]')).toHaveAttribute('data-review-entry',legacy.id);
 await expect(review).toContainText('400 ₽');
 await expect(review).not.toContainText('outside-wage');
 await ledger.locator('[data-mode=list]').tap();
 await expect(ledger.locator('.az-tx')).toHaveCount(2);
 await expect(ledger.locator('#az-content [data-crew-payment-review]')).toHaveCount(1);
 await ledger.locator('#az-back').tap();
 await page.locator('#ot-module-nav [data-module=finance]').tap();
 const module=page.locator('#ot-module-page');
 await expect(module.locator('[data-module-metric=obligations] dd')).toContainText('—');
 await expect(module.locator('[data-module-metric=obligations] dd')).toContainText('Требуется сверка');
 await expect(module.locator('[data-crew-payment-review] [data-review-entry]')).toHaveAttribute('data-review-entry',legacy.id);
 expect(await module.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await read(page)).toEqual(before);
 await page.reload();
 expect(await read(page)).toEqual(before);
});
