const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context={structuredClone};
for(const name of ['order-planning-shared.js','order-planning.js'])vm.runInNewContext(fs.readFileSync(name,'utf8'),context);
const {measuredCostPlan,applyMeasuredCostOverrides,isInternalMeterWork,terms,productionCostSource}=context.OtOrderPlanning;
function measure(groups){
 return {
  rows:groups.map(g=>({count:g.count})),
  parts:groups.flatMap(g=>[['Левая',g.height],['Правая',g.height],['Верхняя',g.width]].map(([side,length])=>({
   orderId:g.orderId,windowId:g.orderId,planningLabor:g.rate,finish:'white',side,length,count:g.count,depth:200,
  }))),
 };
}
const west={orderId:'west',count:2,height:1500,width:1000,rate:300};
const east={orderId:'east',count:1,height:1400,width:1200,rate:350};
const material=(v,k)=>v.costs.find(r=>r.costKey==='material:'+k);
const labor=(v,id)=>v.costs.find(r=>r.qtyLocked&&r.orderId===id);
test('norms follow updated measurements; an explicit choice and individual edits survive order, group and quantity changes',()=>{
 const cfg=terms({norms:{foam:2}}),spec=measure([west,east]);
 const order={id:'synthetic',calculationV1:{terms:cfg,chosen:1,measurements:'old'},quoteVersionsV1:[{total:30000}],untouched:{orders:1}};
 const base=measuredCostPlan({order,spec}).variant;
 assert.equal(base.title,'2000×3000');assert.equal(labor(base,'west').qty,8);assert.equal(labor(base,'east').qty,4);
 assert.equal(material(base,'foam').qty,2);
 order.normCostOverridesV1={changes:{
  [labor(base,'east').costKey]:{price:450},[material(base,'foam').costKey]:{qty:7,price:520},
 },added:[
  {id:'fixed-work',category:'Зарплата',name:'Установка креплений',unit:'шт.',qty:3,price:150},
  {id:'tape',category:'Материалы',name:'Уплотнительный шнур',unit:'п.м.',qty:12.5,price:30},
 ]};
 const stored=JSON.stringify(order);
 const updated=measure([{...east,count:3},west]);
 const {plan,variant}=measuredCostPlan({order,spec:updated});
 assert.equal(plan.meters,20);assert.equal(labor(variant,'east').qty,12);assert.equal(labor(variant,'east').price,450);
 assert.equal(labor(variant,'west').qty,8);assert.equal(labor(variant,'west').price,300);
 assert.equal(material(variant,'foam').qty,7);assert.equal(material(variant,'foam').price,520);
 assert.equal(material(plan.variants[1],'foam').qty,3);assert.equal(material(plan.variants[1],'foam').price,500);
 assert.equal(variant.costs.find(r=>r.costKey==='added:fixed-work').amount,45000);
 assert.equal(variant.costs.find(r=>r.costKey==='added:tape').amount,37500);
 assert.equal(variant.total,variant.costs.reduce((sum,r)=>sum+r.amount,0));
 assert.equal(productionCostSource({plan:variant}).total,variant.total);
 assert.equal(JSON.stringify(order),stored);
 const one=measuredCostPlan({order,spec:measure([west])}).variant;
 assert.equal(one.costs.filter(r=>r.qtyLocked).length,1);assert.equal(labor(one,'west').price,300);
});
test('a direct override cannot forge geometric labour or create free-form labour metres',()=>{
 const spec=measure([west]),base=measuredCostPlan({order:{},spec}).variant;
 const laborKey=labor(base,'west').costKey;
 assert.throws(()=>applyMeasuredCostOverrides(base,{changes:{[laborKey]:{qty:150}}}),/только в замерах/);
 for(const unit of ['м','п.м.','п/м','пог. м','м.п.']){
  const entry={id:'added',category:'Зарплата',name:'Работа',unit,qty:5,price:310};
  assert.throws(()=>applyMeasuredCostOverrides(base,{added:[entry]}),/только в замерах/);
  assert.equal(isInternalMeterWork({name:'F-профиль',unit}),false);
  assert.equal(isInternalMeterWork({name:'Плинтус',unit}),false);
  assert.equal(isInternalMeterWork({name:'Монтаж подоконника',unit}),true);
 }
 assert.throws(()=>applyMeasuredCostOverrides(base,{changes:{[material(base,'foam').costKey]:{qty:null}}}),/количество/);
 const removed=applyMeasuredCostOverrides(base,{changes:{[material(base,'foam').costKey]:{qty:0}}});
 assert.equal(material(removed,'foam').amount,0);
});
test('the first measurement uses inherited settings; a confirmed unavailable format and absent geometry cannot report a cost',()=>{
 const spec=measure([west]), cfg=terms({norms:{foam:1}});
 const {plan,variant}=measuredCostPlan({order:{},spec,terms:cfg,cuttingSettings:{width:3000,height:2000}});
 assert.equal(variant.title,'2000×3000');assert.equal(material(variant,'foam').qty,2);
 const order={calculationV1:{terms:cfg,chosen:0,measurements:JSON.stringify(spec)},cuttingSettings:{width:3000,height:2000}};
 assert.equal(measuredCostPlan({order,spec}).variant.index,0);
 assert.throws(()=>measuredCostPlan({order:{...order,calculationV1:{...order.calculationV1,chosen:7}},spec}),/формата/);
 assert.throws(()=>measuredCostPlan({order,spec:{rows:[],parts:[]}}),/замеры/);
 const sku=plan.variants[1].costs[0].costKey;
 const narrower=applyMeasuredCostOverrides(plan.variants[0],{changes:{[sku]:{price:1}}});
 assert.equal(narrower.panel,plan.variants[0].panel);
 const sameSize=terms({formats:[cfg.formats[0],{...cfg.formats[0],cost:5000}]});
 const alternatives=measuredCostPlan({order:{},spec,terms:sameSize}).plan.variants;
 const firstSku=alternatives[0].costs[0].costKey;
 assert.notEqual(firstSku,alternatives[1].costs[0].costKey);
 assert.equal(applyMeasuredCostOverrides(alternatives[1],{changes:{[firstSku]:{price:1}}}).panel,alternatives[1].panel);
});
