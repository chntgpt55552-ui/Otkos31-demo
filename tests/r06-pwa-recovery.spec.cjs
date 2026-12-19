'use strict';
const {test,expect}=require('@playwright/test');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const database='otkos31_orders_alzex_one_journal_v1';
const backup='otkos31-update-backup-v1';
const fixture=JSON.stringify({...require('./fixtures/calc-ui-r04.json'),schemaVersion:12});
const worker=readFileSync(join(root,'sw.js'),'utf8');
const assets=JSON.parse(worker.match(/^const ASSETS=([\s\S]*?);\n/m)[1]);
const cached=worker.match(/^const CACHE='([^']+)'/)[1];
async function site(page,intercept,check){
 const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const name=url.pathname.slice(1)||'index.html';
  if(name!=='sw.js'&&!assets.some(([path])=>path===name||path==='./'&&name==='index.html')){
   res.writeHead(404).end();return;
  }
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html':'application/octet-stream');
  if(intercept(name,req.headers['sec-fetch-dest']==='empty',url,res))return;
  res.end(readFileSync(join(root,name)));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port+'/';
 try{
  await page.addInitScript(([k,db,b])=>{
   if(!sessionStorage.started){
    localStorage.setItem(k,db);localStorage.setItem(b,'prior snapshot');sessionStorage.started='1';
   }
  },[database,fixture,backup]);
  await page.goto(origin);
  await check();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:8000});
  expect(await page.evaluate(async k=>(await(await caches.open(k)).keys()).length,cached)).toBe(assets.length);
  await page.context().setOffline(true);await page.reload();
  await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
  expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[database,backup])).toEqual([fixture,'prior snapshot']);
 }finally{server.closeAllConnections();server.close();}
}

test('Registration rejected on first load can be retried from the same tab',async({page})=>{
 let offline=true;
 await site(page,(name,_,url,res)=>{
  if(offline&&name==='sw.js'){res.writeHead(503).end();return true;}
 },async()=>{
  const button=page.locator('#ot-update-button');
  await expect(button).toHaveText('Повторить');
  offline=false;
  const messages=[];page.on('dialog',async d=>{messages.push(d.message());await d.dismiss();});
  await button.click();
  await expect(button).toHaveText('↻');
  await expect(button).toBeEnabled();
  expect(messages.some(m=>/Ошибка|отмен|Обновление:|Применить/.test(m))).toBe(false);
 });
});

test('Interrupted initial install reuses only verified files and resumes online',async({page})=>{
 let broken=true,attempts=0,kept=0,repaired=0;
 await site(page,(name,asset,url,res)=>{
  if(!asset)return;
  if(name==='icon-512.png')kept++;
  if(name==='index.html')repaired++;
  if(broken&&name==='pwa-update.js'){attempts++;res.end('corrupted');return true;}
 },async()=>{
  await expect(page.locator('#ot-update-button')).toHaveText('Повторить',{timeout:9000});
  expect(attempts).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(false);
  await page.evaluate(async k=>{
   const cache=await caches.open(k);
   await cache.put('./',new Response('stale'));
  },cached);
  broken=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 });
 expect(kept).toBe(1);expect(repaired).toBe(2);
});

test('A stalled response body is aborted and retried with the release key',async({page})=>{
 let retries=0,stalled=false;
 await site(page,(name,asset,url,res)=>{
  if(name!=='icon-512.png'||!asset)return;
  if(url.searchParams.get('ot_release')===cached){retries++;return;}
  stalled=true;res.write('incomplete');return true;
 },async()=>{
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:21000});
 });
 expect(stalled).toBe(true);expect(retries).toBe(1);
});

test('First install can recover automatically but never spins on a broken build',async({page})=>{
 let requests=0;
 await site(page,(name,asset,url,res)=>{
  if(name==='sw.js'&&++requests<=2){res.writeHead(503).end();return true;}
 },async()=>{
  await expect.poll(()=>requests).toBe(2);
  await expect(page.locator('#ot-update-button')).toHaveText('Повторить');
  // One bounded retry. A reconnect grants another attempt, even after both failures.
  await page.waitForTimeout(1700);
  expect(requests).toBe(2);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 });
 expect(requests).toBe(3);
});

test('A damaged candidate never replaces a working offline shell or the saved snapshot',async({page})=>{
 let broken=false;
 await site(page,(name,asset,url,res)=>{
  if(!broken||name!=='sw.js')return;
  // A new release with a different expected index hash and no matching server bytes.
  res.end(worker.replace(cached,cached+'-bad').replace(assets[0][1],assets[1][1]));return true;
 },async()=>{
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  broken=true;
  await page.evaluate(async()=>{
   window.originalController=navigator.serviceWorker.controller;
   const reg=await navigator.serviceWorker.getRegistration();
   await reg.update();
  });
  await expect(page.locator('#ot-update-button')).toHaveText('Повторить');
  expect(await page.evaluate(async()=>{
   const r=await navigator.serviceWorker.getRegistration();
   return r.active===window.originalController && !r.waiting && !r.installing;
  })).toBe(true);
 });
});
