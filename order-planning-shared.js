var OtOrderShared = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // order-planning-shared.mjs
  var order_planning_shared_exports = {};
  __export(order_planning_shared_exports, {
    compareCuts: () => compareCuts,
    lineCents: () => lineCents,
    pdfBytes: () => pdfBytes,
    previewMeasurements: () => previewMeasurements,
    renderDocumentPages: () => renderDocumentPages
  });

  // chat-lab/cut.mjs
  var epsilon = 1e-8;
  var area = (a) => a.w * a.h;
  var fits = (w, h, shelf) => w <= shelf.w + epsilon && h <= shelf.h + epsilon;
  function orientations(part, mode) {
    const horizontal = [part.w, part.h];
    if (part.rotate === false || part.w === part.h || mode === "horizontal") return [horizontal];
    const vertical = [part.h, part.w];
    return mode === "vertical" ? [vertical] : [horizontal, vertical];
  }
  function compareTuple(a, b) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
  }
  function pack(parts, blank, mode, policy) {
    const sheets = [];
    for (const part of parts) {
      let best;
      const directions = orientations(part, mode);
      for (let i2 = 0; i2 <= sheets.length; i2++) {
        const shelves = i2 === sheets.length ? [blank] : sheets[i2].free;
        for (let j2 = 0; j2 < shelves.length; j2++) {
          const f2 = shelves[j2];
          for (const [w2, h2] of directions) {
            if (!fits(w2, h2, f2)) continue;
            const score = [
              i2 === sheets.length ? 1 : 0,
              policy === 0 ? area(f2) - w2 * h2 : Math.min(f2.w - w2, f2.h - h2),
              Math.max(f2.w - w2, f2.h - h2),
              i2,
              j2
            ];
            if (!best || compareTuple(score, best.score) < 0) best = { i: i2, j: j2, f: f2, w: w2, h: h2, score };
          }
        }
      }
      const { i, j, f, w, h } = best;
      if (i === sheets.length) sheets.push({ parts: [], free: [blank], area: 0 });
      const sheet = sheets[i];
      sheet.parts.push({ id: part.id, x: f.x, y: f.y, w, h });
      sheet.area += w * h;
      sheet.free.splice(j, 1);
      const split = policy === 0 ? f.w - w > f.h - h : f.w - w <= f.h - h;
      const rest = [
        { x: f.x + w, y: f.y, w: f.w - w, h: split ? f.h : h },
        { x: f.x, y: f.y + h, w: split ? w : f.w, h: f.h - h }
      ];
      sheet.free.push(...rest.filter((a) => a.w > epsilon && a.h > epsilon));
    }
    return sheets.sort((a, b) => b.area - a.area);
  }
  function compareCuts(parts, W, H) {
    if (![W, H].every((n) => Number.isFinite(n) && n > 0) || !Array.isArray(parts) || parts.length > 1e4) {
      throw Error("Недопустимый формат листа или число деталей");
    }
    const blank = { x: 0, y: 0, w: W, h: H };
    const ids = /* @__PURE__ */ new Set();
    for (const p of parts) {
      if (!p || typeof p.id !== "string" || ids.has(p.id) || ![p.w, p.h].every((n) => Number.isFinite(n) && n > 0)) {
        throw Error("Некорректная деталь раскроя");
      }
      ids.add(p.id);
      if (!orientations(p, "mixed").some(([w, h]) => fits(w, h, blank))) {
        throw Error("Деталь не помещается на лист: " + p.id);
      }
    }
    if (!parts.length) return { sheets: [], modes: {} };
    const modes = ["mixed", "horizontal", "vertical"].filter((mode) => parts.every((p) => orientations(p, mode).some(([w, h]) => fits(w, h, blank))));
    const sorts = [
      (a, b) => area(b) - area(a),
      (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h),
      (a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h),
      (a, b) => b.w - a.w,
      (a, b) => b.h - a.h,
      (a, b) => b.w + b.h - (a.w + a.h) || area(a) - area(b)
    ];
    let best;
    let bestScore;
    const perMode = {};
    for (const sort of sorts) {
      const ordered = [...parts].sort(sort);
      for (const mode of modes) {
        for (const policy of [0, 1]) {
          const sheets = pack(ordered, blank, mode, policy);
          const last = sheets.at(-1);
          const largest = last.free.reduce((max, f) => Math.max(max, area(f)), 0);
          const score = [
            sheets.length,
            Math.round(last.area * 1e4),
            -Math.round(largest * 1e4),
            sheets.reduce((fragments, sheet) => fragments + sheet.free.length, 0)
          ];
          if (!perMode[mode] || compareTuple(score, perMode[mode].score) < 0) {
            perMode[mode] = { score, sheets: sheets.length, largest: Math.round(largest) };
          }
          if (!best || compareTuple(score, bestScore) < 0) {
            best = sheets;
            bestScore = score;
          }
        }
      }
    }
    const result = best.map(({ parts: parts2, free }) => ({ parts: parts2, free }));
    validateCut(parts, result, W, H);
    return { sheets: result, modes: Object.fromEntries(Object.entries(perMode).map(([name, { sheets, largest }]) => [name, { sheets, largest }])) };
  }
  function validateCut(parts, sheets, W, H) {
    const expected = new Map(parts.map((p) => [p.id, p]));
    const seen = /* @__PURE__ */ new Set();
    for (const sheet of sheets) {
      for (const [i, a] of sheet.parts.entries()) {
        const p = expected.get(a.id);
        if (!p || seen.has(a.id) || ![a.x, a.y, a.w, a.h].every(Number.isFinite) || a.x < 0 || a.y < 0 || !fits(a.x + a.w, a.y + a.h, { w: W, h: H }) || !orientations(p, "mixed").some(([w, h]) => w === a.w && h === a.h)) {
          throw Error("Некорректное размещение детали");
        }
        seen.add(a.id);
        for (let j = 0; j < i; j++) {
          const b = sheet.parts[j];
          if (a.x < b.x + b.w - epsilon && b.x < a.x + a.w - epsilon && a.y < b.y + b.h - epsilon && b.y < a.y + a.h - epsilon) throw Error("Детали пересекаются");
        }
      }
    }
    if (seen.size !== parts.length) throw Error("На карте отсутствуют детали");
    return true;
  }

  // chat-lab/money.mjs
  var lineCents = (quantity, price) => {
    const scaled = Number(quantity) * Number(price) * 100;
    const amount = Math.round(scaled + Math.min(1e-7, Number.EPSILON * scaled * 2));
    if (!Number.isSafeInteger(amount) || amount < 0) throw Error("Недопустимая сумма строки");
    return amount;
  };
  var quoteRowAmount = (row) => (lineCents(row[2], row[3]) / 100).toFixed(2);

  // chat-lab/order-options.mjs
  var standardNorms = Object.freeze({ foam: 5, glue: 5, tape: 7, profile: 3e3, allowance: 50, length: 0, depth: 0 });
  function sheetFormat(format) {
    if (format && typeof format === "object" && Number.isFinite(format.width) && format.width > 0 && Number.isFinite(format.length) && format.length > 0 && typeof format.material === "string" && format.material.trim()) return format;
    if (["1500", "2000"].includes(format)) return { width: Number(format), length: 3e3, material: "Сэндвич " + format + "×3000" };
    throw Error("Укажите размеры листа и материал");
  }

  // chat-lab/pdf-download.mjs
  function pdfBytes(images) {
    const chunks = [];
    let pos = 0;
    const offsets = [0];
    const enc = new TextEncoder();
    const put = (x) => {
      const a = typeof x === "string" ? enc.encode(x) : x;
      chunks.push(a);
      pos += a.length;
    };
    const obj = (n, body) => {
      offsets[n] = pos;
      put(n + " 0 obj\n");
      body();
      put("\nendobj\n");
    };
    put("%PDF-1.4\n");
    obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
    obj(2, () => put("<< /Type /Pages /Count " + images.length + " /Kids [" + images.map((_, i) => 3 + i * 3 + " 0 R").join(" ") + "] >>"));
    images.forEach((a, i) => {
      const n = 3 + i * 3;
      obj(n, () => put("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 " + (n + 1) + " 0 R >> >> /Contents " + (n + 2) + " 0 R >>"));
      obj(n + 1, () => {
        put("<< /Type /XObject /Subtype /Image /Width " + a.width + " /Height " + a.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + a.bytes.length + " >>\nstream\n");
        put(a.bytes);
        put("\nendstream");
      });
      const stream = "q 595 0 0 842 0 0 cm /Im0 Do Q";
      obj(n + 2, () => put("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"));
    });
    const start = pos;
    put("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
    for (const x of offsets.slice(1)) put(String(x).padStart(10, "0") + " 00000 n \n");
    put("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
    return new Blob(chunks, { type: "application/pdf" });
  }
  var titles = ["Коммерческое предложение", "Карта раскроя", "Внутренний расчёт", "Заявка поставщику", "Справочник", "Отчёт о выполненных работах"];
  function renderDocumentPages(s, i) {
    if (!titles[i]) throw Error("Unknown document");
    const images = [];
    let canvas, ctx, y;
    function flush() {
      if (!canvas) return;
      const data = atob(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]);
      images.push({ width: canvas.width, height: canvas.height, bytes: Uint8Array.from(data, (c) => c.charCodeAt(0)) });
    }
    function page() {
      flush();
      canvas = document.createElement("canvas");
      canvas.width = 1190;
      canvas.height = 1684;
      ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 1190, 1684);
      ctx.fillStyle = "#111";
      ctx.font = "bold 34px Arial";
      ctx.fillText(titles[i], 60, 75);
      ctx.font = "24px Arial";
      ctx.fillText(s.quote.project + " · версия " + s.quote.version, 60, 120, 1070);
      y = 170;
    }
    function line(t) {
      for (const paragraph of String(t).split("\n")) {
        let rest = paragraph;
        do {
          if (y > 1590) page();
          let n = rest.length;
          while (n > 1 && ctx.measureText(rest.slice(0, n)).width > 1070) n--;
          ctx.fillText(rest.slice(0, n), 60, y);
          y += 36;
          rest = rest.slice(n);
        } while (rest.length);
      }
    }
    function quoteTable() {
      const widths = [435, 100, 150, 185, 200];
      const header = ["Наименование", "Ед.", "Количество", "Цена, ₽", "Сумма, ₽"];
      const cellLines = (value, limit) => {
        const chunks = [];
        let remaining = String(value).trim();
        while (remaining.length) {
          let end = Math.min(remaining.length, 100);
          while (end > 1 && ctx.measureText(remaining.slice(0, end)).width > limit) end--;
          const space = remaining.lastIndexOf(" ", end);
          if (end < remaining.length && space > 0) end = space;
          chunks.push(remaining.slice(0, end));
          remaining = remaining.slice(end).trimStart();
        }
        return chunks;
      };
      function row(cells, heading = false) {
        ctx.font = heading ? "bold 22px Arial" : "22px Arial";
        const split = cells.map((v, j) => cellLines(v, widths[j] - 20));
        const lines = Math.max(1, ...split.map((a) => a.length));
        for (let first = 0; first < lines; ) {
          const available = Math.floor((1595 - y - 18) / 30);
          if (available < 1) {
            page();
            row(header, true);
            ctx.font = "22px Arial";
            continue;
          }
          const count = Math.min(lines - first, available);
          const height = 18 + count * 30;
          if (heading) {
            ctx.fillStyle = "#eceff2";
            ctx.fillRect(60, y, 1070, height);
          }
          ctx.fillStyle = "#111";
          ctx.strokeStyle = "#a9b0b7";
          let x = 60;
          for (const [j, width] of widths.entries()) {
            ctx.strokeRect(x, y, width, height);
            ctx.textAlign = j >= 2 ? "right" : "left";
            for (let k = 0; k < count; k++) {
              const t = split[j][first + k];
              if (t !== void 0) ctx.fillText(t, j >= 2 ? x + width - 10 : x + 10, y + 30 + k * 30);
            }
            x += width;
          }
          ctx.textAlign = "left";
          y += height;
          first += count;
        }
      }
      row(header, true);
      for (const a of s.quote.rows) row([...a, quoteRowAmount(a)]);
      y += 38;
      ctx.font = "bold 28px Arial";
      if (s.quote.discount) line("Скидка: " + s.quote.discount.toFixed(2) + " ₽");
      line("Итого: " + s.quote.total.toFixed(2) + " ₽");
      ctx.font = "24px Arial";
      if (s.quote.vat) line("Включая НДС " + s.quote.vat + "%");
      const paid = s.quote.pricingVolumeV1;
      const { openings, metres } = paid ?? s.quote.measurementVolume ?? {};
      const hasOpenings = Number.isSafeInteger(openings) && openings > 0;
      const hasMetres = Number.isFinite(metres) && metres > 0;
      const fmt = (n) => n.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      if (paid) {
        if (hasOpenings) line("Окон в КП: " + openings);
        if (hasMetres) line("Оплачиваемый объём: " + fmt(metres) + " п.м.");
      } else if (hasOpenings && hasMetres) {
        line("Окон: " + openings + " · Объём: " + fmt(metres) + " п.м.");
      }
      if (hasMetres && (paid || hasOpenings)) line("Цена за п.м.: " + fmt(s.quote.total / metres) + " ₽");
      if (hasOpenings && (paid || hasMetres)) line("Средняя цена за окно: " + fmt(s.quote.total / openings) + " ₽");
    }
    page();
    const rows = (a) => a.forEach((r) => line(r.join(" | ")));
    if (i === 0) {
      quoteTable();
      for (const [key, label] of [
        ["customerPaymentTermsV1", "Условия оплаты"],
        ["customerWorkTimelineV1", "Сроки выполнения"],
        ["customerWarrantyTermsV1", "Гарантийные условия"]
      ]) {
        const value = s.quote[key];
        const byProject = (s.quote.customerConditionsByProjectV1 ?? []).filter((s2) => s2.conditions[key]);
        if (!value && !byProject.length) continue;
        if (y + 72 > 1590) page();
        if (value) {
          line(label + ":");
          line(value);
        }
        if (byProject.length) {
          line(label + " по подпроектам:");
          for (const { name, conditions } of byProject) line(name + " — " + conditions[key]);
        }
      }
      if (s.customerGeometry?.length) {
        page();
        ctx.font = "bold 28px Arial";
        line("Приложение · размеры и эскизы");
        for (const { label, count, dimensions: dimensions2, outline } of s.customerGeometry) {
          if (y + 220 > 1590) page();
          ctx.font = "bold 24px Arial";
          line(label + " · " + count + " шт.");
          ctx.font = "24px Arial";
          for (const size of dimensions2) line(size);
          if (!outline) continue;
          const bounds = outline.reduce(([l2, t2, r2, b2], [x, z]) => [Math.min(l2, x), Math.min(t2, z), Math.max(r2, x), Math.max(b2, z)], [Infinity, Infinity, -Infinity, -Infinity]);
          const [l, t, r, b] = bounds, w = r - l, h = b - t;
          if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
          if (y + 170 > 1590) page();
          line("Эскиз · условный масштаб");
          const scale = Math.min(300 / w, 100 / h), top = y;
          ctx.strokeStyle = "#334155";
          ctx.lineWidth = 2;
          ctx.beginPath();
          outline.forEach(([x, z], j) => ctx[j === 0 ? "moveTo" : "lineTo"](65 + (x - l) * scale, top + (z - t) * scale));
          ctx.closePath();
          ctx.stroke();
          y += h * scale + 24;
        }
      }
    }
    if (i === 1) {
      const { length, width } = sheetFormat(s.format);
      for (const [j, sheet] of s.sheets.entries()) {
        const scale = Math.min(1050 / length, 650 / width);
        if (y + width * scale > 1500) page();
        line("Лист " + (j + 1) + " — " + length + "×" + width);
        ctx.strokeRect(60, y, length * scale, width * scale);
        for (const a of sheet.parts) {
          ctx.fillStyle = "#ddd";
          ctx.fillRect(60 + a.x * scale, y + a.y * scale, a.w * scale, a.h * scale);
          ctx.strokeRect(60 + a.x * scale, y + a.y * scale, a.w * scale, a.h * scale);
          ctx.fillStyle = "#111";
          ctx.font = "16px Arial";
          ctx.fillText(a.id + " " + a.w + "×" + a.h, 64 + a.x * scale, y + a.y * scale + 20, Math.max(1, a.w * scale - 8));
        }
        ctx.font = "24px Arial";
        y += width * scale + 45;
      }
      rows([["Деталь", "Длина, мм", "Ширина, мм"], ...s.parts.map((a) => [a.id, a.w, a.h])]);
      rows(s.bars.map((a, j) => [j + 1, a.parts.map((x) => x.id + ":" + x.length).join(", "), a.remaining]));
    }
    if (i === 2) {
      rows([["Затраты", "Количество", "Ед.", "Цена", "Сумма"], ...s.costs.map((a) => [a[2], a[4], a[5], a[6], (lineCents(a[4], a[6]) / 100).toFixed(2)])]);
      for (const [key, label] of [["revenue", "Выручка"], ["cost", "Расходы плана"], ["fee", "Комиссия"], ["vat", "НДС"], ["profit", "Прогноз прибыли"]]) line(label + ": " + s.finance[key].toFixed(2) + " ₽");
    }
    if (i === 3) {
      if (s.supplier) line("Поставщик — " + s.supplier);
      rows([["Материал", "Количество", "Ед."], ...s.costs.filter((a) => a[3] === "Материалы").map((a) => [a[2], a[4], a[5]])]);
    }
    if (i === 4) rows([["Название", "Ед.", "Закупка / ставка", "Продажа", "Тип"], ...s.catalog]);
    if (i === 5) {
      line("На " + s.asOf + " · по согласованному КП");
      rows([
        ["Позиция", "Ед.", "Согласовано", "Выполнено", "Осталось", "Цена, ₽", "Выполнено, ₽"],
        ...s.lines.map((a) => [a.name, a.unit, a.quantity, a.performed, a.remaining, a.price.toFixed(2), (a.amount / 100).toFixed(2)])
      ]);
      for (const [k, v] of [
        ["Стоимость заказа", s.total],
        ["Выполнено", s.completed],
        ["Осталось выполнить", s.total - s.completed],
        ["Получено оплат", s.received],
        ["Остаток оплаты по заказу", s.receivable],
        ["Выполнено за вычетом оплат", s.performedDue]
      ])
        line(k + " — " + (v / 100).toFixed(2) + " ₽");
    }
    flush();
    return images;
  }

  // chat-lab/measurements.mjs
  function dimensions(row) {
    const [height, width, left, count, right = left, top = left] = row.map(Number);
    return { height, width, left, right, top, count };
  }
  function measuredOrder(rows) {
    const parts = [];
    let count = 0;
    let length = 0;
    let area2 = 0;
    for (const row of rows) {
      const { height, width, left, right, top, count: quantity } = dimensions(row);
      if (![height, width, left, right, top].every((n) => Number.isFinite(n) && n > 0) || !Number.isSafeInteger(quantity) || quantity <= 0 || count + quantity > 3333) {
        throw Error("Проверьте размеры и количество окон, максимум 3333 окна");
      }
      length += (2 * height + width) * quantity;
      area2 += (height * (left + right) + width * top) * quantity;
      for (let i = 0; i < quantity; i++) {
        count++;
        parts.push(
          { id: count + "-Л", w: height, h: left },
          { id: count + "-П", w: height, h: right },
          { id: count + "-В", w: width, h: top }
        );
      }
    }
    if (!count) throw Error("Добавьте замеры");
    return { parts, count, meters: length / 1e3, area: area2 / 1e6 };
  }

  // chat-lab/measurement-import.mjs
  function parseInput(raw) {
    const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    if (text.startsWith("{")) return JSON.parse(text);
    const number = "([0-9]+(?:[.,][0-9]+)?)";
    const single = new RegExp("^" + number + "\\s*[×xх]\\s*" + number + "\\s*[×xх]\\s*" + number + "(?:\\s*[×xх]\\s*" + number + ")?$", "i");
    const windows = text.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
      const numbers = line.trim().match(single);
      if (!numbers) throw Error("Укажите строку В×Ш×Г×количество в мм или вставьте подтверждённый JSON");
      const [height, width, depth, count = 1] = numbers.slice(1).map((n) => n === void 0 ? void 0 : Number(n.replace(",", ".")));
      return { height, width, depth, count };
    });
    return { schemaVersion: 1, units: "mm", windows };
  }
  function previewMeasurements(raw) {
    if (typeof raw !== "string" || raw.length > 2e6) throw Error("Недопустимый размер файла");
    const x = parseInput(raw);
    if (x?.schemaVersion !== 1 || x.units !== "mm" || !Array.isArray(x.windows) || !x.windows.length) {
      throw Error("Ожидается JSON замеров версии 1, единицы mm");
    }
    const rows = x.windows.map((a) => {
      const specific = a?.leftDepth !== void 0 || a?.rightDepth !== void 0 || a?.topDepth !== void 0;
      const values = specific ? [a.height, a.width, a.leftDepth, a.count, a.rightDepth, a.topDepth] : [a?.height, a?.width, a?.depth, a?.count];
      if (!values.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0) || !Number.isSafeInteger(a.count)) {
        throw Error("Некорректные размеры или количество");
      }
      return values.map(String);
    });
    const { count, meters, area: area2 } = measuredOrder(rows);
    return { rows, count, meters, area: area2 };
  }
  return __toCommonJS(order_planning_shared_exports);
})();
