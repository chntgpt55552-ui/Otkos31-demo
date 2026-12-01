import {createRequest,applyReceipt} from "./requests.mjs";
import {stockReport,postStock} from "./stock.mjs";
import {orderNorms,cuttingCurrent,catalogPurchase} from "./order-options.mjs";
import {statuses,descendants,updateProject,archiveProject,copyProject} from "./project-records.mjs";
import {customerReport,recordCompletion} from "./customer-report.mjs";
import {previewMeasurements, importMeasurements} from "./measurement-import.mjs";
import {downloadDocument, renderDocumentPdf} from "./pdf-download.mjs";
import {finalize} from "./document-set.mjs";
import {agreeQuote, agreedQuote, freezeQuote} from "./quote-versions.mjs";
import {cashSummary, mountCash} from "./cash-panel.mjs";
import {mountFinance} from "./finance-panel.mjs";
import {calculateCosts} from "./order-costs.mjs";
import {previewOrder} from "./order-cut.mjs";
import {lineCents} from "./money.mjs";
import {outstanding} from "./obligations.mjs";
import {mountBackupPanel} from "./backup-panel.mjs";

const formats = ["1500", "2000"];
const pdfNames = ["КП", "Раскрой", "Внутренний расчёт", "Заявка поставщику", "Справочник"];
const cashText = amount => amount.toFixed(2) + " ₽";
const projects = document.querySelector("#projects");
const order = document.querySelector("#order");
const backup = document.querySelector("#backup");
const stock = document.querySelector("#stock");
const notice = document.querySelector("#autosave");
const build = document.querySelector("#build");
if (document.documentElement.dataset.build) build.textContent = document.documentElement.dataset.build;

let state = {
  projects: [], journal: [], windows: {}, extended: {}, modes: {}, fees: {}, taxes: {},
  days: {}, formats: {}, active: null,
  catalog: [
    ["Сэндвич 1500×3000","лист","1548","1720","Материал"],
    ["Сэндвич 2000×3000","лист","2200","3550","Материал"],
    ["Пена SOUDAL","шт.","500","540","Материал"],
    ["Cosmofen Plus","шт.","441","550","Материал"],
    ["Малярная лента","шт.","166.5","185","Материал"],
    ["Мешки","шт.","15.3","17","Материал"],
    ["F-профиль","шт.","102","140","Материал"],
    ["Очиститель SILA PRO","шт.","481.50","535","Материал"],
    ["Монтаж откосов","п.м.","300","800","Работа"]
  ]
};

let panel;
let timer;
const branches = new Map();
let comparison;
let lastPdfs;
let showArchived=false;
let activeSections = new Set(["measure"]);
const financeSections = new Set();

function el(tag, label) {
  const node = document.createElement(tag);
  if (label !== undefined) node.textContent = label;
  return node;
}

function act(label, run) {
  const node = el("button", label);
  node.type = "button";
  node.onclick = () => {
    try {
      run();
    } catch (error) {
      alert(error.message);
    }
  };
  return node;
}

function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!panel) return;
  try {
    panel.save();
    notice.textContent = "База сохранена";
  } catch (error) {
    notice.textContent = "Изменения не сохранены. " + error.message;
  }
}

function changed() {
  clearTimeout(timer);
  notice.textContent = "Сохранение…";
  timer = setTimeout(flush, 350);
}

function commit(next) {
  if (!panel) throw Error("База недоступна");
  panel.save(next);
  clearTimeout(timer);
  timer = undefined;
  state = next;
  notice.textContent = "База сохранена";
}

function selectProject(id) {
  if (state.active !== id) {
    state.active = id;
    activeSections = new Set(["measure"]);
    financeSections.clear();
    comparison = undefined;
    changed();
  }
}

