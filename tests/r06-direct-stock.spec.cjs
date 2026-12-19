'use strict';
const {test,expect}=require('@playwright/test');
const date='2026-01-03',location='Основной склад';
const sill={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const film={id:'film',name:'LG W01',usageNormV1:{role:'lamination'},unit:'м²'};
const foam={id:'foam',name:'Пена',unit:'бал.'};
const purchase=(m,id,owner,qty,price,extra={})=>({
 id,kind:'purchase',orderId:null,procurementOrderIdV1:owner,qty,unit:m.unit,price,amount:qty*price,done:false,paid:false,
 materialId:m.id,materialFactor:1,materialBaseUnit:m.unit,name:m.name,stockReceived:true,stockReceivedOn:date,account:'Наличные',
 location,counterparty:'Учебный поставщик',date,...extra
});
async function open(page,m,journal){
 const w={id:'w',orderId:'a',kind:'accrual',name:'Монтаж',amount:2000,price:1000,qty:2,unit:'п/м',done:false,date};
 const need={id:'need',orderId:'a',kind:'materialPlan',name:m.name,materialId:m.id,unit:m.unit,price:100,qty:2,amount:200,done:false,date};
 const orders=['a','b'].map(id=>({id,name:'Заказ '+id,status:'В работе',date,parent:null}));
 await page.setViewportSize({width:360,height:800});
 await page.addInitScript(({m,orders,journal})=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:11,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[m],brigadesV1:[{id:'crew',name:'А',members:['Монтажник']}]}));
 },{m,orders,journal:[...journal,w,need]});
 await page.goto('http://127.0.0.1:8080/');
}
const read=page=>page.evaluate(()=>window.otStockJournal());
const post=(page,m,id,orderId,qty,when=date)=>page.evaluate(input=>window.otPostStockOut(input),
 {id,orderId,materialId:m.id,qty,unit:m.unit,location,date:when});
const stock=page=>page.evaluate(()=>{
 const report=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
 return {rows:report.rows,issues:report.issues};
});
async function stage(page){
 await page.locator('[data-orders-open="a"]').click();
 await page.getByRole('tab',{name:'Ход работ',exact:true}).click();
 const panel=page.locator('#oc-progress'),form=page.locator('dialog.ot-stage');
 await panel.locator('.r06-work-row').first().click();
 await panel.locator('[data-progress-fact]').first().fill('2');
 await page.getByRole('button',{name:'Отметить этап',exact:true}).click();
 if(await form.getByLabel('Бригада',{exact:true}).isVisible())await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 await form.getByLabel('Тариф этапа').fill('100');
 return form;
}
test('Direct order stock is capped in the stage and priced at its own unpaid receipts',async({page})=>{
 await open(page,sill,[purchase(sill,'pb','b',2,300),purchase(sill,'pa','a',2,100)]);
 const form=await stage(page);
 await form.getByRole('button',{name:'Заполнить по спецификации'}).click();
 const field=form.getByLabel(/Основной склад: Подоконник/);
 await expect(field).toHaveAttribute('max','2');
 await expect(field).toHaveValue('2');
 page.on('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(form).toHaveCount(0);
 await page.reload();
 const issued=(await read(page)).find(t=>t.kind==='stockOut');
 expect(issued).toMatchObject({orderId:'a',amount:200,stockCost:200,qty:2,orderStockCostV1:true});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:2,value:600}]});
 expect(await page.evaluate(()=>window.otJointAnalytics('a').summary.currentProfit)).toBe(1600);
});
test('Common and foreign direct purchases are unavailable both on the form and on manual post',async({page})=>{
 await open(page,sill,[purchase(sill,'pb','b',2,300),purchase(sill,'common',null,2,200)]);
 const form=await stage(page);
 await expect(form.getByLabel(/Основной склад: Подоконник/)).toHaveCount(0);
 await expect(form).toContainText('нет остатка для этого заказа');
 const before=await read(page);
 await expect(post(page,sill,'x','a',1)).rejects.toThrow(/для этого заказа/);
 expect(await read(page)).toEqual(before);
});
test('Only delivered film is available, net of consumption and returns, even across a reload',async({page})=>{
 const pending=purchase(film,'pa','a',2,110,{amount:200,grossAmount:220,discountAmount:20,
  stockReceived:false,stockReceivedOn:undefined,stockReceiptsV1:[{id:'r',qty:1,date:'2026-01-04'}]});
 await open(page,film,[purchase(film,'pb','b',3,300),pending]);
 await expect(post(page,film,'early','a',1)).rejects.toThrow(/для этого заказа/);
 const day='2026-01-05';
 await expect(post(page,film,'excess','a',2,day)).rejects.toThrow(/для этого заказа/);
 expect(await post(page,film,'first','a',1,day)).toMatchObject({stockCost:100});
 await page.evaluate(({day,location})=>window.otReturnStock('first',0.5,location,day,'Возврат'),{day,location});
 await page.reload();
 await expect(post(page,film,'excess2','a',1,day)).rejects.toThrow(/для этого заказа/);
 expect(await post(page,film,'again','a',0.5,day)).toMatchObject({stockCost:50});
 expect(await post(page,film,'second','b',3,day)).toMatchObject({stockCost:900});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:0,value:0}]});
});
const legacyIssue=cost=>({id:'old',kind:'stockOut',orderId:'a',done:true,paid:false,qty:1,price:cost,stockCost:cost,amount:cost,location,date,
 name:sill.name,materialId:sill.id,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1});
