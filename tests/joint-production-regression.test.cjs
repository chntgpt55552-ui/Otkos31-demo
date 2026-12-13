const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning.js');
require('../order-finance-breakdown.js');
const {productionKpi}=require('../work-analytics.js');
const model=globalThis.OtOrderPlanning;
const shared={lineCents:(q,p)=>Math.round(q*p*100)};
const project=(id,qty,vat=0)=>({id,name:'Заказ '+id,quoteVersionsV1:[model.quote([['Монтаж','п/м',qty,1000]],{project:id,version:1,mode:'simple',vat},shared)]});
test('23 and 43 window quote quantities preserve total in both modes',()=>{
 const orders=[project('a',23*4.2),project('b',43*4.2)];
 for(const grouped of [false,true]){const q=model.jointQuote(orders,{project:'Объект',version:1,grouped},shared);assert.equal(q.total,277200);assert.equal(q.rows.length,grouped?1:2);assert.equal(q.sources.length,2);}
});
test('reject duplicate participants and different VAT',()=>{
 const a=project('a',23);assert.throws(()=>model.jointQuote([a,a],{project:'x',version:1},shared));
 assert.throws(()=>model.jointQuote([a,project('b',43,20)],{project:'x',version:1},shared));
});
test('customer quote text uses rounded sales lines, printed total and only customer-facing fields',()=>{
 const snapshot={project:'Учебный проект',version:2,rows:[['Продажная позиция','п.м.',3.25,123.45,'внутренняя строка']],
  discount:1.21,total:400,vat:20,pricingVolumeV1:{openings:2,metres:4,cost:1234},
  source:{purchase:'внутренняя закупка'},fee:16,profit:99,cost:1234,payroll:777};
 const before=structuredClone(snapshot);
 assert.deepEqual(model.customerQuoteText(snapshot,shared).split('\n'),[
  'Коммерческое предложение','Учебный проект · версия 2','Продажная позиция · 3,25 п.м. × 123,45 ₽ = 401,21 ₽',
  'Скидка: 1,21 ₽','Итого: 400,00 ₽','Включая НДС 20%','Окон в КП: 2','Оплачиваемый объём: 4,00 п.м.',
  'Цена за п.м.: 100,00 ₽','Средняя цена за окно: 200,00 ₽',
 ]);
 assert.deepEqual(snapshot,before);
});
test('quote forms carry explicit customer deadlines and warranty text without inferring conditions',()=>{
 const rows=[['Монтаж','п.м.',3.25,123.45],['Панель','шт.',2,71.13]];
 const options={project:'Объект',version:2,vat:0,mode:'extended',days:99,garantee:'внутреннее поле',
  customerPaymentTermsV1:'   ',customerWorkTimelineV1:'  После заявки.\r\nВ согласованную дату.  ',
  customerWarrantyTermsV1:'  По подписанному приложению.  '};
 const q=model.quote(rows,options,shared);
 const forms=model.customerQuoteForms(q,rows.map(([name,unit],i)=>({name,unit,role:i?'slopes':'slopes:metres'})),shared);
 for(const form of [forms.simple,forms.extended]){
  assert.equal(form.total,543.47);
  assert.deepEqual(model.customerConditions(form),{customerWorkTimelineV1:'После заявки.\nВ согласованную дату.',
   customerWarrantyTermsV1:'По подписанному приложению.'});
  assert.deepEqual(model.customerConditionLines(form),['Сроки выполнения:','После заявки.\nВ согласованную дату.',
   'Гарантийные условия:','По подписанному приложению.']);
 }
 assert.deepEqual(model.customerConditions({days:99,guarantee:'Внутреннее поле'}),{});
});
test('joint quote formats preserve cents and use only the saved sales rows and explicit grouping',()=>{
 const create=(id,rows,roles)=>({id,name:'Участок '+id,quoteVersionsV1:[{
  ...model.quote(rows,{project:id,version:2,mode:'extended',vat:0},shared),
  customerFormV1:rows.map(([name,unit],i)=>({name,unit,role:roles[i]})),
 }],quoteDraftsV1:{mode:'extended',extended:[['Черновик','шт.',1,1]],vat:0}});
 const a=create('А',[['Монтаж откосов','п.м.',3.25,123.45],['Панель','шт.',2,71.13]],['slopes:metres','slopes']);
 const b=create('Б',[['Монтаж подоконников','п.м.',2.5,240.10],['Подоконник','шт.',1.25,57.64],['Доставка','усл.',1,99.99]],['sills:metres','sills','separate']);
 const before=structuredClone([a,b]);
 for(const grouped of [false,true]){
  const build=format=>model.jointQuote([a,b],{project:'Учебный проект',version:1,grouped,format},shared);
  const simple=build('simple'),extended=build('extended');
  assert.equal(simple.total,1315.76);assert.equal(simple.total,extended.total);
  assert.equal(simple.mode,'simple');assert.equal(extended.mode,'extended');
  assert.equal(simple.rows.length,3);assert.equal(extended.rows.length,5);
  assert.match(simple.rows[0][0],/Откосы под ключ/);
  assert.match(extended.rows[1][0],/Панель/);
  assert.deepEqual(simple.sources,extended.sources);
 }
 assert.deepEqual([a,b],before);
 const opts={project:'Учебный проект',version:1};
 const legacy=project('legacy',2);
 assert.equal(model.jointQuote([legacy],{...opts,format:'simple'},shared).total,2000);
 assert.throws(()=>model.jointQuote([legacy],{...opts,format:'extended'},shared),/Нет сохранённого расширенного КП/);
 const noGroups=structuredClone(a);
 delete noGroups.quoteVersionsV1[0].customerFormV1;
 noGroups.quoteDraftsV1.customerFormV1=a.quoteVersionsV1[0].customerFormV1;
 assert.equal(model.jointQuote([noGroups],opts,shared).total,543.47);
 assert.equal(model.jointQuote([noGroups],{...opts,format:'extended'},shared).total,543.47);
 assert.throws(()=>model.jointQuote([noGroups],{...opts,format:'simple'},shared),/В сохранённом КП не настроена простая форма: Участок А/);
});
test('production counts unique project dates and separate brigade dates',()=>{
 const entries=[{id:'w1',orderId:'a',kind:'accrual',qty:42,unit:'п/м',done:true},{id:'w2',orderId:'b',kind:'accrual',qty:35,unit:'п/м',done:true},...['a','b'].map((id,i)=>({id:'s'+i,orderId:id,kind:'salaryPlan',done:true,stageId:'s'+i,workId:'w'+(i+1),brigadeId:id,date:'2026-12-01',qty:i?35:42}))];
 const k=productionKpi(entries,()=>({current:10000,earned:20000}));
 assert.equal(k.days,1);assert.equal(k.profitPerDay,20000);assert.equal(k.brigades.length,2);assert.equal(k.brigades[0].units[0].perDay,42);
 assert.equal(productionKpi(entries.slice(0,3),()=>({current:10000,earned:20000})).profitPerDay,null);
 assert.throws(()=>productionKpi([...entries,entries[2]],()=>({current:10000,earned:20000})));
});

