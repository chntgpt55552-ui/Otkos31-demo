'use strict';
const {test,expect}=require('@playwright/test');
const reference=require('./fixtures/site-card-55.json');
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const tab=(page,name)=>page.getByRole('tab',{name,exact:true}).click();
const order='[data-orders-open="training-1024"]';
test.use({viewport:{width:404,height:820},hasTouch:true,isMobile:true});
async function open(page,db){
 await page.addInitScript(seed=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
 },db);
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator(order)).toBeVisible();
 return read(page);
}
for(const source of ['importedSillsV1','quoteDraftsV1']){
 test('P0 · manual accrual with only '+source+' needs cost review',async({page})=>{
  const db=structuredClone(reference),o=db.orders[0];
  db.orders=[{id:o.id,name:o.name,status:o.status,date:o.date,parent:null,[source]:o[source]}];
  db.journal.push({id:'extra',orderId:o.id,kind:'expense',date:o.date,done:true,paid:true,
   amount:1000,account:'Наличные',name:'Расход'});
  const before=await open(page,db);
  expect(before.orders[0][source]).toEqual(o[source]);
  await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—',{timeout:1500});
  const totals=await page.evaluate(id=>{
   const s=window.otFinancialSummary(id);
   return [s.accrued,s.receivable,s.forecastReview,s.finalMargin,window.otHomeData().finance.finalMargin,
    window.otJointAnalytics(id).summary.finalMargin,window.otCompanyProfitAudit().orders.find(o=>o.orderId===id).forecast];
  },o.id);
  expect(totals).toEqual([56391,38391,true,null,null,null,null]);
  await page.locator(order).click();
  await tab(page,'Расчёт');
  await expect(page.locator('.r30-calc .panel-total')).toHaveText('—');
  expect(await read(page)).toEqual(before);
 });
}

// Inspect controls inside the shadow root *and* the slotted journal and stage editor.
async function targets(root){
 const small=await root.locator(':is(button,input,summary,select,[role=button]):visible').evaluateAll(nodes=>nodes.flatMap(n=>{
  const {width,height}=n.getBoundingClientRect();
  return width<48||height<48?[[n.id||n.className||n.getAttribute('aria-label')||n.textContent.slice(0,30),width,height]]:[];
 }));
 expect(small).toEqual([]);
}
for(const width of [320,360,390,404,430,1280]){
 test('order list · name, price, deadline and status fit the journal at '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  const db=structuredClone(reference),o=db.orders[0];
  o.parent='root';
  db.orders.unshift({id:'root',date:o.date,parent:null,name:'Корпус',status:'В работе'});
  const before=await open(page,db);
  const list=page.locator('#ot-site-orders');
  await expect(list.locator('h1,h2')).toHaveText(['Журнал заказов']);
  for(const mode of ['light','dark']){
   if(mode==='dark')await list.locator('[data-ot-theme-toggle]').click();
   await expect(page.locator('html')).toHaveAttribute('data-ot-theme',mode);
   if(width<866)await targets(list);
   const issues=await list.locator('.az-project-head').evaluateAll(rows=>rows.flatMap(row=>{
    const scroller=document.querySelector('#ot-site-orders').shadowRoot.querySelector('.table-scroll');
    const box=scroller.getBoundingClientRect(),bad=[];
    if(scroller.scrollWidth>scroller.clientWidth+1)bad.push('scroll');
    for(const key of ['.ot-site-name','.ot-site-price','.ot-site-due','.ot-site-status','[data-orders-finance]']){
     const node=row.querySelector(key),r=node.getBoundingClientRect();
     if(!r.width||r.left<Math.max(0,box.left)-1||r.right>Math.min(innerWidth,box.right)+1||
        node.scrollWidth>node.clientWidth+1)bad.push([key,r.x,r.width]);
    }
    return bad;
   }));
   expect(issues).toEqual([]);
  }
  await expect(list.locator('.ot-site-price').last()).toHaveText('56 391 ₽');
  const search=list.locator('#ot-orders-query');
  await search.fill('Северный');
  await expect(page.locator(order)).toBeVisible();
  if(width<866)await targets(list);
  await list.locator('#ot-clear-query').click();
  await expect(search).toHaveValue('');
  const kids=list.locator('[data-orders-kids=root]');
  await kids.click();await expect(page.locator(order)).toHaveCount(0);
  await kids.click();await expect(page.locator(order)).toBeVisible();
  await list.locator('[data-orders-finance="training-1024"]').click();
  await expect(page.locator('#az-app')).toBeVisible();
  await expect(page.locator('#az-app')).toContainText('Северный');
  expect(await read(page)).toEqual(before);
 });
}
for(const width of [320,404,430]){
 test('site · all seven tabs, both themes, 48px controls and no duplicate amounts at '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  const before=await open(page,reference);
  await page.locator(order).click();
  const card=page.locator('#ot-order-card');
  for(const mode of ['light','dark']){
   if(mode==='dark')await card.locator('#ot-site-host [data-ot-theme-toggle]').click();
   await expect(page.locator('html')).toHaveAttribute('data-ot-theme',mode);
   for(const name of ['Обзор','Расчёт','Ход работ','Материалы','Финансы','КП','Документы']){
    await tab(page,name);
    await targets(card);
    expect(await card.evaluate(c=>c.scrollWidth-c.clientWidth)).toBeLessThanOrEqual(1);
    if(name==='Расчёт'){
     const calc=card.locator('.r30-calc');
     await expect(calc.locator('.panel-total')).toHaveText('32 110 ₽');
     await expect(calc.locator('[data-r30-toggle=other]')).toContainText('5 000 ₽');
     await expect(calc).toContainText(/Из них без категории\s*3\s*200 ₽/);
     const target=calc.locator('[data-r30-toggle=target]');
     if(await target.getAttribute('aria-expanded')==='false')await target.click();
     await expect(target.locator('b')).toBeHidden();
     await expect(calc.locator('#r30-target')).toContainText('75,6 %');
     await targets(card);
    }
    if(name==='Финансы'){
     const line=card.locator('.transaction').filter({hasText:'Монтаж белых откосов'});
     expect((await line.innerText()).match(/Не исполнено/g)).toHaveLength(1);
    }
   }
  }
  expect(await read(page)).toEqual(before);
 });
}

