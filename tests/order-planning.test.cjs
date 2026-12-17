const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const context={structuredClone};
runInNewContext(readFileSync('order-planning-shared.js','utf8'),context);
runInNewContext(readFileSync('order-planning.js','utf8'),context);
const {compare,finance,quote,terms}=context.OtOrderPlanning;
const adapt=rows=>({
 rows:rows.map(a=>({count:a[3]})),
 parts:rows.flatMap(([h,w,d,count],i)=>[['Левая',h],['Правая',h],['Верхняя',w]].map(([side,length])=>
  ({windowId:'Тип '+(i+1),finish:'white',side,length,depth:d,count}))),
});
test('materials overview reads the selected plan, separates sill geometry and never supplies unchecked quantities',()=>{
 const {materialsOverview,validateSills}=context.OtOrderPlanning;
 const spec=adapt([[1500,1000,250,2]]);
 spec.parts.forEach(p=>p.cutPlanningV1={useProfile:false});
 const plan=compare(spec,terms());
 const variant=plan.variants[1];
 const original=JSON.stringify(variant);
 const sills=validateSills([['Группа 1','Тестовый подоконник',1400,300,2],['Группа 2','Тестовый подоконник',1000,300,1],
  ['Группа 3','Тестовый подоконник',1600,400,1]]);
 const view=materialsOverview({variant,sills});
 assert.deepEqual(JSON.parse(JSON.stringify(view.calculated)),JSON.parse(JSON.stringify(variant.costs.filter(row=>row.category==='Материалы')
  .map(({name,qty,unit,price,amount})=>({name,qty,unit,price,amount})))));
 assert.ok(view.calculated.some(row=>row.name==='Сэндвич 2000×3000'));
 assert.ok(!view.calculated.some(row=>row.name==='F-профиль'||row.name==='Монтаж'));
 assert.deepEqual(JSON.parse(JSON.stringify(view.sillGeometry)),[
  {material:'Тестовый подоконник',depth:300,count:3,area:1.14},
  {material:'Тестовый подоконник',depth:400,count:1,area:0.64},
 ]);
 assert.ok(view.check.includes('Перлфикс')&&view.check.includes('Заглушки'));
 assert.ok(view.check.every(name=>typeof name==='string'&&!view.calculated.some(row=>row.name===name)));
 assert.ok(!materialsOverview().check.includes('Заглушки'));
 assert.equal(materialsOverview({sills}).calculated.length,0);
 assert.equal(JSON.stringify(variant),original);
});
test('calculation cost groups reconcile imported wages, sandwich, transport and rent',()=>{
 const {calculationCostGroups,productionCostSource}=context.OtOrderPlanning;
 const order={id:'synthetic',importedCostsV1:[
  ['Монтаж','п.м.',2,500],['Сэндвич-панель 2000×3000','лист',3,2250],['Монтажная пена','шт.',2,500],
  ['Оплата труда монтажников','час',2,500],['Транспорт','услуга',1,620.25],['Аренда лесов','сут.',1,400],['Услуга по акту','шт.',1,125.30],
 ]};
 const source=productionCostSource({order}), before=JSON.stringify(source);
 const view=JSON.parse(JSON.stringify(calculationCostGroups(source)));
 assert.deepEqual(view.groups.map(g=>[g.id,g.total,g.rows.map(r=>r.name)]),[
  ['labour',200000,['Монтаж','Оплата труда монтажников']],
  ['materials',775000,['Сэндвич-панель 2000×3000','Монтажная пена']],
  ['extras',102025,['Транспорт','Аренда лесов']],
  ['unassigned',12530,['Услуга по акту']],
 ]);
 assert.equal(view.total,source.total);
 assert.equal(JSON.stringify(source),before);
 assert.equal(calculationCostGroups(null).total,null);
 assert.throws(()=>calculationCostGroups({...source,total:0}),/не совпадает/);
 const names=calculationCostGroups({total:150,rows:[{name:'Работы по договору',category:'labour',amount:125},{name:'Аренда',category:'materials',amount:25}]});
 assert.deepEqual(Array.from(names.groups,g=>g.total),[125,25,null,null]);
});
test('manual draft totals only known purchase prices with per-line kopeck rounding',()=>{
 const {materialsDraft}=context.OtOrderPlanning;
 const original=[{name:'  Грунтовка  ',unit:' л ',qty:1.5,price:123.45},
  {name:'Очиститель',unit:'шт.',qty:2,price:null},{name:'Подкладки',unit:'шт.',qty:3,price:0}];
 const snapshot=JSON.stringify(original);
 const draft=materialsDraft(original);
 assert.deepEqual(JSON.parse(JSON.stringify(draft.rows)),[
  {name:'Грунтовка',unit:'л',qty:1.5,price:123.45},{name:'Очиститель',unit:'шт.',qty:2,price:null},
  {name:'Подкладки',unit:'шт.',qty:3,price:0},
 ]);
 assert.equal(draft.lines[0].amount,18518);
 assert.equal(draft.lines[1].amount,null);
 assert.equal(draft.lines[2].amount,0);
 assert.equal(draft.knownTotal,18518);
 assert.equal(draft.missingPrices,1);
 assert.equal(JSON.stringify(original),snapshot);
 assert.throws(()=>materialsDraft([...original,{name:' ОЧИСТИТЕЛЬ ',unit:'шт',qty:1,price:0}]),/уже есть/);
 for(const change of [{qty:0},{qty:Infinity},{qty:'2'},{unit:''},{price:-1},{price:undefined},{price:''}]){
  assert.throws(()=>materialsDraft([{...original[0],...change}]));
 }
 assert.throws(()=>materialsDraft(null));
 assert.equal(materialsDraft().lines.length,0);
});
test('manual preview keeps the saved sale and its deductions fixed, including for a margin target',()=>{
 const {manualMaterialsPreview,productionCostSource}=context.OtOrderPlanning;
 const order={materialsDraftV1:[
  {name:'Грунтовка',unit:'л',qty:1.5,price:123.45},{name:'Лента',unit:'шт.',qty:1,price:0},
  {name:'Подкладки',unit:'шт.',qty:2,price:null}],
  importedCostsV1:[['Монтаж','п.м.',1,1000]],pricingScenarioV1:{activeMode:'simple',
   simple:{method:'margin',value:25,fee:10,vat:20}},
  quoteVersionsV1:[quote([['КП','шт.',1,5000]],{mode:'simple',vat:0})]};
 const source=productionCostSource({order}),selected=[0,0,1,25],snapshot=JSON.stringify([order,source,selected]);
 const result=manualMaterialsPreview({order,source,selected});
 assert.equal(result.priceSource,'saved');
 assert.equal(result.costSource,'imported');
 assert.equal(result.price,2068.97);
 assert.deepEqual([result.selectedCount,result.baseCost,result.added,result.knownAdded,result.nextCost],[2,100000,18518,18518,118518]);
 assert.deepEqual(Array.from(result.lines,r=>r.selected),[true,true,false]);
 assert.equal(result.after.revenue,result.before.revenue);
 assert.equal(result.after.fee,206.90);
 assert.equal(result.after.vat,344.83);
 assert.equal(result.after.profit,332.06);
 assert.ok(Math.abs(result.after.margin-332.06/2068.97*100)<1e-10);
 const incomplete=manualMaterialsPreview({order,source,selected:[0,1,2]});
 assert.deepEqual([incomplete.selectedCount,incomplete.missingPrices,incomplete.knownAdded,incomplete.added,incomplete.nextCost],[3,1,18518,null,null]);
 assert.equal(incomplete.after.profit,null);
 assert.equal(incomplete.after.margin,null);
 assert.equal(incomplete.price,result.price);
 assert.equal(incomplete.before.profit,result.before.profit);
 const empty=manualMaterialsPreview({order,source});
 assert.equal(empty.selectedCount,0);
 assert.equal(empty.added,0);
 assert.deepEqual(empty.before,empty.after);
 assert.equal(JSON.stringify([order,source,selected]),snapshot);
});
test('manual preview excludes actual materials and asks to reconcile ambiguous identities',()=>{
 const {manualMaterialsPreview,productionCostSource}=context.OtOrderPlanning;
 const order={materialsDraftV1:[
  [' ГРУНТОВКА ','л.'],['Пена SOUDAL','баллон'],['Крепёж','шт.'],['Сэндвич 2000×3000','лист'],
  ['Очиститель','шт.'],['Монтаж','п.м.'],['Пена','баллон'],['Cosmofen','шт.'],['Cosmofen Plus','шт.'],
  ['Сэндвич','лист'],['Пена другого бренда','шт.'],['Сэндвич 1500 х 3000','лист'],['Космофен','тюбик']
 ].map(([name,unit])=>({name,unit,price:10,qty:1})),importedCostsV1:[
  ['Грунтовка','л',1,0],['Пена SOUDAL','шт.',1,50],['Крепеж','ШТ',2,3],['Сэндвич 1500×3000','лист',1,100],
  ['Очиститель','шт.',0,18],['Монтаж','п.м.',2,30]]};
 const source=productionCostSource({order});
 const preview=selected=>manualMaterialsPreview({order,source,selected});
 const view=preview([0,1,2,3,4,5,6,7,9,10]);
 assert.deepEqual(Array.from(view.lines,row=>row.status),[
  'duplicate','review','review','available','available','available','review','available','review','review','available','duplicate','review'
 ]);
 assert.deepEqual(Array.from(view.lines.filter(row=>row.selected),row=>row.index),[3,4,5,7,10]);
 assert.equal(view.added,5000);
 assert.equal(preview([8]).lines[7].status,'review');
 assert.equal(preview([7,8]).selectedCount,0);
 assert.equal(preview([]).lines[8].status,'available');
});
test('manual preview separates missing and zero economics and verifies the commercial source',()=>{
 const {manualMaterialsPreview,productionCostSource}=context.OtOrderPlanning;
 const order={materialsDraftV1:[{name:'Дюбели',unit:'шт.',qty:2,price:25}],
  quoteDraftsV1:{mode:'simple',simple:[['Работы','шт.',1,120]],vat:20,fee:10}};
 const preview=(source=null)=>manualMaterialsPreview({order,source,selected:[0]});
 const missing=preview();
 assert.deepEqual([missing.priceSource,missing.price,missing.baseCost,missing.added,missing.nextCost,missing.after.profit],['draft',120,null,5000,null,null]);
 const source=productionCostSource({plan:{costs:[{name:'Монтаж',category:'Зарплата',unit:'п.м.',qty:2,price:0,amount:0}],total:0}});
 const measured=preview(source);
 assert.deepEqual([measured.costSource,measured.before.profit,measured.after.profit],['measured',88,38]);
 order.quoteVersionsV1=[{...quote([['Работы','шт.',1,0]],{mode:'simple',vat:0}),fee:0}];
 const free=preview(source);
 assert.deepEqual([free.priceSource,free.price,free.baseCost,free.after.profit,free.after.margin],['approved',0,0,-50,null]);
 order.quoteVersionsV1[0].total=1;
 const invalid=preview(source);
 assert.equal(invalid.price,null);
 assert.equal(invalid.after,null);
 assert.match(invalid.priceError,/расходится/);
 delete order.quoteVersionsV1;
 order.pricingScenarioV1={activeMode:'simple',simple:{method:'margin',value:25,fee:0,vat:0}};
 assert.equal(preview().price,null);
 assert.match(preview().priceError,/себестоимость/);
 delete order.pricingScenarioV1;
 runInNewContext(readFileSync('estimate-pricing.js','utf8'),context);
 order.commercialOffer={gross:10100,discount:100,total:10000,lines:[{name:'КП',unit:'шт.',quantity:1,amount:10100}]};
 const legacy=preview(source);
 assert.deepEqual([legacy.priceSource,legacy.price,legacy.before,legacy.after],['legacy',100,null,null]);
 delete order.quoteDraftsV1;delete order.commercialOffer;
 const noPrice=preview(source);
 assert.deepEqual([noPrice.priceSource,noPrice.price,noPrice.nextCost,noPrice.after],[null,null,5000,null]);
 assert.throws(()=>preview({...source,total:1}),/не совпадает/);
});
test('23 windows: commercial rows are independent from purchase and plan',()=>{
 const spec=adapt([[1420,1200,210,13],[1420,2200,210,1],[1450,2200,450,1],[1420,1210,450,8]]);
 const cfg=terms();
 const a=compare(spec,cfg);
 assert.equal(a.count,23);
 assert.equal(a.items.length,69);
 assert.equal(a.meters,95.06);
 assert.equal(a.area,28.9626);
 assert.equal(a.variants[0].sheets.length,8);
 assert.equal(a.variants[1].sheets.length,6);
 assert.equal(a.variants[0].panel,1238400);
 assert.equal(a.variants[1].panel,1320000);
 const prices=[[6,3550],[12,540],[8,490],[4,185],[23,17],[1,535],[40,140],[96.3,800],[1,2000]];
 const rows=prices.map(([qty,price],i)=>['Позиция '+i,'шт.',qty,price]);
 const snapshot=quote(rows,{project:'Контроль 23',version:1,mode:'extended',vat:0});
 assert.equal(snapshot.total,118006);
 cfg.formats[0].cost=5000;
 cfg.vat=22;
 assert.notEqual(compare(spec,cfg).variants[0].total,a.variants[0].total);
 assert.equal(snapshot.total,118006);
 assert.equal(snapshot.vat,0);
 assert.equal(finance(snapshot.total,5315040,{fee:16,vat:0,days:2}).profit,45974.64);
});
test('43 windows: both formats, remaining rectangle, allowances, labor and margin',()=>{
 const spec=adapt([[1420,1000,380,43]]);
 const cfg=terms({fee:16,days:2});
 const a=compare(spec,cfg);
 assert.equal(a.items.length,129);
 assert.equal(a.meters,165.12);
 assert.equal(a.area,62.7456);
 assert.equal(a.variants[0].sheets.length,17);
 assert.equal(a.variants[1].sheets.length,12);
 assert.equal(a.variants[0].modes.horizontal.sheets,20);
 assert.equal(a.variants[0].modes.vertical.sheets,19);
 assert.equal(a.variants[0].modes.mixed.sheets,17);
 assert.equal(a.variants[1].total,9285840);
 assert.equal(a.bars.length,65);
 assert.equal(finance(165120,a.variants[1].total,cfg).profit,45842.4);
 cfg.norms.depth=20;
 cfg.formats[0].discount=10;
 const changed=compare(spec,cfg);
 assert.equal(changed.items[0].h,400);
 assert.equal(changed.variants[0].costs[0].price,1393.2);
 assert.equal(finance(165120,a.variants[1].total,cfg).perDay,22921.2);
});

