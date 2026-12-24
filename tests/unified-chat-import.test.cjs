const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const ai=require('../multi-ai-exchange.js');
test('detects supported chat input formats without treating detection as validation',()=>{
 assert.equal(ai.classifyImport('1500×1000×200×2').kind,'measurements');
 assert.equal(ai.classifyImport(JSON.stringify({schemaVersion:1,units:'mm',windows:[]})).kind,'measurements');
 for(const value of [{format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:{}},{version:1,data:[]},{'формат':'otkos31.private.review-snapshot'}])assert.equal(ai.classifyImport('```json\n'+JSON.stringify(value)+'\n```').kind,'calculation');
 assert.throws(()=>ai.classifyImport('{'),/JSON/);assert.throws(()=>ai.classifyImport('x'.repeat(2000001)),/Размер/);
 const wrong={format:'otkos31-ai-exchange',version:4,intent:'import-draft',payload:{}};
 assert.equal(ai.classifyImport(JSON.stringify(wrong)).kind,'calculation');assert.throws(()=>ai.inspect(wrong,()=>({orders:[1]})),/версия/);
});
test('existing draft target allows only empty same-name draft, preserves journal and rejects repeated or ambiguous import',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),start=html.indexOf('function otReconcileImportedPaidWorks'),end=html.indexOf('function otMergeChatOrders',start);
 const code=html.slice(start,end);
 const run=new Function('assert',`let database={orders:[{id:'target',name:'Учебный',status:'Просчёт',parent:null,comment:'keep'},{id:'other',name:'Иной',status:'В работе',parent:null}],journal:[{id:'j',orderId:'other',amount:17}]};
 const window={otCalculationCard:{editable:()=>true},OtMeasurementModel:{simpleParts:()=>[{},{},{}]},OtOrderPlanning:{validateNormalizedSills:v=>v,quote:()=>({})}};let i=0;const crypto={randomUUID:()=>String(++i)},otWindowSpec=()=>{},otClosedOrderInPath=()=>false,confirm=()=>true,renderOrders=()=>{},commitDatabase=(next,options)=>assert.equal(options.preserveJournal,true);
 `+code+`;
 const o={name:'Учебный',windows:[[1000,1000,100,1]],windowLabels:['Тип 1'],windowSegments:[null],sills:[],paidWorks:[],cost:[],mode:'simple',simple:[],extended:[],vat:0,fee:0,format:2000,paid:0},batch={orders:[o],catalog:[]};
 assert.equal(otChatEmptyDraft(database,database.orders[0]),true);const before=JSON.stringify(database.journal);
 assert.throws(()=>otFillChatDraft({orders:[{...o,name:'Другой'}],catalog:[]},'target'),/Название/);
 assert.throws(()=>otFillChatDraft({orders:[{...o,paid:1}],catalog:[]},'target'),/оплаченных/);
 database.orders.push({id:'duplicate',name:'Учебный',status:'Просчёт'});assert.throws(()=>otFillChatDraft(batch,'target'),/уже существует/);database.orders.pop();
 assert.equal(otFillChatDraft(batch,'target'),'target');assert.equal(database.orders.length,2);assert.equal(database.orders[0].comment,'keep');assert.deepEqual(database.orders[0].quoteVersionsV1,[]);assert.equal(JSON.stringify(database.journal),before);
 assert.throws(()=>otFillChatDraft(batch,'target'),/пустой/);assert.equal(database.orders.length,2);
 const measurements={rows:[[1000,1000,100,1]]};assert.throws(()=>otApplyChatMeasurements(measurements,'','Учебный'),/уже существует/);assert.equal(database.orders.length,2);
 `);run(assert);
});
