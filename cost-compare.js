/* DEV-005-COST-COMPARE: pure read-only model, monetary values in kopecks. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OtCostCompare=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function kopecks(v,label,allowNegative=false){if(typeof v!=='number'||!Number.isFinite(v)||(!allowNegative&&v<0)||Math.abs(v*100-Math.round(v*100))>1e-7||!Number.isSafeInteger(Math.round(v*100)))throw Error('Некорректная сумма: '+label);return Math.round(v*100);}
function snapshot({quote,cost,sourceId}){if(typeof sourceId!=='string'||!sourceId.trim())throw Error('Не указан источник исходного снимка');return Object.freeze({schema:1,quoteCents:kopecks(quote,'КП'),costCents:kopecks(cost,'себестоимость'),sourceId:sourceId.trim()});}
function compare(base,{quote,cost,actualProfit=null,initialQuote=quote,initialProfit,currentProfit}){
 if(!base)return {available:false,reason:'Исходный снимок отсутствует'};
 if(base.schema!==1||!Number.isSafeInteger(base.quoteCents)||base.quoteCents<0||!Number.isSafeInteger(base.costCents)||base.costCents<0||typeof base.sourceId!=='string'||!base.sourceId)throw Error('Повреждён исходный снимок');
 const q=kopecks(quote,'КП'),c=kopecks(cost,'текущая себестоимость');
 if(kopecks(initialQuote,'исходное КП')!==base.quoteCents)throw Error('Зафиксированное КП изменилось: сравнение запрещено');
 const before=initialProfit===undefined?base.quoteCents-base.costCents:kopecks(initialProfit,'исходная прибыль',true);
 const after=currentProfit===undefined?q-c:kopecks(currentProfit,'текущая прибыль',true);
 const saving=base.costCents-c;
 return {available:true,quoteCents:q,initialQuoteCents:base.quoteCents,initialCostCents:base.costCents,currentCostCents:c,savingsCents:saving,initialProfitCents:before,currentProfitCents:after,profitChangeCents:after-before,actualProfitCents:actualProfit===null?null:kopecks(actualProfit,'фактическая прибыль',true),sourceId:base.sourceId};
}
return Object.freeze({snapshot,compare});
});