test('chat backup preview preserves historical costs and independent commercial rows',()=>{
 const {previewChatOrders}=context.OtOrderPlanning;
 const order={name:'Контрольный заказ',w:[['1400','1000','380','2']],cost:[['План','усл.','1','5000']],simple:[['Работы','п.м.','7.6','']],extended:[['Материал','шт.','3','2000']],mode:'Расширенное',fee:'16',vat:'0',paid:'0',format:'1500'};
 const raw={version:1,data:[order],cat:[['Материал','шт.','1000','2000']]};
 const result=previewChatOrders(JSON.stringify(raw));
 const o=result.orders[0];
 assert.equal(o.windows[0][3],2);
 assert.equal(o.cost[0][3],5000);
 assert.equal(o.simple[0][3],null);
 assert.equal(o.extended[0][2],3);
 assert.equal(o.mode,'extended');
 assert.equal(o.fee,16);
 assert.equal(result.catalog[0][2],1000);
 assert.equal(quote(o.extended,{project:o.name,version:1,mode:o.mode,vat:o.vat}).total,6000);
 assert.throws(()=>previewChatOrders({...raw,data:[order,order]}),/Повторяющиеся/);
 assert.throws(()=>previewChatOrders({...raw,data:[{...order,paid:-1}]}));
 assert.throws(()=>previewChatOrders({...raw,data:[{...order,w:[[1400,1000,380,1.5]]}]}));
 assert.throws(()=>previewChatOrders({...raw,data:[{...order,mode:'Простое'}]}));
 assert.throws(()=>previewChatOrders({...raw,version:2}));
});