test('An order averages its own remaining receipts, with unmodified historical costs',async({page})=>{
 const a=purchase(sill,'pa','a',2,100),b=purchase(sill,'pb','b',2,300);
 const historical=legacyIssue(100);
 await open(page,sill,[a,historical,b,purchase(sill,'a2','a',2,160)]);
 expect(await post(page,sill,'x','a',3)).toMatchObject({stockCost:420});
 expect((await read(page)).find(t=>t.id==='old')).toEqual(historical);
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:2,value:600}]});
});
test('Supplier reversals cannot consume another direct order balance and preserve the cash reversal',async({page})=>{
 const paid={done:true,paid:true};
 await open(page,sill,[purchase(sill,'pb','b',2,300,paid),purchase(sill,'pa','a',2,100,paid)]);
 await post(page,sill,'first','a',1);
 const reverse=purchaseId=>page.evaluate(input=>window.otReversePurchase(input),{id:'undo',paymentId:'money',purchaseId,location,date,reason:'Сторно'});
 const before=await read(page);
 await expect(reverse('pa')).rejects.toThrow(/для этого заказа/);
 expect(await read(page)).toEqual(before);
 expect(await reverse('pb')).toMatchObject([{stockCost:600,amount:600,valuationDifference:0},{amount:600}]);
 await page.reload();
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:1,value:100}]});
});
test('Regular inventory still uses company-wide weighted cost',async({page})=>{
 await open(page,foam,[purchase(foam,'pb','b',2,300),purchase(foam,'pa','a',2,100)]);
 expect(await post(page,foam,'first','a',3)).toMatchObject({stockCost:600});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:1,value:200}]});
});
test('A legacy pooled valuation remains immutable and cannot turn the next issue into a free item',async({page})=>{
 const old=legacyIssue(200);
 await open(page,sill,[purchase(sill,'pa','a',2,100),purchase(sill,'pb','b',2,300),old]);
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:3,value:600}]});
 const before=await read(page);
 await expect(post(page,sill,'free','a',1)).rejects.toThrow(/Сверьте стоимость/);
 expect(await read(page)).toEqual(before);
 await page.evaluate(({date,location})=>window.otReturnStock('old',1,location,date,'Возврат'),{date,location});
 expect(await post(page,sill,'correct','a',2)).toMatchObject({stockCost:200});
 expect((await read(page)).find(t=>t.id==='old')).toEqual(old);
});
test('Direct stock follows a move, cannot be drawn twice or taken from another location',async({page})=>{
 const transfer={id:'move',kind:'stockMove',orderId:null,orderMoveV1:'a',location,toLocation:'object:a',qty:1,date,
  materialId:sill.id,materialBaseUnit:sill.unit,unit:sill.unit,name:sill.name,materialFactor:1,paid:false,done:true,amount:0,price:0};
 await open(page,sill,[purchase(sill,'pa','a',2,100),purchase(sill,'pb','b',2,300)]);
 await page.evaluate(t=>window.otAddStockMove(t),transfer);
 const form=await stage(page);
 await expect(form.getByLabel(/Основной склад: Подоконник/)).toHaveAttribute('max','1');
 await expect(form.getByLabel(/На объекте: Подоконник/)).toHaveAttribute('max','1');
 await expect(post(page,sill,'wrong-place','a',2)).rejects.toThrow(/для этого заказа/);
 await page.evaluate(date=>window.otReverseStockMove('move',date,'Исправление'),date);
 expect(await post(page,sill,'correct','a',2)).toMatchObject({stockCost:200});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:2,value:600}]});
});
test('Supplier credit is separate from the direct order weighted valuation of its own stock',async({page})=>{
 const paid={done:true,paid:true};
 await open(page,sill,[purchase(sill,'pb','b',2,500),purchase(sill,'pa','a',2,100,paid),purchase(sill,'pa2','a',2,300)]);
 const back=await page.evaluate(input=>window.otReturnToSupplier(input),{
  id:'back',purchaseId:'pa',qty:1,unit:sill.unit,location,date,reason:'Возврат'
 });
 expect(back).toMatchObject({amount:100,stockCost:200,valuationDifference:-100,orderStockCostV1:true});
 await page.reload();
 expect(await post(page,sill,'after-return','a',3)).toMatchObject({stockCost:600});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:2,value:1000}]});
});
test('Backdating a new issue cannot displace an immutable earlier posting from the same receipt',async({page})=>{
 const old={...legacyIssue(100),date:'2026-01-05'};
 await open(page,sill,[purchase(sill,'pb','b',2,200),purchase(sill,'pa','a',1,100),old]);
 const before=await read(page);
 await expect(post(page,sill,'early','a',1)).rejects.toThrow(/Сверьте остаток заказа/);
 expect(await read(page)).toEqual(before);
});
for(const restored of [false,true])test('Backdated transfer cannot displace legacy address consumption'+(restored?' after a later return':''),async({page})=>{
 const old={...legacyIssue(100),qty:2,amount:200,stockCost:200,date:'2026-01-05'};
 const history=[purchase(sill,'pa','a',2,100),purchase(sill,'pb','b',2,100),old];
 if(restored){const {stockCost,...base}=old;history.push({...base,id:'returned',kind:'stockReturn',returnOf:'old',
  amount:-200,date:'2026-01-06',comment:'Возврат'});}
 await open(page,sill,history);
 const move={id:'move',kind:'stockMove',orderId:null,orderMoveV1:'a',location,toLocation:'object:a',qty:1,
  date:'2026-01-04',materialId:sill.id,materialBaseUnit:sill.unit,unit:sill.unit,name:sill.name,
  materialFactor:1,paid:false,done:true,amount:0,price:0};
 const before=await read(page);
 await expect(page.evaluate(t=>window.otAddStockMove(t),move)).rejects.toThrow(/Сверьте дату и заказ перемещения/);
 expect(await read(page)).toEqual(before);
 await page.reload();
 expect(await read(page)).toEqual(before);
 await page.evaluate(t=>window.otAddStockMove(t),{...move,orderMoveV1:'b',toLocation:'object:b'});
 expect((await read(page)).find(x=>x.id==='old')).toEqual(old);
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:restored?4:2,value:restored?400:200}]});
});

