// Injected only by the origin-bound TEST packager, inside the app's database scope.
(fixture => {
 window.addEventListener('load', () => {
  const host = document.querySelector('#orders-screen .ot-list-heading');
  const panel = document.createElement('section');
  panel.className = 'ot-sample-order';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'ot-test-add-r04';
  button.className = 'az-btn';
  button.textContent = 'Пример R04';
  button.setAttribute('aria-label','Учебный расчёт R04');
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  panel.append(button, status);
  host.append(panel);
  button.onclick = () => {
   status.textContent = '';
   try {
    const raw = window.otStorage.getItem(KEY);
    if (storageRecovery !== null || raw !== expectedPrimary) {
     throw Error('База недоступна или изменилась в другой вкладке. Перезагрузите страницу.');
    }
    // Refuse rather than write if an unrelated normalization is pending.
    if (raw !== null && (!otSameData(JSON.parse(raw), database) ||
        database.schemaVersion !== otRequiredDatabaseSchema(database))) {
     throw Error('Сохранённая база требует проверки. Учебный заказ не добавлен.');
    }
    const sameId = o => String(o?.id) === fixture.id;
    const existing = database.orders.find(sameId);
    if (existing?.testFixtureR04V1 === true && !existing.archived) {
     openOrderCard(fixture.id);
     return;
    }
    if (existing || database.orders.some(o => o.name === fixture.name) ||
        (database.projectTrash || []).some(row => sameId(row.order)) ||
        (database.projectActions || []).some(row => String(row.orderId) === fixture.id) ||
        database.journal.some(row => String(row.orderId) === fixture.id)) {
     throw Error('Учебный заказ уже есть, находится в архиве или его идентификатор занят.');
    }
    const order = {...structuredClone(fixture), testFixtureR04V1: true};
    const next = {...database, orders: [...database.orders, order]};
    commitDatabase(next, {preserveJournal: true, preserveRecoverySnapshot: true});
    database = next;
    renderOrders();
    openOrderCard(fixture.id);
   } catch (error) {
    status.textContent = error.message;
   }
  };
 });
})