function renderProjects() {
  const name = el("input");
  name.placeholder = "Название проекта";
  const parent = el("select");
  parent.setAttribute("aria-label", "Родительский проект");
  parent.add(new Option("Корневой проект", "0"));
  for (const project of state.projects.filter(p=>!p.archived)) parent.add(new Option(project.name, String(project.id)));
  const add = act("Новый проект", () => {
    const title = name.value.trim();
    if (!title) throw Error("Введите название проекта");
    const id = Math.max(0, ...state.projects.map(p => p.id)) + 1;
    const owner = Number(parent.value);
    commit({...state, active: id,
      projects: [...state.projects, {id, parent: owner, name: title, status: "Новый замер"}],
      windows: {...state.windows, [id]: [["", "", "", "1"]]}});
    for (let ancestor = owner; ancestor; ancestor = state.projects.find(p => p.id === ancestor).parent) {
      branches.set(ancestor, "children");
    }
    comparison = undefined;
    activeSections = new Set(["measure"]);
    financeSections.clear();
    render();
  });
  projects.replaceChildren(el("h1", "Проекты"), name, parent, add);
  if(state.projects.some(p=>p.archived))projects.append(act(showArchived?"Скрыть архив":"Архив проектов",()=>{
    showArchived=!showArchived;renderProjects();
  }));
  if(showArchived)for(const p of state.projects.filter(p=>p.archived)){
    const row=el("p",p.name+" ");
    row.append(act("Восстановить "+p.name,()=>{commit(archiveProject(state,p.id,false));render();}));
    projects.append(row);
  }

  const kids = new Map();
  for (const project of state.projects.filter(p=>!p.archived)) {
    if (!kids.has(project.parent)) kids.set(project.parent, []);
    kids.get(project.parent).push(project);
  }
  function tree(container, owner) {
    for (const project of kids.get(owner) || []) {
      const row = el("div");
      row.className = "node";
      const expanded = kind => branches.get(project.id) === kind;
      function toggle(kind) {
        if (expanded(kind)) branches.delete(project.id);
        else branches.set(project.id, kind);
        renderProjects();
      }
      const left = act(expanded("children") ? "⌄" : "←", () => toggle("children"));
      left.setAttribute("aria-label", project.name + " — подпроекты");
      left.setAttribute("aria-expanded", expanded("children"));
      left.disabled = !kids.has(project.id);

      const title = act(project.name, () => {
        selectProject(project.id);
        render();
        order.scrollIntoView({block:"start"});
      });
      title.className = "name";
      title.append(el("span", project.status || "Новый замер"));
      title.setAttribute("aria-current", state.active === project.id);

      const right = act(expanded("journal") ? "⌄" : "→", () => toggle("journal"));
      right.setAttribute("aria-label", project.name + " — транзакции");
      right.setAttribute("aria-expanded", expanded("journal"));
      row.append(left, title, right);
      container.append(row);

      if (expanded("children") || expanded("journal")) {
        const area = el("div");
        area.className = "branch";
        container.append(area);
        if (expanded("children")) tree(area, project.id);
        else renderJournal(area, project.id);
      }
    }
  }
  tree(projects, 0);
}

function renderJournal(root, id) {
  const entries = state.journal.filter(a => a[1] === id && a[3] !== "Доход");
  const cash = (state.cashEntries || []).filter(a => a.project === id);
  const issues=(state.stock||[]).filter(a=>a.kind==="issue"&&a.project===id);
  if (!entries.length && !cash.length && !issues.length) root.append(el("p", "Операций пока нет"));
  for (const a of entries) root.append(el("p", a[2] + " · " + a[4] + " " + a[5] + " × " + cashText(Number(a[6])) + " · план"));
  for(const a of issues)root.append(el("p",a.date+" · Списание · "+a.name+" · "+a.quantity+" "+a.unit+" · "+cashText(a.cents/100)));
  for (const a of cash) {
    const direction = a.kind === "receipt" ? "+" : "−";
    root.append(el("p", a.date + " · " + a.note + " · " + direction + cashText(a.cents / 100)));
  }
}

function section(key, title, parent = order) {
  const details = el("details");
  const content = el("div");
  details.append(el("summary", title), content);
  details.open = activeSections.has(key);
  details.ontoggle = () => {
    if (!details.isConnected) return;
    if (details.open) activeSections.add(key);
    else activeSections.delete(key);
  };
  parent.append(details);
  return content;
}