const singleMove=(done=true)=>({id:'sole',kind:'stockMove',orderId:null,location,toLocation:'object:a',qty:1,
 date:'2026-01-05',materialId:sill.id,materialBaseUnit:sill.unit,unit:sill.unit,name:sill.name,
 materialFactor:1,paid:false,done,amount:0,price:0});
const laterDelivery=()=>purchase(sill,'pb','b',2,300,{date:'2026-01-04',stockReceivedOn:'2026-01-04'});
for(const pending of [false,true])test('P0 single-owner transfer survives a late receipt'+(pending?' while pending':''),async({page})=>{
 await open(page,sill,[purchase(sill,'pa','a',2,100)]);
 await page.evaluate(t=>window.otAddStockMove(t),singleMove(!pending));
 await page.reload();
 expect((await read(page)).find(t=>t.id==='sole')).toMatchObject({orderMoveV1:'a'});
 await page.evaluate(t=>window.otAddStockPurchase(t),laterDelivery());
 if(pending)await page.evaluate(()=>window.otConfirmStockMove('sole'));
 await page.reload();
 const actual=await page.evaluate(()=>{
  const r=window.otStockReport(window.otStockJournal(),window.otMaterialCore.read().items);
  return [...r.directStock.get('sill')].map(([id,v])=>[id,v.locations]);
 });
 expect(actual).toEqual([['a',{[location]:1,'object:a':1}],['b',{[location]:2}]]);
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:4,value:800}]});
 await page.evaluate(()=>window.otReverseStockMove('sole','2026-01-06','Возврат А'));
 expect((await read(page)).find(t=>t.correctionOf==='sole')).toMatchObject({orderMoveV1:'a'});
});
test('P0 reversal cannot borrow a second order’s stock, including a legacy move',async({page})=>{
 const original=singleMove();
 await open(page,sill,[purchase(sill,'pa','a',2,100),original]);
 const use=(id,orderId,date)=>page.evaluate(input=>window.otPostStockOut(input),
  {id,orderId,date,materialId:sill.id,unit:sill.unit,qty:1,location:'object:a'});
 await use('used-a','a','2026-01-06');
 await page.evaluate(t=>window.otAddStockPurchase(t),purchase(sill,'pb','b',2,300,{date:'2026-01-07',stockReceivedOn:'2026-01-07'}));
 await page.evaluate(t=>window.otAddStockMove(t),{...original,id:'b-move',orderMoveV1:'b',date:'2026-01-08'});
 const before=await read(page);
 await expect(page.evaluate(()=>window.otReverseStockMove('sole','2026-01-09','Отмена А'))).rejects.toThrow(/заказ|остаток/i);
 await page.reload();expect(await read(page)).toEqual(before);
 await use('used-b','b','2026-01-09');
 expect((await read(page)).find(t=>t.id==='used-b')).toMatchObject({stockCost:300});
 expect((await read(page)).find(t=>t.id==='sole')).toEqual(original);
});
test('P0 no backdated issue, supplier return or reversal may consume an earlier legacy issue after its full return',async({page})=>{
 const old={...legacyIssue(100),qty:2,amount:200,stockCost:200,date:'2026-01-05'};
 const {stockCost,...base}=old;
 await open(page,sill,[purchase(sill,'pa','a',2,100,{done:true,paid:true}),purchase(sill,'pb','b',2,100),old,
  {...base,id:'returned',kind:'stockReturn',returnOf:'old',amount:-200,date:'2026-01-06',comment:'Возврат'}]);
 const before=await read(page),when='2026-01-04';
 await expect(post(page,sill,'early','a',1,when)).rejects.toThrow(/Сверьте остаток заказа/);
 const terms={purchaseId:'pa',date:when,location,reason:'Проверка'};
 await expect(page.evaluate(i=>window.otReturnToSupplier(i),{...terms,id:'back',qty:1,unit:sill.unit})).rejects.toThrow(/Сверьте остаток заказа/);
 await expect(page.evaluate(i=>window.otReversePurchase(i),{...terms,id:'reverse',paymentId:'money'})).rejects.toThrow(/Сверьте остаток заказа/);
 expect(await read(page)).toEqual(before);
 await page.reload();expect(await read(page)).toEqual(before);
 await post(page,sill,'after-return','a',1,'2026-01-07');
});