test('imported forecast uses confirmed quote, not advances or inactive drafts',()=>{
 const {importedOrderFinance}=context.OtOrderPlanning;
 for(const [revenue,cost,profit] of [[118006,53150.4,45974.64],[165120,92858.4,45842.4]]){
  const order={quoteVersionsV1:[quote([['Работы','усл.',1,revenue]],{project:'Контроль',version:1,mode:'simple',vat:0})],importedCostsV1:[['Затраты','усл.',1,cost]],importedTermsV1:{fee:16,vat:0},quoteDraftsV1:{simple:[['Работы','усл.',1,1]]}};
  assert.equal(importedOrderFinance(order).profit,profit);
  assert.equal(importedOrderFinance({...order,paid:revenue/2}).profit,profit);
  assert.equal(importedOrderFinance({...order,quoteVersionsV1:[]}),null);
 }
});

test('imported forecast distinguishes missing cost lines from a known zero cost',()=>{
 const offer=quote([['Монтаж','п.м.',10,800]],{project:'Контроль',version:1,mode:'simple',vat:0});
 const order={quoteVersionsV1:[offer],importedTermsV1:{fee:0,vat:0}};
 const forecast=costs=>context.OtOrderPlanning.importedOrderFinance({...order,importedCostsV1:costs});
 assert.equal(forecast([]),null);
 assert.equal(forecast([['Материал заказчика','шт.',1,0]]).profit,8000);
});

