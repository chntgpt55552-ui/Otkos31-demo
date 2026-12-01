import {outstanding,checkAllocation} from "./obligations.mjs";
import {recognize,actualProfit} from "./recognition.mjs";
import {agreedQuote} from "./quote-versions.mjs";
import {lineCents} from "./money.mjs";
import {totals} from "./finance-panel.mjs";
export function cashSummary(s,id){
 const rows=(s.cashEntries||[]).filter(a=>a.project===id);
 const sum=k=>rows.filter(a=>a.kind===k).reduce((n,a)=>n+a.cents,0)/100;
 const received=sum("receipt"),paid=sum("payment"),quote=agreedQuote(s,id),plan=totals(s,id,quote);
 return {received,paid,orderValue:plan.revenue,cashFlow:received-paid,receivable:Math.max(0,Math.round((plan.revenue-received)*100))/100,agreedVersion:quote?.version,planProfit:plan.profit};
}
export function addCash(s,id,entry){
 if(!s.projects.some(p=>p.id===id)||!["receipt","payment"].includes(entry.kind)||!Number.isSafeInteger(entry.cents)||entry.cents<=0||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)||!entry.note.trim())throw Error("Некорректная операция");
 checkAllocation(s,id,entry);const rows=s.cashEntries||[];s.cashEntries=[...rows,{id:Math.max(0,...rows.map(a=>a.id))+1,project:id,kind:entry.kind,cents:entry.cents,date:entry.date,note:entry.note.trim(),obligation:entry.obligation??null}];
}
export function mountCash(root,s,id,commit){
 const el=(tag,t)=>{const n=document.createElement(tag);if(t)n.textContent=t;return n;};
 function render(){root.replaceChildren(el("h3","Фактические оплаты"));const a=cashSummary(s,id);
 for(const [k,v] of [["Получено",a.received],["Выплачено",a.paid],["Денежный поток",a.cashFlow],[a.agreedVersion ? "Мне должны по КП №"+a.agreedVersion : "Остаток к получению по черновику",a.receivable],["Плановая прибыль",a.planProfit]])root.append(el("p",k+": "+v.toFixed(2)+" ₽"));
 const kind=el("select");kind.setAttribute("aria-label","Вид оплаты");for(const [v,t] of [["receipt","Поступление"],["payment","Выплата"]]){const o=el("option",t);o.value=v;kind.append(o);}
 const amount=el("input");amount.type="number";amount.min=".01";amount.step=".01";amount.placeholder="Сумма ₽";amount.setAttribute("aria-label","Сумма оплаты");
 const date=el("input");date.type="date";date.setAttribute("aria-label","Дата операции");date.value=new Date().toLocaleDateString("sv-SE");
 const note=el("input");note.placeholder="Назначение платежа";
 const allocation=el("select");allocation.setAttribute("aria-label","Обязательство");allocation.add(new Option("Без привязки",""));for(const o of outstanding(s,id).filter(o=>o.due>0))allocation.add(new Option(o.name+" · остаток "+(o.due/100).toFixed(2),String(o.id)));root.append(el("p","Я должен по плану: "+(outstanding(s,id).reduce((n,x)=>n+x.due,0)/100).toFixed(2)+" ₽"));const add=el("button","Записать оплату");add.onclick=()=>{try{const next=structuredClone(s);addCash(next,id,{kind:kind.value,cents:lineCents(1,amount.value),date:date.value,note:note.value,obligation:allocation.value?Number(allocation.value):null});commit(next);}catch(e){alert(e.message);}};
 root.append(kind,amount,date,note,allocation,add);const fact=actualProfit(s,id);root.append(el("h3","Признанная прибыль"),el("p","Фактическая прибыль: "+fact.profit.toFixed(2)+" ₽"),el("p","Отклонение от прогноза: "+(fact.profit-a.planProfit).toFixed(2)+" ₽"));const fields=["Выручка","Себестоимость","Комиссия","Налог"].map(t=>{const x=el("input");x.type="number";x.min="0";x.step=".01";x.placeholder=t;x.setAttribute("aria-label",t);return x;});const accept=el("button","Признать выполненные работы");accept.onclick=()=>{try{if(fields.some(x=>x.value.trim()===""))throw Error("Заполните все суммы");if(!confirm("Подтвердить признание выручки и затрат?"))return;const [revenue,cost,fee,tax]=fields.map(x=>lineCents(1,x.value));const next=structuredClone(s);recognize(next,id,{revenue,cost,fee,tax,date:date.value});commit(next);}catch(e){alert(e.message);}};root.append(...fields,accept);for(const x of (s.cashEntries||[]).filter(a=>a.project===id))root.append(el("p",x.date+" · "+x.note+" · "+(x.kind==="receipt"?"+":"−")+(x.cents/100).toFixed(2)+" ₽"));
 }render();
}
