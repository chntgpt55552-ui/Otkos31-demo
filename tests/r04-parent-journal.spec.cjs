const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const url=process.env.OT_PARENT_JOURNAL_URL||'http://127.0.0.1:8080/';
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
for(const [width,height] of [[320,568],[390,844]]){
 test.describe('R04 parent journal '+width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:true,isMobile:true});
  test('shows route scope and switches it without changing dates, the ledger or whole-project totals',async({page})=>{
   const orders=[['root',null],['child','root'],['floor','child'],['other',null]]
    .map(([id,parent])=>({id,parent,name:'Проект '+id,status:'В работе'}));
   const journal=[['floor',2500],['other',8000]].map(([orderId,price])=>({
    id:'work-'+orderId,name:'Работа '+orderId,orderId,date:'2026-01-03',
    kind:'accrual',price,amount:price,qty:1,unit:'шт',done:false,
   }));
   await page.addInitScript(db=>{
    const key='otkos31_orders_alzex_one_journal_v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
   },{schemaVersion:10,devProjectsV1:true,orders,journal});
   await page.goto(url);
   const before=await snapshot(page);
   const ledger=page.locator('#az-app'),card=page.locator('#ot-order-card');
   const scope=ledger.getByRole('group',{name:'Проекты в журнале'});
   const own=scope.getByRole('button',{name:'Только проект'});
   const all=scope.getByRole('button',{name:'С подпроектами'});
   const rows=ledger.locator('.az-tx');
   async function verify(subtree){
    await expect(all).toHaveAttribute('aria-pressed',String(subtree));
    await expect(own).toHaveAttribute('aria-pressed',String(!subtree));
    await expect(rows).toHaveCount(subtree?1:0);
    if(subtree){
     await expect(rows).toContainText('Проект floor');
     await expect(rows).toContainText('2 500 ₽');
     await expect(ledger.locator('.az-reconcile summary')).toContainText('без подпроектов');
    }else await expect(ledger.locator('#az-content')).toContainText('Нет транзакций');
    expect(await all.evaluate(b=>b.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
    expect(await ledger.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
   }
   await page.locator('[data-orders-finance="root"]').tap();
   await verify(false);
   await ledger.locator('[data-mode=list]').tap();
   await all.tap();
   await verify(true);
   await expect(ledger.locator('#az-stats')).toContainText('2 500 ₽');
   await expect(ledger.locator('[data-mode=list]')).toHaveAttribute('aria-pressed','true');
   await ledger.locator('[data-date-open]').tap();
   await ledger.locator('[data-date-mode=custom]').tap();
   await ledger.locator('[data-date-start]').fill('2026-02-01');
   await ledger.locator('[data-date-end]').fill('2026-02-28');
   await ledger.locator('[data-date-apply]').tap();
   await own.tap();
   await all.tap();
   await expect(rows).toHaveCount(0);
   await ledger.locator('[data-date-open]').tap();
   await ledger.locator('[data-date-mode=all]').tap();
   await verify(true);
   await ledger.locator('#az-back').tap();
   await page.locator('[data-orders-open="root"]').tap();
   await chooseCardView(page,'transactions','tap');
   await verify(true);
   const summary=card.locator('#oc-summary');
   const totals=await summary.textContent();
   await own.tap();
   await verify(false);
   expect(await summary.textContent()).toEqual(totals);
   await summary.locator('[data-oc-fin=receivable]').tap();
   await expect(ledger.locator('#az-stats')).toBeVisible();
   await expect(scope).toBeHidden();
   await page.goBack();
   await verify(false);
   await card.locator('#oc-back').tap();
   await page.locator('[data-orders-open="root"]').tap();
   await verify(true);
   await card.locator('#oc-back').tap();
   await page.locator('[data-orders-finance="other"]').tap();
   await expect(scope).toBeHidden();
   await expect(rows).toHaveCount(1);
   await expect(rows).toContainText('8 000 ₽');
   expect(await snapshot(page)).toEqual(before);
  });
 });
}
for(const [width,height] of [[320,568],[390,844]]){
 test.describe('R04 owner navigation '+width+'px',()=>{
  test.use({viewport:{width,height},hasTouch:true,isMobile:true});
  test('nested work opens in its own project and returns to the parent from both routes',async({page})=>{
   const orders=[['root',null],['child','root'],['floor','child'],['archive','root']]
    .map(([id,parent])=>({id,parent,name:'Проект '+id,status:'В работе',archived:id==='archive'}));
   const journal=['root','floor','archive'].map(orderId=>({
    id:'work-'+orderId,name:'Работа '+orderId,orderId,date:'2026-01-03',
    kind:'accrual',price:1000,amount:1000,qty:1,unit:'шт',done:false,
   }));
   await page.addInitScript(db=>{
    const key='otkos31_orders_alzex_one_journal_v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
   },{schemaVersion:10,devProjectsV1:true,orders,journal});
   await page.goto(url);
   const before=await snapshot(page);
   const ledger=page.locator('#az-app'),card=page.locator('#ot-order-card');
   const nested=ledger.locator('button[data-edit=work-floor]');
   for(const inline of [false,true]){
    if(inline){
     await page.locator('[data-orders-open="root"]').tap();
     await chooseCardView(page,'transactions','tap');
    }else{
     await page.locator('[data-orders-finance="root"]').tap();
     await ledger.getByRole('button',{name:'С подпроектами'}).tap();
     await ledger.locator('[data-mode=list]').tap();
    }
    await expect(ledger.locator('[data-check=work-root]')).toBeVisible();
    await expect(ledger.locator('[data-check=work-floor]')).toHaveCount(0);
    await expect(ledger.locator('button[data-edit=work-archive]')).toBeDisabled();
    await expect(nested).toContainText('Изменить в подпроекте');
    await nested.tap();
    await expect(ledger.locator('#az-project-name')).toHaveText('Проект floor');
    await expect(ledger.locator('.az-tx')).toHaveCount(1);
    await expect(ledger.locator('[data-check=work-floor]')).toBeVisible();
    const item=ledger.locator('[data-edit=work-floor]').first();
    await expect(item).toBeFocused();
    await item.tap();
    await expect(page.locator('#az-project')).toHaveValue('floor');
    await page.locator('#az-modal-close').tap();
    await expect(page.locator('#az-modal')).toBeHidden();
    await ledger.locator('#az-back').tap();
    await expect(nested).toBeFocused();
    await expect(ledger.locator('[data-mode='+(inline?'tree':'list')+']')).toHaveAttribute('aria-pressed','true');
    await expect(ledger.locator('.az-tx')).toHaveCount(3);
    await (inline?card.locator('#oc-back'):ledger.locator('#az-back')).tap();
    await expect(page.locator('[data-orders-open="root"]')).toBeVisible();
    expect(await snapshot(page)).toEqual(before);
   }
  });
 });
}