test('draft commission uses current order terms while a legacy quote retains its imported terms',()=>{
 const {draftQuote,orderQuote,importedOrderFinance}=context.OtOrderPlanning;
 const rows=[['Монтаж','п.м.',10,100]];
 const order={name:'Контроль',importedCostsV1:[['Материал','шт.',1,200]],importedTermsV1:{fee:12},
  calculationV1:{terms:{fee:5}},quoteDraftsV1:{mode:'simple',simple:rows,vat:0}};
 assert.equal(draftQuote(order).fee,5);
 assert.equal(importedOrderFinance(order).profit,750);
 const original=quote(rows,{project:order.name,version:1,mode:'simple',vat:0});
 order.quoteVersionsV1=[original];
 assert.equal(orderQuote(order).fee,12);
 assert.equal(importedOrderFinance(order).profit,680);
 order.quoteDraftsV1.fee=0;
 assert.equal(draftQuote(order).fee,0);
 assert.equal(original.fee,undefined);
});

test('two customer forms use each explicit sale once and reconcile group totals in kopecks',()=>{
 const rows=[['Стороны','п/м',35.3,600],['Панель','лист',2,3400],['Установка','п.м.',4,810.01],['Доска','м²',2,1000],['Доставка','усл.',1,499.99]];
 const roles=['slopes:metres','slopes','sills:metres','sills','separate'];
 const assignments=roles.map((role,i)=>({name:rows[i][0],unit:rows[i][1],role}));
 const offer=quote(rows,{project:'Тест',version:1,mode:'extended',vat:20});
 const before=JSON.stringify({offer,assignments});
 const forms=context.OtOrderPlanning.customerQuoteForms(offer,assignments);
 assert.equal(forms.simple.total,offer.total);
 assert.equal(forms.extended.total,offer.total);
 assert.equal(JSON.stringify(forms.extended.rows),JSON.stringify(rows));
 assert.deepEqual(Array.from(forms.simple.rows,r=>[r[0],r[2],context.OtOrderShared.lineCents(r[2],r[3])]),[
  ['Откосы под ключ',35.3,2798000],['Подоконники под ключ',4,524004],['Доставка',1,49999],
 ]);
 assert.equal(JSON.stringify({offer,assignments}),before);
});
test('incomplete or stale sales grouping and ambiguous or non-metre quantities are rejected',()=>{
 const rows=[['Монтаж','п.м.',2,220],['Панель','шт.',1,300]], base=quote(rows,{mode:'extended',vat:0});
 const form=(roles,offer=base)=>context.OtOrderPlanning.customerQuoteForms(offer,roles.map((role,i)=>({name:rows[i][0],unit:rows[i][1],role})));
 assert.throws(()=>form(['slopes']),/каждой продажной строки/);
 assert.throws(()=>form(['slopes','slopes']),/строку оплачиваемого метража/);
 assert.throws(()=>form(['slopes:metres','slopes:metres']),/одну строку/);
 assert.throws(()=>form(['separate','sills:metres']),/единица/);
 assert.throws(()=>form(['slopes:metres','slopes'],{...base,rows:[...rows].reverse()}),/Выберите представление/);
 assert.throws(()=>form(['separate','separate'],{...base,total:99}),/расходится/);
 assert.equal(form(['separate','separate']).simple.total,base.total);
});

