const keyOf = (name,unit) => JSON.stringify([name,unit]);
const quantity = value => Math.round(value*1e6)/1e6;

export function stockReport(state) {
 const result=new Map(), refs=new Set(), ids=new Set();
 for(const a of state.stock || []){
   if(!a||!Number.isSafeInteger(a.id)||a.id<=0||ids.has(a.id)||
     typeof a.ref!=="string"||!a.ref.trim()||refs.has(a.ref)||
     typeof a.name!=="string"||!a.name.trim()||typeof a.unit!=="string"||!a.unit.trim()||
     !Number.isFinite(a.quantity)||a.quantity<=0||a.quantity!==quantity(a.quantity)||
     typeof a.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(a.date)||
     !Number.isSafeInteger(a.cents)||a.cents<0||
     !(a.kind==="purchase"&&a.project===null||a.kind==="issue"&&state.projects.some(p=>p.id===a.project)))throw Error("Некорректная или повторная складская операция");
   ids.add(a.id);refs.add(a.ref);
   const key=keyOf(a.name,a.unit);
   const row=result.get(key)||{name:a.name,unit:a.unit,quantity:0,cents:0};
   if(a.kind==="purchase"){
     row.quantity=quantity(row.quantity+a.quantity);row.cents+=a.cents;
   }else{
     if(a.quantity>row.quantity)throw Error("Недостаточно материала на складе");
     const cost=Math.round(row.cents*a.quantity/row.quantity);
     if(cost!==a.cents)throw Error("Себестоимость складского списания не совпадает с журналом");
     row.quantity=quantity(row.quantity-a.quantity);row.cents-=a.cents;
   }
   if(!Number.isSafeInteger(row.cents))throw Error("Складская сумма превышает точность учёта");
   result.set(key,row);
 }
 return [...result.values()].map(a=>({...a,average:a.quantity?a.cents/a.quantity/100:0}));
}

export function postStock(state,entry) {
 const rows=state.stock||[];
 if(!entry||!Number.isFinite(entry.quantity)||entry.quantity<=0)throw Error("Укажите положительное количество");
 const balance=stockReport(state).find(a=>a.name===entry.name&&a.unit===entry.unit);
 if(entry.kind==="issue"&&(!balance||entry.quantity>balance.quantity))throw Error("Недостаточно материала на складе");
 const operation={...entry,id:Math.max(0,...rows.map(a=>a.id))+1,
   cents:entry.kind==="issue"?Math.round(balance.cents*entry.quantity/balance.quantity):entry.cents};
 const next={...state,stock:[...rows,operation]};
 stockReport(next);
 return next;
}
