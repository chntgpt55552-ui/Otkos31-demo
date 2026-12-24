const {test,expect}=require('@playwright/test');
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const jsonFile=(source,name='замеры.json')=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});

async function start(page,width=320){
 await page.setViewportSize({width,height:640});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
   schemaVersion:1,devProjectsV1:true,
   orders:[{id:'sample',name:'Учебный проект',status:'В работе',parent:null}],
   journal:[{id:'advance',kind:'payment',orderId:'sample',name:'Аванс',amount:500,done:true,paid:true,account:'Наличные',date:'2026-01-02'}]
  }));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="sample"]').click();
 const before=await snapshot(page);
 await page.locator('#oc-add-window').click();
 await page.getByRole('button',{name:'Вставить замеры из чата',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Импорт замеров',exact:true});
 await expect(dialog).toBeVisible();
 const button=name=>dialog.getByRole('button',{name,exact:true});
 return {dialog,before,close:button('Закрыть'),check:button('Проверить замеры'),apply:button('Добавить замеры в заказ'),
  raw:dialog.getByLabel('Строки замеров или JSON'),file:dialog.getByLabel('Файл замеров JSON')};
}
async function fits(dialog){
 const extra=await dialog.evaluate(d=>Math.max(...[d,...d.querySelectorAll('header,.ot-planning-body,footer')].map(e=>e.scrollWidth-e.clientWidth)));
 expect(extra).toBeLessThanOrEqual(1);
}
for(const width of [320,360,390,430]){
 test('measurements import shows one primary action and keeps long previews usable at '+width,async({page})=>{
  const {dialog,raw,file,check,apply,close,before}=await start(page,width);
  // Some Playwright versions also expose the native file chooser as a button.
  const actions=dialog.getByRole('button').and(page.locator(':not(input[type="file"])'));
  await expect(dialog.locator('input[type="file"]')).toHaveCount(1);
  await expect(file).toHaveAttribute('type','file');
  await expect(actions).toHaveText(['Закрыть','Проверить замеры']);
  for(const node of [close,file,check]){
   await expect(node).toBeInViewport({ratio:1});
   expect((await node.boundingBox()).height).toBeGreaterThanOrEqual(48);
  }
  await fits(dialog);
  await raw.fill('1500×1000×200×2\n'.repeat(30));
  await check.click();
  await expect(dialog).toContainText('60 окон · 240.00 п.м.');
  await expect(actions).toHaveText(['Закрыть','Добавить замеры в заказ']);
  await expect(dialog.locator('article strong')).toBeInViewport({ratio:1});
  await dialog.getByText(/^Тип 30 ·/).scrollIntoViewIfNeeded();
  await expect(apply).toBeInViewport({ratio:1});
  await expect(close).toBeInViewport({ratio:1});
  await fits(dialog);
  await raw.fill('3001×1000×200×1');
  await expect(apply).toHaveCount(0);
  await check.click();
  await expect(dialog.getByRole('status')).toContainText('3000 мм');
  await expect(apply).toHaveCount(0);
  await close.click();
  await expect(dialog).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);
 });
}

test('measurement upload requires confirmation, respects individual depths and ignores stale files',async({page})=>{
 const {dialog,raw,file,check,apply,before}=await start(page);
 await page.evaluate(()=>{
  const text=File.prototype.text;
  File.prototype.text=function(){
   if(this.name!=='slow.json')return text.call(this);
   return new Promise(resolve=>{window.finishRead=()=>resolve('1000×1000×50×1');});
  };
 });
 await file.setInputFiles(jsonFile({},'slow.json'));
 await raw.fill('1500×1000×200×2');
 await check.click();
 await page.evaluate(()=>window.finishRead());
 await expect(raw).toHaveValue('1500×1000×200×2');
 await expect(dialog).toContainText('2 окон · 8.00 п.м.');
 await file.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')});
 await expect(dialog.getByRole('status')).toContainText('JSON');
 await expect(apply).toHaveCount(0);
 await file.setInputFiles({name:'oversized.json',mimeType:'application/json',buffer:Buffer.alloc(2000001)});
 await expect(dialog.getByRole('status')).toContainText('2 МБ');
 await expect(apply).toHaveCount(0);
 const data={schemaVersion:1,units:'mm',windows:[{height:1500,width:1000,leftDepth:200,rightDepth:250,topDepth:300,count:3}]};
 await file.setInputFiles(jsonFile(data,'Замеры'.repeat(22)+'.json'));
 await expect(dialog).toContainText('200 / 250 / 300 мм');
 await fits(dialog);
 await expect(apply).toBeInViewport({ratio:1});
 expect(await snapshot(page)).toEqual(before);
 await apply.click();
 await expect(dialog).toHaveCount(0);
 const after=await snapshot(page);
 expect(after.orders).toHaveLength(1);
 expect(after.orders[0].windowTypes).toHaveLength(1);
 expect(after.orders[0].windowTypes[0]).toMatchObject({height:1500,width:1000,mode:'advanced',count:3});
 expect(after.orders[0].windowTypes[0].parts.map(p=>p.depth)).toEqual([200,250,300]);
 expect(after.journal).toEqual(before.journal);
});