function manual(count){
 const db=structuredClone(reference),amounts=[9876543.21,2000000,257090.41];
 db.orders=amounts.slice(0,count).map((_,i)=>({id:i?'part'+i:'training-1024',parent:[null,'training-1024','part1'][i],
  date:'2026-12-18',due:'2026-12-28',name:'Длинное название объекта с несколькими секциями и корпусами № '+(i+1),
  status:'В работе',customer:'Учебный заказчик'}));
 db.journal=db.orders.map((o,i)=>({id:'charge'+i,orderId:o.id,kind:'accrual',name:'Монтаж',date:o.date,
  qty:1,unit:'шт.',price:amounts[i],amount:amounts[i],done:false,financeCentre:'slopes'}));
 return db;
}
for(const count of [1,3]){
 test('P0 · uncosted manual revenue must stay out of profit · '+count,async({page})=>{
  const before=await open(page,manual(count));
  const sum=count===1?9876543.21:12133633.62;
  const totals=await page.evaluate(()=>{
   const id='training-1024',joint=window.otJointAnalytics(id);
   return [window.otFinancialSummary(),window.otHomeData().finance,joint.summary,
    ...joint.rows.map(row=>row.summary),window.otFinancialSummary(id)];
  });
  for(const entry of totals.slice(0,3))expect(entry).toMatchObject({accrued:sum,receivable:sum});
  for(const entry of totals)expect(entry).toMatchObject({forecastReview:true,finalMargin:null});
  await expect(page.locator('#ot-v62-summary .wide strong')).toHaveText('—');
  expect(await page.evaluate(()=>window.otCompanyProfitAudit().orders.every(o=>o.forecast===null))).toBe(true);
  await page.reload();
  expect(await read(page)).toEqual(before);
 });
}

test('three levels · long order names, seven-digit price, return from order and journal',async({page})=>{
 const before=await open(page,manual(3)),list=page.locator('#ot-site-orders');
 await expect(list.locator('.az-project-title')).toHaveCount(3);
 for(const width of [320,360,390,404,430,1280]){
  await page.setViewportSize({width,height:820});
  for(const mode of ['light','dark']){
   if(await page.locator('html').getAttribute('data-ot-theme')!==mode)await list.locator('[data-ot-theme-toggle]').click();
   const bad=await list.locator('.az-project-head').evaluateAll(rows=>rows.flatMap(row=>{
    const scroller=document.querySelector('#ot-site-orders').shadowRoot.querySelector('.table-scroll');
    const kids=row.querySelector('[data-orders-kids]')?.getBoundingClientRect();
    const name=row.querySelector('.az-project-title').getBoundingClientRect();
    const price=row.querySelector('.ot-site-price');
    return kids&&(kids.width<48||kids.right>name.left+0.5)||price.scrollWidth>price.clientWidth+1||
     scroller.scrollWidth>scroller.clientWidth+1?[[kids?.right,name.left,price.textContent]]:[];
   }));
   expect(bad,'width '+width).toEqual([]);
  }
 }
 await page.setViewportSize({width:320,height:820});
 await page.locator('[data-orders-open=part2]').click();
 await page.locator('#ot-site-host .back-link[aria-label="К заказам"]').click();
 await page.locator('[data-orders-finance=part2]').click();
 await page.locator('#az-back').click();
 await expect(list.locator('[data-orders-open=part2]')).toBeVisible();
 expect(await read(page)).toEqual(before);
});