test('production uses the canonical confirmed volume even for an open work line',()=>{
 const entries=[
  {id:'w1',orderId:'a',kind:'accrual',qty:10,unit:'п/м',done:false},
  {id:'w2',orderId:'a',kind:'accrual',qty:20,unit:'п/м',done:false},
  {id:'s1',orderId:'a',kind:'salaryPlan',workId:'w1',stageId:'one',brigadeId:'1',date:'2026-12-01',qty:15,done:true},
  {id:'s2',orderId:'a',kind:'salaryPlan',workId:'w2',stageId:'two',brigadeId:'2',date:'2026-12-02',qty:5,done:true},
 ];
 const before=JSON.stringify(entries),profit=()=>({current:2400,earned:5000});
 const partial=productionKpi(entries,profit);
 assert.equal(partial.coverage,false);
 assert.equal(partial.profit,2400);
 assert.equal(partial.profitPerDay,null);
 assert.equal(partial.days,1);
 assert.deepEqual(partial.brigades.map(b=>[b.id,b.units[0].qty]),[['2',5]]);
 assert.equal(JSON.stringify(entries),before);
 const corrected=entries.map(t=>t.id==='s1'?{...t,qty:8}:t);
 const valid=productionKpi(corrected,profit);
 assert.equal(valid.coverage,true);
 assert.equal(valid.profitPerDay,1200);
 assert.deepEqual(valid.brigades.map(b=>[b.id,b.units[0].qty]),[['1',8],['2',5]]);
 const invalidDate=corrected.map(t=>t.id==='s1'?{...t,date:'2026-02-31'}:t);
 assert.equal(productionKpi(invalidDate,profit).profitPerDay,null);
 assert.equal(productionKpi(invalidDate,profit).days,1);
});

test('production matches work and reversed execution within the same order',()=>{
 const entries=[
  {id:'same-work',orderId:'a',kind:'accrual',qty:10,unit:'п/м',done:false},
  {id:'same-work',orderId:'b',kind:'accrual',qty:10,unit:'п/м',done:false},
  {id:'same-wage',orderId:'a',kind:'salaryPlan',workId:'same-work',stageId:'one',brigadeId:'1',date:'2026-12-01',qty:7,done:true},
  {id:'same-wage',orderId:'b',kind:'salaryPlan',workId:'same-work',stageId:'two',brigadeId:'2',date:'2026-12-02',qty:5,done:true},
  {id:'rollback',orderId:'b',kind:'executionReversal',workId:'same-work',executionId:'same-wage',done:true},
 ];
 const k=productionKpi(entries,journal=>({current:journal[0].orderId==='a'?700:0,earned:0}));
 assert.equal(k.coverage,true);
 assert.equal(k.profitPerDay,700);
 assert.deepEqual(k.brigades.map(b=>[b.id,b.units[0].qty]),[['1',7]]);
});

