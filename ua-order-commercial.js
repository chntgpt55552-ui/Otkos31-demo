(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./estimate-pricing.js'));
 else root.OtUACommercial=factory(root.OtEstimatePricing);
})(globalThis,function(pricing){
 'use strict';
 // Catalog rows and units are editable. Only these public labels may leave the order.
 const labels=new Set(['Сэндвич','Сэндвич 1500×3000','Сэндвич 2000×3000','Пена','Пена SOUDAL',
  'Cosmofen','Cosmofen Plus','Малярная лента','Мешки','F-профиль','Монтаж','Монтаж откосов',
  'Откосы','Подоконники','Доставка','Дополнительные расходы']);
 const units=new Map([
  ['шт.','шт.'],['шт','шт.'],['лист','лист'],['м','м'],['п/м','п.м.'],['п.м.','п.м.'],
  ['п.м','п.м.'],['п. м.','п.м.'],['м²','м²'],['м2','м²'],['м3','м³'],['м³','м³'],
  ['компл.','компл.'],['компл','компл.'],['услуга','услуга'],['кг','кг'],['л','л'],
  ['мешок','мешок'],['баллон','баллон'],['рулон','рулон']
 ]);
 const knownMode=mode=>mode==='simple'||mode==='extended';
 const validRows=(rows,allowZero=false)=>Array.isArray(rows)&&rows.length>0&&rows.every(row=>
  Array.isArray(row)&&row.length===4&&typeof row[0]==='string'&&row[0].trim()&&
  typeof row[1]==='string'&&row[1].trim()&&Number.isFinite(row[2])&&(row[2]>0||allowZero&&row[2]===0)&&
  Number.isFinite(row[3])&&row[3]>=0);
 function emitPrices(rows,source,items){
  if(!validRows(rows,source==='estimate'||source==='import'))return;
  return rows.map(([rawName,rawUnit,quantity,unitPrice],i)=>{
   const name=rawName.trim(),localUnit=rawUnit.trim(),unit=units.get(localUnit);
   const key=JSON.stringify([name,unit||localUnit]);
   if(!items.has(key))items.set(key,'item-'+(items.size+1));
   const row={row:i+1,itemId:items.get(key),unit:unit||'custom',quantity,unitPrice,source};
   if(labels.has(name))row.label=name;
   return row;
  });
 }
 function quoteDocuments(order,{draftRows,legacyRows,variant,result,cutting,priceItems}){
  const records=[];
  const commercialSource=result.commercialPrices?.[0].source;
  function addQuote(record,source,rows,current){
   if(priceItems){
    if(current&&commercialSource===source)record.rowsFrom='commercialPrices';
    else{
     const safe=emitPrices(rows,source,priceItems);
     if(safe)record.rows=safe;
    }
   }
   records.push(record);
  }
  if(validRows(draftRows))addQuote({kind:'quote',state:'draft',mode:order.quoteDraftsV1.mode},'draft',draftRows,true);
  for(const [field,kind] of [['quoteVersionsV1','quote'],['jointQuoteVersionsV1','jointQuote']]){
   const versions=order[field];
   if(!Array.isArray(versions))continue;
   for(const [index,doc] of versions.entries()){
    if(doc&&Number.isSafeInteger(doc.version)&&doc.version>0&&knownMode(doc.mode)&&validRows(doc.rows)){
     const record={kind,state:'saved',version:doc.version,mode:doc.mode};
     if(kind==='jointQuote')records.push(record);
     else addQuote(record,'approved',doc.rows,index===versions.length-1);
    }
   }
  }
  if(legacyRows)addQuote({kind:'quote',state:'savedLegacy'},'legacyGross',legacyRows,true);
  // The documents screen renders these from the current verified plan on demand.
  if(Array.isArray(variant?.sheets)&&variant.sheets.length&&Array.isArray(variant.costs)){
   const canCalculate=records.some(record=>record.kind==='quote');
   const map={kind:'cuttingMap',state:'availableForPreview'};
   // A confirmed stock layout may differ from the planning PDF.
   if(cutting?.status==='planned')map.layoutFrom='cutting';
   records.push(map);
   for(const kind of ['supplierRequest','catalog']){
    const doc={kind,state:'availableForPreview'};
    if(result.purchasePrices?.[0].source==='estimate')doc.itemsFrom='purchasePrices';
    records.push(doc);
   }
   if(canCalculate)records.push({kind:'internalCalculation',state:'availableForPreview'});
  }
  return records;
 }
 function orderSections(order,selected,variant,cutting,costs){
  const result={},items=new Map();
  if(selected.includes('purchasePrices')){
   const imported=Array.isArray(order.importedCostsV1);
   let rows=order.importedCostsV1;
   if(costs!==undefined)rows=costs?.rows?.map(r=>[r.name,r.unit,r.qty,r.price]);
   else if(!imported&&Array.isArray(variant?.costs))rows=variant.costs.map(r=>[r?.name,r?.unit,r?.qty,r?.price]);
   const prices=emitPrices(rows,imported?'import':'estimate',items);
   if(prices)result.purchasePrices=prices;
  }
  if(!selected.includes('commercialPrices')&&!selected.includes('documents'))return result;
  const draft=order.quoteDraftsV1;
  const draftRows=knownMode(draft?.mode)?draft[draft.mode]:undefined;
  const saved=Array.isArray(order.quoteVersionsV1)?order.quoteVersionsV1.at(-1):undefined;
  let legacyRows;
  if(order.commercialOffer){
   try{
    const legacy=pricing.verifyOffer(order.commercialOffer);
    legacyRows=legacy.lines.map(r=>[r.name,r.unit,r.quantity,r.amount/100/r.quantity]);
   }catch{/* Damaged historical quote. */}
  }
  if(selected.includes('commercialPrices')){
   let rows=draftRows,source='draft';
   if(!Array.isArray(rows)||!rows.length){
    if(saved){rows=saved.rows;source='approved';}
    else if(legacyRows){rows=legacyRows;source='legacyGross';}
   }
   const prices=emitPrices(rows,source,items);
   if(prices)result.commercialPrices=prices;
  }
  if(selected.includes('documents')){
   const records=quoteDocuments(order,{draftRows,legacyRows,variant,result,
    cutting:selected.includes('cutting')?cutting:undefined,
    priceItems:selected.includes('commercialPrices')?items:undefined});
   if(records.length)result.documents=records;
  }
  return result;
 }
 return Object.freeze({orderSections});
});
