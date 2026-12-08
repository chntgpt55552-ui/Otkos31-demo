/* DEV-005-COST-COMPARE: pure read-only model, monetary values in kopecks. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OtCostCompare=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function kopecks(v,label,allowNegative=false){if(typeof v!=='number'||!Number.isFinite(v)||(!allowNegative&&v<0)||Math.abs(v*100-Math.round(v*100))>1e-7||!Number.isSafeInteger(Math.round(v*100)))throw Error('Некорректная сумма: '+label);return Math.round(v*100);}
function snapshot({quote,cost,profit,sourceId}){
 if(typeof sourceId!=='string'||!sourceId.trim())throw Error('Не указан источник исходного снимка');
 const baseline={schema:1,quoteCents:kopecks(quote,'КП'),costCents:kopecks(cost,'себестоимость'),sourceId:sourceId.trim()};
 if(profit!==undefined)baseline.profitCents=kopecks(profit,'исходная прибыль',true);
 return Object.freeze(baseline);
}
function compare(base,{quote,cost,actualProfit=null,initialQuote=quote,initialProfit,currentProfit}){
 if(!base)return {available:false,reason:'Исходный снимок отсутствует'};
 if(base.schema!==1||!Number.isSafeInteger(base.quoteCents)||base.quoteCents<0||!Number.isSafeInteger(base.costCents)||base.costCents<0||typeof base.sourceId!=='string'||!base.sourceId)throw Error('Повреждён исходный снимок');
 const q=kopecks(quote,'КП'),c=cost===null?null:kopecks(cost,'текущая себестоимость');
 if(kopecks(initialQuote,'исходное КП')!==base.quoteCents)throw Error('Зафиксированное КП изменилось: сравнение запрещено');
 if(base.profitCents!==undefined&&!Number.isSafeInteger(base.profitCents))throw Error('Повреждён исходный снимок');
 const before=base.profitCents??(initialProfit===undefined?base.quoteCents-base.costCents:
  initialProfit===null?null:kopecks(initialProfit,'исходная прибыль',true));
 const after=currentProfit===undefined?(c===null?null:q-c):
  currentProfit===null?null:kopecks(currentProfit,'текущая прибыль',true);
 const saving=c===null?null:base.costCents-c;
 const profitChange=before===null||after===null?null:after-before;
 return {available:true,quoteCents:q,initialQuoteCents:base.quoteCents,initialCostCents:base.costCents,currentCostCents:c,savingsCents:saving,initialProfitCents:before,currentProfitCents:after,profitChangeCents:profitChange,actualProfitCents:actualProfit===null?null:kopecks(actualProfit,'фактическая прибыль',true),sourceId:base.sourceId};
}
return Object.freeze({snapshot,compare});
});