const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const realShared=vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../order-planning-shared.js'),'utf8')+'\nOtOrderShared;');
require('../cutting-stock.js');
test('labelled remnant coverage preserves free stock, atomic consumption and historic shortfalls',()=>{
 const stock=globalThis.OtCutStock,old=globalThis.otMaterialCore;
 globalThis.otMaterialCore={units:()=>[{name:'м²',factor:6}]};
 try{
  const materials=[{id:'p',name:'Панель'}];
  const report=(qty,other=5)=>({rows:[{id:'p',locations:{main:qty,other}}]});
  const pieces=['a','b'].map(key=>({key,materialId:'p',location:'main',status:key==='a'?'reserved':'available',width:3000,height:500}));
  const args={materials,before:report(1.5),after:report(0.5),ledger:{items:pieces}};
  assert.doesNotThrow(()=>stock.protectRemnants(args));
  assert.throws(()=>stock.protectRemnants({...args,after:report(0.25)}),/учтённые остатки/);
  assert.doesNotThrow(()=>stock.protectRemnants({...args,before:report(0.5),after:report(0.25),
   nextLedger:{items:[{...pieces[0],status:'used'},pieces[1]]}}));
  assert.doesNotThrow(()=>stock.protectRemnants({...args,before:report(0.4),after:report(0.4,4)}));
  assert.throws(()=>stock.protectRemnants({...args,before:report(0.4),after:report(0.3)}),/учтённые остатки/);
 }finally{globalThis.otMaterialCore=old;}
});
test('cutting journal encodes tuple movement IDs without collisions',()=>{
 require('../cutting-journal.js');
 const old=globalThis.otMaterialCore;
 globalThis.otMaterialCore={units:()=>[{name:'м²',factor:6}]};
 try{
  const ids=[JSON.stringify(['учебный план',0,0,'a']),JSON.stringify(['учебный%20план',0,0,'a'])];
  const make=id=>({id,material:'white',orderId:'a',kind:'detail',area:1.5,unitCost:100,amount:150});
  const args={materials:[{id:'p',unit:'лист',name:'Панель'}],bindings:{white:'p'},orderId:'a',date:'2026-01-03',location:'main'};
  const rows=globalThis.OtCutJournal.entries({movements:ids.map(make)},args);
  assert.ok(rows.every(t=>/^[^\s"'&<>]+$/.test(t.id)));
  assert.deepEqual(rows.map(t=>decodeURIComponent(t.id.slice(4))),ids);
  assert.throws(()=>globalThis.OtCutJournal.entries({movements:[make(ids[0]),make(ids[0])]},args),/Повторная/);
 }finally{globalThis.otMaterialCore=old;}
});
test('real cutting engine: 23 and 43 windows, both sheet formats',()=>{
 const rows=[{count:23},{count:43}];
 const parts=rows.flatMap((r,i)=>['left','right','top'].map(side=>({orderId:String(i),windowId:String(i),side,length:side==='top'?1000:1600,depth:380,count:r.count,finish:'white'})));
 const plan=model.compare({rows,parts},model.terms(),realShared);
 assert.equal(plan.count,66);assert.equal(plan.items.length,198);assert.equal(plan.meters,277.2);
 const narrow=plan.variants.find(v=>v.title==='1500×3000'),wide=plan.variants.find(v=>v.title==='2000×3000');
 // 1600 mm sides cannot rotate into 1500 mm; all cross the sheet midpoint.
 assert.equal(narrow.sheets.length,Math.ceil(132/Math.floor(1500/380)));
 assert.ok(wide.sheets.length<=20,'Wide format must not regress beyond verified packing');
 for(const v of plan.variants){assert.ok(!v.error,v.error);const ids=new Set();
 for(const sheet of v.sheets){for(const p of sheet.parts){assert.ok(!ids.has(p.id));ids.add(p.id);assert.ok(['0','1'].includes(p.orderId));assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=sheet.width&&p.y+p.h<=sheet.height);
 for(const q of sheet.parts){if(p===q)continue;assert.ok(p.x+p.w<=q.x||q.x+q.w<=p.x||p.y+p.h<=q.y||q.y+q.h<=p.y,'overlap');}}}
 assert.equal(ids.size,198);assert.equal(v.total,v.costs.reduce((n,c)=>n+c.amount,0));}
});
test('consumable split conserves quantity and cents and rejects deficit',()=>{
 const input={required:7,weights:[{orderId:'a',weight:23},{orderId:'b',weight:43}],average:500,factor:1,available:7};
 const shares=globalThis.OtCutStock.splitConsumable(input);
 assert.equal(Math.round(shares.reduce((n,p)=>n+p.qty,0)*1e6),7000000);
 assert.equal(shares.reduce((n,p)=>n+Math.round(p.amount*100),0),350000);
 assert.throws(()=>globalThis.OtCutStock.splitConsumable({...input,available:6}));
});

test('joint purchase subtracts stock and pending receipts, groups supplier and prevents duplicates',()=>{
 const stock=globalThis.OtCutStock;
 const lines=[{materialId:'panel',supplier:'A',location:'main',required:12,available:4,incoming:3,price:1548},{materialId:'foam',supplier:'A',location:'main',required:7,available:2,incoming:0,price:500},{materialId:'tape',supplier:'B',location:'main',required:3,available:3,incoming:0,price:160}];
 const groups=stock.jointPurchaseDraft({planId:'p1',lines});
 assert.equal(groups.length,1);assert.equal(groups[0].lines.length,2);assert.equal(groups[0].total,1024000);
 const journal=[{id:'existing'}];
 const makeLine=(l,g)=>({id:'purchase:'+l.materialId,kind:'purchase',done:false,paid:false,orderId:null,materialId:l.materialId,counterparty:g.supplier,location:l.location,qty:l.qty,amount:l.amount/100});
 const next=stock.appendJointPurchases({journal,planId:'p1',groups,makeLine});
 assert.equal(journal.length,1);assert.equal(next.length,3);assert.ok(next.slice(1).every(t=>!t.done&&!t.paid&&t.jointEstimateId==='p1'));
 assert.throws(()=>stock.appendJointPurchases({journal:next,planId:'p1',groups,makeLine}));
 assert.throws(()=>stock.appendJointPurchases({journal,planId:'p1',groups,makeLine:(l,g)=>({...makeLine(l,g),done:true})}));
 assert.throws(()=>stock.appendJointPurchases({journal,planId:'p1',groups,makeLine:(l,g)=>({...makeLine(l,g),id:'existing'})}));
 assert.equal(journal.length,1);
});

require('../cutting-posting.js');
test('posting rejects previously confirmed participant even under a different parent or cut ID',()=>{
 const ledger={items:[],cuts:[{id:'old',orderId:'old-root',participantIds:['a','b']}]};
 const before=JSON.stringify(ledger);
 const args={joint:true,orderId:'new-root',cutId:'new',ledger,result:{sheets:[{parts:[{orderId:'b'},{orderId:'c'}]}]}};
 assert.throws(()=>globalThis.OtCutPosting.commit(args),/Участник уже имеет подтверждённый раскрой/);
 assert.throws(()=>globalThis.OtCutPosting.commit({...args,joint:false,orderId:'a'}),/Участник уже имеет подтверждённый раскрой/);
 assert.throws(()=>globalThis.OtCutPosting.commit({...args,result:{sheets:[{parts:[{}]}]}}),/Деталь без исходного заказа/);
 assert.equal(JSON.stringify(ledger),before);
});

test('actual order profit formula excludes cash settlements and unconfirmed work',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('function orderProfitFor('),end=html.indexOf('window.otWorkAnalytics',start);
 assert.ok(start>=0&&end>start);
 require('../order-finance-breakdown.js');
 const context={OtOrderFinanceBreakdown:globalThis.OtOrderFinanceBreakdown,txSettled:t=>t.done===true,otLineCents:t=>Math.round(t.amount*100),otTotalCents:ts=>ts.reduce((n,t)=>n+Math.round(t.amount*100),0)};
 const profit=vm.runInNewContext(html.slice(start,end)+'\norderProfitFor;',context);
 const journal=[{id:'w',kind:'accrual',qty:100,amount:100000,done:false},{id:'s1',kind:'salaryPlan',stageId:'1',workId:'w',qty:60,amount:18000,done:true},{id:'s2',kind:'salaryPlan',stageId:'2',workId:'w',qty:20,amount:6000,done:false},{id:'m',kind:'stockOut',amount:10000,stockCost:10000,done:true}];
 const p=profit(journal);assert.equal(p.earned,60000);assert.equal(p.current,32000);assert.equal(p.forecast,66000);
 const cash=['payment','salaryPay','purchase','transfer'].map(kind=>({kind,amount:50000,done:true,paid:true}));
 assert.equal(profit([...journal,...cash]).current,p.current);assert.equal(profit([...journal,...cash]).forecast,p.forecast);
 assert.equal(profit(journal.map(t=>t.id==='m'?{...t,stockCost:null}:t)).current,null);
});

test('migration storage writes preserve original bytes and roll back on quota failure',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('function otWriteStorage('),end=html.indexOf('function otValidateWageData(',start);
 assert.ok(start>=0&&end>start);
 const write=vm.runInNewContext(html.slice(start,end)+'\notWriteStorage;');
 const original=JSON.stringify({orders:[{id:'a',jointEstimateV1:{id:'p'}}],journal:[{id:'t',kind:'payment',done:true}]});
 const data=new Map([['primary',original],['remnants','original-remnants']]);
 let fail=false;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(fail&&k==='primary')throw Error('quota');data.set(k,v)},removeItem:k=>data.delete(k)};
 const migrated=JSON.parse(original);migrated.schemaVersion=1;migrated.journal[0].paid=true;
 const changes=[[storage,'backup',original],[storage,'primary',JSON.stringify(migrated)]];
 fail=true;assert.throws(()=>write(changes,true),/quota/);assert.equal(data.get('primary'),original);assert.equal(data.has('backup'),false);assert.equal(data.get('remnants'),'original-remnants');
 fail=false;write(changes,true);assert.equal(data.get('backup'),original);assert.equal(data.get('primary'),JSON.stringify(migrated));assert.equal(data.get('remnants'),'original-remnants');
});

