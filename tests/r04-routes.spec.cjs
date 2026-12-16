const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
const snapshot=p=>p.evaluate(()=>window.otDatabaseSnapshot());
const enter=(page,id='calc-ui-r04')=>page.locator('[data-orders-open="'+id+'"]').tap();
const choose=(page,view)=>chooseCardView(page,view,'tap');
const back=page=>page.locator('#oc-back').tap();
async function open(page){
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },{...fixture,orders:[...fixture.orders,{id:'second',name:'Другой заказ',parent:null,status:'В работе'}]});
 await page.goto('http://127.0.0.1:8080/');
 await enter(page);
 return page.locator('#ot-order-card.open');
}

test('Reopening keeps Finance separate from Transactions and never carries the view to another order',async({page})=>{
 const card=await open(page),before=await snapshot(page);
 for(const view of ['finance','transactions']){
  await choose(page,view);
  await back(page);await enter(page);
  await expect(card).toHaveAttribute('data-console-view',view);
  await page.reload();
  await expect(card).toHaveAttribute('data-console-view',view);
  await expect(card.locator('#az-app.az-inline')).toHaveCount(view==='transactions'?1:0);
 }
 await back(page);await enter(page,'second');
 await expect(card).toHaveAttribute('data-console-view','overview');
 await expect(card.locator('#az-app')).toHaveCount(0);
 expect(await snapshot(page)).toEqual(before);
});

test('Restored console selection survives reopening and reload, including the full calculation',async({page})=>{
 const card=await open(page),before=await snapshot(page);
 for(const view of ['materials','supply','docs','progress','calculation']){
  await choose(page,view);
  await back(page);await enter(page);
  await expect(card).toHaveAttribute('data-console-view',view);
  await page.reload();
  await expect(card).toHaveAttribute('data-console-view',view);
  await expect(card.locator('[data-view="'+view+'"]')).toHaveAttribute('aria-current','true');
 }
 expect(await snapshot(page)).toEqual(before);
});

test('A short screen shows the chosen section and keeps the menu reachable',async({page})=>{
 const card=await open(page),before=await snapshot(page);
 for(const view of ['supply','docs','materials','progress','finance','quote']){
  await choose(page,view);
  await expect(card).toHaveAttribute('data-console-view',view);
  await expect(card.locator('#oc-console [aria-current=true]')).toBeInViewport({ratio:0.99});
  const visible=await card.evaluate(c=>c.getBoundingClientRect().bottom-c.querySelector('#oc-tab-content').getBoundingClientRect().top);
  expect(visible).toBeGreaterThanOrEqual(210);
 }
 await choose(page,'overview');
 await expect(card.locator('#oc-title')).toBeInViewport();
 expect(await snapshot(page)).toEqual(before);
});
