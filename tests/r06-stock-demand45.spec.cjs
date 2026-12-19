'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад';
const item={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const foam={id:'foam',name:'Пена',unit:'баллон'};
const source=(m,id)=>({date,id,materialId:m.id,name:m.name,unit:m.unit,materialBaseUnit:m.unit,materialFactor:1,location,qty:3,price:100,amount:300});
const plan=(m,id)=>({...source(m,'plan-'+m.id+id),kind:'materialPlan',orderId:id,done:false,paid:false});
const purchase=id=>({...source(item,'buy-'+id),kind:'purchase',orderId:null,procurementOrderIdV1:id,
 counterparty:'Учебный поставщик',account:'Наличные',paid:true,done:true,stockReceived:false,
 stockReceiptsV1:[{id:'del-'+id,qty:2,date}]});
const journal=page=>page.evaluate(()=>window.otStockJournal());
async function start(page,{both=false,unlinked=false}={}){
 const orders=['root','a','b'].map(id=>({id,name:both?'Секция':'Секция '+id,parent:id==='root'?null:'root',status:'В работе',date}));
 const rows=[purchase('a'),purchase('b'),plan(foam,'a'),plan(item,'a'),plan(item,'b')];
 if(unlinked)rows.push({id:'missing',name:'Старая позиция',unit:'баллон',qty:1,price:50,amount:50,date,location,
  kind:'purchase',orderId:null,stockReceived:false,account:'Наличные',paid:false,done:false});
 if(both)for(const t of rows.filter(t=>t.kind==='materialPlan'&&t.materialId===item.id))Object.assign(t,{qty:4,amount:400});
 await page.addInitScript(({orders,rows,item,foam})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal:rows}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item,foam]}));
 },{orders,rows,item,foam});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const stock=page.locator('#ot-module-page');
 const needs=stock.locator('summary').filter({hasText:/^Потребность в закупках/}).locator('..');
 const sill=needs.locator('summary').filter({hasText:/^Подоконник ПВХ/}).locator('..');
 return {stock,needs,sill};
}

test('Возврат поставщику и следующая поставка сразу обновляют потребность, сохраняя фильтры и раскрытые узлы',async({page})=>{
 const {stock,needs,sill}=await start(page);
 await needs.locator(':scope > summary').tap();
 await sill.locator('summary').tap();
 const search=stock.getByLabel('Поиск материала'),filter=stock.getByLabel('Фильтр остатков');
 await search.fill('подок');
 await filter.selectOption('positive');
 const history=stock.getByRole('button',{name:'Транзакции Подоконник ПВХ'});
 await history.tap();
 const buyA=stock.locator('.ot-stock-journal-row').filter({hasText:'Закупка'}).filter({hasText:'Секция a'});
 await buyA.tap();
 const modal=page.locator('#az-modal');
 await modal.getByText('Вернуть поставщику',{exact:true}).tap();
 await modal.getByLabel('Количество к возврату').fill('1');
 await modal.getByLabel('Причина возврата').fill('Излишек');
 page.once('dialog',d=>d.accept());
 await modal.getByRole('button',{name:'Провести возврат'}).tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 await expect(stock.locator('.ot-material-name').filter({hasText:item.name})).toContainText('Дефицит: 1 п.м.');
 await expect(needs.locator(':scope > summary')).toHaveText('Потребность в закупках · 2');
 await expect(sill.getByRole('button',{name:'Секция a · 1 п.м.'})).toBeVisible();
 await expect(sill.getByText('Остаток: 3 п.м.')).toBeVisible();
 await expect(sill.getByText('Ожидается: 2 п.м.')).toBeVisible();
 await buyA.tap();
 await modal.getByLabel('Получено на склад',{exact:true}).check();
 await modal.locator('#ot-warehouse-save').tap();
 await expect(modal).not.toHaveClass(/az-visible/);
 await expect(sill.getByText('Остаток: 4 п.м.')).toBeVisible();
 await expect(sill.getByText('Ожидается: 1 п.м.')).toBeVisible();
 await expect(sill.getByText('Дефицит: 1 п.м.')).toBeVisible();
 await expect(sill.getByRole('button')).toHaveCount(1);
 await expect(needs.locator('details[open]')).toHaveCount(1);
 await expect(history).toHaveAttribute('aria-expanded','true');
 await expect(search).toHaveValue('подок');
 await expect(filter).toHaveValue('positive');
 const entries=await journal(page);
 expect(entries.filter(t=>t.kind==='supplierReturn')).toHaveLength(1);
 await page.reload();
 expect(await journal(page)).toEqual(entries);
});

test('«Закупить по потребности» для подоконника открывает выбор подпроекта без создания общей закупки',async({page})=>{
 const {stock,sill}=await start(page,{both:true});
 const before=await journal(page);
 await stock.getByRole('button',{name:'Меню Подоконник ПВХ'}).tap();
 await stock.getByRole('button',{name:'Закупить по потребности'}).tap();
 await expect(stock.locator('.ot-ux07-purchase')).toHaveCount(0);
 await expect(sill.getByRole('button')).toHaveText(['Секция · № a · 1 п.м.','Секция · № b · 1 п.м.']);
 await sill.getByRole('button',{name:/№ b/}).tap();
 await expect(page.locator('#ot-order-card')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>window.otSupplyCardActive('b'))).toBe(true);
 expect(await journal(page)).toEqual(before);
});

test('«Закупить по потребности» для обычного материала оставляет доступным заказ на склад',async({page})=>{
 const {stock}=await start(page);
 const before=await journal(page);
 await stock.getByRole('button',{name:'Меню Пена'}).tap();
 await stock.getByRole('button',{name:'Закупить по потребности'}).tap();
 await expect(stock.getByLabel('Материал',{exact:true})).toHaveValue(foam.id);
 await expect(stock.getByLabel('Количество',{exact:true})).toHaveValue('3');
 expect(await journal(page)).toEqual(before);
});

test('Приёмка не теряет выбранную привязку старой позиции и не раскрывает закрытый раздел',async({page})=>{
 const {needs,sill}=await start(page,{unlinked:true});
 await needs.locator(':scope > summary').tap();
 const selection=needs.getByRole('combobox',{includeHidden:true});
 await selection.selectOption(foam.id);
 await needs.locator(':scope > summary').tap();
 await page.evaluate(date=>window.otConfirmWarehouseEntry('buy-a',{
  receive:true,receiveQty:1,receiveOn:date,expectedReceived:2,receiptId:'last-a'
 }),date);
 await expect(needs).toHaveJSProperty('open',false);
 await expect(sill).toHaveJSProperty('open',false);
 await expect(selection).toHaveValue(foam.id);
 await expect(sill).toContainText('Ожидается: 1 п.м.');
 expect((await journal(page)).find(t=>t.id==='missing').materialId).toBeUndefined();
});
