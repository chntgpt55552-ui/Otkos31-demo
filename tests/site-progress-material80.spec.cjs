'use strict';
const {test,expect}=require('@playwright/test');
const storage='otkos31_orders_alzex_one_journal_v1',date='2026-01-03';
const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
function fixture(reversed=false,withChild=false){
 const order={id:'root',date,name:'Учебный объект',parent:null,status:'В работе',windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:3,geometry}],windowAllocations:[{projectId:'root',typeId:'type',quantity:3}],openingKitV1:{items:[1,2,3].map(n=>({id:'phys-'+n,no:n,rowId:'type',copy:n,choice:{wall:'white'}}))}};
 const work={id:'work',orderId:'root',kind:'accrual',name:'Белые откосы',financeCentre:'slopes',qty:16.5,unit:'п/м',price:1000,amount:16500,done:false,date,group:'Работы',article:'Стоимость работ',origin:'Просчёт'};
 const wage={id:'wage',orderId:'root',workId:'work',stageId:'stage',kind:'salaryPlan',name:work.name,qty:11,unit:work.unit,price:300,amount:3300,done:true,paid:false,date,person:'Монтажник',openingIdsV1:['phys-1','phys-2'],openingScopeV1:'white',openingNumbersV1:[1,2],openingVolumesV1:[5.5,5.5]};
 const material={id:'foam',name:'Пена',unit:'бал.'};
 const buy={id:'buy',kind:'purchase',orderId:null,materialId:'foam',name:'Пена',qty:10,unit:'бал.',price:100,amount:1000,done:false,paid:false,stockReceived:true,stockReceivedOn:date,location:'Основной склад',date};
 const issue={id:'issue',kind:'stockOut',orderId:'root',workId:'work',stageId:'stage',materialId:'foam',name:'Пена',qty:4,unit:'бал.',price:100,amount:400,stockCost:400,done:true,location:'Основной склад',date};
 const ret={...issue,id:'return',kind:'stockReturn',returnOf:'issue',qty:1,amount:-100,stockCost:undefined};
 const db={schemaVersion:11,devProjectsV1:true,orders:[order],journal:[work,wage,buy,issue,ret]};
 if(reversed)db.journal.push({id:'reverse',kind:'executionReversal',orderId:'root',workId:'work',executionId:'wage',qty:11,unit:work.unit,manualQty:0,amount:0,done:true,paid:false,date,comment:'Учебная корректировка',name:'Сторнирование исполнения'});
 if(withChild){
  order.windowTypes[0].planned=6;order.windowAllocations.push({projectId:'child',typeId:'type',quantity:3});
  db.orders.push({id:'child',name:'Учебный подпроект',parent:'root',status:'В работе',date,openingKitV1:structuredClone(order.openingKitV1)});
  db.journal.push({...work,id:'child-work',orderId:'child'},
   {...wage,id:'child-wage',orderId:'child',workId:'child-work'},
   {...issue,id:'child-issue',orderId:'child',workId:'child-work',qty:2,amount:200,stockCost:200});
 }
 return {db,material};
}
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,reversed,width,withChild=false){
 await page.setViewportSize({width,height:844});
 const {db,material}=fixture(reversed,withChild);
 await page.addInitScript(({storage,db,material})=>{if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[material]}));},{storage,db,material});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(()=>{const s=document.querySelector('#ot-orders-status');s.value='В работе';s.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('[data-orders-open="root"]').click();
 return page.locator('#ot-order-card');
}
const win=(card,n)=>card.getByRole('button',{name:new RegExp('(?:^| · )Окно '+n+' ·')});
async function actual(card){await card.getByRole('button',{name:'Фактические материалы по этапам',exact:true}).click();return card.locator('.sketch-material-fact');}
test('progress shares exact stage facts across tabs and repeated physical IDs in distinct owners',async({page})=>{
 const card=await open(page,false,320,true),before=await snapshot(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 const select=card.getByLabel('Подпроект эскиза');
 await select.selectOption('root');await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,1).click();await expect(win(card,1)).toHaveClass(/done/);
 let fact=await actual(card);await expect(fact).toContainText('Факт 3 бал. · 300 ₽');
 await expect(fact).toContainText('Общий расход этапа, не доля выбранного окна');
 await expect(card.getByRole('button',{name:'Фактические материалы по этапам',exact:true})).toHaveAttribute('aria-expanded','true');
 await select.selectOption('child');await card.getByRole('button',{name:'Все окна типа',exact:true}).click();await win(card,1).click();
 fact=await actual(card);await expect(fact).toContainText('Факт 2 бал. · 200 ₽');await expect(fact).not.toContainText('300 ₽');
 for(const name of ['Расчёт','Материалы','КП','Ход работ']){
  await card.getByRole('tab',{name,exact:true}).click();
  await expect(select).toHaveValue('child');await expect(win(card,1)).toHaveAttribute('aria-pressed','true');
  if(name!=='КП'){
   if(!await card.locator('.sketch-material-fact').isVisible())await actual(card);
   await expect(card.locator('.sketch-material-fact')).toContainText('Факт 2 бал. · 200 ₽');
   await expect(card.locator('.sketch-material-fact')).not.toContainText('300 ₽');
  }
 }
 await win(card,3).click();fact=await actual(card);await expect(fact).toContainText('Нет подтверждённых этапов');
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
 await expect(card.getByRole('button',{name:'Фактические материалы по этапам',exact:true})).toHaveCount(0);
 await win(card,3).click();fact=await actual(card);await expect(fact).toContainText('Нет подтверждённых этапов');
 expect(await snapshot(page)).toEqual(before);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
const sillMaterial={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const location='Основной склад';
const sill=(n,length)=>({label:'Проём №'+n,material:'Эконом',length,depth:300,count:1});
function seed(status='Просчёт'){
 const sills=[sill(1,1800),sill(2,2600)];
 const order={id:'root',date,name:'Учебный объект',parent:null,status,
  openingKitV1:{items:sills.map((s,i)=>({id:'sill-'+(i+1),no:i+1,sill:s,choice:{brand:'Эконом'}}))},
  importedSillsV1:sills};
 return {schemaVersion:11,devProjectsV1:true,orders:[order],journal:[]};
}
function workSeed(){
 const db=seed('В работе');
 db.orders.push({id:'foreign',date,name:'Другой объект',status:'В работе',parent:null});
 const sale={id:'sale',orderId:'root',kind:'accrual',name:'Подоконники',financeCentre:'sills',qty:4.4,unit:'п/м',
  price:1000,amount:4400,done:false,date,group:'Работы',article:'Стоимость работ',wageRateOverride:300,origin:'Просчёт'};
 const wage={id:'wage',orderId:'root',kind:'salaryPlan',name:sale.name,qty:4.4,unit:sale.unit,price:300,amount:1320,done:false,paid:false,
  workId:sale.id,stageWageBudgetV1:true,origin:'Автоматически по продаже работ',person:'Монтажник',group:'Зарплата',financeCentre:'sills',date};
 const purchase=(id,owner,qty,price)=>({id,kind:'purchase',orderId:null,procurementOrderIdV1:owner,
  materialId:sillMaterial.id,materialFactor:1,materialBaseUnit:sillMaterial.unit,name:sillMaterial.name,qty,unit:sillMaterial.unit,price,amount:qty*price,
  done:false,paid:false,stockReceived:true,stockReceivedOn:date,account:'Наличные',location,counterparty:'Учебный поставщик',date});
 const plan={id:'plan',orderId:'root',kind:'materialPlan',name:sillMaterial.name,materialId:sillMaterial.id,unit:sillMaterial.unit,price:100,qty:4.4,amount:440,done:false,date};
 db.journal.push(sale,wage,purchase('buy-local','root',4,100),purchase('buy-other','foreign',8,300),plan);
 return db;
}
async function openSill(page,db){
 await page.addInitScript(({storage,db,material})=>{
  if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[material],
   brigadesV1:[{id:'crew',name:'Учебная',members:['Монтажник']}]}));
 },{storage,db,material:sillMaterial});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(status=>{const s=document.querySelector('#ot-orders-status');s.value=status;s.dispatchEvent(new Event('change',{bubbles:true}));},db.orders[0].status);
 await page.locator('[data-orders-open="root"]').click();
 return page.locator('#ot-order-card');
}
const form=page=>page.getByRole('dialog',{name:'Подтверждение исполнения'});
const pick=async(card,n)=>{
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 await win(card,n).click();
};
test('confirmed individual stage refreshes actual materials immediately in progress without another posting',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const card=await openSill(page,workSeed()),before=await snapshot(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await pick(card,1);
 let fact=await actual(card);await expect(fact).toContainText('Нет подтверждённых этапов');
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 const d=form(page);await d.getByLabel('Бригада',{exact:true}).selectOption('crew');await d.getByLabel('Тариф этапа').fill('300');
 await d.getByRole('button',{name:'Заполнить по спецификации'}).click();await d.getByLabel(/Основной склад: Подоконник/).fill('2');
 expect(await snapshot(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await d.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();await expect(d).toHaveCount(0);
 await expect(win(card,1)).toHaveClass(/done/);await expect(card.getByRole('button',{name:'Отметить выполнение',exact:true})).toHaveCount(0);
 fact=await actual(card);await expect(fact).toContainText('Факт 2 п.м. · 200 ₽');
 const after=await snapshot(page);expect(after.journal.slice(before.journal.length).map(t=>t.kind)).toEqual(['salaryPlan','stockOut']);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();fact=await actual(card);await expect(fact).toContainText('Факт 2 п.м. · 200 ₽');
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await win(card,2).click();fact=await actual(card);await expect(fact).toContainText('Нет подтверждённых этапов');
 expect(await snapshot(page)).toEqual(after);expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});

test('measured opening, edited cost draft, quotation and confirmed actual stay independent after reopening',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const db=workSeed(),order=db.orders[0];
 const simple=[['Установка подоконников','п/м',4.4,1000]],extended=[['Материал подоконника','п/м',4.4,700],['Монтаж','п/м',4.4,300]];
 order.importedTermsV1={fee:0,vat:0};
 order.importedCostsV1=[[sillMaterial.name,sillMaterial.unit,4.4,100]];
 order.quoteDraftsV1={mode:'simple',simple,extended,fee:0,vat:0};
 order.quoteVersionsV1=[{version:1,mode:'simple',fee:0,vat:0,total:4400,rows:simple,pricingVolumeV1:{metres:4.4,openings:2}}];
 const card=await openSill(page,db),before=await snapshot(page);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();await pick(card,1);
 await expect(card.locator('.sketch-calculation')).toContainText('Подоконники · 1 шт. · 1,8 п.м.');
 await card.getByRole('button',{name:'Редактировать план материалов · Учебный объект',exact:true}).click();
 const sheet=card.locator('#oc-sheet'),entry=sheet.locator('details.r05-entry').filter({hasText:sillMaterial.name}).first();
 await entry.locator('summary').click();
 const qty=entry.locator('[data-r05-field$="-2"]');await expect(qty).toHaveValue('4,4');await qty.fill('5,2');
 expect(await snapshot(page)).toEqual(before);
 await sheet.getByRole('button',{name:/^Сохранить (?:изменения|черновик)$/}).click();
 const saved=await snapshot(page),expected=structuredClone(before);
 expected.orders[0].importedCostsV1[0][2]=5.2;
 expect(saved).toEqual(expected);
 await card.getByRole('tab',{name:'КП',exact:true}).click();
 await expect(card.locator('.sketch-quote-scope')).toContainText('Подоконники · 1 шт. · 1,8 п.м.');
 await expect(card.locator('.site-page .quote-total')).toContainText('4 400 ₽');
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
 await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
 const d=form(page);await d.getByLabel('Бригада',{exact:true}).selectOption('crew');await d.getByLabel('Тариф этапа').fill('300');
 await d.getByRole('button',{name:'Заполнить по спецификации'}).click();await d.getByLabel(/Основной склад: Подоконник/).fill('2');
 expect(await snapshot(page)).toEqual(saved);
 page.once('dialog',d=>d.accept());await d.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();await expect(d).toHaveCount(0);
 const posted=await snapshot(page);expect(posted.orders).toEqual(saved.orders);expect(posted.journal.slice(0,saved.journal.length)).toEqual(saved.journal);
 expect(posted.journal.slice(saved.journal.length).map(x=>x.kind)).toEqual(['salaryPlan','stockOut']);
 await expect(await actual(card)).toContainText('Факт 2 п.м. · 200 ₽');
 await card.getByRole('tab',{name:'КП',exact:true}).click();await expect(card.locator('.site-page .quote-total')).toContainText('4 400 ₽');
 await page.reload();
 await expect(card).toBeVisible();await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await pick(card,1);
 await expect(win(card,1)).toHaveClass(/done/);await expect(await actual(card)).toContainText('Факт 2 п.м. · 200 ₽');
 expect(await snapshot(page)).toEqual(posted);expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});

test('offline nested order: same physical IDs retain owner through norms, plan, quote and a confirmed stage',async({page,context})=>{
 test.setTimeout(60000);
 await page.setViewportSize({width:390,height:844});
 const db=workSeed(),root=db.orders[0],child={...structuredClone(root),id:'child',name:'Учебный подпроект',parent:'root'};
 const quotes=(order,rate)=> {
  const simple=[['Установка подоконников','п/м',4.4,rate]],extended=[['Материал подоконника','п/м',4.4,rate]];
  order.importedTermsV1={fee:0,vat:0};order.importedCostsV1=[[sillMaterial.name,sillMaterial.unit,4.4,100]];
  order.quoteDraftsV1={mode:'simple',simple,extended,fee:0,vat:0};
  order.quoteVersionsV1=[{version:1,mode:'simple',fee:0,vat:0,total:4.4*rate,rows:simple,pricingVolumeV1:{metres:4.4,openings:2}}];
 };
 quotes(root,1000);quotes(child,2000);db.orders.push(child);
 const [sale,wage,purchase]=db.journal;
 db.journal.push({...sale,id:'child-sale',orderId:'child',price:2000,amount:8800},
  {...wage,id:'child-wage',orderId:'child',workId:'child-sale'},
  {...purchase,id:'child-buy',procurementOrderIdV1:'child',qty:5,price:200,amount:1000},
  {...db.journal.find(x=>x.id==='plan'),id:'child-plan',orderId:'child'});
 const card=await openSill(page,db);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const before=await snapshot(page);
 await context.setOffline(true);
 try{
  await page.reload();await expect(card).toBeVisible();
  expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await card.getByLabel('Подпроект эскиза').selectOption('child');
  await card.getByRole('button',{name:'Все окна подпроекта',exact:true}).click();
  await win(card,1).click();
  await expect(card.locator('.sketch-calculation')).toContainText('Учебный подпроект');
  await expect(card.locator('.sketch-calculation')).toContainText('Подоконники · 1 шт. · 1,8 п.м.');
  await card.locator('.sketch-norms summary').click();
  await expect(card.locator('.sketch-norms')).toContainText('Нормативная потребность отдельного объёма');
  expect(await snapshot(page)).toEqual(before);
  await card.getByRole('button',{name:'Редактировать план материалов · Учебный подпроект',exact:true}).click();
  await expect(card).toHaveAttribute('data-card-order','child');
  await expect(page).toHaveURL(/#order-child$/);
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
  const sheet=card.locator('#oc-sheet'),entry=sheet.locator('details.r05-entry').filter({hasText:sillMaterial.name}).first();
  await entry.locator('summary').click();
  const qty=entry.locator('[data-r05-field$="-2"]');await qty.fill('5,2');
  await sheet.getByRole('button',{name:/^Сохранить (?:изменения|черновик)$/}).click();
  const saved=await snapshot(page),expected=structuredClone(before);
  expected.orders.find(o=>o.id==='child').importedCostsV1[0][2]=5.2;
  expect(saved).toEqual(expected);
  await card.getByRole('tab',{name:'КП',exact:true}).click();
  await expect(card.locator('.sketch-quote-scope')).toContainText('Подоконники · 1 шт. · 1,8 п.м.');
  await expect(card.locator('.site-page .quote-total')).toContainText('8 800 ₽');
  await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
  await card.getByRole('button',{name:'Отметить выполнение',exact:true}).click();
  const d=form(page);await d.getByLabel('Бригада',{exact:true}).selectOption('crew');await d.getByLabel('Тариф этапа').fill('300');
  await d.getByRole('button',{name:'Заполнить по спецификации'}).click();await d.getByLabel(/Основной склад: Подоконник/).fill('2');
  expect(await snapshot(page)).toEqual(saved);
  page.once('dialog',d=>d.accept());await d.getByRole('button',{name:'Подтвердить и начислить',exact:true}).click();await expect(d).toHaveCount(0);
  const posted=await snapshot(page),tail=posted.journal.slice(saved.journal.length);
  expect(posted.orders).toEqual(saved.orders);
  expect(posted.journal.slice(0,saved.journal.length)).toEqual(saved.journal);
  expect(tail.map(x=>[x.kind,x.orderId,x.workId])).toEqual([['salaryPlan','child','child-sale'],['stockOut','child','child-sale']]);
  await expect(await actual(card)).toContainText('Факт 2 п.м. · 400 ₽');
  await expect(win(card,1)).toHaveClass(/done/);
  await card.getByRole('tab',{name:'КП',exact:true}).click();
  await expect(card.locator('.site-page .quote-total')).toContainText('8 800 ₽');
  await page.reload();await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('data-card-order','child');
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
  await expect(win(card,1)).toHaveAttribute('aria-pressed','true');
  await card.getByRole('tab',{name:'Ход работ',exact:true}).click();await pick(card,1);
  await expect(win(card,1)).toHaveClass(/done/);
  await expect(await actual(card)).toContainText('Факт 2 п.м. · 400 ₽');
  await expect(card.getByRole('button',{name:'Отметить выполнение',exact:true})).toHaveCount(0);
  expect(await snapshot(page)).toEqual(posted);
  expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
  // Native Back and Forward retain the root/child history while offline.
  await page.goBack();
  await expect(card).toHaveAttribute('data-card-order','root');
  await expect(page).toHaveURL(/#order-root$/);
  await expect(card.getByLabel('Подпроект эскиза')).toHaveValue('child');
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
  await expect(win(card,1)).toHaveAttribute('aria-pressed','true');
  await page.goForward();
  await expect(card).toHaveAttribute('data-card-order','child');
  await expect(page).toHaveURL(/#order-child$/);
  await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
  await expect(win(card,1)).toHaveAttribute('aria-pressed','true');
  expect(await snapshot(page)).toEqual(posted);
 }finally{await context.setOffline(false);}
});

test('reload restores the measurement type but never pending multi-window marks',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const card=await openSill(page,workSeed()),before=await snapshot(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await pick(card,1);
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
 await win(card,1).click();
 await expect(card.getByRole('status').filter({hasText:'Выбрано: 1'})).toBeVisible();
 await page.reload();await expect(card).toBeVisible();
 await expect(card.locator('.sketch-physical')).toHaveCount(0);
 await expect(card.locator('.sketch-stage-action > [role="status"]')).toHaveCount(0);
 await expect(card.getByRole('tab',{name:'Ход работ',exact:true})).toHaveAttribute('aria-selected','true');
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 await expect(win(card,1)).toHaveAttribute('aria-pressed','false');
 await expect(card.getByRole('button',{name:'Выбрать несколько',exact:true})).toBeVisible();
 expect(await snapshot(page)).toEqual(before);
});

test('ambiguous live sketch projection cannot produce individual or bulk selections',async({page})=>{
 // Capture the existing public mount return value before app initialization.
 // The test never exports the app's private otSite closure or alters its code.
 await page.addInitScript(()=>{
  Object.defineProperty(window,'OtOrderSite',{
   configurable:true,
   set(api){
    Object.defineProperty(window,'OtOrderSite',{value:api,writable:true,configurable:true});
    const mount=api.mount;
    api.mount=function(...args){
     const controller=mount.apply(this,args),sync=controller.sync;
     let lastSync;
     controller.sync=function(...state){lastSync=state;return sync.apply(this,state);};
     window.__testRefreshSketchProjection=model=>{
      if(!lastSync)throw Error('Card controller has not synchronized');
      controller.render(model);
      return controller.sync(...lastSync);
     };
     return controller;
    };
   }
  });
 });
 const card=await open(page,false,390,true),before=await snapshot(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByLabel('Подпроект эскиза').selectOption('root');
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,1).click();await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
 // Exercise the real card controller against an intentionally contradictory
 // in-memory projection. The synthetic database and journal stay untouched.
 await page.evaluate(()=>{
  const model=document.querySelector('#ot-order-card').siteModel;
  const e=model.gallery.entries.find(e=>e.projectId==='root'&&e.instances?.some(x=>x.id==='phys-1'));
  if(!e)throw Error('Missing fixture projection');
  const duplicate={...e,row:{...e.row,count:1,copyNos:[1]},instances:[e.instances.find(x=>x.id==='phys-1')]};
  if(typeof window.__testRefreshSketchProjection!=='function')throw Error('Missing mounted card controller');
  window.__testRefreshSketchProjection({...model,fresh:false,gallery:{...model.gallery,entries:[...model.gallery.entries,duplicate]}});
 });
 await expect(card.locator('.sketch-physical')).toHaveCount(0);
 await expect(card.getByText('Есть окна без однозначной связи.',{exact:false})).toBeVisible();
 await expect(win(card,1)).toBeDisabled();
 await expect(win(card,1)).toHaveClass(/unknown/);
 await expect(card.getByRole('button',{name:'Фактические материалы по этапам',exact:true})).toHaveCount(0);
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
 await card.getByRole('button',{name:'Все оставшиеся',exact:true}).click();
 await expect(card.locator('.sketch-stage-action > [role="status"]')).toHaveText('Выбрано: 1 · Учебный объект · один вид работы');
 await expect(win(card,1)).toBeDisabled();
 await expect(win(card,3)).toHaveAttribute('aria-pressed','true');
 // A colliding ID belonging to the other owner is still independent.
 await card.getByLabel('Подпроект эскиза').selectOption('child');
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();
 await win(card,1).click();await expect(card.locator('.sketch-physical')).toContainText('Окно № 1');
 await expect(await actual(card)).toContainText('Факт 2 бал. · 200 ₽');
 expect(await snapshot(page)).toEqual(before);
});


test('pending bulk marks follow the displayed owner and never return after leaving progress',async({page})=>{
 const card=await open(page,false,390,true),before=await snapshot(page);
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await card.getByRole('button',{name:'Все окна проекта',exact:true}).click();
 const rootWindow=card.getByRole('button',{name:/Учебный объект · Окно 3 ·/});
 const childWindow=card.getByRole('button',{name:/Учебный подпроект · Окно 3 ·/});
 const status=card.locator('.sketch-stage-action > [role="status"]');
 await card.getByRole('button',{name:'Выбрать несколько',exact:true}).click();
 await rootWindow.click();
 await expect(status).toContainText('Выбрано: 1 · Учебный объект');
 await expect(rootWindow).toHaveAttribute('aria-pressed','true');
 await expect(childWindow).toBeDisabled();
 // The full gallery can switch its selected type without changing the filter.
 await card.locator('.opening-tabs button').nth(1).click();
 await expect(status).toContainText('Выбрано: 0 · Учебный подпроект');
 await expect(rootWindow).toHaveAttribute('aria-pressed','false');
 await expect(childWindow).toBeEnabled();
 await childWindow.click();
 await expect(status).toContainText('Выбрано: 1 · Учебный подпроект');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await card.getByRole('tab',{name:'Ход работ',exact:true}).click();
 await expect(status).toHaveCount(0);
 await expect(childWindow).toHaveAttribute('aria-pressed','false');
 await expect(card.getByRole('button',{name:'Выбрать несколько',exact:true})).toBeVisible();
 expect(await snapshot(page)).toEqual(before);
});
