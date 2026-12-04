/* DEV-CHAT-001: provider-neutral offline interchange. Never execute commands or post ledger entries. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OtMultiAI=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const FORMAT='otkos31-ai-exchange',VERSION=1,MAX=2000000;
function plain(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;}
function parse(raw){if(typeof raw!=='string'||raw.length>MAX)throw Error('Размер пакета превышен');let obj;try{obj=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));}catch{throw Error('Некорректный JSON');}return obj;}
function keys(o,allowed){if(!plain(o)||Object.keys(o).some(k=>!allowed.includes(k)))throw Error('Неподдерживаемая структура пакета');}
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
return Object.freeze({FORMAT,VERSION,inspect,makeImport,exportOrder});
});