function renderMeasurements(root, id, updateCutting) {
  const rows = state.windows[id] ??= [["", "", "", "1"]];
  const stale = el("p");
  const rules = el("details");
  rules.append(el("summary","Припуски и нормы расхода"));
  for (const [key,label] of [["length","Припуск детали по длине, мм"],["depth","Припуск детали по глубине, мм"],
    ["foam","Окон на баллон пены"],["glue","Окон на Cosmofen"],["tape","Окон на моток ленты"],
    ["profile","Длина F-профиля, мм"],["allowance","Припуск F-профиля, мм"]]) {
    const field=el("input");
    const row=el("label",label+" ");
    field.type="number";field.step="any";field.min="0";field.value=orderNorms(state,id)[key];
    field.onchange=()=>{
      const v=Number(field.value);
      if(!field.value||!Number.isFinite(v)||v<0||(!["length","depth","allowance"].includes(key)&&v<=0)){
        field.value=orderNorms(state,id)[key];return;
      }
      state.norms={...state.norms,[id]:{...orderNorms(state,id),[key]:v}};
      comparison=undefined;
      update();
    };
    row.append(field); const line=el("p");line.append(row);rules.append(line);
  }
  const update = () => {
    updateCutting();
    stale.textContent = cuttingCurrent(state,id)
      ? "Замеры для раскроя сохранены"
      : "Для этих замеров требуется расчёт раскроя";
    changed();
  };
  for (const [index, a] of rows.entries()) {
    const line = el("div");
    line.className = "measurement";
    const labels = ["Высота", "Ширина", a.length === 4 ? "Глубина" : "Левая глубина", "Количество", "Правая глубина", "Верхняя глубина"];
    for (const [i, v] of a.entries()) {
      const label = el("label", labels[i]);
      const input = el("input");
      input.type = "number";
      input.step = i === 3 ? "1" : "any";
      input.min = i === 3 ? "1" : "0";
      input.value = v;
      input.oninput = () => { a[i] = input.value; comparison = undefined; update(); };
      label.append(input);
      line.append(label);
    }
    const depths = act(a.length === 4 ? "Глубины по сторонам" : "Общая глубина", () => {
      if (a.length === 4) a.push(a[2], a[2]);
      else {
        if ((a[4] !== a[2] || a[5] !== a[2]) && !confirm("Применить глубину левой стороны ко всем деталям?")) return;
        a.splice(4);
      }
      comparison = undefined;
      changed();
      render();
    });
    line.append(depths);
    if (rows.length > 1) line.append(act("Удалить тип окна " + (index + 1), () => {
      rows.splice(index, 1);
      comparison = undefined;
      changed();
      render();
    }));
    root.append(line);
  }
  const add = act("Добавить тип окна", () => { rows.push(["", "", "", "1"]); changed(); render(); });
  const raw = el("textarea");
  raw.placeholder = "JSON замеров из чата";
  raw.setAttribute("aria-label", raw.placeholder);
  const imp = act("Проверить и импортировать замеры", () => {
    const p = previewMeasurements(raw.value);
    if (!confirm("Заменить замеры? Окон: " + p.count + ", п.м.: " + p.meters.toFixed(2) + ", м²: " + p.area.toFixed(4))) return;
    commit(importMeasurements(state, id, raw.value, true));
    comparison = undefined;
    render();
  });
  stale.textContent = cuttingCurrent(state,id) ? "Замеры для раскроя сохранены" : "Для этих замеров требуется расчёт раскроя";
  const hint = el("p","Вставьте JSON, подготовленный в чате по фото, Excel, PDF или голосу, либо строки В×Ш×Г×количество в мм.");
  hint.className="muted";
  const file=el("input");
  file.type="file";file.accept=".json,.txt,application/json,text/plain";file.setAttribute("aria-label","Файл замеров JSON или TXT");
  file.onchange=async()=>{
    try {
      const current=file.files[0];
      if(!current)return;
      if(current.size>2000000)throw Error("Файл замеров слишком большой");
      const content=await current.text();
      if(file.files[0]!==current||!file.isConnected)return;
      const p=previewMeasurements(content);
      raw.value=content;
      stale.textContent="Подготовлено к импорту: "+p.count+" окон · "+p.meters.toFixed(2)+" п.м.";
    }catch(error){stale.textContent=error.message;}
  };
  root.append(add, hint, raw, file, imp, rules, stale);
}

function svg(tag, attributes) {
  const result = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, value);
  return result;
}

function directionSummary(result) {
  return [["horizontal","Горизонтальный"],["vertical","Вертикальный"],["mixed","Смешанный"]].map(([key,label])=>
    label+" — "+(result.modes[key]?result.modes[key].sheets+" лист.":"не помещается")).join(" · ");
}

