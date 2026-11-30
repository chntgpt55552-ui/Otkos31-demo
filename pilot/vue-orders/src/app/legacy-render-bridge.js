// Inserted inside the legacy renderOrders() only in the generated pilot.
 const forced = status !== 'all' || !!query || !!month || execution !== 'all';
 const related = new Map();
 for (const order of database.orders) {
  if (!visible.has(order.id)) continue;
  if (!related.has(order.parent)) related.set(order.parent, []);
  related.get(order.parent).push(order);
 }
 const operations = new Map();
 for (const entry of database.journal) {
  const id = String(entry.orderId);
  if (!operations.has(id)) operations.set(id, []);
  operations.get(id).push(entry);
 }
 const branchModel = (order, depth = 0, seen = new Set()) => {
  if (seen.has(order.id) || depth > 30) return null;
  const children = related.get(order.id) || [];
  const showKids = Object.hasOwn(orderExpansion, order.id)
   ? !!orderExpansion[order.id] : forced && children.length > 0;
  const own = operations.get(String(order.id)) || [];
  const totals = financialSummary(own);
  const progress = totals.accrued > 0
   ? Math.max(0, Math.min(100, Math.round(totals.performed / totals.accrued * 100))) : null;
  const nextSeen = new Set(seen).add(order.id);
  return {
   id: order.id, depth, showKids, name: order.name, status: order.status,
   archived: !!order.archived, operationCount: own.length, progress,
   price: money(totals.accrued), received: money(totals.received),
   // otStatusIcon only supplies one of the source's built-in SVG icons.
   icon: otStatusIcon(order.status).match(/^<svg[^>]*>(.*)<\/svg>$/)?.[1],
   finance: !showKids && orderFinanceExpansion[order.id] ? financePreview(order.id) : null,
   children: showKids ? children.map(child => branchModel(child, depth + 1, nextSeen)).filter(Boolean) : []
  };
 };
 const tree = { branches: [], groups: [] };
 if (view === 'projects') {
  tree.branches = database.orders.filter(order => !order.parent && visible.has(order.id)).map(order => branchModel(order));
 } else {
  const groupName = order => ({
   categories: order.category || 'Без категории',
   counterparties: order.counterparty || 'Без контрагента',
   installers: order.installer || 'Без монтажника',
   date: String(order.date || order.created || '').slice(0, 7) || 'Без даты',
   status: order.status || 'Без статуса'
  })[view] ?? (order.status || 'Без статуса');
  const groups = new Map();
  for (const order of shown) {
   const name = groupName(order);
   if (!groups.has(name)) groups.set(name, []);
   groups.get(name).push(order);
  }
  tree.groups = Array.from(groups, ([name, orders]) => ({ name, rows: orders.map(order => branchModel(order)) }));
  tree.groups.sort((left, right) => left.name.localeCompare(right.name, 'ru'));
 }
 window.otVueOrdersPilot($('orders-tree'), tree);
