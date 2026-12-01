import {quoteRowAmount} from "./money.mjs";
import {freezeQuote} from "./quote-versions.mjs";
import {totals} from "./finance-panel.mjs";
import {calculateCosts} from "./order-costs.mjs";
export function finalize(state,id){
 if (!state.calculatedWindows?.[id] ||
     JSON.stringify(state.calculatedWindows[id]) !== JSON.stringify(state.windows[id])) {
   throw Error("Замеры изменились: пересчитайте раскрой и затраты");
 }
 const calc=calculateCosts(state,id,state.formats[id]||"2000");
 const owned=[state.automaticPanels?.[id],...Object.values(state.automaticCosts?.[id]||{})];
 if(owned.length!==7||owned.some(x=>x==null))throw Error("Сначала рассчитайте затраты");
 for(const key of owned){const a=state.journal.find(x=>x[0]===key),c=calc.state.journal.find(x=>x[0]===key);if(!a||!c||JSON.stringify(a)!==JSON.stringify(c))throw Error("Расчёт устарел: пересчитайте затраты");}
 const {state:s,quote}=freezeQuote(state,id);
 const snap={quote,finance:totals(s,id),costs:s.journal.filter(a=>a[1]===id&&a[3]!=="Доход"),catalog:s.catalog,sheets:calc.sheets,parts:calc.parts,bars:calc.bars,meters:calc.meters,area:calc.area,format:s.formats[id]};
 const frozen=structuredClone(snap);s.documentSets={...s.documentSets,[id]:[...(s.documentSets?.[id]||[]),frozen]};
 return {state:s,snapshot:structuredClone(frozen)};
}
export function printDocumentSet(s,only=null){
 const w=window.open("","_blank");if(!w)throw Error("Разрешите всплывающие окна");
 const d=w.document;d.title="ОТКОС31 — "+s.quote.project;
 const add=(parent,tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=String(t);parent.append(n);return n;};
 add(d.head,"style","body{font:13px Arial;color:#111}section{break-before:page}section:first-of-type{break-before:auto}table{border-collapse:collapse;width:100%}td{border:1px solid #aaa;padding:5px}svg{width:100%;max-height:210mm}figure{break-inside:avoid}");
 const page=t=>{const p=add(d.body,"section");add(p,"h1",t);add(p,"p",s.quote.project+" · версия "+s.quote.version);return p;};
 const table=(p,rows)=>{const t=add(p,"table");for(const a of rows){const tr=add(t,"tr");for(const v of a)add(tr,"td",v);}};
 let p=page("Коммерческое предложение");table(p,[["Наименование","Ед.","Количество","Цена","Сумма"],...s.quote.rows.map(a=>[...a,quoteRowAmount(a)])]);add(p,"h2","Итого "+s.quote.total.toFixed(2)+" ₽");if(s.quote.vat)add(p,"p","Включая НДС "+s.quote.vat+"%");
 p=page("Карта раскроя");for(const [i,sheet] of s.sheets.entries()){const f=add(p,"figure");add(f,"figcaption","Лист "+(i+1)+" — 3000×"+s.format);const ns="http://www.w3.org/2000/svg",svg=d.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 3000 "+s.format);f.append(svg);for(const a of sheet.parts){const rect=d.createElementNS(ns,"rect");for(const [k,v] of Object.entries({x:a.x,y:a.y,width:a.w,height:a.h,fill:"#eee",stroke:"#444","stroke-width":5}))rect.setAttribute(k,v);svg.append(rect);const label=d.createElementNS(ns,"text");label.setAttribute("x",a.x+12);label.setAttribute("y",a.y+65);label.setAttribute("font-size","48");label.textContent=a.id+" "+a.w+"×"+a.h;svg.append(label);}}table(p,[["Деталь","Длина","Ширина"],...s.parts.map(a=>[a.id,a.w,a.h])]);table(p,[["Профиль","Детали","Остаток"],...s.bars.map((a,i)=>[i+1,a.parts.map(x=>x.id+":"+x.length).join(", "),a.remaining])]);
 p=page("Внутренний расчёт");table(p,s.costs.map(a=>[a[2],a[4],a[5],a[6],(Number(a[4])*Number(a[6])).toFixed(2)]));for(const [k,v] of Object.entries(s.finance))add(p,"p",k+": "+v.toFixed(2)+" ₽");
 p=page("Заявка поставщику");table(p,[["Материал","Количество","Ед."],...s.costs.filter(a=>a[3]==="Материалы").map(a=>[a[2],a[4],a[5]])]);
 p=page("Справочник");table(p,[["Название","Ед.","Закупка","Продажа","Тип"],...s.catalog]);if(only!==null){const sections=[...d.body.querySelectorAll("section")];if(!Number.isInteger(only)||!sections[only]){w.close();throw Error("Unknown document");}for(const [i,section] of sections.entries())if(i!==only)section.remove();}w.focus();w.print();
}
