const {test,expect}=require('@playwright/test');
const app='http://127.0.0.1:8080';
const key='otkos31_orders_alzex_one_journal_v1';
const journal=[{id:'local-tx',orderId:'local',kind:'payment',amount:3,done:true,date:'2026-01-01'}];
const fixture={schemaVersion:1,journal,orders:[{id:'local',name:'Контрольный заказ',parent:null,status:'Просчёт',
 importedCostsV1:[['Панель','шт.',2,10.15]],quoteDraftsV1:{mode:'simple',simple:[['Монтаж','м',3.9,100]],extended:[],vat:0,fee:16}}]};
function answer(name='Черновик А',price=110,overrides={},extra=[]){
 const order={name,w:[[1400,1100,200,1]],cost:[['Панель','шт.',2,10.15]],simple:[['Монтаж','м',3.9,price]],
  extended:[],mode:'Простое',fee:16,vat:0,format:2000,paid:0,...overrides};
 return JSON.stringify({format:'otkos31-ai-exchange',version:1,intent:'import-draft',payload:{version:1,data:[order,...extra],cat:[]}});
}
async function open(page,width){
 await page.setViewportSize({width,height:760});
 await page.addInitScript(({key,fixture})=>{
  if(location.origin==='http://127.0.0.1:8080'&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
 },{key,fixture});
 await page.goto(app);
 await page.locator('details.ot-create-menu').evaluate(menu=>{menu.open=true;});
 await page.getByRole('button',{name:'ОТКОС31 AI',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'ОТКОС31 AI',exact:true});
 await dialog.getByText('Проверка и сравнение ответов ИИ',{exact:true}).click();
 return dialog;
}
const current=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const check=dialog=>dialog.getByRole('button',{name:'Проверить и сравнить'});
const save=dialog=>dialog.getByRole('button',{name:'Добавить как новый черновик'});
test('UA-03 compares two alternatives with the program at 320px and saves only the explicitly chosen draft',async({page})=>{
 const d=await open(page,320);
 const before=await current(page);
 await d.getByLabel('Ответ А · JSON',{exact:true}).fill(answer());
 await d.getByLabel('Ответ Б · JSON (необязательно)').fill(answer('Черновик Б',120,{windowPlanning:[{allowance:37}]}));
 await check(d).click();
 const comparison=d.getByRole('heading',{name:'Сравнение ответов А и Б'}).locator('..');
 await expect(comparison).toContainText(/Разница · -39,00/);
 await expect(d).toContainText(/Программа \(черновое КП\) · 390,00/);
 await expect(d).toContainText(/Припуски и формат листа, Строки, режим и ставки КП/);
 expect(await d.evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThanOrEqual(1);
 expect(await current(page)).toEqual(before);
 await d.getByLabel('Какой ответ сохранить').selectOption('b');
 page.once('dialog',dlg=>dlg.dismiss());
 await save(d).click();
 expect(await current(page)).toEqual(before);
 page.once('dialog',dlg=>dlg.accept());
 await save(d).click();
 await expect(d).toBeHidden();
 const after=await current(page);
 expect(after.orders.filter(o=>before.orders.some(p=>o.id===p.id))).toEqual(before.orders);
 expect(after.orders.filter(o=>!before.orders.some(p=>o.id===p.id)).map(o=>[o.name,o.status,o.quoteVersionsV1,o.windowTypes?.[0]?.cutPlanningV1]))
  .toEqual([['Черновик Б','Просчёт',[],{allowance:37}]]);
 expect(after.journal).toEqual(before.journal);
});
test('UA-03 rejects invalid and duplicate JSON, invalidates a preview on edit, and blocks writes over a changed database at 430px',async({page})=>{
 const d=await open(page,430);
 const input=d.getByLabel('Ответ А · JSON',{exact:true});
 const status=d.locator('.ot-ai-response').getByRole('status');
 const prior=await current(page);
 await input.fill(answer('Ошибка',110,{paid:10}));
 await check(d).click();
 await expect(status).toContainText('сверки платежей');
 await expect(save(d)).toBeDisabled();
 await input.fill(answer('Контрольный заказ'));
 await check(d).click();
 await expect(status).toContainText('Заказ уже существует');
 await expect(save(d)).toBeDisabled();
 await d.getByLabel('Загрузить JSON ответа А').setInputFiles({name:'ответ.json',mimeType:'application/json',buffer:Buffer.from(answer())});
 await expect(input).toHaveValue(answer());
 await check(d).click();
 await expect(save(d)).toBeEnabled();
 await input.fill(answer('После изменений',110,{cost:[]}));
 await expect(save(d)).toBeDisabled();
 await check(d).click();
 await expect(d).toContainText('А · нет данных');
 const newer=await page.evaluate(key=>{
  const updated=JSON.parse(localStorage.getItem(key));updated.orders[0].name='Запись другой вкладки';
  const raw=JSON.stringify(updated);localStorage.setItem(key,raw);return raw;
 },key);
 await save(d).click();
 await expect(status).toContainText('База изменилась');
 expect(await current(page)).toEqual(prior);
 expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe(newer);
});