test('PWA rejects corrupted assets and accepts exact release bytes',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 const handlers={};
 const crypto=require('node:crypto');
 const context={URL,Uint8Array,crypto:crypto.webcrypto,btoa, self:{registration:{scope:'https://example.test/app/'},addEventListener:(name,fn)=>handlers[name]=fn}};
 const verify=vm.runInNewContext(source+'\nverified;',context);
 const body='release asset',integrity='sha256-'+crypto.createHash('sha256').update(body).digest('base64');
 const good=new Response(body);assert.equal(await verify(good,integrity),good);
 await assert.rejects(verify(new Response('corrupt'),integrity),/Содержимое отличается/);
 await assert.rejects(verify(new Response('',{status:404}),integrity),/HTTP 404/);
 assert.ok(handlers.install&&handlers.activate&&handlers.fetch);
});

test('joint posting conserves stock area and cost across participants',()=>{
 for(const file of ['cutting-confirmation.js','cutting-material-cost.js','cutting-remnant-shape.js','cutting-remnants.js'])vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'));
 const args={joint:true,orderId:'root',cutId:'c',ledger:{items:[]},costs:{white:500},result:{sheets:[{width:1000,height:1000,material:'white',parts:[{orderId:'a',x:0,y:0,w:400,h:1000},{orderId:'b',x:400,y:0,w:400,h:1000}],free:[{x:800,y:0,w:200,h:1000}]}]}};
 const p=globalThis.OtCutPosting.commit(args,{stock:{white:1}});
 assert.equal(p.stock.white,0);
 assert.equal(p.movements.reduce((n,m)=>n+m.amount,0),500);
 assert.ok(Math.abs(p.movements.reduce((n,m)=>n+m.stockDelta,0)+1)<1e-9);
 assert.ok(p.movements.every(m=>m.stockDelta===-m.area));
 const retained=globalThis.OtCutPosting.commit(args,{stock:{white:1},limits:{minLength:100,minDepth:100}});
 assert.equal(retained.stock.white,0);
 assert.equal(retained.movements.reduce((n,m)=>n+m.amount,0),400);
 assert.ok(Math.abs(retained.movements.reduce((n,m)=>n+m.stockDelta,0)+0.8)<1e-9);
 assert.equal(retained.ledger.items.reduce((n,r)=>n+r.area,0),200000);
 assert.equal(retained.movements.reduce((n,m)=>n+m.amount,0)+retained.ledger.items.reduce((n,r)=>n+r.area/1e6*args.costs[r.material],0),500);
 assert.deepEqual(args.ledger,{items:[]});
 assert.throws(()=>globalThis.OtCutPosting.commit({...args,ledger:p.ledger},{stock:{white:1}}));
 assert.throws(()=>globalThis.OtCutPosting.commit(args,{stock:{white:0}}));
});

