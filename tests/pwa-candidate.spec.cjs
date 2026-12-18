const {test,expect,chromium}=require('@playwright/test');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {createServer}=require('node:http');
const {join,resolve}=require('node:path');
const {buildTestPwa}=require('../scripts/package-test-pwa.cjs');
const previousSha='d19313deb74706fd500309fd6a27b080b5bce0b9';
const publishedTestSha='ac906a7742f28f58996627a905fde519415fcdc3';
const sameVersionFixSha='61add4d553f7193c971ee875d2077a3da2498323';
const root=resolve(__dirname,'..');
const previousDir=process.env.OTKOS_CANDIDATE_PREVIOUS_DIR;
const readPrevious=name=>previousDir?readFileSync(join(previousDir,name)):
 execFileSync('git',['show',previousSha+':'+name],{cwd:root});
const key='otkos31_orders_alzex_one_journal_v1';
const backup='otkos31-update-backup-v1';
const scope='/Otkos31-test/';
const oldVersion='127-preview31.33.1';
const newVersion=readFileSync(join(root,'index.html'),'utf8').match(/window\.otVersion = '([^']+)'/)[1];
const types={js:'application/javascript',html:'text/html',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};
function load(read) {
 const entries=new Map();
 const worker=read('sw.js');
 const rows=JSON.parse(String(worker).match(/^const ASSETS=([\s\S]*?);\n/m)[1]);
 for(const [url,hash] of rows){
  const name=url==='./'?'index.html':url;
  const bytes=read(name);
  expect('sha256-'+createHash('sha256').update(bytes).digest('base64'),name).toBe(hash);
  entries.set(name,bytes);
 }
 entries.set('sw.js',worker);
 return entries;
}
const fixture={schemaVersion:1,devProjectsV1:true,unknownRoot:{keep:['A',1]},
 orders:[{id:'p',name:'Тестовый проект',parent:null,status:'В работе',unknownOrder:{keep:'A'}},
  {id:'c',name:'Тестовый подпроект',parent:'p',status:'В работе',unknownOrder:{keep:'B'}}],
 journal:[
  {id:'a',orderId:'c',kind:'accrual',financeCentre:'slopes',name:'Монтаж тестовый',amount:1200,qty:4,unit:'п.м.',done:false,date:'2026-01-02'},
  {id:'p1',orderId:'p',kind:'payment',amount:417.05,paid:true,done:true,account:'Наличные',date:'2026-01-02',unknownTx:{keep:true}}
 ]};
const bytes=JSON.stringify(fixture);
const storageState=(page)=>page.evaluate(([k,b])=>({
 primary:localStorage.getItem(k),snapshot:JSON.parse(localStorage.getItem(b)),remnants:localStorage.getItem('otRemnantsV1'),
 foreign:localStorage.getItem('other-app'),preview:localStorage.getItem('preview:otRemnantsV1'),
}),[key,backup]);

