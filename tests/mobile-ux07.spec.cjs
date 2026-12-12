const {test,expect}=require('@playwright/test');
for(const width of [320,360,375,390,412,430]){
 test('UX-07 warehouse and directories '+width+' CSS px',async({page})=>{
  await page.setViewportSize({width,height:844});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const nav=page.locator('#ot-module-nav'),panel=page.locator('#ot-module-page');
  const fit=async()=>{expect(await panel.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);};
  const targets=async(locator)=>{expect(await locator.count()).toBeGreaterThan(0);for(const el of await locator.all()){if(await el.isVisible()){const b=await el.boundingBox();expect(b.height).toBeGreaterThanOrEqual(48);expect(b.x).toBeGreaterThanOrEqual(-1);expect(b.x+b.width).toBeLessThanOrEqual(width+1);}}};
  await nav.locator('[data-module=stock]').click();
  await expect(panel.getByRole('heading',{name:'Склад',exact:true})).toBeVisible();
  await fit();
  for(const [section,action,cls] of [['Закупки','+ Закупка материалов','purchase'],['Перемещения','+ Перемещение','move']]){
   await panel.locator('summary').filter({hasText:new RegExp('^'+section+'$')}).click();
   await panel.getByRole('button',{name:action,exact:true}).click();
   const form=panel.locator('.ot-ux07-'+cls);
   await expect(form).toBeVisible();
   await expect(form.getByLabel('Количество',{exact:true})).toBeVisible();
   await form.getByLabel('Количество',{exact:true}).fill('2');
   const fields=await form.locator('input,select').evaluateAll(es=>es.map(e=>({id:e.id,labels:e.labels?.length||0})));
   expect(fields.length).toBeGreaterThan(0);expect(new Set(fields.map(e=>e.id)).size).toBe(fields.length);
   expect(fields.every(e=>e.id&&e.labels===1)).toBeTruthy();
   await targets(form.locator('input,select,button'));await fit();
   await form.getByRole('button',{name:'× Отмена',exact:true}).click();
   await expect(panel.getByRole('heading',{name:'Склад',exact:true})).toBeVisible();
  }
  await nav.locator('[data-ux-more]').click();
  await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
  await expect(panel.getByRole('heading',{name:'Справочники',exact:true})).toBeVisible();
  await panel.locator('summary').filter({hasText:/^Закупки и расходы$/}).click();
  await panel.getByRole('button',{name:'Закупочные цены ›',exact:true}).click();
  await expect(panel.getByLabel('Фильтр материалов',{exact:true})).toBeVisible();
  await expect(panel.getByLabel('Фильтр поставщиков',{exact:true})).toBeVisible();
  await targets(panel.locator('select,button'));await fit();
  expect(errors).toEqual([]);
 });
}

test('archived brigade custody can be returned through a custom location without changing cash',async({page})=>{
 await page.setViewportSize({width:375,height:812});
 const brigade={id:'возврат/участок 2',name:'Архивная монтажная бригада',archived:false,members:[]};
 const main='Основной склад',custom='Кладовая № 2';
 await page.addInitScript(brigade=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[],journal:[]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[brigade]}));
 },brigade);
 await page.goto('http://127.0.0.1:8080/');
 const fixture=await page.evaluate(({brigade,main})=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const purchase={id:'archived-stock-receipt',kind:'purchase',qty:3,unit:material.unit,price:25,amount:75,
   done:true,paid:true,location:main,date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,material.id,null)});
  window.otAddStockMove(window.OtObjectStock.movement({id:'archived-stock-issue',material,unit:material.unit,qty:3,
   date:'2026-01-02',from:{type:'main'},to:{type:'brigade',id:brigade.id}}));
  const directories=window.otDirectoryAPI.read();
  directories.brigadesV1[0].archived=true;
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(directories));
  return {materialId:material.id,location:window.OtObjectStock.brigadeLocation(brigade.id),cash:window.otCompanyCash()};
 },{brigade,main});
 expect(fixture.cash.purchases).toBe(75);
 const panel=page.locator('#ot-module-page'),form=panel.locator('.ot-ux07-move');
 const from=form.getByLabel('Откуда',{exact:true}),to=form.getByLabel('Куда',{exact:true});
 const openMove=async()=>{
  await panel.locator('summary').filter({hasText:/^Перемещения$/}).click();
  await panel.getByRole('button',{name:'+ Перемещение',exact:true}).click();
  await form.getByLabel('Материал',{exact:true}).selectOption(fixture.materialId);
  await form.getByLabel('Количество',{exact:true}).fill('3');
  await form.getByLabel('Статус',{exact:true}).selectOption('done');
 };
 const save=async date=>{
  await form.getByLabel('Дата',{exact:true}).fill(date);
  await form.getByRole('button',{name:'✓ Сохранить',exact:true}).click();
  await expect(form).toHaveCount(0);
 };
 const balances=()=>page.evaluate(({materialId,location,main,custom})=>{
  const journal=window.otStockJournal(),report=window.otStockReport(journal,window.otMaterialCore.read().items);
  const row=report.rows.find(row=>row.id===materialId);
  return {issues:report.issues,qty:row.qty,value:row.value,brigade:row.locations[location]??0,
   main:row.locations[main]??0,custom:row.locations[custom]??0,cash:window.otCompanyCash(),entries:journal.length};
 },{...fixture,main,custom});
 const expected={issues:[],qty:3,value:75,cash:fixture.cash};
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await openMove();
 expect(await to.locator('option').evaluateAll(options=>options.map(option=>option.value))).not.toContain(fixture.location);
 await expect(from.locator('option').filter({hasText:brigade.name})).toHaveAttribute('value',fixture.location);
 await from.selectOption(fixture.location);
 await to.selectOption({label:'Другое место'});
 await form.getByLabel('Название места назначения',{exact:true}).fill(custom);
 await save('2026-01-03');
 expect(await balances()).toEqual({...expected,brigade:0,main:0,custom:3,entries:3});
 await page.reload();
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await openMove();
 await from.selectOption({label:'Другое место'});
 await form.getByLabel('Название места отправления',{exact:true}).fill(custom);
 await to.selectOption({label:main});
 await save('2026-01-04');
 expect(await balances()).toEqual({...expected,brigade:0,main:3,custom:0,entries:4});
});

