(function(root, factory) {
 if (typeof module === 'object' && module.exports) {
  require('./order-finance-breakdown.js');
  module.exports = factory(root, require('./multi-ai-exchange.js'), require('./ua-measurements.js'),
   require('./ua-norms-cutting.js'), require('./ua-order-commercial.js'), require('./ua-import-schema.js'));
 } else {
  root.OtUniversalAI = factory(root, root.OtMultiAI, root.OtUAMeasurements,
   root.OtUANormsCutting, root.OtUACommercial, root.OtUAImportSchema);
 }
})(globalThis, function(root, exchange, measurements, planning, commercial, importSchema) {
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
 return {format:'otkos31-ai-task',version:1,sections:data,missing,requiresReview:true,instructions:'Return only import-draft JSON using the provided schema. Use the commercial rows matching the forecast source. Do not invent missing amounts. Keep paid at zero and carry any supplied paidWorks as reference only, never as new charges.'};
}
// Trusted adapters: only core-derived aggregate numbers, never journal rows.
function journalFinance(entries, lineCents) {
 if (!Array.isArray(entries) || !entries.length) return;
 const projection = root.OtOrderFinanceBreakdown.previewJournal(entries, lineCents);
 if (projection.complete) return {unit:'kopecks', classified:projection.classified, detail:projection.detail};
}

// The planning core returns roubles. External finance fields use integer kopecks.
function quoteForecast(quote) {
 if (!quote || !['approved', 'draft'].includes(quote.source)) return;
 const result = {source:quote.source};
 if (quote.source === 'approved' && Number.isSafeInteger(quote.version) && quote.version > 0) result.version = quote.version;
 for(const key of ['feeRate','vatRate'])if(Number.isFinite(quote[key])&&quote[key]>=0&&quote[key]<=100)result[key]=quote[key];
 if(['simple','extended'].includes(quote.mode))result.mode=quote.mode;
 for (const key of ['revenue', 'cost', 'fee', 'vat', 'profit']) {
  if (!Number.isFinite(quote[key])) return;
  const cents = Math.round(quote[key] * 100);
  if (!Number.isSafeInteger(cents)) return;
  result[key] = cents;
 }
 return result;
}

// Historical work is reference metadata only. Do not copy names, IDs, payments or dates.
function paidWorkReferences(order) {
 if(!Array.isArray(order.importedPaidWorksV1))return;
 try {
  const knownUnits=new Set(['м','п.м.','п/м','м²','м2','шт.','шт','усл.','услуга']);
  return root.OtOrderPlanning.validatePaidWorks(order.importedPaidWorksV1).map((w,i)=>({
   id:'history-'+(i+1),name:'Ранее оплаченная работа '+(i+1),
   quantity:w.quantity,unit:knownUnits.has(w.unit)?w.unit:'ед.',amount:w.amount
  }));
 } catch { return undefined; }
}

function assembleFromCore(sections, selected, entries, lineCents) {
 const task = assembleTask(sections, selected);
 if (selected.includes('finance') && Array.isArray(entries)) {
  delete task.sections.finance;
  const finance = journalFinance(entries, lineCents);
  if (finance) task.sections.finance = finance;
 }
 if (selected.includes('importSchema')) task.sections.importSchema = importSchema.describe(exchange);
 task.missing = SECTIONS.filter(k => selected.includes(k) && !Object.hasOwn(task.sections, k));
 return task;
}

function fromOrder(order, selected, context = {}) {
 if (!order || typeof order !== 'object') throw Error('Order required');
 const task = assembleTask({}, selected);
 const has = key => selected.includes(key);
 const put = (key, value) => { if (value !== undefined) task.sections[key] = value; };
 if (has('measurements')) put('measurements', measurements.fromOrder(order, context.rows));
 if (has('norms')) put('norms', planning.normsFor(order, context.spec, context.inheritedNorms, context.cutAllowance));

 const projectCosts = has('purchasePrices') && typeof context.getCostSource === 'function';
 const needsVariant = has('cutting') || has('documents') || (has('purchasePrices') && !projectCosts && !Array.isArray(order.importedCostsV1));
 const variant = needsVariant && (order.calculationV1 || order.importedTermsV1)
  ? planning.resolvePlan(order, context.spec) : undefined;
 if (has('cutting')) put('cutting', planning.cuttingFor(order, context.spec, context.cutting, context.cuts, variant));
 // A revised estimate can be available before a cutting layout is confirmed.
 const costs = projectCosts ? context.getCostSource() ?? null : undefined;
 Object.assign(task.sections, commercial.orderSections(order, selected, variant, task.sections.cutting, costs));
 if (has('finance')) {
  const entries = context.entries;
  const projection = journalFinance(entries, context.lineCents);
  const forecast = quoteForecast(context.quoteForecast);
  const history=paidWorkReferences(order);
  if (projection || forecast || history!==undefined) {
   const finance = projection || {unit:'kopecks', journalStatus:entries?.length ? 'unclassified' : 'unavailable'};
   if (forecast) finance.quoteForecast = forecast;
   if (history!==undefined) finance.paidWorks = history;
   put('finance', finance);
  }
 }
 if (has('importSchema')) put('importSchema', importSchema.describe(exchange));
 task.missing = SECTIONS.filter(k => has(k) && !Object.hasOwn(task.sections, k));
 return task;
}
return Object.freeze({SECTIONS,assembleTask,assembleFromCore,fromOrder});
});
