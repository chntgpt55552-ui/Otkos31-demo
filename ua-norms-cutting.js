(function (root) {
'use strict';
if (typeof module === 'object' && module.exports) require('./order-planning.js');

const normKeys = ['length', 'depth', 'foam', 'glue', 'tape', 'profile', 'allowance'];
const finite = n => typeof n === 'number' && Number.isFinite(n);

function currentPlan(order, spec) {
 return !!spec && order.calculationV1?.measurements === JSON.stringify(spec);
}

function normsFor(order, spec, inheritedNorms, cutAllowance) {
 const ownTerms = order.calculationV1?.terms || order.importedTermsV1;
 const config = root.OtOrderPlanning.terms(ownTerms || {norms:inheritedNorms});
 const norms = {};
 for (const key of normKeys) {
  const value = config.norms[key];
  const positive = ['foam', 'glue', 'tape', 'profile'].includes(key);
  if (!finite(value) || value < 0 || (positive && !value)) return undefined;
  norms[key] = value;
 }
 const source = ownTerms?.norms ? 'order' : !ownTerms && inheritedNorms ? 'parent' : 'defaults';
 const result = {source, ...norms};
 const windows = [];
 for (const [i, row] of (spec?.rows || order.windowTypes || []).entries()) {
  const local = root.OtOrderPlanning.windowCutPlanning(row?.cutPlanningV1);
  if (local) windows.push({row:i+1, ...local});
 }
 if (windows.length) result.windows = windows;
 // The stock-cut screen has a separately inheritable panel allowance.
 const allowance = currentPlan(order, spec) ? norms : cutAllowance;
 if (allowance && [allowance.length, allowance.depth].every(n => finite(n) && n >= 0)) {
  result.stockCutAllowance = {length:allowance.length, depth:allowance.depth};
 }
 return result;
}

// Same eligibility and format choice as the planning screen's committedPlan.
// A deleted format or an out-of-date measurement cannot supply current prices or a layout.
function resolvePlan(order, spec) {
 if (!spec?.rows?.length || !spec.parts?.length) return undefined;
 const saved = order.calculationV1;
 const imported = order.importedTermsV1;
 if (saved ? !currentPlan(order, spec) : !imported) return undefined;
 try {
  const plan = root.OtOrderPlanning.compare(spec, saved ? saved.terms : imported);
  const variant = saved ? plan.variants[saved.chosen] :
   plan.variants.find(v => v.sheets && v.format.width === imported.format);
  return variant?.sheets?.length ? {...variant, profileBars:plan.bars} : undefined;
 } catch {
  // The core can reject invalid quantities or parts that do not fit. No usable plan exists.
  return undefined;
 }
}

function rectangle(r, bounds) {
 if (!r || ![r.x, r.y, r.w, r.h].every(finite) || r.x < 0 || r.y < 0 || r.w <= 0 || r.h <= 0) {
  throw Error('Некорректная геометрия карты раскроя');
 }
 if (r.x + r.w > bounds.width + 1e-8 || r.y + r.h > bounds.height + 1e-8) {
  throw Error('Участок выходит за границы листа или остатка');
 }
 return {x:r.x, y:r.y, width:r.w, height:r.h};
}

function freeRegions(free, sheet) {
 return free.map(region => {
  const safe = rectangle(region, sheet);
  if (typeof region.usable === 'boolean') safe.usable = region.usable;
  // Actual remnants can be nonrectangular. Cells are local to the bounding box.
  if (Array.isArray(region.cells)) safe.cells = region.cells.map(cell => rectangle(cell, safe));
  return safe;
 });
}

function sameOrder(id, selectedId) {
 return id != null && selectedId != null && String(id) === String(selectedId);
}

const knownMaterial = value => value === 'white' || value === 'laminated';
const ordinal = value => Number.isSafeInteger(value) && value > 0;
function partKey(part) {
 if (typeof part.partId !== 'string' && !Number.isSafeInteger(part.partId)) return;
 return JSON.stringify([part.partId, part.segment ?? null]);
}

function confirmedPartRows(spec) {
 const rows = new Map();
 for (const [i, part] of (spec?.parts || []).entries()) {
  const key = partKey(part);
  if (key !== undefined) rows.set(key, rows.has(key) ? null : i+1);
 }
 return rows;
}

function layout(sheets, includePart, includeFree, describePart) {
 const result = [];
 let piece = 0;
 for (const sheet of sheets) {
  const parts = sheet.parts.filter(includePart);
  if (!parts.length) continue;
  if (![sheet.width, sheet.height].every(n => finite(n) && n > 0)) throw Error('Некорректный формат листа');
  const safe = {width:sheet.width, height:sheet.height, source:sheet.remnantKey ? 'remnant' : 'new',
   parts:parts.map(p => {
    const rect = {...rectangle(p, sheet), piece:++piece};
    if (knownMaterial(p.finish)) rect.finish = p.finish;
    describePart(p, rect);
    return rect;
   })};
  if (knownMaterial(sheet.material)) safe.material = sheet.material;
  if (includeFree && Array.isArray(sheet.free)) safe.free = freeRegions(sheet.free, sheet);
  result.push(safe);
 }
 return result;
}

function cuttingFor(order, spec, settings, cuts = [], variant) {
 const result = {};
 if ([settings?.width, settings?.height].every(n => finite(n) && n > 0)) {
  result.width = settings.width;
  result.height = settings.height;
 }
 const confirmed = [];
 const measuredRows = confirmedPartRows(spec);
 if (!Array.isArray(cuts)) return {...result, status:'invalid-confirmed-layout'};
 for (const cut of cuts) {
  const owner = sameOrder(cut?.orderId, order.id);
  const participants = Array.isArray(cut?.participantIds) ? cut.participantIds : [];
  if (!owner && !participants.some(id => sameOrder(id, order.id))) continue;
  const sheets = cut.result?.sheets;
  if (!Array.isArray(sheets) || !sheets.length || sheets.some(s => !Array.isArray(s?.parts))) {
   return {...result, status:'invalid-confirmed-layout'};
  }
  const shared = !owner || participants.some(id => !sameOrder(id, order.id)) ||
   sheets.some(s => s.parts.some(p => p?.orderId != null && !sameOrder(p.orderId, order.id)));
  try {
   const selected = layout(sheets, p => !shared || sameOrder(p?.orderId, order.id), !shared, (p, rect) => {
    if (typeof p.rotated === 'boolean') rect.rotated = p.rotated;
    const row = measuredRows.get(partKey(p));
    if (row) rect.partRow = row;
    if (ordinal(p.copy)) rect.copy = p.copy;
   });
   if (selected.length) confirmed.push({scope:shared ? 'order-parts' : 'order', sheets:selected});
  } catch {
   return {...result, status:'invalid-confirmed-layout'};
  }
 }
 if (confirmed.length) return {...result, status:'confirmed', layouts:confirmed};
 const plan = arguments.length < 5 ? resolvePlan(order, spec) : variant;
 if (plan) {
  const norms = root.OtOrderPlanning.terms(order.calculationV1?.terms || order.importedTermsV1).norms;
  const sheets = layout(plan.sheets, () => true, true, (p, rect) => {
   // The core generates these indices from the measured part and its copy.
   const match = typeof p.id === 'string' && /^(\d+)-(\d+)$/.exec(p.id);
   if (!match) return;
   const row = Number(match[1]), copy = Number(match[2]), part = spec?.parts?.[row-1];
   if (!part || !ordinal(copy) || copy > part.count) return;
   rect.partRow = row;
   rect.copy = copy;
   const dim = root.OtOrderPlanning.panelDimensions(part, part.planningNorms || norms);
   if (rect.width === dim.length && rect.height === dim.depth) rect.rotated = false;
   else if (rect.width === dim.depth && rect.height === dim.length) rect.rotated = true;
  });
  const resultPlan={width:sheets[0].width,height:sheets[0].height,status:'planned',layouts:[{scope:'order', sheets}]};
  if(Array.isArray(plan.profileBars))resultPlan.profileBars=plan.profileBars.map(bar=>({
   remaining:bar.remaining,
   parts:bar.parts.map(({id,length})=>{
    const [partRow,copy]=id.split('-').map(Number);
    return {partRow,copy,length};
   })
  }));
  return resultPlan;
 }
 if (spec || order.calculationV1 || order.importedTermsV1) {
  result.status = spec && order.calculationV1 && !currentPlan(order, spec) ? 'measurements-changed' : 'layout-unavailable';
 }
 return Object.keys(result).length ? result : undefined;
}

const api = Object.freeze({normsFor, resolvePlan, cuttingFor});
if (typeof module === 'object' && module.exports) module.exports = api;
else root.OtUANormsCutting = api;
})(globalThis);
