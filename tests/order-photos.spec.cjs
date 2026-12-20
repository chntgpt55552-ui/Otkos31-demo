const {test,expect,chromium}=require('@playwright/test');
const {createServer}=require('node:http');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join,resolve,extname,sep}=require('node:path');
const {tmpdir}=require('node:os');

const root=join(__dirname,'..');
const key='otkos31_orders_alzex_one_journal_v1';
let server,home;
// Every record and image in this suite is synthetic. No client data is loaded.
const shell=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#151515;color:#eee;font:16px sans-serif;margin:12px}</style></head><body><main id="photos"></main>
<script src="/order-planning.js"></script><script src="/project-window-types.js"></script><script src="/order-photos.js"></script><script>
window.originalOrderDatabase=JSON.stringify({schemaVersion:1,orders:[{id:'root',name:'Учебный объект',parent:null,extra:{retain:42}}],journal:[{id:'test-payment',kind:'payment',orderId:'root',amount:42,paid:true,done:true}],unknownExtension:{retain:true}});
if(localStorage.getItem('${key}')===null)localStorage.setItem('${key}',window.originalOrderDatabase);
window.photoTargets=[{orderId:'root',typeId:null,label:'Учебный объект'},{orderId:'root',typeId:'type-1',label:'Тип окна 1'},{orderId:'section-a',typeId:null,label:'Подпроект А'}];
window.photoStore=new otOrderPhotos.PhotoStore();
window.mountPhotos=()=>{window.photoMount?.destroy();window.photoMount=otOrderPhotos.mount(document.getElementById('photos'),{targets:window.photoTargets,defaultTarget:{orderId:'root',typeId:null},store:window.photoStore});};
window.mountPhotos();</script></body></html>`;

test.beforeAll(async()=>{
 server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/' || path==='/preview/'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
   res.end(path==='/preview/'?shell.replace('<html lang=', '<html data-phone-preview lang='):shell);return;
  }
  if(['/order-photos.js','/project-window-types.js','/order-planning.js'].includes(path)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(readFileSync(join(root,path)));return;}
  if(path.startsWith('/app/')){
   const filename=resolve(root,path==='/app/'?'index.html':path.slice(5));
   if(filename.startsWith(root+sep))try{
    const data=readFileSync(filename),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
    res.writeHead(200,{'Content-Type':types[extname(filename)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);return;
   }catch{}
  }
  res.writeHead(404);res.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 home='http://127.0.0.1:'+server.address().port+'/';
});
test.afterAll(()=>new Promise(resolve=>server.close(resolve)));
test.afterEach(async({page})=>{
 if(page.url().startsWith(home)){
  const original=await page.evaluate(()=>window.originalOrderDatabase??null);
  if(original!==null)expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(original);
 }
});

async function open(page,width=390){
 await page.setViewportSize({width,height:844});
 await page.goto(home);
 await expect(page.locator('[data-photo-status]')).toHaveText('Фото: 0.');
}
async function image(page,color='#7393ab'){
 const encoded=await page.evaluate(color=>{
  const canvas=document.createElement('canvas');canvas.width=3000;canvas.height=1800;
  const c=canvas.getContext('2d');c.fillStyle=color;c.fillRect(0,0,canvas.width,canvas.height);
  c.strokeStyle='#fff';c.lineWidth=28;c.strokeRect(700,300,1600,1300);
  c.fillStyle='#111';c.font='bold 80px sans-serif';c.fillText('СИНТЕТИЧЕСКИЙ ЗАМЕР',350,160);
  c.fillText('1600 × 1300',1000,1000);
  return canvas.toDataURL('image/png').split(',')[1];
 },color);
 return {name:'synthetic-opening.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')};
}
async function add(page,{stage='measurement',caption='Учебный проём',binding=['root',null],color,camera=false}={}){
 const form=page.locator('[data-order-photos] > details').first();
 await form.locator('[data-photo-target]').selectOption(JSON.stringify(binding));
 await form.locator('[data-photo-stage]').selectOption(stage);
 await form.locator('[data-photo-caption]').fill(caption);
 await form.locator('[data-photo-date]').fill('2026-12-12');
 const count=await page.locator('[data-photo-id]').count();
 await page.locator(camera?'[data-photo-camera]':'[data-photo-gallery]').setInputFiles(await image(page,color));
 await expect(page.locator('[data-photo-id]')).toHaveCount(count+1);
}
const archive=page=>page.evaluate(()=>window.photoStore.archive());

for(const width of [320,390]){
 test('photos: camera/gallery, all stages and inline enlargement on '+width+'px',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await open(page,width);
  await expect(page.locator('[data-photo-camera]')).toHaveAttribute('capture','environment');
  await add(page,{camera:true,stage:'measurement',caption:'Размеры проёма',binding:['root','type-1']});
  await add(page,{stage:'before',caption:'До установки',color:'#88ab73'});
  await add(page,{stage:'after',caption:'Результат монтажа',color:'#ab8373'});
  const payload=await archive(page);
  expect(payload.items.map(row=>row.stage).sort()).toEqual(['after','before','measurement']);
  expect(payload.items.every(row=>row.width<=2048 && row.height<=2048 && row.bytes<=1536*1024 && row.mime==='image/jpeg')).toBe(true);
  const preview=page.locator('.ot-photo-image').first();
  await preview.click();await expect(preview).toHaveAttribute('aria-expanded','true');
  await preview.click();await expect(preview).toHaveAttribute('aria-expanded','false');
  expect(await page.locator('[data-order-photos]').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth)).toBe(true);
  expect(await preview.locator('img').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
  expect(errors).toEqual([]);
 });
}

test('photos: rename and real catalog transfer retain a stable type link',async({page})=>{
 await open(page);
 await add(page,{binding:['root','type-1'],caption:'Фото типа до переноса'});
 const before=await archive(page);
 const result=await page.evaluate(()=>{
  let db={orders:[{id:'root',parent:null,windowTypes:[{id:'type-1',name:'Тип окна 1',planned:1,revision:1,geometry:{parts:[{side:'Верхняя',length:1600,depth:200}]}}],windowAllocations:[{projectId:'section-a',typeId:'type-1',quantity:1}]},{id:'section-a',parent:'root'},{id:'section-b',parent:'root'}],journal:[]};
  db.orders[0].windowTypes[0].name='Переименованный тип';
  db=transferProjectWindowAllocation(db,'section-a','section-b','type-1',1);
  const catalog=projectWindowCatalog(db,'section-b');
  window.photoTargets=[{orderId:'section-b',typeId:null,label:'Подпроект Б'},...catalog.types.map(t=>({orderId:catalog.rootId,typeId:t.id,label:t.name}))];
  window.mountPhotos();
  return catalog.allocations;
 });
 expect(result).toEqual([{projectId:'section-b',typeId:'type-1',quantity:1}]);
 await expect(page.locator('[data-photo-id]')).toHaveCount(1);
 await expect(page.locator('[data-photo-id]')).toContainText('Переименованный тип');
 expect(await archive(page)).toMatchObject({items:before.items});
});

test('photos: metadata editing and deletion require explicit inline confirmation',async({page})=>{
 await open(page);await add(page);
 const row=page.locator('[data-photo-id]');
 await row.locator('summary').click();
 await row.locator('[data-photo-caption]').fill('Исправленное описание');
 await row.locator('[data-photo-stage]').selectOption('after');
 await row.getByRole('button',{name:'Сохранить описание',exact:true}).click();
 await expect(row).toContainText('Исправленное описание');
 await expect(row).toContainText('После монтажа');
 await row.locator('summary').click();
 await row.getByRole('button',{name:'Удалить фото',exact:true}).click();
 expect((await archive(page)).items).toHaveLength(1);
 await row.getByRole('button',{name:'Отмена',exact:true}).click();
 expect((await archive(page)).items).toHaveLength(1);
 await row.getByRole('button',{name:'Удалить фото',exact:true}).click();
 await row.getByRole('button',{name:'Подтвердить удаление',exact:true}).click();
 await expect(page.locator('[data-photo-id]')).toHaveCount(0);
 expect((await archive(page)).items).toHaveLength(0);
});

test('photos: persistent restart and offline viewing preserve image bytes and links',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'otkos31-photos-'));
 const options={headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})};
 let context;
 try{
  context=await chromium.launchPersistentContext(directory,options);
  let page=await context.newPage();await open(page);await add(page,{binding:['root','type-1']});
  const before=await archive(page);
  await context.close();context=null;
  context=await chromium.launchPersistentContext(directory,options);
  page=await context.newPage();await page.goto(home);
  await expect(page.locator('[data-photo-id]')).toHaveCount(1);
  await context.setOffline(true);
  await page.evaluate(()=>window.mountPhotos());
  await expect(page.locator('[data-photo-id]')).toHaveCount(1);
  await expect.poll(()=>page.locator('.ot-photo-image img').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
  expect(await archive(page)).toMatchObject({items:before.items});
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(await page.evaluate(()=>window.originalOrderDatabase));
 } finally { if(context)await context.close();rmSync(directory,{recursive:true,force:true}); }
});

test('photos: archive restoration is verified, explicit and repeatable without duplicate records',async({page})=>{
 await open(page);await add(page,{binding:['root','type-1']});
 const exported=await archive(page);
 await page.evaluate(async()=>{for(const r of await window.photoStore.list())await window.photoStore.remove(r.id);});
 await expect(page.locator('[data-photo-id]')).toHaveCount(0);
 const panel=page.locator('[data-photo-archive]');await panel.locator('summary').click();
 await panel.locator('[data-photo-restore]').setInputFiles({name:'photos.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 await expect(panel).toContainText('Фотоархив проверен');
 expect((await archive(page)).items).toHaveLength(0);
 await panel.getByRole('button',{name:'Добавить фото из архива',exact:true}).click();
 await expect(panel).toContainText('Восстановлено фото: 1');
 await expect(page.locator('[data-photo-id]')).toHaveCount(1);
 expect(await page.evaluate(payload=>window.photoStore.restore(payload),exported)).toEqual({added:0,skipped:1});
 expect(await archive(page)).toMatchObject({items:exported.items});
 // The old JSON backup of orders is never presented as containing photos.
 await expect(panel).toContainText('Для переноса нужны оба файла');
});

test('photos: corrupt archives and identity conflicts reject the entire restore',async({page})=>{
 await open(page);await add(page);
 const original=await archive(page);
 const result=await page.evaluate(async original=>{
  const attempts=[];
  for(const kind of ['checksum','dimensions','duplicate','conflict']){
   const value=structuredClone(original);
   if(kind==='checksum')value.items[0].sha256='0'.repeat(64);
   if(kind==='dimensions')value.items[0].width=1;
   if(kind==='duplicate')value.items.push(structuredClone(value.items[0]));
   if(kind==='conflict'){
    value.items=[{...value.items[0],id:'would-be-new-photo'},{...value.items[0],caption:'Конфликт архива'}];
   }
   try{await window.photoStore.restore(value);attempts.push('unexpected success');}
   catch(e){attempts.push(e.message);}
  }
  return attempts;
 },original);
 expect(result[0]).toContain('Контрольная сумма');
 expect(result[1]).toContain('Размеры файла');
 expect(result[2]).toContain('Повторяющийся');
 expect(result[3]).toContain('другими данными');
 expect(await archive(page)).toMatchObject({items:original.items});
});

test('photos: quota transaction rolls back every new image and leaves the order database intact',async({page})=>{
 await open(page);await add(page,{color:'#886633'});
 const exported=await archive(page);
 const result=await page.evaluate(async exported=>{
  const images=await otOrderPhotos.prepareArchive(exported);
  const limited=new otOrderPhotos.PhotoStore({name:'otkos31-photos-quota-test',maxItems:2,maxBytes:images[0].bytes*2+10});
  await limited.add(images);
  let message;
  try{
   await limited.restore({...exported,items:[{...exported.items[0],id:'second'},{...exported.items[0],id:'third'}]});
  }catch(e){message=otOrderPhotos.publicError(e);}
  const items=await limited.archive();await limited.close();
  return {message,items:items.items};
 },exported);
 expect(result.message).toContain('Недостаточно места');
 expect(result.items).toEqual(exported.items);
 expect(await archive(page)).toMatchObject({items:exported.items});
});

test('photos: browser quota failure and invalid source files show an error without adding a record',async({page})=>{
 await open(page);await add(page);
 const original=await archive(page);
 await page.evaluate(()=>{window.photoStore.add=async()=>{throw new DOMException('Storage full','QuotaExceededError');};});
 await page.locator('[data-photo-gallery]').setInputFiles(await image(page,'#cc3355'));
 await expect(page.locator('[data-photo-status]')).toContainText('Недостаточно места');
 expect(await archive(page)).toMatchObject({items:original.items});
 await page.locator('[data-photo-gallery]').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
 await expect(page.locator('[data-photo-status]')).toContainText('Не удалось прочитать');
 expect(await archive(page)).toMatchObject({items:original.items});
});

test('photos: repeated gallery selection does not duplicate the same photo at the same stage',async({page})=>{
 await open(page);await add(page);
 await page.locator('[data-photo-gallery]').setInputFiles(await image(page));
 await expect(page.locator('[data-photo-status]')).toContainText('Повторные файлы пропущены: 1');
 expect((await archive(page)).items).toHaveLength(1);
});

test('photos: standalone phone preview uses isolated attachments on the same origin',async({page})=>{
 await open(page);await add(page,{caption:'Фото обычной среды'});
 const regular=await archive(page);
 await page.goto(home+'preview/');
 await expect(page.locator('[data-photo-status]')).toHaveText('Фото: 0.');
 await add(page,{caption:'Фото изолированного предпросмотра'});
 expect((await archive(page)).items).toHaveLength(1);
 await page.goto(home);
 await expect(page.locator('[data-photo-id]')).toHaveCount(1);
 expect(await archive(page)).toMatchObject({items:regular.items});
 await expect(page.locator('[data-photo-id]')).toContainText('Фото обычной среды');
});

test('photos: real order card and backup panel integrate without writing orders or the journal',async({page})=>{
 const fixture=require('./fixtures/calc-ui-r04.json'),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // The isolated photo server has its own origin. Retain the R06 regression.
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
 await page.setViewportSize({width:320,height:844});
 await page.addInitScript(([k,db])=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(db));},[key,fixture]);
 await page.goto(home+'app/');
 const openCard=async()=>{
  if(!await page.locator('#ot-order-card').evaluate(el=>el.classList.contains('open')))await page.locator('[data-orders-open="calc-ui-r04"]').click();
  const windows=page.locator('#r06-windows:visible:not([open])');
  if(await windows.count())await windows.locator(':scope > summary').click();
  if(!await page.locator('#oc-photos').evaluate(el=>el.open))await page.locator('#oc-photos > summary').click();
 };
 await openCard();
 const section=page.locator('#oc-photos'),form=section.locator('[data-order-photos] > details').first();
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 await form.locator('[data-photo-target]').selectOption(JSON.stringify(['calc-ui-r04','r04-white']));
 await form.locator('[data-photo-caption]').fill('Фото учебного проёма из единой карточки');
 await section.locator('[data-photo-gallery]').setInputFiles(await image(page));
 await expect(section.locator('[data-photo-id]')).toHaveCount(1);
 expect(await section.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 await page.reload();await openCard();
 await expect(section.locator('[data-photo-id]')).toHaveCount(1);
 await expect(section).toContainText('Белые откосы');
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 await page.locator('#oc-back').click();
 await page.locator('#ot-backup-button').click();
 const backup=page.locator('#ot-backup-panel');
 await expect(backup.locator('[data-photo-archive]')).toHaveCount(1);
 await backup.locator('[data-photo-archive] > summary').click();
 await expect(backup).toContainText('Для переноса нужны оба файла');
 expect(errors).toEqual([]);
});

test('DEV-006 P0 combined backup restores orders, journal, cutting ledger and linked photos and is idempotent',async({page})=>{
 const fixture=require('./fixtures/calc-ui-r04.json');
 await page.setViewportSize({width:320,height:844});
 await page.addInitScript(([k,db])=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(db));},[key,fixture]);
 await page.goto(home+'app/');
 const addAttachment=()=>page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=80;canvas.height=40;
  const g=canvas.getContext('2d');g.fillStyle='#809fc0';g.fillRect(0,0,80,40);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
  const api=window.otOrderPhotos;
  const item=await api.compress(blob,{target:{orderId:'calc-ui-r04',typeId:'r04-white'},stage:'measurement',caption:'Синтетическое вложение',takenOn:'2026-12-14'});
  const store=new api.PhotoStore();await store.add([item]);await store.close();
 });
 await addAttachment();
 const panel=page.locator('#ot-backup-panel');
 const openBackup=()=>page.locator('#ot-backup-button').click();
 await openBackup();
 const [download]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'Скачать копию с фото',exact:true}).click()]);
 const exported=JSON.parse(readFileSync(await download.path(),'utf8'));
 expect(exported.version).toBe(4);
 expect(exported.photos.items).toMatchObject([{target:{orderId:'calc-ui-r04',typeId:'r04-white'},caption:'Синтетическое вложение'}]);
 expect(exported.cuttingLedger.items).toEqual([]);
 const original=await page.evaluate(async k=>{
  const store=new window.otOrderPhotos.PhotoStore(),photos=(await store.archive()).items;await store.close();
  return {raw:localStorage.getItem(k),photos};
 },key);
 const changed=structuredClone(exported);
 changed.database.orders[0].name='Восстановленный учебный заказ';
 changed.photos.items[0].id='second-synthetic-photo';
 const file=(data)=>panel.locator('#ot-import-file').setInputFiles({name:'combined.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 const message=panel.locator('#ot-backup-message');
 const current=()=>page.evaluate(async k=>{
  const store=new window.otOrderPhotos.PhotoStore(),photos=(await store.archive()).items;await store.close();
  return {raw:localStorage.getItem(k),photos};
 },key);
 const invalid=structuredClone(changed);invalid.photos.items[0].sha256='0'.repeat(64);
 await file(invalid);await expect(message).toContainText('Контрольная сумма');
 expect(await current()).toEqual(original);
 page.once('dialog',d=>d.dismiss());
 await file(changed);await expect(message).toContainText('Восстановление отменено');
 expect(await current()).toEqual(original);
 const conflict=structuredClone(changed);
 conflict.photos.items[0].id=original.photos[0].id;conflict.photos.items[0].caption='Несовпадающая подпись';
 page.on('dialog',d=>d.accept());
 await file(conflict);await expect(message).toContainText('с другими данными');
 expect(await current()).toEqual(original);
 await page.evaluate(k=>{
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key===k&&JSON.parse(value).orders[0].name==='Восстановленный учебный заказ')throw new Error('Синтетический отказ записи заказов');
   return original.call(this,key,value);
  };
  window.restoreStorageMethod=()=>{Storage.prototype.setItem=original;};
 },key);
 await file(changed);await expect(message).toContainText('Синтетический отказ записи заказов');
 expect(await current()).toEqual(original);
 await page.evaluate(()=>window.restoreStorageMethod());
 const reloaded=page.waitForEvent('load');
 await file(changed);await reloaded;
 const after=await current();
 expect(JSON.parse(after.raw)).toEqual(changed.database);
 expect(JSON.parse(after.raw).journal).toEqual(JSON.parse(original.raw).journal);
 expect(after.photos).toHaveLength(2);
 expect(after.photos.find(i=>i.id==='second-synthetic-photo')).toEqual(changed.photos.items[0]);
 await openBackup();await file(changed);await expect(message).toContainText('уже восстановлена');
 expect(await current()).toEqual(after);
});

test('DEV-006 P0 combined restore rolls back new photos on async journal rejection',async({page})=>{
 await open(page);await add(page);
 const result=await page.evaluate(async()=>{
  const store=window.photoStore,original=await store.archive(),extra={...original.items[0],id:'async-new-photo'};
  const prepared=await store.prepareCombinedRestore({...original,items:[...original.items,extra]});
  let changes=0,rowsAtWrite=0,failure='';
  window.addEventListener('ot-photos-changed',()=>changes++);
  try{
   await prepared.apply(async()=>{
    rowsAtWrite=(await store.list()).length;
    throw new Error('Синтетический конфликт журнала');
   });
  }catch(e){failure=e.message;}
  const unchanged=JSON.stringify((await store.archive()).items)===JSON.stringify(original.items),beforeRetry=changes;
  const retry=await prepared.apply(async()=>true);
  return {rowsAtWrite,failure,unchanged,beforeRetry,retry,changes,size:(await store.list()).length};
 });
 expect(result).toEqual({rowsAtWrite:2,failure:'Синтетический конфликт журнала',unchanged:true,
  beforeRetry:0,retry:{added:1,skipped:1,ordersChanged:true},changes:1,size:2});
});
