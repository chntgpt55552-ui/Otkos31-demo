const test=require('node:test');
const assert=require('node:assert/strict');
require('../order-planning.js');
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
test('production counts unique project dates and separate brigade dates',()=>{
 const entries=[{id:'w1',orderId:'a',kind:'accrual',qty:42,unit:'п/м',done:true},{id:'w2',orderId:'b',kind:'accrual',qty:35,unit:'п/м',done:true},...['a','b'].map((id,i)=>({id:'s'+i,orderId:id,kind:'salaryPlan',done:true,stageId:'s'+i,workId:'w'+(i+1),brigadeId:id,date:'2026-12-01',qty:i?35:42}))];
 const k=productionKpi(entries,()=>({current:10000,earned:20000}));
 assert.equal(k.days,1);assert.equal(k.profitPerDay,20000);assert.equal(k.brigades.length,2);assert.equal(k.brigades[0].units[0].perDay,42);
 assert.equal(productionKpi(entries.slice(0,3),()=>({current:10000,earned:20000})).profitPerDay,null);
 assert.throws(()=>productionKpi([...entries,entries[2]],()=>({current:10000,earned:20000})));
});

const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const realShared=vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../order-planning-shared.js'),'utf8')+'\nOtOrderShared;');
require('../cutting-stock.js');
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

test('joint stock journal freezes actual costs and preserves warehouse balance',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=html.indexOf('function otPostedStock('),end=html.indexOf('window.otFreezeStockCosts = otFreezeStockCosts;',start);
 assert.ok(start>=0&&end>start);
 const context={window:{},otWarehouseKinds:new Set(['purchase','stockOut','stockMove','stockReturn']),otSupplierKinds:new Set(),otSettled:t=>t.done===true,otScaled:(n,...v)=>Math.round(v.reduce((a,b)=>a*b,1)*10**n),otLineCents:t=>Math.round(t.amount*100),otExactCents:x=>Math.round(x*100),otDateValid:x=>/^\d{4}-\d{2}-\d{2}$/.test(x),otText:x=>typeof x==='string'&&!!x.trim(),otHasId:x=>x!=null,otSameData:(a,b)=>JSON.stringify(a)===JSON.stringify(b),otLedgerAccounts:['cash']};
 const stock=vm.runInNewContext(html.slice(start,end)+'\n({otFreezeStockCosts,otStockReport});',context);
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
});