test('pending movement can be reassigned and confirmed once after its original brigade is archived',async({page})=>{
 const crews=[{id:'first',name:'Первая учебная бригада',members:[]},{id:'second',name:'Вторая учебная бригада',members:[]}];
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const movementId='pending-brigade-transfer';
 await page.addInitScript(crews=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[],journal:[]}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:crews}));
 },crews);
 await page.goto('http://127.0.0.1:8080/');
 const fixture=await page.evaluate(({crews,movementId})=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const purchase={id:'pending-stock-receipt',kind:'purchase',qty:3,unit:material.unit,price:25,amount:75,
   done:true,paid:true,location:'Основной склад',date:'2026-01-01',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,material.id,null)});
  const move=window.OtObjectStock.movement({id:movementId,material,unit:material.unit,qty:2,date:'2026-01-02',from:{type:'main'},to:{type:'brigade',id:crews[0].id}});
  window.otAddStockMove({...move,done:false});
  const dirs=window.otDirectoryAPI.read();dirs.brigadesV1[0].archived=true;
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(dirs));
  return {materialId:material.id,materialName:material.name,oldKey:move.toLocation,newKey:window.OtObjectStock.brigadeLocation(crews[1].id)};
 },{crews,movementId});
 const read=()=>page.evaluate(({materialId,oldKey,newKey})=>{
  const journal=window.otStockJournal(),report=window.otStockReport(journal,window.otMaterialCore.read().items);
  const row=report.rows.find(row=>row.id===materialId);
  return {moves:journal.filter(t=>t.kind==='stockMove').map(t=>({id:t.id,to:t.toLocation,done:t.done})),issues:report.issues,
   main:row.locations['Основной склад']??0,old:row.locations[oldKey]??0,current:row.locations[newKey]??0,qty:row.qty,value:row.value};
 },fixture);
 const panel=page.locator('#ot-module-page'),card=page.locator('#az-modal');
 const journal=panel.getByRole('button',{name:'Транзакции '+fixture.materialName,exact:true});
 const openCard=async()=>{
  if(await journal.getAttribute('aria-expanded')!=='true')await journal.click();
  expect(errors).toEqual([]);
  await panel.locator('.ot-stock-journal-row').filter({hasText:'Перемещение'}).click();
  await expect(card).toHaveClass(/az-visible/);
 };
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await panel.locator('summary').filter({hasText:/^Перемещения$/}).click();
 const initial=await read();
 const rejected=page.waitForEvent('dialog').then(async alert=>{const message=alert.message();await alert.accept();return message;});
 await panel.getByRole('button',{name:'✓ Подтвердить',exact:true}).click();
 expect(await rejected).toMatch(/бригад/i);
 expect(await read()).toEqual(initial);
 await openCard();
 const recipient=card.getByLabel('Куда',{exact:true});
 await expect(recipient).toHaveValue(fixture.oldKey);
 await expect(recipient.getByRole('option',{name:/Первая учебная бригада/})).toBeDisabled();
 await recipient.selectOption({label:'Бригада · '+crews[1].name});
 await card.locator('#ot-warehouse-save').click();
 await expect(card).not.toHaveClass(/az-visible/);
 const physical={issues:[],qty:3,value:75,old:0};
 expect(await read()).toEqual({...physical,main:3,current:0,moves:[{id:movementId,to:fixture.newKey,done:false}]});
 await openCard();
 await expect(recipient).toHaveValue(fixture.newKey);
 await card.locator('.az-status-button').click();
 await card.locator('#ot-warehouse-save').click();
 await expect(card).not.toHaveClass(/az-visible/);
 expect(await read()).toEqual({...physical,main:1,current:2,moves:[{id:movementId,to:fixture.newKey,done:true}]});
});

