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
  for (const project of state.projects) parent.add(new Option(project.name, String(project.id)));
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

  const kids = new Map();
  for (const project of state.projects) {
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
  if (!entries.length && !cash.length) root.append(el("p", "Операций пока нет"));
  for (const a of entries) root.append(el("p", a[2] + " · " + a[4] + " " + a[5] + " × " + cashText(Number(a[6])) + " · план"));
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

function cuttingCurrent(id) {
  return !!state.calculatedWindows?.[id] &&
    JSON.stringify(state.calculatedWindows[id]) === JSON.stringify(state.windows[id]);
}

function renderMeasurements(root, id, updateCutting) {
  const rows = state.windows[id] ??= [["", "", "", "1"]];
  const stale = el("p");
  const update = () => {
    updateCutting();
    stale.textContent = cuttingCurrent(id)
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
  stale.textContent = cuttingCurrent(id) ? "Замеры для раскроя сохранены" : "Для этих замеров требуется расчёт раскроя";
  root.append(add, raw, imp, stale);
}

function svg(tag, attributes) {
  const result = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, value);
  return result;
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
  const resultCost = a => lineCents(a.result.sheets.length, a.result.item[2]) / 100;
  const available = (comparison || []).filter(a => a.result).sort((a,b) => resultCost(a) - resultCost(b));
  if (available.length) output.append(el("p", "Минимальная закупка панелей по расчёту: " +
    available[0].format + "×3000 · " + cashText(resultCost(available[0]))));
  for (const a of comparison || []) {
    const suffix = a.error || a.result.sheets.length + " лист. · " + cashText(resultCost(a)) +
       " · свободный прямоугольник " + Math.round(a.result.largest.w) + "×" + Math.round(a.result.largest.h) + " мм";
    output.append(el("p", a.format + "×3000 · " + suffix));
  }
  root.append(output);
  if (!cuttingCurrent(id)) return;
  const format = state.formats[id];
  const diagram = el("div");
  diagram.className = "diagram-grid";
  let cut;
  try { cut = previewOrder(state, id, format); }
  catch (error) { root.append(el("p", error.message)); return; }
  root.append(el("p", "Листов: " + cut.sheets.length + " · деталей: " + cut.parts.length + " · " +
    cut.meters.toFixed(2) + " п.м. · " + cut.area.toFixed(4) + " м²"));
  root.append(el("p", "Зелёные зоны — свободная площадь листа. Пригодность остатков оценивается на объекте."));
  const partsById = new Map(cut.parts.map(part => [part.id, part]));
  for (const [index, sheet] of cut.sheets.entries()) {
    const figure = el("figure");
    const map = svg("svg", {viewBox:"0 0 3000 " + format, role:"img", "aria-label":"Раскрой листа " + (index + 1)});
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
    figure.append(el("figcaption", "Лист " + (index + 1) + " · 3000×" + format), map, details);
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
  const sets = state.documentSets?.[id] || [];
  const agreed = agreedQuote(state, id);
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

function render() {
  renderProjects();
  renderOrder();
}

document.querySelector(".top a").onclick = () => { backup.open = true; };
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
