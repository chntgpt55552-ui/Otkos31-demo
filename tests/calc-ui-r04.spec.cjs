const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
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
 // This packaged PWA uses a random port, outside the configured profile.
 // Exercise the existing R06 shortcuts and expansion controls after upgrade.
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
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
  await page.locator('#oc-back').click();
  const added=page.locator('#orders-screen [data-orders-open="calc-ui-r04"]');
  await expect(added).toBeVisible();
  await added.click();
  // A repeat must preserve the order, including edits, not re-read fixture values.
  await page.locator("#r06-expand").click();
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
  await added.click();
  await expect(page.locator('#ot-order-card')).toContainText('Учебный расчёт R04');
  expect(await snapshot(page)).toEqual(edited);
  await page.locator('#oc-back').click();
  await expect(page.locator('#ot-order-card')).toBeHidden();
  await expect(added).toBeVisible();
  await expect(launcher(page)).toHaveCount(0);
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

async function openSection(card,id){
 const section=card.locator('[data-calc-section="'+id+'"]');
 if(!await section.evaluate(node=>node.open))await section.locator(':scope > summary').click();
 await expect(section).toHaveJSProperty('open',true);
 await expect(card.locator('[data-calc-section][open]')).toHaveCount(1);
}
async function unlockCosts(card){
 await openSection(card,'costs');
 await card.getByLabel('Разрешить корректировку затрат').check();
}