test('release candidate upgrades the exact published PWA, restores a snapshot and rolls back code without losing later data',async({browser})=>{
 test.setTimeout(55000);
 const old=load(readPrevious);
 const candidate=load(name=>readFileSync(join(root,name)));
 expect(String(old.get('index.html'))).toContain("window.otVersion = '"+oldVersion+"';");
 expect(String(candidate.get('index.html'))).toContain("window.otVersion = '"+newVersion+"';");
 expect(newVersion).not.toBe(oldVersion);
 const identity=pwa=>{
  const {id,start_url,scope}=JSON.parse(pwa.get('manifest.webmanifest'));
  return {id,start_url,scope};
 };
 expect(identity(candidate)).toEqual(identity(old));
 expect(String(candidate.get('sw.js')).split('\n')[0]).toContain(newVersion);
 let served=old;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 const url='http://127.0.0.1:'+server.address().port+scope;
 async function version(value){
  await expect(page.locator('#ot-release-label span')).toHaveText('v'+value);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 }
 async function toggle(target,versionLabel){
  served=target;
  const pending=page.waitForEvent('dialog');
  const click=page.locator('#ot-update-button').click();
  const dialog=await pending;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('Применить обновление');
  await dialog.accept();
  await click;
  await version(versionLabel);
 }
 const original={primary:bytes,remnants:'{"items":[],"cuts":[]}',foreign:'outside',preview:'preview fixture'};
 const updated=JSON.stringify({...fixture,unknownRoot:{keep:['after',1]},journal:[...fixture.journal,
  {id:'p2',orderId:'p',kind:'payment',amount:22.10,paid:true,done:true,account:'Наличные',date:'2026-02-01'}]});
 try{
  await page.addInitScript(([k,initial,origin])=>{
   if(location.origin!==origin||localStorage.getItem(k)!==null)return;
   localStorage.setItem(k,initial.primary);
   localStorage.setItem('otRemnantsV1',initial.remnants);
   localStorage.setItem('other-app',initial.foreign);
   localStorage.setItem('preview:otRemnantsV1',initial.preview);
  },[key,original,new URL(url).origin]);
  await page.goto(url);await version(oldVersion);
  expect(await storageState(page)).toEqual({...original,snapshot:null});
  await toggle(candidate,newVersion);
  let current=await storageState(page);
  expect(current).toMatchObject(original);
  expect(current.snapshot).toMatchObject({format:2,version:oldVersion});
  expect(new Map(current.snapshot.entries).get(key)).toBe(bytes);
  expect(new Map(current.snapshot.entries).get('otRemnantsV1')).toBe(original.remnants);
  expect(new Map(current.snapshot.entries).has('other-app')).toBe(false);
  expect(new Map(current.snapshot.entries).has('preview:otRemnantsV1')).toBe(false);
  await context.setOffline(true);
  await page.reload();await version(newVersion);
  expect(await storageState(page)).toEqual(current);
  await context.setOffline(false);
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
  const chunks=[];
  for await (const chunk of await download.createReadStream())chunks.push(chunk);
  const externalBackup=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(externalBackup).toMatchObject({format:'otkos31-backup',version:2,database:fixture});
  await page.evaluate(([k,value])=>{
   localStorage.setItem(k,value);
   localStorage.setItem('ot-candidate-later','discard on restore');
  },[key,updated]);
  const restored=page.waitForNavigation();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#ot-update-restore').click();
  await restored;await version(newVersion);
  expect(await storageState(page)).toEqual(current);
  expect(await page.evaluate(()=>localStorage.getItem('ot-candidate-later'))).toBeNull();
  await page.locator('#ot-backup-close').click();

  // An intentional code rollback must keep (rather than restore over) the latest data.
  await page.evaluate(([k,value])=>localStorage.setItem(k,value),[key,updated]);
  await toggle(old,oldVersion);
  current=await storageState(page);
  expect(current).toMatchObject({...original,primary:updated});
  expect(current.snapshot.version).toBe(newVersion);
  expect(new Map(current.snapshot.entries).get(key)).toBe(updated);
  await context.setOffline(true);
  await page.reload();await version(oldVersion);
  expect(await storageState(page)).toEqual(current);
  expect(errors).toEqual([]);
 } finally {
  await context.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('TEST updates at the same displayed version and keeps the added window after an offline relaunch',async({browser})=>{
 test.setTimeout(55000);
 const orderId='test-resume';
 const saved={...fixture,orders:[...fixture.orders,{
  id:orderId,name:'Учебный замер',parent:null,status:'В работе',
  windowTypes:[{id:'type-a',name:'Окно 1',planned:4,revision:1,geometry:{mode:'advanced',geometry:'rectangle',
   parts:[{side:'Верхняя',length:1200,depth:200}]}}],
  windowAllocations:[{typeId:'type-a',projectId:orderId,quantity:2}]
 }]};
 let served,context;
 const server=createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!served?.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const readGit=(sha,name)=>execFileSync('git',['show',sha+':'+name],{cwd:root});
  served=buildTestPwa(name=>readGit(publishedTestSha,name),{origin,sha:publishedTestSha});
  // Pin both revisions so a later version bump does not change this scenario.
  const fixed=buildTestPwa(name=>readGit(sameVersionFixSha,name),{origin,sha:sameVersionFixSha});
  const cache=files=>String(files.get('sw.js')).match(/^const CACHE='([^']+)'/)[1];
  const oldCache=cache(served),updatedCache=cache(fixed);
  const displayed='127-preview31.34.0';
  expect(oldCache).not.toBe(updatedCache);

  context=await browser.newContext({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
  const errors=[];
  const open=async()=>{
   const page=await context.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   return page;
  };
  const checkActive=async(page,expectedCache)=>{
   await expect(page.locator('#ot-release-label span')).toHaveText('ТЕСТ · v'+displayed);
   await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await expect.poll(()=>page.evaluate(()=>caches.keys())).toEqual([expectedCache]);
  };
  const page=await open();
  await page.goto(origin);
  await checkActive(page,oldCache);
  await page.evaluate(([k,value])=>localStorage.setItem(k,value),[key,JSON.stringify(saved)]);
  await page.reload();
  await checkActive(page,oldCache);
  const read=target=>target.evaluate(()=>window.otDatabaseSnapshot());
  const before=await read(page);
  const oldRaw=(await storageState(page)).primary;

  served=fixed;
  const accepted=page.waitForEvent('dialog').then(async dialog=>{
   expect(dialog.type()).toBe('confirm');
   expect(dialog.message()).toContain('Применить обновление');
   await dialog.accept();
  });
  await Promise.all([page.waitForNavigation(),accepted,page.locator('#ot-update-button').click()]);
  await checkActive(page,updatedCache);
  expect(await read(page)).toEqual(before);
  const snapshot=(await storageState(page)).snapshot;
  expect(snapshot.version).toBe(displayed);
  expect(new Map(snapshot.entries).get(key)).toBe(oldRaw);

  const openOrder=target=>target.locator('[data-orders-open="'+orderId+'"]').click();
  await openOrder(page);
  const cardUrl=page.url();
  const add=page.getByRole('button',{name:'Добавить окно',exact:true});
  await add.click();
  const dlg=page.getByRole('dialog',{name:'Окна и размеры'});
  await expect(dlg.getByRole('status')).toHaveText('Сохранено в заказе · 2,4 п.м.');
  for(const [label,value] of [['Высота, мм','1200'],['Ширина, мм','1000'],['Глубина откоса, мм','200']])
   await dlg.getByLabel(label,{exact:true}).fill(value);
  await expect(dlg.getByRole('status')).toHaveText('Всего с этим окном · 5,8 п.м.');
  await dlg.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
  await expect(dlg).toHaveCount(0);
  await expect(page).toHaveURL(cardUrl);
  await expect(add).toBeFocused();
  await page.close();

  await context.setOffline(true);
  const offline=await open();
  await offline.goto(origin);
  await checkActive(offline,updatedCache);
  await openOrder(offline);
  await expect(offline.locator('#oc-volume')).toContainText('5,8 п.м.');
  const after=await read(offline);
  const priorOrder=before.orders.find(order=>order.id===orderId);
  const order=after.orders.find(order=>order.id===orderId);
  expect(order.windowTypes).toHaveLength(2);
  expect(order.windowTypes[0]).toEqual(priorOrder.windowTypes[0]);
  expect(order.windowTypes[1]).toMatchObject({name:'Окно 2',height:1200,count:1});
  expect(order.windowAllocations).toEqual(priorOrder.windowAllocations);
  expect(after.journal).toEqual(before.journal);
  expect(errors).toEqual([]);
 } finally {
  if(context)await context.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('origin-bound phone PWA isolates demo and test through upgrade, backup, rollback and offline',async({launchOptions})=>{
 test.setTimeout(80000);
 const readCurrent=name=>readFileSync(join(root,name));
 const demoAssets=load(readCurrent);
 const demoPath='/Otkos31-demo/';
 const wrongPath='/Otkos31-test/';
 let served;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const [files,name]=path.startsWith(demoPath)?[demoAssets,path.slice(demoPath.length)||'index.html']:
   [served,(path.startsWith(wrongPath)?path.slice(wrongPath.length):path.slice(1))||'index.html'];
  if(!files?.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(files.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let context, profile;
 try{
  const {port}=server.address();
  const testHost='http://localhost:'+port;
  const demoHost='http://127.0.0.1:'+port;
  const old=buildTestPwa(readPrevious,{origin:testHost,sha:previousSha});
  const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const candidate=buildTestPwa(readCurrent,{origin:testHost,sha});
  served=old;
  // Chrome disallows PWA installation in the default incognito context.
  profile=mkdtempSync(join(tmpdir(),'otkos-pwa-test-'));
  context=await chromium.launchPersistentContext(profile, {...launchOptions,viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  const demo=context.pages()[0], phone=await context.newPage(), wrong=await context.newPage();
  const errors=[];
  for(const page of [demo,phone,wrong])page.on('pageerror',err=>errors.push(err.message));
  const live=JSON.stringify({...fixture,unknownRoot:{keep:['demo-only',1]}});
  const later=JSON.stringify({...fixture,unknownRoot:{keep:['test-only-later',1]},
   journal:[...fixture.journal,{id:'test-later',orderId:'p',kind:'payment',amount:42,paid:true,done:true,account:'Наличные',date:'2026-02-01'}]});
  const readKeys=page=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  const cacheNames=page=>page.evaluate(()=>caches.keys());
  const seed=(page,value)=>page.evaluate(([k,raw])=>localStorage.setItem(k,raw),[key,value]);
  async function version(page,label){
   await expect(page.locator('#ot-release-label span')).toHaveText(label);
   await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  }
  async function toggle(target,label){
   served=target;
   const pending=phone.waitForEvent('dialog');
   const click=phone.locator('#ot-update-button').click();
   const dialog=await pending;
   expect(dialog.type()).toBe('confirm');
   expect(dialog.message()).toContain('Применить обновление');
   await dialog.accept();
   await click;
   await version(phone,'ТЕСТ · v'+label);
  }
  const exactScope=page=>page.evaluate(async()=>(await navigator.serviceWorker.ready).scope);
  async function checkInstallability(page){
   await expect(page.locator('head > link[rel="manifest"]')).toHaveAttribute('href','./manifest.webmanifest');
   await expect(page.getByRole('heading',{name:'Тестовая среда не запущена'})).toHaveCount(0);
   const cdp=await context.newCDPSession(page);
   try {
    const app=await cdp.send('Page.getAppManifest');
    expect(app.url).toBe(testHost+'/manifest.webmanifest');
    expect(app.errors.filter(error=>error.critical)).toEqual([]);
    expect(JSON.parse(app.data)).toMatchObject({name:'ОТКОС31 — ТЕСТ',id:'./',start_url:'./',scope:'./',display:'standalone'});
    await expect.poll(async()=>(await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
   } finally { await cdp.detach(); }
  }

  await demo.goto(demoHost+demoPath);
  await version(demo,'v'+newVersion);
  await expect(demo.locator('#ot-test-build')).toBeHidden();
  await seed(demo,live);
  await demo.reload();
  await version(demo,'v'+newVersion);
  const demoState=await readKeys(demo), demoCaches=await cacheNames(demo);
  expect(demoState[key]).toBe(live);
  expect(demoCaches).toHaveLength(1);
  expect(demoCaches[0]).toMatch(/^otkos31-demo-/);
  expect(await exactScope(demo)).toBe(demoHost+demoPath);

  // The actual test artifact cannot open the demo database even if served beside it.
  await wrong.goto(demoHost+wrongPath);
  await expect(wrong.getByRole('heading',{name:'Тестовая среда не запущена'})).toBeVisible();
  await expect(wrong.locator('link[rel="manifest"]')).toHaveCount(0);
  expect(await wrong.evaluate(()=>typeof window.otDatabaseSnapshot)).toBe('undefined');
  expect(await wrong.evaluate(()=>navigator.serviceWorker.controller)).toBeNull();
  expect(await wrong.evaluate(async()=> {
   try{await navigator.serviceWorker.register('sw.js');return true;}catch{return false;}
  })).toBe(false);
  expect(await readKeys(demo)).toEqual(demoState);
  expect(await cacheNames(demo)).toEqual(demoCaches);

  await phone.goto(testHost+'/');
  await version(phone,'ТЕСТ · v'+oldVersion);
  expect(await exactScope(phone)).toBe(testHost+'/');
  await checkInstallability(phone);
  const firstTestDb=JSON.parse((await readKeys(phone))[key]);
  expect(firstTestDb.orders.map(o=>o.id)).toContain('hospital');
  expect(firstTestDb).not.toHaveProperty('unknownRoot');
  await seed(phone,bytes);
  await phone.reload();
  await version(phone,'ТЕСТ · v'+oldVersion);
  const oldCaches=await cacheNames(phone);
  expect(oldCaches).toHaveLength(1);
  expect(oldCaches[0]).toMatch(/^otkos31-test-/);

  await toggle(candidate,newVersion);
  await checkInstallability(phone);
  const updated=await readKeys(phone);
  expect(updated[key]).toBe(bytes);
  expect(new Map(JSON.parse(updated[backup]).entries).get(key)).toBe(bytes);
  expect(JSON.parse(updated[backup]).version).toBe(oldVersion);
  const candidateCaches=await cacheNames(phone);
  expect(candidateCaches).toHaveLength(1);
  expect(candidateCaches[0]).toMatch(/^otkos31-test-/);
  expect(candidateCaches).not.toEqual(oldCaches);
  expect(await cacheNames(demo)).toEqual(demoCaches);
  expect(await readKeys(demo)).toEqual(demoState);

  await phone.locator('#ot-backup-button').click();
  const [download]=await Promise.all([phone.waitForEvent('download'),phone.locator('#ot-export').click()]);
  expect(download.suggestedFilename()).toMatch(/^OTKOS31_TEST_backup_.*\.json$/);
  const chunks=[];
  for await(const chunk of await download.createReadStream())chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString('utf8')).database).toEqual(fixture);

  await seed(phone,later);
  const restored=phone.waitForNavigation();
  phone.once('dialog',dialog=>dialog.accept());
  await phone.locator('#ot-update-restore').click();
  await restored;
  await version(phone,'ТЕСТ · v'+newVersion);
  expect((await readKeys(phone))[key]).toBe(bytes);
  await phone.locator('#ot-backup-close').click();

  await seed(phone,later);
  await toggle(old,oldVersion);
  const rolledBack=await readKeys(phone);
  expect(rolledBack[key]).toBe(later);
  expect(new Map(JSON.parse(rolledBack[backup]).entries).get(key)).toBe(later);
  expect(await cacheNames(phone)).toEqual(oldCaches);
  await context.setOffline(true);
  await Promise.all([phone.reload(),demo.reload()]);
  await version(phone,'ТЕСТ · v'+oldVersion);
  await version(demo,'v'+newVersion);
  expect(await readKeys(phone)).toEqual(rolledBack);
  expect(await readKeys(demo)).toEqual(demoState);
  expect(await cacheNames(demo)).toEqual(demoCaches);
  expect(errors).toEqual([]);
 } finally {
  if(context)await context.close();
  if(profile)rmSync(profile,{recursive:true,force:true});
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('Q-001 backup and rollback keep distinct purchase receipt and payment',async({browser})=>{
 test.setTimeout(50000);
 const old=load(readPrevious), candidate=load(name=>readFileSync(join(root,name)));
 const compatible=new Map(candidate);
 compatible.set('sw.js',Buffer.from(String(candidate.get('sw.js'))+'\n// Second compatible build.\n'));
 let served=candidate;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext();
 const page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const showVersion=async v=>{
  await expect(page.locator('#ot-release-label span')).toHaveText('v'+v);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 };
 const report=()=>page.evaluate(()=>{
  const journal=window.otStockJournal(), materials=window.otMaterialCore.read().items;
  const t=journal.find(row=>row.id==='q001-receipt');
  const account=window.otAccountReport().balances['Наличные'];
  const stock=window.otStockReport(journal,materials);
  return {account,qty:stock.rows.find(x=>x.id===t.materialId).locations[t.location],issues:stock.issues};
 });
 async function waitForUpdate() {
  await page.evaluate(async()=>{ const reg=await navigator.serviceWorker.getRegistration(); await reg.update(); });
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
 }
 async function forceExistingWorker() {
  // Exercise an activation outside the current app's button, e.g. after all app windows close.
  await page.evaluate(async()=>{
   window.q001WaitingWorker=(await navigator.serviceWorker.getRegistration()).waiting;
   window.q001WaitingWorker.postMessage('ACTIVATE_UPDATE');
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller===window.q001WaitingWorker &&
    window.q001WaitingWorker.state==='activated');
 }
 try {
  await page.addInitScript(([k,initial,origin])=>{
   if(location.origin===origin&&localStorage.getItem(k)===null)localStorage.setItem(k,initial);
  },[key,bytes,new URL(url).origin]);
  await page.goto(url);await showVersion(newVersion);
  // An earlier DEV snapshot already contains explicit receipts under schema 1.
  await page.evaluate(k=>{
   const db=JSON.parse(localStorage.getItem(k)), m=window.otMaterialCore.read().items[0];
   const t={id:'q001-receipt',kind:'purchase',qty:3,unit:m.unit,price:50,amount:150,location:'Склад проверки',
    counterparty:'Синтетический поставщик',account:'Наличные',date:'2026-03-01',
    paid:false,done:false,stockReceived:true,stockReceivedOn:'2026-03-02'};
   db.journal.push({...t,...window.otMaterialCore.bind(t,m.id,null)});
   localStorage.setItem(k,JSON.stringify(db));
  },key);
  await page.reload();await showVersion(newVersion);
  expect(JSON.parse(await raw()).schemaVersion).toBe(2);
  await page.evaluate(()=>{
   const {id,stockReceivedOn,...t}=window.otStockJournal().find(row=>row.id==='q001-receipt');
   window.otAddStockPurchase({...t,id:'q001-prepayment',qty:7,amount:350,paid:true,done:true,stockReceived:false});
  });
  const guarded=await raw();
  const totals=await report();
  expect(totals).toEqual({account:67.05,qty:3,issues:[]});

  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
  const chunks=[];
  for await (const chunk of await download.createReadStream())chunks.push(chunk);
  const external=Buffer.concat(chunks);
  expect(JSON.parse(String(external)).database).toEqual(JSON.parse(guarded));
  await page.evaluate(([k,legacy])=>localStorage.setItem(k,legacy),[key,bytes]);
  page.once('dialog',dialog=>dialog.accept());
  await Promise.all([
   page.waitForEvent('load',{timeout:8000}),
   page.locator('#ot-import-file').setInputFiles({name:'q001.json',mimeType:'application/json',buffer:external}),
  ]);
  await showVersion(newVersion);
  expect(await raw()).toBe(guarded);
  expect(await report()).toEqual(totals);

  served=compatible;
  await waitForUpdate();
  const updated=page.waitForNavigation();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#ot-update-button').click();
  await updated;await showVersion(newVersion);
  expect(await raw()).toBe(guarded);
  const snapshot=(await storageState(page)).snapshot;
  expect(new Map(snapshot.entries).get(key)).toBe(guarded);
  await page.evaluate(([k,legacy])=>localStorage.setItem(k,legacy),[key,bytes]);
  await page.locator('#ot-backup-button').click();
  const recovered=page.waitForNavigation();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#ot-update-restore').click();
  await recovered;await showVersion(newVersion);
  expect(await report()).toEqual(totals);
  await page.locator('#ot-backup-close').click();

  served=old;
  await waitForUpdate();
  async function expectBlocked() {
   const warning=page.waitForEvent('dialog');
   const click=page.locator('#ot-update-button').click();
   const dialog=await warning;
   const notice={type:dialog.type(),message:dialog.message()};
   await dialog.dismiss();await click;
   expect(notice.type).toBe('alert');
   expect(notice.message).toMatch(/несовместим.*схем/i);
   await showVersion(newVersion);
  }
  await expectBlocked();
  // A damaged primary must not make a protected fallback look safe for legacy code.
  await page.evaluate(([k,lastGood])=>{
   localStorage.setItem(k+'-previous-good',lastGood);
   localStorage.setItem(k,'broken primary');
  },[key,guarded]);
  await expectBlocked();
  expect(await raw()).toBe('broken primary');
  await page.evaluate(([k,lastGood])=>localStorage.setItem(k,lastGood),[key,guarded]);
  expect(await raw()).toBe(guarded);
  expect((await storageState(page)).snapshot).toEqual(snapshot);

  await forceExistingWorker();
  const blocked=page.waitForEvent('dialog');
  const reload=page.reload();
  const block=await blocked;
  const blockText=block.message();
  await block.accept();await reload;await showVersion(oldVersion);
  expect(blockText).toMatch(/Запись заблокирована/);
  expect(await raw()).toBe(guarded);
  expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);
  const rejected=await page.evaluate(k=>{
   const t=JSON.parse(localStorage.getItem(k)).journal.find(x=>x.id==='q001-receipt');
   try { window.otAddStockPurchase({...t,id:'legacy-write'}); return ''; }
   catch(error) { return error.message; }
  },key);
  expect(rejected).toMatch(/Требуется восстановление/);
  expect(await raw()).toBe(guarded);

  served=candidate;
  await waitForUpdate();await forceExistingWorker();
  await page.reload();await showVersion(newVersion);
  expect(await raw()).toBe(guarded);
  expect(await report()).toEqual(totals);
 } finally {
  await context.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('partial receipts survive backup and block downgrade to the exact schema-2 DEV build',async({browser})=>{
 test.setTimeout(50000);
 const schema2='13162913371b9ff9815c803c3cd679ca2c441712';
 const old=load(name=>execFileSync('git',['show',schema2+':'+name],{cwd:root}));
 const candidate=load(name=>readFileSync(join(root,name)));
 let served=candidate;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(), page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const waiting=async()=>{
  await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
 };
 const activate=async()=>{
  await page.evaluate(async()=>{
   window.dev006Worker=(await navigator.serviceWorker.getRegistration()).waiting;
   window.dev006Worker.postMessage('ACTIVATE_UPDATE');
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller===window.dev006Worker);
 };
 try {
  await page.addInitScript(([k,initial,origin])=>{
   if(location.origin===origin&&localStorage.getItem(k)===null)localStorage.setItem(k,initial);
  },[key,bytes,new URL(url).origin]);
  await page.goto(url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(()=>{
   const m=window.otMaterialCore.read().items[0];
   const t={id:'dev006-backup',kind:'purchase',qty:3,unit:m.unit,price:50,amount:150,location:'Склад проверки',
    counterparty:'Синтетический поставщик',account:'Наличные',date:'2026-03-01',paid:false,done:false,stockReceived:false};
   window.otAddStockPurchase({...t,...window.otMaterialCore.bind(t,m.id,null)});
  });
  const schema2Data=await raw();
  expect(JSON.parse(schema2Data).schemaVersion).toBe(2);
  await page.evaluate(()=>window.otConfirmWarehouseEntry('dev006-backup',{receive:true,receiveQty:1,
   receiveOn:'2026-03-02',receiptId:'dev006-arrival',expectedReceived:0}));
  const saved=await raw();
  expect(JSON.parse(saved).schemaVersion).toBe(3);
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
  const chunks=[];
  for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const external=Buffer.concat(chunks);
  expect(JSON.parse(String(external)).database).toEqual(JSON.parse(saved));
  await page.evaluate(([k,previous])=>localStorage.setItem(k,previous),[key,schema2Data]);
  page.once('dialog',dialog=>dialog.accept());
  await Promise.all([page.waitForEvent('load',{timeout:8000}),
   page.locator('#ot-import-file').setInputFiles({name:'dev006.json',mimeType:'application/json',buffer:external})]);
  expect(await raw()).toBe(saved);
  served=old;
  await waiting();
  const message=page.waitForEvent('dialog');
  const click=page.locator('#ot-update-button').click();
  const dialog=await message;
  const reason=dialog.message();
  await dialog.dismiss();await click;
  expect(reason).toMatch(/несовместим.*схем/i);
  expect(await raw()).toBe(saved);
  await activate();
  const alert=page.waitForEvent('dialog'),reload=page.reload();
  const blocked=await alert;
  const blockReason=blocked.message();
  await blocked.dismiss();await reload;
  expect(blockReason).toMatch(/Запись заблокирована/);
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);
  served=candidate;
  await waiting();await activate();await page.reload();
  expect(await raw()).toBe(saved);
  const result=await page.evaluate(()=>{
   const journal=window.otStockJournal(), purchase=journal.find(t=>t.id==='dev006-backup');
   const stock=window.otStockReport(journal,window.otMaterialCore.read().items);
   return {issues:stock.issues,qty:stock.rows.find(x=>x.id===purchase.materialId).locations[purchase.location],paid:purchase.paid};
  });
  expect(result).toEqual({issues:[],qty:1,paid:false});
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

test('staged wages preserve the legacy budget and prevent old PWA from editing schema 4',async({browser})=>{
 test.setTimeout(50000);
 const prior='0b6ff0af6689adcb002f6f3b9427a5c316a3cd15';
 const old=load(name=>execFileSync('git',['show',prior+':'+name],{cwd:root}));
 const candidate=load(name=>readFileSync(join(root,name)));
 let served=candidate;
 const workScope='/Otkos31-demo/';
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(workScope)?path.slice(workScope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+workScope;
 const order={id:'work-recovery',name:'Синтетический заказ для отката',status:'В работе',parent:null};
 const work={id:'w',orderId:order.id,kind:'accrual',financeCentre:'slopes',name:'Белые откосы',qty:4,unit:'п/м',
  price:1000,amount:4000,done:false,date:'2026-01-02'};
 const budget={id:'plan',orderId:order.id,workId:work.id,kind:'salaryPlan',financeCentre:'slopes',name:work.name,
  qty:4,unit:'п/м',price:150,amount:600,done:false,paid:false,origin:'Автоматически по продаже работ',
  person:'Монтажник',date:'2026-01-02'};
 const initial={schemaVersion:3,devProjectsV1:true,orders:[order],journal:[work,budget]};
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const waiting=async()=>{
  await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
 };
 const activate=async()=>{
  await page.evaluate(async()=>{window.recoveryWorker=(await navigator.serviceWorker.getRegistration()).waiting;
   window.recoveryWorker.postMessage('ACTIVATE_UPDATE');});
  await page.waitForFunction(()=>navigator.serviceWorker.controller===window.recoveryWorker);
 };
 try{
  await page.addInitScript(([k,initial,origin])=>{
   if(location.origin===origin&&localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(initial));
  },[key,initial,new URL(url).origin]);
  await page.goto(url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  expect(JSON.parse(await raw())).toEqual(initial);
  const post=n=>page.evaluate(({n,work})=>{
   const brigade={id:'recovery-crew',name:'Синтетическая бригада',members:[]};
   if(n===1)window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({...window.otDirectoryAPI.read(),brigadesV1:[brigade]}));
   const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:4}],brigadeIds:[brigade.id]});
   return window.otCommitBrigadeStage({plan,work,rate:200,event:{
    id:'recovery-'+n,workId:work.id,brigadeId:brigade.id,qty:2,date:'2026-01-03',
   }});
  },{n,work});
  await post(1);
  const saved=await raw(), db=JSON.parse(saved);
  expect(db.schemaVersion).toBe(4);
  expect(db.journal[1]).toEqual({...budget,stageWageBudgetV1:true});
  expect(db.journal[2]).toMatchObject({stageWageBudgetId:budget.id,amount:400});
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
  const chunks=[];
  for await(const chunk of await download.createReadStream())chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString('utf8')).database).toEqual(db);
  await page.locator('#ot-backup-close').click();

  served=old;
  await waiting();
  const pending=page.waitForEvent('dialog'),click=page.locator('#ot-update-button').click();
  const denied=await pending;
  expect(denied.message()).toMatch(/несовместим.*схем/i);
  await denied.dismiss();await click;
  expect(await raw()).toBe(saved);
  // Also cover an already-switched service worker opening the new journal with old code.
  await activate();
  const alert=page.waitForEvent('dialog'),reload=page.reload();
  const blocked=await alert;
  expect(blocked.message()).toMatch(/Запись заблокирована/);
  await blocked.dismiss();await reload;
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);

  served=candidate;
  await waiting();await activate();await page.reload();
  expect(await raw()).toBe(saved);
  await post(2);
  const summary=await page.evaluate(id=>window.otJointAnalytics(id).summary,order.id);
  expect(summary).toMatchObject({performed:4000,salaryAccrued:800,salaryOwed:800,currentProfit:3200,finalMargin:3200});
  expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

for(const [baselineSha,packageDigest,hasBadge,schema=7,interrupt=false] of [
 ['15ec2a3d1c20c5a0acebb58408c0bd28ff5ff774','003555235c8433d1cf6cfde8fada1ee153e50a2965811bb8d032b7bda7550776',false],
 ['410530c3e2359be2934f78a94ec67f643ca85a29','531fc3861fec3364146defb908541319475231cce12026cb355dfde1b2fbd515',true],
 ['79424114f3d6797fe8185698a12756370d73f481','3a7132b76491499acadfec5b210f9d81f0c341db87ddb695b9ebb0936c181001',true,10],
 ['8b1882e951fb13b3d5729be73fcaa9f4ee6ac1e7','92dd82bf061ffda0786d1db15d767bf30d98b54acc6ce318618b70cfc4d95f02',true,10],
 ['52ecb4c6bfbba42d7a5877d63bffb3363d4e1821','d66a73f405036e2ee4dad3321d19ccb1b0f030a7d4f263df2719579b661d2067',true,10,true],
])test(hasBadge?'TEST '+baselineSha.slice(0,7)+' keeps schema '+schema+' through update, offline and code rollback':'installed TEST identifies the exact active build after upgrade, offline reopening and rollback',async({browser})=>{
 test.setTimeout(50000);
 let initial=hasBadge?JSON.stringify({...fixture,schemaVersion:schema}):bytes, stock=null;
 if(schema===10){
  const model=require('../full-review-import.js'), base=require('./fixtures/review-stock-issue.cjs')();
  const linked=base.db.orders[0],link=linked.reviewStockLinksV1[0];
  const issued=model.issueStockDetail({order:linked,link,ledger:base.ledger,journal:base.db.journal,
   material:{id:base.stock.materialId,unit:'лист',name:'Сэндвич-панель'},unit:{name:'м²',factor:6},date:'2026-01-03'});
  const journal=[base.db.journal[0],issued.entry];
  const returned=model.returnStockDetail({order:linked,link,ledger:issued.ledger,journal,date:'2026-01-04'});
  initial=JSON.stringify({...fixture,schemaVersion:schema,orders:[...fixture.orders,linked],journal:[...fixture.journal,...journal,returned.entry]});
  stock=JSON.stringify(returned.ledger);
 }
 const baselineRead=name=>execFileSync('git',['show',baselineSha+':'+name],{cwd:root});
 const baselineVersion=String(baselineRead('index.html')).match(/window\.otVersion = '([^']+)'/)[1];
 const targetSha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
 // The current packager must produce the existing published TEST byte for byte.
 const productionBaseline=buildTestPwa(baselineRead,{origin:'https://otkos31org.github.io',sha:baselineSha});
 expect(digest(JSON.stringify([...productionBaseline.keys()].sort().map(name=>[name,digest(productionBaseline.get(name))]))))
  .toBe(packageDigest);
 let served,buildFileRequests=0,broken=false,failures=0;
 const server=createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(broken&&name==='index.html'){failures++;res.writeHead(503).end();return;}
  if(name==='BUILD.txt')buildFileRequests++;
  const contents=served?.get(name);
  if(!contents){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(contents);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const context=await browser.newContext({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
 const baseline=buildTestPwa(baselineRead,{origin,sha:baselineSha});
 const candidate=buildTestPwa(name=>readFileSync(join(root,name)),{origin,sha:targetSha});
 const cache=files=>String(files.get('sw.js')).match(/^const CACHE='([^']+)'/)[1];
 const stable=async(page,files)=>{
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await expect.poll(()=>page.evaluate(()=>caches.keys())).toEqual([cache(files)]);
 };
 const update=async page=>{
  const prompt=page.waitForEvent('dialog').then(async d=>{
   expect(d.type()).toBe('confirm');
   expect(d.message()).toContain('Применить обновление');
   await d.accept();
  });
  await Promise.all([page.waitForEvent('load'),prompt,page.locator('#ot-update-button').click()]);
 };
 const badge=page=>page.locator('#ot-test-build');
 const expectBaselineBadge=async page=>{
  if(hasBadge){
   await expect(page.locator('#ot-release-label span')).toHaveText('ТЕСТ · v'+baselineVersion);
   await expect(badge(page)).toHaveAttribute('data-source-sha',baselineSha);
  }else await expect(badge(page)).toHaveCount(0);
 };
 const data=page=>page.evaluate(k=>[localStorage.getItem(k),localStorage.getItem('otRemnantsV1')],key);
 const identity=files=>{
  const {id,start_url,scope,display}=JSON.parse(files.get('manifest.webmanifest'));
  return {id,start_url,scope,display};
 };
 expect(identity(candidate)).toEqual(identity(baseline));
 served=baseline;
 try{
  let page=await context.newPage();
  // Seed the first page only. A lost database must not be silently recreated on relaunch.
  await page.addInitScript(([k,initial,stock,expectedOrigin])=>{
   if(location.origin!==expectedOrigin||localStorage.getItem(k)!==null)return;
   localStorage.setItem(k,initial);
   if(stock!==null)localStorage.setItem('otRemnantsV1',stock);
  },[key,initial,stock,origin]);
  await page.goto(origin);
  await stable(page,baseline);
  await expectBaselineBadge(page);
  expect(await data(page)).toEqual([initial,stock]);
  served=candidate;
  if(interrupt){
   broken=true;
   await page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.getRegistration();
    const failed=new Promise(resolve=>navigator.serviceWorker.addEventListener('message',function onError(e){
     if(e.data?.type==='OT_UPDATE_ERROR'){navigator.serviceWorker.removeEventListener('message',onError);resolve();}
    }));
    await reg.update();await failed;
   });
   expect(failures).toBe(2);
   await expect.poll(()=>page.evaluate(async()=>!(await navigator.serviceWorker.getRegistration()).installing)).toBe(true);
   await page.close();
   await context.setOffline(true);
   page=await context.newPage();await page.goto(origin);
   await expectBaselineBadge(page);
   expect(await data(page)).toEqual([initial,stock]);
   expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
   broken=false;await context.setOffline(false);
  }
  await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
  await expectBaselineBadge(page);
  await update(page);
  await stable(page,candidate);
  await expect(page.locator('#ot-release-label span')).toHaveText('ТЕСТ · v'+newVersion);
  await expect(badge(page)).toHaveText(targetSha.slice(0,7));
  await expect(badge(page)).toHaveAttribute('data-source-sha',targetSha);
  expect(await page.locator('#ot-release-label').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  expect(await data(page)).toEqual([initial,stock]);
  await page.close();

  await context.setOffline(true);
  page=await context.newPage();
  await page.goto(origin);
  await stable(page,candidate);
  await expect(badge(page)).toHaveText(targetSha.slice(0,7));
  const full=page.waitForEvent('dialog').then(async d=>{
   expect(d.message().split('\n').at(-1)).toBe(targetSha);
   await d.dismiss();
  });
  await Promise.all([full,badge(page).click()]);
  expect(buildFileRequests).toBe(0);
  expect(await data(page)).toEqual([initial,stock]);

  await context.setOffline(false);
  served=baseline;
  await update(page);
  await stable(page,baseline);
  await expectBaselineBadge(page);
  expect(await data(page)).toEqual([initial,stock]);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

test('XPS r8 schema 6 configuration survives offline use and rejects the exact schema-5 rollback',async({browser})=>{
 test.setTimeout(50000);
 const baseline='ea672c2bffcd08138fea6be235f0c8e72fd83620';
 const old=load(name=>execFileSync('git',['show',baseline+':'+name],{cwd:root}));
 const candidate=load(name=>readFileSync(join(root,name)));
 const data={...fixture,schemaVersion:6,orders:fixture.orders.map(o=>o.id==='p'?{
  ...o,cuttingSettings:{cutPlanningV1:{useProfile:false},cuttingMaterial:'laminated'},
  windowTypes:[{id:'type',name:'Окно',planned:2,revision:1,geometry:{parts:[{side:'Верхняя',length:1000,depth:200}]}}],
  windowAllocations:[{typeId:'type',projectId:'c',quantity:2,
   variantsV1:[{id:'white',name:'Белые',quantity:1}],variantFinishesV1:{white:'white'}}],
 }:o)};
 let served=candidate;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const measure=()=>page.evaluate(()=>projectMeasurementRows(window.otDatabaseSnapshot(),'c').map(w=>[w.count,w.cuttingMaterial,w.cutPlanningV1.useProfile]));
 try{
  await page.addInitScript(([k,initial,previous])=>{
   if(localStorage.getItem(k)===null){
    localStorage.setItem(k,initial);
    localStorage.setItem(k+'-previous-good',previous);
   }
  },[key,JSON.stringify(data),bytes]);
  await page.goto(url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const saved=await raw();
  expect(await measure()).toEqual([[1,'laminated',false],[1,'white',false]]);
  await context.setOffline(true);
  await page.reload();
  expect(await measure()).toEqual([[1,'laminated',false],[1,'white',false]]);
  await context.setOffline(false);
  served=old;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  const message=page.waitForEvent('dialog');
  const click=page.locator('#ot-update-button').click();
  const rejected=await message;
  expect(rejected.message()).toMatch(/несовместим.*схем/i);
  await rejected.dismiss();await click;
  expect(await raw()).toBe(saved);
  // Even an externally activated old worker must not use the older previous-good copy.
  await page.evaluate(async()=>{
   window.xpsOldWorker=(await navigator.serviceWorker.ready).waiting;
   window.xpsOldWorker.postMessage('ACTIVATE_UPDATE');
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller===window.xpsOldWorker);
  const warning=page.waitForEvent('dialog');
  const reload=page.reload();
  const blocked=await warning;
  expect(blocked.message()).toMatch(/Запись заблокирована/);
  await blocked.dismiss();await reload;
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);
 } finally{
  await context.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('full review import reserves schema 7, retains its backup and blocks exact TEST 31.38 writes',async({browser})=>{
 test.setTimeout(60000);
 const baseline='2502e19b12ec9ed246ccad24e6e6d38a53ed915a';
 const old=load(name=>execFileSync('git',['show',baseline+':'+name],{cwd:root}));
 const candidate=load(name=>readFileSync(join(root,name)));
 const source=require('./fixtures/full-review-synthetic.cjs').withSupplement();
 const originalSource=structuredClone(source);delete originalSource.supplementalGeometryV1;
 const initial=JSON.stringify({...fixture,schemaVersion:6});
 let served=candidate;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true}),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const waitForWorker=async()=>{
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.ready).waiting)).toBe(true);
 };
 const activateWaiting=async()=>{
  await page.evaluate(async()=>{
   window.fullReviewWaitingWorker=(await navigator.serviceWorker.ready).waiting;
   window.fullReviewWaitingWorker.postMessage('ACTIVATE_UPDATE');
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller===window.fullReviewWaitingWorker);
 };
 try{
  await context.addInitScript(([k,initial,expectedOrigin])=>{
   if(location.origin!==expectedOrigin||localStorage.getItem(k)!==null)return;
   localStorage.setItem(k,initial);localStorage.setItem(k+'-previous-good',initial);
  },[key,initial,new URL(url).origin]);
  await page.goto(url);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  expect(await raw()).toBe(initial);
  expect(await page.evaluate(k=>window.otUpdateDataSchema(localStorage.getItem(k)),key)).toBe(6);
  await page.locator('.ot-create-menu > summary').click();
  await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
  const dialog=page.locator('dialog[open]');
  await dialog.getByLabel('JSON расчёта заказа').fill(JSON.stringify(source));
  await dialog.getByRole('button',{name:'Проверить расчёт',exact:true}).click();
  await dialog.getByRole('button',{name:'Добавить проверенные заказы',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  const saved=await raw(),db=JSON.parse(saved),review=db.orders.find(order=>order.fullReviewV1);
  expect(db.schemaVersion).toBe(7);
  expect(await page.evaluate(k=>window.otUpdateDataSchema(localStorage.getItem(k)),key)).toBe(7);
  expect(db.orders.slice(0,fixture.orders.length)).toEqual(fixture.orders);
  expect(db.journal).toEqual(fixture.journal);
  expect(review.fullReviewV1.source).toEqual(originalSource);
  expect(review.fullReviewV1.supplementalGeometryV1).toEqual(source.supplementalGeometryV1);
  expect(review.windowTypes.flatMap(row=>row.sourcePools||[])).toContainEqual(expect.objectContaining({newCount:1,existingCount:1}));
  const previous=await page.evaluate(k=>localStorage.getItem(k+'-previous-good'),key);
  expect(JSON.parse(previous).schemaVersion).toBe(6);
  await page.getByRole('button',{name:'К заказам',exact:true}).click();
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#ot-export').click()]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const external=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(external.database).toEqual(db);
  expect(external.database.orders.find(order=>order.fullReviewV1).fullReviewV1).toEqual(review.fullReviewV1);
  await page.locator('#ot-backup-close').click();
  await context.setOffline(true);await page.reload();
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(db);
  await context.setOffline(false);

  served=old;await waitForWorker();
  const pending=page.waitForEvent('dialog'),click=page.locator('#ot-update-button').click();
  const rejected=await pending;
  expect(rejected.message()).toMatch(/несовместим.*схем/i);
  await rejected.dismiss();await click;
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(k=>localStorage.getItem(k+'-previous-good'),key)).toBe(previous);

  // An old page activated outside the update UI must also refuse to overwrite schema 7.
  await activateWaiting();
  const alert=page.waitForEvent('dialog'),reload=page.reload();
  const blocked=await alert;expect(blocked.message()).toMatch(/Запись заблокирована/);
  await blocked.dismiss();await reload;
  await expect(page.locator('#ot-release-label span')).toHaveText('v127-preview31.38.0');
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otStockJournal())).toEqual([]);
  const writeError=await page.evaluate(()=>{
   try{
    window.otAddStockPurchase({id:'blocked-legacy-write',kind:'purchase',name:'Синтетическая проверка записи',
     materialId:'synthetic-material',qty:1,unit:'шт.',amount:1,done:false,paid:false,stockReceived:false,
     location:'Синтетический склад',date:'2026-01-03'});
    return '';
   }catch(error){return error.message;}
  });
  expect(writeError).toMatch(/Требуется восстановление/);
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(k=>localStorage.getItem(k+'-previous-good'),key)).toBe(previous);

  served=candidate;await waitForWorker();await activateWaiting();await page.reload();
  await expect(page.locator('#ot-release-label span')).toHaveText('v'+newVersion);
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(db);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

for(const schema of [8,9,10])test('schema '+schema+' keeps the numbered detail in backup and rejects exact schema-'+(schema-1)+' rollback',async({browser})=>{
 test.setTimeout(45000);
 const baseline={8:'410530c3e2359be2934f78a94ec67f643ca85a29',9:'28dedca620046c326d9af646ba772bcb044faaa4',10:'f791e3945c234c1a4c87c89e54ba5b3f66107a6a'}[schema];
 const old=load(name=>execFileSync('git',['show',baseline+':'+name],{cwd:root}));
 const candidate=load(name=>readFileSync(join(root,name)));
 const model=require('../full-review-import.js'),order=model.preview(require('./fixtures/full-review-synthetic.cjs').withSupplement()).order;
 const target=model.stockTargets(order).targets[1];
 const materialId='material:сэндвич-панель',catalog=[{id:materialId}];
 const piece={key:'linked-ready-piece',number:7,materialId,location:'Основной склад',width:600,height:100,status:'available',color:'basalt'};
 const linked=model.changeStockLink({order,orders:[order],catalog,ledger:{items:[piece]},targetId:target.id,stockKey:piece.key});
 const issued=schema>=9?model.issueStockDetail({order:linked.order,link:linked.order.reviewStockLinksV1[0],ledger:linked.ledger,journal:[],
  material:{id:materialId,unit:'лист',name:'Сэндвич-панель'},unit:{name:'м²',factor:6},date:'2026-01-03'}):null;
 const base=require('./fixtures/review-stock-issue.cjs')();
 const journal=issued?[base.db.journal[0],issued.entry]:[];
 const returned=schema===10?model.returnStockDetail({order:linked.order,link:linked.order.reviewStockLinksV1[0],ledger:issued.ledger,journal,date:'2026-01-04'}):null;
 if(returned)journal.push(returned.entry);
 const db={schemaVersion:schema,devProjectsV1:true,orders:[linked.order],journal};
 const stockKey='otRemnantsV1',initial=JSON.stringify(db),stock=JSON.stringify(returned?.ledger??issued?.ledger??linked.ledger);
 let served=candidate;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const state=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[key,stockKey]);
 try{
  await page.addInitScript(({key,stockKey,initial,stock,origin})=>{
   if(location.origin===origin&&localStorage.getItem(key)===null){localStorage.setItem(key,initial);localStorage.setItem(stockKey,stock);}
  },{key,stockKey,initial,stock,origin:new URL(url).origin});
  await page.goto(url);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  expect(await page.evaluate(k=>window.otUpdateDataSchema(localStorage.getItem(k)),key)).toBe(schema);
  await context.setOffline(true);await page.reload();
  expect(await state()).toEqual([initial,stock]);await context.setOffline(false);
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.locator('#ot-export').click()]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const exported=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(exported.database).toEqual(db);
  expect(exported.version).toBe(3);
  expect(JSON.stringify(exported.cuttingLedger)).toBe(stock);
  await page.locator('#ot-backup-close').click();
  const restoredContext=await browser.newContext();
  try{
   const restored=await restoredContext.newPage();await restored.goto(url);
   await restored.locator('#ot-backup-button').click();
   const malformed={...exported,cuttingLedger:{items:[]}};
   await restored.locator('#ot-import-file').setInputFiles({name:'invalid-stock.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(malformed))});
   await expect(restored.locator('#ot-backup-message')).toContainText('Копия не содержит соответствующую складскую деталь заказа');
   expect(await restored.evaluate(k=>localStorage.getItem(k),stockKey)).toBeNull();
   restored.once('dialog',d=>d.accept());
   await restored.locator('#ot-import-file').setInputFiles({name:'stock-backup.json',mimeType:'application/json',buffer:Buffer.concat(chunks)});
   await expect.poll(()=>restored.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[key,stockKey])).toEqual([initial,stock]);
  }finally{await restoredContext.close();}
  served=old;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  const pending=page.waitForEvent('dialog',{timeout:5000}),click=page.locator('#ot-update-button').click(),rejected=await pending;
  expect(rejected.message()).toMatch(/несовместим.*схем/i);await rejected.dismiss();await click;
  expect(await state()).toEqual([initial,stock]);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

test('replacement crew payments survive restore and reject the schema-10 reader that reopens their debt',async({browser})=>{
 test.setTimeout(45000);
 const base='5f2a0801b653aa047e631b6d1295fc5a730c5399';
 const old=load(name=>process.env.OTKOS_CREW_PREVIOUS_DIR?readFileSync(join(process.env.OTKOS_CREW_PREVIOUS_DIR,name)):
  execFileSync('git',['show',base+':'+name],{cwd:root,maxBuffer:4*1024*1024}));
 const current=load(name=>readFileSync(join(root,name)));
 const date='2026-01-03',orderId='o',person='Бригада: Б';
 const work={id:'w',kind:'accrual',orderId,qty:2,unit:'п/м',name:'Откосы',amount:2000,price:1000,done:false,date,
  wageRecipient:'Бригада: А',brigadeName:'А',brigadeMembers:['А1','А2'],brigadeSplitMode:'equal'};
 const wage={id:'wage',kind:'salaryPlan',orderId,workId:'w',stageId:'s',date,name:work.name,person,
  brigadeId:'b',brigadeMembers:['Б1'],qty:1,unit:work.unit,price:200,amount:200,done:true,paid:false};
 const payment={id:'paid',kind:'salaryPay',orderId,date,person,account:'Наличные',amount:125.75,paid:true,done:true,
  stageWageIdV1:wage.id,brigadeAllocation:{unallocated:12575,advance:0,members:[]}};
 const db={schemaVersion:6,devProjectsV1:true,orders:[{id:orderId,name:'Учебный',status:'В работе',date,parent:null}],
  journal:[work,wage,payment]};
 let served=current;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 try{
  await page.goto(url);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const legacy={format:'otkos31-backup',version:2,database:db,wageTariffs:[],directories:{},treeUI:{}};
  await page.locator('#ot-backup-button').click();
  page.once('dialog',d=>d.accept());
  // Import commits storage before its automatic reload. Wait for that load
  // before requesting another navigation or switching the context offline.
  await Promise.all([page.waitForEvent('load',{timeout:15000}),
   page.locator('#ot-import-file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))})]);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await expect.poll(read).toEqual({...db,schemaVersion:11});
  await context.setOffline(true);await page.reload();
  const state=await read();
  expect(await page.evaluate(()=>window.otFinancialSummary('o'))).toMatchObject({salaryAccrued:200,salaryPaid:125.75,salaryOwed:74.25});
  await context.setOffline(false);
  served=old;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  const prompt=page.waitForEvent('dialog',{timeout:5000}),click=page.locator('#ot-update-button').click(),dialog=await prompt;
  expect(dialog.message()).toMatch(/несовместим.*схем/i);await dialog.dismiss();await click;
  expect(await read()).toEqual(state);
  expect(await page.evaluate(()=>window.otVersion)).toBe(newVersion);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

test('DEV-006 exact 31.50.14–17 and candidate rollback preserve the schema 11 journal',async({browser})=>{
 test.setTimeout(75000);
 const refs=[
  ['31.50.14','f6da6e290dfa319716566d1d834fce9644e53669'],
  ['31.50.15','4e1da3dba965259d9e38c256a05535f36eccb6c4'],
  ['31.50.16','8fbe53fba0c5cefeb89fc69c090e1400ef096c45'],
  ['31.50.17','36ab77da741a243d38c6a6f4586eeb6aba992b3d']
 ];
 const versions=refs.map(([v,sha])=>{
  // Modern index.html exceeds the default 1 MiB child-process buffer.
  const assets=load(name=>execFileSync('git',['show',sha+':'+name],{cwd:root,maxBuffer:16*1024*1024}));
  expect(String(assets.get('index.html'))).toContain("window.otVersion = '127-preview"+v+"';");
  return {assets,version:'127-preview'+v};
 });
 const [old,previous,calculator,dev]=versions;
 const candidate={assets:load(name=>readFileSync(join(root,name))),version:newVersion};
 const workScope='/Otkos31-demo/';
 let served=previous.assets;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(workScope)?path.slice(workScope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});
  res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+workScope;
 const order={id:'exact-rollback',name:'Учебный заказ',parent:null,status:'В работе'};
 const brigade={id:'exact-crew',name:'Учебная',members:['Учебный монтажник']};
 const work={id:'exact-work',orderId:order.id,kind:'accrual',name:'Откосы',amount:2000,qty:2,unit:'п/м',
  price:1000,done:false,date:'2026-01-03',wageRecipient:'Бригада: '+brigade.name,brigadeMembers:brigade.members,
  brigadeSplitMode:'equal',wageRateOverride:200};
 const initial={schemaVersion:11,devProjectsV1:true,orders:[order],journal:[work]};
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const version=async value=>{
  await expect(page.locator('#ot-release-label span')).toHaveText('v'+value);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 };
 const toggle=async target=>{
  served=target.assets;
  const pending=page.waitForEvent('dialog'),click=page.locator('#ot-update-button').click();
  const dialog=await pending;
  expect(dialog.type()).toBe('confirm');expect(dialog.message()).toContain('Применить обновление');
  await dialog.accept();await click;await version(target.version);
 };
 try{
  await page.addInitScript(({key,initial,brigade,origin})=>{
   if(location.origin!==origin||localStorage.getItem(key)!==null)return;
   localStorage.setItem(key,JSON.stringify(initial));
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({brigadesV1:[brigade]}));
  },{key,initial,brigade,origin:new URL(url).origin});
  await page.goto(url);await version(previous.version);
  const original=await raw();expect(JSON.parse(original)).toEqual(initial);
  await toggle(old);expect(await raw()).toBe(original);
  await toggle(candidate);expect(await raw()).toBe(original);
  await page.evaluate(({work,brigade})=>{
   const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:brigade.id,qty:2}],brigadeIds:[brigade.id]});
   window.otCommitBrigadeStage({plan,work,brigade,rate:200,event:{
    id:'exact-stage',workId:work.id,brigadeId:brigade.id,qty:1,date:'2026-01-03'
   },payment:{account:window.otAccountRegistry.options()[0].id,amount:50}});
  },{work,brigade});
  const saved=await raw(),db=JSON.parse(saved);
  expect(db.schemaVersion).toBe(11);
  expect(db.journal.filter(t=>t.kind==='salaryPlan'&&t.stageId)).toHaveLength(1);
  expect(db.journal.filter(t=>t.kind==='salaryPay')).toMatchObject([{amount:50}]);
  await toggle(dev);expect(await raw()).toBe(saved);
  await toggle(calculator);expect(await raw()).toBe(saved);
  await toggle(candidate);expect(await raw()).toBe(saved);
  await toggle(previous);
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otJournalIntegrity(window.otDatabaseSnapshot()))).toEqual([]);
  expect(await page.evaluate(id=>window.otFinancialSummary(id),order.id)).toMatchObject({performed:1000,salaryAccrued:200,salaryPaid:50,salaryOwed:150,currentProfit:800});
  await context.setOffline(true);await page.reload();await version(previous.version);
  expect(await raw()).toBe(saved);
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(db);
  await context.setOffline(false);await toggle(candidate);
  expect(await raw()).toBe(saved);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});

test('DEV-006 order-specific expense survives offline and blocks a pooled-stock rollback',async({browser})=>{
 test.setTimeout(60000);
 const base='82dc21ec9e1c84d55deda6d984c8581ec52a3d28';
 const old=load(name=>execFileSync('git',['show',base+':'+name],{cwd:root,maxBuffer:4*1024*1024}));
 const current=load(name=>readFileSync(join(root,name)));
 let served=current;
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const name=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!served.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[name.split('.').at(-1)],'cache-control':'no-store'});res.end(served.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const context=await browser.newContext(),page=await context.newPage();
 const url='http://127.0.0.1:'+server.address().port+scope;
 const read=()=>page.evaluate(k=>localStorage.getItem(k),key);
 try{
  await page.addInitScript(key=>{
   if(localStorage.getItem(key)!=null)return;
   const m={id:'s',name:'Подоконник ПВХ',unit:'м²'},date='2026-01-03';
   const orders=['a','b'].map(id=>({id,name:'Заказ '+id,date,status:'В работе',parent:null}));
   const journal=orders.map(({id},index)=>{
    const price=index?300:100;
    return {id:'p'+id,kind:'purchase',orderId:null,procurementOrderIdV1:id,materialId:m.id,unit:m.unit,name:m.name,
     qty:2,price,amount:2*price,done:false,paid:false,stockReceived:true,stockReceivedOn:date,account:'Наличные',
     location:'Основной склад',counterparty:'Учебный поставщик',date};
   });
   localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[m]}));
   localStorage.setItem(key,JSON.stringify({schemaVersion:11,devProjectsV1:true,orders,journal}));
  },key);
  await page.goto(url);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const initial=JSON.parse(await read());
  expect(initial.schemaVersion).toBe(11);
  await page.evaluate(()=>window.otPostStockOut({id:'s1',orderId:'a',materialId:'s',qty:2,unit:'м²',
   location:'Основной склад',date:'2026-01-03'}));
  const raw=await read(),db=JSON.parse(raw);
  expect(db.schemaVersion).toBe(12);
  expect(db.journal.slice(0,2)).toEqual(initial.journal);
  expect(db.journal.at(-1)).toMatchObject({orderStockCostV1:true,stockCost:200});
  expect(await page.evaluate(raw=>window.otUpdateDataSchema(raw),raw)).toBe(12);
  await context.setOffline(true);await page.reload();
  expect(await read()).toBe(raw);
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(db);
  await context.setOffline(false);
  served=old;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  const prompt=page.waitForEvent('dialog',{timeout:5000}),click=page.locator('#ot-update-button').click(),dialog=await prompt;
  expect(dialog.message()).toMatch(/несовместим.*схем/i);await dialog.dismiss();await click;
  expect(await read()).toBe(raw);
  expect(await page.evaluate(()=>window.otVersion)).toBe(newVersion);
 }finally{
  await context.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});