test('PWA restore refuses missing primary database without changing storage',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../pwa-update.js'),'utf8');
 const start=source.indexOf(' function recover()'),end=source.indexOf(' window.otRestoreUpdateBackup',start);
 assert.ok(start>=0&&end>start);
 const primary='otkos31_orders_alzex_one_journal_v1',backupKey='otkos31-update-backup-v1';
 const data={[primary]:'original',otRemnantsV1:'old'};
 const storage=Object.assign(data,{getItem:k=>data[k]??null});
 const owns=k=>/^(?:otkos31|otAssistant|otRemnants|ot_|ot-)/i.test(k)&&k!==backupKey;
 const recover=vm.runInNewContext(source.slice(start,end)+'\nrecover;',{primary,backupKey,owns,storageKeys:s=>Object.keys(s).filter(owns),window:{localStorage:storage,otValidUpdateDatabase:v=>v==='valid'},otWriteStorage:changes=>{for(const [s,k,v] of changes){if(v===null)delete s[k];else s[k]=v;}}});
 data[backupKey]=JSON.stringify({format:2,entries:[['otRemnantsV1','new']]});
 assert.throws(recover,/отсутствует основная база/);assert.equal(data[primary],'original');assert.equal(data.otRemnantsV1,'old');
 data[backupKey]=JSON.stringify({format:2,entries:[[primary,'valid'],['otRemnantsV1','new']]});
 recover();assert.equal(data[primary],'valid');assert.equal(data.otRemnantsV1,'new');
});

test('joint analytics retains saved terms and refuses damaged historical snapshot',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('function otJointAnalytics('),end=html.indexOf('window.otJointAnalytics=',start);
 assert.ok(start>=0&&end>start);
 const database={orders:[{id:'r',jointEstimateV1:{orderIds:['a'],snapshot:JSON.stringify([{id:'a',terms:{fee:16}}]),allocation:[{id:'a',total:5000000}],terms:{fee:16},total:5000000},jointQuoteVersionsV1:[{total:100000,sources:[{id:'a',quote:{total:100000,vat:0}}]}]},{id:'a',parent:'r',calculationV1:{terms:{fee:40}}}],journal:[]};
 const context={database,window:{OtOrderPlanning:{terms:model.terms,finance:(r,c,t)=>model.finance(r,c,t,realShared)}},financialSummary:()=>({accrued:0}),otTotalCents:()=>0,otScaled:(n,x)=>Math.round(x*10**n),orderProfitFor:()=>({workCount:0,stockUsed:0,earned:0,current:null}),productionKpi:()=>({}),txSettled:()=>true};
 const analytics=vm.runInNewContext(html.slice(start,end)+'\notJointAnalytics;',context);
 const before=analytics('r').baselineProfit;
 assert.equal(before,34000);
 database.orders[1].calculationV1.terms.fee=70;
 assert.equal(analytics('r').baselineProfit,before);
 database.orders[0].jointEstimateV1.snapshot='invalid';
 assert.equal(analytics('r').baselineProfit,null);
});

test('joint consumables convert base package units without losing quantity or cents',()=>{
 const input={required:7,weights:[{orderId:'23',weight:23},{orderId:'43',weight:43}],average:15000,factor:30,available:1};
 const shares=globalThis.OtCutStock.splitConsumable(input);
 assert.equal(Math.round(shares.reduce((n,p)=>n+p.qty,0)*1e6),7000000);
 assert.equal(shares.reduce((n,p)=>n+Math.round(p.amount*100),0),350000);
 assert.throws(()=>globalThis.OtCutStock.splitConsumable({...input,available:0.2}));
});

