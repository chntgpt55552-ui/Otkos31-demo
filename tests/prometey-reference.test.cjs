// Independent arithmetic acceptance fixture; anonymized case-prometey, source blob e670870.
const test=require('node:test'),assert=require('node:assert/strict');
const groups=[
 [[3500,2250,450,3],[2350,1400,430,1],[2100,950,650,1]],
 [[1800,1600,400,2],[2700,5250,350,1],[850,2450,400,1],[2700,2400,430,1],[2700,5300,400,1],[2700,2400,550,1],[2100,1600,450,1],[2100,1500,400,1]],
 [[2300,950,400,2],[1400,1400,420,1]]
];
const sills=[[2350,500,3],[1700,450,2],[2550,450,1],[1600,150,2],[1500,450,1]];
const purchase=[[12,468],[5,409.5],[3,139.5],[10,10.8],[1,477],[2,432],[15,76.5],[3,63],[9,22.5],[3.3,135],[7.45,405],[7.05,450],[500,1.08],[500,1.08],[500,1.08]];
const quote=[[10,3600],[30,540],[16,515],[7,185],[40,17],[5,535],[12,530],[10,690],[15,117],[4,80],[18,50],[700,1.4],[500,1.4],[500,1.4],[7.3575,1200],[41.4,800],[60.6,1000],[16.2,800],[1,6000]];
const cents=rows=>rows.reduce((s,[q,p])=>s+Math.round(q*p*100),0);
test('Prometey geometry distinguishes physical and payable quantities',()=>{
 const mm=g=>g.reduce((s,[h,w,d,n])=>s+(2*h+w)*n,0);
 assert.equal(groups.flat().reduce((s,r)=>s+r[3],0),17);
 assert.equal(mm(groups.flat()),117300);
 assert.equal(mm(groups.slice(0,2).flat()),102000);
 assert.equal(groups.flat().reduce((s,[h,w,d,n])=>s+(2*h+w)*d*n,0),51023500);
 assert.equal(sills.reduce((s,[l,d,n])=>s+l*n,0),17700);
 assert.equal(sills.slice(0,-1).reduce((s,[l,d,n])=>s+l*n,0),16200);
 assert.equal(sills.reduce((s,[l,d,n])=>s+l*d*n,0),7357500);
});
test('Prometey purchase and commercial rows reconcile in cents',()=>{
 assert.equal(cents(purchase),1932525);
 assert.equal(cents(purchase)+340000,2272525);
 assert.equal(cents(quote),20521400);
 const materials=cents(purchase)+340000+2200000;
 const cost=materials+3546000+600000;
 const fee=Math.round(cents(quote)*.16);
 assert.equal(materials,4472525);
 assert.equal(cost,8618525);
 assert.equal(fee,3283424);
 assert.equal(cost+fee,11901949);
 assert.equal(cents(quote)-cost-fee,8619451);
 assert.equal(cents(quote)-fee,17237976);
 assert.equal(8945175-cost,326650);
});

test('Prometey isolated rows reconcile through the production quote and cost engine',()=>{
 const fs=require('node:fs');
 globalThis.OtOrderShared=new Function(fs.readFileSync(require.resolve('../order-planning-shared.js'),'utf8')+';return OtOrderShared;')();
 require('../order-planning.js');
 require('../order-finance-breakdown.js');
 const model=globalThis.OtOrderPlanning;
 const salesRows=quote.map(([qty,price],i)=>['Коммерческая позиция '+i,'ед.',qty,price]);
 const centres=salesRows.map((_,i)=>[14,17].includes(i)?'sills':i===18?null:'slopes');
 const purchaseRows=[...purchase,[5,680],[10,2200],[102,300],[16.2,300],[1,6000]]
  .map(([qty,price],i)=>['Позиция сметы '+i,'ед.',qty,price]);
 const source=model.productionCostSource({order:{id:'fixture',importedCostsV1:purchaseRows}});
 const costs=source.rows.map((row,i)=>({...row,category:i<17?'materials':i===19?'transport':'labour',
  centre:i===19?'common':[9,10,11,18].includes(i)?'sills':'slopes'}));
 const offer={...model.quote(salesRows,{version:1,mode:'extended',vat:0}),fee:16};
 const params={offers:[{id:'quote',offer,centres}],costs,expectedRevenue:20521400,expectedCost:source.total,
  metres:{slopes:102,sills:16.2},allocation:'none'};
 const first=model.productionFinance(params);
 assert.equal(first.total.materials,4472525);
 assert.equal(first.total.labour,3546000);
 assert.equal(first.total.transport,600000);
 assert.equal(first.total.cost,8618525);
 assert.equal(first.total.fee,3283424);
 assert.equal(first.total.fullCost,11901949);
 assert.equal(first.total.profit,8619451);
 assert.equal(first.splitComplete,false);
 assert.equal(first.perMetre.total.metres,118.2);
 assert.equal(first.unassigned.transport,600000);

 // Apply the already approved all-lines scenario to a new offer, retaining the original.
 const discounted=model.commercialScenario(salesRows,{cost:source.total,meters:118.2,fee:16,vat:0,
  newFee:0,discount:16,scope:'all',categories:salesRows.map(()=> 'other')});
 const next={...model.quote(discounted.rows,{version:2,mode:'extended',vat:0}),fee:0};
 const second=model.productionFinance({...params,offers:[{id:'quote',offer:next,centres}],expectedRevenue:17237976});
 assert.equal(second.total.profit,first.total.profit);
 assert.equal(second.total.cost,first.total.cost);
 assert.deepEqual(offer.rows,salesRows);
});
