import {encode,decode} from "./backup.mjs";
import {totals} from "./finance-panel.mjs";
export function freezeQuote(state,id,now=new Date().toISOString()){
 const s=decode(encode(state));const p=s.projects.find(x=>x.id===id);if(!p)throw Error("Unknown project");
 const mode=s.modes[id]||"Простое";
 const rows=mode==="Расширенное"?(s.extended[id]||[]):s.journal.filter(a=>a[1]===id&&a[3]==="Доход").map(a=>[a[2],a[5],a[4],a[6]]);
 if(!rows.length)throw Error("Empty quote");
 const history=s.quoteVersions?.[id]||[];
 const quote={version:history.length+1,createdAt:now,project:p.name,mode,rows:structuredClone(rows),total:totals(s,id).revenue,vat:Number(s.taxes[id]||0)};
 s.quoteVersions={...s.quoteVersions,[id]:[...history,quote]};
 return {state:s,quote:structuredClone(quote)};
}
export function printQuote(q){
 const w=window.open("","_blank");if(!w)throw Error("Allow popups");
 const d=w.document;d.title="КП "+q.project;const add=(tag,t,parent=d.body)=>{const n=d.createElement(tag);n.textContent=t;parent.append(n);return n;};
 add("h1","Коммерческое предложение");add("h2",q.project);add("p","Версия "+q.version+" · "+q.createdAt.slice(0,10));
 const table=add("table","");for(const a of [["Наименование","Ед.","Количество","Цена","Сумма"],...q.rows.map(a=>[...a,(Number(a[2])*Number(a[3])).toFixed(2)])]){const tr=add("tr","",table);for(const v of a)add("td",String(v),tr);}
 add("h2","Итого: "+q.total.toFixed(2)+" ₽");if(q.vat>0)add("p","В том числе НДС "+q.vat+"%");
 const style=add("style","body{font:14px Arial;margin:24px}table{border-collapse:collapse;width:100%}td{border:1px solid #aaa;padding:8px}");w.focus();w.print();
}
