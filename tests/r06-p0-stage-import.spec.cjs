'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:360,height:800},timezoneId:'Europe/Moscow',locale:'ru-RU',hasTouch:true,isMobile:true});
const orderId='calc-ui-r04',date='2026-01-02';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function start(page){
 const db=structuredClone(fixture);
 db.journal=[{id:'one',orderId,kind:'accrual',name:'Откосы',qty:50,price:200,unit:'п/м',amount:10000,date,done:false}];
 await page.addInitScript(data=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(data));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[{id:'crew',name:'А',members:['Монтажник']}]}));
 },db);
 await page.goto('http://127.0.0.1:8080/');
}
test('P0 decimal comma and dot give the same stage, reject malformed volume before posting',async({page})=>{
 await start(page);const before=await read(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 await page.locator('[data-r06-go=progress]').tap();
 await page.locator('.r06-work-row').first().tap();
 const field=page.locator('[data-progress-fact]').first();
 for(const input of ['2.5','2,5']){
  await field.fill('');await field.pressSequentially(input);
  await page.locator('[data-stage-entry=volume]').first().tap();
  const form=page.locator('dialog.ot-stage');
  const volume=form.getByLabel('Объём работ за этап');
  await expect(volume).toHaveValue('2.5');
  if(input==='2.5'){await form.getByRole('button',{name:'Закрыть',exact:true}).tap();continue;}
  await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
  await form.getByLabel('Тариф этапа').fill('100');
  await expect(form.locator('[data-stage-money]')).toContainText(/250\s*₽/);
  await volume.fill('2,5.1');
  await expect(form.locator('[data-stage-money]')).toContainText('Начисление: —');
  page.on('dialog',d=>d.accept());
  await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
  expect(await read(page)).toEqual(before);
  await volume.fill('2,5');
  await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
  await expect(form).toHaveCount(0);
 }
 await page.reload();
 const wages=(await read(page)).journal.filter(t=>t.stageId!=null&&t.kind==='salaryPlan');
 expect(wages).toHaveLength(1);
 expect(wages[0]).toMatchObject({qty:2.5,price:100,amount:250});
});
test('P0 new payment uses the same local instant on a Moscow month boundary',async({page})=>{
 await page.clock.setFixedTime(new Date('2027-01-31T21:15:00Z'));await start(page);
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 await page.getByRole('tab',{name:'Финансы',exact:true}).tap();
 const tools=page.locator('#r06-money-tools');
 if(await tools.getAttribute('aria-expanded')==='false')await tools.tap();
 await page.getByRole('button',{name:/Внести оплату/}).tap();
 const modal=page.locator('#az-modal');
 await modal.locator('#az-amount').fill('4000');
 await modal.getByRole('button',{name:'Получено',exact:true}).tap();
 await modal.locator('#az-save').tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 const payments=async()=> (await read(page)).journal.filter(t=>t.kind==='payment');
 const saved=await payments();
 expect(saved).toHaveLength(1);
 expect(saved[0]).toMatchObject({date:'2027-02-01',time:'00:15',amount:4000});
 await page.reload();
 expect(await payments()).toEqual(saved);
});
test('P0 damaged wage, ordinary payment or calendar date stops restore before confirmation',async({page})=>{
 await start(page);
 const before=await read(page);
 const db=structuredClone(before);
 db.journal.push({id:'wage',stageId:'s',orderId,workId:'one',kind:'salaryPlan',name:'Откосы',person:'Монтажник',
  date,qty:5,price:300,amount:1500,unit:'п/м',done:true,paid:false},
  {id:'advance',kind:'payment',orderId,name:'Аванс',date,qty:1,price:4000,amount:4000,account:'Наличные',paid:true,done:true});
 const panel=page.locator('#ot-backup-panel');
 if(!await panel.isVisible())await page.locator('#ot-backup-button').tap();
 let previews=0;page.on('dialog',d=>{previews++;return d.dismiss()});
 const upload=async database=>{
  const copy={format:'otkos31-backup',version:3,wageTariffs:[],database,directories:{},cuttingLedger:{items:[]}};
  const msg=page.locator('#ot-backup-message');
  await msg.evaluate(el=>el.textContent='');
  await page.locator('#ot-import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  await expect(msg).not.toBeEmpty();
  return msg.innerText();
 };
 const legacy=structuredClone(db);
 Object.assign(legacy.journal[1],{qty:'4.43',price:250.50,amount:1109.71});
 delete legacy.journal[2].price;delete legacy.journal[2].date;
 expect(await upload(legacy)).toMatch(/отменено/);
 expect(await upload(db)).toMatch(/отменено/);expect(previews).toBe(2);
 for(const [index,patch] of [[1,{amount:2000}],[2,{amount:-1}],[2,{date:'2026-02-31'}]]){
  const copy=structuredClone(db);Object.assign(copy.journal[index],patch);
  expect(await upload(copy)).toContain('Импорт остановлен');
  expect(previews).toBe(2);expect(await read(page)).toEqual(before);
 }
 await page.reload();expect(await read(page)).toEqual(before);
});
