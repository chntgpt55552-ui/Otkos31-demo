import "../procurement-proposal.js";
import {stockReport} from "./stock.mjs";

const key = (name,unit) => JSON.stringify([name,unit]);
const round = value => Math.round(value*1e6)/1e6;

export function proposeRequest(state,id,supplier) {
 const vendor=supplier.trim();
 if(!vendor)throw Error("Укажите поставщика");
 if(!state.projects.some(p=>p.id===id&&!p.archived))throw Error("Заказ недоступен");
 const balances=new Map(stockReport(state).map(a=>[key(a.name,a.unit),a.quantity]));
 const needed=new Map();
 for(const a of state.journal.filter(a=>a[1]===id&&a[3]==="Материалы")){
   const k=key(a[2],a[5]), row=needed.get(k)||{name:a[2],unit:a[5],qty:0};
   row.qty=round(row.qty+Number(a[4]));
   needed.set(k,row);
 }
 for(const a of (state.stock||[]).filter(a=>a.kind==="issue"&&a.project===id)){
   const row=needed.get(key(a.name,a.unit));
   if(row)row.qty=Math.max(0,round(row.qty-a.quantity));
 }
 const active=(state.requests||[]).filter(a=>a.project===id&&a.status==="pending");
 const shortages=[...needed].map(([materialId,r])=>{
   const expected=active.flatMap(a=>a.items).filter(a=>key(a.name,a.unit)===materialId)
     .reduce((n,a)=>n+a.qty-a.received,0);
   return {materialId,unit:r.unit,location:"Основной склад",orderId:id,
     missing:Math.max(0,round(r.qty-(balances.get(materialId)||0))),expected:round(expected)};
 });
 const suppliers=shortages.map(s=>({materialId:s.materialId,preferred:true,supplierId:vendor}));
 const {requests}=globalThis.OtProcurementProposal.propose({shortages,suppliers});
 return requests.flatMap(g=>g.items.map(a=>({name:needed.get(a.materialId).name,unit:a.unit,qty:round(a.qty),received:0})));
}

export function createRequest(state,id,supplier,date) {
 const items=proposeRequest(state,id,supplier);
 if(!items.length)throw Error("Дефицита после учёта запасов и ожидаемых закупок нет");
 const orders=state.requests||[];
 const request={id:Math.max(0,...orders.map(a=>a.id))+1,project:id,supplier:supplier.trim(),date,status:"pending",items};
 return {...state,requests:[...orders,request]};
}

export function applyReceipt(state,entry) {
 if(!entry.request)return state;
 const request=state.requests?.find(a=>a.id===entry.request);
 if(!request||request.status!=="pending"||entry.kind!=="purchase"||request.supplier!==entry.supplier)throw Error("Проверьте связь прихода с заявкой");
 const index=request.items.findIndex(a=>a.name===entry.name&&a.unit===entry.unit);
 if(index<0)throw Error("Позиции нет в заявке");
 const items=request.items.map((a,i)=>i===index?{...a,received:round(a.received+entry.quantity)}:a);
 if(items[index].received!==items[index].qty)throw Error("Проведите позицию заявки целиком");
 const status=items.every(a=>a.received===a.qty)?"received":"pending";
 return {...state,requests:state.requests.map(a=>a.id===request.id?{...request,items,status}:a)};
}
