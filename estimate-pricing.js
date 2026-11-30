(function(root){
'use strict';
const SCALE=10000n;

// Prices and fixed expenses use cents. Percentage rates use basis points.
function totals(price,{discount,fixed,rates}){
 if(price<discount)throw Error('Скидка превышает стоимость');
 const revenue=price-discount;
 const deductions=rates.reduce((sum,rate)=>
  sum+Number((BigInt(revenue)*BigInt(rate)+SCALE/2n)/SCALE),0);
 const cost=fixed+deductions;
 const profit=revenue-cost;
 return {revenue,cost,profit,margin:revenue?profit/revenue*100:null};
}

function targetPrice(terms,margin,maxPrice){
 const {discount,fixed,rates}=terms;
 const denominator=SCALE-BigInt(margin+rates.reduce((sum,rate)=>sum+rate,0));
 if(denominator<=0n)throw Error('Целевая маржа и процентные удержания должны в сумме быть меньше 100%');
 const ceilRevenue=cost=>(cost+denominator-1n)/denominator;
 const fixedScaled=BigInt(fixed)*SCALE;
 // Each fee can round upward by half a cent. Check the actual margin after rounding.
 const reserve=BigInt(rates.filter(rate=>rate>0).length)*SCALE/2n;
 const last=ceilRevenue(fixedScaled+reserve)+1n;
 const first=ceilRevenue(fixedScaled);
 for(let net=first||1n;net<=last;net++){
  const price=net+BigInt(discount);
  if(price>BigInt(maxPrice))throw Error('Цена для целевой маржи превышает предел просчёта');
  if(BigInt(totals(Number(price),terms).profit)*SCALE>=net*BigInt(margin))return Number(price);
 }
 throw Error('Не удалось округлить цену для целевой маржи');
}

const amount=n=>Number.isSafeInteger(n)&&n>=0;
function verifyOffer(offer){
 const {gross,discount,total,lines}=offer??{};
 if(![gross,discount,total].every(amount)||gross-discount!==total||!Array.isArray(lines)||!lines.length||
    !lines.every(line=>line&&typeof line.name==='string'&&typeof line.unit==='string'&&
     Number.isFinite(line.quantity)&&line.quantity>0&&amount(line.amount))||
    lines.reduce((sum,line)=>sum+line.amount,0)!==gross){
  throw Error('Проверьте позиции и итог коммерческого предложения');
 }
 return offer;
}

function commercialOffer(gross,discount,items){
 if(!amount(gross)||!amount(discount)||discount>gross)throw Error('Проверьте стоимость и скидку в просчёте');
 if(!items.length||!items.every(item=>amount(item.weight)))throw Error('Проверьте объёмы позиций КП');
 const weight=items.reduce((sum,item)=>sum+BigInt(item.weight),0n);
 if(!weight)throw Error('Проверьте объёмы позиций КП');
 let cumulative=0n,allocated=0n;
 const lines=items.map(({name,unit,quantity,weight:share})=>{
  cumulative+=BigInt(share);
  const subtotal=(BigInt(gross)*cumulative+weight/2n)/weight;
  const value=Number(subtotal-allocated);
  allocated=subtotal;
  return {name,unit,quantity,amount:value};
 });
 return verifyOffer({gross,discount,total:gross-discount,lines});
}

const api={totals,targetPrice,commercialOffer,verifyOffer};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.OtEstimatePricing=api;
})(globalThis);
