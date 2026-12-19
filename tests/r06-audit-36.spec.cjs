'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Europe/Moscow'});
const id='calc-ui-r04',date='2026-01-03',location='Основной склад';
const material={name:'Пена',id:'foam',unit:'бал.'};
const props={name:material.name,materialId:material.id,unit:material.unit,materialBaseUnit:material.unit,materialFactor:1,location};
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
function sample(){
 const data=structuredClone(fixture);
 data.orders[0].address='Адрес А';
 data.orders.push({id:'s',name:'Объект Б',status:'Закрыто',parent:null,date});
 data.schemaVersion=11;
 data.journal=[
  {...props,id:'receipt',kind:'purchase',orderId:null,qty:2,price:100,amount:200,done:false,paid:false,
   stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик',date},
  {...props,id:'used',kind:'stockOut',orderId:'s',done:true,paid:false,qty:1,price:80,amount:80,date:'2026-01-04'},
  {id:'work',orderId:'s',kind:'accrual',name:'Монтаж',qty:10,price:1000,unit:'п/м',amount:10000,date,done:true},
  {id:'cash',orderId:'s',kind:'payment',name:'Оплата',amount:10000,date,account:'Наличные',paid:true,done:true},
  {id:'plan',orderId:id,kind:'accrual',name:'Подготовка',qty:50,price:200,unit:'п/м',amount:10000,date,done:false,wageRateOverride:100}
 ];
 return data;
}
const directories={materialsV1:[material],brigadesV1:[{id:'crew',name:'А',members:['Монтажник']}]};
async function start(p,db){
 await p.addInitScript(({db,directories})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(directories));
 },{db,directories});
 await p.goto('http://127.0.0.1:8080/');
 await p.locator('[data-orders-open="calc-ui-r04"]').tap();
}
for(const action of ['address','payment'])test(action+' preserves unposted metres and the other closed order’s historical issue',async({page:p})=>{
 await start(p,sample());
 const before=await read(p);
 const tap=s=>p.locator(s).first().tap();
 await tap('[data-r06-go=progress]');await tap('.r06-work-row');
 const field=p.locator('[data-progress-fact]').first();
 await field.fill('3');
 if(action==='address'){
  await tap('#oc-tab-overview');await tap('#r06-pass>summary');await tap('#oc-management>summary');
  await tap('[data-oc-route="passport:object"]');
  p.once('dialog',d=>d.accept('Адрес А'));
  await tap('[data-pass-field=address]');
 }else{
  await p.getByRole('tab',{name:'Финансы',exact:true}).tap();await tap('#r06-money-tools');
  await p.getByRole('button',{name:'Внести оплату',exact:true}).tap();
  await tap('#az-use-balance');await tap('#az-status-toggle');await tap('#az-save');
  await expect(p.locator('#az-modal')).toBeHidden();
 }
 await p.getByRole('tab',{name:'Ход работ',exact:true}).tap();
 if(!await field.isVisible())await tap('.r06-work-row');
 await expect.soft(field).toHaveValue('3',{timeout:1500});
 const after=await read(p);
 expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
 expect(after.journal.slice(before.journal.length)).toEqual(action==='address'?[]:[expect.objectContaining({amount:10000,kind:'payment',orderId:id})]);
 await p.reload();expect((await read(p)).journal).toEqual(after.journal);
 if(action==='address'){
  const migrate=()=>p.evaluate(()=>window.otMigrateHistoricalCosts());
  expect((await migrate()).recovered).toEqual(['used']);
  await p.reload();expect((await read(p)).journal[1]).toMatchObject({amount:100,stockCost:100});
  expect((await migrate()).recovered).toEqual([]);
 }
});

test('Import rejects inconsistent totals or debt before confirmation and keeps the original database',async({page:p})=>{
 await start(p,fixture);await p.locator('#oc-back').tap();
 const before=await read(p),db=sample();
 Object.assign(db.journal[1],{stockCost:100,price:100,amount:100});
 db.journal.push({id:'wage',kind:'salaryPlan',name:'Монтаж',person:'Монтажник',orderId:'s',qty:10,price:150,amount:1500,date,done:true,paid:false},
  {id:'salary',kind:'salaryPay',orderId:'s',person:'Монтажник',amount:1500,date,done:true,paid:true,account:'Наличные'});
 let prompts=0;p.on('dialog',d=>{prompts++;return d.dismiss()});
 if(!await p.locator('#ot-backup-panel').isVisible())await p.locator('#ot-backup-button').tap();
 const upload=async database=>{
  const msg=p.locator('#ot-backup-message');
  await msg.evaluate(el=>el.textContent='');
  const copy={format:'otkos31-backup',version:3,wageTariffs:[],database,directories,cuttingLedger:{items:[]}};
  await p.locator('#ot-import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  await expect(msg).not.toBeEmpty();
  return msg.innerText();
 };
 expect(await upload(db)).toMatch(/отменено/);
 const split=structuredClone(db);
 split.orders.find(o=>o.id==='s').parent=id;
 split.journal[3].amount=4000;
 expect(await upload(split)).toMatch(/отменено/); // Only the open parent owes a balance.
 for(const change of [
  j=>j[2].amount=100000,j=>j[2].amount=-10000,j=>j[1].amount=1,j=>j[6].amount=-1000,
  j=>j[3].amount=4000,j=>j.pop()
 ]){
  const copy=structuredClone(db);change(copy.journal);
  expect.soft(await upload(copy)).toContain('Импорт остановлен');
  expect(await read(p)).toEqual(before);
 }
 expect(prompts).toBe(2);await p.reload();expect(await read(p)).toEqual(before);
});

test('Full quote editor cannot save or approve a price below a fixed advance',async({page:p})=>{
 const data=structuredClone(fixture);
 data.orders[0].quoteDraftsV1.customerPaymentTermsV1='Срок — 3 дня.\r\nПредоплата по КП — 2000 ₽.';
 await start(p,data);
 const before=await read(p);
 await p.locator('[data-r06-go=calculator]').first().tap();await p.locator('[data-r06-section=quote]').first().tap();
 await p.locator('[data-quote-actions]>summary').first().tap();
 await p.getByRole('button',{name:'Состав, условия и версии КП',exact:true}).first().tap();
 const d=p.locator('dialog[open]').last();
 await d.locator('summary:visible').filter({hasText:'Белые откосы'}).first().tap();
 const price=d.getByLabel('Цена, ₽',{exact:true}).first();
 const button=name=>d.getByRole('button',{name,exact:true}).first();
 await price.fill('40');
 for(const name of ['Зафиксировать версию КП','Сохранить черновик']){
  await button(name).tap();
  await expect(d).toContainText('Предоплата больше суммы КП',{timeout:1800});
  await expect(button('Подтвердить новую версию КП')).toHaveCount(0);
  expect(await read(p)).toEqual(before);
 }
 await price.fill('100');await button('Зафиксировать версию КП').tap();
 await button('Подтвердить новую версию КП').tap();
 const saved=await read(p);expect(saved.orders[0].quoteVersionsV1.at(-1)).toMatchObject({version:5,total:2525});
 expect(saved.journal).toEqual(before.journal);
});
