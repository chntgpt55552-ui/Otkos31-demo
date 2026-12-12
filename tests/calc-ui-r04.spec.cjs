const {test,expect}=require('@playwright/test');
const {createServer}=require('node:http');
const {execFileSync}=require('node:child_process');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {buildTestPwa}=require('../scripts/package-test-pwa.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
const key='otkos31_orders_alzex_one_journal_v1';
const home='http://127.0.0.1:8080/';
const db=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('button',{name:'Открыть КП №4',exact:true}).click();
 return page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
}
for(const width of [320,390,430]){
 test('CALC UI R04: independent commercial draft on '+width+'px',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height:800});
  await page.addInitScript(([k,initial])=>{
   if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(initial));
  },[key,fixture]);
  await page.goto(home);
  let dialog=await open(page);
  const readMetric=(name,value)=>expect(dialog.locator('[data-quote-plan-metric="'+name+'"]')).toContainText(value);
  await readMetric('quote',/2\s525,00/);
  await readMetric('linear','16,50');
  await readMetric('measured','14,50');
  await readMetric('cost',/1\s100,00/);
  await readMetric('fee','252,50');
  await readMetric('profit',/1\s172,50/);
  await readMetric('margin','46.44');
  const before=await db(page);
  const row=()=>dialog.locator('[data-quote-draft] > details').filter({has:page.locator('summary').filter({hasText:'Белые откосы'})});
  await row().locator('summary').click();
  await row().getByLabel('Количество',{exact:true}).fill('11,25');
  await readMetric('quote',/2\s625,00/);
  await readMetric('linear','17,50');
  await readMetric('measured','14,50');
  await readMetric('cost',/1\s100,00/);
  await readMetric('fee','262,50');
  await readMetric('profit',/1\s262,50/);
  await readMetric('margin','48.10');
  expect(await db(page)).toEqual(before);
  await row().getByLabel('Количество',{exact:true}).fill('не число');
  await expect(dialog.locator('[data-quote-state]')).toContainText('Проверьте черновик');
  await expect(dialog.locator('[data-quote-plan-metric]')).toHaveCount(0);
  await row().getByLabel('Количество',{exact:true}).fill('11.25');
  await readMetric('quote',/2\s625,00/);
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await row().getByLabel('Количество',{exact:true}).evaluate(el=>{
   const field=el.getBoundingClientRect(), body=el.closest('.ot-planning-body').getBoundingClientRect();
   return field.width>0&&field.height>=48&&field.left>=body.left&&field.right<=body.right+1;
  })).toBe(true);
  await page.goBack();
  await page.goto(home);
  dialog=await open(page);
  await readMetric('quote',/2\s525,00/);
  await row().locator('summary').click();
  await row().getByLabel('Количество',{exact:true}).fill('11,25');
  await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
  await page.goto(home);
  dialog=await open(page);
  await readMetric('quote',/2\s625,00/);
  await readMetric('measured','14,50');
  const after=await db(page);
  expect(after.journal).toEqual(before.journal);
  for(const field of ['windowTypes','importedSillsV1','importedCostsV1','quoteVersionsV1']){
   expect(after.orders[0][field]).toEqual(before.orders[0][field]);
  }
  expect(after.orders[0].quoteDraftsV1.simple[0][2]).toBe(11.25);
  expect(errors).toEqual([]);
 });
}