function loadStock(){
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('function otPostedStock('),end=html.indexOf('window.otFreezeStockCosts = otFreezeStockCosts;',start);
 assert.ok(start>=0&&end>start);
 const context={window:{},otPurchaseReceived:globalThis.OtCutStock.purchaseReceived,otPendingQuantity:globalThis.OtCutStock.pendingQuantity,otQtyEqual:globalThis.OtCutStock.quantityEqual,otQtyExceeds:globalThis.OtCutStock.quantityExceeds,otWarehouseKinds:new Set(['purchase','stockOut','stockMove','stockReturn']),otSupplierKinds:new Set(['supplierReturn','supplierRefund','purchaseReversal','purchasePaymentReversal']),otSettled:t=>(t.paid??t.done)===true||t.done===true&&t.kind!=='purchase',otScaled:(n,...v)=>Math.round(v.reduce((a,b)=>a*b,1)*10**n),otLineCents:t=>Math.round(t.amount*100),otExactCents:x=>Math.round(x*100),otDateValid:x=>/^\d{4}-\d{2}-\d{2}$/.test(x),otText:x=>typeof x==='string'&&!!x.trim(),otHasId:x=>x!=null,otSameData:(a,b)=>JSON.stringify(a)===JSON.stringify(b),otLedgerAccounts:['cash']};
 return vm.runInNewContext(html.slice(start,end)+'\n({otFreezeStockCosts,otStockReport,needs:window.otPurchaseNeeds});',context);
}
test('joint stock journal freezes actual costs and preserves warehouse balance',()=>{
 const stock=loadStock();
 const materials=[{id:'m',name:'Material',unit:'pack'}],prior=[{id:'p',kind:'purchase',materialId:'m',qty:1,unit:'pack',materialBaseUnit:'pack',materialFactor:1,amount:15000,location:'main',date:'2026-12-01',done:true}];
 const entries=[2.439394,4.560606].map((qty,i)=>({id:'s'+i,kind:'stockOut',orderId:'o'+i,materialId:'m',qty,unit:'kg',materialBaseUnit:'pack',materialFactor:30,location:'main',date:'2026-12-02',done:true}));
 const journal=[...prior,...entries];
 stock.otFreezeStockCosts(journal,prior,materials);
 const report=stock.otStockReport(journal,materials);
 assert.equal(entries[0].stockCost,1219.70);
 assert.equal(entries[1].stockCost,2280.30);
 assert.equal(report.rows[0].value,11500);
 assert.equal(Math.round(report.rows[0].qty*30*1e6),23000000);
 assert.equal(report.issues.length,0);
 const excess={...entries[0],id:'excess',qty:24};
 assert.throws(()=>stock.otFreezeStockCosts([...journal,excess],journal,materials));
 assert.equal(stock.otStockReport(journal,materials).rows[0].value,11500);
 const legacyUnpaid={...prior[0],id:'legacy-unpaid',paid:false};
 const prepaid={...prior[0],id:'prepaid',paid:true,stockReceived:false};
 const unpaidReceipt={...prior[0],id:'receipt',paid:false,done:false,stockReceived:true,stockReceivedOn:'2026-12-03'};
 const issue={...entries[0],id:'between'};
 assert.equal(stock.otStockReport([legacyUnpaid,prepaid,unpaidReceipt],materials).rows[0].qty,1);
 assert.match(stock.otStockReport([legacyUnpaid,prepaid,unpaidReceipt,issue],materials).issues[0],/Недостаток материала/);
 assert.equal(stock.otStockReport([legacyUnpaid,prepaid,unpaidReceipt,{...issue,date:'2026-12-04'}],materials).issues.length,0);
});

test('dated receipts prorate discounted purchase cents and reject movements against a future part',()=>{
 const {otFreezeStockCosts,otStockReport,needs}=loadStock();
 const materials=[{id:'m',name:'Material',unit:'box'}];
 const base={materialId:'m',unit:'pcs',materialBaseUnit:'box',materialFactor:10,location:'main'};
 const p={...base,id:'p',kind:'purchase',qty:3,date:'2026-12-01',price:1,amount:2,
  grossAmount:3,discountAmount:1,account:'cash',paid:true,done:true,stockReceived:false,
  stockReceiptsV1:[{id:'first',date:'2026-12-02',qty:1}]};
 const demand={...base,id:'d',kind:'stockOut',orderId:'o',qty:3,date:'2026-12-01',done:false,amount:0};
 const hold=needs([p,demand],materials).rows[0];
 assert.ok(Math.abs(hold.incoming-.2)<1e-12);
 assert.ok(Math.abs(hold.available-.1)<1e-12);
 assert.equal(hold.deficit,0);
 const move={...base,id:'move',kind:'stockMove',toLocation:'branch',qty:1,date:'2026-12-03',done:true,amount:0};
 const issue={...demand,id:'use',location:'branch',qty:1,date:'2026-12-03',done:true};
 const complete={...p,stockReceived:true,stockReceivedOn:'2026-12-06',stockReceiptsV1:[...p.stockReceiptsV1,
  {id:'second',date:'2026-12-04',qty:1},{id:'third',date:'2026-12-06',qty:1}]};
 assert.equal(otStockReport([complete],materials).rows[0].value,2);
 assert.match(otStockReport([complete,{...move,qty:2}],materials).issues[0],/Недостаток/);
 otFreezeStockCosts([complete,move,issue],[p],materials);
 assert.equal(issue.stockCost,.67);
 const final=otStockReport([complete,move,issue],materials);
 assert.equal(final.issues.length,0);
 assert.ok(Math.abs(final.rows[0].qty-.2)<1e-12);
 assert.equal(final.rows[0].value,1.33);
 assert.equal(final.rows[0].locations.branch,0);
});