function renderCutting(root, id) {
  const output = el("div");
  const compare = act("Сравнить форматы листов", () => {
    comparison = formats.map(format => {
      try { return {format, result: previewOrder(state, id, format)}; }
      catch (error) { return {format, error: error.message}; }
    });
    render();
  });
  root.append(compare);
  for (const format of formats) {
    root.append(act("Рассчитать " + format + "×3000", () => {
      commit(calculateCosts(state, id, format).state);
      render();
    }));
  }
  const custom=el("details");
  custom.append(el("summary","Свой формат листа"));
  const material=el("select");
  material.setAttribute("aria-label","Материал для своего формата");
  for(const a of state.catalog.filter(a=>a[4]==="Материал"))material.add(new Option(a[0],a[0]));
  const dimension=(label,value)=>{
    const x=el("input");
    x.type="number";x.step="any";x.min="1";x.value=value;x.setAttribute("aria-label",label);x.placeholder=label;
    return x;
  };
  const last=state.formats[id];
  const length=dimension("Длина листа, мм",last?.length??3000);
  const width=dimension("Ширина листа, мм",last?.width??1500);
  if(last?.material)material.value=last.material;
  custom.append(material,length,width,act("Рассчитать свой формат",()=>{
    commit(calculateCosts(state,id,{length:Number(length.value),width:Number(width.value),material:material.value}).state);
    render();
  }));
  root.append(custom);
  const resultCost = a => lineCents(a.result.sheets.length, catalogPurchase(state,a.result.item)) / 100;
  const available = (comparison || []).filter(a => a.result).sort((a,b) => resultCost(a) - resultCost(b));
  if (available.length) output.append(el("p", "Минимальная закупка панелей по расчёту: " +
    available[0].format + "×3000 · " + cashText(resultCost(available[0]))));
  for (const a of comparison || []) {
    const suffix = a.error || a.result.sheets.length + " лист. · " + cashText(resultCost(a)) +
       " · свободный прямоугольник " + Math.round(a.result.largest.w) + "×" + Math.round(a.result.largest.h) + " мм";
    output.append(el("p", a.format + "×3000 · " + suffix));
    if(a.result)output.append(el("p",directionSummary(a.result)));
  }
  root.append(output);
  if (!cuttingCurrent(state,id)) return;
  const format = state.formats[id];
  const diagram = el("div");
  diagram.className = "diagram-grid";
  let cut;
  try { cut = previewOrder(state, id, format); }
  catch (error) { root.append(el("p", error.message)); return; }
  root.append(el("p", "Листов: " + cut.sheets.length + " · деталей: " + cut.parts.length + " · " +
    cut.meters.toFixed(2) + " п.м. · " + cut.area.toFixed(4) + " м²"));
  root.append(el("p",directionSummary(cut)));
  root.append(el("p", "Зелёные зоны — свободная площадь листа. Пригодность остатков оценивается на объекте."));
  const partsById = new Map(cut.parts.map(part => [part.id, part]));
  for (const [index, sheet] of cut.sheets.entries()) {
    const figure = el("figure");
    const map = svg("svg", {viewBox:"0 0 " + cut.length + " " + cut.width, role:"img", "aria-label":"Раскрой листа " + (index + 1)});
    for (const a of sheet.parts) {
      map.append(svg("rect", {x:a.x,y:a.y,width:a.w,height:a.h,fill:"#eee",stroke:"#444","stroke-width":5}));
      const label = svg("text", {x:a.x+12,y:a.y+52,"font-size":48,fill:"#111"});
      const tooltip = svg("title", {});
      const original = partsById.get(a.id);
      tooltip.textContent = a.id + " · " + original.w + "×" + original.h + " мм";
      label.textContent = a.id;
      label.append(tooltip);
      map.append(label);
    }
    const details = el("details");
    const list = el("ul");
    for (const a of sheet.parts) {
      const part = partsById.get(a.id);
      const side = {"Л":"левая","П":"правая","В":"верх"};
      const [window, key] = a.id.split("-");
      list.append(el("li", "Окно " + window + " · " + side[key] + " · " + part.w + "×" + part.h + " мм"));
    }
    details.append(el("summary", "Детали листа " + (index + 1)), list);
    figure.append(el("figcaption", "Лист " + (index + 1) + " · " + cut.length + "×" + cut.width), map, details);
    diagram.append(figure);
  }
  root.append(diagram);
}

