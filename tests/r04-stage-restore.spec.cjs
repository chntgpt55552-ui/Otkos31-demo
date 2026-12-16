const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:680},isMobile:true,hasTouch:true});
const url='http://127.0.0.1:8080/',date='2026-03-01';
const key='otkos31_orders_alzex_one_journal_v1';
const order={id:'o',name:'Учебный проект',date,status:'В работе',parent:null};
const crews=[{id:'a',name:'А',members:['А1','А2']},{id:'b',name:'Б',members:['Б1']}];
const work={id:'w',orderId:'o',kind:'accrual',name:'Откосы',amount:2500,price:1000,qty:2.5,unit:'п/м',
 done:false,date,wageRecipient:'Бригада: А',brigadeName:'А',brigadeMembers:crews[0].members,brigadeSplitMode:'equal'};
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page){
 await page.addInitScript(({key,order,work,crews})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({orders:[order],journal:[work],schemaVersion:6,devProjectsV1:true}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:crews}));
 },{key,order,work,crews});
 await page.goto(url);
}
const post=(page,id)=>page.evaluate(({work,date,id})=>{
 const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:'b',qty:1.5}],brigadeIds:['b']});
 try{
  window.otCommitBrigadeStage({plan,work,event:{id,workId:work.id,brigadeId:'b',qty:1.5,date},rate:300.11,
   payment:{account:window.otAccountRegistry.options()[0].id,amount:150}});
  return true;
 }catch{return false;}
},{id,work,date});
const upload=(page,data)=>page.locator('#ot-import-file').setInputFiles({
 name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
});
async function backup(page){
 await start(page);expect(await post(page,'s')).toBe(true);
 const database=await read(page);
 expect(database.schemaVersion).toBe(11);
 expect(database.journal[1]).toMatchObject({brigadeSplitMode:'none',amount:450.17});
 expect(database.journal[2].brigadeAllocation).toEqual({unallocated:15000,members:[],advance:0});
 await page.locator('#ot-backup-button').click();
 return {format:'otkos31-backup',version:3,wageTariffs:[],database,directories:{brigadesV1:crews},cuttingLedger:{items:[]}};
}

test('Invalid stage IDs cannot create an unrestorable wage or its payment',async({page})=>{
 await start(page);
 const before=await read(page);
 for(const id of [true,[],['s'],{},' ']){
  expect(await post(page,id)).toBe(false);
  expect(await read(page)).toEqual(before);
 }
 expect(await post(page,'s')).toBe(true);
});

for(const mode of ['member','amount']){
 test('Schema 11 rejects a damaged replacement crew '+mode+' before restoring',async({page})=>{
  const data=await backup(page),before=await read(page);
  const [,wage,pay]=data.database.journal;
  if(mode==='member')pay.brigadeAllocation={unallocated:0,members:[['А1',15000]],advance:0};
  else wage.amount=650.17;
  const prompts=[];page.on('dialog',d=>{prompts.push(d.message());return d.dismiss()});
  await upload(page,data);
  await expect(page.locator('#ot-backup-message')).toContainText('Импорт остановлен');
  expect(prompts).toEqual([]);
  expect(await read(page)).toEqual(before);
  await page.reload();expect(await read(page)).toEqual(before);
 });
}

test('Valid schema 11 restores matching stage IDs in separate orders and reconciles production',async({page})=>{
 const data=await backup(page),db=data.database;
 db.orders.push({...order,id:'child',parent:order.id});
 const child={...work,id:'child-work',orderId:'child'};
 db.journal.push(child,{...db.journal[1],id:'child-wage',orderId:'child',workId:child.id});
 page.once('dialog',d=>d.accept());
 await Promise.all([page.waitForEvent('load'),upload(page,data)]);
 expect(await read(page)).toEqual(db);
 const {production,summary}=await page.evaluate(()=>window.otJointAnalytics('o'));
 expect(summary).toMatchObject({performed:3000,salaryAccrued:900.34,salaryPaid:150,salaryOwed:750.34,currentProfit:2099.66});
 expect(production).toMatchObject({coverage:true,days:1,brigades:[{id:'b',stages:2,units:[{qty:3}]}]});
});

test('Schema 11 retains a valid mixed general payment and member split for the same recipient',async({page})=>{
 const data=await backup(page),db=data.database;
 const [sale,wage,payment]=db.journal;
 const other={...sale,id:'second',name:'Откосы 2',wageRecipient:wage.person,brigadeName:crews[1].name,
  brigadeMembers:crews[1].members,qty:1,amount:1000,done:true};
 const member={...wage,id:'member',stageId:'earlier',workId:other.id,name:other.name,qty:1,price:300,amount:300};
 delete member.brigadeSplitMode;
 const advance={id:'advance',kind:'salaryPay',orderId:order.id,date,account:payment.account,
  paid:true,done:true,person:wage.person,amount:400,brigadeAllocation:{members:[],unallocated:0,advance:40000}};
 // Frozen payment first uses the remaining general debt, then the member balance.
 payment.brigadeAllocation={unallocated:5017,members:[['Б1',9983]],advance:0};
 db.journal=[sale,other,advance,member,wage,payment];
 page.once('dialog',d=>d.accept());
 await Promise.all([page.waitForEvent('load'),upload(page,data)]);
 expect(await read(page)).toEqual(db);
 expect(await page.evaluate(()=>window.otFinancialSummary('o'))).toMatchObject({
  salaryAccrued:750.17,salaryPaid:550,salaryOwed:200.17
 });
});