test('Saving a comment keeps historical stock amounts without a frozen cost',async({page})=>{
 const receipt=purchase(foam,'receipt',null,2,100);
 delete receipt.procurementOrderIdV1;
 const issue={id:'legacy',kind:'stockOut',orderId:'a',done:true,paid:false,qty:1,price:80,amount:80,location,
  date:'2026-01-04',name:foam.name,materialId:foam.id,unit:foam.unit,materialBaseUnit:foam.unit,materialFactor:1};
 await open(page,foam,[receipt,issue]);
 await page.locator('[data-orders-open=a]').click();
 const before=await read(page);
 expect(before.find(t=>t.id===issue.id)).toEqual(issue);
 await page.locator('#r06-pass>summary').click();
 await page.locator('#oc-order-note').fill('Только заметка');
 await page.locator('#oc-note-save').click();
 await expect(page.locator('#oc-note-message')).toContainText('сохранено');
 expect(await read(page)).toEqual(before);
 await page.reload();
 expect(await read(page)).toEqual(before);
});

test('Backdated transfer offers the orders holding stock at that location and date, including partial deliveries',async({page})=>{
 const parts=purchase(sill,'pb','b',2,300,{stockReceivedOn:'2026-01-06',stockReceiptsV1:[
  {id:'part1',qty:1,date},{id:'part2',qty:1,date:'2026-01-06'}]});
 await open(page,sill,[purchase(sill,'pa','a',2,100),parts,{...legacyIssue(100),qty:2,amount:200,stockCost:200,date:'2026-01-05'}]);
 const panel=page.locator('#ot-module-page');
 await page.locator('#ot-module-nav [data-module=stock]').click();
 await panel.getByRole('button',{name:'Меню Подоконник ПВХ'}).click();
 await panel.getByRole('button',{name:'Переместить материал'}).click();
 const owner=panel.getByLabel('Заказ закупки');
 await expect(owner).toHaveCount(0);
 await panel.getByLabel('Количество',{exact:true}).fill('1');
 await panel.getByLabel('Куда',{exact:true}).selectOption('custom');
 await panel.getByLabel('Название места назначения').fill('объект Б');
 await panel.getByLabel('Дата',{exact:true}).fill('2026-01-04');
 await expect(owner).toContainText('Заказ b · 1',{timeout:1500});
 await panel.getByLabel('Статус',{exact:true}).selectOption('done');
 const save=panel.getByRole('button',{name:'✓ Сохранить'});
 const before=await read(page);
 await save.click();expect(await read(page)).toEqual(before);
 await owner.selectOption(JSON.stringify('b'));await save.click();
 await page.reload();
 const journal=await read(page);
 expect(journal).toHaveLength(before.length+1);
 expect(journal.at(-1)).toMatchObject({kind:'stockMove',orderMoveV1:'b',qty:1,date:'2026-01-04'});
 expect(await stock(page)).toMatchObject({issues:[],rows:[{qty:2,value:600}]});
});