function renderDocuments(root, id) {
  const saveQuote = act("Зафиксировать версию КП", () => {
    if (!confirm("Сохранить текущий черновик как новую версию КП?")) return;
    commit(freezeQuote(state, id).state);
    render();
  });
  const create = act("Зафиксировать расчёт и создать PDF", () => {
    if (!confirm("Зафиксировать расчёт и сформировать пять PDF?")) return;
    const result = finalize(state, id);
    const files = pdfNames.map((_, index) => renderDocumentPdf(result.snapshot, index));
    commit(result.state);
    lastPdfs = {id, version: result.snapshot.quote.version, files};
    activeSections.add("documents");
    render();
    document.querySelector("#latest-documents")?.scrollIntoView({block:"nearest"});
  });
  create.className = "primary";
  root.append(saveQuote, create);
  const vendor=el("input");vendor.placeholder="Поставщик для заявки";vendor.setAttribute("aria-label",vendor.placeholder);
  const procurement=el("details");procurement.append(el("summary","Заявки по дефициту"),vendor,
    act("Создать заявку на дефицит",()=>{
      if(!cuttingCurrent(state,id))throw Error("Обновите раскрой и план затрат");
      commit(createRequest(state,id,vendor.value,new Date().toLocaleDateString("sv-SE")));
      render();
    }));
  for(const a of (state.requests||[]).filter(a=>a.project===id)){
    const row=el("p","№"+a.id+" · "+a.supplier+" · "+(a.status==="received"?"Получено":"Ожидается")+" · "+a.items.map(x=>x.name+" "+x.received+"/"+x.qty+" "+x.unit).join(", "));
    row.append(act("Заявка на дефицит №"+a.id+" / PDF",()=>downloadDocument({quote:{project:state.projects.find(p=>p.id===id).name,version:a.id},
      costs:a.items.map(x=>[null,id,x.name,"Материалы",x.qty,x.unit]),supplier:a.supplier},3)));
    procurement.append(row);
  }
  root.append(procurement);
  const sets = state.documentSets?.[id] || [];
  const agreed = agreedQuote(state, id);
  if(agreed){
    const summary=customerReport(state,id,new Date().toLocaleDateString("sv-SE"));
    const form=el("details");form.append(el("summary","Выполненные работы · "+cashText(summary.completed/100)));
    const fields=summary.lines.map((line,i)=>{
      const item=el("p");
      const label=el("label",line.name+" · всего "+line.quantity+" "+line.unit+" ");
      const input=el("input");
      input.type="number";input.step="any";input.min="0";input.max=line.quantity;input.value=line.performed;
      input.setAttribute("aria-label","Выполнено по позиции "+(i+1));
      label.append(input);item.append(label);form.append(item);
      return input;
    });
    form.append(act("Сохранить выполненные объёмы",()=>{
      if(fields.some(x=>x.value===""))throw Error("Заполните все объёмы");
      commit(recordCompletion(state,id,fields.map(x=>Number(x.value))));
      render();
    }));
    root.append(form,act("Отчёт заказчику / PDF",()=>downloadDocument(summary,5)));
  }
  for (const q of [...(state.quoteVersions?.[id] || [])].reverse()) {
    const box = el("div");
    const snapshot = sets.find(item => item.quote.version === q.version);
    if (lastPdfs?.id === id && lastPdfs.version === q.version) box.id = "latest-documents";
    box.append(el("h3", "КП №" + q.version + " · " + q.mode + " · " + cashText(q.total)));
    if (agreed?.version === q.version) box.append(el("p", "Согласовано с заказчиком"));
    else box.append(act("Согласовать КП №" + q.version, () => {
      if (!confirm("Сделать КП №" + q.version + " основанием для взаиморасчётов?")) return;
      commit(agreeQuote(state, id, q.version));
      render();
    }));
    const labels = snapshot ? pdfNames : [pdfNames[0]];
    labels.forEach((label, index) => box.append(act(label + " №" + q.version + " / PDF", () => {
      const pdf = lastPdfs?.id === id && lastPdfs.version === q.version ? lastPdfs.files[index] : undefined;
      downloadDocument(snapshot || {quote:q}, index, pdf);
    })));
    root.append(box);
  }
}

