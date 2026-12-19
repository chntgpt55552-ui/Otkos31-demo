'use strict';
const {test,expect}=require('@playwright/test');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {buildTestPwa}=require('../scripts/package-test-pwa.cjs');
const primary='otkos31_orders_alzex_one_journal_v1',backup='otkos31-update-backup-v1';
const sha='a'.repeat(40);
const empty={schemaVersion:12,devProjectsV1:true,orders:[{id:'p',parent:null,name:'Учебный проект',status:'В работе'}],journal:[]};
const payment={id:'a',orderId:'p',kind:'payment',amount:5000,qty:1,unit:'шт.',price:5000,date:'2026-03-08',account:'Наличные',paid:true,done:true};
const current=JSON.stringify({...empty,journal:[payment]});
const prior=JSON.stringify({format:2,version:'127-preview31.50.42',createdAt:'2026-03-08T12:00:00Z',entries:[[primary,JSON.stringify(empty)]]});
const read=page=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[primary,backup]);

async function site(page,check){
 let files;
 const server=createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(!files.has(name)){res.writeHead(404).end();return;}
  res.writeHead(200,{'cache-control':'no-store','content-type':name.endsWith('.js')?'application/javascript':name.endsWith('.html')?'text/html':'application/octet-stream'});
  res.end(files.get(name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  const serve=id=>{files=buildTestPwa(name=>readFileSync(join(__dirname,'..',name)),{origin,sha:id});};
  serve(sha);
  await page.addInitScript(([k,db,b,copy])=>{
   if(localStorage.getItem(k)===null){localStorage.setItem(k,db);localStorage.setItem(b,copy);}
  },[primary,current,backup,prior]);
  await page.goto(origin+'/');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await check(serve,origin);
 }finally{server.closeAllConnections();server.close();}
}

test('Старая копия показывает версию и дату. Отмена сохраняет журнал и сам снимок',async({page})=>{
 await site(page,async()=>{
  await page.locator('#ot-backup-button').click();
  const restore=page.locator('#ot-update-restore');
  for(const field of ['31.50.42','08.03.2026'])await expect(restore).toContainText(field);
  const pending=page.waitForEvent('dialog');
  const click=restore.click();
  const dialog=await pending;
  await dialog.dismiss();await click;
  expect(dialog.type()).toBe('confirm');
  for(const field of ['31.50.42','08.03.2026','более раннего обновления'])expect(dialog.message()).toContain(field);
  await expect(restore).toBeEnabled();
  expect(await read(page)).toEqual([current,prior]);
 });
});

test('При закрытии с ожидающим обновлением снимок содержит последнюю запись и SHA исходной сборки',async({page,context})=>{
 await site(page,async(serve,origin)=>{
  const version=await page.evaluate(()=>window.otVersion);
  const next='b'.repeat(40);
  serve(next);
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect(page.locator('#ot-update-button')).toHaveText('Обновить',{timeout:15000});
  const latest=JSON.stringify({...empty,journal:[payment,{...payment,id:'b',amount:300,price:300}]});
  // A later durable write must win over the page's original in-memory copy.
  await page.evaluate(([k,db])=>localStorage.setItem(k,db),[primary,latest]);
  expect(await read(page)).toEqual([latest,prior]);
  await page.close();
  const reopened=await context.newPage();
  await context.setOffline(true);
  await reopened.goto(origin+'/');
  await expect(reopened.locator('#ot-test-build')).toHaveAttribute('data-source-sha',next);
  const [stored,raw]=await read(reopened);
  expect(stored).toBe(latest);
  const copy=JSON.parse(raw);
  expect(copy).toMatchObject({version,sourceSha:sha,reason:'waiting'});
  expect(new Map(copy.entries).get(primary)).toBe(latest);
 });
});
