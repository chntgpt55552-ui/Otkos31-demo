/* DEV-CHAT-001: provider-neutral offline interchange. Never execute commands or post ledger entries. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OtMultiAI=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const FORMAT='otkos31-ai-exchange',VERSION=1,MAX=2000000;
function plain(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;}
function parse(raw){if(typeof raw!=='string'||raw.length>MAX)throw Error('Размер пакета превышен');let obj;try{obj=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));}catch{throw Error('Некорректный JSON');}return obj;}
function keys(o,allowed){if(!plain(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('Неподдерживаемая структура пакета');}
// Determine the route, not validity: each format still uses its original validator.
function classifyImport(raw){
 if(typeof raw!=='string'||raw.length>MAX)throw Error('Размер пакета превышен');
 const text=raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
 if(!text.startsWith('{')&&!text.startsWith('['))return {kind:'measurements',text};
 let value;try{value=JSON.parse(text);}catch{throw Error('Ошибка JSON. Проверьте содержимое файла или вставленный текст.');}
 if(value?.format===FORMAT||value?.['формат']==='otkos31.private.review-snapshot'||(value?.version!==undefined&&Object.hasOwn(value,'data')))return {kind:'calculation',text,value};
 // The simple measurement route cannot represent extra order/geometry fields.
 // Reject them instead of allowing the original dimension parser to discard them.
 if(value?.schemaVersion===1&&value.units==='mm'&&Array.isArray(value.windows)){
  const extra=Object.keys(value).filter(k=>!['schemaVersion','units','windows'].includes(k));
  if(extra.length)throw Error('Неподдерживаемые поля замеров: '+extra.join(', ')+'. Используйте полный расчёт или конструктор.');
  for(const row of value.windows){
   if(!plain(row))throw Error('Некорректная строка замеров');
   const specific=['leftDepth','rightDepth','topDepth'].some(k=>Object.hasOwn(row,k));
   const allowed=['height','width','count',...(specific?['leftDepth','rightDepth','topDepth']:['depth'])];
   const fields=Object.keys(row).filter(k=>!allowed.includes(k));
   if(fields.length)throw Error('Неподдерживаемые поля замера: '+fields.join(', ')+'. Используйте полный расчёт или конструктор.');
  }
 }
 return {kind:'measurements',text,value};
}
function inspect(input,preview){
 const obj=typeof input==='string'?parse(input):input;
 keys(obj,['format','version','intent','payload']);
 if(obj.format!==FORMAT||obj.version!==VERSION)throw Error('Неподдерживаемая версия обмена');
 if(obj.intent!=='import-draft')throw Error('Пакет не предназначен для импорта черновика');
 keys(obj.payload,['version','data','cat']);
 if(obj.payload.version!==1)throw Error('Неподдерживаемая версия заказа');
 if(typeof preview!=='function')throw Error('Валидатор заказов не подключён');
 const validated=preview(obj.payload);
 if(!validated||!Array.isArray(validated.orders)||!validated.orders.length)throw Error('Пакет не содержит заказов');
 return validated;
}
function makeImport(payload){keys(payload,['version','data','cat']);if(payload.version!==1||!Array.isArray(payload.data)||!payload.data.length)throw Error('Некорректный черновик');return {format:FORMAT,version:VERSION,intent:'import-draft',payload:JSON.parse(JSON.stringify(payload))};}
// Reviewed calculation context for the owner, not the anonymized UA-01 task.
// Labels, prices and paid-work reconciliation keys are intentional. Never
// stringify arbitrary source objects: a field may contain another object,
// an array, a getter or a toJSON hook that has no place in this format.
const calculationSchema=(()=>{
 const n='number',s='string',b='boolean';
 const xy={x:n,y:n},segment={length:n,depth:n};
 const edge={...segment,rise:n,enabled:b,pieces:[segment]};
 const cut={length:n,depth:n,allowance:n,useProfile:b};
 const windowRow={
  name:s,count:n,mode:s,geometry:s,width:n,height:n,depth:n,drawingWidth:n,drawingHeight:n,
  measurementKind:s,openingCount:n,cuttingMaterial:s,finish:s,color:s,filmLG:s,copyNos:[n],
  cutPlanningV1:cut,stockSource:s,sourcePools:[{id:s,length:n,depth:n,newCount:n,existingCount:n}],
  nodes:[{...xy,...edge}],
  parts:[{...edge,side:s,geometry:s,direction:s,radius:n,angle:n,from:xy,to:xy,
   stockSource:s,sourcePool:s,cutPlanningV1:cut}]
 };
 const lines=[[s,s,n,n]],commissions=[{name:s,rate:n,amountCents:n}];
 const groups=[{name:s,unit:s,role:s}],volume={metres:n,openings:n};
 return {
  name:s,windowTypes:[windowRow],
  importedSillsV1:[{label:s,material:s,length:n,depth:n,count:n}],
  importedPaidWorksV1:[{id:s,name:s,quantity:n,unit:s,amount:n}],
  importedCostsV1:lines,
  quoteDraftsV1:{mode:s,simple:lines,extended:lines,vat:n,fee:n,commissionRowsV1:commissions,
   pricingVolumeV1:{simple:volume,extended:volume},categories:{simple:[s],extended:[s]},
   customerFormV1:groups,pausedCustomerFormV1:groups},
  importedTermsV1:{fee:n,vat:n,format:n,extras:n,days:n,commissionRowsV1:commissions,
   formats:[{length:n,width:n,cost:n,sale:n,discount:n}],
   norms:{length:n,depth:n,foam:n,glue:n,tape:n,profile:n,allowance:n},
   prices:{foam:n,glue:n,tape:n,bags:n,profile:n,labor:n,delivery:n}}
 };
})();
function exportValue(value,schema){
 const fail=()=>{throw Error('Проверьте структуру расчётных полей. Экспорт остановлен без изменений.');};
 if(value===null)return null;
 if(typeof schema==='string'){
  if(typeof value!==schema||(schema==='number'&&!Number.isFinite(value)))fail();
  return value;
 }
 if(Array.isArray(schema)){
  if(!Array.isArray(value)||(schema.length>1&&value.length!==schema.length))fail();
  const out=[];
  for(let i=0;i<value.length;i++){
   const item=Object.getOwnPropertyDescriptor(value,i);
   if(!item||!Object.hasOwn(item,'value'))fail();
   out.push(exportValue(item.value,schema.length===1?schema[0]:schema[i]));
  }
  return out;
 }
 if(!plain(value))fail();
 const out={};
 for(const [key,shape] of Object.entries(schema)){
  const item=Object.getOwnPropertyDescriptor(value,key);
  if(!item)continue;
  if(!Object.hasOwn(item,'value'))fail();
  if(item.value!==undefined)out[key]=exportValue(item.value,shape);
 }
 return out;
}
function exportOrder(order){
 if(!plain(order))throw Error('Заказ не выбран');
 const payload=exportValue(order,calculationSchema);
 if(!payload.name?.trim())throw Error('Заказ не выбран');
 // Pool references matter only within a single window. Keep their relation
 // while removing local identifiers. Paid-work IDs must round-trip exactly.
 for(const row of payload.windowTypes??[]){
  const pools=new Map();
  for(const [i,pool] of (row?.sourcePools??[]).entries()){
   if(!pool?.id||pools.has(pool.id))throw Error('Проверьте группы складских деталей');
   const alias='pool-'+(i+1);
   pools.set(pool.id,alias);pool.id=alias;
  }
  for(const part of row?.parts??[]){
   if(part?.sourcePool==null)continue;
   if(!pools.has(part.sourcePool))throw Error('Проверьте источник складской детали');
   part.sourcePool=pools.get(part.sourcePool);
  }
 }
 return {format:FORMAT,version:VERSION,intent:'calculation-context',payload};
}

/* Converts a local calculation context into a new-order draft only when geometry is
 * representable exactly. Never infer missing measurements, prices or payments. */
