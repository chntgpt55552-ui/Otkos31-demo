import {agreedQuote} from "./quote-versions.mjs";
import {lineCents} from "./money.mjs";

export function customerReport(state,id,asOf) {
 const quote=agreedQuote(state,id);
 if(!quote)throw Error("Согласуйте версию КП");
 const done=state.completion?.[id]?.[quote.version]||[];
 const lines=quote.rows.map(([name,unit,quantity,price],i)=>{
   const performed=Number(done[i]||0);
   return {name,unit,quantity:Number(quantity),price:Number(price),performed,
     remaining:Math.round((Number(quantity)-performed)*1e6)/1e6,
     amount:lineCents(performed,price)};
 });
 const received=(state.cashEntries||[]).filter(a=>a.project===id&&a.kind==="receipt").reduce((n,a)=>n+a.cents,0);
 const total=lineCents(1,quote.total),completed=lines.reduce((n,a)=>n+a.amount,0);
 return {quote,lines,asOf,total,completed,received,receivable:Math.max(0,total-received),performedDue:Math.max(0,completed-received)};
}

export function recordCompletion(state,id,quantities) {
 const quote=agreedQuote(state,id);
 if(!quote||!Array.isArray(quantities)||quantities.length!==quote.rows.length||
    !quantities.every((v,i)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=Number(quote.rows[i][2]))) {
   throw Error("Выполненный объём должен быть в пределах согласованного КП");
 }
 return {...state,completion:{...state.completion,[id]:{...state.completion?.[id],[quote.version]:quantities}}};
}