function renderOrder() {
  order.replaceChildren();
  const project = state.projects.find(p => p.id === state.active);
  if (!project) return;
  const id = project.id;
  const kpis = el("div");
  kpis.className = "kpis";
  const header = el("h2", project.name);
  const back = act("‹ Проекты", () => projects.scrollIntoView({block:"start"}));
  back.className = "back-to-projects";
  order.append(back, header, kpis);
  function refreshKpis() {
    try {
      const cash = cashSummary(state, id);
      const due = outstanding(state,id).reduce((total, a) => total + a.due, 0) / 100;
      kpis.replaceChildren();
      for (const [label, value] of [
        [cash.agreedVersion ? "Стоимость заказа" : "Стоимость по черновику", cash.orderValue],
        ["Получено",cash.received],["Мне должны",cash.receivable],["Я должен",due]
      ]) {
        const tile = el("div");
        tile.append(el("small",label),el("strong",cashText(value)));
        kpis.append(tile);
      }
    } catch (error) {
      kpis.replaceChildren(el("p", error.message));
    }
  }
  const edit = section("project","Карточка проекта");
  const titleField=el("input");titleField.value=project.name;titleField.setAttribute("aria-label","Название в карточке");
  const counterparty=el("input");counterparty.value=project.counterparty||"";
  counterparty.placeholder="Контрагент";counterparty.setAttribute("aria-label","Контрагент");
  const status=el("select");status.setAttribute("aria-label","Статус заказа");
  for(const item of statuses)status.add(new Option(item,item));
  status.value=project.status||statuses[0];
  const parent=el("select");parent.setAttribute("aria-label","Переместить в проект");
  parent.add(new Option("Корневой проект","0"));
  const subtree=descendants(state.projects,id);
  for(const p of state.projects.filter(p=>!p.archived&&!subtree.has(p.id)))parent.add(new Option(p.name,String(p.id)));
  parent.value=project.parent;
  const names=el("datalist");names.id="partner-names";
  for(const name of new Set(state.projects.map(p=>p.counterparty).filter(Boolean)))names.append(new Option(name,name));
  counterparty.setAttribute("list",names.id);
  edit.append(titleField,counterparty,names,status,parent,act("Сохранить карточку",()=>{
    commit(updateProject(state,id,{name:titleField.value.trim(),counterparty:counterparty.value.trim(),status:status.value,parent:Number(parent.value)}));
    render();
  }),act("Копировать заказ",()=>{commit(copyProject(state,id));render();}),act("Архивировать",()=>{
    if(!confirm("Архивировать проект и подпроекты?"))return;
    commit(archiveProject(state,id,true));render();
  }));
  const measures = section("measure","Замеры");
  const cutting = section("cut","Раскрой и варианты закупки");
  function updateCutting() {
    cutting.replaceChildren();
    renderCutting(cutting, id);
  }
  renderMeasurements(measures, id, updateCutting);
  updateCutting();
  const finance = section("finance","Справочник, затраты и КП");
  finance.className = "finance";
  const cash = section("cash","Оплаты, задолженность и прибыль");
  const refreshCash = () => {
    try {
      mountCash(cash, state, id, next => { commit(next); render(); });
    } catch (error) {
      cash.replaceChildren(el("p", error.message));
    }
  };
  mountFinance(finance, state, id, () => {
    if (comparison) {
      comparison = undefined;
      updateCutting();
    }
    changed();
    refreshKpis();
    refreshCash();
  }, financeSections);
  refreshCash();
  refreshKpis();
  renderDocuments(section("documents","Документы"), id);
}

