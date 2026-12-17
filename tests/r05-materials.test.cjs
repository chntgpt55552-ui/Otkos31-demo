'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const source=file=>readFileSync(file,'utf8');
const html=source('index.html');
function extract(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i+1);
 assert.ok(i>=0&&j>i,'Warehouse dependency unavailable: '+start);
 return html.slice(i,j);
}
// Run the actual directory, delivery, discount, stock and reversal logic.
const app={structuredClone};
app.window=app;
runInNewContext([
 source('decimal-money.js'),source('cutting-stock.js'),
 extract('const otCashKinds =','function txStatusText'),
 extract('const otHasId =','const otSlopeRateKinds'),
 extract('function otLineCents(','function otTotalCents('),
 extract('function units(m){','function validMaterial(m)'),
 extract('function validMaterial(m){','function fromDirectories(d)'),
 extract('function otPostedStock(','function otStockBrigades('),
 extract('function otStockMaterial(','window.otPacketStock='),
 source('r05-materials.js')
].join('\n'),app);
const foam={id:'foam',name:'Пена',unit:'бал.',alt:'кор.',factor:0.1};
const sill={id:'board',name:'Подоконник ПВХ',unit:'м²'};
const film={id:'film',name:'LG W01',unit:'м²',usageNormV1:{role:'lamination'}};
const items=[foam,sill,film];
const project={id:'one'};
const directory=(materials=items)=>({units:app.units,convert:app.convert,read:()=>({items:materials})});
const buy=(id,item,qty,price,rest={})=>({id,kind:'purchase',date:'2026-01-01',counterparty:'Поставщик',
 name:item.name,materialId:item.id,unit:item.unit,qty,price,amount:qty*price,done:false,paid:false,stockReceived:true,...rest});
