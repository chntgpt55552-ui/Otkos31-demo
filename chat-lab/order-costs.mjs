import {calculateOrder} from "./order-cut.mjs";
import {encode,decode} from "./backup.mjs";
import {orderNorms,standardNorms,catalogPurchase} from "./order-options.mjs";
import {measuredOrder} from "./measurements.mjs";
export function calculateCosts(state,id,format,norms=orderNorms(state,id)){
 norms={...standardNorms,...norms};
 const result=calculateOrder(state,id,format,norms),s=result.state;
 for(const k of ["foam","glue","tape","profile"])if(!Number.isFinite(norms[k])||norms[k]<=0)throw Error("Invalid norm "+k);
 if(!Number.isFinite(norms.allowance)||norms.allowance<0)throw Error("Invalid allowance");
 const lengths=measuredOrder(s.windows[id]).parts.map(p=>({id:p.id,length:p.w+norms.allowance})).sort((a,b)=>b.length-a.length);
 const bars=[];
 for(const p of lengths){if(p.length>norms.profile)throw Error("Profile piece exceeds stock");let bar=bars.find(b=>b.remaining>=p.length);if(!bar){bar={remaining:norms.profile,parts:[]};bars.push(bar);}bar.parts.push(p);bar.remaining-=p.length;}
 const items=[["foam","Пена SOUDAL",Math.ceil(result.window/norms.foam),"Материалы"],["glue","Cosmofen Plus",Math.ceil(result.window/norms.glue),"Материалы"],["tape","Малярная лента",Math.ceil(result.window/norms.tape),"Материалы"],["bags","Мешки",result.window,"Материалы"],["profile","F-профиль",bars.length,"Материалы"],["labor","Монтаж откосов",result.meters,"Зарплата"]];
 const ownership={...(s.automaticCosts?.[id]||{})};
 if(new Set(Object.values(ownership)).size!==Object.values(ownership).length)throw Error("Duplicate automatic ownership");
 for(const [key,name,qty,category] of items){
 const item=s.catalog.find(a=>a[0]===name&&a[4]===(category==="Зарплата"?"Работа":"Материал"));if(!item)throw Error("Missing catalog: "+name);
 let row=s.journal.find(a=>a[0]===ownership[key]&&a[1]===id&&a[3]===category);
 if(ownership[key]!==undefined&&!row)throw Error("Missing automatic row");
 if(!row){if(s.journal.some(a=>a[1]===id&&a[2]===name&&a[3]===category))throw Error("Existing row requires adoption: "+name);row=[Math.max(0,...s.journal.map(a=>a[0]))+1,id,name,category,"1",item[1],item[2]];s.journal.push(row);}
 const quantity = Math.round(qty * 1e6) / 1e6;
 const paid = (s.cashEntries || []).some(a => a.kind === "payment" && a.obligation === row[0]);
 if (paid && (row[2] !== name || Number(row[4]) !== quantity || row[5] !== item[1])) {
   throw Error("Есть оплата, изменение количества невозможно: " + name);
 }
 if (!paid) row.splice(2, 5, name, category, String(quantity), item[1], String(category==="Материалы"?catalogPurchase(s,item):item[2]));
 ownership[key] = row[0];
 }
 s.automaticCosts={...s.automaticCosts,[id]:ownership};
 s.calculatedNorms={...s.calculatedNorms,[id]:{...norms}};
 s.calculatedWindows = {...s.calculatedWindows, [id]: structuredClone(s.windows[id])};
 return {...result,state:decode(encode(s)),bars,norms:{...norms}};
}