function renderStock() {
 const ledger=el("div");
 for(const a of stockReport(state))ledger.append(el("p",a.name+" · "+a.quantity+" "+a.unit+" · "+cashText(a.average)+" / "+a.unit));
 const kind=el("select");kind.setAttribute("aria-label","Тип складской операции");
 kind.add(new Option("Приход закупки","purchase"));kind.add(new Option("Списание на заказ","issue"));
 const material=el("select");material.setAttribute("aria-label","Материал склада");
 const entries=state.catalog.filter(a=>a[4]==="Материал");
 const historical=stockReport(state).filter(a=>!entries.some(b=>a.name===b[0]&&a.unit===b[1]));
 entries.push(...historical.map(a=>[a.name,a.unit,"0","0","Материал"]));
 entries.forEach((a,i)=>material.add(new Option(a[0]+" · "+a[1],String(i))));
 const field=(label,type="text")=>{
   const x=el("input");x.type=type;if(type==="number")x.step="any";x.placeholder=label;x.setAttribute("aria-label",label);return x;
 };
 const qty=field("Количество склада","number");
 const gross=field("Закупочная цена за единицу, ₽","number");
 const discount=field("Скидка закупки %","number");
 const date=field("Дата складской операции","date");date.value=new Date().toLocaleDateString("sv-SE");
 const ref=field("Номер документа / движения");
 const supplier=field("Поставщик");
 const request=el("select");request.setAttribute("aria-label","Связанная заявка");
 request.add(new Option("Без заявки",""));
 for(const a of (state.requests||[]).filter(a=>a.status==="pending"))
   request.add(new Option("№"+a.id+" · "+a.supplier,String(a.id)));
 request.onchange=()=>{
   const selected=state.requests?.find(a=>a.id===Number(request.value));
   if(selected)supplier.value=selected.supplier;
 };
 const project=el("select");project.setAttribute("aria-label","Заказ списания");
 project.add(new Option("Выбрать заказ",""));
 for(const p of state.projects.filter(a=>!a.archived))project.add(new Option(p.name,String(p.id)));
 project.value=state.active===null?"":String(state.active);
 function update(){
   const item=entries[Number(material.value)];
   gross.value=item?.[2]??"";
   discount.value=state.supplierDiscounts?.find(row=>row[0]===item?.[0])?.[1]??"0";
   const purchase=kind.value==="purchase";
   gross.hidden=discount.hidden=supplier.hidden=request.hidden=!purchase;
   project.hidden=purchase;
 }
 material.onchange=kind.onchange=update;
 const post=act("Провести складскую операцию",()=>{
   const a=entries[Number(material.value)];
   if(!a)throw Error("Выберите материал");
   const q=Number(qty.value), price=Number(gross.value), rate=Number(discount.value);
   const purchase=kind.value==="purchase";
   if(purchase&&(gross.value===""||!Number.isFinite(price)||price<0||!Number.isFinite(rate)||rate<0||rate>100))throw Error("Проверьте цену и скидку");
   const next=postStock(state,{kind:kind.value,name:a[0],unit:a[1],quantity:q,
     cents:purchase?lineCents(q,price*(100-rate)/100):0,date:date.value,ref:ref.value.trim(),
     supplier:purchase?supplier.value.trim():"",project:purchase?null:Number(project.value),request:purchase?Number(request.value):0});
   commit(applyReceipt(next,next.stock.at(-1)));
   render();
 });
 const history=el("details");history.append(el("summary","Складской журнал"));
 for(const a of [...(state.stock||[])].reverse())history.append(el("p",a.date+" · "+a.ref+" · "+a.name+" · "+
   (a.kind==="purchase"?"+":"−")+a.quantity+" "+a.unit+" · "+cashText(a.cents/100)));
 stock.replaceChildren(el("summary","Склад"),ledger,kind,material,qty,gross,discount,date,ref,supplier,request,project,post,history);
 update();
}

function render() {
  renderStock();
  renderProjects();
  renderOrder();
}

document.querySelector("a[href='#backup']").onclick = () => { backup.open = true; };
document.querySelector("a[href='#stock']").onclick = () => { stock.open = true; };
window.addEventListener("pagehide", () => { if (timer !== undefined) flush(); });
try {
  panel = mountBackupPanel(backup, {
    getState: () => state,
    replaceState: restored => {
      clearTimeout(timer);
      timer = undefined;
      state = restored;
      comparison = lastPdfs = undefined;
      branches.clear();
      notice.textContent = "База восстановлена";
      render();
    }
  });
  state = panel.load() ?? state;
  notice.textContent = "Автосохранение включено";
  render();
} catch (error) {
  notice.textContent = "Ошибка загрузки базы. " + error.message;
  projects.inert = true;
  order.inert = true;
}
