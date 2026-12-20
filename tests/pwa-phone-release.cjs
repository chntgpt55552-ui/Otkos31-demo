const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {chromium}=require('playwright');

const former='7bc369604ce7421af1fe75a1e6351ab5af6817b2';
const legacyDir=process.env.OTKOS_PHONE_PREVIOUS_DIR;
const scope=process.env.OTKOS_PHONE_SCOPE||'/Otkos31-test/';
const readOld=file=>legacyDir?fs.readFileSync(join(legacyDir,file)):execFileSync('git',['show',former+':'+file]);
const version=html=>String(html).match(/window\.otVersion = '([^']+)'/)[1];
const currentVersion=version(fs.readFileSync('index.html'));
const oldVersion=version(readOld('index.html'));
const key='otkos31_orders_alzex_one_journal_v1';
const backup='otkos31-update-backup-v1';
const saved={schemaVersion:1,devProjectsV1:true,orders:[{id:'safe-fixture',name:'Объект для обновления',parent:null,status:'В работе',date:new Date().toLocaleDateString('sv-SE'),phoneTest:{unknown:'preserve'}}],
 journal:[{id:'fixture-payment',orderId:'safe-fixture',kind:'payment',amount:42,done:true,paid:true,account:'Наличные',date:'2026-12-01'}]};
const types={js:'application/javascript',html:'text/html',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};

async function run(){
 let previous=true;
 const cache=new Map();
 const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path.startsWith(scope)?path.slice(scope.length)||'index.html':'';
  if(!/^[\w.-]+$/.test(file)){res.writeHead(404).end();return;}
  try{
   if(previous&&!cache.has(file))cache.set(file,readOld(file));
   const bytes=previous?cache.get(file):fs.readFileSync(file);
   res.writeHead(200,{'content-type':types[file.split('.').at(-1)]||'application/octet-stream','cache-control':'no-store'}).end(bytes);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  const messages=[];
  page.on('dialog',async d=>{messages.push(d.message());await d.accept();});
  const url='http://127.0.0.1:'+server.address().port+scope;
  await page.addInitScript(([k,initial])=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,initial);},[key,JSON.stringify(saved)]);
  await page.goto(url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert.equal(await page.evaluate(()=>window.otVersion),oldVersion);
  previous=false;
  await page.locator('#ot-update-button').click();
  await page.waitForFunction(v=>window.otVersion===v,currentVersion, {timeout:30000});
  const db=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.deepEqual(await db(),saved);
  const snapshot=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),backup);
  assert.equal(snapshot.version,oldVersion);
  assert.deepEqual(JSON.parse(snapshot.entries.find(([k])=>k===key)[1]),saved);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(v=>window.otVersion===v,currentVersion);
  assert.deepEqual(await db(),saved);
  await page.locator('[data-orders-open="safe-fixture"]').click();
  await page.getByRole('tab',{name:'Расчёт',exact:true}).click();
  assert.equal(await page.getByRole('tab',{name:'Расчёт',exact:true}).getAttribute('aria-selected'),'true');
  await page.getByRole('tab',{name:'Обзор',exact:true}).click();
  assert.equal(await page.locator('#ot-order-card').getByRole('tab').count(),7);
  await page.getByRole('button',{name:'Замеры и раскрой',exact:true}).click();
  await page.getByRole('button',{name:'Открыть раскрой и плановые затраты',exact:true}).click();
  assert.ok(await page.locator('dialog[data-order-planning][open]').isVisible());
  assert.ok(messages.some(x=>x.includes('Применить обновление')));
  console.log(oldVersion+' → '+currentVersion+' '+scope+': резервная копия, исходный журнал, офлайн и новые экраны проверены.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
