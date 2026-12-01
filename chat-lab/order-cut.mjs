import {cut} from "./cut.mjs";
import {encode,decode} from "./backup.mjs";
export function calculateOrder(state,id,format){
 const next=decode(encode(state));
 if(!next.projects.some(p=>p.id===id)||!["1500","2000"].includes(format))throw Error("Invalid order or format");
 const parts=[];let meters=0,window=0;
 for(const row of next.windows[id]||[]){
 const [h,w,d,n]=row.map(Number);
 if(![h,w,d].every(x=>Number.isFinite(x)&&x>0)||!Number.isSafeInteger(n)||n<=0||window+n>3333)throw Error("Invalid measurements");
 for(let i=0;i<n;i++){window++;parts.push({id:window+"-Л",w:h,h:d},{id:window+"-П",w:h,h:d},{id:window+"-В",w,h:d});}meters+=(2*h+w)*n/1000;
 }
 if(!parts.length)throw Error("No measurements");
 const sheets=cut(parts,3000,Number(format));
 const name="Сэндвич "+format+"×3000",item=next.catalog.find(a=>a[0]===name&&a[4]==="Материал");
 if(!item)throw Error("Panel missing from catalog");
 // Explicit ownership: never infer automatic rows from material names.
 const old=next.automaticPanels?.[id];
 let row=old===undefined?undefined:next.journal.find(a=>a[0]===old&&a[1]===id&&a[3]==="Материалы");
 if(old!==undefined&&!row)throw Error("Automatic row missing");
 if(!row){if(next.journal.some(a=>a[1]===id&&a[3]==="Материалы"&&a[2].startsWith("Сэндвич ")))throw Error("Existing panel row requires explicit adoption");row=[Math.max(0,...next.journal.map(a=>a[0]))+1,id,name,"Материалы","1",item[1],item[2]];next.journal.push(row);}
 if(row[2]!==name&&(next.cashEntries||[]).some(a=>a.kind==="payment"&&a.obligation===row[0]))throw Error("Нельзя менять материал оплаченной закупки");
 row.splice(2,5,name,"Материалы",String(sheets.length),item[1],item[2]);
 next.automaticPanels={...next.automaticPanels,[id]:row[0]};
 next.formats[id]=format;
 return {state:decode(encode(next)),sheets,parts,meters,window};
}
