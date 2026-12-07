const assert=require('node:assert/strict');

// Test-only calculation from the exported, anonymised case. The case confirms
// 60.6 m at the higher rate, but does not map every rate to individual windows.
// Keep that agreed aggregate as input, rather than inventing a per-window map.
function prometeyQuote({measurements,cutting,finance},rows,{premiumSlopeMm}){
 const {windows,sills,labelGroups}=measurements;
 const materialsOnly=labelGroups[2];
 assert.ok(materialsOnly?.windowRows.length&&materialsOnly?.sillRows.length,
  'Expected the exported materials-only room in the Prometey fixture');
 const excludedWindows=new Set(materialsOnly.windowRows),excludedSills=new Set(materialsOnly.sillRows);
 const slopeMm=(w)=>w.parts.reduce((n,p)=>p.enabled===false?n:n+p.length,0)*w.count;
 const sillMm=(s)=>s.length*s.count;
 const measuredSlopeMm=windows.reduce((n,w)=>n+slopeMm(w),0);
 const historicalSlopeMm=windows.reduce((n,w,i)=>n+(excludedWindows.has(i+1)?slopeMm(w):0),0);
 // The historical amount is metadata, not a payment or a deduction from the quote.
 assert.equal(finance.paidWorks.length,1);
 assert.equal(finance.paidWorks[0].unit,'п.м.');
 assert.equal(finance.paidWorks[0].quantity*1000,historicalSlopeMm);
 const billableSlopeMm=measuredSlopeMm-historicalSlopeMm;
 assert.ok(Number.isSafeInteger(premiumSlopeMm)&&premiumSlopeMm>0&&premiumSlopeMm<billableSlopeMm);
 const measuredSillMm=sills.reduce((n,s)=>n+sillMm(s),0);
 const billableSillMm=sills.reduce((n,s,i)=>n+(excludedSills.has(i+1)?0:sillMm(s)),0);
 const sillArea=sills.reduce((n,s)=>n+sillMm(s)*s.depth,0)/1e6;
 const quantities={
  regularSlope:(billableSlopeMm-premiumSlopeMm)/1000,premiumSlope:premiumSlopeMm/1000,
  sillLabour:billableSillMm/1000,sillArea,
  panels:cutting.layouts[0].sheets.length,profiles:cutting.profileBars.length
 };
 const keys=([label,unit,,price])=>{
  if(label==='Откосы'&&unit==='п.м.'){
   if(price===800)return 'regularSlope';
   if(price===1000)return 'premiumSlope';
   throw Error('Unexpected Prometey test tariff');
  }
  if(unit==='п.м.'&&price===800&&(label==='Монтаж подоконников'||/^item-\d+$/.test(label)))return 'sillLabour';
  if(label==='Подоконники'&&unit==='м²')return 'sillArea';
  if(label==='Сэндвич 2000×3000'&&unit==='лист')return 'panels';
  if(label==='F-профиль'&&unit==='шт.')return 'profiles';
 };
 const seen=new Set();
 const quoteRows=rows.map(row=>{
  const key=keys(row);
  if(!key)return [...row]; // Negotiated consumables and delivery are explicit inputs.
  assert.ok(!seen.has(key),`Repeated Prometey commercial line: ${key}`);
  seen.add(key);
  return [row[0],row[1],quantities[key],row[3]];
 });
 assert.deepEqual([...seen].sort(),Object.keys(quantities).sort());
 return {rows:quoteRows,measuredSlopeMm,historicalSlopeMm,billableSlopeMm,measuredSillMm,billableSillMm,quantities};
}
module.exports={prometeyQuote};
