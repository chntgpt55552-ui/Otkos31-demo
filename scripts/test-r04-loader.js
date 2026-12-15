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
  const sample=document.createElement('button');
  sample.type='button';sample.id='ot-test-gallery';sample.className='az-btn';
  sample.textContent='23 окна';sample.title='Открыть учебный заказ с 23 окнами';
  panel.append(sample, button, status);
  host.append(panel);
  button.onclick=()=>openSample(fixture,'testFixtureR04V1');
  sample.onclick=()=>openSample({id:'ot-gallery-23',name:'Эскизы · 23 окна',parent:null,status:'Замеры'},'testGalleryV1');
  function openSample(fixture,flag){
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
    if (existing?.[flag] === true && !existing.archived) {
     openOrderCard(fixture.id);
     return;
    }
    if (existing || database.orders.some(o => o.name === fixture.name) ||
        (database.projectTrash || []).some(row => sameId(row.order)) ||
        (database.projectActions || []).some(row => String(row.orderId) === fixture.id) ||
        database.journal.some(row => String(row.orderId) === fixture.id)) {
     throw Error('Учебный заказ уже есть, находится в архиве или его идентификатор занят.');
    }
    const order = {...structuredClone(fixture), [flag]: true};
    let next = {...database, orders: [...database.orders, order]};
    if(flag==='testGalleryV1'){
     // Use the existing synthetic measurement only. No prices or payment entries.
     const rows=otReleaseOrders3129.data[0].w;
     if(rows.length!==4||rows.reduce((n,r)=>n+r[3],0)!==23)throw Error('Проверьте пример из 23 окон.');
     rows.forEach(([height,width,depth,count],i)=>{
      const row={height,width,depth,count,mode:'simple',geometry:'rectangle',
       parts:window.OtMeasurementModel.simpleParts(width,height,depth),
       id:crypto.randomUUID(),name:'Окно '+(i+1)};
      next=addMeasuredWindowType(next,order.id,row);
     });
     next=window.OtOpeningKit.save(next,order.id,window.OtOpeningKit.getDraft(next,order.id));
    }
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