test('receipt history rejects repeated IDs, invalid dates, over-receipt and false completion',()=>{
 const {validateReceipts}=globalThis.OtCutStock;
 const opts={validDate:s=>typeof s==='string'&&/^2026-12-0[1-9]$/.test(s),validId:s=>!!s};
 const first={id:'a',date:'2026-12-02',qty:1};
 const p={kind:'purchase',qty:3,date:'2026-12-01',stockReceived:false,paid:false,stockReceiptsV1:[first]};
 assert.doesNotThrow(()=>validateReceipts(p,opts));
 for(const part of [{...first},{id:'b',date:'2026-12-01',qty:1},{id:'b',date:'2026-12-03',qty:3},
  {id:'b',date:'2026-12-03',qty:2},{id:'b',date:'2026-12-03',qty:0}])
  assert.throws(()=>validateReceipts({...p,stockReceiptsV1:[first,part]},opts));
 assert.throws(()=>validateReceipts({...p,stockReceived:true,stockReceivedOn:first.date},opts));
 const ids=new Set();
 validateReceipts(p,{...opts,ids});
 assert.throws(()=>validateReceipts(p,{...opts,ids}),/повторное/);
});

test('SIMPLE-001 R2 uses the common measurement, cutting, costing and quote modules',()=>{
 const geometry=require('../measure-geometry.js');
 const measurement=require('../measure-model.js');
 const {snapshot,compare}=require('../cost-compare.js');
 globalThis.OtEstimatePricing=require('../estimate-pricing.js');
 const windows=[[1550,1800,280,6],[2300,2950,280,1]];
 const rows=windows.map(([h,w,d,count],i)=>({id:String(i),mode:'simple',count,parts:measurement.simpleParts(w,h,d)}));
 const spec={rows,parts:rows.flatMap(row=>measurement.specification(row,geometry.expand)
  .map(part=>({...part,cutPlanningV1:{length:0,depth:0,useProfile:false}})))};
 const plan=model.compare(spec,{formats:[{length:3000,width:2000,cost:2200,sale:3550,discount:0}]},realShared);
 assert.equal(plan.count,7);
 assert.equal(plan.meters,36.95);
 assert.equal(plan.items.length,21);
 assert.deepEqual(plan.bars,[]);
 assert.ok(!plan.variants[0].costs.some(row=>row.name==='F-профиль'));
 const {sheets}=plan.variants[0];
 assert.equal(sheets.length,3);
 assert.equal(sheets.flatMap(s=>s.parts).length,21);
 for(const sheet of sheets){
  for(const [i,p] of sheet.parts.entries()){
   assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=sheet.width&&p.y+p.h<=sheet.height);
   for(const q of sheet.parts.slice(i+1)){
    assert.ok(p.x+p.w<=q.x||q.x+q.w<=p.x||p.y+p.h<=q.y||q.y+q.h<=p.y);
   }
  }
 }
 const materialCosts=[['Сэндвич','лист',sheets.length,2200],['Пена','шт.',3,500],['Cosmofen','шт.',1,441],
  ['Малярная лента','шт.',1,166.5],['Перлфикс','шт.',1,680]];
 assert.equal(model.productionCostSource({order:{importedCostsV1:materialCosts}},realShared).total,938750);
 const order={importedCostsV1:[...materialCosts,['Монтаж','п.м.',plan.meters,300]],importedTermsV1:{fee:0,vat:0}};
 const config={fee:0,vat:0,days:0};
 const {total:cost}=model.productionCostSource({order},realShared);
 assert.equal(cost,2047250);
 const total=model.proposedQuotePrice(cost,config,{mode:'margin',value:37},realShared);
 assert.equal(total,32496.03);
 const rowsForQuote=[['Белые откосы под штукатурку','п.м.',plan.meters,800]];
 const q=model.quoteAtPrice(rowsForQuote,{mode:'simple',vat:0},total,realShared);
 assert.equal(q.rows[0][2],36.95);
 const f=model.savedQuoteFinance(order,q,cost,realShared);
 assert.equal(f.profit,12023.53);
 assert.equal(Math.round(total/plan.meters*100),87946);
 assert.equal(Math.round(total/plan.count*100),464229);
 const base=snapshot({quote:total,cost:cost/100,profit:f.profit,sourceId:'quote:1'});
 const revised=model.proposedQuotePrice(cost,config,{mode:'manual',value:33000},realShared);
 assert.equal(compare(JSON.parse(JSON.stringify(base)),{initialQuote:total,quote:revised,cost:cost/100,
  initialProfit:f.profit,currentProfit:model.finance(revised,cost,config,realShared).profit}).profitChangeCents,50397);
 const restored=JSON.parse(JSON.stringify(base));
 const changedTerms={...config,fee:16};
 const recomputed=model.savedQuoteFinance({...order,importedTermsV1:changedTerms},q,cost,realShared);
 assert.notEqual(recomputed.profit,f.profit);
 const result=compare(restored,{quote:total,cost:cost/100,initialProfit:recomputed.profit,currentProfit:recomputed.profit});
 assert.equal(result.initialProfitCents,1202353);
 assert.equal(result.currentProfitCents,682417);
 assert.equal(result.profitChangeCents,-519936);
 assert.throws(()=>model.proposedQuotePrice(cost,{fee:16,vat:22},{mode:'margin',value:80},realShared),/меньше 100%/);
});

