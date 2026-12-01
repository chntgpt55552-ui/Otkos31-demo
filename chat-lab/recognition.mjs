// Recognition is independent of cash settlement.
export function recognize(state,id,{revenue,cost,fee=0,tax=0,date}){
 if(!state.projects.some(p=>p.id===id)||![revenue,cost,fee,tax].every(x=>Number.isSafeInteger(x)&&x>=0)||typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("Invalid recognition");
 const rows=state.recognitions||[];state.recognitions=[...rows,{id:Math.max(0,...rows.map(x=>x.id))+1,project:id,revenue,cost,fee,tax,date}];
}
export function actualProfit(state,id){
 const rows=(state.recognitions||[]).filter(x=>x.project===id);
 const sum=k=>rows.reduce((n,x)=>n+x[k],0)/100;
 return {revenue:sum("revenue"),cost:sum("cost"),fee:sum("fee"),tax:sum("tax"),profit:sum("revenue")-sum("cost")-sum("fee")-sum("tax"),count:rows.length};
}
