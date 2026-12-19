const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function start(page){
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
 return page.locator('#ot-order-card');
}
async function priceField(card){
 await card.locator('[data-r06-go=calculator]').tap();
 await card.locator('[data-r06-section=quote]').tap();
 await card.locator('.r06-sale-disclosure>summary:visible').first().tap();
 return card.locator('[data-cc-field=quote-0-3]');
}
async function note(card,value){
 await card.locator('#oc-tab-overview').tap();
 if(!await card.locator('#oc-order-note').isVisible())await card.locator('#r06-pass>summary').tap();
 await card.locator('#oc-order-note').fill(value);
 await card.locator('#oc-note-save').tap();
 await expect(card.locator('#oc-note-message')).toHaveText('Примечание сохранено');
}
test('R06 note and quote redraw keep the same unposted volume exactly once',async({page})=>{
 const card=await start(page),before=await read(page);
 const open=()=>card.locator('[data-r06-go=progress]').tap();
 const input=card.locator('[data-progress-fact]');
 await open();
 await expect(card.locator('#r06-back')).toBeHidden();
 await expect(card.locator('#r06-heading')).toBeHidden();
 await expect(card.locator('#r06-done')).toHaveText('0 / 50 п.м.');
 await expect(card.locator('.r06-work-row>b')).toBeHidden();
 await card.locator('.r06-work-row').tap();
 await input.fill('3');
 await note(card,'Без изменения этапа');
 await open();
 await expect(input).toHaveValue('3');
 await expect(input).toBeVisible();
 await expect(card.locator('.r04-facts output')).toContainText('Останется 47');
 await card.locator('#oc-tab-overview').tap();
 await (await priceField(card)).fill('120');
 await card.locator('button.r06-save').tap();
 await card.locator('#oc-tab-overview').tap();
 await open();
 await expect(input).toHaveValue('3');
 await expect(input).toBeVisible();
 const saved=await read(page);
 expect(saved.orders[0].quoteDraftsV1.simple[0][3]).toBe(120);
 expect(saved.orders[0].comment).toBe('Без изменения этапа');
 expect(saved.journal).toEqual(before.journal);
 await card.getByRole('button',{name:'Отметить этап'}).tap();
 const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 await expect(card.locator('#r06-left')).toHaveText('47 п.м.');
 await note(card,'Этап проведён');
 await open();
 await expect(input).toHaveValue('');
 const after=await read(page);
 expect(after.journal.filter(t=>t.workId==='one'&&t.qty===3)).toHaveLength(1);
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});
test('R06 cancelling a quote preserves cumulative decimal input and validation',async({page})=>{
 const card=await start(page),before=await read(page);
 const input=card.locator('[data-progress-fact]');
 await card.locator('[data-r06-go=progress]').tap();
 await card.locator('.r06-work-row').tap();
 await card.locator('.r04-fact-mode button:last-child').tap();
 await input.fill('3,5');
 await card.locator('#oc-tab-overview').tap();
 await (await priceField(card)).fill('125');
 await card.locator('.cc-controls button').first().tap();
 await card.locator('#oc-tab-overview').tap();
 await card.locator('[data-r06-go=progress]').tap();
 await expect(input).toHaveValue('3,5');
 await expect(card.locator('.r04-fact-mode button:last-child')).toHaveAttribute('aria-pressed','true');
 await expect(card.locator('.r04-facts output')).toContainText('Останется 46,5');
 await input.fill('51');
 await note(card,'Проверка');
 await card.locator('[data-r06-go=progress]').tap();
 await expect(input).toHaveValue('51');
 await expect(input).toHaveAttribute('aria-invalid','true');
 expect((await read(page)).journal).toEqual(before.journal);
});
for(const [width,height] of [[320,320],[360,400],[390,460],[375,600]]){
 test('R06 price remains touchable after keyboard resize '+width+'x'+height,async({page})=>{
  await page.setViewportSize({width,height:780});
  const card=await start(page),before=await read(page);
  const field=await priceField(card);
  await field.tap();
  await field.fill('120');
  await page.setViewportSize({width,height});
  await expect.poll(()=>field.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;
  }),{timeout:1800}).toBe(true);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('120');
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await card.locator('button.r06-save').tap();
  expect((await read(page)).orders[0].quoteDraftsV1.simple[0][3]).toBe(120);
  expect((await read(page)).journal).toEqual(before.journal);
 });
}

test('R06 Android visual viewport can shrink without changing layout height',async({page})=>{
 const card=await start(page);
 const field=await priceField(card);
 await field.tap();
 await field.fill('120');
 await page.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,value:320});
  visualViewport.dispatchEvent(new Event('resize'));
 });
 await expect.poll(()=>field.evaluate(el=>{
  const r=el.getBoundingClientRect();
  return r.top>=0&&r.bottom<=visualViewport.height&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;
 })).toBe(true);
 await expect(card.locator('.cc-actions')).toHaveCSS('position','static');
 await page.evaluate(()=>{
  delete visualViewport.height;
  visualViewport.dispatchEvent(new Event('resize'));
 });
 await expect(card.locator('.cc-actions')).toHaveCSS('position','sticky');
 await expect(field).toHaveValue('120');
});
