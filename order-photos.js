(function (root) {
 'use strict';

 // Attachments only. Orders, measurements and the financial journal remain in
 // their existing storage. Keep this database name stable across PWA releases.
 const FORMAT = 'otkos31-order-photos';
 const DB_NAME = root.document?.documentElement?.hasAttribute('data-phone-preview')
  ? 'otkos31-order-photos-preview-hospital-v1' : 'otkos31-order-photos-v1';
 const STAGES = Object.freeze({measurement:'Замер',before:'До монтажа',after:'После монтажа'});
 const LIMITS = Object.freeze({sourceBytes:25*1024*1024,imageBytes:1536*1024,edge:2048,pixels:64000000,totalBytes:64*1024*1024,items:500,archiveBytes:92*1024*1024,batch:10});
 const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
 const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
 const text = (v,max=200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
 const error = (message,code='INVALID') => Object.assign(new Error(message),{code});

 function target(value) {
  if (!record(value) || !text(value.orderId) || (value.typeId != null && !text(value.typeId,500))) throw error('Не выбрана сохранённая связь фото с заказом или типом окна.');
  return {orderId:value.orderId,typeId:value.typeId == null ? null : value.typeId};
 }
 function targetKey(value) {
  const t=target(value);
  return JSON.stringify([t.orderId,t.typeId]);
 }
 function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value+'T12:00:00Z')) || new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value) throw error('Укажите корректную дату фото.');
  return value;
 }
 function fields(value) {
  if (!record(value) || !own(STAGES,value.stage)) throw error('Выберите этап фото.');
  if (typeof value.caption !== 'string' || value.caption.length>1000) throw error('Описание фото должно быть не длиннее 1000 символов.');
  return {target:target(value.target),stage:value.stage,caption:value.caption.trim(),takenOn:date(value.takenOn)};
 }
 function metadata(value) {
  const base=fields(value);
  if (!text(value.id) || !['createdAt','modifiedAt'].every(k=>typeof value[k]==='string' && /^\d{4}-\d\d-\d\dT/.test(value[k]) && Number.isFinite(Date.parse(value[k])))) throw error('Повреждены идентификатор или дата записи фото.');
  if (value.mime!=='image/jpeg' || !Number.isSafeInteger(value.bytes) || value.bytes<4 || value.bytes>LIMITS.imageBytes || !/^[a-f0-9]{64}$/.test(value.sha256 ?? '')) throw error('Повреждены размер, формат или контрольная сумма фото.');
  if (!['width','height'].every(k=>Number.isSafeInteger(value[k]) && value[k]>0 && value[k]<=LIMITS.edge)) throw error('Некорректные размеры фото.');
  return {...base,id:value.id,createdAt:value.createdAt,modifiedAt:value.modifiedAt,mime:value.mime,bytes:value.bytes,width:value.width,height:value.height,sha256:value.sha256};
 }
 function publicError(value) {
  if (value?.name==='QuotaExceededError' || value?.code==='QUOTA') return 'Недостаточно места для фото. Сохраните фотоархив и освободите место. Уже сохранённые фото и база заказов не изменены.';
  if (value?.name==='SecurityError' || value?.name==='InvalidStateError') return 'Браузер запретил хранилище фото. Откройте приложение в обычном режиме и проверьте доступное место.';
  return value?.message || 'Не удалось сохранить фото. Уже сохранённые данные не изменены.';
 }
 async function digest(buffer) {
  if (!root.crypto?.subtle) throw error('Для проверки фото нужен защищённый адрес приложения (HTTPS).');
  return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function base64(bytes) {
  let value='';
  for(let i=0;i<bytes.length;i+=16384)value+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return root.btoa(value);
 }
 function unbase64(value) {
  if (typeof value!=='string' || value.length>Math.ceil(LIMITS.imageBytes/3)*4 || value.length%4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw error('Повреждён файл в фотоархиве.');
  let raw;
  try { raw=root.atob(value); } catch { throw error('Повреждён файл в фотоархиве.'); }
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if (base64(bytes)!==value) throw error('Некорректная кодировка фото.');
  return bytes;
 }
 async function validateImage(item) {
  const data=metadata(item);
  if (!(item.blob instanceof root.Blob) || item.blob.size!==data.bytes || item.blob.type!==data.mime) throw error('Файл фото не соответствует записи.');
  const bytes=new Uint8Array(await item.blob.arrayBuffer());
  if (bytes[0]!==255 || bytes[1]!==216 || bytes.at(-2)!==255 || bytes.at(-1)!==217 || await digest(bytes)!==data.sha256) throw error('Контрольная сумма фото не совпадает. Восстановление отменено.');
  if (root.createImageBitmap) {
   let image;
   try {
    image=await root.createImageBitmap(item.blob);
    if(image.width!==data.width || image.height!==data.height)throw error('Размеры файла фото не совпадают с фотоархивом.');
   } catch(e) { throw e?.code==='INVALID'?e:error('Фото в архиве повреждено и не открывается.'); }
   finally { image?.close(); }
  }
  return {...data,targetKey:targetKey(data.target),blob:item.blob};
 }
 async function prepareArchive(payload) {
  if (!record(payload) || payload.format!==FORMAT || payload.version!==1 || !Array.isArray(payload.items) || payload.items.length>LIMITS.items) throw error('Это не поддерживаемый фотоархив ОТКОС31.');
  const ids=new Set(),prepared=[];
  let size=0;
  for (const item of payload.items) {
   const data=metadata(item);
   if (ids.has(data.id)) throw error('Повторяющийся идентификатор фото в архиве.');
   ids.add(data.id);size+=data.bytes;
   if (size>LIMITS.totalBytes) throw error('Фотоархив превышает лимит хранилища.', 'QUOTA');
   const bytes=unbase64(item.data);
   prepared.push(await validateImage({...data,blob:new root.Blob([bytes],{type:data.mime})}));
  }
  return prepared;
 }
 function same(left,right) { return JSON.stringify(metadata(left))===JSON.stringify(metadata(right)); }
 function changed() {
  if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('ot-photos-changed'));
 }

 class PhotoStore {
  constructor(options={}) {
   this.idb=options.indexedDB ?? root.indexedDB;
   this.name=options.name ?? DB_NAME;
   this.maxBytes=options.maxBytes ?? LIMITS.totalBytes;
   this.maxItems=options.maxItems ?? LIMITS.items;
   this.opening=null;
  }
  async open() {
   if (!this.idb) throw error('Хранилище фото недоступно в этом браузере. Фото не сохранены.');
   if (this.opening) return this.opening;
   this.opening=new Promise((resolve,reject)=>{
    let failed=false;
    const request=this.idb.open(this.name,1);
    request.onupgradeneeded=()=>{
     const db=request.result;
     if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos',{keyPath:'id'}).createIndex('target','targetKey',{unique:false});
    };
    request.onblocked=()=>{failed=true;reject(error('Закройте другую вкладку приложения и повторите открытие фото.'));};
    request.onerror=()=>{failed=true;reject(request.error);};
    request.onsuccess=()=>{
     const db=request.result;
     if(failed){db.close();return;}
     db.onversionchange=()=>{db.close();this.opening=null;};
     resolve(db);
    };
   });
   try { return await this.opening; } catch(e) { this.opening=null;throw e; }
  }
  async close() {
   if(this.opening)(await this.opening).close();
   this.opening=null;
  }
  async list(targets) {
   const db=await this.open();
   const keys=targets==null?null:new Set(targets.map(targetKey));
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readonly'),request=tx.objectStore('photos').getAll();
    tx.onerror=()=>reject(tx.error || request.error);
    tx.onabort=()=>reject(tx.error || error('Чтение фото прервано.'));
    tx.oncomplete=()=>resolve(request.result.filter(row=>!keys || keys.has(row.targetKey)).sort((a,b)=>b.takenOn.localeCompare(a.takenOn)||b.createdAt.localeCompare(a.createdAt)));
   });
  }
  async add(items) {
   if(!Array.isArray(items) || !items.length || items.length>LIMITS.batch)throw error('За один раз можно добавить от 1 до '+LIMITS.batch+' фото.');
   const rows=[];
   for(const item of items)rows.push(await validateImage(item));
   return this.merge(rows,false);
  }
  async merge(rows,restoring,trackInsertions=false) {
   const db=await this.open(),inserted=[];
   const result=await new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),request=store.getAll();
    let failure=null,added=0,skipped=0;
    tx.onerror=()=>reject(failure || tx.error || request.error);
    tx.onabort=()=>reject(failure || tx.error || error('Запись фото отменена. Данные не изменены.'));
    tx.oncomplete=()=>resolve({added,skipped,...(trackInsertions?{inserted}:{})});
    request.onsuccess=()=>{
     try {
      const byId=new Map(request.result.map(row=>[row.id,row]));
      const duplicate=new Set(request.result.map(row=>JSON.stringify([row.targetKey,row.stage,row.sha256])));
      let total=request.result.reduce((sum,row)=>sum+row.bytes,0);
      for (const row of rows) {
       const current=byId.get(row.id),key=JSON.stringify([row.targetKey,row.stage,row.sha256]);
       if(current){
        if(!same(current,row))throw error('Фото '+row.id+' уже существует с другими данными. Архив не применён; текущие фото сохранены.','CONFLICT');
        skipped++;continue;
       }
       // Repeat taps in the picker do not duplicate an identical stage photo.
       // Restoration preserves archived identities and never silently rebinds them.
       if(!restoring && duplicate.has(key)){skipped++;continue;}
       total+=row.bytes;
       if(byId.size+1>this.maxItems || total>this.maxBytes)throw error('Лимит локальных фото: '+this.maxItems+' шт., '+Math.floor(this.maxBytes/1024/1024)+' МБ. Сохраните фотоархив и освободите место.','QUOTA');
       store.add(row);byId.set(row.id,row);duplicate.add(key);added++;
       if(trackInsertions)inserted.push(row);
      }
     } catch(e) { failure=e;tx.abort(); }
    };
   });
   if(result.added&&!trackInsertions)changed();
   return result;
  }
  async undoBackupInsertions(rows) {
   if(!rows.length)return;
   const db=await this.open();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos');
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error || error('Не удалось отменить добавление фото.'));
    for(const row of rows){
     const request=store.get(row.id);
     request.onsuccess=()=>{
      // Do not remove a record changed by another tab while the backup was applied.
      if(request.result&&same(request.result,row))store.delete(row.id);
     };
    }
   });
  }
  async prepareCombinedRestore(payload) {
   const rows=await prepareArchive(payload);
   return {count:rows.length,apply:async writeOrders=>{
    // Commit attachment bytes before referring to them in the orders store.
    // Before confirmation no write takes place. No pre-existing photo is removed.
    const {added,skipped,inserted}=await this.merge(rows,true,true);
    let ordersChanged;
    try{ordersChanged=await writeOrders();}
    catch(cause){
     try{await this.undoBackupInsertions(inserted);}
     catch{throw error('Заказы не восстановлены. Не удалось отменить добавление новых фото. Повторите восстановление из того же файла.');}
     throw cause;
    }
    if(added)changed();
    return {added,skipped,ordersChanged};
   }};
  }
  async update(id,changes) {
   const patch=fields(changes),db=await this.open();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite'),store=tx.objectStore('photos'),request=store.get(id);
    let failure;
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(failure || tx.error || request.error);
    tx.onabort=()=>reject(failure || tx.error || error('Изменение фото отменено.'));
    request.onsuccess=()=>{
     if(!request.result){failure=error('Фото уже удалено. Обновите список.');tx.abort();return;}
     store.put({...request.result,...patch,targetKey:targetKey(patch.target),modifiedAt:new Date().toISOString()});
    };
   });
   changed();
  }
  async remove(id) {
   const db=await this.open();
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite');
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error || error('Удаление фото отменено.'));
    tx.objectStore('photos').delete(id);
   });
   changed();
  }
  async archive() {
   const items=[];
   for(const item of await this.list()){
    const row=await validateImage(item);
    items.push({...metadata(row),data:base64(new Uint8Array(await row.blob.arrayBuffer()))});
   }
   return {format:FORMAT,version:1,exportedAt:new Date().toISOString(),items};
  }
  async restore(payload) {
   // Decode and verify the whole archive before starting the write transaction.
   return this.merge(await prepareArchive(payload),true);
  }
 }

 async function compress(file,options) {
  if(!(file instanceof root.Blob) || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw error('Выберите фото JPEG, PNG или WebP. Этот формат изображения не поддерживается.');
  if(file.size<4 || file.size>LIMITS.sourceBytes)throw error('Исходное фото должно быть не больше 25 МБ.');
  const data=fields(options);
  let bitmap;
  try { bitmap=await root.createImageBitmap(file,{imageOrientation:'from-image'}); }
  catch { throw error('Не удалось прочитать изображение. Выберите другое фото.'); }
  try {
   if(!bitmap.width || !bitmap.height || bitmap.width*bitmap.height>LIMITS.pixels)throw error('Слишком большое разрешение фото (более 64 Мп).');
   let scale=Math.min(1,LIMITS.edge/Math.max(bitmap.width,bitmap.height));
   const canvas=root.document.createElement('canvas'),ctx=canvas.getContext('2d');
   if(!ctx)throw error('Браузер не поддерживает обработку фото.');
   let blob;
   for(let attempt=0;attempt<5;attempt++){
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',Math.max(.55,.84-attempt*.07)));
    if(blob && blob.size<=LIMITS.imageBytes)break;
    scale*=.8;
   }
   if(!blob || blob.size>LIMITS.imageBytes)throw error('Не удалось сжать фото до безопасного размера.');
   const stamp=new Date().toISOString();
   return {...data,id:root.crypto.randomUUID(),createdAt:stamp,modifiedAt:stamp,mime:blob.type,bytes:blob.size,width:canvas.width,height:canvas.height,sha256:await digest(await blob.arrayBuffer()),blob};
  } finally { bitmap.close(); }
 }

 let defaultStore;
 const store = () => defaultStore ??=new PhotoStore();
 function styles() {
  if(root.document.getElementById('ot-photo-style'))return;
  const el=root.document.createElement('style');el.id='ot-photo-style';
  el.textContent='.ot-photos{color:inherit;min-width:0}.ot-photos p{overflow-wrap:anywhere}.ot-photos label{display:block;color:#bbb;font-size:13px;margin:6px 0}.ot-photos input,.ot-photos select,.ot-photos textarea,.ot-photos button{box-sizing:border-box;max-width:100%;min-height:44px;background:#202020;color:#eee;border:1px solid #444;border-radius:7px;padding:9px;font:inherit}.ot-photos input,.ot-photos select,.ot-photos textarea{display:block;width:100%;margin-top:4px}.ot-photos textarea{resize:vertical;min-height:58px}.ot-photos button{cursor:pointer;margin:4px 4px 4px 0}.ot-photos button:disabled{opacity:.5}.ot-photo-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px}.ot-photo-wide{grid-column:1/-1}.ot-photo-list{display:grid;gap:12px;margin:12px 0}.ot-photo-item{border-top:1px solid #444;padding-top:10px;min-width:0}.ot-photo-image{display:block;width:100%;padding:0!important;overflow:hidden}.ot-photo-image img{display:block;max-width:100%;width:100%;height:160px;object-fit:contain;background:#111}.ot-photo-image[aria-expanded=true] img{height:auto;max-height:80vh}.ot-photo-item p{margin:6px 0}.ot-photo-item summary,.ot-photo-archive>summary{cursor:pointer;min-height:44px;display:flex;align-items:center}.ot-photo-confirm{border:1px solid #b76767;padding:10px;border-radius:8px}.ot-photo-note{font-size:12px;color:#bbb;line-height:1.45}.ot-photo-status{min-height:1.4em;font-size:13px}.ot-photo-archive{border-top:1px solid #444;margin-top:12px}.ot-photos [hidden]{display:none!important}@media(max-width:360px){.ot-photo-fields{grid-template-columns:minmax(0,1fr)}}';
  root.document.head.append(el);
 }
 function el(tag,text,parent) {
  const node=root.document.createElement(tag);if(text!=null)node.textContent=text;if(parent)parent.append(node);return node;
 }
 function button(text,parent,fn) { const b=el('button',text,parent);b.type='button';b.onclick=fn;return b; }
 function controls(parent,targets,values) {
  const grid=el('div','',parent);grid.className='ot-photo-fields';
  const targetLabel=el('label','К чему относится фото',grid),binding=el('select','',targetLabel);targetLabel.className='ot-photo-wide';binding.dataset.photoTarget='';
  for(const item of targets){const option=el('option',item.label,binding);option.value=targetKey(item);}
  binding.value=targetKey(values.target);
  const stage=el('select','',el('label','Этап фото',grid));stage.dataset.photoStage='';
  for(const [key,label] of Object.entries(STAGES)){const option=el('option',label,stage);option.value=key;}stage.value=values.stage;
  const takenOn=el('input',null,el('label','Дата фото',grid));takenOn.type='date';takenOn.value=values.takenOn;takenOn.dataset.photoDate='';
  const description=el('label','Описание фото',grid);description.className='ot-photo-wide';
  const caption=el('textarea','',description);caption.maxLength=1000;caption.value=values.caption;caption.dataset.photoCaption='';
  return {read:()=>fields({target:targets.find(item=>targetKey(item)===binding.value),stage:stage.value,takenOn:takenOn.value,caption:caption.value})};
 }
 function download(payload) {
  const blob=new root.Blob([JSON.stringify(payload)],{type:'application/json'}),url=root.URL.createObjectURL(blob),a=el('a',null,root.document.body);
  a.href=url;a.download='OTKOS31_photos_'+new Date().toISOString().slice(0,10)+'.json';a.click();a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),10000);
 }
 function archiveControls(host,storage) {
  const panel=el('details','',host);panel.className='ot-photo-archive';panel.dataset.photoArchive='';el('summary','Резервная копия фото',panel);
  const note=el('p','Фотоархив содержит все фото этого устройства и их связи. Заказы и финансовый журнал сохраняются отдельно кнопкой «Скачать копию». Для переноса нужны оба файла, если копии сохранены раздельно. Одним файлом можно сохранить заказы и фотографии через «Скачать копию с фото». Восстановление фото добавляет записи; существующие фото не удаляются.',panel);note.className='ot-photo-note';
  const status=el('p','',panel);status.className='ot-photo-status';status.setAttribute('role','status');
  let busy=false,pending=null,destroyed=false;
  const run=async fn=>{if(busy)return;busy=true;exportButton.disabled=importButton.disabled=apply.disabled=cancel.disabled=true;try{await fn();}catch(e){if(!destroyed)status.textContent=publicError(e);}finally{busy=false;if(!destroyed){exportButton.disabled=importButton.disabled=cancel.disabled=false;apply.disabled=false;}}};
  const exportButton=button('Скачать все фото',panel,()=>run(async()=>{status.textContent='Подготовка фотоархива…';const payload=await storage.archive();if(destroyed)return;download(payload);status.textContent='Фотоархив подготовлен: '+payload.items.length+' фото. Сохраните также копию заказов.';}));
  const importButton=button('Восстановить фотоархив',panel,()=>input.click());
  const input=el('input',null,panel);input.type='file';input.accept='application/json,.json';input.hidden=true;input.dataset.photoRestore='';
  const confirm=el('div','',panel);confirm.className='ot-photo-confirm';confirm.hidden=true;
  const preview=el('p','',confirm);
  const apply=button('Добавить фото из архива',confirm,()=>run(async()=>{
   if(!pending)return;
   const result=await storage.restore(pending);pending=null;confirm.hidden=true;
   status.textContent='Восстановлено фото: '+result.added+'. Уже существовали: '+result.skipped+'. Связи сохранены; база заказов не изменялась.';
  }));
  const cancel=button('Отмена',confirm,()=>{pending=null;confirm.hidden=true;status.textContent='Восстановление отменено.';});
  input.onchange=()=>{
   const file=input.files?.[0];input.value='';pending=null;confirm.hidden=true;if(!file)return;
   run(async()=>{
    if(file.size>LIMITS.archiveBytes)throw error('Фотоархив слишком большой (лимит 92 МБ).');
    status.textContent='Проверка фотоархива…';let parsed;
    try { parsed=JSON.parse(await file.text()); } catch { throw error('Файл фотоархива не является корректным JSON.'); }
    const items=await prepareArchive(parsed);if(destroyed)return;
    pending=parsed;preview.textContent='Добавить '+items.length+' фото со связями к заказам и типам окон? Уже существующие записи сохраняются; конфликт остановит всё восстановление.';confirm.hidden=false;status.textContent='Фотоархив проверен. Подтвердите добавление.';
   });
  };
  return {destroy(){destroyed=true;pending=null;panel.remove();}};
 }
 function mountBackup(host,options={}) {
  styles();const panel=el('section','',host);panel.className='ot-photos';
  const control=archiveControls(panel,options.store ?? store());
  return {destroy(){control.destroy();panel.remove();}};
 }
 function mount(host,options={}) {
  if(!host?.append)throw error('Не найден раздел фото.');
  styles();
  const targets=[],seen=new Set();
  for(const item of options.targets ?? []){
   const value=target(item),key=targetKey(value);
   if(!seen.has(key)){targets.push({...value,label:text(item.label,500)?item.label:(value.typeId?'Тип окна':'Заказ')});seen.add(key);}
  }
  if(!targets.length)throw error('Сначала сохраните заказ, затем добавляйте фото.');
  const defaultTarget=options.defaultTarget && seen.has(targetKey(options.defaultTarget))?target(options.defaultTarget):target(targets[0]);
  const storage=options.store ?? store(),panel=el('section','',host);panel.className='ot-photos';panel.dataset.orderPhotos='';
  const note=el('p','Фото сохраняются на этом устройстве и доступны без сети. Для переноса сохраните отдельный фотоархив или общую копию с фото в настройках.',panel);note.className='ot-photo-note';
  const form=el('details','',panel);form.open=true;el('summary','Добавить фото',form);
  const formControls=controls(form,targets,{target:defaultTarget,stage:'measurement',caption:'',takenOn:new Date().toLocaleDateString('sv-SE')});
  let busy=false,destroyed=false,serial=0;const urls=new Set();
  const status=el('p','Загрузка фото…',panel);status.className='ot-photo-status';status.dataset.photoStatus='';status.setAttribute('role','status');
  const actions=el('div','',form);
  const camera=el('input',null,actions);camera.type='file';camera.accept='image/jpeg,image/png,image/webp';camera.setAttribute('capture','environment');camera.hidden=true;camera.dataset.photoCamera='';
  const gallery=el('input',null,actions);gallery.type='file';gallery.accept=camera.accept;gallery.multiple=true;gallery.hidden=true;gallery.dataset.photoGallery='';
  const cameraButton=button('Снять фото',actions,()=>camera.click()),galleryButton=button('Из галереи',actions,()=>gallery.click());
  const list=el('div','',panel);list.className='ot-photo-list';list.dataset.photoList='';
  const archive=archiveControls(panel,storage);
  const release=()=>{for(const url of urls)root.URL.revokeObjectURL(url);urls.clear();};
  const run=async fn=>{if(busy)return;busy=true;cameraButton.disabled=galleryButton.disabled=true;try{await fn();}catch(e){if(!destroyed)status.textContent=publicError(e);}finally{busy=false;if(!destroyed)cameraButton.disabled=galleryButton.disabled=false;}};
  const refresh=async()=>{
   const ticket=++serial;
   try {
    const rows=await storage.list(targets);if(destroyed || ticket!==serial)return;
    release();list.replaceChildren();
    if(!rows.length)el('p','Фото пока нет. Добавьте замер, состояние до монтажа или результат после.',list);
    for(const row of rows){
     const section=el('article','',list);section.className='ot-photo-item';section.dataset.photoId=row.id;
     const label=targets.find(t=>targetKey(t)===row.targetKey)?.label ?? 'Сохранённая связь';
     el('p',STAGES[row.stage]+' · '+row.takenOn+' · '+label,section);
     const picture=button('',section,()=>{const expanded=picture.getAttribute('aria-expanded')!=='true';picture.setAttribute('aria-expanded',String(expanded));picture.setAttribute('aria-label',(expanded?'Уменьшить':'Увеличить')+' фото: '+(row.caption||STAGES[row.stage]));});picture.className='ot-photo-image';picture.setAttribute('aria-expanded','false');picture.setAttribute('aria-label','Увеличить фото: '+(row.caption||STAGES[row.stage]));
     const img=el('img',null,picture),url=root.URL.createObjectURL(row.blob);urls.add(url);img.src=url;img.alt=row.caption||STAGES[row.stage];img.loading='lazy';
     if(row.caption)el('p',row.caption,section);
     const details=el('details','',section);el('summary','Описание и действия',details);
     const editor=controls(details,targets,row);
     button('Сохранить описание',details,()=>run(async()=>{await storage.update(row.id,editor.read());status.textContent='Описание фото сохранено.';await refresh();}));
     const deletion=el('div','',details);deletion.className='ot-photo-confirm';deletion.hidden=true;
     el('p','Удалить это фото с устройства? Для восстановления потребуется ранее сохранённый фотоархив.',deletion);
     button('Подтвердить удаление',deletion,()=>run(async()=>{await storage.remove(row.id);status.textContent='Фото удалено. Заказ и журнал не изменялись.';await refresh();}));
     button('Отмена',deletion,()=>{deletion.hidden=true;});
     button('Удалить фото',details,()=>{deletion.hidden=false;});
    }
    if(status.textContent==='Загрузка фото…')status.textContent='Фото: '+rows.length+'.';
   }catch(e){if(!destroyed && ticket===serial)status.textContent=publicError(e);}
  };
  const picked=input=>{
   const files=Array.from(input.files??[]);input.value='';if(!files.length)return;
   run(async()=>{
    if(files.length>LIMITS.batch)throw error('Добавляйте не больше '+LIMITS.batch+' фото за один раз.');
    const values=formControls.read(),rows=[];
    for(const [i,file] of files.entries()){status.textContent='Подготовка фото '+(i+1)+' из '+files.length+'…';rows.push(await compress(file,values));}
    const result=await storage.add(rows);if(destroyed)return;
    status.textContent='Добавлено фото: '+result.added+(result.skipped?'. Повторные файлы пропущены: '+result.skipped:'')+'.';await refresh();
   });
  };
  camera.onchange=()=>picked(camera);gallery.onchange=()=>picked(gallery);
  const visible=()=>{if(!root.document.hidden)refresh();};
  root.addEventListener('ot-photos-changed',refresh);root.document.addEventListener('visibilitychange',visible);
  refresh();
  return {refresh,destroy(){destroyed=true;serial++;release();archive.destroy();root.removeEventListener('ot-photos-changed',refresh);root.document.removeEventListener('visibilitychange',visible);panel.remove();}};
 }

 const api={PhotoStore,compress,prepareArchive,targetKey,metadata,fields,publicError,mount,mountBackup,STAGES,LIMITS};
 root.otOrderPhotos=api;
 if(typeof module!=='undefined' && module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
