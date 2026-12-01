import {outstanding,checkAllocation} from "./obligations.mjs";
import {recognize,actualProfit} from "./recognition.mjs";
import {totals} from "./finance-panel.mjs";
export function cashSummary(s,id){
 const rows=(s.cashEntries||[]).filter(a=>a.project===id);
 const sum=k=>rows.filter(a=>a.kind===k).reduce((n,a)=>n+a.cents,0)/100;
 const received=sum("receipt"),paid=sum("payment"),plan=totals(s,id);
 return {received,paid,cashFlow:received-paid,receivable:Math.max(0,plan.revenue-received),planProfit:plan.profit};
}
export function addCash(s,id,entry){
 if(!s.projects.some(p=>p.id===id)||!["receipt","payment"].includes(entry.kind)||!Number.isSafeInteger(entry.cents)||entry.cents<=0||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)||!entry.note.trim())throw Error("Некорректная операция");
 checkAllocation(s,id,entry);const rows=s.cashEntries||[];s.cashEntries=[...rows,{id:Math.max(0,...rows.map(a=>a.id))+1,project:id,kind:entry.kind,cents:entry.cents,date:entry.date,note:entry.note.trim(),obligation:entry.obligation??null}];
}
export function mountCash(root,s,id){
 const el=(tag,t)=>{const n=document.createElement(tag);if(t)n.textContent=t;return n;};
 function render(){root.replaceChildren(el("h3","Фактические оплаты"));const a=cashSummary(s,id);
 for(const [k,v] of [["Получено",a.received],["Выплачено",a.paid],["Денежный поток",a.cashFlow],["Остаток к получению по плану",a.receivable],["Плановая прибыль",a.planProfit]])root.append(el("p",k+": "+v.toFixed(2)+" ₽"));
 const kind=el("select");for(const [v,t] of [["receipt","Поступление"],["payment","Выплата"]]){const o=el("option",t);o.value=v;kind.append(o);}
 const amount=el("input");amount.type="number";amount.min=".01";amount.step=".01";amount.placeholder="Сумма ₽";
 const date=el("input");date.type="date";date.value=new Date().toISOString().slice(0,10);
 const note=el("input");note.placeholder="Назначение платежа";
 const allocation=el("select");allocation.add(new Option("Без привязки",""));for(const o of outstanding(s,id))allocation.add(new Option(o.name+" · остаток "+(o.due/100).toFixed(2),String(o.id)));root.append(el("p","Я должен по плану: "+(outstanding(s,id).reduce((n,x)=>n+x.due,0)/100).toFixed(2)+" ₽"));const add=el("button","Записать оплату");add.onclick=()=>{try{addCash(s,id,{kind:kind.value,cents:Math.round(Number(amount.value)*100),date:date.value,note:note.value,obligation:allocation.value?Number(allocation.value):null});render();}catch(e){alert(e.message);}};
 root.append(kind,amount,date,note,allocation,add);const fact=actualProfit(s,id);root.append(el("h3","Признанная прибыль"),el("p","Фактическая прибыль: "+fact.profit.toFixed(2)+" ₽"),el("p","Отклонение от прогноза: "+(fact.profit-a.planProfit).toFixed(2)+" ₽"));const fields=["Выручка","Себестоимость","Комиссия","Налог"].map(t=>{const x=el("input");x.type="number";x.min="0";x.step=".01";x.placeholder=t;x.setAttribute("aria-label",t);return x;});const accept=el("button","Признать выполненные работы");accept.onclick=()=>{try{if(fields.some(x=>x.value.trim()===""))throw Error("Заполните все суммы");if(!confirm("Подтвердить признание выручки и затрат?"))return;const [revenue,cost,fee,tax]=fields.map(x=>Math.round(Number(x.value)*100));recognize(s,id,{revenue,cost,fee,tax,date:date.value});render();}catch(e){alert(e.message);}};root.append(...fields,accept);for(const x of (s.cashEntries||[]).filter(a=>a.project===id))root.append(el("p",x.date+" · "+x.note+" · "+(x.kind==="receipt"?"+":"−")+(x.cents/100).toFixed(2)+" ₽"));
 }render();
}