const baseline = {
 schemaVersion: 1, devProjectsV1: true,
 orders: [{id:'retained', name:'Существующий учебный заказ', parent:null, status:'В работе', extra:{keep:42}}],
 journal: [{id:'retained-payment', orderId:'retained', kind:'payment', amount:42, done:true, paid:true, account:'Наличные', date:'2026-12-01'}],
 projectTrash: [{order:{id:'retained-trash', name:'Сохранить корзину', parent:null}, date:'2026-12-02'}]
};
const backupKey=key+'-previous-good';
const updateBackupKey='otkos31-update-backup-v1';
const launcher=page=>page.locator('#ot-test-add-r04');
const snapshot=page=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[key,backupKey,updateBackupKey]);
async function seed(page, raw, backup=JSON.stringify(baseline)){
 await page.addInitScript(([k,b,u,p,s])=>{
  if(sessionStorage.getItem('r04-seeded'))return;
  if(p!==null)localStorage.setItem(k,p);
  localStorage.setItem(b,s);
  localStorage.setItem(u,'existing-update-snapshot');
  sessionStorage.setItem('r04-seeded','true');
 },[key,backupKey,updateBackupKey,raw,backup]);
}
async function serveTest(startsWithPrevious=false){
 const currentSha='a'.repeat(40);
 const previousSha='15ec2a3d1c20c5a0acebb58408c0bd28ff5ff774';
 const repo=join(__dirname,'..');
 let active;
 const server=createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const bytes=active.get(file);
  if(bytes===undefined){res.writeHead(404).end();return;}
  const types={html:'text/html; charset=utf-8',js:'application/javascript',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png',txt:'text/plain'};
  res.writeHead(200,{'content-type':types[file.split('.').at(-1)],'cache-control':'no-store'}).end(bytes);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const candidate=buildTestPwa(name=>readFileSync(join(repo,name)),{sha:currentSha,origin});
 const fromCommit=sha=>buildTestPwa(name=>execFileSync('git',['show',sha+':'+name],{cwd:repo,maxBuffer:4*1024*1024}),{sha,origin});
 active=startsWithPrevious ? fromCommit(previousSha) : candidate;
 return {url:origin+'/',update:()=>{active=candidate},switchTo:sha=>{active=fromCommit(sha)},close:()=>new Promise(resolve=>server.close(resolve))};
}

test('packaged TEST adds exactly one R04 after a same-version update and opens it offline',{tag:'@r04-release'},async({page,context})=>{
 const release=await serveTest(true);
 try{
  await page.setViewportSize({width:320,height:800});
  await seed(page,JSON.stringify(baseline));
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.goto(release.url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await expect(launcher(page)).toHaveCount(0);
  release.update();
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText('aaaaaaa',{timeout:30000});
  await expect(launcher(page)).toBeVisible();
  const before=await snapshot(page);
  expect(JSON.parse(before[0])).toEqual(baseline);
  await launcher(page).click();
  await expect(page.locator('#ot-order-card')).toContainText('Учебный расчёт R04');
  const [stored,...backups]=await snapshot(page);
  const {orders,...unchanged}=JSON.parse(stored);
  expect(backups).toEqual(before.slice(1));
  expect({...unchanged,orders:orders.slice(0,1)}).toEqual(baseline);
  expect(orders.slice(1)).toEqual([{...fixture.orders[0],testFixtureR04V1:true}]);
  // A repeat must preserve the order, including edits, not re-read fixture values.
  await page.locator('#ot-order-card').getByRole('button',{name:'Открыть КП №4',exact:true}).click();
  const quote=page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
  const row=quote.locator('[data-quote-draft] > details').filter({hasText:'Белые откосы'});
  await row.locator('summary').click();
  await row.getByLabel('Количество',{exact:true}).fill('11,25');
  await quote.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
  const edited=await snapshot(page);
  expect(JSON.parse(edited[0]).orders.at(-1).quoteDraftsV1.simple[0][2]).toBe(11.25);
  await context.setOffline(true);
  await page.goto(release.url);
  await launcher(page).click();
  await expect(page.locator('#ot-order-card')).toContainText('Учебный расчёт R04');
  expect(await snapshot(page)).toEqual(edited);
  expect(errors).toEqual([]);
 }finally{
  await context.setOffline(false);
  await release.close();
 }
});

test('packaged TEST rolls back to compatible code without removing schema-6 orders',{tag:'@r04-release'},async({page})=>{
 const release=await serveTest();
 const compatible='100507f8fd1208247529fc0132fc27f187fb32cd';
 try{
  await seed(page,JSON.stringify({...baseline,schemaVersion:6}));
  page.on('dialog',dialog=>dialog.accept());
  await page.goto(release.url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await launcher(page).click();
  await expect(page.locator('#ot-order-card')).toContainText('Учебный расчёт R04');
  await page.goto(release.url);
  const before=await snapshot(page);
  expect(JSON.parse(before[0]).schemaVersion).toBe(6);
  release.switchTo(compatible);
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText(compatible.slice(0,7),{timeout:30000});
  await expect(launcher(page)).toHaveCount(0);
  expect((await snapshot(page)).slice(0,2)).toEqual(before.slice(0,2));
  await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
 }finally{await release.close();}
});

for(const [name, raw, stale] of [
 ['foreign ID collision',JSON.stringify({...baseline,orders:[...baseline.orders,{...baseline.orders[0],id:'calc-ui-r04'}]})],
 ['order in trash',JSON.stringify({...baseline,projectTrash:[{order:fixture.orders[0]}]})],
 ['damaged primary','{bad'],
 ['backup-only storage',null],
 ['different tab changed the primary',JSON.stringify(baseline),true],
]){
 test('packaged TEST refuses R04 on '+name,{tag:'@r04-release'},async({page})=>{
  const release=await serveTest();
  try{
   await seed(page,raw);
   page.on('dialog',dialog=>dialog.dismiss());
   await page.goto(release.url);
   if(stale){
    await page.evaluate(k=>{const current=JSON.parse(localStorage.getItem(k));current.unrelated='newer';localStorage.setItem(k,JSON.stringify(current));},key);
   }
   const before=await snapshot(page);
   await launcher(page).click();
   await expect(page.locator('#ot-test-add-r04 + [role=status]')).not.toBeEmpty();
   expect(await snapshot(page)).toEqual(before);
  }finally{await release.close();}
 });
}

for(const width of [320,390,430]){
 test('Seven-section card: isolated inline drafts, plan and reload '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  await seed(page,JSON.stringify(fixture));
  await page.goto(home);
  const card=page.locator('#oc-sheet');
  const enter=()=>page.locator('[data-orders-open="calc-ui-r04"]').click();
  await enter();
  const before=await db(page);
  await expect(card.locator('summary')).toHaveCount(7);
  const field=id=>card.locator('[data-cc-field="'+id+'"]');
  const value=id=>card.locator('[data-cc="'+id+'"]');
  await expect(value('profit')).toContainText(/1\s172,50/);
  for(const item of await card.locator('summary').all())await item.click();
  await expect(card).toContainText('14,5');
  await field('quote-0-2').fill('11,25');
  await expect(value('revenue')).toContainText(/2\s625/);
  await expect(value('profit')).toContainText(/1\s262,50/);
  await field('materials-3-3').fill('');
  await expect(value('profit')).toHaveText('—');
  const save=card.getByRole('button',{name:'Сохранить изменения',exact:true});
  await expect(save).toBeDisabled();
  await field('materials-3-3').fill('200.5');
  await expect(field('labour-0-2')).toHaveJSProperty('readOnly',true);
  await field('labour-0-3').fill('50');
  await expect(value('cost')).toContainText(/1\s185,50/);
  await expect(value('profit')).toContainText(/1\s177 ₽/);
  expect(await db(page)).toEqual(before);
  expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await save.click();
  const expected=structuredClone(before);
  expected.orders[0].quoteDraftsV1.simple[0][2]=11.25;
  expected.orders[0].importedCostsV1[3][3]=200.5;
  expected.orders[0].importedCostsV1[0][3]=50;
  expect(await db(page)).toEqual(expected);
  await page.goto(home);await enter();
  await expect(value('profit')).toContainText(/1\s177 ₽/);
  expect(await db(page)).toEqual(expected);
 });
}

test('Seven-section card: measured overrides, cancel and preserved journal',async({page})=>{
 const data=structuredClone(fixture);
 delete data.orders[0].importedCostsV1;
 await seed(page,JSON.stringify(data));
 await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#oc-sheet');
 const before=await db(page);
 await card.locator('summary').filter({hasText:'Материалы и закупка'}).click();
 const price=card.locator('[data-cc-field^="materials-"][data-cc-field$="-3"]').first();
 const initial=await price.inputValue();
 await price.fill('1337,5');
 await card.getByText('Отменить правки',{exact:true}).click();
 await expect(price).toHaveValue(initial);
 expect(await db(page)).toEqual(before);
 await price.fill('1337,5');
 await card.getByText('Сохранить изменения',{exact:true}).click();
 await expect(price).toHaveValue('1337,5');
 const after=await db(page);
 const changes=after.orders[0].normCostOverridesV1.changes;
 expect(Object.values(changes)).toEqual([{price:1337.5}]);
 delete after.orders[0].normCostOverridesV1;
 expect(after).toEqual(before);
});
