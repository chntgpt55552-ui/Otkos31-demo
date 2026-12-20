'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const groups=['materials','labour','other','sale','target'];
const read=page=>page.evaluate(()=>({
 database:window.otDatabaseSnapshot(),
 stored:localStorage.getItem('otkos31_orders_alzex_one_journal_v1')
}));
test.use({hasTouch:true,isMobile:true,timezoneId:'Europe/Moscow'});

async function open(page,width,db=reference){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 const order=page.locator('[data-orders-open="training-1024"]');
 await expect(order).toBeVisible();
 const before=await read(page);
 await order.tap();
 const card=page.locator('#ot-order-card');
 await expect(card.getByRole('tab')).toHaveCount(7);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 const calc=card.locator('.site-page .r30-calc');
 await expect(calc).toBeVisible();
 return {before,card,calc};
}

// Check the disclosures themselves and their contents. An inner scroll area
// could otherwise hide a wide price column while the outside panel still fits.
async function fit(calc){
 const issues=await calc.evaluate(root=>{
  const found=[];
  const nodes=[root,...root.querySelectorAll('[data-r30-body],button,select,input,[role="button"]')];
  for(const node of nodes){
   const box=node.getBoundingClientRect();
   if(!box.width||!box.height)continue;
   const label=node.getAttribute('aria-label')||node.textContent.trim().slice(0,40)||node.tagName;
   if(box.left < -1||box.right>window.innerWidth+1||
      (!node.matches('input,select')&&node.scrollWidth>node.clientWidth+1)){
    found.push([label,'overflow',box.left,box.right,node.clientWidth,node.scrollWidth]);
   }
   if(node.matches('button:enabled,select:enabled,input:enabled,[role="button"]')&&
      (box.width<48||box.height<48))found.push([label,'touch',box.width,box.height]);
  }
  return found;
 });
 expect(issues).toEqual([]);
}

