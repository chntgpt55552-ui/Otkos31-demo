const {test,expect}=require('@playwright/test');
const {fixtures,source}=require('./ua04-reference-fixtures.cjs');
const url='http://127.0.0.1:8080/';
const key='otkos31_orders_alzex_one_journal_v1';

// Offline deterministic responder. Inputs come only from the actual exported task,
// never from the fixture or browser storage. The production app validates the result.
function reply(task,name){
 const {measurements:m,norms:n,cutting,finance,purchasePrices,commercialPrices,documents,importSchema}=task.sections;
 const proj=finance.quoteForecast;
 const mode=proj.mode==='extended'?'Расширенное':'Простое';
 const doc=documents.find(d=>d.kind==='quote'&&d.state===proj.source.replace('approved','saved')&&d.version===proj.version);
 if(!doc) throw Error('Нет коммерческих строк для проверяемого прогноза');
 const lines=rows=>rows.map(r=>[r.label??r.itemId,r.unit,r.quantity,r.unitPrice]);
 const windows=m.windows.map(w=>[w.height,w.width,w.parts[0].depth,w.count,w.parts[1].depth,w.parts[2].depth]);
 const groups=m.labelGroups??[];
 const label=(idx,kind)=>{
  const match=groups.findIndex(g=>g[kind].includes(idx+1));
  return match>=0?'Помещение '+(match+1):'Тип '+(idx+1);
 };
 const rows=lines(doc.rowsFrom==='commercialPrices'?commercialPrices:doc.rows);
 return {format:importSchema.format,version:importSchema.version,intent:importSchema.intent,payload:{version:1,
  data:[{name,w:windows,windowLabels:m.windows.map((_,i)=>label(i,'windowRows')),windowSegments:m.windows.map(w=>
   w.parts.map(p=>p.pieces?.map(({length,depth})=>[length,depth])??null)),
   windowPlanning:m.windows.map((_,i)=>{
    const settings=n.windows?.find(p=>p.row===i+1);
    if(!settings)return null;
    const {row,...rest}=settings;return rest;
   }),
   sills:(m.sills??[]).map((s,i)=>[label(i,'sillRows'),s.material??'Материал '+s.materialRef,s.length,s.depth,s.count]),
   paidWorks:finance.paidWorks,cost:lines(purchasePrices),simple:mode==='Простое'?rows:[],extended:mode==='Расширенное'?rows:[],
   mode,fee:proj.feeRate,vat:proj.vatRate,paid:0,format:cutting.height}],cat:[]}};
}
const money=x=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'}).format(x);
const db=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 await page.locator('details.ot-create-menu').evaluate(menu=>{menu.open=true;});
 await page.getByRole('button',{name:'ОТКОС31 AI',exact:true}).click();
 return page.getByRole('dialog',{name:'ОТКОС31 AI',exact:true});
}
async function exportTask(d,id){
 await d.getByRole('combobox',{name:/^Заказ/}).selectOption(id);
 await d.getByRole('button',{name:'Подготовить задание'}).click();
 const text=await d.getByLabel('Предпросмотр задания').inputValue();
 expect(text).not.toContain('UA04_PRIVATE_');
 return JSON.parse(text);
}
function validateLayout(cut,f){
 expect(cut).toMatchObject({width:3000,height:2000,status:'planned'});
 const sheets=cut.layouts[0].sheets;
 expect(sheets).toHaveLength(f.sheets);
 const parts=sheets.flatMap(s=>s.parts);
 expect(parts).toHaveLength(f.pieces);
 expect(new Set(parts.map(p=>p.partRow+':'+p.copy)).size).toBe(f.pieces);
 expect(parts.reduce((n,p)=>n+p.width*p.height,0)/1e6).toBe(f.area);
 for(const sheet of sheets)for(const [i,p] of sheet.parts.entries()){
  expect(p.x>=0&&p.y>=0&&p.x+p.width<=sheet.width&&p.y+p.height<=sheet.height).toBeTruthy();
  expect(sheet.parts.slice(i+1).every(q=>p.x+p.width<=q.x||q.x+q.width<=p.x||p.y+p.height<=q.y||q.y+q.height<=p.y)).toBeTruthy();
 }
 expect(cut.profileBars).toHaveLength(f.profile);
 if(f.profile)expect(cut.profileBars.flatMap(b=>b.parts.map(p=>p.length)).sort((a,b)=>a-b))
  .toEqual([...Array(12).fill(1850),...Array(3).fill(2350)]);
}
for(const [index,f] of fixtures.entries()){
 test('UA-04: '+f.label+' mobile reviewed JSON roundtrip through application core',async({page})=>{
  const original=source(f);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:index===0?320:430,height:844});
  const journal=[{id:'UA04_PRIVATE_TX',orderId:'separate-order-fixture',kind:'payment',amount:3,done:true,date:'2026-01-01'}];
  await page.addInitScript(({key,original,journal})=>{
   if(location.hostname==='127.0.0.1'&&!localStorage.getItem(key))
    localStorage.setItem(key,JSON.stringify({schemaVersion:1,orders:[original,{id:journal[0].orderId,name:"Контроль журнала",parent:null,status:"Просчёт"}],journal}));
  },{key,original,journal});
  await page.goto(url);
  const before=await db(page);
  expect(before.orders).toEqual(expect.arrayContaining([expect.objectContaining({id:original.id})]));
  let d=await open(page);
  const task=await exportTask(d,original.id);
  const finance=task.sections.finance;
  const [revenue,cost,fee,profit]=f.dollars;
  expect(finance.quoteForecast).toMatchObject({source:'approved',version:2,mode:f.mode,feeRate:f.fee,vatRate:f.vat,
   revenue:Math.round(revenue*100),cost:Math.round(cost*100),fee:Math.round(fee*100),profit:Math.round(profit*100)});
  expect(finance.journalStatus).toBe('unavailable');
  expect(finance.paidWorks).toHaveLength(f.historical.length);
  validateLayout(task.sections.cutting,f);
  const name='Контроль UA04 '+f.key;
  const result=reply(task,name);
  const alternate=structuredClone(result);
  const alt=alternate.payload.data[0];
  alt.name+=' Б';alt.cost[0][3]+=10;
  if(f.historical.length)alt.paidWorks=[];
  await d.getByText('Проверка и сравнение ответов ИИ',{exact:true}).click();
  const a=d.getByLabel('Ответ А · JSON',{exact:true});
  const b=d.getByLabel('Ответ Б · JSON (необязательно)');
  const check=d.getByRole('button',{name:'Проверить и сравнить'});
  const save=d.getByRole('button',{name:'Добавить как новый черновик'});
  const broken=structuredClone(result);broken.payload.data[0].transaction={kind:'payment'};
  await a.fill(JSON.stringify(broken));
  await check.click();
  await expect(d.locator('.ot-ai-response').getByRole('status')).toContainText('Неподдерживаемые поля');
  await expect(save).toBeDisabled();
  await a.fill(JSON.stringify(result));await b.fill(JSON.stringify(alternate));await check.click();
  const compared=d.getByRole('heading',{name:'Ответ А · '+name,exact:true}).locator('..');
  for(const [label,value] of [['Сумма КП',revenue],['Плановая себестоимость',cost],['Комиссия',fee],['Плановая прибыль',profit]]){
   const cell=compared.locator('dl>div').filter({has:page.getByText(label,{exact:true})});
   await expect(cell).toContainText('А · '+money(value));
   await expect(cell).toContainText('Разница · '+money(0));
  }
  for(const [label,count] of [['Окна, шт.',f.windowCount],['Откосы, п.м.',f.metres],['Подоконники, п.м.',f.sillsMetres]]){
   await expect(compared.locator('dl>div').filter({has:page.getByText(label,{exact:true})}))
    .toContainText('А · '+new Intl.NumberFormat('ru-RU').format(count));
  }
  await expect(d.getByRole('heading',{name:'Сравнение ответов А и Б'})).toBeVisible();
  await expect(d).toContainText('Себестоимость по строкам');
  if(f.historical.length){
   const peers=d.getByRole('heading',{name:'Сравнение ответов А и Б'}).locator('..');
   await expect(peers.locator('dl>div').filter({has:page.getByText('Исторические работы, поз.',{exact:true})})).toContainText('Разница · +1');
  }
  expect(await db(page)).toEqual(before);
  expect(await d.evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThanOrEqual(1);
  page.once('dialog',dlg=>dlg.dismiss());await save.click();expect(await db(page)).toEqual(before);
  page.once('dialog',dlg=>dlg.accept());await save.click();await expect(d).toBeHidden();
  const after=await db(page);
  const draft=after.orders.find(o=>o.name===name);
  expect(draft).toMatchObject({status:'Просчёт',quoteVersionsV1:[],importedPaidWorksV1:result.payload.data[0].paidWorks});
  expect(draft.windowTypes.map(w=>w.cutPlanningV1)).toEqual(f.w.map((_,i)=>f.planning(i)));
  expect(after.journal).toEqual(before.journal);
  expect(after.orders.filter(o=>o.id!==draft.id)).toEqual(before.orders);
  await page.reload();await page.locator('#oc-back').click();d=await open(page);
  const roundtrip=await exportTask(d,draft.id);
  validateLayout(roundtrip.sections.cutting,f);
  expect(roundtrip.sections.norms).toEqual(task.sections.norms);
  expect(roundtrip.sections.measurements).toEqual(task.sections.measurements);
  expect(roundtrip.sections.finance.quoteForecast).toEqual({...Object.fromEntries(Object.entries(finance.quoteForecast).filter(([k])=>k!=='version')),source:'draft'});
  await d.getByText('Проверка и сравнение ответов ИИ',{exact:true}).click();
  await a.fill(JSON.stringify(result));await check.click();
  await expect(d.locator('.ot-ai-response').getByRole('status')).toContainText('Заказ уже существует');
  await expect(save).toBeDisabled();expect(await db(page)).toEqual(after);
  expect(errors).toEqual([]);
 });
}