test('Prometey documented dimensions keep all declared long segments and approved aggregates distinct',()=>{
 const geometry=require('../measure-geometry.js');
 const measurement=require('../measure-model.js');
 const w=[[3500,2250,450,3],[2350,1400,430,1],[2100,950,650,1],
  [1800,1600,400,2],[2700,5250,350,1],[850,2450,400,1],[2700,2400,430,1],
  [2700,5300,400,1],[2700,2400,550,1],[2100,1600,450,1],[2100,1500,400,1],
  [2300,950,400,2],[1400,1400,420,1]];
 const declared=w.map(()=>null);
 declared[0]=[[[1750,450],[1750,450]],[[1750,450],[1750,450]],null];
 declared[4]=[null,null,[[1750,350],[1750,350],[1750,350]]];
 declared[7]=[null,null,[[2650,400],[2650,400]]];
 const synthetic={name:'Расширенная контрольная спецификация',w,windowSegments:declared,
  windowPlanning:w.map((_,i)=>({length:0,depth:0,useProfile:i===0,...(i===0?{allowance:100}:{})})),
  sills:[[2350,500,3],[1700,450,2],[2550,450,1],[1600,150,2],[1500,450,1]].map(([l,d,n])=>['Условное помещение','Danke',l,d,n]),paidWorks:[{id:'historical',name:'Ранее оплачен монтаж',quantity:1,unit:'п.м.',amount:300}],
  cost:[['Историческая контрольная себестоимость','усл.',1,86185.25]],
  simple:[],extended:[['Плановая коммерческая цена','усл.',1,205214]],mode:'Расширенное',fee:16,vat:0,paid:0,format:2000};
 const raw={version:1,data:[synthetic],cat:[]};
 const normalized=model.previewChatOrders(raw).orders[0];
 assert.throws(()=>model.previewChatOrders({...raw,data:[{...synthetic,windowSegments:undefined}]}),/составные детали/);
 assert.throws(()=>model.previewChatOrders({...raw,data:[{...synthetic,windowPlanning:[]}]}),/каждого типа/);
 assert.throws(()=>model.windowCutPlanning({length:-5}),/припуск панели/);
 assert.throws(()=>model.windowCutPlanning({useProfile:'false'}),/F-профиль/);
 const parts=normalized.windows.flatMap(([h,width,d,count],i)=>{
  const pieces=normalized.windowSegments[i];
  const parts=measurement.simpleParts(width,h,d).map((part,j)=>({...part,pieces:pieces?.[j]??undefined}));
  return measurement.specification({id:String(i),count,mode:'advanced',parts},geometry.expand)
   .map(part=>({...part,cutPlanningV1:normalized.windowPlanning[i]}));
 });
 assert.equal(parts.reduce((sum,p)=>sum+p.count,0),60);
 assert.equal(parts.reduce((sum,p)=>sum+Math.round(p.area*1e6),0)/1e6,51.0235);
 const grossMetres=parts.reduce((sum,p)=>sum+Math.round(p.linear*1000),0)/1000;
 assert.equal(grossMetres,117.3);
 const billableSlopes=parts.filter(p=>Number(p.windowId)<11).reduce((sum,p)=>sum+Math.round(p.linear*1000),0)/1000;
 assert.equal(billableSlopes,102,'ранее оплаченные окна помещения В исключены из оплачиваемых работ');
 const billableSills=normalized.sills.slice(0,-1).reduce((sum,s)=>sum+s.length*s.count,0)/1000;
 assert.equal(billableSills,16.2);
 assert.equal(billableSlopes+billableSills,118.2);
 const cut=model.compare({rows:w.map(row=>({count:row[3]})),parts},{norms:{length:50,depth:20,allowance:50}},realShared);
 assert.equal(cut.bars.length,15);
 assert.deepEqual(cut.bars.flatMap(bar=>bar.parts.map(p=>p.length)).sort((a,b)=>a-b),
  [...Array(12).fill(1850),...Array(3).fill(2350)]);
 const wide=cut.variants.find(v=>v.title==='2000×3000');
 assert.equal(wide.sheets.flatMap(s=>s.parts).length,60);
 assert.equal(wide.sheets.length,10);
 for(const sheet of wide.sheets)for(const [i,p] of sheet.parts.entries()){
  assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=sheet.width&&p.y+p.h<=sheet.height);
  for(const q of sheet.parts.slice(i+1))assert.ok(p.x+p.w<=q.x||q.x+q.w<=p.x||p.y+p.h<=q.y||q.y+q.h<=p.y);
 }
 assert.equal(normalized.paidWorks.length,1);
 const q=model.quote(normalized.extended,{mode:'extended',vat:0},realShared);
 assert.deepEqual(model.savedQuoteFinance({importedTermsV1:{fee:16}},q,8618525,realShared),{
  revenue:205214,cost:86185.25,fee:32834.24,vat:0,profit:86194.51,margin:86194.51/205214*100,perDay:null,
 });
});
