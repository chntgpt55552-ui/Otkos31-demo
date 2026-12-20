const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
for(const [mode,reading] of [['period','3,5'],['cumulative','5,5']]){
 test('R06 part-paying a stage once keeps the '+mode+' draft separate from posted work',async({page})=>{
  const db=structuredClone(fixture);
  db.journal=[{id:'one',orderId:'calc-ui-r04',kind:'accrual',name:'Подготовка',qty:50,
   price:200,unit:'п/м',amount:10000,date:'2026-01-02',done:false,wageRateOverride:100}];
  await page.addInitScript(data=>{
   const key='otkos31_orders_alzex_one_journal_v1';
   if(localStorage.getItem(key))return;
   localStorage.setItem(key,JSON.stringify(data));
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[{id:'crew',name:'А',members:['Монтажник']}]}));
  },db);
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="calc-ui-r04"]').tap();
  const card=page.locator('#ot-order-card'),row=card.locator('[data-work-id=one]');
  const open=async()=>{if(!await row.locator('[data-progress-fact]').isVisible())await row.locator('.r06-work-row').tap();};
  const post=async()=>{
   await row.getByRole('button',{name:'Отметить этап'}).tap();
   const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
   await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
   page.once('dialog',d=>d.accept());
   await form.getByRole('button',{name:'Подтвердить и начислить'}).evaluate(b=>{b.click();b.click();});
   await expect(form).toHaveCount(0);
  };
  await card.locator('[data-r06-go=progress]').tap();
  const input=row.locator('[data-progress-fact]');
  await open();await input.fill('2');await post();
  await open();
  if(mode==='cumulative')await card.locator('.r04-fact-mode button:last-child').tap();
  await input.fill(reading);
  const before=await read(page);
  await row.locator('details > summary').first().tap();
  await row.getByRole('button',{name:'Отметить выплату'}).tap();
  const amount=row.getByLabel('Сумма выплаты');
  await row.getByLabel('Счёт выплаты').selectOption({label:'Наличные'});
  const pay=row.getByRole('button',{name:'Записать выплату'});
  await amount.fill('10.555');
  await pay.tap();
  await expect(row.getByRole('alert')).toContainText('копейк');
  expect(await read(page)).toEqual(before);
  await amount.fill('');
  await amount.pressSequentially(mode==='period'?'10,5':'10.5');
  page.once('dialog',d=>d.accept());
  await pay.evaluate(b=>{b.click();b.click();});
  await expect(pay).toBeHidden();
  const after=await read(page);
  expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
  expect(after.journal.slice(before.journal.length)).toEqual([expect.objectContaining({kind:'salaryPay',amount:10.5})]);
  await expect(input).toHaveValue(reading);
  await expect(card.locator('.r04-fact-mode button:last-child')).toHaveAttribute('aria-pressed',String(mode==='cumulative'));
  await expect(input).toBeVisible();
  await expect(row.locator('.r04-facts output')).toContainText('Останется 44,5');
  await post();
  await expect(input).toHaveValue('');
  await expect(card.locator('#r06-left')).toHaveText('44,5 п.м.');
  expect((await read(page)).journal.filter(t=>t.workId==='one').map(t=>[t.kind,t.qty,t.amount])).toEqual([['salaryPlan',2,200],['salaryPlan',3.5,350]]);
  expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 });
}
