const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createModeStorage}=require('../mode-storage.js');
test('test mode never changes existing work data',()=>{
 const m=new Map([['orders','real'],['stock','real-stock']]);
 const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
 const work=createModeStorage(storage,'work'),demo=createModeStorage(storage,'test');
 for(const k of ['orders','stock','directories','orders-previous-good','wage-tariffs']){
  const original=work.getItem(k);
  assert.equal(demo.getItem(k),null);
  demo.setItem(k,'demo');
  assert.equal(demo.getItem(k),'demo');
  assert.equal(work.getItem(k),original);
  demo.removeItem(k);
  assert.equal(work.getItem(k),original);
 }
 assert.throws(()=>createModeStorage(storage,'invalid'));
});
