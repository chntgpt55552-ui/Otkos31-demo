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
function exportOrder(order){
 if(!plain(order)||typeof order.name!=='string'||!order.name.trim())throw Error('Заказ не выбран');
 // Export only calculation fields, never journal, contacts, identifiers or payment details.
 const fields=['name','windowTypes','importedSillsV1','importedCostsV1','quoteDraftsV1','importedTermsV1','importedPaidWorksV1'];
 const payload={};for(const k of fields)if(Object.hasOwn(order,k)&&order[k]!==undefined)payload[k]=JSON.parse(JSON.stringify(order[k]));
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
