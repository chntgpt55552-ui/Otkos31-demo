import {draftPrices} from "./pricing.mjs";
import {catalogPurchase} from "./order-options.mjs";
import {lineCents} from "./money.mjs";

export function draftQuoteRows(s, id) {
  return s.modes[id] === "Расширенное"
    ? s.extended[id] || []
    : s.journal.filter(a => a[1] === id && a[3] === "Доход").map(a => [a[2], a[5], a[4], a[6]]);
}

export function totals(s, id, quote) {
  const costCents = s.journal.filter(a => a[1] === id && a[3] !== "Доход")
    .reduce((n, a) => n + lineCents(a[4], a[6]), 0);
  const revenueCents = quote
    ? lineCents(1, quote.total)
    : draftQuoteRows(s, id).reduce((n, a) => n + lineCents(a[2], a[3]), 0);
  const feeCents = Math.round(revenueCents * Number(s.fees[id] || 0) / 100);
  const rate = Number(s.taxes[id] || 0);
  const vatCents = Math.round(revenueCents * rate / (100 + rate));
  return {
    revenue: revenueCents / 100,
    cost: costCents / 100,
    fee: feeCents / 100,
    vat: vatCents / 100,
    profit: (revenueCents - costCents - feeCents - vatCents) / 100
  };
}
export function mountFinance(root, s, id, onChange = () => {}, openFolders = new Set()) {
  const element = (tag, text) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const button = (label, run) => {
    const n = element("button", label);
    n.type = "button";
    n.onclick = run;
    return n;
  };
  s.quoteVat ??= {};
  s.quoteVat[id] ??= s.taxes[id] || "0";

  const summary = element("p");
  const refresh = () => {
    try {
      const t = totals(s,id);
      const margin = t.revenue > 0 ? (t.profit / t.revenue * 100).toFixed(2) + "%" : "—";
      const days=Number(s.days[id]||0);
      summary.textContent = "Выручка " + t.revenue.toFixed(2) + " ₽ · Расходы плана " + t.cost.toFixed(2) +
        " ₽ · Комиссия " + t.fee.toFixed(2) + " ₽ · НДС " + t.vat.toFixed(2) +
        " ₽ · Прогноз прибыли " + t.profit.toFixed(2) + " ₽ · Маржа от выручки " + margin +
        (days>0?" · Прибыль за рабочий день "+(t.profit/days).toFixed(2)+" ₽":"");
    } catch (error) {
      summary.textContent = error.message;
    }
  };
  const field = (label, value, update, number = false) => {
    const n = element("input");
    n.setAttribute("aria-label", label);
    n.placeholder = label;
    if (number) {
      n.type = "number";
      n.min = "0";
      n.step = "any";
    }
    n.value = value;
    n.oninput = () => { update(n.value); refresh(); onChange(); };
    return n;
  };
  const nextId = () => Math.max(0, ...s.journal.map(a=>a[0])) + 1;
  const journalRows = () => s.journal.filter(a=>a[1]===id);
  const dropJournal = a => s.journal.splice(s.journal.indexOf(a),1);
  const dropCatalog = a => s.catalog.splice(s.catalog.indexOf(a),1);

  function folder(label) {
    const f = element("details");
    f.append(element("summary", label));
    f.open = openFolders.has(label);
    f.ontoggle = () => {
      if (!f.isConnected) return;
      if (f.open) openFolders.add(label);
      else openFolders.delete(label);
    };
    root.append(f);
    return f;
  }

  function table(parent, title, rows, columns, add, remove) {
    const box = element("section");
    box.setAttribute("aria-label", title);
    box.append(element("h3", title));
    for (const row of rows) {
      const line = element("div");
      line.className = "editable-row";
      for (const [i,label,numeric] of columns) {
        if (label === "Категория") {
          const category = element("select");
          category.setAttribute("aria-label", label);
          for (const name of ["Материалы","Зарплата","Прочие расходы"]) category.add(new Option(name,name));
          category.value = row[i];
          category.onchange = () => { row[i] = category.value; onChange(); };
          line.append(category);
        } else {
          line.append(field(label,row[i],v=>row[i]=v,numeric));
        }
      }
      line.append(button("Удалить", () => { remove(row); render(); onChange(); }));
      box.append(line);
    }
    box.append(button("Добавить", () => { add(); render(); onChange(); }));
    parent.append(box);
  }

  function addFromCatalog(parent, label, append) {
    const select = element("select");
    select.setAttribute("aria-label", label);
    select.add(new Option("Выбрать из справочника",""));
    s.catalog.forEach((a,i)=>select.add(new Option(a[0],String(i))));
    const add = button(label, () => {
      if (select.value === "") return;
      append(s.catalog[Number(select.value)]);
      render();
      onChange();
    });
    parent.append(select, add);
  }

  function render() {
    root.replaceChildren();
    const costs = folder("Справочник");
    table(costs,"Материалы",s.catalog.filter(a=>a[4]==="Материал"),
      [[0,"Название"],[1,"Единица"],[2,"Закупка",true],[3,"Заказчику",true]],
      ()=>s.catalog.push(["Новый материал","шт.","0","0","Материал"]),dropCatalog);
    const suppliers=element("details");suppliers.append(element("summary","Скидки поставщика"));
    for(const a of s.catalog.filter(item=>item[4]==="Материал")){
      const label=element("label",a[0]+" % ");
      label.append(field("Скидка "+a[0],s.supplierDiscounts?.find(row=>row[0]===a[0])?.[1]??"0",v=>{
        s.supplierDiscounts=[...(s.supplierDiscounts||[]).filter(row=>row[0]!==a[0]),[a[0],v]];
      },true));
      const row=element("p");row.append(label);suppliers.append(row);
    }
    costs.append(suppliers);
    table(costs,"Виды работ",s.catalog.filter(a=>a[4]==="Работа"),
      [[0,"Название"],[1,"Единица"],[2,"Ставка монтажника",true],[3,"Заказчику",true]],
      ()=>s.catalog.push(["Новая работа","п.м.","0","0","Работа"]),dropCatalog);

    const costsFolder = folder("Затраты заказа");
    const owned = new Set([s.automaticPanels?.[id],...Object.values(s.automaticCosts?.[id] || {})]);
    const paid = new Set((s.cashEntries || []).filter(a=>a.kind==="payment").map(a=>a.obligation));
    const expenses = journalRows().filter(a=>a[3]!=="Доход");
    for (const a of expenses.filter(a=>owned.has(a[0]) || paid.has(a[0]))) {
      costsFolder.append(element("p",a[2]+" · "+a[4]+" "+a[5]+" × "+a[6]+" ₽"+(paid.has(a[0])?" · есть оплата":" · расчёт")));
    }
    table(costsFolder,"Ручные затраты",expenses.filter(a=>!owned.has(a[0]) && !paid.has(a[0])),
      [[2,"Название"],[3,"Категория"],[4,"Количество",true],[5,"Единица"],[6,"Цена",true]],
      ()=>s.journal.push([nextId(),id,"Новый расход","Прочие расходы","1","шт.","0"]),dropJournal);
    addFromCatalog(costsFolder,"В затраты из справочника", a =>
      s.journal.push([nextId(),id,a[0],a[4]==="Работа"?"Зарплата":"Материалы","1",a[1],String(catalogPurchase(s,a))]));

    const offer = folder("Черновики КП");
    const mode = s.modes[id] || "Простое";
    for (const name of ["Простое","Расширенное"]) {
      const choice = button(name + " КП", () => { s.modes[id] = name; render(); onChange(); });
      choice.setAttribute("aria-pressed",String(name===mode));
      offer.append(choice);
    }
    if (mode === "Расширенное") {
      const rows = s.extended[id] ??= [];
      table(offer,"Расширенное КП",rows,[[0,"Название"],[1,"Единица"],[2,"Количество",true],[3,"Цена",true]],
        ()=>rows.push(["Новая позиция","шт.","1","0"]),a=>rows.splice(rows.indexOf(a),1));
      addFromCatalog(offer,"В КП из справочника",a=>rows.push([a[0],a[1],"1",a[3]]));
    } else {
      table(offer,"Простое КП",journalRows().filter(a=>a[3]==="Доход"),
        [[2,"Работа / материал"],[4,"Количество",true],[5,"Единица"],[6,"Цена",true]],
        ()=>s.journal.push([nextId(),id,"Новая позиция","Доход","1","п.м.","0"]),dropJournal);
      addFromCatalog(offer,"В КП из справочника",a=>s.journal.push([nextId(),id,a[0],"Доход","1",a[1],a[3]]));
    }
    const priceMode=element("select");
    priceMode.setAttribute("aria-label","Режим ценообразования");
    for(const [key,name] of [["list","По прайсу"],["margin","Целевая маржинальность"],["manual","Договорная цена"]])priceMode.add(new Option(name,key));
    const input=field("Маржа % или цена заказа, ₽","",()=>{},true);
    input.hidden=true;
    priceMode.onchange=()=>{input.hidden=priceMode.value==="list";};
    const priceStatus=element("p");
    const apply=button("Применить к черновику",()=>{
      try{
        const t=totals(s,id);
        const prices=draftPrices(draftQuoteRows(s,id),s.catalog,priceMode.value,
          {amount:Number(input.value),cost:t.cost,fee:Number(s.fees[id]||0),vat:Number(s.taxes[id]||0)});
        if(mode==="Расширенное")s.extended[id].forEach((a,i)=>{a[3]=prices[i];});
        else journalRows().filter(a=>a[3]==="Доход").forEach((a,i)=>{a[6]=prices[i];});
        render();onChange();
      }catch(error){priceStatus.textContent=error.message;}
    });
    offer.append(priceMode,input,apply,priceStatus);
    const vat = element("label","НДС в КП % ");
    vat.append(field("НДС в КП %",s.quoteVat[id],v=>s.quoteVat[id]=v,true));
    offer.append(vat);

    for (const [label, key] of [["Комиссия %","fees"],["НДС в расчёте %","taxes"],["Рабочие дни","days"]]) {
      const wrapper = element("label",label+" ");
      wrapper.append(field(label,s[key][id] || "0",v=>s[key][id]=v,true));
      root.append(wrapper);
    }
    root.append(summary);
    refresh();
  }
  render();
}
