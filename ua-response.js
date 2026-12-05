(function (root, factory) {
 const api = factory();
 if (typeof module === 'object' && module.exports) module.exports = api;
 else root.OtUAResponse = api;
})(globalThis, function () {
 'use strict';
 const fields = Object.freeze([
  ['windows','Окна, шт.'], ['slopes','Откосы, п.м.'], ['sills','Подоконники, шт.'],
  ['sillMetres','Подоконники, п.м.'], ['paidWorks','Исторические работы, поз.'], ['revenue','Сумма КП'], ['cost','Плановая себестоимость'],
  ['fee','Комиссия'], ['vat','НДС'], ['profit','Плановая прибыль']
 ]);
 function measurements(rows, parts, sills) {
  return {
   windows:rows?.length ? rows.reduce((n,r)=>n+r.count,0) : null,
   slopes:parts?.length ? parts.reduce((n,r)=>n+r.linear,0) : null,
   sills:sills?.reduce((n,r)=>n+r.count,0) ?? null,
   sillMetres:sills?.reduce((n,r)=>n+r.length*r.count/1000,0) ?? null
  };
 }
 function draft(order, model, lineCents, dimensions) {
  const offer = model.quote(order[order.mode], {project:order.name,mode:order.mode,vat:order.vat});
  const cost = order.cost.length ? order.cost.reduce((n,r)=>n+lineCents(r[2],r[3]),0) : null;
  const finance = model.finance(offer.total,cost??0,{fee:order.fee,vat:order.vat});
  return {...dimensions, paidWorks:order.paidWorks.length, ...finance, cost:cost===null?null:finance.cost, profit:cost===null?null:finance.profit};
 }
 function differences(a,b) {
  const millimetres = x=>Math.round(x*1000);
  const numberOf = (x,k)=>k==='slopes'||k==='sillMetres'?millimetres(x):['windows','sills','paidWorks'].includes(k)?x:Math.round(x*100);
  return fields.map(([key,label])=>{
   const left=a?.[key], right=b?.[key];
   const scale=key==='slopes'||key==='sillMetres'?1000:['windows','sills','paidWorks'].includes(key)?1:100;
   const delta=Number.isFinite(left)&&Number.isFinite(right)?(numberOf(left,key)-numberOf(right,key))/scale:null;
   return {key,label,left:left??null,right:right??null,delta};
  });
 }
 // Exact comparison of normalized draft data as well as numerically rounded totals.
 function changedSections(a,b) {
  const windows=o=>o.windows.map(([h,w,d,n,r=d,t=d])=>[h,w,d,n,r,t]);
  const planning=o=>o.windowPlanning.map(x=>x&&[x.length??null,x.depth??null,x.allowance??null,x.useProfile??null]);
  const pricing=rows=>rows.map(([name,unit,qty,price])=>[name.trim(),unit.trim(),qty,price]);
  const entries = [
   ['Замеры и помещения', o=>[windows(o),o.windowLabels,o.windowSegments]],
   ['Припуски и формат листа', o=>[planning(o),o.format]],
   ['Подоконники', o=>o.sills],
   ['Себестоимость по строкам', o=>pricing(o.cost)],
   ['Строки, режим и ставки КП', o=>[pricing(o.simple),pricing(o.extended),o.mode,o.fee,o.vat]],
   ['Исторические работы', o=>[...o.paidWorks].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)]
  ];
  return entries.filter(([,read])=>JSON.stringify(read(a))!==JSON.stringify(read(b))).map(([label])=>label);
 }
 return Object.freeze({fields, measurements, draft, differences, changedSections});
});