for(const width of [320,360,390,430]){
 test('XPS-000003 · R30 compact disclosures and read-only navigation at '+width,async({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const {before,card,calc}=await open(page,width);
  const toggle=key=>calc.locator('[data-r30-toggle="'+key+'"]');
  const body=key=>calc.locator('[data-r30-body="'+key+'"]');
  const theme=card.locator('#ot-site-host [data-ot-theme-toggle]');
  const material=body('materials').getByRole('button',{name:'Редактировать F-профиль',exact:true});
  await expect(calc.locator('.panel-total')).toHaveText('32 110 ₽');
  await expect(page.locator('html')).toHaveAttribute('data-ot-theme','light');
  for(const key of groups){
   await expect(toggle(key)).toHaveAttribute('aria-expanded','false');
   await expect(body(key)).toBeHidden();
  }
  await fit(calc);
  for(const mode of ['light','dark']){
   await expect(page.locator('html')).toHaveAttribute('data-ot-theme',mode);
   for(const key of groups){
    const control=toggle(key);
    if(mode==='light')await control.tap();
    else await control.press('Enter');
    await expect(control).toHaveAttribute('aria-expanded','true');
    await expect(body(key)).toBeVisible();
    if(key==='materials'){
     await expect(material).toBeVisible();
     await expect(material).toContainText('117');
     await expect(material).toContainText(/4\s*212/);
    }
    await fit(calc);
    if(mode==='light')await control.tap();
    else await control.press('Space');
    await expect(control).toHaveAttribute('aria-expanded','false');
    await expect(body(key)).toBeHidden();
   }
   await expect(calc.locator('.panel-total')).toHaveText('32 110 ₽');
   expect(await read(page)).toEqual(before);
   if(mode==='light')await theme.tap();
  }
  await toggle('materials').tap();
  await theme.tap();
  await expect(page.locator('html')).toHaveAttribute('data-ot-theme','light');
  await expect(toggle('materials')).toHaveAttribute('aria-expanded','true');
  await expect(material).toBeVisible();
  await card.getByRole('tab',{name:'КП',exact:true}).click();
  await expect(card.locator('.site-page .quote-total strong')).toHaveText('56 391 ₽');
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await expect(calc.locator('.panel-total')).toHaveText('32 110 ₽');
  expect(await read(page)).toEqual(before);
  expect(errors).toEqual([]);
 });
}

test('R30 · one goal draft, blocked navigation, cancel, save and reopen keep the journal and quote intact',async({page})=>{
 const {card,calc,before}=await open(page,390);
 const goal=calc.locator('[data-r30-goal]'),save=calc.locator('[data-r30-save]');
 await expect(card.locator('.metric-unit')).toHaveText('7 048,88 ₽/констр.');
 await calc.locator('[data-r30-toggle=target]').tap();
 await goal.fill('35');
 await expect(calc.locator('[data-r30-price]')).toHaveText('49 400 ₽');
 await card.locator('#ot-site-host [data-ot-theme-toggle]').tap();
 await card.getByRole('tab',{name:'КП',exact:true}).tap();
 await expect(goal).toHaveValue('35');
 await expect(calc.locator('[data-r30-feedback]')).toContainText('Сохраните или отмените');
 await calc.locator('[data-r30-undo]').tap();
 await expect(goal).toHaveValue('');
 await expect(save).toBeDisabled();
 expect(await read(page)).toEqual(before);
 await goal.fill('35');
 await save.tap();
 await expect(save).toBeDisabled();
 const saved=await read(page);
 expect(saved.database.journal).toEqual(before.database.journal);
 const {pricingScenarioV1,...order}=saved.database.orders[0];
 expect(order).toEqual(before.database.orders[0]);
 expect(pricingScenarioV1.simple).toMatchObject({method:'margin',value:35});
 await card.getByRole('button',{name:'К заказам',exact:true}).click();
 await expect(page.locator('[data-orders-open="training-1024"]')).toBeVisible();
 await page.reload();
 await page.locator('[data-orders-open="training-1024"]').click();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 await calc.locator('[data-r30-toggle=target]').tap();
 await expect(goal).toHaveValue('35');
 await expect(calc.locator('[data-r30-price]')).toHaveText('49 400 ₽');
});

test('R30 · withholding is counted once, infeasible price blocked, shortage opens supplier preview without posting',async({page})=>{
 const db=structuredClone(reference);
 Object.assign(db.orders[0].quoteDraftsV1,{fee:16,vat:22});
 await page.addInitScript(()=>localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
  materialsV1:[{id:'p',name:'F-профиль',unit:'п.м'}]})));
 const {before,calc}=await open(page,320,db);
 await expect(calc.locator('.panel-total')).toHaveText('41 132,56 ₽');
 await expect(calc.locator('[data-site-action=native-commission]')).toContainText('9 022,56 ₽');
 await expect(calc).toContainText('10 168,87 ₽');
 await calc.locator('[data-r30-toggle=target]').tap();
 await calc.locator('[data-r30-goal]').fill('35');
 await expect(calc.locator('[data-r30-price]')).toHaveText('103 690,31 ₽');
 await calc.locator('[data-r30-goal]').fill('90');
 await expect(calc.locator('[data-r30-price]')).toHaveText('—');
 await expect(calc.locator('[data-r30-save]')).toBeDisabled();
 await calc.locator('[data-r30-undo]').tap();
 await expect(calc.locator('.r30-alert')).toContainText('1 поз.');
 await calc.locator('.r30-alert').tap();
 await expect(page.locator('dialog[open]')).toContainText('Закупка по дефициту');
 expect(await read(page)).toEqual(before);
});

test('R30 · native cost edit and cancel, quote preview and return to the same disclosure',async({page})=>{
 const {before,card,calc}=await open(page,400);
 await calc.locator('[data-r30-toggle=materials]').tap();
 const profile=calc.getByRole('button',{name:'Редактировать F-профиль',exact:true});
 await profile.tap();
 const input=card.getByRole('textbox',{name:'Закупка, ₽/п.м · F-профиль',exact:true});
 await input.fill('119');
 await card.locator('#oc-sheet').getByRole('button',{name:'Отменить правки'}).click();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 await expect(profile).toContainText('117');
 await calc.locator('[data-r30-toggle=sale]').click();
 await calc.locator('[data-site-action=native-quote-doc]').click();
 const preview=page.getByRole('dialog',{name:'КП для клиента'});
 await expect(preview).toBeVisible();
 await expect(preview).not.toContainText('Себестоимость');
 expect(await read(page)).toEqual(before);
});
