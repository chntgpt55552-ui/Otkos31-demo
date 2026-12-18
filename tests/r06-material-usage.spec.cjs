const {test,expect}=require('@playwright/test');
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
const button=(p,name)=>p.getByRole('button',{name,exact:true});
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});

for(const sample of [
 {name:'повтор позиции',costs:[['баллон',2,100],['баллон',1,100]],qty:3},
 {name:'разные единицы',costs:[['баллон',2,100],['мл',500,.2]],qty:3},
 {name:'ручное списание',costs:[['мл',1000,.2]],qty:2,manual:1}
])test('План и факт · '+sample.name,async({page})=>{
 await page.addInitScript(costs=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)!=null)return;
  const date='2026-01-03';
  const foam={id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500};
  const dir={materialsV1:[foam],counterparty:['Учебный поставщик'],
   brigadesV1:[{id:'crew',name:'Бригада 1',members:['Монтажник']}]};
  const order={id:'a',name:'Учебный заказ',parent:null,date,counterparty:'Заказчик',status:'Просчёт',
   importedCostsV1:costs.map(r=>['Пена',...r]),quoteDraftsV1:{mode:'simple',vat:0,simple:[['Монтаж откосов','п.м.',2,1000]]}};
  const purchase={id:'p',kind:'purchase',orderId:null,qty:5,price:100,amount:500,done:false,paid:false,
   materialId:foam.id,materialFactor:1,materialBaseUnit:foam.unit,name:foam.name,unit:foam.unit,
   stockReceived:true,stockReceivedOn:date,account:'Наличные',location:'Основной склад',counterparty:dir.counterparty[0],date};
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(dir));
  localStorage.setItem(key,JSON.stringify({schemaVersion:11,devProjectsV1:true,orders:[order],journal:[purchase]}));
 },sample.costs);
 page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').tap();
 await page.locator('#ot-status-chips [data-value=all]').tap();
 await page.locator('[data-orders-open="a"]').tap();
 const progress=page.getByRole('tab',{name:'Ход работ',exact:true});
 await progress.tap();
 await button(page,'Передать в работу').tap();
 const plan=(await read(page)).journal.filter(t=>t.kind==='materialPlan');
 expect(plan).toHaveLength(sample.costs.length);
 expect(plan.map(t=>t.materialId)).toEqual(sample.costs.map(()=>'foam'));
 expect(plan.reduce((n,t)=>n+t.amount,0)).toBe(100*sample.qty);
 if(sample.manual){
  await page.evaluate(qty=>window.otPostStockOut({id:'manual',orderId:'a',materialId:'foam',qty,unit:'баллон',
   date:'2026-01-03',location:'Основной склад'}),sample.manual);
  await page.reload();await progress.tap();
 }
 const panel=page.locator('#oc-progress'),form=page.locator('dialog.ot-stage');
 await panel.locator('.r06-work-row').first().tap();
 await panel.locator('[data-progress-fact]').first().fill('2');
 await button(page,'Отметить этап').tap();
 const crew=form.getByLabel('Бригада',{exact:true});
 if(await crew.isVisible())await crew.selectOption('crew');
 await form.getByLabel('Тариф этапа').fill('100');
 for(let i=0;i<2;i++){
  await button(form,'Заполнить по спецификации').tap();
  await expect(form.getByLabel(/Основной склад:/)).toHaveValue(String(sample.qty-(sample.manual||0)));
 }
 await button(form,'Подтвердить и начислить').tap();
 await expect(form).toBeHidden();
 await page.reload();
 const issues=(await read(page)).journal.filter(t=>t.kind==='stockOut');
 expect(issues.reduce((n,t)=>n+t.qty,0)).toBe(sample.qty);
 expect(issues.reduce((n,t)=>n+t.amount,0)).toBe(sample.qty*100);
 expect(await page.evaluate(()=>window.otJointAnalytics('a').summary.currentProfit)).toBe(1800-sample.qty*100);
 expect(await page.evaluate(()=>window.OtConstructorJournal.expenseReview(window.otStockJournal(),'a'))).toBeNull();
 expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
});