for(const width of [320,390,430]){
 test('Compact card: isolated inline drafts, plan and reload '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  await seed(page,JSON.stringify(fixture));
  await page.goto(home);
  const card=page.locator('#oc-sheet');
  const enter=async()=>{
   await page.locator('[data-orders-open="calc-ui-r04"]').click();
   await expect(card).toBeHidden();
   await page.locator('#oc-tab-calculation').click();
  };
  await enter();
  const before=await db(page);
  await expect(card.locator('.vc-nav')).toHaveCount(0);
  await expect(card.locator('[data-calc-section]')).toHaveCount(5);
  await expect(card.locator('[data-calc-section][open]')).toHaveCount(0);
  const field=id=>card.locator('[data-cc-field="'+id+'"]');
  const value=id=>card.locator('[data-cc="'+id+'"]');
  await expect(value('profit')).toContainText(/1\s172,50/);
  for(const id of ['measure','docs','analysis','quote']){
   await openSection(card,id);
   if(id==='analysis')await expect(card.locator('[data-calc-section=analysis]')).toContainText('14,5');
   expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  }
  await field('quote-0-2').fill('11,25');
  await expect(value('revenue')).toContainText(/2\s625/);
  await expect(value('profit')).toContainText(/1\s262,50/);
  await unlockCosts(card);
  await card.locator('[data-cost-group=materials] > summary').click();
  await field('materials-3-3').fill('');
  await expect(value('profit')).toHaveText('—');
  const save=card.getByRole('button',{name:'Сохранить изменения',exact:true});
  await expect(save).toBeDisabled();
  await field('materials-3-3').fill('200.5');
  await card.locator('[data-cost-group=labour] > summary').click();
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

test('Compact card: transport and other expenses keep their source rows and count once',async({page})=>{
 const data=structuredClone(fixture);
 data.orders[0].importedCostsV1.push(['Аренда','день',2,45],['Доставка','усл.',1,50],['Иное','шт.',1,60]);
 await page.setViewportSize({width:320,height:780});
 await seed(page,JSON.stringify(data));
 await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await page.locator('#oc-tab-calculation').click();
 const card=page.locator('#oc-sheet');
 const before=await db(page);
 await unlockCosts(card);
 const group=id=>card.locator('[data-cost-group="'+id+'"]');
 for(const [id,count,sum] of [['transport',2,'200 ₽'],['extras',1,'90 ₽'],['unassigned',1,'60 ₽']]){
  await expect(group(id).locator(':scope > summary > b')).toHaveText(sum);
  await expect(group(id).locator('.cc-item')).toHaveCount(count);
 }
 await expect(card.locator('[data-cc=cost]')).toHaveText(/1\s300 ₽/);
 await expect(card.locator('[data-cc=planned]')).toHaveText(/1\s552,50 ₽/);
 await group('transport').locator('summary').click();
 const delivery=group('transport').locator('.cc-item').filter({hasText:'Доставка'});
 await delivery.getByLabel('Цена, ₽').fill('65,5');
 await expect(group('transport').locator(':scope > summary > b')).toHaveText('215,50 ₽');
 await expect(card.locator('[data-cc=profit]')).toHaveText('957 ₽');
 expect(await db(page)).toEqual(before);
 await card.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
 const expected=structuredClone(before);
 expected.orders[0].importedCostsV1[9][3]=65.5;
 expect(await db(page)).toEqual(expected);
});

test('Compact card: measured overrides, cancel and preserved journal',async({page})=>{
 const data=structuredClone(fixture);
 delete data.orders[0].importedCostsV1;
 await seed(page,JSON.stringify(data));
 await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const card=page.locator('#oc-sheet');
 const before=await db(page);
 await page.locator('#oc-tab-calculation').click();
 await unlockCosts(card);
 await card.locator('[data-cost-group=materials] > summary').click();
 const price=card.locator('[data-cc-field^="materials-"][data-cc-field$="-3"]').first();
 const initial=await price.inputValue();
 await price.fill('1337,5');
 await card.getByText('Отменить правки',{exact:true}).click();
 await expect(price).toHaveValue(initial);
 expect(await db(page)).toEqual(before);
 await unlockCosts(card);
 await price.fill('1337,5');
 await card.getByText('Сохранить изменения',{exact:true}).click();
 await expect(price).toHaveValue('1337,5');
 const after=await db(page);
 const changes=after.orders[0].normCostOverridesV1.changes;
 expect(Object.values(changes)).toEqual([{price:1337.5}]);
 delete after.orders[0].normCostOverridesV1;
 expect(after).toEqual(before);
});

async function openPacket(page){
 const data=structuredClone(fixture);
 data.orders[0].testFixtureR04V1=true;
 await page.setViewportSize({width:320,height:780});
 await seed(page,JSON.stringify(data));
 await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 return page.locator('#oc-sheet');
}
test('R04 edits material and sale lines independently and freezes a new revision',async({page})=>{
 const card=await openPacket(page),before=await db(page);
 for(const [kind,title] of [['materials','Материал'],['quote','Позиция']]){
  await page.locator('#oc-tab-calculation').click();
  if(kind==='materials'){
   await unlockCosts(card);
   await card.locator('[data-cost-group=materials] > summary').click();
  }else{
   await openSection(card,'quote');
   await card.locator('[data-quote-actions] > summary').click();
  }
  await card.locator('[data-edit-list="'+kind+'"]').click();
  const sale=kind==='quote';
  const editor=sale?page.getByRole('dialog',{name:'Коммерческое предложение',exact:true}):page.locator('#cc-editor');
  const save=editor.getByRole('button',{name:sale?'Сохранить черновик':'Сохранить материалы',exact:true});
  await editor.getByText(sale?'+ Строка КП':'＋ '+title,{exact:true}).click();
  const row=editor.locator(sale?'[data-quote-draft] > details':'article').last();
  if(sale)await row.locator('summary').click();
  await row.getByLabel(sale?'Название':'Наименование').fill('Лента тест '+kind);
  await row.getByLabel('Количество').fill('2,5');
  if(!sale)await expect(save).toBeDisabled();
  await row.getByLabel(/Цена/).fill('16');
  await expect(save).toBeEnabled();
  expect(await editor.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
  await save.click();
  if(sale)await editor.getByRole('button',{name:'Закрыть',exact:true}).click();
  if(sale)await expect(page).toHaveURL(/#order-calc-ui-r04$/);
  await expect(editor).toHaveCount(0);
  await page.goto(home);
  await page.locator('[data-orders-open="calc-ui-r04"]').click();
 }
 const after=await db(page),o=after.orders[0];
 expect(o.importedCostsV1.at(-1)).toEqual(['Лента тест materials','шт.',2.5,16]);
 expect(o.quoteDraftsV1.simple.at(-1)).toEqual(['Лента тест quote','шт.',2.5,16]);
 expect(o.quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 await page.locator('#oc-next-action').click();
 const dlg=page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
 for(const name of ['Зафиксировать версию КП','Подтвердить новую версию КП'])await dlg.getByRole('button',{name,exact:true}).click();
 const frozen=await db(page);
 expect(frozen.journal).toEqual(before.journal);
 const record=frozen.orders[0].calcPacketsV1.at(-1);
 expect(record.reference.total).toBe(2565);
 expect(record.source.total).toBe(114000);
 expect(record.layout.items).toHaveLength(6);
});
async function openPacketExport(page,card){
 await openSection(card,'docs');
 await card.locator('[data-oc-route=docs]').click();
 const dialog=page.getByRole('dialog',{name:'Предпросмотр PDF'});
 await dialog.getByLabel('Документ PDF',{exact:true}).selectOption('packet');
 return dialog;
}
test('R04 separate PDF audiences, measured margins and seven-file export are read-only',async({page})=>{
 const card=await openPacket(page),before=await db(page);
 await page.locator('#oc-tab-calculation').click();
 await openSection(card,'analysis');
 for(const amount of ['75,75','176,75','80,86','174,14'])await expect(card.locator('.cc-report')).toContainText(amount);
 const documents=await openPacketExport(page,card);
 await expect(documents.locator('.cc-packet-note')).toContainText('текущий');
 await page.evaluate(()=>{
  const orig=CanvasRenderingContext2D.prototype.fillText;
  window.drawn=[];
  CanvasRenderingContext2D.prototype.fillText=function(t,...a){window.drawn.push(String(t));return orig.call(this,t,...a);};
 });
 for(const i of [0,2,-1]){
  const download=page.waitForEvent('download');
  await documents.locator('[data-packet="'+i+'"]').click();
  const bytes=readFileSync(await (await download).path());
  const printed=await page.evaluate(()=>window.drawn.splice(0).join(' '));
  if(i===-1){
   expect(bytes.toString('latin1').split('PK\x01\x02')).toHaveLength(8);
   expect(printed).toContain('Прибыль');
  }else{
   expect(bytes.subarray(0,4).toString()).toBe('%PDF');
   expect(printed).not.toMatch(/Комиссия|Зарплата|Прибыль|Себестоимость/);
   if(i===2)expect(printed).not.toContain('₽');
  }
 }
 expect(await db(page)).toEqual(before);
});

test('Compact card: draft spans collapsed sections, cost lock, fee allocation, restore and save',async({page})=>{
 const card=await openPacket(page),before=await db(page);
 const value=k=>card.locator('[data-cc="'+k+'"]');
 const field=k=>card.locator('[data-cc-field="'+k+'"]');
 const group=id=>card.locator('[data-cost-group="'+id+'"] > summary');
 await page.locator('#oc-tab-calculation').click();
 await expect(value('planned')).toContainText(/1\s352,50/);
 await openSection(card,'quote');
 await field('quote-0-2').fill('11,25');
 await expect(card.locator('[data-oc-route=pricing]')).toBeDisabled();
 await expect(card.locator('[data-oc-route=plan]')).toBeDisabled();
 await expect(card.locator('[data-edit-list=quote]')).toBeDisabled();
 const calculation=page.locator('#oc-tab-calculation');
 for(const leave of [
  ()=>page.getByRole('tab',{name:'Финансы',exact:true}).click(),
  ()=>page.locator('#oc-tab-overview').click(),
  ()=>calculation.press('ArrowRight'),
  ()=>page.locator('#oc-back').click(),
  ()=>page.goBack(),
 ]){
  await leave();
  await expect(page).toHaveURL(/#order-calc-ui-r04$/);
  await expect(card).toBeVisible();
  await expect(calculation).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#oc-notice')).toBeVisible();
  await expect(page.locator('#oc-notice')).toContainText('Сохраните или отмените правки');
  await expect(field('quote-0-2')).toHaveValue('11,25');
  expect(await db(page)).toEqual(before);
 }
 await openSection(card,'costs');
 await group('materials').click();
 await expect(field('materials-3-3')).toHaveJSProperty('readOnly',true);
 await card.getByLabel('Разрешить корректировку затрат').check();
 await field('materials-3-3').fill('190');
 await group('labour').click();
 await expect(field('labour-0-2')).toHaveValue('6,5');
 await openSection(card,'analysis');
 await expect(value('profit')).toContainText(/1\s252,50/);
 await expect(card.locator('.cc-bar i')).toHaveCount(6);
 await expect(card.locator('.vc-legend')).toContainText('183,75');
 await expect(card.locator('.vc-nav')).toHaveCount(0);
 await expect(page.locator('#ot-order-card [role=tab]')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
 expect(await card.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await openSection(card,'quote');
 await card.getByText('Восстановить КП',{exact:true}).click();
 await expect(value('profit')).toContainText(/1\s162,50/);
 expect(await db(page)).toEqual(before);
 await openSection(card,'costs');
 await card.getByText('Сохранить изменения',{exact:true}).click();
 await expect(field('materials-3-3')).toBeVisible();
 await expect(field('materials-3-3')).toHaveValue('190');
 await expect(page.locator('#oc-notice')).toBeHidden();
 await expect(card.locator('[data-oc-route=pricing]')).toBeEnabled();
 await expect(card.locator('[data-oc-route=plan]')).toBeEnabled();
 await expect(card.locator('[data-edit-list=quote]')).toBeEnabled();
 before.orders[0].importedCostsV1[3][3]=190;
 expect(await db(page)).toEqual(before);
 await page.locator('#oc-tab-overview').click();
 await expect(card).toBeHidden();
 await page.locator('#oc-tab-calculation').click();
 const documents=await openPacketExport(page,card);
 await expect(documents.locator('[data-packet="3"]')).toContainText('Задание на ламинацию');
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await documents.getByText('Копировать план для Alzex').click();
 await expect(documents).toContainText('План скопирован');
 await page.goBack();
 await expect(documents).toHaveCount(0);
 const plan=await page.evaluate(()=>navigator.clipboard.readText());
 expect(plan).toMatch(/2\s272,50/);
 expect(plan).toContain('КП №4');
 await chooseCardView(page,'transactions');
 await expect(page.locator('#az-app.az-inline')).toBeVisible();
 await expect(page.locator('#az-content')).toContainText('Нет транзакций');
 await expect(page.locator('#az-content .az-tx')).toHaveCount(0);
 await page.goBack();
 await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
 expect(await db(page)).toEqual(before);
});

test('Alzex shows each transaction once across project and children, preserving equal payments',async({page})=>{
 await page.setViewportSize({width:320,height:780});
 const d=structuredClone(baseline);
 d.orders.push({id:'child',name:'Учебный этаж',parent:'retained',status:'В работе'});
 const tx=d.journal[0];
 tx.name='Аванс';
 d.journal.push({...tx,id:'same-value',orderId:'child'},
  {...tx,id:'one-purchase',kind:'purchase',name:'Панель',qty:1,unit:'лист',price:42,stockReceived:true,stockReceivedOn:tx.date},
  {...tx,id:'other-stock',kind:'stockOut',name:'Лента',article:'Другая категория',qty:1,unit:'шт.',price:42,paid:false},
  {...tx,id:'planned',kind:'expense',name:'Доставка',paid:false,done:false});
 await seed(page,JSON.stringify(d));await page.goto(home);
 await page.locator('[data-orders-open="retained"]').click();
 const before=await db(page);
 await chooseCardView(page,'transactions');
 const app=page.locator('#az-app'),content=page.locator('#az-content');
 await expect(app).toBeVisible();
 await expect(app).toHaveClass(/az-inline/);
 await expect(content.locator('.az-grow[data-edit="same-value"]')).toContainText('Учебный этаж');
 await expect(content.locator('.az-grow[data-edit="same-value"]')).toContainText('01.12.2026');
 const ids=async()=>content.locator('.az-tx .az-grow[data-edit]').evaluateAll(nodes=>nodes.map(n=>n.dataset.edit).sort());
 const expected=d.journal.map(t=>t.id).sort();
 expect(await ids()).toEqual(expected);
 await expect(content.locator('[data-toggle="Доходы"]')).toContainText('84 ₽');
 await expect(content.locator('[data-toggle="Расходы"]')).toContainText('0 ₽');
 await expect(content.locator('[data-toggle="Склад"]')).toContainText('42 ₽');
 await expect(content).not.toContainText('Иванов');
 await content.locator('[data-toggle="Склад"]').click();
 await expect(content.locator('.az-tx')).toHaveCount(3);
 await app.locator('[data-mode=list]').click();
 expect(await ids()).toEqual(expected);
 await app.locator('[data-mode=tree]').click();
 await expect(content.locator('[data-toggle="Склад"]')).toHaveAttribute('aria-expanded','false');
 await content.locator('[data-toggle="Склад"]').click();
 expect(await ids()).toEqual(expected);
 expect(await db(page)).toEqual(before);
});

for(const width of [320,430]){
 test('DEV-UX-001 keeps one order across cutting, quote, finance, stock and backup at '+width,async({page})=>{
  await page.setViewportSize({width,height:820});
  await seed(page,JSON.stringify(fixture));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(home);
  const card=page.locator('#ot-order-card'),calc=card.locator('#oc-sheet');
  const order=page.locator('[data-orders-open="calc-ui-r04"]');
  const tabs=name=>card.getByRole('tab',{name,exact:true});
  await order.click();
  const before=await db(page);
  await tabs('Расчёт').click();
  await openSection(calc,'measure');
  const cut=calc.locator('[data-oc-route=cut]');
  await cut.click();
  const cutting=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
  await expect(cutting).toBeVisible();
  expect(await cutting.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.goBack();
  await expect(cut).toBeFocused();
  expect(await db(page)).toEqual(before);

  await openSection(calc,'quote');
  await calc.locator('[data-cc-field=quote-0-2]').fill('11,25');
  await expect(calc.locator('[data-cc=revenue]')).toContainText(/2\s625/);
  expect(await db(page)).toEqual(before);
  await calc.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
  const saved=structuredClone(before);
  saved.orders[0].quoteDraftsV1.simple[0][2]=11.25;
  expect(await db(page)).toEqual(saved);

  await openSection(calc,'docs');
  const docs=calc.locator('[data-oc-route=docs]');
  await docs.click();
  const pdf=page.getByRole('dialog',{name:'Предпросмотр PDF'});
  await pdf.getByLabel('Версия КП для PDF',{exact:true}).selectOption('4');
  await page.evaluate(()=>{
   const original=CanvasRenderingContext2D.prototype.fillText;window.otLifecyclePdf=[];
   CanvasRenderingContext2D.prototype.fillText=function(text,...args){
    window.otLifecyclePdf.push(String(text));return original.call(this,text,...args);
   };
  });
  await pdf.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
  await expect(pdf.getByAltText('Страница документа')).toBeVisible();
  const printed=await page.evaluate(()=>window.otLifecyclePdf.join(' '));
  expect(printed).toMatch(/2[\s\u00a0]?525[.,]00/);
  expect(printed).not.toMatch(/2[\s\u00a0]?625[.,]00|Себестоимость|Прибыль/);
  await page.goBack();
  await expect(docs).toBeFocused();

  await chooseCardView(page,'transactions');
  const journal=card.locator('#az-app.az-inline');
  await expect(journal).toBeVisible();
  await journal.locator('[data-mode=list]').click();
  await expect(journal.locator('#az-content')).toContainText('Нет транзакций');
  await expect(card.locator('[data-oc-fin=quote] b')).toHaveText('2 525 ₽');
  await card.locator('#oc-back').click();
  const nav=page.locator('#ot-module-nav'),warehouse=page.locator('#ot-module-page');
  const moduleHeading=async name=>{
   const heading=warehouse.getByRole('heading',{name,exact:true});
   await expect(heading).toBeVisible();
   expect(await heading.evaluate(el=>{
    const text=document.createRange();text.selectNodeContents(el);
    const a=text.getBoundingClientRect(),b=document.getElementById('ot-backup-button').getBoundingClientRect();
    return a.left>=b.right||a.top>=b.bottom;
   })).toBe(true);
  };
  await nav.locator('[data-module=stock]').click();
  await moduleHeading('Склад');
  await expect(warehouse.locator('[data-module-metric=purchase-due] dd')).toContainText('0,00 ₽');
  expect(await warehouse.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  const materialRow=warehouse.locator('.ot-material-row').first();
  const narrowControls=await materialRow.locator('button:visible').evaluateAll(nodes=>
   nodes.filter(node=>{const box=node.getBoundingClientRect();return box.width<47.9||box.height<47.9;}).length);
  expect(narrowControls).toBe(0);
  await materialRow.locator('.ot-material-name').click();
  const material=page.locator('#ot-material-dialog[open]');
  await expect(material).toBeVisible();
  expect(await material.locator('button:visible,summary:visible').evaluateAll(nodes=>
   nodes.filter(node=>node.getBoundingClientRect().height<47.9).map(node=>node.textContent))).toEqual([]);
  await material.getByRole('button',{name:'Закрыть',exact:true}).click();
  await nav.locator('[data-module=finance]').click();
  await moduleHeading('Финансы');
  await expect(warehouse.locator('[data-module-metric=paid-materials] dd')).toHaveText('0,00 ₽');
  await nav.locator('[data-module=orders]').click();
  await page.locator('#ot-backup-button').click();
  const download=page.waitForEvent('download');
  await page.locator('#ot-export').click();
  const backup=JSON.parse(readFileSync(await (await download).path(),'utf8'));
  expect(backup.database.orders).toEqual(saved.orders);
  expect(backup.database.journal).toEqual(saved.journal);
  await page.locator('#ot-backup-close').click();
  await order.click();
  await page.reload();
  await tabs('Расчёт').click();
  await expect(calc.locator('[data-cc=revenue]')).toContainText(/2\s625/);
  expect(await db(page)).toEqual(saved);
  expect(errors).toEqual([]);
 });
}

test('packaged TEST starts with only R04 and keeps it across reloads',async({page})=>{
 // This packaged PWA uses a random port, outside the configured profile.
 // Exercise the existing R06 shortcuts and expansion controls after upgrade.
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
 const release=await serveTest();
 try{
  await page.setViewportSize({width:320,height:800});
  await page.goto(release.url);
  await expect(page.locator('[data-orders-open]')).toHaveCount(1);
  await expect(page.locator('#ot-test-gallery,#ot-test-add-r04')).toHaveCount(0);
  const before=await snapshot(page);
  expect(JSON.parse(before[0])).toMatchObject({orders:[{...fixture.orders[0],testFixtureR04V1:true}],journal:[]});
  await page.reload();
  expect(await snapshot(page)).toEqual(before);
  for(const view of ['calculator','progress','finance']){
   await page.locator('[data-order-shortcut='+view+']').click();
   await expect(page.locator('#ot-order-card')).toHaveAttribute('data-console-view',view);
   await page.locator('#oc-back').click();
  }
  expect(await snapshot(page)).toEqual(before);
 }finally{await release.close();}
});

test('packaged TEST replaces only unedited legacy examples and backs up the source',async({page})=>{
 const release=await serveTest();
 try{
  await page.goto('http://127.0.0.1:8080/');
  const original=JSON.parse((await snapshot(page))[0]);
  expect(original.orders.some(o=>o.id==='hospital')).toBe(true);
  original.orders.push({id:'mine',name:'Мой проект',parent:null,status:'В работе'});
  const raw=JSON.stringify(original);
  await seed(page,raw);
  await page.goto(release.url);
  const after=await snapshot(page);
  expect(JSON.parse(after[0]).orders.map(o=>o.id)).toEqual(['mine','calc-ui-r04']);
  expect(JSON.parse(after[0]).journal).toEqual([]);
  expect(await page.evaluate(k=>localStorage.getItem(k+'-before-single-demo-31524'),key)).toBe(raw);
  await page.reload();
  expect(await snapshot(page)).toEqual(after);
 }finally{await release.close();}
});

for(const width of [320,390,430]){
 test('R04 commercial calculator edits sale prices in one draft at '+width+'px',async({page})=>{
  const data=structuredClone(fixture),o=data.orders[0];
  const rows=[['Сэндвич учебный','лист',2,100],['Ламинация учебная','м²',1.125,200],
   ['Доставка','усл.',1,150],['Монтаж откосов','п.м.',10.25,100],
   ['Монтаж подоконников','п.м.',2.5,300],['Особая позиция','шт.',1,50]];
  o.quoteDraftsV1={mode:'extended',simple:[],extended:structuredClone(rows),vat:0,fee:10,
   categories:{extended:['material','material','transport','work','work','other']}};
  o.quoteVersionsV1=[{version:4,mode:'extended',vat:0,fee:10,total:2400,rows:structuredClone(rows)}];
  await seed(page,JSON.stringify(data));
  await page.setViewportSize({width,height:780});await page.goto(home);
  await page.locator('[data-orders-open="calc-ui-r04"]').click();
  const sheet=page.locator('#oc-sheet'),card=page.locator('#ot-order-card'),nav=card.locator('#oc-console');
  const before=await db(page);
  await chooseCardView(page,'calculator');
  await expect(nav.locator('[data-view=calculator]')).toHaveAttribute('aria-current','true');
  await expect(card.locator('#oc-profit')).toBeHidden();
  await expect(nav.locator('[data-oc-tools=calculation]')).toBeHidden();
  const tabs=sheet.getByRole('group',{name:'Разделы калькулятора'}),part=name=>tabs.getByRole('button',{name,exact:true});
  const expand=async name=>{const b=part(name);if(await b.getAttribute('aria-expanded')!=='true')await b.click();if(name!=='КП'){
    // Opening a disclosure changes the live matching set; never iterate its shifting nth() locators.
    const closed=sheet.locator('details.r05-entry:not([open])>summary:visible,details.r06-sale-disclosure:not([open])>summary:visible');
    const count=await closed.count();
    for(let i=0;i<count;i++)await closed.first().click();
    await expect(closed).toHaveCount(0);
   }};
  await expand('Материалы');
  const field=(i,c)=>sheet.locator('[data-cc-field=quote-'+i+'-'+c+']');
  const metric=(id,amount)=>expect(sheet.locator('[data-sale-metric="'+id+'"]')).toHaveText(amount);
  await metric('total','2 400,00 ₽');await metric('materials','575,00 ₽');
  await metric('labour','1 775,00 ₽');await metric('other','50,00 ₽');
  await metric('approved','2 400,00 ₽');await metric('delta','0,00 ₽');
  await expect(field(0,3)).toBeEditable();
  await expect(field(3,3)).toBeHidden();
  await expect(sheet.locator('[data-cc-field=materials-3-3]')).toBeHidden();
  await field(0,3).fill('125');
  await field(1,2).fill('1,2345');
  await expand('Монтаж');
  await expect(field(3,3)).toBeEditable();
  await expect(field(0,3)).toBeHidden();
  await expect(sheet.locator('[data-cc-field=labour-0-3]')).toBeHidden();
  await field(3,2).fill('11,25');
  await field(3,3).fill('120');
  await metric('total','2 796,90 ₽');await metric('materials','646,90 ₽');
  await metric('labour','2 100,00 ₽');await metric('delta','+396,90 ₽');
  await expand('КП');
  const preview=sheet.locator('.cc-sale-preview > summary');
  const cells=sheet.locator('[data-cc-sale-group] input[data-cc-field]');
  await expect(cells).toHaveCount(2*rows.length);
  expect(await cells.evaluateAll(fields=>fields.every(field=>{
   const box=field.getBoundingClientRect();
   return !field.readOnly&&!field.disabled&&box.height>=48&&box.width>0&&box.left>=0&&box.right<=innerWidth+1;
  }))).toBe(true);
  await expect(field(3,2)).toBeEditable();
  await expect(field(3,2)).toHaveValue('11,25');
  await expect(field(1,2)).toHaveValue('1,2345');
  await preview.click();
  const table=sheet.getByRole('table',{name:'Позиции коммерческого предложения'});
  await expect(table).toBeVisible();await expect(table.locator('tbody tr')).toHaveCount(6);
  await expect(table).toContainText('1,2345');await expect(table).toContainText('1 350,00 ₽');
  await field(0,3).fill('150');
  await field(3,2).fill('12,25');
  await metric('materials','696,90 ₽');await metric('labour','2 220,00 ₽');
  await metric('total','2 966,90 ₽');await metric('delta','+566,90 ₽');
  await expect(table.locator('tbody tr')).toHaveCount(6);
  await expect(table.locator('tbody tr').nth(3)).toContainText('1 470,00 ₽');
  await expect(table.locator('tbody tr').first()).toContainText('300,00 ₽');
  await expect(sheet.locator('[data-r04-excel]')).toBeVisible();
  expect(await db(page)).toEqual(before);
  await expand('Материалы');
  await expect(field(0,3)).toHaveValue('150');
  await field(0,3).fill('');
  await expect(sheet.getByRole('button',{name:'Сохранить изменения',exact:true})).toBeDisabled();
  await metric('total','—');await field(0,3).fill('150');
  await expand('Монтаж');
  await expect(field(3,2)).toHaveValue('12,25');
  await expect(field(3,3)).toHaveValue('120');
  await nav.getByRole('tab',{name:'Финансы',exact:true}).click();
  await expect(card.locator('#oc-notice')).toBeVisible();
  expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await sheet.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
  await expect(part('Монтаж')).toHaveAttribute('aria-pressed','true');
  const after=await db(page),expected=structuredClone(before);
  expected.orders[0].quoteDraftsV1.extended[0][3]=150;
  expected.orders[0].quoteDraftsV1.extended[1][2]=1.2345;
  expected.orders[0].quoteDraftsV1.extended[3][2]=12.25;
  expected.orders[0].quoteDraftsV1.extended[3][3]=120;
  expect(after).toEqual(expected);
  await expand('Материалы');await field(0,3).fill('200');
  await sheet.getByRole('button',{name:'Отменить правки',exact:true}).click();
  await expand('Материалы');await expect(field(0,3)).toHaveValue('150');await expand('КП');
  await metric('total','2 966,90 ₽');expect(await db(page)).toEqual(after);
  await preview.click();await expect(table).toBeVisible();
  expect(await table.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.reload();await expect(nav.locator('[data-view=calculator]')).toHaveAttribute('aria-current','true');
  await expect(part('Материалы')).toBeVisible();expect(await db(page)).toEqual(after);
  await nav.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await chooseCardView(page,'costs');
  await expect(sheet.locator('[data-cc-field=labour-0-3]')).toBeEditable();
  expect(await db(page)).toEqual(after);
 });
}

test('R04 labour-only calculator edits the whole quote without changing its approved source or existing payment',async({page})=>{
 const data=structuredClone(fixture),order=data.orders[0];
 delete order.quoteDraftsV1;
 data.journal.push({...baseline.journal[0],orderId:order.id});
 await seed(page,JSON.stringify(data));
 await page.setViewportSize({width:390,height:844});await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 const before=await db(page),sheet=page.locator('#oc-sheet');
 expect(before.journal).toHaveLength(1);
 const tab=name=>sheet.getByRole('group',{name:'Разделы калькулятора'}).getByRole('button',{name,exact:true});
 const action=name=>sheet.getByRole('button',{name,exact:true});
 const qty=sheet.locator('[data-cc-field=quote-0-2]'),price=sheet.locator('[data-cc-field=quote-0-3]');
 const total=sheet.locator('[data-sale-metric=total]');
 await chooseCardView(page,'calculator');
 await expect(tab('Монтаж')).toHaveAttribute('aria-expanded','false');
 await tab('Монтаж').click();
 const work=sheet.locator('[data-cc-sale-group=labour]');
 await work.locator('summary:visible').first().click();
 await expect(price).toBeVisible();
 await tab('КП').click();
 await expect(qty).toBeEditable();await expect(price).toBeEditable();
 await qty.fill('0');
 await expect(qty).toHaveAttribute('aria-invalid','true');
 await expect(total).toHaveText('—');
 await expect(action('Сохранить изменения')).toBeDisabled();
 await expect(sheet.locator('[data-r04-excel]')).toBeDisabled();
 await qty.fill('11,25');await price.fill('110,5');
 await expect(total).toHaveText('2 743,13 ₽');
 await expect(sheet.locator('[data-sale-metric=approved]')).toHaveText('2 525,00 ₽');
 await expect(sheet.locator('[data-sale-metric=delta]')).toHaveText('+218,13 ₽');
 await action('Отменить правки').click();
 await expect(tab('КП')).toHaveAttribute('aria-pressed','true');
 await expect(qty).toHaveValue('10,25');await expect(price).toHaveValue('100');
 await expect(total).toHaveText('2 525,00 ₽');
 expect(await db(page)).toEqual(before);
 await qty.fill('11,25');await price.fill('110,5');
 await tab('Монтаж').click();await expect(price).toHaveValue('110,5');
 await tab('КП').click();await expect(total).toHaveText('2 743,13 ₽');
 expect(await db(page)).toEqual(before);
 await action('Сохранить изменения').click();
 await expect(tab('КП')).toHaveAttribute('aria-pressed','true');
 const expected=structuredClone(before);
 expected.orders[0].quoteDraftsV1=structuredClone(fixture.orders[0].quoteDraftsV1);
 expected.orders[0].quoteDraftsV1.simple[0][2]=11.25;
 expected.orders[0].quoteDraftsV1.simple[0][3]=110.5;
 expect(await db(page)).toEqual(expected);
 await page.reload();await tab('КП').click();
 await expect(qty).toHaveValue('11,25');await expect(price).toHaveValue('110,5');
 await expect(total).toHaveText('2 743,13 ₽');
 await expect(action('Сохранить изменения')).toBeHidden();
 expect(await db(page)).toEqual(expected);
});

test('R04 calculator preserves decimal inputs and builds the latest preview only when opened',async({page})=>{
 const data=structuredClone(fixture);
 data.orders[0].quoteDraftsV1={mode:'extended',simple:[],extended:[['Материал','шт.',100000,1]],
  categories:{extended:['material']},vat:0,fee:0};
 await seed(page,JSON.stringify(data));
 await page.setViewportSize({width:320,height:780});await page.goto(home);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await chooseCardView(page,'calculator');
 const sheet=page.locator('#oc-sheet'),price=sheet.locator('[data-cc-field=quote-0-3]');
 const tab=name=>sheet.getByRole('group',{name:'Разделы калькулятора'}).getByRole('button',{name,exact:true});
 const table=sheet.locator('.cc-sale-table tbody'),total=sheet.locator('[data-sale-metric=total]');
 const openMaterials=async()=>{const b=tab('Материалы');if(await b.getAttribute('aria-expanded')!=='true')await b.click();const detail=sheet.locator('[data-cc-sale-group=materials] .r06-sale-disclosure');if(await detail.getAttribute('open')===null)await detail.locator('summary').click();};
 const save=sheet.getByRole('button',{name:'Сохранить изменения',exact:true});
 const before=await db(page);
 const calls=await price.evaluate(input=>{
  const model=window.OtOrderPlanning,original=model.draftQuote;
  let count=0;
  model.draftQuote=(...args)=>{count++;return original(...args);};
  try{input.value='0,0000001';input.dispatchEvent(new Event('input',{bubbles:true}));}
  finally{model.draftQuote=original;}
  return count;
 });
 expect(calls).toBe(1);
 await expect(total).toHaveText('0,01 ₽');
 await expect(table.locator('tr')).toHaveCount(0);
 await tab('КП').click();
 await expect(price).toBeEditable();await expect(price).toHaveValue('0,0000001');
 await expect(table.locator('tr')).toHaveCount(0);
 await sheet.locator('.cc-sale-preview > summary').click();
 await expect(table).toContainText('0,0000001');
 await openMaterials();await price.fill('');
 await expect(save).toBeDisabled();await tab('КП').click();
 await expect(table).toContainText('Проверьте количество и цены');
 await openMaterials();await price.fill('0,0000002');
 await tab('КП').click();await expect(table).toContainText('0,0000002');
 await expect(table).toContainText('0,02 ₽');
 expect(await db(page)).toEqual(before);
 await save.click();await openMaterials();
 const expected=structuredClone(before);expected.orders[0].quoteDraftsV1.extended[0][3]=2e-7;
 expect(await db(page)).toEqual(expected);
 await page.reload();await openMaterials();
 await expect(price).toHaveValue('0,0000002');await expect(price).toHaveAttribute('aria-invalid','false');
 await expect(total).toHaveText('0,02 ₽');expect(await db(page)).toEqual(expected);
});

test('R06 packaged TEST updates actual 31.50.20, opens compact calculation offline, and rolls back schema 11',{tag:'@r04-release'},async({page,context})=>{
 test.setTimeout(90000);
 // This packaged PWA uses a random port, outside the configured profile.
 // Exercise the existing R06 shortcuts and expansion controls after upgrade.
 await page.addInitScript(()=>localStorage.setItem('ot_order_layout_v1','classic'));
 const release=await serveTest();
 const old='b64702b5274800d1fff9f769728a1079cd1b7970';
 try{
  release.switchTo(old);
  const initial=structuredClone(fixture);initial.schemaVersion=11;
  await seed(page,JSON.stringify(initial));
  page.on('dialog',dialog=>dialog.accept());
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:390,height:800});
  await page.goto(release.url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await expect(page.locator('#ot-test-build')).toHaveText(old.slice(0,7));
  const before=await db(page);
  release.update();
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText('aaaaaaa',{timeout:30000});
  expect(await db(page)).toEqual(before);
  await context.setOffline(true);
  await page.goto(release.url);
  await page.locator('[data-orders-open="calc-ui-r04"]').click();
  await chooseCardView(page,'calculator');
  const sheet=page.locator('#oc-sheet');
  await expect(sheet.locator('[data-r06-section]')).toHaveCount(4);
  await sheet.locator('[data-r06-section=materials]').click();
  const row=sheet.locator('details.r05-entry>summary:visible').first();
  await expect(row.locator(':scope > *')).toHaveCount(4);
  await row.click();
  await expect(sheet.locator('details.r05-entry[open]:visible')).toHaveCount(1);
  expect(await db(page)).toEqual(before);
  await context.setOffline(false);
  await page.goto(release.url);
  release.switchTo(old);
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText(old.slice(0,7),{timeout:30000});
  expect(await db(page)).toEqual(before);
  await context.setOffline(true);
  await page.goto(release.url);
  await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
  expect(await db(page)).toEqual(before);
  expect(errors).toEqual([]);
 }finally{await context.setOffline(false);await release.close();}
});

test('Orders TEST updates 31.50.21, cleans stock examples once, works offline and rolls back',{tag:'@r04-release'},async({page,context})=>{
 const release=await serveTest();
 const old='0dd78ebb0be7fade01fd7464aad7e9ee37681de6';
 try{
  release.switchTo(old);
  page.on('dialog',d=>d.accept());
  await page.goto(release.url);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.locator('#ot-test-gallery').click();
  await page.locator('#oc-back').click();
  const prior=(await snapshot(page))[0];
  expect(JSON.parse(prior).orders.some(o=>o.testGalleryV1)).toBe(true);
  release.update();
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText('aaaaaaa',{timeout:30000});
  await expect(page.locator('[data-orders-open="calc-ui-r04"]')).toBeVisible();
  const after=(await snapshot(page))[0];
  expect(JSON.parse(after).orders.map(o=>o.id)).toEqual(['calc-ui-r04']);
  expect(await page.evaluate(k=>localStorage.getItem(k+'-before-single-demo-31524'),key)).toBe(prior);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-orders-open]')).toHaveCount(1);
  // The approved default is the classic workspace with the new order card.
  // Exercise the real visible classic filters after the offline PWA upgrade.
  await expect(page.locator('#ot-site-orders')).toBeHidden();
  const journal=page.locator('#orders-screen .orders-quick');
  await expect(journal).toBeVisible();
  const measure=journal.getByRole('button',{name:'Замеры',exact:true});
  const all=journal.getByRole('button',{name:'Все',exact:true});
  await measure.click();
  await expect(measure).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-orders-open]')).toHaveCount(0);
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-orders-open]')).toHaveCount(1);
  expect((await snapshot(page))[0]).toBe(after);
  await context.setOffline(false);
  release.switchTo(old);
  await page.locator('#ot-update-button').click();
  await expect(page.locator('#ot-test-build')).toHaveText(old.slice(0,7),{timeout:30000});
  expect((await snapshot(page))[0]).toBe(after);
 }finally{await context.setOffline(false);await release.close();}
});

test('Orders TEST preserves edited demo rows, references and journal entries',async({page})=>{
 const release=await serveTest();
 try{
  await page.goto('http://127.0.0.1:8080/');
  const original=JSON.parse((await snapshot(page))[0]);
  original.journal[0].price=981;
  original.orders.push({id:'mine',name:'Проект',parent:'hospital',status:'В работе'});
  const raw=JSON.stringify(original);
  await seed(page,raw);
  await page.goto(release.url);
  expect((await snapshot(page))[0]).toBe(raw);
 }finally{await release.close();}
});
