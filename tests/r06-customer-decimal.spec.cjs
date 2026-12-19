const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
for(const [input,expected] of [['10,5',10.5],['10.50',10.5],['2,5 × 4,2',10.5]]){
 test('R06 customer payment records the typed amount '+input+' exactly once',async({page})=>{
  const db=structuredClone(fixture);
  db.journal=[{id:'one',orderId:'calc-ui-r04',kind:'accrual',name:'Подготовка',qty:50,
   price:200,unit:'п/м',amount:10000,date:'2026-01-02',done:false,wageRateOverride:100}];
  await page.addInitScript(data=>{
   const key='otkos31_orders_alzex_one_journal_v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
  },db);
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="calc-ui-r04"]').tap();
  const tap=selector=>page.locator(selector).first().tap();
  const before=await read(page);
  await page.getByRole('tab',{name:'Финансы',exact:true}).tap();await tap('#r06-money-tools');
  await page.getByRole('button',{name:'Внести оплату',exact:true}).tap();
  const field=page.locator('#az-amount');
  if(input.includes('×')){
   await tap('#az-payment-more summary');await tap('#az-toggle-quantity');
   for(const [id,value] of [['az-qty','2,5'],['az-price','4,2']]){
    const control=page.locator('#'+id);await control.fill('');await control.pressSequentially(value);
   }
   await expect(field).toHaveValue('10.5');
  }else{
   await field.fill('10,5.1');await tap('#az-save');
   await expect(page.locator('#az-error')).toContainText('Проверьте');
   expect(await read(page)).toEqual(before);
   await field.fill('');await field.pressSequentially(input);
   if(input.includes(',')){
    await tap('#az-payment-operations summary');await tap('#az-modal [data-txtype=expense]');
    await expect(field).toHaveValue(input);
    await tap('#az-modal [data-txtype=income]');
    await expect(field).toHaveValue(input);
   }
  }
  await page.getByRole('button',{name:'Получено',exact:true}).tap();await tap('#az-save');
  await expect(page.locator('#az-modal')).toBeHidden();
  const after=await read(page);
  expect(after.journal.slice(0,before.journal.length)).toEqual(before.journal);
  expect(after.journal.slice(before.journal.length)).toEqual([expect.objectContaining({kind:'payment',done:true,paid:true,amount:expected,qty:input.includes('×')?2.5:1,price:input.includes('×')?4.2:expected})]);
  await page.reload();expect((await read(page)).journal).toEqual(after.journal);
 });
}