test('warehouse cannot post a movement to a brigade no longer in the directory',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1',dirKey='otkos31_tx_directories_v1';
 const crew={id:'missing-move-crew',name:'Учебная бригада',members:[]};
 await page.addInitScript(({key,dirKey,crew})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[],journal:[]}));
  localStorage.setItem(dirKey,JSON.stringify({brigadesV1:[crew]}));
 },{key,dirKey,crew});
 await page.goto('http://127.0.0.1:8080/');
 const expected=await page.evaluate(({key,dirKey,crew})=>{
  const material=window.otMaterialCore.read().items.find(m=>window.otMaterialCore.units(m).some(u=>u.factor===1&&u.name===m.unit));
  const main='Основной склад', date='2026-01-02';
  const purchase={id:'missing-crew-purchase',kind:'purchase',qty:4,unit:material.unit,price:25,amount:100,
   done:true,paid:true,location:main,date,account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...purchase,...window.otMaterialCore.bind(purchase,material.id,null)});
  const move=window.OtObjectStock.movement({id:'missing-crew-pending',material,unit:material.unit,qty:1,
   date,from:{type:'main'},to:{type:'brigade',id:crew.id}});
  window.otAddStockMove({...move,done:false});
  const dirs=window.otDirectoryAPI.read();
  window.otStorage.setItem(dirKey,JSON.stringify({...dirs,brigadesV1:[]}));
  return {journal:window.otStockJournal(),raw:window.otStorage.getItem(key),move,materialId:material.id,main};
 },{key,dirKey,crew});
 const read=()=>page.evaluate(key=>({journal:window.otStockJournal(),raw:window.otStorage.getItem(key)}),key);
 const panel=page.locator('#ot-module-page');
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await panel.locator('summary').filter({hasText:/^Перемещения$/}).click();
 const alert=page.waitForEvent('dialog',{timeout:3000}).then(async d=>{const message=d.message();await d.dismiss();return message;},()=>null);
 await panel.getByRole('button',{name:'✓ Подтвердить',exact:true}).click();
 expect(await read()).toEqual({journal:expected.journal,raw:expected.raw});
 expect(await alert).toMatch(/бригад.*недоступ/i);
 const errors=await page.evaluate(move=>{
  const attempts=[()=>window.otAddStockMove({...move,id:'missing-crew-new'}),
   ()=>window.otConfirmWarehouseEntry(move.id,true)];
  return attempts.map(run=>{try{run();return null;}catch(e){return e.message;}});
 },expected.move);
 expect(errors).toEqual([expect.stringMatching(/бригад.*недоступ/i),expect.stringMatching(/бригад.*недоступ/i)]);
 expect(await read()).toEqual({journal:expected.journal,raw:expected.raw});
 await page.evaluate(id=>window.otOpenWarehouseCard(id),expected.move.id);
 const card=page.locator('#az-modal');
 await card.getByLabel('Куда',{exact:true}).selectOption({label:'Другое место'});
 await card.getByLabel('Название места назначения',{exact:true}).fill('Учебная кладовая');
 await card.locator('.az-status-button').click();
 await card.locator('#ot-warehouse-save').click();
 await expect(card).not.toHaveClass(/az-visible/);
 const result=await page.evaluate(({move,main,materialId})=>{
  let repeat;try{window.otConfirmStockMove(move.id);}catch(e){repeat=e.message;}
  const journal=window.otStockJournal(),report=window.otStockReport(journal,window.otMaterialCore.read().items);
  const row=report.rows.find(x=>x.id===materialId);
  return {repeat,journal,issues:report.issues,qty:row.qty,value:row.value,main:row.locations[main],
   custom:row.locations['Учебная кладовая'],cash:window.otCompanyCash().purchases};
 },expected);
 expect(result.repeat).toMatch(/недоступно/i);
 expect(result.journal).toEqual([expected.journal[0],{...expected.journal[1],toLocation:'Учебная кладовая',done:true}]);
 expect(result).toMatchObject({issues:[],qty:4,value:100,main:3,custom:1,cash:100});
 await page.reload();
 expect((await read()).journal).toEqual(result.journal);
});
