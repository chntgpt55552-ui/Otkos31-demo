/* Privacy projection of the selected project's effective measurement rows (millimetres). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OtUAMeasurements = factory();
})(globalThis, function () {
  'use strict';

  const shapes = new Set(['rectangle', 'triangle', 'house', 'arch', 'halfarch', 'square', 'custom']);
  const modes = new Set(['simple', 'advanced', 'custom']);
  const sides = new Set(['Левая', 'Правая', 'Верхняя', 'Нижняя', 'Верхняя наклонная левая',
    'Верхняя наклонная правая', 'Верхняя левая', 'Верхняя правая', 'Арка', 'Полуарка']);
  const sillMaterials = new Set(['Danke', 'Möller', 'Crystalit', 'Эконом']);

  function numbers(source, keys) {
    const out = {};
    for (const key of keys) {
      if (Number.isFinite(source?.[key])) out[key] = source[key];
    }
    return out;
  }

  function point(value) {
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) return {x: value.x, y: value.y};
  }

  function edge(value, isNode) {
    if (!value || typeof value !== 'object') return;
    const out = isNode
      ? numbers(value, ['x', 'y', 'depth', 'rise'])
      : numbers(value, ['length', 'depth', 'rise', 'radius', 'angle']);
    if (!Object.keys(out).length) return;
    if (typeof value.enabled === 'boolean') out.enabled = value.enabled;
    if (!isNode) {
      if (sides.has(value.side)) out.side = value.side;
      if (['straight', 'triangle', 'house', 'arch', 'halfarch'].includes(value.geometry)) out.geometry = value.geometry;
      if (['in', 'out'].includes(value.direction)) out.direction = value.direction;
      for (const key of ['from', 'to']) {
        const xy = point(value[key]);
        if (xy) out[key] = xy;
      }
    }
    if (Array.isArray(value.pieces) && value.pieces.length) {
      out.pieces = value.pieces.map(p => numbers(p, ['length', 'depth']));
    }
    return out;
  }

  function windowGeometry(row) {
    const out = numbers(row, ['width', 'height', 'depth', 'drawingWidth', 'drawingHeight']);
    for (const key of ['parts', 'nodes']) {
      if (!Array.isArray(row?.[key])) continue;
      const items = row[key].map(item => edge(item, key === 'nodes'));
      if (items.some(Boolean)) out[key] = items.map(item => item ?? null);
    }
    if (!Object.keys(out).length) return;
    if (Number.isSafeInteger(row.count) && row.count > 0) out.count = row.count;
    if (shapes.has(row.geometry)) out.geometry = row.geometry;
    if (modes.has(row.mode)) out.mode = row.mode;
    if (['white', 'laminated'].includes(row.cuttingMaterial)) out.cuttingMaterial = row.cuttingMaterial;
    return out;
  }

  function fromOrder(order, rows = order?.windowTypes) {
    const windows = [], sills = [], labels = new Map(), materials = new Map();
    function recordLabel(label, key, rowNumber) {
      if (typeof label !== 'string' || !label.trim()) return;
      const normalized = label.trim();
      if (!labels.has(normalized)) labels.set(normalized, {windowRows: [], sillRows: []});
      labels.get(normalized)[key].push(rowNumber);
    }
    for (const row of Array.isArray(rows) ? rows : []) {
      const geometry = windowGeometry(row);
      // Norm overrides use the 1-based position in effective rows, including incomplete rows.
      windows.push(geometry ?? null);
      if (geometry) recordLabel(row.name, 'windowRows', windows.length);
    }
    for (const row of Array.isArray(order?.importedSillsV1) ? order.importedSillsV1 : []) {
      const sill = numbers(row, ['length', 'depth', 'count']);
      if (!(sill.length > 0 && sill.depth > 0 && Number.isSafeInteger(sill.count) && sill.count > 0)) continue;
      if (sillMaterials.has(row.material)) sill.material = row.material;
      else if (typeof row.material === 'string' && row.material.trim()) {
        if (!materials.has(row.material)) materials.set(row.material, materials.size + 1);
        sill.materialRef = materials.get(row.material);
      }
      recordLabel(row.label, 'sillRows', sills.push(sill));
    }
    const hasWindows = windows.some(Boolean);
    if (!hasWindows && !sills.length) return;
    const result = {};
    if (hasWindows) result.windows = windows;
    if (sills.length) result.sills = sills;
    // The import format stores a combined window/room label. Link exact matches only.
    const groups = [...labels.values()].filter(g => g.windowRows.length + g.sillRows.length > 1);
    if (groups.length) result.labelGroups = groups;
    return result;
  }

  return Object.freeze({fromOrder});
});
