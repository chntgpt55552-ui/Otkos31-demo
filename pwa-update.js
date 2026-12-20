(() => {
 'use strict';
 const sw=navigator.serviceWorker;
 const preview = document.documentElement.hasAttribute('data-phone-preview');
 const backupKey = 'otkos31-update-backup-v1';
 const primary = 'otkos31_orders_alzex_one_journal_v1';
 const owns = k => /^(?:otkos31|otAssistant|otRemnants|ot_|ot-)/i.test(k) && k !== backupKey;
 const storageKeys = storage => Object.keys(storage).filter(owns);
 const button = document.getElementById('ot-update-button');
 const restore = document.getElementById('ot-update-restore');
 const label = document.querySelector('#ot-release-label span');
 label.textContent = preview ? 'TEST • isolated preview' : 'v' + window.otVersion;
 if (preview) { button.hidden = restore.hidden = true; return; }
 // Identify the document served by the active cache, not the package on the network.
 const buildBadge = document.getElementById('ot-test-build');
 const testSha = buildBadge?.dataset.sourceSha;
 if (/^[0-9a-f]{40}$/.test(testSha ?? '')) {
  buildBadge.textContent = testSha.slice(0,7);
  buildBadge.title = 'Исходный коммит ТЕСТ ' + testSha;
  buildBadge.setAttribute('aria-label', 'Коммит тестовой сборки ' + testSha.slice(0,7));
  buildBadge.onclick = () => alert('Исходный коммит тестовой сборки\n' + testSha);
  buildBadge.hidden = false;
 }

 // A waiting worker can also activate naturally when the last tab closes.
 // The next page must describe the snapshot it actually has, including legacy copies.
 function describe(raw) {
  const data=JSON.parse(raw);
  if(![1,2].includes(data?.format)||!Array.isArray(data.entries))throw Error('Некорректная копия');
  const date=new Date(data.createdAt);
  const stamp=data.createdAt&&Number.isFinite(date.getTime())?date.toLocaleString('ru-RU'):'дата неизвестна';
  const version=typeof data.version==='string'?data.version.replace(/^127-preview/,''):'версия неизвестна';
  const sha=/^[a-f0-9]{40}$/.test(data.sourceSha||'')?' · '+data.sourceSha.slice(0,7):'';
  const db=new Map(data.entries).get(primary);
  const count=db?JSON.parse(db)?.journal?.length:null;
  return version+sha+' · '+stamp+(Number.isInteger(count)?' · записей в журнале '+count:'');
 }
 function refreshRestore() {
  try {
   const raw=localStorage.getItem(backupKey);
   restore.hidden=raw===null;
   if(raw!==null)restore.textContent='Восстановить копию · '+describe(raw)+'. Проверьте дату копии';
  }catch{restore.hidden=true;}
 }
 function snapshot(reason='confirmed') {
  const storage = window.localStorage;
  const entries = storageKeys(storage).map(k => [k, storage.getItem(k)]);
  const raw = JSON.stringify({format:2, version:window.otVersion, sourceSha:testSha, reason, createdAt:new Date().toISOString(), entries});
  storage.setItem(backupKey, raw);
  if (storage.getItem(backupKey) !== raw) throw Error('Не удалось проверить резервную копию');
  refreshRestore();
 }

 function recover() {
  const storage = window.localStorage;
  const data = JSON.parse(storage.getItem(backupKey));
  if (![1,2].includes(data?.format) || !Array.isArray(data.entries)) throw Error('Некорректная копия');
  const entries = new Map();
  for (const pair of data.entries) {
   if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(v => typeof v === 'string')) throw Error('Повреждённая запись');
   const [key,value] = pair;
   // Old snapshots also included standalone-preview and unrelated ot-prefixed keys.
   if (data.format === 1 && !owns(key) && /^(ot|preview:ot)/i.test(key) && key !== backupKey) continue;
   if (!owns(key) || entries.has(key)) throw Error('Некорректный ключ копии');
   if (key === primary && !window.otValidUpdateDatabase(value)) throw Error('Некорректная база в копии');
   entries.set(key,value);
  }
  if (!entries.has(primary) && storage.getItem(primary) !== null) throw Error('В копии отсутствует основная база; восстановление отменено');
  if (data.format === 2) {
   for (const key of storageKeys(storage)) if (!entries.has(key)) entries.set(key,null);
  }
  otWriteStorage(Array.from(entries, ([key,value]) => [storage,key,value]),true);
 }
 function restoreSnapshot(){
  // Format 2 also removes owned keys absent from the backup. Protect the
  // complete set, including directories and recovery copies, while queued.
  const raw=localStorage.getItem(backupKey),before=localStorage.getItem(primary);
  const entries=new Map(storageKeys(localStorage).map(k=>[k,localStorage.getItem(k)]));
  return {raw,before,entries};
 }
 function checkRestore({raw,before,entries}){
  if(localStorage.getItem(backupKey)!==raw||localStorage.getItem(primary)!==before)
   throw Error('Копия или журнал изменились в другой вкладке. Проверьте данные заново.');
  window.otCheckRestoreBase?.(before);
  const keys=storageKeys(localStorage);
  if(keys.length!==entries.size||keys.some(k=>!entries.has(k)||entries.get(k)!==localStorage.getItem(k)))
   throw Error('Данные изменились во время восстановления. Проверьте их и откройте копию заново.');
 }
 window.otRestoreUpdateBackup = (expected,deferReload=false) => {
  try {
   const snapshot=expected??restoreSnapshot();
   checkRestore(snapshot);
   const details=describe(snapshot.raw);
   if(!confirm('Восстановить копию '+details+'?\nЭто может быть копия от более раннего обновления. Последующие изменения будут заменены.'))return false;
   checkRestore(snapshot);
   recover();if(!deferReload)location.reload();return true;
  }catch(error){refreshRestore();alert(error.message);return false;}
 };
 restore.onclick=async()=>{
  if(restore.disabled)return;
  restore.disabled=true;
  try{
   // Anchor the restore to the click, before a queued return can commit.
   const expected=restoreSnapshot();
   const apply=()=>window.otRestoreUpdateBackup(expected,true);
   const saved=window.otWithJournalLock
    ?await window.otWithJournalLock(apply,()=>checkRestore(expected)):apply();
   if(saved)location.reload();
  }catch(error){alert(error.message);}
  finally{restore.disabled=false;}
 };
 refreshRestore();
 window.addEventListener('storage',e=>{if(e.key===backupKey||e.key===null)refreshRestore();});

 if (!sw || !window.isSecureContext) { button.disabled = true; return; }
 let changed = false;
 let controller = sw.controller;
 let requested = null;
 let registration = null;
 let observedRegistration = null;
 window.addEventListener('pagehide',()=>{
  // Read the latest durable journal, not this tab's in-memory copy. Never
  // displace a usable snapshot with a missing or damaged primary record.
  if(!sw.controller||changed||requested||!observedRegistration?.waiting)return;
  try{
   const raw=localStorage.getItem(primary);
   if(raw&&window.otValidUpdateDatabase(raw))snapshot('waiting');
  }catch{ /* Keep the previous dated snapshot if storage is unavailable. */ }
 });
 let retryTimer;
 let autoRetried = false;
 const watched = new WeakSet();
 const readyLabel = () => { button.textContent = 'Обновить'; button.title = 'Доступна новая версия'; };
 const currentLabel = () => { button.textContent = '↻'; button.title = 'Проверить обновления'; };
 function failed() {
  // A failed first install can remove its registration. Never reuse that
  // handle or a rejected register() promise on the next tap.
  registration = null;
  if (changed) return;
  button.textContent = 'Повторить';
  button.title = sw.controller ? 'Обновление не загружено. Повторить' : 'Офлайн-режим не готов. Повторить загрузку';
  if (!sw.controller && navigator.onLine && !autoRetried) {
   autoRetried = true;
   retryTimer = setTimeout(resume,1500);
  }
 }
 sw.addEventListener('controllerchange', () => {
  if (!controller && sw.controller) {
   clearTimeout(retryTimer);
   currentLabel();
  }
  if (controller && sw.controller !== controller) {
   changed = true;
   if (requested === sw.controller) location.reload();
   else readyLabel();
  }
  controller = sw.controller;
 });
 function watch(reg) {
  const worker = reg.installing;
  if (worker && !watched.has(worker)) {
   watched.add(worker);
   worker.addEventListener('statechange', function installing() {
    if (worker.state === 'installing') return;
    worker.removeEventListener('statechange',installing);
    if (worker.state === 'installed' && sw.controller) readyLabel();
    if (worker.state === 'redundant' && !reg.waiting && (!reg.installing || reg.installing===worker)) failed();
   });
  }
  if (reg.waiting) readyLabel();
 }
 function register() {
  if (registration) return registration;
  clearTimeout(retryTimer);
  registration = sw.register('./sw.js',{updateViaCache:'none'}).then(reg => {
   observedRegistration=reg;
   if (!watched.has(reg)) {
    watched.add(reg);
    reg.addEventListener('updatefound', () => watch(reg));
   }
   watch(reg);
   return reg;
  });
  registration.catch(failed);
  return registration;
 }
 function resume() {
  if (!registration && navigator.onLine) register();
 }
 register();
 window.addEventListener('online',resume);
 document.addEventListener('visibilitychange', () => {
  if (document.hidden || !navigator.onLine) return;
  if (!registration) resume();
  else registration.then(reg => !reg.installing && reg.update()).catch(() => {});
 });

 function until(worker, event, check) {
  return new Promise((resolve,reject) => {
   const cleanup = () => { clearTimeout(timer); worker.removeEventListener(event,onChange); };
   function onChange() {
    if (check()) { cleanup(); resolve(); }
    else if (worker.state === 'redundant') { cleanup(); reject(Error('Установка отменена')); }
   }
   const timer = setTimeout(() => { cleanup(); reject(Error('Время ожидания обновления истекло')); },30000);
   worker.addEventListener(event,onChange);
   onChange();
  });
 }
 function queryDataSchema(worker) {
  return new Promise(resolve => {
   if (!worker) { resolve(1); return; }
   const channel = new MessageChannel();
   const finish = value => {
    clearTimeout(timer);
    channel.port1.close();
    resolve(Number.isSafeInteger(value) && value >= 1 ? value : 1);
   };
   const timer = setTimeout(() => finish(1),1500);
   channel.port1.onmessage = ({data}) => finish(data?.schema);
   try { worker.postMessage('OT_QUERY_DATA_SCHEMA',[channel.port2]); }
   catch (_) { finish(1); }
  });
 }
 button.onclick = async () => {
  button.disabled = true;
  try {
   const reg = await register();
   if (!changed && !reg.waiting) {
    if (!navigator.onLine) throw Error('Нет подключения к интернету');
    if (!reg.installing && reg.active) await reg.update();
    const worker = reg.installing;
    if (worker) await until(worker,'statechange',() => ['installed','activating','activated'].includes(worker.state));
    if (!reg.active && !reg.waiting) throw Error('Установка не завершена. Повторите загрузку.');
   }
   // The very first installation claims the open page without a version
   // switch. It needs neither a backup nor an activation confirmation.
   if (!sw.controller && !changed) await until(sw,'controllerchange',()=>!!sw.controller);
   const waiting = reg.waiting;
   if (!waiting && !changed) { currentLabel(); alert('Установлена актуальная версия'); return; }
   let targetSchema = 1;
   const requiredSchema = () => Math.max(
    window.otUpdateDataSchema(localStorage.getItem(primary)),
    window.otUpdateDataSchema(localStorage.getItem(primary+'-previous-good'))
   );
   const incompatible = () => Error('Сборка несовместима со схемой журнала. Оставьте текущую версию и установите совместимую сборку.');
   const verifyTarget = async () => {
    if (requiredSchema() <= targetSchema) return;
    targetSchema = await queryDataSchema(waiting || sw.controller);
    if (requiredSchema() > targetSchema) throw incompatible();
   };
   await verifyTarget();
   if (!confirm('Сохраните открытые изменения. Применить обновление?')) return;
   await verifyTarget();
   if (requiredSchema() > targetSchema) throw incompatible();
   snapshot();
   if (changed && !waiting) { location.reload(); return; }
   requested = waiting;
   waiting.postMessage('ACTIVATE_UPDATE');
   await until(sw,'controllerchange',() => sw.controller === waiting);
  } catch (error) { alert('Обновление: ' + error.message); }
  finally { requested = null; button.disabled = false; }
 };
})();
