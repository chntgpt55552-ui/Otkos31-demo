'use strict';
const {test,expect}=require('@playwright/test');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
const date='2026-03-08',location='Основной склад';
const m={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const props={materialId:m.id,unit:m.unit,name:m.name,materialBaseUnit:m.unit,materialFactor:1,location,date,paid:false,orderId:null};
const order=(id,name,parent='root')=>({id,name,parent,date,status:'В работе'});
const purchase=(id,price)=>({...props,kind:'purchase',qty:2,id:'p'+id,price,amount:2*price,done:false,stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик',procurementOrderIdV1:id});
async function open(page,same=false,moves=[]){
 const orders=[order('root','Учебный проект',null),order('a','Секция А'),order('b',same?'Секция А':'Секция Б')];
 const journal=[purchase('a',100),purchase('b',300),...moves];
 await page.addInitScript(({m,orders,journal})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[m]}));
 },{m,orders,journal});
 await page.goto('http://127.0.0.1:8080/');
}
const read=page=>page.evaluate(()=>window.otStockJournal());
async function form(page){
 const panel=page.locator('#ot-module-page');
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 await panel.getByRole('button',{name:'Меню Подоконник ПВХ'}).tap();
 await panel.getByRole('button',{name:'Переместить материал'}).tap();
 return panel;
}
test('Одинаковые названия подпроектов различимы при выборе партии',async({page})=>{
 await open(page,true);
 const panel=await form(page);
 const options=await panel.getByLabel('Заказ закупки').locator('option').allTextContents();
 expect(new Set(options).size).toBe(3);
});
test('Журнал перемещений показывает адресные подпроекты',async({page})=>{
 const moves=['a','b'].map(owner=>({...props,kind:'stockMove',orderMoveV1:owner,id:'m'+owner,qty:1,price:0,amount:0,toLocation:'База',done:true}));
 await open(page,false,moves);
 await page.reload();
 await page.locator('#ot-module-nav [data-module=stock]').tap();
 const panel=page.locator('#ot-module-page');
 const summary=panel.locator('summary').filter({hasText:/^Перемещения/});
 if(await summary.count())await summary.first().tap();
 await expect(summary.locator('..')).toContainText('Секция А',{timeout:1000});
 await expect(summary.locator('..')).toContainText('Секция Б',{timeout:1000});
});
test('Две адресные партии сохраняют цены и владельцев при доставке на объекты и возврате после перезапуска',async({page})=>{
 await open(page);
 const move=async(owner,back=false)=>{
  const panel=await form(page);
  const from=panel.getByLabel('Откуда',{exact:true}),to=panel.getByLabel('Куда',{exact:true});
  const site='object:'+owner;
  const target=back?from:to;
  expect(await target.locator('option').evaluateAll(options=>options.map(o=>o.value))).toContain(site);
  await target.selectOption(site);
  if(back)await to.selectOption(location);
  const select=panel.getByLabel('Заказ закупки');
  await panel.getByLabel('Дата',{exact:true}).fill(date);
  if(await select.count())await select.selectOption(JSON.stringify(owner));
  await panel.getByLabel('Количество',{exact:true}).fill('1.5');
  await panel.getByLabel('Статус',{exact:true}).selectOption('done');
  await panel.getByRole('button',{name:'✓ Сохранить',exact:true}).tap();
  await expect(panel.locator('.ot-ux07-move')).toHaveCount(0);
  await page.reload();
  expect((await read(page)).at(-1)).toMatchObject({kind:'stockMove',done:true,orderMoveV1:owner,qty:1.5,location:back?site:location,toLocation:back?location:site});
 };
 const balances=()=>page.evaluate(()=>{
  const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  const stock=report.directStock.get('sill');
  const part=id=>{const x=stock.get(id);return [x.cents,x.locations['Основной склад'],x.locations['object:'+id]||0];};
  return {issues:report.issues,value:report.rows[0].value,a:part('a'),b:part('b'),cash:window.otCompanyCash()};
 });
 const before=await balances();
 expect(before).toMatchObject({issues:[],value:800,a:[20000,2,0],b:[60000,2,0]});
 await move('a');await move('b');
 expect(await balances()).toEqual({...before,a:[20000,.5,1.5],b:[60000,.5,1.5]});
 await move('a',true);
 expect(await balances()).toEqual({...before,b:[60000,.5,1.5]});
 await move('b',true);
 expect(await balances()).toEqual(before);
 expect(await read(page)).toHaveLength(6);
});