test('zero plan cost supports manual prices but supplies no price for a target margin',()=>{
 const {proposedQuotePrice}=context.OtOrderPlanning;
 const config={fee:10,vat:0};
 for(const target of [0,50,90,100]){
  assert.throws(()=>proposedQuotePrice(0,config,{mode:'margin',value:target}),/нулевой себестоимости/);
 }
 assert.equal(proposedQuotePrice(0,config,{mode:'manual',value:123.45}),123.45);
 assert.equal(proposedQuotePrice(0,config,{mode:'manual',value:0}),0);
});

test('price preview works before quote lines and reconciles with archived quote finance',()=>{
 const {quotePricePreview,savedQuoteFinance,quotePricingVolume}=context.OtOrderPlanning;
 const config=Object.freeze({fee:0,vat:0});
 const empty={rows:[],mode:'extended'};
 assert.deepEqual({...quotePricingVolume(empty)}, {metres:null,openings:null});
 assert.deepEqual({...quotePricingVolume(empty,{metres:36.95,openings:7})}, {metres:36.95,openings:7});
 const ternovka=quotePricePreview(2047250,config,{mode:'margin',value:37});
 assert.equal(ternovka.revenue,32496.03);
 assert.equal(ternovka.profit,12023.53);
 const deductions=Object.freeze({fee:16,vat:20,days:2});
 const manual=quotePricePreview(600000,deductions,{mode:'manual',value:15000});
 const {margin,...amounts}=manual;
 assert.deepEqual(amounts,{revenue:15000,cost:6000,fee:2400,vat:2500,profit:4100,perDay:2050});
 assert.ok(Math.abs(margin-100*4100/15000)<1e-10);
 const scenario=quotePricePreview(600000,deductions,{mode:'margin',value:manual.margin});
 assert.deepEqual({...scenario},{...manual});
 const archive=Object.freeze({total:15000,fee:16,vat:20});
 assert.deepEqual({...savedQuoteFinance({importedTermsV1:deductions},archive,600000)},{...manual});
 assert.throws(()=>quotePricePreview(600000,deductions,{mode:'margin',value:80}),/меньше 100%/);
});

