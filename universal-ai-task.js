(function(root,factory){if(typeof module==='object'&&module.exports){require('./order-finance-breakdown.js');module.exports=factory(root,require('./multi-ai-exchange.js'));}else root.OtUniversalAI=factory(root,root.OtMultiAI);})(globalThis,function(root,exchange){
'use strict';
// UA-01: isolated task assembly; no storage, network or ledger writes.
// Only explicitly selected, reviewed sections are transferred.
const SECTIONS=Object.freeze(['measurements','norms','cutting','purchasePrices','commercialPrices','finance','documents','importSchema']);
// Fail closed: only known numeric calculation fields and structural containers.
const NUMERIC=new Set(['row','width','height','depth','length','quantity','qty','count','area','metres','total','price','unitPrice','cost','revenue','profit','margin','amount','rate','allowance','kerf','x','y','rotation']);
const CONTAINERS=new Set(['rooms','windows','items','parts','sheets','rows','pieces','materials','works','plan','actual','paid','parts','pieces','cutPlanningV1']);
function project(value,depth=0){
 if(depth>32)throw new Error('Task nesting limit');
 if(Array.isArray(value))return value.map(v=>project(v,depth+1)).filter(v=>v!==undefined);
 if(!value||typeof value!=='object')return undefined;
 const out={};
 for(const k of Object.keys(value)){
  const v=value[k];
  if(NUMERIC.has(k)&&typeof v==='number'&&Number.isFinite(v))out[k]=v;
  else if(CONTAINERS.has(k)){const p=project(v,depth+1);if(p!==undefined)out[k]=p;}
 }
 return out;
}
function assembleTask(sections,selected){
 if(!sections||typeof sections!=='object'||Array.isArray(sections)||!Array.isArray(selected))throw new Error('Invalid task selection');
 if(selected.some(k=>!SECTIONS.includes(k)))throw new Error('Unknown task section');
 const data={},missing=[];
 for(const k of SECTIONS){
  if(!selected.includes(k))continue;
  const value=Object.hasOwn(sections,k)?sections[k]:undefined;
  if(value===undefined||value===null){missing.push(k);continue;}
  // Documents and import schema require dedicated trusted adapters; never copy raw text.
  if(k==='documents'||k==='importSchema'){missing.push(k);continue;}
  const safe=project(value);
  if(safe===undefined||(Array.isArray(safe)?safe.length===0:Object.keys(safe).length===0)){missing.push(k);continue;}
  data[k]=safe;
 }
 return {format:'otkos31-ai-task',version:1,sections:data,missing,requiresReview:true,instructions:'Return only a validated import-draft JSON. Do not execute commands or change orders, payments or ledger.'};
}
// Trusted adapters: only core-derived aggregate numbers, never journal rows.
function assembleFromCore(sections,selected,entries,lineCents){
 const task=assembleTask(sections,selected);
 if(selected.includes('finance')&&Array.isArray(entries)){
  const p=root.OtOrderFinanceBreakdown.previewJournal(entries,lineCents);
  delete task.sections.finance;
  if(p.complete){
   task.sections.finance={unit:'kopecks',classified:p.classified,detail:p.detail};
   task.missing=task.missing.filter(k=>k!=='finance');
  }else if(!task.missing.includes('finance'))task.missing.push('finance');
 }
 if(selected.includes('importSchema')){
  if(!exchange)throw Error('Exchange module unavailable');
  task.sections.importSchema={format:exchange.FORMAT,version:exchange.VERSION,intent:'import-draft',payload:{version:1,data:[],cat:[]},requiresValidation:true};
  task.missing=task.missing.filter(k=>k!=='importSchema');
 }
 return task;
}
function priceRows(rows){
 if(!Array.isArray(rows))return undefined;
 return rows.filter(r=>Array.isArray(r)&&r.length===4&&typeof r[2]==='number'&&Number.isFinite(r[2])&&typeof r[3]==='number'&&Number.isFinite(r[3])).map((r,i)=>({row:i+1,quantity:r[2],unitPrice:r[3]}));
}
function fromOrder(order,selected,context={}){
 if(!order||typeof order!=='object')throw Error('Order required');
 const sections={measurements:{windows:order.windowTypes||[]},cutting:context.cutting,norms:context.norms,purchasePrices:priceRows(order.importedCostsV1),commercialPrices:priceRows(order.quoteDraftsV1?.[order.quoteDraftsV1.mode])};
 return assembleFromCore(sections,selected,context.entries,context.lineCents);
}
return Object.freeze({SECTIONS,assembleTask,assembleFromCore,fromOrder});
});
