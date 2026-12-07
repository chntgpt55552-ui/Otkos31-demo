const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assembleTask}=require('../universal-ai-task.js');
test('UA-01 exports selected sections only and marks missing data',()=>{
 const source={measurements:[{width:1000}],finance:{total:500},phone:'private'};
 const task=assembleTask(source,['measurements','norms']);
 assert.deepEqual(task.sections,{measurements:[{width:1000}]});
 assert.deepEqual(task.missing,['norms']);
 assert.equal(task.requiresReview,true);
 task.sections.measurements[0].width=1;
 assert.equal(source.measurements[0].width,1000);
});
test('UA-01 rejects unknown sections',()=>assert.throws(()=>assembleTask({},['journal']),/Unknown/));

test('UA-01 strips nested personal data and unknown numeric fields',()=>{
 const task=assembleTask({measurements:[{width:1000,phone:123,rooms:[{height:2000,name:'private',address:'private',secret:123}]}],documents:{text:'private'},importSchema:{text:'private'}},['measurements','documents','importSchema']);
 assert.deepEqual(task.sections,{measurements:[{width:1000,rooms:[{height:2000}]}]});
 assert.deepEqual(task.missing,['documents','importSchema']);
});

test('UA-01 core aggregate and import envelope exclude raw journal',()=>{
 const {assembleFromCore}=require('../universal-ai-task.js');
 const exchange=require('../multi-ai-exchange.js');
 const rows=[{id:'private-id',kind:'accrual',financeCentre:'slopes',qty:1,done:true}];
 const task=assembleFromCore({},['finance','importSchema'],rows,()=>10000);
 assert.equal(task.sections.finance.classified.total.revenue,10000);
 assert.equal(task.sections.importSchema.format,exchange.FORMAT);
 assert.equal(JSON.stringify(task).includes('private-id'),false);
 assert.throws(()=>exchange.inspect(task.sections.importSchema,()=>({orders:[]})));
});

test('UA-01 loads without CommonJS in browser context',()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const sandbox=vm.createContext({});
 for(const name of ['multi-ai-exchange.js','order-finance-breakdown.js','ua-import-schema.js','universal-ai-task.js'])vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8'),sandbox);
 assert.equal(vm.runInContext("OtUniversalAI.assembleFromCore({},['importSchema']).sections.importSchema.format",sandbox),'otkos31-ai-exchange');
});

 test('UA-01 preview is loaded after finance core and wired to explicit action',()=>{const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');assert.ok(html.indexOf('<script src="universal-ai-task.js"></script>')>html.indexOf('<script src="order-finance-breakdown.js"></script>'));assert.ok(html.includes('window.OtUniversalAI.fromOrder'));});

test('UA-01 unselected finance and schema never enter task',()=>{const {assembleFromCore}=require('../universal-ai-task.js');const task=assembleFromCore({finance:{total:999}},['measurements']);assert.deepEqual(task.sections,{});assert.deepEqual(task.missing,['measurements']);});

test('UA-01 order adapter respects selection and strips identity',()=>{const {fromOrder}=require('../universal-ai-task.js');const order={name:'private',windowTypes:[{width:1000,name:'private'}]};const task=fromOrder(order,['measurements']);assert.deepEqual(task.sections,{measurements:{windows:[{width:1000}]}});assert.equal(JSON.stringify(task).includes('private'),false);assert.deepEqual(fromOrder(order,[]).sections,{});});

test('UA-01 price and cutting adapters omit names and source identifiers',()=>{const {fromOrder}=require('../universal-ai-task.js');const order={importedCostsV1:[['private','private',2,100]],quoteDraftsV1:{mode:'simple',simple:[['private','private',3,200]]}};const task=fromOrder(order,['purchasePrices','commercialPrices','cutting'],{cutting:{width:3000,height:1500,sourceId:'private'}});assert.deepEqual(task.sections.purchasePrices,[{row:1,itemId:"item-1",unit:"custom",quantity:2,unitPrice:100,source:"import"}]);assert.deepEqual(task.sections.commercialPrices,[{row:1,itemId:"item-1",unit:"custom",quantity:3,unitPrice:200,source:"draft"}]);assert.deepEqual(task.sections.cutting,{width:3000,height:1500});assert.equal(JSON.stringify(task).includes('private'),false);});

test('UA-01 finance identifies the quote revision and never exports identifiers or free text',()=>{
 const {fromOrder}=require('../universal-ai-task.js');
 const quote={source:'approved',version:3,revenue:300,cost:120,fee:6,vat:0,profit:174,customer:'private'};
 const task=fromOrder({},['finance'],{entries:[],quoteForecast:quote});
 assert.deepEqual(task.sections.finance,{unit:'kopecks',journalStatus:'unavailable',
  quoteForecast:{source:'approved',version:3,revenue:30000,cost:12000,fee:600,vat:0,profit:17400}});
 const uncertain=fromOrder({},['finance'],{entries:[{kind:'expense',id:'private-row'}],lineCents:()=>600,quoteForecast:quote});
 assert.equal(uncertain.sections.finance.journalStatus,'unclassified');
 assert.equal(uncertain.sections.finance.classified,undefined);
 assert.ok(!JSON.stringify(uncertain).includes('private-row'));
 assert.deepEqual(fromOrder({},['finance'],{entries:[],quoteForecast:{...quote,profit:null}}).missing,['finance']);
});

test('UA-01 reads only selected sources and an empty journal has no invented totals',()=>{
 const {fromOrder}=require('../universal-ai-task.js');
 const context=new Proxy({}, {get(){throw Error('unselected data read');}});
 assert.deepEqual(fromOrder({},[],context).sections,{});
 assert.equal(fromOrder({},['importSchema'],context).sections.importSchema.requiresValidation,true);
 assert.deepEqual(fromOrder({},['finance'],{entries:[]}).missing,['finance']);
});

test('UA-04 history is shared as validated anonymous references only when finance is selected',()=>{
 const {fromOrder}=require('../universal-ai-task.js');
 const order={importedPaidWorksV1:[{id:'secret-id',name:'secret-name',unit:'secret-unit',quantity:1,amount:42.01}]};
 const finance=fromOrder(order,['finance'],{entries:[]}).sections.finance;
 assert.deepEqual(finance.paidWorks,[{id:'history-1',name:'Ранее оплаченная работа 1',unit:'ед.',quantity:1,amount:42.01}]);
 assert.equal(finance.journalStatus,'unavailable');
 assert.equal(fromOrder(order,['norms']).sections.finance,undefined);
 assert.ok(fromOrder({importedPaidWorksV1:[{id:'secret-id'}]},['finance']).missing.includes('finance'));
});

test('a chat task uses current internal quantities without changing the commercial metres',()=>{
 const {fromOrder}=require('../universal-ai-task.js');
 const order={quoteDraftsV1:{mode:'simple',simple:[['Монтаж','п.м.',8,900]]}};
 const getCostSource=()=>({rows:[{name:'Монтаж',unit:'п/м',qty:5,price:300},{name:'Пена',unit:'шт.',qty:0,price:480}]});
 const {sections}=fromOrder(order,['purchasePrices','commercialPrices'],{getCostSource});
 assert.deepEqual(sections.purchasePrices.map(x=>[x.quantity,x.unitPrice]),[[5,300],[0,480]]);
 assert.deepEqual(sections.commercialPrices.map(x=>[x.quantity,x.unitPrice]),[[8,900]]);
 const old={...order,importedCostsV1:[['Монтаж','п.м.',1,300]]};
 assert.deepEqual(fromOrder(old,['purchasePrices'],{getCostSource:()=>null}).missing,['purchasePrices']);
});