test('missing cost leaves profit unknown while a manual offer still shows fee and included VAT',()=>{
 const {quotePricePreview}=context.OtOrderPlanning;
 const config={fee:10,vat:20,days:1};
 const scenario={mode:'manual',value:120};
 const missing=quotePricePreview(null,config,scenario);
 assert.deepEqual({...missing},{revenue:120,cost:null,fee:12,vat:20,profit:null,margin:null,perDay:null});
 assert.equal(quotePricePreview(0,config,scenario).profit,88);
 assert.throws(()=>quotePricePreview(null,config,{mode:'margin',value:25}),/укажите плановую себестоимость/);
 assert.throws(()=>quotePricePreview(-1,config,scenario),/Проверьте плановую себестоимость/);
});

test('a saved pricing goal recalculates on current costs while a fixed price keeps its kopecks',()=>{
 const {savedPricingPreview}=context.OtOrderPlanning;
 const order={quoteDraftsV1:{mode:'extended',simple:[],extended:[['Комплект','шт.',3,400]]}};
 assert.equal(savedPricingPreview(order,315000),null);
 const basis={fee:10,vat:20,metres:4.5,openings:2};
 order.pricingScenarioV1={activeMode:'simple',simple:{method:'manual',value:1500.25,...basis},
  extended:{method:'margin',value:50,...basis,fee:0,vat:0}};
 const plan=savedPricingPreview(order,315000);
 assert.equal(plan.mode,'simple');
 assert.equal(plan.after.revenue,1500.25);
 assert.equal(plan.after.fee,150.03);
 assert.equal(plan.after.vat,250.04);
 assert.equal(plan.after.profit,-2049.82);
 assert.deepEqual({...plan.volume},{metres:4.5,openings:2});
 assert.equal(savedPricingPreview(order,null).after.margin,null);
 order.pricingScenarioV1.activeMode='extended';
 assert.equal(savedPricingPreview(order,315000).after.revenue,6300);
 assert.equal(savedPricingPreview(order,350000).after.revenue,7000);
 assert.deepEqual(order.quoteDraftsV1.extended,[['Комплект','шт.',3,400]]);
});

