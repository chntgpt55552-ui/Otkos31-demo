const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orderSections}=require('../ua-order-commercial.js');
const {commercialOffer}=require('../estimate-pricing.js');

test('price rows retain duplicate positions and match the same product and unit across chosen lists',()=>{
 const order={
  importedCostsV1:[['Пена','шт',2,5],['Пена','шт.',4,6],['Пена','кг',2,9],
   ['customer private','private package',2,7],['customer private','private other package',2,8]],
  quoteDraftsV1:{mode:'extended',extended:[['customer private','private package',3,20],['Пена','шт.',1,10]]}
 };
 const original=structuredClone(order);
 const sections=orderSections(order,['purchasePrices','commercialPrices']);
 const p=sections.purchasePrices,c=sections.commercialPrices;
 assert.deepEqual(p.map(r=>r.row),[1,2,3,4,5]);
 assert.deepEqual(p.map(r=>r.quantity),[2,4,2,2,2]);
 assert.equal(p[0].itemId,p[1].itemId);
 assert.notEqual(p[0].itemId,p[2].itemId);
 assert.notEqual(p[3].itemId,p[4].itemId);
 assert.equal(p[3].itemId,c[0].itemId);
 assert.equal(p[0].itemId,c[1].itemId);
 assert.equal(c[1].label,'Пена');
 assert.equal(c[1].unit,'шт.');
 assert.equal(c[0].unit,'custom');
 assert.doesNotMatch(JSON.stringify(sections),/private/);
 assert.deepEqual(order,original);
 assert.deepEqual(orderSections(order,['commercialPrices','purchasePrices']),sections);
 const selected=orderSections(order,['commercialPrices']);
 assert.deepEqual(selected,orderSections({quoteDraftsV1:order.quoteDraftsV1},['commercialPrices']));
});

test('documents list real quote versions and generated document types without prices, geometry or free text',()=>{
 const draftRows=[['private','шт.',321,98765]];
 const order={
  name:'private',id:'private',phone:'private',requisites:{inn:'private'},
  quoteVersionsV1:[{mode:'simple',version:7,rows:draftRows,total:98765,project:'private',text:'private'}],
  jointQuoteVersionsV1:[{mode:'extended',version:8,rows:draftRows,sources:[{name:'private'}]}],
  quoteDraftsV1:{mode:'extended',extended:draftRows},
  documents:[{file:'private',text:'private'}]
 };
 const variant={sheets:[{width:333,orderId:'private'}],costs:[]};
 const result=orderSections(order,['documents'],variant);
 assert.deepEqual(result.documents,[
  {kind:'quote',state:'draft',mode:'extended'},{kind:'quote',state:'saved',version:7,mode:'simple'},
  {kind:'jointQuote',state:'saved',version:8,mode:'extended'},
  {kind:'cuttingMap',state:'availableForPreview'},{kind:'supplierRequest',state:'availableForPreview'},
  {kind:'catalog',state:'availableForPreview'},{kind:'internalCalculation',state:'availableForPreview'}
 ]);
 assert.doesNotMatch(JSON.stringify(result),/private|98765|321|333/);
 assert.deepEqual(orderSections({documents:[{name:'private'}]},['documents']),{});
 assert.deepEqual(orderSections(order,[]),{});
});

test('purchase uses scoped verified estimate costs and commercial prices handle saved or legacy sources',()=>{
 const variant={sheets:[{}],costs:[{name:'Монтаж',unit:'п/м',qty:5,price:8,sale:51,orderId:'private'}]};
 const approved={mode:'simple',version:1,rows:[['Монтаж','п.м.',5,11]]};
 const sections=orderSections({quoteVersionsV1:[approved]},['purchasePrices','commercialPrices'],variant);
 assert.equal(sections.purchasePrices[0].source,'estimate');
 assert.equal(sections.purchasePrices[0].unitPrice,8);
 assert.equal(sections.purchasePrices[0].itemId,sections.commercialPrices[0].itemId);
 assert.equal(sections.commercialPrices[0].source,'approved');
 assert.doesNotMatch(JSON.stringify(sections),/private|51/);
 const legacy=commercialOffer(3000,500,[{name:'private',unit:'шт.',quantity:2,weight:1}]);
 const old=orderSections({commercialOffer:legacy},['documents','commercialPrices']);
 assert.deepEqual(old.documents,[{kind:'quote',state:'savedLegacy',rowsFrom:'commercialPrices'}]);
 assert.equal(old.commercialPrices[0].source,'legacyGross');
 assert.equal(old.commercialPrices[0].unitPrice,15);
 assert.deepEqual(orderSections({commercialOffer:{...legacy,total:0}},['documents','commercialPrices']),{});
});

