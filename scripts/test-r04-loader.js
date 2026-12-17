// TEST only. Migrate the original demonstrator, never infer examples by title.
(fixture => {
 window.addEventListener('load', () => {
  const host = document.querySelector('#orders-screen .ot-list-heading');
  const panel = document.createElement('section');
  panel.className = 'ot-sample-order';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'ot-test-add-r04';
  button.className = 'az-btn';
  button.textContent = 'Учебный расчёт R04';
  const status = document.createElement('div');
  status.setAttribute('role','status');
  panel.append(button,status);
  const training = {...structuredClone(fixture),testFixtureR04V1:true};
  const backupKey=KEY+'-before-single-demo-31524';
  function installSingleExample(){
   if(storageRecovery!==null)return;
   const raw=window.otStorage.getItem(KEY);
   if(raw!==expectedPrimary||window.otStorage.getItem(backupKey)!==null)return;
   const fresh=raw===null&&backupRaw===null;
   if(!fresh&&(!raw||!otSameData(JSON.parse(raw),database)||database.devProjectsV1!==true))return;
   const removed=new Set();
   let remaining=database.journal;
   // Match whole factory groups (including generated IDs). Never erase a
   // partial tree, an edited example, or anything referenced outside it.
   function removeGroup(group,rows=[]){
    const ids=new Set(group.map(o=>String(o.id)));
    const owned=database.orders.filter(o=>ids.has(String(o.id)));
    const journal=database.journal.filter(t=>ids.has(String(t.orderId)));
    if(!otSameData(owned,group)||!otSameData(journal,rows))return;
    const refs=new Set([...ids,...rows.map(t=>String(t.id))]);
    const linked=(value,key='')=>value&&typeof value==='object'
     ?Object.entries(value).some(([k,v])=>linked(v,Array.isArray(value)?key:k))
     :value!=null&&(ids.has(String(value))||(/(?:Id|Ids|Ref|Of|Source)$/i.test(key)&&refs.has(String(value))));
    const {orders,journal:all,...metadata}=database;
    if(linked(metadata)||orders.some(o=>!owned.includes(o)&&linked(o))||all.some(t=>!journal.includes(t)&&linked(t)))return;
    for(const o of owned)removed.add(o);
    remaining=remaining.filter(t=>!journal.includes(t));
   }
   for(const prefix of ['','dev-test-v1-']){
    const [house,...hospital]=sampleOrders.map(o=>({...o,id:prefix+o.id,parent:o.parent===null?null:prefix+o.parent}));
    removeGroup(hospital);
    removeGroup([house],prefix?[]:defaults.map(t=>({...t,orderId:'cottage'})));
   }
   const gallery=database.orders.find(o=>o.id==='ot-gallery-23'&&o.testGalleryV1===true);
   if(gallery?.windowTypes?.length===4&&gallery.openingKitV1?.items?.length===23){
    const windowTypes=[],windowAllocations=[],items=[];
    otReleaseOrders3129.data[0].w.forEach(([height,width,depth,planned],i)=>{
     const id=gallery.windowTypes[i].id;
     windowTypes.push({id,number:i+1,name:'Окно '+(i+1),planned,revision:1,geometry:{height,width,depth,mode:'simple',geometry:'rectangle',parts:window.OtMeasurementModel.simpleParts(width,height,depth)}});
     windowAllocations.push({projectId:gallery.id,typeId:id,quantity:planned});
     for(let copy=1;copy<=planned;copy++)items.push({id:gallery.openingKitV1.items[items.length].id,no:items.length+1,choice:{},rowId:id,copy});
    });
    removeGroup([{id:'ot-gallery-23',name:'Эскизы · 23 окна',parent:null,status:'Замеры',testGalleryV1:true,windowTypes,windowAllocations,openingKitV1:{items}}]);
   }
   if(!removed.size)return;
   const orders=database.orders.filter(o=>!removed.has(o));
   if(!orders.some(o=>String(o.id)===fixture.id||o.name===fixture.name)&&
     !JSON.stringify(database).includes('"'+fixture.id+'"'))orders.push(training);
   if(!orders.length)return;
   const next={...database,orders,journal:remaining,devProjectsV1:true};
   next.schemaVersion=Math.max(database.schemaVersion||1,otRequiredDatabaseSchema(next));
   const json=JSON.stringify(next);
   if(window.otJournalIntegrity(next).length||!validDatabase(next)||!window.otValidUpdateDatabase(json)||!supportedSchema(next))throw Error('Проверьте учебную базу.');
   if(window.otStorage.getItem(KEY)!==raw||window.otStorage.getItem(backupKey)!==null)return;
   const writes=fresh?[]:[[window.otStorage,backupKey,raw]];
   otWriteStorage([...writes,[window.otStorage,KEY,json]],true);
   expectedPrimary=json;database=next;
   renderOrders();
  }
  try{installSingleExample();}catch(e){status.textContent='Учебная база не обновлена. '+e.message;}
  if(database.orders.some(o=>o.id===fixture.id&&o.testFixtureR04V1===true&&!o.archived)&&!status.textContent)return;
  host.append(panel);
  button.onclick=()=>openSample(fixture,'testFixtureR04V1');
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