test('saved pricing and editor use the same last approved volume only without a draft',()=>{
 const {savedPricingPreview,quoteDraftFromVersion,draftQuote}=context.OtOrderPlanning;
 const approved={mode:'simple',version:4,rows:[['Откосы','п.м.',10,1000]],total:10000,fee:0,vat:0};
 const goal={method:'margin',value:25,fee:0,vat:0,metres:null,openings:null};
 const order={quoteVersionsV1:[approved],pricingScenarioV1:{activeMode:'simple',simple:goal}};
 const original=structuredClone(order);
 const editor=draftQuote({...order,quoteDraftsV1:quoteDraftFromVersion(approved)});
 for(const [cost,expectedRate] of [[600000,800],[750000,1000]]){
  const plan=savedPricingPreview(order,cost);
  assert.deepEqual({...plan.volume},{...editor.pricingVolumeV1});
  assert.equal(plan.after.revenue/plan.volume.metres,expectedRate);
 }
 assert.deepEqual(order,original);
 const empty={mode:'simple',simple:[],extended:[]};
 assert.equal(savedPricingPreview({...order,quoteDraftsV1:empty},600000).volume.metres,null);
 const other={...order,pricingScenarioV1:{activeMode:'extended',extended:goal}};
 assert.equal(savedPricingPreview(other,600000).volume.metres,null);
 const draft={...empty,simple:[['Откосы','п.м.',6,900]]};
 assert.equal(savedPricingPreview({...order,quoteDraftsV1:draft},600000).volume.metres,6);
 const explicit={...order,pricingScenarioV1:{activeMode:'simple',simple:{...goal,metres:12,openings:4}}};
 assert.deepEqual({...savedPricingPreview(explicit,600000).volume},{metres:12,openings:4});
 const legacy={...order,quoteVersionsV1:[{...approved,pricingVolumeV1:{metres:15,openings:3}}],
  pricingScenarioV1:{activeMode:'simple',simple:{method:'manual',value:9000,fee:0,vat:0}}};
 assert.deepEqual({...savedPricingPreview(legacy,600000).volume},{metres:15,openings:3});
});

test('live price projection follows the saved method without repricing a draft or posted work',()=>{
 const {savedPriceResult,savedPricingPreview}=context.OtOrderPlanning;
 for(const method of ['manual','margin']){
  const scenario={method,value:method==='manual'?3000:40,fee:10,vat:20,metres:12,openings:3};
  const order={quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м.',12,250]]},
   pricingScenarioV1:{activeMode:'simple',simple:scenario},quoteVersionsV1:[{version:1,total:3500}]};
  const before=structuredClone(order);
  for(const cost of [110000,120000]){
   const live=savedPriceResult(order,cost);
   assert.deepEqual(live.after,savedPricingPreview(order,cost).after);
   assert.equal(live.after.revenue,method==='manual'?3000:cost/100*3);
   assert.equal(live.after.profit,method==='manual'?2200-cost/100:cost/100*1.2);
  }
  if(method==='manual')assert.equal(savedPriceResult(order,null).after.profit,null);
  else assert.throws(()=>savedPriceResult(order,null),/себестоимость/);
  assert.deepEqual(order,before);
 }
});
