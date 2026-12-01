export function totals(s,id){
 const rows=s.journal.filter(a=>a[1]===id),sum=(a,q,p)=>a.reduce((n,x)=>n+Number(x[q])*Number(x[p]),0);
 const revenue=s.modes[id]==="Расширенное"?sum(s.extended[id]||[],2,3):sum(rows.filter(a=>a[3]==="Доход"),4,6);
 const cost=sum(rows.filter(a=>a[3]!=="Доход"),4,6),fee=revenue*Number(s.fees[id]||0)/100,vat=revenue*Number(s.taxes[id]||0)/(100+Number(s.taxes[id]||0));
 return {revenue,cost,fee,vat,profit:revenue-cost-fee-vat};
}
export function mountFinance(root,s,id){
 const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const btn=(t,fn)=>{const n=el("button",t);n.onclick=fn;return n;};
 const out=el("p");const refresh=()=>{const t=totals(s,id);out.textContent="Выручка "+t.revenue.toFixed(2)+" ₽ | Затраты "+t.cost.toFixed(2)+" ₽ | Прибыль "+t.profit.toFixed(2)+" ₽";};
 const field=(v,fn,number=false)=>{const n=el("input");n.value=v;if(number){n.type="number";n.min="0";n.step="any";}n.oninput=()=>{fn(n.value);refresh();};return n;};
 const table=(title,rows,cols,add,remove)=>{const box=el("section");box.append(el("h3",title));rows.forEach(a=>{const line=el("div");for(const [i,label,num] of cols){const x=field(a[i],v=>a[i]=v,num);x.placeholder=label;x.setAttribute("aria-label",label);line.append(x);}if(remove)line.append(btn("Удалить",()=>{remove(a);render();}));box.append(line);});box.append(btn("Добавить",()=>{add();render();}));root.append(box);};
 const nextId=()=>Math.max(0,...s.journal.map(a=>a[0]))+1;
 function render(){root.replaceChildren();table("Справочник",s.catalog,[[0,"Название"],[1,"Единица"],[2,"Закупка / монтаж",true],[3,"Заказчику",true],[4,"Материал или Работа"]],()=>s.catalog.push(["Новый материал","шт.","0","0","Материал"]),a=>s.catalog.splice(s.catalog.indexOf(a),1));
 const owned=new Set([s.automaticPanels?.[id],...Object.values(s.automaticCosts?.[id]||{})]);
 table("Ручные затраты",s.journal.filter(a=>a[1]===id&&a[3]!=="Доход"&&!owned.has(a[0])),[[2,"Название"],[3,"Категория"],[4,"Количество",true],[5,"Единица"],[6,"Цена",true]],()=>s.journal.push([nextId(),id,"Новый расход","Материалы","1","шт.","0"]),a=>s.journal.splice(s.journal.indexOf(a),1));
 root.append(btn("Простое КП",()=>{s.modes[id]="Простое";render();}),btn("Расширенное КП",()=>{s.modes[id]="Расширенное";render();}));
 if(s.modes[id]==="Расширенное"){const rows=s.extended[id]??=[];table("Расширенное КП",rows,[[0,"Название"],[1,"Единица"],[2,"Количество",true],[3,"Цена",true]],()=>rows.push(["Новая позиция","шт.","1","0"]),a=>rows.splice(rows.indexOf(a),1));}
 else table("Простое КП",s.journal.filter(a=>a[1]===id&&a[3]==="Доход"),[[2,"Работа / материал"],[4,"Количество",true],[5,"Единица"],[6,"Цена",true]],()=>s.journal.push([nextId(),id,"Новая позиция","Доход","1","п.м.","0"]),a=>s.journal.splice(s.journal.indexOf(a),1));
 root.append(el("label","Комиссия %"),field(s.fees[id]||"0",v=>s.fees[id]=v,true),el("label","НДС %"),field(s.taxes[id]||"0",v=>s.taxes[id]=v,true),out);refresh();}
 render();
}
