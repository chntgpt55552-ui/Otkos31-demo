const test=require('node:test');
const assert=require('node:assert/strict');
const {totals,targetPrice,commercialOffer,verifyOffer}=require('../estimate-pricing.js');
const limit=1e12;

test('May project reaches the approved 45 percent margin',()=>{
 const terms={fixed:7092470,discount:0,rates:[0,0]};
 const price=targetPrice(terms,4500,limit);
 assert.equal(price,12895400);
 assert.equal(totals(price,terms).margin,45);
});

test('percentage fees apply to revenue after discount and enter costs once',()=>{
 const terms={fixed:100000,discount:5000,rates:[1000,500]};
 const price=targetPrice(terms,2000,limit);
 assert.equal(price,158847);
 const result=totals(price,terms);
 assert.equal(result.revenue,153847);
 assert.equal(result.cost,123077);
 assert.equal(result.profit,30770);
 assert.ok(result.margin>=20);
});

test('target price moves up a cent if individual fee rounding lowers margin',()=>{
 const terms={fixed:1,discount:0,rates:[2500,2500]};
 assert.equal(totals(2,terms).profit,-1);
 assert.equal(targetPrice(terms,0,limit),3);
});

test('unreachable margins and out-of-range prices produce useful errors',()=>{
 assert.throws(()=>targetPrice({fixed:100,discount:0,rates:[1000,500]},8500,limit),/меньше 100%/);
 assert.throws(()=>targetPrice({fixed:limit,discount:0,rates:[0,0]},5000,limit),/превышает предел/);
});

test('commercial offer distributes the chosen price without losing a cent',()=>{
 const items=[{name:'Белые откосы',unit:'п/м',quantity:2,weight:200000},
  {name:'Ламинированные откосы',unit:'п/м',quantity:1.5,weight:195000}];
 const quote=commercialOffer(420003,13334,items);
 assert.deepEqual(quote,{gross:420003,discount:13334,total:406669,lines:[
  {name:'Белые откосы',unit:'п/м',quantity:2,amount:212660},
  {name:'Ламинированные откосы',unit:'п/м',quantity:1.5,amount:207343},
 ]});
 assert.throws(()=>verifyOffer({...quote,total:406668}),/итог коммерческого предложения/);
 assert.throws(()=>commercialOffer(1,2,items),/стоимость и скидку/);
});