test('an incomplete list never masquerades as a complete price section',()=>{
 assert.deepEqual(orderSections({importedCostsV1:[['Пена','шт.',2,10],['bad','bad',2,Infinity]]},['purchasePrices']),{});
 assert.deepEqual(orderSections({quoteDraftsV1:{mode:'simple',simple:[['Пена','шт.',0,10]]}},['documents','commercialPrices']),{});
 assert.deepEqual(orderSections({quoteDraftsV1:{mode:'private',private:[['private','private',2,9]]}},['commercialPrices','documents']),{});
});

test('document links refer to the actual selected source and respect changed quote versions and cuts',()=>{
 const rows=[['Монтаж','п.м.',2,500]];
 const saved={version:1,mode:'simple',rows};
 const order={quoteDraftsV1:{mode:'simple',simple:[['Монтаж','п.м.',3,600]]},quoteVersionsV1:[saved]};
 const variant={costs:[{name:'Монтаж',unit:'п.м.',qty:2,price:200}],sheets:[{}]};
 const selected=['documents','commercialPrices','purchasePrices','cutting'];
 const docs=orderSections(order,selected,variant,{status:'planned'}).documents;
 assert.equal(docs.find(d=>d.state==='draft').rowsFrom,'commercialPrices');
 assert.equal(docs.find(d=>d.state==='saved').rowsFrom,undefined);
 assert.equal(docs.find(d=>d.kind==='cuttingMap').layoutFrom,'cutting');
 assert.equal(docs.find(d=>d.kind==='supplierRequest').itemsFrom,'purchasePrices');
 const approved=orderSections({quoteVersionsV1:[saved,{...saved,version:2}]},selected,variant,{status:'confirmed'}).documents;
 assert.equal(approved.find(d=>d.version===1).rowsFrom,undefined);
 assert.equal(approved.find(d=>d.version===2).rowsFrom,'commercialPrices');
 assert.equal(approved.find(d=>d.kind==='cuttingMap').layoutFrom,undefined);
 const metadata=orderSections(order,['documents'],variant,{status:'planned'}).documents;
 assert.doesNotMatch(JSON.stringify(metadata),/rowsFrom|itemsFrom|layoutFrom/);
});

test('individual quote snapshots share price identities and joint quotes stay metadata-only',()=>{
 const name='private label',unit='private unit';
 const saved={mode:'simple',version:1,project:'private',rows:[[name,unit,2,70]]};
 const jointQuote={...saved,rows:[['private subproject','лист',13,999777]]};
 const legacy=commercialOffer(10000,0,[{name,unit,weight:1,quantity:2}]);
 const order={
  importedCostsV1:[[name,unit,1,7]],quoteDraftsV1:{mode:'simple',simple:[[name,unit,3,101]]},
  quoteVersionsV1:[saved],jointQuoteVersionsV1:[jointQuote],commercialOffer:legacy,
  attachments:[{text:'private proof'}]
 };
 const report=orderSections(order,['documents','purchasePrices','commercialPrices']);
 const find=(kind,state)=>report.documents.find(d=>d.kind===kind&&d.state===state);
 const historical=find('quote','saved'), old=find('quote','savedLegacy');
 assert.equal(historical.rows[0].unitPrice,70);
 assert.equal(historical.rows[0].quantity,2);
 assert.equal(old.rows[0].unitPrice,50);
 assert.equal(old.rows[0].source,'legacyGross');
 for(const line of [report.commercialPrices[0],historical.rows[0],old.rows[0]]){
  assert.equal(line.itemId,report.purchasePrices[0].itemId);
  assert.equal(line.unit,'custom');
 }
 assert.equal(find('quote','draft').rowsFrom,'commercialPrices');
 assert.equal(find('quote','draft').rows,undefined);
 assert.equal(find('jointQuote','saved').rows,undefined);
 assert.doesNotMatch(JSON.stringify(report),/private|999777/);
 const hidden=orderSections(order,['documents','purchasePrices']);
 assert.ok(hidden.documents.every(record=>!('rows' in record)&&!('rowsFrom' in record)));
});
