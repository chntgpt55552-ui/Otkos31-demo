export function outstanding(s,id){
 return s.journal.filter(a=>a[1]===id&&a[3]!=="Доход").map(a=>{const amount=Math.round(Number(a[4])*Number(a[6])*100);const paid=(s.cashEntries||[]).filter(x=>x.project===id&&x.kind==="payment"&&x.obligation===a[0]).reduce((n,x)=>n+x.cents,0);return {id:a[0],name:a[2],amount,paid,due:Math.max(0,amount-paid)};});
}
export function checkAllocation(s,id,entry){
 if(entry.obligation==null)return;
 if(entry.kind!=="payment")throw Error("Только выплаты привязываются к расходам");
 const row=outstanding(s,id).find(x=>x.id===entry.obligation);
 if(!row||entry.cents>row.due)throw Error("Сумма превышает остаток обязательства");
}