function draftFromContext(context,preview){
 const env=typeof context==='string'?parse(context):context;
 keys(env,['format','version','intent','payload']);
 if(env.format!==FORMAT||env.version!==VERSION||env.intent!=='calculation-context')throw Error('Ожидается экспорт расчётного контекста');
 const p=env.payload;
 keys(p,['name','windowTypes','importedSillsV1','importedCostsV1','quoteDraftsV1','importedTermsV1','importedPaidWorksV1']);
 if(typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.windowTypes)||!p.windowTypes.length)throw Error('Недостаточно замеров для черновика');
 const windows=[],labels=[],segments=[],planning=[];
 for(const t of p.windowTypes){
  if(!plain(t)||typeof t.name!=='string'||!Array.isArray(t.parts)||t.parts.length!==3||t.geometry!=='rectangle')throw Error('Геометрия требует ручной сверки');
  if(t.cuttingMaterial!==undefined&&t.cuttingMaterial!=='white')throw Error('Пакет черновика не сохраняет индивидуальный материал откосов. Используйте резервную копию для полного переноса.');
  const sides=t.parts;
  const [left,right,top]=sides;
  const depths=sides.map(x=>x.depth);
  if(depths.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<=0))throw Error('Глубины требуют ручной сверки');
  const row=[t.height,t.width,depths[0],t.count,depths[1],depths[2]];
  const pieces=sides.map(x=>x.pieces===undefined?null:x.pieces.map(y=>[y.length,y.depth]));
  if(sides.some(x=>x.enabled!==true)||sides.some(x=>x.pieces!==undefined&&!Array.isArray(x.pieces)))throw Error('Отключённые или неизвестные стороны требуют сверки');
  windows.push(row);labels.push(t.name);segments.push(pieces.some(Boolean)?pieces:null);
  planning.push(t.cutPlanningV1===undefined?null:t.cutPlanningV1);
 }
 const draft=p.quoteDraftsV1,terms=p.importedTermsV1;
 if(!plain(draft)||!plain(terms)||!['simple','extended'].includes(draft.mode))throw Error('Отсутствует подтверждённая структура КП');
 if(!Array.isArray(draft.simple)||!Array.isArray(draft.extended)||!Array.isArray(p.importedCostsV1))throw Error('Не хватает строк КП или затрат');
 if(!Array.isArray(p.importedSillsV1||[])||!Array.isArray(p.importedPaidWorksV1||[]))throw Error('Некорректные подоконники или оплаченные работы');
 const payload={version:1,data:[{
  name:p.name,w:windows,windowLabels:labels,windowSegments:segments,
  ...(planning.some(x=>x!==null)?{windowPlanning:planning}:{}),
  sills:(p.importedSillsV1||[]).map(x=>[x.label,x.material,x.length,x.depth,x.count]),
  paidWorks:p.importedPaidWorksV1||[],cost:p.importedCostsV1,
  simple:draft.simple,extended:draft.extended,mode:draft.mode==='simple'?'Простое':'Расширенное',
  fee:terms.fee,vat:terms.vat,paid:0,format:terms.format
 }],cat:[]};
 const result=makeImport(payload);
 inspect(result,preview); // Mandatory real-core validation before presenting a transferable draft.
 return result;
}
return Object.freeze({FORMAT,VERSION,classifyImport,inspect,makeImport,exportOrder,draftFromContext});
});
