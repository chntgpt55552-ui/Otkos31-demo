import {measuredOrder} from "./measurements.mjs";
import {compareCuts} from "./cut.mjs";
import {encode,decode} from "./backup.mjs";
import {orderNorms,sheetFormat,catalogPurchase} from "./order-options.mjs";
export function previewOrder(state, id, format, norms=orderNorms(state,id)) {
 const result = measuredOrder(state.windows[id] || []);
 const {length,width,material:name}=sheetFormat(format);
 const item = state.catalog.find(a => a[0] === name && a[4] === "Материал");
 if (!item) throw Error("Нет панели в справочнике: " + name);
 const parts=result.parts.map(p=>({...p,w:p.w+norms.length,h:p.h+norms.depth}));
 const {sheets,modes} = compareCuts(parts,length,width);
 const largest = sheets.at(-1).free.reduce((best, rect) => rect.w*rect.h > best.w*best.h ? rect : best, {w:0,h:0});
 return {...result, parts,sheets,modes,item,name,largest,length,width,window:result.count};
}

export function calculateOrder(state,id,format,norms=orderNorms(state,id)){
 const next=decode(encode(state));
 if(!next.projects.some(p=>p.id===id))throw Error("Заказ не найден");
 const {sheets,parts,meters,area,window,item,name,length,width}=previewOrder(next,id,format,norms);
 // Explicit ownership: never infer automatic rows from material names.
 const old=next.automaticPanels?.[id];
 let row=old===undefined?undefined:next.journal.find(a=>a[0]===old&&a[1]===id&&a[3]==="Материалы");
 if(old!==undefined&&!row)throw Error("Automatic row missing");
 if(!row){if(next.journal.some(a=>a[1]===id&&a[3]==="Материалы"&&a[2].startsWith("Сэндвич ")))throw Error("Existing panel row requires explicit adoption");row=[Math.max(0,...next.journal.map(a=>a[0]))+1,id,name,"Материалы","1",item[1],item[2]];next.journal.push(row);}
 const paid = (next.cashEntries || []).some(a => a.kind === "payment" && a.obligation === row[0]);
 const previous=next.formats[id]===undefined?null:sheetFormat(next.formats[id]);
 if (paid && (!previous||previous.length!==length||previous.width!==width||row[2] !== name || Number(row[4]) !== sheets.length || row[5] !== item[1])) {
   throw Error("Нельзя менять материал или количество оплаченной закупки");
 }
 if (!paid) row.splice(2,5,name,"Материалы",String(sheets.length),item[1],String(catalogPurchase(next,item)));
 next.automaticPanels={...next.automaticPanels,[id]:row[0]};
 next.formats[id]=format;
 return {state:decode(encode(next)),sheets,parts,meters,area,window,length,width};
}
