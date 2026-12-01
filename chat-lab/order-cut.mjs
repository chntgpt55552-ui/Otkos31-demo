import {measuredOrder} from "./measurements.mjs";
import {cut} from "./cut.mjs";
import {encode,decode} from "./backup.mjs";
export function previewOrder(state, id, format) {
 const result = measuredOrder(state.windows[id] || []);
 const sheets = cut(result.parts, 3000, Number(format));
 const name = "Сэндвич " + format + "×3000";
 const item = state.catalog.find(a => a[0] === name && a[4] === "Материал");
 if (!item) throw Error("Нет панели в справочнике: " + name);
 const largest = sheets.at(-1).free.reduce((best, rect) => rect.w*rect.h > best.w*best.h ? rect : best, {w:0,h:0});
 return {...result, sheets, item, name, largest, window: result.count};
}

export function calculateOrder(state,id,format){
 const next=decode(encode(state));
 if(!next.projects.some(p=>p.id===id)||!["1500","2000"].includes(format))throw Error("Некорректный заказ или формат листа");
 const {sheets,parts,meters,area,window,item,name}=previewOrder(next,id,format);
 // Explicit ownership: never infer automatic rows from material names.
 const old=next.automaticPanels?.[id];
 let row=old===undefined?undefined:next.journal.find(a=>a[0]===old&&a[1]===id&&a[3]==="Материалы");
 if(old!==undefined&&!row)throw Error("Automatic row missing");
 if(!row){if(next.journal.some(a=>a[1]===id&&a[3]==="Материалы"&&a[2].startsWith("Сэндвич ")))throw Error("Existing panel row requires explicit adoption");row=[Math.max(0,...next.journal.map(a=>a[0]))+1,id,name,"Материалы","1",item[1],item[2]];next.journal.push(row);}
 const paid = (next.cashEntries || []).some(a => a.kind === "payment" && a.obligation === row[0]);
 if (paid && (row[2] !== name || Number(row[4]) !== sheets.length || row[5] !== item[1])) {
   throw Error("Нельзя менять материал или количество оплаченной закупки");
 }
 if (!paid) row.splice(2,5,name,"Материалы",String(sheets.length),item[1],item[2]);
 next.automaticPanels={...next.automaticPanels,[id]:row[0]};
 next.formats[id]=format;
 return {state:decode(encode(next)),sheets,parts,meters,area,window};
}
