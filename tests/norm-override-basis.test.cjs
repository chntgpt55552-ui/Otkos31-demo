const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const ctx={structuredClone};
for(const file of ['order-planning-shared.js','order-planning.js'])runInNewContext(readFileSync(file,'utf8'),ctx);
const model=ctx.OtOrderPlanning;
const foam={costKey:'material:foam',name:'Пена',category:'Материалы',materialId:'A',unit:'шт.',qty:1,price:500,amount:50000,priceSource:'warehouse'};
const apply=(row,overrides)=>model.applyMeasuredCostOverrides({costs:[row]},overrides).costs[0];

test('Saved estimates bind corrections to their product and unit, not just a consumption rule',()=>{
 const edit={};
 model.setNormOverride(edit,foam,'price',555);
 model.setNormOverride(edit,foam,'qty',4);
 const before=JSON.stringify(edit);
 assert.equal(apply({...foam,name:'Пена 1',unit:'шт'},edit).amount,222000);
 for(const replacement of [{materialId:'B'},{unit:'коробка'},{materialId:null}]){
  const row={...foam,...replacement};
  assert.equal(model.normOverrideState(edit,row),'stale');
  assert.equal(apply(row,edit),row);
  assert.equal(JSON.stringify(edit),before);
 }
 const boxes={...foam,unit:'коробка',price:null,amount:null,priceSource:'missing'};
 const missing=()=>model.applyMeasuredCostOverrides({costs:[],missingMaterials:[boxes]},edit);
 assert.equal(missing().missingMaterials[0].qty,1);
 assert.equal(missing().total,0);
 model.setNormOverride(edit,boxes,'price',4000);
 assert.equal(missing().total,400000);
 assert.equal(missing().costs[0].qty,1);
 model.setNormOverride(edit,boxes,'price',undefined);
 assert.equal(edit.materialBasisV1,undefined);
 assert.equal(missing().missingMaterials[0].price,null);
});

test('Older unbound values are not silently discarded and a missing price stays unknown after restoring quantity',()=>{
 const row={...foam,price:null,amount:null,priceSource:'missing'};
 const edit={changes:{[row.costKey]:{qty:0}}};
 const base={costs:[],missingMaterials:[row]};
 const calc=()=>model.applyMeasuredCostOverrides(base,edit);
 const source=()=>model.productionCostSource({plan:calc()});
 assert.equal(model.normOverrideState(edit,row),'legacy');
 assert.equal(calc().excludedMaterials[0].qty,0);
 assert.equal(source().incomplete,undefined);
 assert.equal(source().rows.length,0);
 model.setNormOverride(edit,row,'qty',undefined);
 assert.equal(calc().excludedMaterials,undefined);
 assert.equal(source().missingMaterials[0].qty,1);
 assert.equal(source().missingMaterials[0].price,null);
 assert.equal(source().incomplete,true);
});