const row=(item=foam,qty=12,rest={})=>({name:item.name,unit:item.unit,qty,category:'Материалы',...rest});
const snapshot=(journal,materials=items,order=project)=>{
 app.otMaterialCore=directory(materials);
 app.otStockJournal=()=>structuredClone(journal);
 return app.OtR05Materials.snapshot(order);
};
test('R05 values company stock across locations, regardless of payment, keeps prices precise',()=>{
 const journal=[
  buy('first',foam,2,100),
  buy('second',foam,1,120,{paid:true,location:'Другая площадка'}),
  buy('third',foam,4,999,{stockReceived:false,paid:true})
 ];
 const orig=structuredClone(journal),snapshot1=snapshot(journal);
 const x=snapshot1.lookup(row());
 assert.equal(x.materialId,'foam');assert.equal(x.source,'warehouse');
 assert.equal(x.price,320/3);assert.equal(x.available,3);assert.equal(x.incoming,4);assert.equal(x.deficit,5);
 assert.equal(snapshot1.lookup(row(foam,1)).deficit,0);
 assert.deepEqual(journal,orig);
});
test('R05 converts historical packaging into current sales units without multiplying the price',()=>{
 const pack=buy('pack',foam,3,2000,{unit:'кор.',materialBaseUnit:foam.unit,materialFactor:0.05});
 const view=snapshot([pack]);
 assert.equal(view.lookup(row()).available,60);
 assert.equal(view.lookup(row()).price,100);
 const box=view.lookup(row(foam,8,{unit:'кор.'}));
 assert.equal(box.unitFactor,.1);assert.equal(box.available,6);assert.equal(box.deficit,2);assert.equal(box.price,1000);
});
test('R05 order-owned stock consumption is net of returns and does not include damage or other orders',()=>{
 const issue={id:'use',kind:'stockOut',orderId:'one',date:'2026-01-02',qty:3,unit:foam.unit,materialId:'foam',stockCost:300,done:true};
 const rows=[buy('a',foam,10,100),issue,
  {...issue,id:'other',orderId:'two',qty:1,stockCost:100},
  {...issue,id:'loss',materialAction:'damage',qty:1,stockCost:100},
  {...issue,id:'back',kind:'stockReturn',comment:'Возврат',returnOf:'use',qty:1,date:'2026-01-03',amount:-100}];
 const x=snapshot(rows).lookup(row());
 assert.equal(x.available,6);assert.equal(x.consumed,2);assert.equal(x.deficit,4);
});
test('R05 partial deliveries count each unit exactly once',()=>{
 const view=snapshot([buy('part',foam,10,10,{paid:true,stockReceived:false,stockReceiptsV1:[{qty:4,date:'2026-01-02'}]})]);
 const x=view.lookup(row());
 assert.equal(x.available,4);assert.equal(x.incoming,6);assert.equal(x.deficit,2);assert.equal(x.price,10);
});
test('R05 never estimates sills and films from other orders or common warehouse stock',()=>{
 for(const item of [sill,film]){
  const stock=snapshot([buy('a',item,100,100),buy('b',item,30,200,{procurementOrderIdV1:'two'}),
   buy('c',item,15,300,{procurementOrderIdV1:'two',stockReceived:false})]);
  const x=stock.lookup(row(item));
  assert.equal(x.source,'order');assert.equal(x.price,null);assert.equal(x.direct,true);
  assert.equal(x.available,0);assert.equal(x.incoming,0);assert.equal(x.deficit,12);
 }
});
test('R05 explicit order cost survives a rename, ordinary accessories keep their warehouse cost',()=>{
 const item={id:'cap',name:'Заглушки для подоконников',unit:'шт.'};
 const view=snapshot([buy('own',item,4,50)], [item]);
 assert.equal(view.lookup(row(item)).price,50);
 assert.equal(view.lookup(row(item,2,{direct:true})).price,null);
 assert.equal(view.lookup(row(item,2,{direct:true})).deficit,2);
 for(const name of ['Ламинация откосов','Плёнка ПВХ','Подоконники','Подоконная доска']){
  assert.equal(view.lookup({name,qty:2}).source,'order');
 }
});
test('R05 prices a custom purchase from its own net terms before delivery and after partial receipt',()=>{
 const procure=buy('a',sill,8,900,{procurementOrderIdV1:'one',stockReceived:false,amount:6400,grossAmount:7200,discountAmount:800});
 for(const delivered of [0,2]){
  const base=[buy('other',sill,10,250),{...procure,...(delivered?{stockReceiptsV1:[{qty:delivered,date:'2026-01-02'}]}:{})}];
  const x=snapshot(base).lookup(row(sill));
  assert.equal(x.source,'order');assert.equal(x.price,800);assert.equal(x.supplier,'Поставщик');
  assert.equal(x.available,delivered);assert.equal(x.incoming,8-delivered);assert.equal(x.deficit,4);
 }
});
test('R05 direct purchases subtract supplier credits, exclude unrelated prices and use the exact order',()=>{
 const journal=[buy('a',sill,6,800,{procurementOrderIdV1:'one',paid:true}),buy('b',sill,2,950,{orderId:'one'}),
  {kind:'supplierReturn',id:'refund',purchaseId:'a',materialId:sill.id,unit:sill.unit,materialBaseUnit:sill.unit,materialFactor:1,
   counterparty:'Поставщик',qty:2,amount:1600,stockCost:1675,valuationDifference:-75,date:'2026-01-02',
   comment:'Возврат поставщику',location:'Основной склад',done:true,paid:false},
  buy('c',sill,15,200,{procurementOrderIdV1:'two',date:'2026-01-03'})];
 const x=snapshot(journal).lookup(row(sill));
 assert.equal(x.price,850);assert.equal(x.available,6);assert.equal(x.deficit,6);
});
test('R05 rejects conflating the order ID with a subsidiary project, avoids counting issued direct items twice',()=>{
 const journal=[buy('a',film,5,700,{procurementOrderIdV1:'one'}),
  {id:'used',kind:'stockOut',orderId:'one',date:'2026-01-02',qty:2,unit:film.unit,materialId:film.id,stockCost:1400,done:true}];
 const x=snapshot(journal).lookup(row(film));
 assert.equal(x.price,700);assert.equal(x.consumed,2);assert.equal(x.available,3);assert.equal(x.deficit,7);
 const y=snapshot(journal,items,{id:'child',parent:'one'}).lookup(row(film));
 assert.equal(y.price,null);assert.equal(y.deficit,12);
});
test('R05 matches explicit IDs first, refuses mismatched units and never classifies wages as material',()=>{
 const view=snapshot([buy('stock',foam,8,100)]);
 assert.equal(view.lookup(row(foam,8,{name:'  ПЕНА '})).price,100);
 assert.equal(view.lookup(row(foam,8,{name:'Старое название',materialId:'foam'})).price,100);
 for(const mismatch of [{unit:'кг'},{materialId:'missing'},{category:'labour'},{name:'Монтаж подоконников',materialId:'foam'}]){
  const x=view.lookup(row(foam,8,mismatch));
  assert.equal(x.price,null);assert.equal(x.deficit,null);
 }
 assert.equal(view.lookup(row(foam,8,{usageRole:'sill'})).source,'order');
 assert.equal(view.lookup(row(foam,8,{name:'Ламинация',materialId:'foam'})).price,null);
});
test('R05 missing cost, zero cost and inconsistent inventory remain distinguishable',()=>{
 const x=snapshot([]).lookup(row());
 assert.equal(x.available,0);assert.equal(x.deficit,12);assert.equal(x.price,null);
 assert.equal(snapshot([buy('free',foam,1,0)]).lookup(row()).price,0);
 const y=snapshot([buy('a',foam,1,1),buy('a',foam,3,3)]).lookup(row());
 assert.equal(y.price,null);assert.equal(y.available,null);assert.equal(y.deficit,null);
 const z=snapshot([],[foam,{...foam,id:'another'}]).lookup(row());
 assert.equal(z.price,null);assert.equal(z.deficit,null);
});
test('R05 capture reads the journal and directory once; lookups do not write or reread either',()=>{
 let dirs=0,reads=0;
 app.otMaterialCore={...directory(),read(){dirs++;return {items}}};
 app.otStockJournal=()=>{reads++;return [buy('one',foam,1,500)]};
 const source=app.OtR05Materials.snapshot(project);
 for(let i=0;i<20;i++)assert.equal(source.lookup(row(foam,i)).price,500);
 assert.equal(dirs,1);assert.equal(reads,1);
});