test('full AI calculation from the measurements dialogue fills an explicitly chosen empty draft once',async({page})=>{
 await page.setViewportSize({width:390,height:720});
 await page.addInitScript(()=>localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[{id:'empty',name:'Учебный импорт',parent:null,status:'Просчёт',comment:'Сохранить заметку'}],journal:[]})));
 await page.goto('http://127.0.0.1:8080/');
 // New drafts are intentionally excluded by the default 'В работе' filter.
 await page.locator('[data-quick-status=measure]').click();
 await expect(page.locator('[data-orders-open="empty"]')).toBeVisible();
 await page.locator('[data-orders-open="empty"]').click();
 const before=await snapshot(page);
 await page.locator('#oc-add-window').click();
 await page.getByRole('button',{name:'Вставить замеры из чата',exact:true}).click();
 const measure=page.getByRole('dialog',{name:'Импорт замеров',exact:true});
 const packet={format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:{version:1,data:[{name:'Учебный импорт',w:[[1200,1000,200,2]],sills:[['Учебный','Эконом',1000,300,1]],cost:[['Панель','шт.',1,500]],simple:[['Откосы','п.м.',6.8,1000]],extended:[],mode:'Простое',fee:0,vat:0,paid:0,format:2000}],cat:[]}};
 await measure.getByLabel('Файл замеров JSON').setInputFiles(jsonFile(packet));
 const dialog=page.getByRole('dialog',{name:'Импорт заказов из чата'});
 await expect(dialog).toBeVisible();await expect(measure).toHaveCount(0);
 await expect(dialog.getByLabel('Назначение импорта')).toHaveValue('empty');
 await expect(dialog.getByRole('status')).toContainText('Проверено');
 expect(await snapshot(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await dialog.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(dialog).toHaveCount(0);const after=await snapshot(page);
 expect(after.orders).toHaveLength(1);expect(after.orders[0]).toMatchObject({id:'empty',name:'Учебный импорт',comment:'Сохранить заметку',quoteVersionsV1:[]});
 expect(after.orders[0].windowTypes[0].count).toBe(2);expect(after.orders[0].importedSillsV1).toHaveLength(1);expect(after.journal).toEqual(before.journal);
});

test('global import recognizes measurements and creates no duplicate named draft',async({page})=>{
 await page.setViewportSize({width:390,height:720});
 await page.goto('http://127.0.0.1:8080/');
 await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Импорт заказов из чата'}),raw=dialog.getByLabel('JSON расчёта заказа');
 await raw.fill('1200×1000×200×2');await dialog.getByRole('button',{name:'Проверить расчёт'}).click();
 await expect(dialog.getByRole('status')).toContainText('Проверено · Замеры');
 await dialog.getByLabel('Назначение импорта').selectOption('');
 await dialog.getByLabel('Название нового заказа').fill('Учебный глобальный импорт');
 const before=await snapshot(page);page.once('dialog',d=>d.accept());await dialog.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(dialog).toHaveCount(0);const after=await snapshot(page);expect(after.orders).toHaveLength(before.orders.length+1);expect(after.journal).toEqual(before.journal);
 expect(after.orders.find(o=>o.name==='Учебный глобальный импорт').windowTypes[0].count).toBe(2);
});

test('measurement replay across both import routes after reload is rejected with journal and IDs intact',async({page})=>{
 const {dialog,raw,check,apply}=await start(page,390);
 await raw.fill('1400×1200×250×2');await check.click();await apply.click();await expect(dialog).toHaveCount(0);
 const saved=await snapshot(page);expect(saved.orders[0].windowTypes[0].count).toBe(2);
 await page.goto('http://127.0.0.1:8080/');
 expect(await snapshot(page)).toEqual(saved);
 await page.locator('#ot-module-nav [data-module=orders]').click();
 await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
 await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
 const global=page.getByRole('dialog',{name:'Импорт заказов из чата'});
 await global.getByLabel('JSON расчёта заказа').fill(JSON.stringify({schemaVersion:1,units:'mm',windows:[{height:1400,width:1200,leftDepth:250,rightDepth:250,topDepth:250,count:2}]}));
 await global.getByRole('button',{name:'Проверить расчёт'}).click();await global.getByLabel('Назначение импорта').selectOption('sample');
 await global.getByRole('button',{name:'Добавить проверенные заказы'}).click();
 await expect(global.getByRole('status')).toContainText('уже импортированы');expect(await snapshot(page)).toEqual(saved);
});

test('full import exposes both differing commercial totals before any write',async({page})=>{
 await page.setViewportSize({width:390,height:720});await page.goto('http://127.0.0.1:8080/');
 await page.locator('details.ot-create-menu').evaluate(el=>{el.open=true;});
 await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Импорт заказов из чата'});
 const packet={version:1,data:[{name:'Учебный расчёт',w:[[1200,1000,200,2]],cost:[['Панель','шт.',1,500]],simple:[['Откосы','шт.',1,14000]],extended:[['Монтаж','шт.',1,15000]],mode:'Простое',fee:0,vat:0,paid:0,format:2000}],cat:[]};
 const before=await snapshot(page);await dialog.getByLabel('JSON расчёта заказа').fill(JSON.stringify(packet));await dialog.getByRole('button',{name:'Проверить расчёт'}).click();
 await expect(dialog).toContainText('Простое КП');await expect(dialog).toContainText('Расширенное КП');await expect(dialog).toContainText('Итоги КП не совпадают');expect(await snapshot(page)).toEqual(before);
 await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы',includeHidden:true})).toBeDisabled();expect(await snapshot(page)).toEqual(before);
 packet.data[0].extended[0][3]=14000;await dialog.getByLabel('JSON расчёта заказа').fill(JSON.stringify(packet));await dialog.getByRole('button',{name:'Проверить расчёт'}).click();await expect(dialog.getByRole('button',{name:'Добавить проверенные заказы'})).toBeEnabled();expect(await snapshot(page)).toEqual(before);
});
