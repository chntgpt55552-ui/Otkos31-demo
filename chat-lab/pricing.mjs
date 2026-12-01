import * as sharedPricing from "../estimate-pricing.js";
import {lineCents} from "./money.mjs";

export function draftPrices(rows,catalog,mode,{amount=0,cost=0,fee=0,vat=0}={}) {
 if(!rows.length)throw Error("Добавьте позиции в черновик КП");
 const {commercialOffer,targetPrice}=sharedPricing.default ?? globalThis.OtEstimatePricing;
 const items=rows.map(([name,unit,quantity,price])=>{
   const base=catalog.find(a=>a[0]===name&&a[1]===unit)?.[3];
   if(mode==="list"&&base===undefined)throw Error("Нет цены по прайсу: "+name);
   return {name,unit,quantity:Number(quantity),weight:lineCents(quantity,base??price),base};
 });
 if(mode==="list")return items.map(x=>String(x.base));
 if(!Number.isFinite(amount)||amount<=0)throw Error("Введите положительное значение");
 let gross=lineCents(1,amount);
 if(mode==="margin"){
   // Starting value from the shared pricing model. VAT is included in gross revenue.
   const terms={discount:0,fixed:lineCents(1,cost),rates:[Math.round(fee*100),Math.ceil(vat*10000/(100+vat))]};
   gross=targetPrice(terms,Math.ceil(amount*100),Number.MAX_SAFE_INTEGER);
 }
 return commercialOffer(gross,0,items.map(x=>({...x,weight:x.weight||1}))).lines.map(a=>{
   const price=String(a.amount/100/a.quantity);
   if(lineCents(a.quantity,price)!==a.amount)throw Error("Невозможно распределить цену по позициям");
   return price;
 });
}
