const {test,expect}=require('@playwright/test');
const supplier='Учебный поставщик';
const button=(node,name)=>node.getByRole('button',{name,exact:true});
const snapshot=page=>page.evaluate(()=>({db:window.otDatabaseSnapshot(),directory:window.otDirectoryAPI.read()}));
test.use({viewport:{width:320,height:680},hasTouch:true,isMobile:true});

async function open(page,{linked=true,priced=true}={}){
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(({supplier,linked,priced})=>{
  const rows=[['Сэндвич 1500×3000','лист'],['Пена SOUDAL','шт.'],['Cosmofen Plus','шт.'],
   ['Малярная лента','шт.'],['Мешки','шт.'],['F-профиль','шт.']];
  const order={id:'mobile',name:'Учебный заказ',parent:null,status:'В работе',
   importedCostsV1:rows.map(([name,unit])=>[name,unit,2,100])};
  const account=window.otAccountRegistry.options()[0].id;
  const items=linked?rows.map(([name,unit],i)=>({id:'m'+i,name,unit})):[];
  const offers=priced?items.map(m=>({materialId:m.id,unit:m.unit,supplier,price:250,discount:0,mode:'percent',account})):[];
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({counterparty:[supplier],materialsV1:items,purchaseOffers:offers}));
  window.otStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify({schemaVersion:10,devProjectsV1:true,orders:[order],journal:[]}));
 },{supplier,linked,priced});
 await page.reload();
 await page.locator('[data-orders-open="mobile"]').tap();
 await page.locator('[data-r06-go=materials]').tap();
 await page.locator(linked?'[data-r05-procure]:visible':'[data-stock-link]:visible').first().tap();
 const dlg=page.locator('dialog[open].r05-supply');
 if(linked)await dlg.getByLabel('Поставщик',{exact:true}).selectOption(supplier);
 return dlg;
}

for(const priced of [true,false])test('Повторный ввод поставщика сохраняет ручные цены '+(priced?'при наличии прайса':'без прайса'),async({page})=>{
 const dlg=await open(page,{priced}),prices=dlg.getByLabel('Цена, ₽');
 await expect(prices).toHaveCount(6);
 await expect(prices.first()).toHaveValue(priced?'250':'');
 for(const field of await prices.all())await field.fill('100');
 page.once('dialog',d=>d.accept(' '+supplier.toUpperCase()+' '));
 await button(dlg,'+ Поставщик').tap();
 await expect(dlg.getByLabel('Поставщик',{exact:true})).toHaveValue(supplier);
 for(const field of await prices.all())await expect(field).toHaveValue('100');
 await expect(dlg.locator('footer strong')).toHaveText('Итого 1 200,00 ₽');
 await button(dlg,'Создать заявку').tap();
 await expect(dlg).toContainText('Заявка создана');
 const {journal}= (await snapshot(page)).db;
 expect(journal).toHaveLength(6);
 for(const t of journal)expect(t).toMatchObject({counterparty:supplier,qty:2,price:100,amount:200,paid:false,stockReceived:false});
});

for(const linked of [true,false])test('Назад закрывает '+(linked?'поставщика и заявку по очереди':'привязку к складу')+' без записи',async({page})=>{
 const dlg=await open(page,{linked}),before=await snapshot(page),card=page.locator('#ot-order-card');
 const route=page.url();
 if(linked){
  await dlg.getByLabel('Цена, ₽').first().fill('101');
  page.once('dialog',d=>d.accept('Ещё один поставщик'));
  await button(dlg,'+ Поставщик').tap();
  await expect(page.locator('dialog[open]')).toHaveCount(2);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(dlg.getByLabel('Цена, ₽').first()).toHaveValue('101');
 }
 const save=await button(dlg,linked?'Создать заявку':'Добавить в справочник').elementHandle();
 await page.goBack();
 await expect(dlg).toHaveCount(0);
 await expect(card).toBeVisible();
 expect(page.url()).toBe(route);
 // A late event delivered to a detached button cannot commit its discarded draft.
 await save.evaluate(b=>b.click());
 expect(await snapshot(page)).toEqual(before);
 await page.locator('#oc-back').tap();
 await expect(card).toBeHidden();
 await save.evaluate(b=>b.click());
 expect(await snapshot(page)).toEqual(before);
});

test('На низком экране итог не закрывает поля цены, кнопка подтверждения доступна',async({page})=>{
 const dlg=await open(page),prices=dlg.getByLabel('Цена, ₽');
 await expect(prices).toHaveCount(6);
 for(const width of [320,390]){
  await page.setViewportSize({width,height:320});
  await dlg.evaluate(n=>n.scrollTop=0);
  for(const field of await prices.all()){
   await field.tap();
   await field.fill('100');
   await expect(field).toBeInViewport({ratio:1});
   const box=await field.boundingBox(),footer=await dlg.locator('footer').boundingBox();
   expect(box.y+box.height).toBeLessThanOrEqual(footer.y);
  }
 }
 await button(dlg,'Создать заявку').tap();
 await expect(dlg).toContainText('Заявка создана');
});
