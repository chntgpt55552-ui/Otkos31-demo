// Recognition is independent of cash settlement.
export function recognize(state,id,{revenue,cost,fee=0,tax=0,date,stockCost=0}){
 if(!state.projects.some(p=>p.id===id)||![revenue,cost,fee,tax].every(x=>Number.isSafeInteger(x)&&x>=0)||typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("Invalid recognition");
 const rows=state.recognitions||[];
 const allocated=rows.filter(a=>a.project===id).reduce((n,a)=>n+(a.stockCost||0),0);
 const issued=(state.stock||[]).filter(a=>a.project===id&&a.kind==="issue").reduce((n,a)=>n+a.cents,0);
 if(!Number.isSafeInteger(stockCost)||stockCost<0||stockCost>cost||allocated+stockCost>issued)throw Error("Некорректное включение складских затрат");
 if(rows.some(a=>a.project===id&&a.date===date&&a.revenue===revenue&&a.cost===cost&&a.fee===fee&&a.tax===tax&&(a.stockCost||0)===stockCost))throw Error("Выполнение с такими суммами уже записано");
 state.recognitions=[...rows,{id:Math.max(0,...rows.map(x=>x.id))+1,project:id,revenue,cost,fee,tax,date,stockCost}];
}
export function actualProfit(state,id){
 const rows=(state.recognitions||[]).filter(x=>x.project===id);
 const sum=k=>rows.reduce((n,x)=>n+x[k],0);
 return {revenue:sum("revenue")/100,cost:sum("cost")/100,fee:sum("fee")/100,tax:sum("tax")/100,profit:(sum("revenue")-sum("cost")-sum("fee")-sum("tax"))/100,count:rows.length};
}
