const {test,expect,chromium}=require('@playwright/test');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {createServer}=require('node:http');
const {join,resolve}=require('node:path');
const {buildTestPwa}=require('../scripts/package-test-pwa.cjs');
const previousSha='d19313deb74706fd500309fd6a27b080b5bce0b9';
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
