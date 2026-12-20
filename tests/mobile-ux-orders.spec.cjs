const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
async function openCardFinance(page){
 const button=page.locator('#oc-tab-finance');
 if(await button.getAttribute('aria-expanded')!=='true')await chooseCardView(page,'transactions');
 await expect(button).toHaveAttribute('aria-expanded','true');
}
const syntheticFullReview=require('./fixtures/full-review-synthetic.cjs');
const {readFileSync}=require('node:fs');

async function disclose(panel){
 if(!await panel.evaluate(el=>el.open))await panel.locator(':scope > summary').click();
 await expect(panel).toHaveJSProperty('open',true);
}

async function calculationSection(page,key){
 const card=page.locator('#ot-order-card');
 const tab=card.getByRole('tab',{name:'Расчёт',exact:true});
 if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 const section=card.locator('[data-calc-section="'+key+'"]');
 await disclose(section);
 return section;
}

async function openProduction(page,route){
 const measure=await calculationSection(page,'measure');
 await measure.locator('[data-oc-route="'+route+'"]').click();
}

async function quoteEditorButton(page){
 const quote=await calculationSection(page,'quote');
 await disclose(quote.locator('[data-quote-actions]'));
 return quote.locator('[data-oc-route="kp"]');
}

async function openOrderConstructor(page){
 const management=page.locator('#oc-management');
 await disclose(management);
 await management.locator('[data-oc-route="constructor"]').click();
}

async function expectCutControls(dialog){
 const small=await dialog.locator('button:visible,summary:visible,select:visible').evaluateAll(nodes=>
  nodes.filter(el=>el.getBoundingClientRect().height<48).map(el=>el.getAttribute('aria-label')||el.textContent));
 expect(small).toEqual([]);
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
}

test('full review cutting opens original formats and marks without reordering stock as new',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const source=syntheticFullReview.withSupplement();
 source['геометрия']['карты_без_пересечений']['1500x3000']=structuredClone(source['геометрия']['карты_без_пересечений']['2000x3000']);
 for(const sheet of source['геометрия']['карты_без_пересечений']['1500x3000'])for(const part of sheet['детали']){
  for(const field of ['длина_мм','глубина_мм','x_мм','y_мм','проекция_x_мм','проекция_y_мм'])part[field]=String(part[field]);
 }
 const order=require('../full-review-import.js').preview(source).order;order.status='В работе';
 await page.addInitScript(order=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
 },order);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+order.id+'"]').click();
 const card=page.locator('#ot-order-card');
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 expect(before.orders[0].windowTypes.flatMap(row=>row.sourcePools||[])).toContainEqual(expect.objectContaining({newCount:1,existingCount:1}));
 await page.evaluate(()=>{
  window.sourceCutPackCalls=0;const pack=window.OtCutting.pack;
  window.OtCutting.pack=(...args)=>{window.sourceCutPackCalls++;return pack(...args);};
  window.print=()=>{window.sourceCutPrinted=document.querySelector('[data-cutting-print-document]').textContent;window.dispatchEvent(new Event('afterprint'));};
 });
 await openProduction(page,'cut');
 const dialog=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await expect(dialog).toHaveAttribute('data-source-cut','');
 await expect(page.locator('dialog[open]')).toHaveCount(1);
 await expect(dialog.locator('[data-source-cut-summary]')).toContainText('9 новых деталей');
 const format=dialog.getByLabel('Формат исходной карты');
 await expect(format.locator('option')).toHaveCount(2);
 await expect(format).toHaveValue('2000x3000');
 const expectedMarks=source['геометрия']['карты_без_пересечений']['2000x3000'][0]['детали'].map(part=>part['марка']);
 const marks=()=>dialog.locator('[data-cutting-mark]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-cutting-mark')));
 expect(await marks()).toEqual(expectedMarks);
 await expect(dialog.locator('[data-source-cut-map] svg')).toHaveAttribute('viewBox','0 0 3000 2000');
 const picker=dialog.locator('[data-sheet-parts] summary');
 await dialog.locator('[data-cutting-mark="W-S0"]').click();
 await expect(picker.locator('strong')).toHaveText('W-S0 · 1200 × 100 мм');
 await expect(picker.locator('span')).toHaveText('Цвет · белый');
 await expect(dialog.locator('[data-cut-selected]')).toHaveCount(1);
 await format.selectOption('1500x3000');
 await expect(dialog.locator('[data-cut-selected]')).toHaveCount(0);
 await expect(picker).toContainText('Детали листа · 9 шт.');
 await expect(dialog.locator('[data-source-cut-map] svg')).toHaveAttribute('viewBox','0 0 3000 1500');
 await expect(dialog.locator('[data-cutting-mark="W-S0"]')).toHaveAttribute('x','600');
 await expect(dialog.locator('[data-cutting-mark="W-S0"]')).toHaveAttribute('y','50');
 expect(await marks()).toEqual(expectedMarks);
 await dialog.getByRole('button',{name:'Печать / PDF',exact:true}).click();
 const printed=await page.evaluate(()=>window.sourceCutPrinted);
 expect(printed).toContain('Исходная карта полного расчёта · synthetic-review-1 · 3000 × 1500 мм');
 for(const mark of expectedMarks)expect(printed).toContain(mark);
 await dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
 await expect(dialog.locator('[data-source-cut-status]')).toContainText('сопоставить складскую деталь с замером и исключить её из новых заготовок');
 const target=dialog.getByLabel('Сторона или проём',{exact:true});
 await expect(target).toBeFocused();
 await expect(target).toBeInViewport({ratio:1});
 await expect(dialog.locator('[data-source-cut-status]')).toBeInViewport({ratio:1});
 await expect(dialog.getByLabel('Сверил цвет и направление детали')).toBeHidden();
 await expectCutControls(dialog);
 await expect(dialog.locator('[data-source-cut-summary]')).toContainText('9 новых деталей');
 await expect(dialog.getByRole('button',{name:'Подтвердить раскрой',exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>window.sourceCutPackCalls)).toBe(0);
 expect(await marks()).toEqual(expectedMarks);
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await expect(dialog).not.toContainText(/NaN|undefined/);
 await page.goBack();await expect(dialog).toHaveCount(0);
 await expect(card).toBeVisible();
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 expect(errors).toEqual([]);
});

test('full review saved quote keeps customer terms and source cutting map in seven PDFs and ZIP without posting',async({page})=>{
 test.setTimeout(60000);
 await page.setViewportSize({width:320,height:800});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const order=require('../full-review-import.js').preview(syntheticFullReview()).order;
 order.status='В работе';
 await page.addInitScript(order=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
 },order);
 await page.goto('http://127.0.0.1:8080/');
 // Capture the real card's read-only packet adapter, including its stock and journal readers.
 await page.evaluate(()=>{
  const render=window.otCalculationCard;
  window.otCalculationCard=new Proxy(render,{apply(target,self,args){
   window.fullReviewPacketContext=args[1];
   return Reflect.apply(target,self,args);
  }});
 });
 await page.locator('[data-orders-open="'+order.id+'"]').click();
 const card=page.locator('#ot-order-card');
 const initial=await page.evaluate(()=>window.otDatabaseSnapshot());
 await card.locator('#oc-next-action').click();
 const editor=page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
 const conditions=[
  ['Условия оплаты','Аванс после согласования заявки.','customerPaymentTermsV1'],
  ['Сроки выполнения','Монтаж в согласованную дату.','customerWorkTimelineV1'],
  ['Гарантийные условия','Условия гарантии по договору.','customerWarrantyTermsV1'],
 ];
 for(const [label,value] of conditions)await editor.getByLabel(label+' для клиента',{exact:true}).fill(value);
 await editor.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await editor.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 await expect(editor).toContainText('КП №1 зафиксировано');
 await page.goBack();
 await expect(editor).toHaveCount(0);
 const saved=await page.evaluate(()=>window.otDatabaseSnapshot());
 expect(saved.orders[0].quoteVersionsV1).toHaveLength(1);
 expect(saved.orders[0].quoteVersionsV1[0]).toMatchObject({version:1,total:269,fee:14});
 for(const [,value,key] of conditions)expect(saved.orders[0].quoteVersionsV1[0][key]).toBe(value);
 expect(saved.journal).toEqual(initial.journal);
 expect(saved.orders[0].windowTypes).toEqual(initial.orders[0].windowTypes);
 expect(saved.orders[0].importedCostsV1).toEqual(initial.orders[0].importedCostsV1);
 expect(saved.orders[0].calcPacketsV1).toHaveLength(1);
 const frozen=saved.orders[0].calcPacketsV1[0];
 expect(frozen.sourceReview).toMatchObject({sourceId:'synthetic-review-1',fresh:true,incompleteCost:true});
 expect(frozen.layout).toMatchObject({origin:'review-source',format:'2000x3000'});
 expect(frozen.layout.items).toHaveLength(9);
 expect(frozen.layout.sheets.flatMap(sheet=>sheet.parts)).toHaveLength(9);
 expect(frozen.sourceReview.commissions.map(row=>row.rate)).toEqual([4,10]);
 const dossier=await page.evaluate(()=>{
  const {order,packet}=window.fullReviewPacketContext;
  const docs=window.OtCalcPacket.dossier(order,order.quoteVersionsV1[0],packet);
  const invalid=[];
  for(const [i,doc] of docs.entries())for(const [j,block] of doc.blocks.entries()){
   for(const cell of [...(block.headers||[]),...(block.rows||[]).flat(),...(block.text?[block.text]:[])]){
    if(cell===undefined||typeof cell==='number'&&!Number.isFinite(cell)||/NaN|undefined/.test(String(cell)))invalid.push([i,j,String(cell)]);
   }
  }
  return {invalid,titles:docs.map(doc=>doc.title),texts:docs.map(doc=>doc.blocks.map(b=>b.text||[b.title,...b.rows||[]].flat().join(' ')).join('\n')),
   detailRows:docs[4].blocks.find(block=>block.title==='Ведомость деталей')?.rows,
   sheetParts:docs[4].blocks.filter(block=>block.sheet).flatMap(block=>block.sheet.parts).length};
 });
 expect(dossier.invalid).toEqual([]);expect(dossier.titles).toHaveLength(7);
 expect(dossier.detailRows).toHaveLength(9);expect(dossier.sheetParts).toBe(9);
 expect(dossier.detailRows.map(row=>row[0])).toEqual(frozen.layout.items.map(part=>part.sourceMark));
 expect(dossier.texts[4]).toContain('готовая складская деталь в раскрой не включена');
 for(const i of [2,5,6])expect(dossier.texts[i]).toContain('Себестоимость существующей складской детали неизвестна');
 expect(dossier.texts[5]).toContain('Банк 4 %');
 expect(dossier.texts[5]).toContain('Посредник 10 %');
 for(const i of [0,1])expect(dossier.texts[i]).not.toMatch(/Себестоимость|Прибыль|Зарплата/);
 for(const [label,value] of conditions){
  expect(dossier.texts[0]).toContain(label+':\n'+value);
  for(const text of dossier.texts.slice(1))expect(text).not.toContain(value);
 }
 const docs=await calculationSection(page,'docs');
 await docs.locator('[data-oc-route=docs]').click();
 const documents=page.getByRole('dialog',{name:'Предпросмотр PDF'});
 await documents.getByLabel('Документ PDF',{exact:true}).selectOption('packet');
 await page.evaluate(()=>{
  window.fullReviewPrinted=[];const original=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.fullReviewPrinted.push(String(text));return original.call(this,text,...args);};
 });
 let customerPdfBytes=null;
 for(const i of [0,1,2,3,4,5,6,-1]){
  const downloading=page.waitForEvent('download');
  await documents.locator('[data-packet="'+i+'"]').click();
  const file=await downloading,bytes=readFileSync(await file.path());
  const printed=await page.evaluate(()=>window.fullReviewPrinted.splice(0).join(''));
  expect(printed).not.toMatch(/NaN|undefined/);
  if(i>=0){
   expect(file.suggestedFilename()).toMatch(/\.pdf$/);expect(bytes.subarray(0,4).toString()).toBe('%PDF');
   if(i===5)expect(printed).toContain('Себестоимость существующей складской детали неизвестна');
   if(i===0){
    customerPdfBytes=bytes;
    expect(printed).not.toMatch(/Себестоимость|Прибыль|Зарплата|Расходы плана|Банк 4 %|Посредник 10 %/);
    for(const [label,value] of conditions){expect(printed).toContain(label+':');expect(printed).toContain(value);}
   }
  }else{
   expect(file.suggestedFilename()).toMatch(/\.zip$/);
   let offset=0,pdfs=0,sources=0,customerPdfs=0;
   while(bytes.readUInt32LE(offset)===0x04034b50){
    expect(bytes.readUInt16LE(offset+8)).toBe(0);
    const size=bytes.readUInt32LE(offset+18),nameLength=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28),start=offset+30+nameLength+extra;
    const name=bytes.subarray(offset+30,offset+30+nameLength).toString();
    if(name.endsWith('.pdf')){
     expect(bytes.subarray(start,start+4).toString()).toBe('%PDF');expect(size).toBeGreaterThan(1000);pdfs++;
     if(name.includes('КП заказчику')){
      expect(bytes.subarray(start,start+size).equals(customerPdfBytes)).toBe(true);
      customerPdfs++;
     }
    }else{
     expect(name).toBe('Исходный полный расчёт.json');
     expect(JSON.parse(bytes.subarray(start,start+size).toString())).toEqual(order.fullReviewV1.source);sources++;
    }
    offset=start+size;
   }
   expect(pdfs).toBe(7);expect(customerPdfs).toBe(1);expect(sources).toBe(1);expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  }
 }
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(saved);
 expect(await documents.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(errors).toEqual([]);
});

test('full review import uses one preview, keeps physical measurements and preserves existing data',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[{id:'retained-order',name:'Учебный сохранённый заказ',status:'В работе',parent:null}]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 const source=syntheticFullReview();
 async function importSnapshot(fromFile=false){
  const menu=page.locator('.ot-create-menu');
  if(!await menu.evaluate(el=>el.open))await menu.locator('summary').click();
  await page.getByRole('button',{name:'Импорт заказов из чата',exact:true}).click();
  const dialog=page.locator('dialog[open]');
  await expect(dialog).toHaveCount(1);
  const raw=dialog.getByLabel('JSON расчёта заказа');
  if(fromFile){
   await dialog.locator('input[type=file]').setInputFiles({name:'synthetic-review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});
   await expect(raw).toBeHidden();
   expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
  }else{
   await raw.fill(JSON.stringify(source));
   await dialog.getByRole('button',{name:'Проверить расчёт',exact:true}).click();
  }
  await expect(dialog).toContainText('Проёмы / узлы с указанным количеством: 2');
  await expect(dialog).toContainText('Себестоимость существующей складской детали неизвестна');
  await dialog.getByRole('button',{name:'Добавить проверенные заказы',exact:true}).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
 }
 await importSnapshot(true);
 const card=page.locator('#ot-order-card');
 await expect(card).toBeVisible();
 await expect(card.locator('#oc-sheet')).toBeHidden();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await expect(card.locator('[data-calc-section][open]')).toHaveCount(0);
 await expect(card.locator('[data-cc="revenue"]')).toHaveText('269 ₽');
 await expect(card.locator('[data-cc="planned"]')).toHaveText('213,06 ₽');
 await expect(card.locator('[data-cc="profit"]')).toHaveText('55,94 ₽');
 await expect(card.locator('#oc-volume')).toContainText('Проёмов с количеством: 2');
 await expect(card.locator('#oc-volume')).toContainText('9,4 п.м.');
 await expect(card.locator('.cc-head')).toContainText('Известные плановые затраты');
 const snapshot=card.locator('.cc-source');
 await snapshot.locator('summary').click();
 await expect(snapshot).toContainText('Суммы сверены с черновиком');
 await expect(snapshot).toContainText('4%');await expect(snapshot).toContainText('10%');
 await calculationSection(page,'measure');
 await expect(card.locator('#oc-sheet')).not.toContainText('undefined');
 const imported=await page.evaluate(()=>window.otDatabaseSnapshot());
 expect(imported.orders).toHaveLength(before.orders.length+1);
 expect(imported.orders[0]).toEqual(before.orders[0]);expect(imported.journal).toEqual(before.journal);
 const added=imported.orders.find(order=>order.fullReviewV1);
 expect(added.fullReviewV1.source).toEqual(source);expect(added.quoteVersionsV1).toEqual([]);
 const quote=await calculationSection(page,'quote');
 await expect(quote.locator('[data-cc-field="quote-0-3"]')).toBeVisible();
 await expect(card.locator('.vc-nav')).toHaveCount(0);
 expect((await card.locator('.cc-head').boundingBox()).y).toBeLessThan((await quote.boundingBox()).y);
 await expect(card.locator('#oc-add-window')).toBeHidden();
 await card.locator('[data-cc-field="quote-0-3"]').fill('21');
 await expect(card.locator('#oc-add-window')).toBeDisabled();
 await expect(card.locator('#oc-window-constructor')).toBeDisabled();
 await card.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await expect(snapshot).toBeHidden();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await disclose(snapshot);
 await expect(snapshot).toContainText('Данные заказа изменены; суммы ниже исторические');
 await expect(card.locator('[data-cc="revenue"]')).toHaveText('276 ₽');
 const edited=await page.evaluate(()=>window.otDatabaseSnapshot());
 await card.getByRole('button',{name:'К заказам',exact:true}).click();
 await importSnapshot();
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(edited);
 expect(edited.journal).toEqual(before.journal);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 expect(errors).toEqual([]);
});

test('one live calculation summary edits the quote and classified costs without duplicating the plan',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 const model=require('../full-review-import.js'),review=model.preview(syntheticFullReview.withSupplement());
 const seed={schemaVersion:7,devProjectsV1:true,orders:[],journal:[]};
 const imported=model.apply(seed,review);
 await page.addInitScript(db=>localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db)),imported.database);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').click();
 await page.locator('[data-orders-open="'+imported.orderId+'"]').click();
 const card=page.locator('#ot-order-card'), read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 const stack=card.locator('[data-calc-costs]'), total=key=>card.locator('[data-cc="'+key+'"]');
 await expect(stack).toHaveCount(1);
 await expect(total('cost')).toHaveText('175,40 ₽');
 await expect(total('planned')).toHaveText('213,06 ₽');
 await expect(stack.locator(':scope > summary [data-cc=planned]')).toBeVisible();
 await expect(card.locator('.vc-nav')).toHaveCount(0);
 const quote=await calculationSection(page,'quote');
 await quote.locator('[data-cc-field="quote-0-3"]').fill('21');
 await disclose(stack);
 await expect(quote).toHaveJSProperty('open',false);
 const labour=stack.locator('[data-cost-group=labour]');
 await expect(labour).not.toHaveAttribute('open','');
 await labour.locator(':scope > summary').click();
 const rate=labour.getByRole('textbox',{name:'Ставка, ₽'}).first();
 await expect(rate).toHaveJSProperty('readOnly',true);
 await stack.getByLabel('Разрешить корректировку затрат').check();
 await rate.fill('300');
 await expect(total('revenue')).toHaveText('276 ₽');
 await expect(total('cost')).toHaveText(/2\s201,80 ₽/);
 await expect(total('planned')).toHaveText(/2\s240,44 ₽/);
 await expect(total('profit')).toHaveCSS('color','rgb(255, 115, 115)');
 await expect(total('margin')).toHaveCSS('color','rgb(255, 115, 115)');
 expect(await read()).toEqual(before);
 await card.getByRole('button',{name:'Сохранить изменения',exact:true}).click();
 const after=await read();
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(after.orders[0].quoteDraftsV1.simple[0][3]).toBe(21);
 await expect(total('planned')).toHaveText(/2\s240,44 ₽/);
 expect(await card.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
});

for(const width of [320,430,1024]){
 test('UX direct measurements and optional window constructor preserve data at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   const key='otkos31_orders_alzex_one_journal_v1';
   if(localStorage.getItem(key))return;
   localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[{
    id:'direct-measure',name:'Учебный прямой ввод',status:'В работе',parent:null,
    windowTypes:[{id:'direct-type',name:'Окно 1',count:1,mode:'simple',geometry:'rectangle',width:1000,height:1500,depth:200,
     parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:1000,depth:200}]}]
   }]}));
  });
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="direct-measure"]').click();
  const card=page.locator('#ot-order-card');
  const before=await page.evaluate(()=>window.otDatabaseSnapshot());
  const quick=card.locator('#oc-add-window');
  const construct=card.getByRole('button',{name:'Замеры и эскизы',exact:true});
  await expect(card.getByRole('tab')).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await expect(quick).toBeInViewport({ratio:1});
  await expect(card.getByRole('button',{name:'Открыть расчёт',exact:true})).toHaveCount(0);
  await expect(card.locator('.oc-measure-line #oc-add-window')).toHaveAccessibleName('Добавить окно');
  await expect(construct).toBeHidden();
  expect((await quick.boundingBox()).height).toBeGreaterThanOrEqual(48);
  await quick.click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.getByRole('dialog',{name:'Окна и размеры'}).getByLabel('Высота, мм',{exact:true})).toBeVisible();
  await page.goBack();await expect(quick).toBeFocused();
  await calculationSection(page,'measure');
  await expect(construct).toBeInViewport({ratio:1});
  expect((await construct.boundingBox()).height).toBeGreaterThanOrEqual(48);
  await construct.click();
  await expect(page).toHaveURL(/\/measurements$/);
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(card.locator('#ot-project-constructor')).toHaveCount(0);
  const editor=page.getByRole('dialog',{name:'Окна и размеры'});
  await editor.getByRole('button',{name:'Контур пальцем'}).click();
  await expect(editor.locator('svg.wm-contour')).toBeVisible();
  expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.goBack();
  await editor.getByRole('alertdialog').getByText('Выйти без сохранения').click();
  await expect(construct).toBeFocused();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(card.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
 });
}

test('UX empty measurements have one primary entry and passport expands inside the order',async({page})=>{
 await page.setViewportSize({width:320,height:800});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[{id:'direct-empty',name:'Учебный пустой замер',status:'В работе',parent:null}]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="direct-empty"]').click();
 const card=page.locator('#ot-order-card');
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 await expect(card.getByRole('button',{name:'Ввести замеры',exact:true})).toHaveCount(1);
 await calculationSection(page,'measure');
 await card.getByRole('button',{name:'Замеры и эскизы',exact:true}).click();
 const editor=page.getByRole('dialog',{name:'Окна и размеры'});
 await expect(editor.getByRole('button',{name:'Сохранить замеры',exact:true})).toBeVisible();
 await expect(editor.getByLabel('Высота, мм',{exact:true})).toBeVisible();
 await page.goBack();
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await card.locator('#oc-management > summary').click();
 const object=card.locator('#oc-info > [data-pass-group="object"]');
 const heading=object.locator('summary .oc-section-name');
 const wasOpen=await object.evaluate(el=>el.open);
 await heading.click();
 await expect(heading).toHaveAttribute('aria-expanded',String(!wasOpen));
 expect(await object.evaluate(el=>el.open)).toBe(!wasOpen);
 await expect(card.locator('.ot-section-card')).toHaveCount(0);
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
 await expect(card.locator('.vc-wages')).toHaveCount(0);
});

for(const width of [320,375,390,430,1024]){
 test('UX-02: opt-in order list preserves filters and controls at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const screen=page.locator('#orders-screen');
  const filter=screen.locator('#ot-orders-status');
  const previous=await filter.inputValue();
  const orderCount=await screen.locator('[data-orders-open]').count();
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  expect(await filter.inputValue()).toBe(previous);
  expect(await screen.locator('[data-orders-open]').count()).toBe(orderCount);
  if(width<=430){
   const scroll=await screen.evaluate(el=>el.scrollWidth-el.clientWidth);
   expect(scroll).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  expect(errors).toEqual([]);
 });
}

for(const width of [320,375,390,430,1024]){
 test('UX-03 order card tabs and journal at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open]').first().click();
  const card=page.locator('#ot-order-card');
  const tabs=card.getByRole('tab');
  await expect(tabs).toHaveText(['Обзор','Расчёт','Ход работ','Финансы']);
  await expect(tabs.first()).toHaveAttribute('aria-selected','true');
  await expect(card.locator('#oc-management')).toBeVisible();
  for(const [tab,section] of [['Расчёт','#oc-sheet .cc-head'],['Ход работ','#oc-progress'],['Финансы','#oc-cash-panel'],['Обзор','#oc-management']]){
   const button=card.getByRole('tab',{name:tab,exact:true});
   await button.click();
   await expect(button).toHaveAttribute('aria-selected','true');
   await expect(card.locator(section)).toBeVisible();
   expect(await button.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  for(let n=0;n<4;n++){
   await tabs.nth(n).press('ArrowRight');
   const next=tabs.nth((n+1)%4);
   await expect(next).toBeFocused();
   await expect(next).toHaveAttribute('aria-selected','true');
   await expect(card.getByRole('tab',{selected:true})).toHaveCount(1);
  }
  await tabs.first().press('ArrowLeft');
  await expect(tabs.last()).toBeFocused();
  await tabs.last().press('Home');
  await expect(tabs.first()).toBeFocused();
  await tabs.first().press('End');
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await openCardFinance(page);
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await expect(card.locator('#oc-full')).toBeVisible();
  const inline=card.locator('#az-app.az-inline');
  await expect(inline).toBeVisible();
  await expect(inline.locator('#az-back')).toBeHidden();
  await expect(card.locator('[data-oc-route="finance"]')).toHaveCount(0);
  const before=await page.evaluate(()=>window.otDatabaseSnapshot());
  const journal=card.locator('#oc-summary [data-oc-fin="receivable"]');
  await journal.scrollIntoViewIfNeeded();
  const position=await card.evaluate(el=>el.scrollTop);
  await journal.click();
  await expect(page.locator('#az-app.az-on')).toBeVisible();
  await page.goBack();
  await expect(card).toBeVisible();
  await expect(inline).toBeVisible();
  await expect(card.locator('#oc-tab-finance')).toHaveAttribute('aria-expanded','true');
  await expect(journal).toBeFocused();
  expect(await card.evaluate(el=>el.scrollTop)).toBe(position);
  expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
  await tabs.first().click();
  await openOrderConstructor(page);
  const constructor=card.locator('#ot-project-constructor');
  await expect(constructor).toBeVisible();
  const next=constructor.getByRole('button',{name:/^Далее ·/});
  const stages=constructor.getByRole('combobox',{name:'Этап конструктора'});
  for(const name of ['Замеры','Виды работ','Материалы и раскрой','Себестоимость','КП','Подтверждение']){
   await next.click();
   await expect(stages.locator('option:checked')).toHaveText(name);
   const bounds=await stages.boundingBox();
   expect(bounds.height).toBeGreaterThanOrEqual(48);
   expect(bounds.width).toBeGreaterThanOrEqual(48);
   expect(await constructor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }
  await constructor.getByRole('button',{name:'Назад к карточке заказа'}).click();
  await expect(tabs.first()).toHaveAttribute('aria-selected','true');
  expect(errors).toEqual([]);
 });
}

for(const width of [320,360,375,390,412,430,1024]){
 test.describe('UX-06 at '+width+'px',()=>{
  test.use({viewport:{width,height:580},isMobile:width<=430,hasTouch:width<=430});
  test('order operation layout and controls',async({page})=>{
   const fixture={
    schemaVersion:1,
    orders:[{id:'ux06',name:'Синтетический заказ',status:'В работе'}],
    journal:[
     {id:'work-06',orderId:'ux06',kind:'accrual',name:'Откосы '+('длинное название '.repeat(16)),date:'2026-12-01',amount:1000,qty:10,unit:'п/м',done:false},
     {id:'stage-06',orderId:'ux06',kind:'salaryPlan',workId:'work-06',stageId:'ux06-stage',name:'Этап монтажа',date:'2026-12-01',amount:80,qty:4,unit:'п/м',done:true},
     {id:'payment-06',orderId:'ux06',kind:'payment',name:'Аванс',date:'2026-12-01',amount:500,account:'Наличные',done:true,paid:true},
     {id:'payment-06-second',orderId:'ux06',kind:'payment',name:'Оплата',date:'2026-12-01',amount:50,account:'Наличные',done:true,paid:true},
    ],
   };
   await page.addInitScript(data=>{
    const key='otkos31_orders_alzex_one_journal_v1';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
   },fixture);
   await page.goto('http://127.0.0.1:8080/');
   expect(await page.evaluate(()=>innerWidth)).toBe(width);
   await page.locator('[data-orders-open="ux06"]').click();
   const card=page.locator('#ot-order-card');
   await openCardFinance(page);
   const menu=card.locator('#oc-operation-menu');
   await expect(menu).toHaveJSProperty('open',false);
   await disclose(menu);
   const launch=menu.locator('[data-oc-route="order-operation"]');
   await expect(launch).toHaveText('Корректировка и возврат');
   const launchSize=await launch.boundingBox();
   expect(launchSize.height).toBeGreaterThanOrEqual(48);
   expect(launchSize.width).toBeGreaterThanOrEqual(48);
   await launch.click();
   const modal=page.getByRole('dialog',{name:'Операция по заказу'});
   const preview=modal.getByRole('button',{name:'Предпросмотр'});
   const post=modal.getByRole('button',{name:'Провести'});
   const cancel=modal.getByRole('button',{name:'Отмена'});
   const type=modal.getByLabel('Тип операции');
   const reason=modal.getByLabel('Причина');
   const comparison=modal.getByRole('region',{name:'До → После'});
   const getJournal=()=>page.evaluate(()=>window.otDatabaseSnapshot().journal);
   async function checkLayout(){
    const layout=await modal.evaluate(el=>{
     const nodes=[...el.querySelectorAll('button,input,select,textarea')].filter(n=>n.getClientRects().length);
     return {
      overflow:el.scrollWidth-el.clientWidth,
      pageOverflow:document.documentElement.scrollWidth-innerWidth,
      targets:nodes.map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height]),
     };
    });
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.pageOverflow).toBeLessThanOrEqual(1);
    for(const [w,h] of layout.targets){expect(w).toBeGreaterThanOrEqual(48);expect(h).toBeGreaterThanOrEqual(48);}
   }
   await checkLayout();
   expect(await modal.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
   await expect(cancel).toBeInViewport();
   await preview.click();
   await expect(modal.getByRole('alert')).toHaveText('Укажите причину операции.');
   await expect(post).toBeDisabled();
   await reason.fill('Проверка формы');
   await preview.click();
   await expect(comparison).toBeFocused();
   await expect(comparison).toContainText('1\u00a0000 ₽ → 1\u00a0000 ₽');
   await expect(comparison.getByText('Мне должны по проекту')).toBeInViewport();
   await expect(post).toBeEnabled();
   await expect(post).toBeInViewport();
   await checkLayout();
   await type.selectOption('executionReversal');
   await expect(comparison).toBeHidden();
   await expect(modal).toContainText('Объём сторнирования 4 п/м');
   await expect(post).toBeDisabled();
   await checkLayout();
   await type.selectOption('customerRefund');
   const source=modal.getByLabel('Исходная запись');
   const amount=modal.getByLabel('Сумма, ₽');
   await amount.fill('25');
   await preview.click();
   await expect(comparison).toContainText('550 ₽ → 525 ₽');
   await source.selectOption('payment-06-second');
   await expect(post).toBeDisabled();
   await expect(comparison).toBeHidden();
   await expect(modal).toContainText('Доступно к возврату 50 ₽');
   await amount.fill('25');
   await preview.click();
   await reason.fill('Причина уточнена');
   await expect(post).toBeDisabled();
   await expect(comparison).toBeHidden();
   await checkLayout();
   await expect(cancel).toBeInViewport();
   await cancel.click();
   await expect(modal).toHaveCount(0);
   await expect(menu).toHaveJSProperty('open',false);
   await expect(menu.locator(':scope > summary')).toBeFocused();
   expect(await getJournal()).toEqual(fixture.journal);

   await disclose(menu);
   await launch.click();
   await type.selectOption('customerRefund');
   await amount.fill('25');
   await reason.fill('Проверка проведения');
   await preview.click();
   if(width<=430)await post.tap();
   else await post.click();
   await expect(modal).toHaveCount(0);
   const saved=await getJournal();
   expect(saved.slice(0,-1)).toEqual(fixture.journal);
   expect(saved.at(-1)).toMatchObject({kind:'customerRefund',paymentId:'payment-06',amount:25});
   await expect(page.locator('#oc-tab-finance')).toHaveAttribute('aria-expanded','true');
   await expect(card.locator('#oc-summary').getByRole('button',{name:/Получено/})).toContainText('525 ₽');
  });
 });
}

for(const width of [320,360,375,390,412,430,1024]){
 test('UX-08 cross-module navigation preserves database at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
  const before=await snapshot();
  const nav=page.locator('#ot-module-nav'),panel=page.locator('#ot-module-page');
  const filter=page.locator('#ot-orders-status');
  await nav.locator('[data-module=orders]').click();
  const statusSummary=page.locator('#ot-status-summary');
  const chips=page.locator('#ot-status-chips');
  if(!(await chips.isVisible()))await statusSummary.click();
  await expect(chips).toBeVisible();
  const initial=await filter.inputValue();
  const alternative=initial==='all'?'В работе':'all';
  const chip=chips.locator('button[data-value="'+alternative+'"]');
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed','true');
  const status=await filter.inputValue();
  expect(status).toBe(alternative);
  for(const module of ['stock','finance','directories','home','orders']){
   if(width<=430&&['directories','home'].includes(module)){
    await nav.locator('[data-ux-more]').click();
    await page.locator('#ot-ux-more-menu [data-ux-target='+module+']').click();
   }else await nav.locator('[data-module='+module+']').click();
   await expect(nav.locator('[data-module='+module+']')).toHaveAttribute('aria-current','true');
   if(module==='orders')await expect(panel).toBeHidden();
   else {await expect(panel).toBeVisible();expect(await panel.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);}
   expect(await snapshot()).toEqual(before);
  }
  expect(await filter.inputValue()).toBe(status);
  await page.reload();
  const expected={...before,schemaVersion:1};
  expect(await snapshot()).toEqual(expected);
  await page.reload();
  expect(await snapshot()).toEqual(expected);
  expect(errors).toEqual([]);
 });
}


for(const width of [320,390,430]){
 test('UX-08 backup roundtrip and rejected import '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:844});
  const key='otkos31_orders_alzex_one_journal_v1';
  const db={schemaVersion:1,devProjectsV1:true,orders:[{id:'ux08-fixture',name:'UX08 synthetic',parent:null,status:'В работе',date:'2026-12-05',quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м.',2,750]],extended:[],vat:0,fee:0}}],journal:[]};
  await page.addInitScript(({key,db})=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(db));},{key,db});
  await page.goto('http://127.0.0.1:8080/');
  const read=()=>page.evaluate(k=>JSON.parse(window.otStorage.getItem(k)),key);
  const original=await read();
  await page.locator('#ot-backup-button').click();
  const panel=page.locator('#ot-backup-panel');
  await expect(panel).toBeVisible();
  const download=page.waitForEvent('download');
  await panel.locator('#ot-export').click();
  const file=await download;
  const payload=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));
  expect(payload.format).toBe('otkos31-backup');expect(payload.version).toBe(2);
  expect(payload.database).toEqual(original);
  expect(payload.database.orders[0].quoteDraftsV1).toEqual(db.orders[0].quoteDraftsV1);
  const upload=async data=>panel.locator('#ot-import-file').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await upload({...payload,database:{...payload.database,schemaVersion:999}});
  await expect(panel.locator('#ot-backup-message')).toContainText('Импорт остановлен');
  expect(await read()).toEqual(original);
  const changed=structuredClone(payload);changed.database.orders[0].name='UX08 restored';
  await Promise.all([
   page.waitForEvent('dialog').then(dialog=>dialog.dismiss()),
   upload(changed),
  ]);
  await expect.poll(read).toEqual(original);
  page.once('dialog',d=>d.accept());
  await Promise.all([page.waitForEvent('load'),upload(changed)]);
  await expect.poll(async()=> (await read()).orders[0].name).toBe('UX08 restored');
  expect((await read()).orders[0].quoteDraftsV1).toEqual(db.orders[0].quoteDraftsV1);
  await page.locator('#ot-backup-button').click();
  page.once('dialog',d=>d.accept());
  await upload(changed);
  await expect(panel.locator('#ot-backup-message')).toContainText('Эта копия уже восстановлена');
  expect((await read()).orders).toHaveLength(1);
 });
}

for(const width of [320,390,430]){
test('UX-08 mobile saved draft navigation '+width+'px',async({page})=>{
 await page.setViewportSize({width,height:844});
 const key='otkos31_orders_alzex_one_journal_v1';
 await page.addInitScript(key=>{
  if(localStorage.getItem(key))return;
  const windowTypes=[1,2,3].map(n=>({
   id:'type-'+n,name:'Контрольный тип '+n,count:1,mode:'simple',geometry:'rectangle',
   width:1800,height:1550,depth:280,
   parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:n+':'+i,side,length:i===2?1800:1550,depth:280,enabled:true})),
  }));
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,journal:[],orders:[{
   id:'wizard-fixture',name:'Проект для конструктора',parent:null,status:'В работе',windowTypes,
  }]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="wizard-fixture"]').click();
 await openOrderConstructor(page);
 const constructor=page.locator('#ot-project-constructor');
 const stages=constructor.getByRole('combobox',{name:'Этап конструктора'});
 const editor=page.locator('dialog.ot-constructor-fullscreen[open]');
 const openMeasurements=()=>constructor.getByRole('button',{name:/Замеры и эскизы|Ввести замеры/}).click();
 const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await snapshot();
 await stages.selectOption('measure');
 await openMeasurements();
 for(const [name,mode] of [['Контрольный тип 2','advanced'],['Контрольный тип 3','custom']]){
  const row=editor.locator(`details:has(> summary:has-text("${name} · 1 шт."))`);
  await row.locator(':scope > summary').click();
  await row.getByRole('button',{name:mode==='custom'?'Контур пальцем':'Вид детали и стыки',exact:true}).click();
 }
 await editor.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(editor).toHaveCount(0);
 await expect(stages).toHaveValue('measure');
 expect((await snapshot()).orders[0].windowTypes.map(w=>w.mode)).toEqual(['simple','advanced','custom']);
 await constructor.getByRole('button',{name:/^Далее ·/}).click();
 await expect(stages).toHaveValue('works');
 await constructor.getByRole('button',{name:'Предыдущий этап'}).click();
 await expect(stages).toHaveValue('measure');
 await stages.selectOption('quote');
 const openQuote=async()=>{
  await constructor.getByRole('button',{name:/Коммерческое предложение/}).click();
  await expect(editor.getByRole('heading',{name:'Просчёт и коммерческие предложения'})).toBeVisible();
 };
 await openQuote();
 await editor.getByRole('button',{name:'Добавить объём работ'}).click();
 await editor.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 await expect(editor.getByRole('status')).toContainText('Черновик сохранён');
 await editor.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(stages).toHaveValue('quote');
 await page.reload();
 await expect(stages).toHaveValue('quote');
 await openQuote();
 await expect(editor.getByText('Позиции черновика', {exact:true})).toBeVisible();
 await page.goBack();
 await expect(editor).toHaveCount(0);
 await expect(stages).toHaveValue('quote');
 const saved=await snapshot();
 expect(saved.orders.map(o=>o.id)).toEqual(before.orders.map(o=>o.id));
 expect(saved.orders[0].quoteDraftsV1.simple).toHaveLength(1);
 expect(saved.orders[0].quoteVersionsV1??[]).toEqual([]);
 expect(saved.journal).toEqual(before.journal);
});
}

test('constructor materials shows the chosen plan and flags extras without writing to the journal',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 const key='otkos31_orders_alzex_one_journal_v1';
 const data={schemaVersion:1,devProjectsV1:true,journal:[],orders:[{
  id:'materials-ux',name:'Учебный заказ материалов',parent:null,status:'В работе',
  windowTypes:[{id:'one',name:'Окно 1',mode:'simple',geometry:'rectangle',width:1000,height:1200,depth:200,count:2,
   parts:[{id:'l',side:'Левая',length:1200,depth:200,enabled:true},{id:'r',side:'Правая',length:1200,depth:200,enabled:true},
    {id:'t',side:'Верхняя',length:1000,depth:200,enabled:true}],cutPlanningV1:{useProfile:false}}],
  importedSillsV1:[{label:'Тест',material:'Тестовый подоконник',length:1400,depth:300,count:2}]
 }]};
 await page.addInitScript(([k,initial])=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(initial));},[key,data]);
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="materials-ux"]').click();
 await openOrderConstructor(page);
 const dialog=page.locator('dialog[data-order-planning][open]');
 const step=page.locator('#ot-project-constructor');
 await step.getByRole('combobox',{name:'Этап конструктора'}).selectOption('cut');
 const region=step.getByRole('region',{name:'Потребность в материалах'});
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 await expect(region).toContainText('Предварительный расчёт по нормам');
 await expect(region.getByText(/^Сэндвич 1500×3000 · \d+ лист/)).toBeVisible();
 expect(before.orders[0].calculationV1).toBeUndefined();
 await region.getByText('Дополнительные материалы · проверить',{exact:true}).click();
 await expect(region.getByText('Перлфикс',{exact:true})).toBeVisible();
 await expect(region.getByText('Заглушки',{exact:true})).toBeVisible();
 await expect(region).toContainText('Уточните применимость и количество');
 await region.getByText('Подоконники · 2 шт. по замерам',{exact:true}).click();
 await expect(region.getByText(/0,84 м²/)).toBeVisible();
 await expect(region.getByText(/не объём закупки/)).toBeVisible();
 expect(await read()).toEqual(before);

 await step.getByRole('button',{name:'Сравнить форматы и нормы',exact:true}).click();
 await expect(dialog).toBeVisible();
 await dialog.getByRole('button',{name:'Сравнить форматы и себестоимость',exact:true}).click();
 await dialog.getByText(/^1500×3000 · \d+ лист\./).click();
 await dialog.getByRole('button',{name:'Сохранить вариант 1500×3000',exact:true}).click();
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(region).toContainText('По выбранному формату');
 await expect(region.getByText(/^Сэндвич 1500×3000 · \d+ лист/)).toBeVisible();
 await expect(region.getByText(/^Пена SOUDAL · 1 шт\./)).toBeVisible();
 await expect(region.getByText(/^F-профиль/)).toHaveCount(0);
 await expect(region).toContainText('Склад не сверялся');
 expect(await region.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const after=await read();
 expect(after.journal).toEqual(before.journal);
 expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(after.orders[0].calculationV1.chosen).toBe(0);
 await page.reload();
 await step.getByRole('combobox',{name:'Этап конструктора'}).selectOption('cut');
 await expect(region.getByText(/^Сэндвич 1500×3000 · \d+ лист/)).toBeVisible();
 expect(await read()).toEqual(after);
 expect(errors).toEqual([]);
});

test('constructor manual materials persist, allow editing and leave legacy stock and quote untouched',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 const key='otkos31_orders_alzex_one_journal_v1';
 const data={schemaVersion:1,devProjectsV1:true,orders:[
  {id:'manual-ux',name:'Учебный заказ с черновиком',parent:null,status:'В работе',
   quoteDraftsV1:{mode:'simple',simple:[['Откосы','п.м.',3,800]],extended:[],vat:0},
   quoteVersionsV1:[{mode:'simple',rows:[['Откосы','п.м.',3,800]],version:1,total:2400,vat:0}]},
  {id:'another-ux',name:'Другой учебный заказ',parent:null,status:'В работе'}],journal:[
  {id:'stock-in',name:'Пена',kind:'purchase',qty:10,unit:'баллон',price:100,amount:1000,done:true,paid:false,date:'2026-12-01',location:'Основной склад'},
  {id:'stock-out',name:'Пена',kind:'stockOut',orderId:'manual-ux',qty:1,unit:'баллон',done:true,date:'2026-12-02',location:'Основной склад'}]};
 await page.addInitScript(([k,initial])=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(initial));},[key,data]);
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="manual-ux"]').click();
 await openOrderConstructor(page);
 const step=page.locator('#ot-project-constructor');
 const materials=step.locator('[data-material-draft]');
 const openDraft=async()=>{
  await step.getByRole('combobox',{name:'Этап конструктора'}).selectOption('cut');
  await materials.locator('summary').click();
 };
 const button=name=>materials.getByRole('button',{name,exact:true});
 const field=label=>materials.getByLabel(label,{exact:true});
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const stockState=()=>page.evaluate(()=>['otRemnantsV1','otkos31_tx_directories_v1'].map(key=>localStorage.getItem(key)));
 const baseline=await read(), stock=await stockState();
 expect(baseline.journal.find(x=>x.id==='stock-out').stockCost).toBeUndefined();
 const checkUnchanged=async()=>{
  const {materialsDraftV1,...order}=(await read()).orders[0];
  expect(order).toEqual(baseline.orders[0]);
  expect((await read()).orders[1]).toEqual(baseline.orders[1]);
  expect((await read()).journal).toEqual(baseline.journal);
  expect(await stockState()).toEqual(stock);
  return materialsDraftV1;
 };

 await openDraft();
 await button('+ Материал').click();
 await field('Из справочника').selectOption({label:'Перлфикс'});
 await expect(field('Название')).toHaveValue('Перлфикс');
 await expect(field('Единица')).toHaveValue('мешок');
 await expect(field('Закупочная цена за единицу, ₽')).toHaveValue('');
 await field('Количество').fill('0');
 await button('Сохранить позицию').click();
 await expect(materials.getByRole('status')).toContainText('количество материала');
 expect(await read()).toEqual(baseline);
 await field('Количество').fill('1,5');
 await button('Сохранить позицию').click();
 await expect(materials.getByText('Без цены: 1. Эти строки не входят в указанную сумму.')).toBeVisible();
 expect(await checkUnchanged()).toEqual([{name:'Перлфикс',unit:'мешок',qty:1.5,price:null}]);

 await page.reload();
 await openDraft();
 await button('Изменить Перлфикс').click();
 await field('Закупочная цена за единицу, ₽').fill('123,45');
 await button('Сохранить позицию').click();
 await expect(materials.locator('summary')).toContainText('185,18');
 await button('+ Материал').click();
 await field('Название').fill(' ПЕРЛФИКС ');
 await field('Единица').fill('мешок');
 await field('Количество').fill('1');
 await field('Закупочная цена за единицу, ₽').fill('0');
 await button('Сохранить позицию').click();
 await expect(materials.getByRole('status')).toContainText('уже есть');
 expect(await checkUnchanged()).toEqual([{name:'Перлфикс',unit:'мешок',qty:1.5,price:123.45}]);
 await button('Отмена').click();
 await button('Изменить Перлфикс').click();
 await button('Удалить позицию').click();
 await expect(materials.getByRole('status')).toContainText('удалена');
 expect(await checkUnchanged()).toEqual([]);
 await page.reload();
 await openDraft();
 await expect(button('Изменить Перлфикс')).toHaveCount(0);
 expect(await checkUnchanged()).toEqual([]);
 expect(await materials.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(errors).toEqual([]);
});

const previewDraft={mode:'simple',simple:[['Откосы','п.м.',10,900]],extended:[],fee:0,vat:0};
const previewVersion={mode:'simple',version:1,rows:[['Откосы','п.м.',10,720]],total:7200,fee:10,vat:20};
const previewLegacy={gross:650000,discount:0,total:650000,lines:[{name:'Откосы',unit:'п.м.',quantity:10,amount:650000}]};

async function openManualPreviewOrder(page,fields,width){
 await page.setViewportSize({width,height:740});
 const order={id:'preview-ux',name:'Учебный предпросмотр',parent:null,status:'В работе',
  importedCostsV1:[['Монтаж откосов','п.м.',10,300],['Малярная лента','шт.',2,500]],
  materialsDraftV1:[
   {name:'Пена',unit:'баллон',qty:2,price:500},{name:'Грунт',unit:'канистра',qty:1,price:null},
   {name:'Прокладка',unit:'шт.',qty:1,price:0},{name:'МАЛЯРНАЯ   ЛЕНТА',unit:'шт',qty:1,price:999},
  ],...fields};
 const journal=[{id:'preview-stock-in',kind:'purchase',name:'Пена',qty:10,unit:'баллон',price:100,
  amount:1000,done:true,paid:false,date:'2026-12-01',location:'Основной склад'},
  {id:'preview-stock-out',kind:'stockOut',orderId:order.id,name:'Пена',qty:1,unit:'баллон',
   done:true,date:'2026-12-02',location:'Основной склад'}];
 await page.addInitScript(data=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(data));
 },{schemaVersion:1,devProjectsV1:true,orders:[order],journal});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="preview-ux"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 return card;
}

const previewStorage=page=>page.evaluate(()=>({
 database:window.otDatabaseSnapshot(),
 persisted:localStorage.getItem('otkos31_orders_alzex_one_journal_v1'),
 remnants:localStorage.getItem('otRemnantsV1'),directories:localStorage.getItem('otkos31_tx_directories_v1'),
}));

async function expectPreviewTotals(preview,expected){
 for(const [key,value] of Object.entries(expected)){
  const text=value===null?'—':key.startsWith('margin')?value.toLocaleString('ru-RU')+' %':
   value.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
  await expect(preview.locator('[data-preview-metric="'+key+'"]')).toHaveText(text);
 }
}

for(const width of [320,390])test('DEV-003 manual materials preview keeps the saved sale and the entire order intact at '+width+'px',async({page})=>{
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 const card=await openManualPreviewOrder(page,{quoteDraftsV1:previewDraft,quoteVersionsV1:[previewVersion],
  pricingScenarioV1:{activeMode:'simple',simple:{method:'margin',value:40,fee:10,vat:20,metres:10,openings:2}}},width);
 const snapshot=await previewStorage(page);
 const costs=card.locator('[data-calc-costs]');
 await costs.locator(':scope > summary').click();
 await expect(costs.locator('[data-cost-group="labour"] > summary > b')).toHaveText('3 000 ₽');
 await expect(costs.locator('[data-cost-group="materials"] > summary > b')).toHaveText('1 000 ₽');
 const measure=await calculationSection(page,'measure');
 const openPreview=measure.getByRole('button',{name:'Сравнить ручные материалы',exact:true});
 await openPreview.click();
 const preview=page.locator('[data-material-preview]'),choice=index=>preview.locator('[data-preview-index="'+index+'"]');
 await expect(preview).toContainText('сохранённый подбор');
 await expect(choice(0)).not.toBeChecked();
 await expect(choice(3)).toBeDisabled();
 await expect(preview.getByText('1 шт · уже в смете')).toBeVisible();
 const before={price:12000,baseCost:4000,knownAdded:0,nextCost:4000,profitBefore:4800,profitAfter:4800,marginBefore:40,marginAfter:40};
 await expectPreviewTotals(preview,before);
 await choice(0).check();
 await choice(2).check();
 // At a fixed ₽12,000 sale the commission is ₽1,200 and the included VAT is ₽2,000, both before and after selection.
 await expectPreviewTotals(preview,{...before,knownAdded:1000,nextCost:5000,profitAfter:3800,marginAfter:31.67});
 await choice(1).check();
 await expect(preview).toContainText('Без цены: 1');
 await expectPreviewTotals(preview,{price:12000,knownAdded:1000,nextCost:null,profitBefore:4800,profitAfter:null,marginAfter:null});
 expect(await preview.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 expect(await previewStorage(page)).toEqual(snapshot);
 await preview.getByRole('button',{name:'Снять выбор',exact:true}).click();
 await expectPreviewTotals(preview,before);
 await choice(0).check();
 await preview.getByRole('button',{name:'К списку материалов',exact:true}).click();
 const materials=page.locator('[data-material-draft]');
 await materials.getByRole('button',{name:'Сравнить со сметой',exact:true}).click();
 await expect(choice(0)).not.toBeChecked();
 await expectPreviewTotals(preview,before);
 await choice(0).check();
 await page.getByRole('button',{name:'Назад к карточке заказа',exact:true}).click();
 await expect(card.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(openPreview).toBeFocused();
 await openPreview.click();
 await expect(choice(0)).not.toBeChecked();
 await choice(0).check();
 await page.reload();
 expect(await previewStorage(page)).toEqual(snapshot);
 expect(errors).toEqual([]);
});

for(const [title,fields,source,price,before,after] of [
 ['approved',{quoteVersionsV1:[previewVersion],quoteDraftsV1:previewDraft,commercialOffer:previewLegacy},'утверждённое КП',7200,1280,280],
 ['legacy',{quoteDraftsV1:previewDraft,commercialOffer:previewLegacy},'сохранённое КП',6500,null,null],
 ['draft',{quoteDraftsV1:previewDraft},'черновик КП',9000,5000,4000],
 ['missing sale',{},null,null,null,null],
 ['missing cost',{quoteDraftsV1:previewDraft,importedCostsV1:[]},'черновик КП',9000,null,null],
])test('DEV-003 manual materials preview resolves '+title+' via constructor',async({page})=>{
 const card=await openManualPreviewOrder(page,fields,390);
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await openOrderConstructor(page);
 const step=page.locator('#ot-project-constructor');
 await step.getByRole('combobox',{name:'Этап конструктора'}).selectOption('cut');
 const snapshot=await previewStorage(page),materials=step.locator('[data-material-draft]');
 await materials.locator(':scope > summary').click();
 await materials.getByRole('button',{name:'Сравнить со сметой',exact:true}).click();
 const preview=materials.locator('[data-material-preview]');
 await preview.locator('[data-preview-index="0"]').check();
 await expect(preview).toContainText(source??'Цена заказчику пока не определена');
 const knownCost=title!=='missing cost';
 await expectPreviewTotals(preview,{price,knownAdded:1000,baseCost:knownCost?4000:null,nextCost:knownCost?5000:null,
  profitBefore:before,profitAfter:after});
 if(after===null)await expectPreviewTotals(preview,{marginBefore:null,marginAfter:null});
 expect(await previewStorage(page)).toEqual(snapshot);
});

for(const width of [320,360,375,390,412,430,1024]){
 test('UX-09 reference acceptance: order totals and navigation '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const nav=page.locator('#ot-module-nav');
  await nav.locator('[data-module=orders]').click();
  const screen=page.locator('#orders-screen');
  await expect(screen).toBeVisible();
  for(const label of ['Мне должны','Я должен','Прогноз']){
   await expect(screen.getByText(label,{exact:false}).first()).toBeVisible();
  }
  const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
  const before=await snapshot();
  await screen.locator('[data-orders-open]').first().click();
  const card=page.locator('#ot-order-card');
  const summary=card.locator('#oc-summary');
  await expect(summary).toBeVisible();
  const totals=await summary.textContent();
  await expect(summary.locator('button[data-oc-fin]')).toHaveCount(4);
  expect(totals).toMatch(/Начислено|Цена по КП/);
  for(const label of ['Получено','Мне должны','Я должен'])expect(totals).toContain(label);
  for(const name of ['Расчёт','Ход работ','Финансы','Обзор']){
   const tab=card.getByRole('tab',{name,exact:true});
   await tab.click();
   if(name==='Финансы')await openCardFinance(page);
   await expect(tab).toHaveAttribute('aria-selected','true');
   expect(await card.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   expect(await summary.textContent()).toBe(totals);
   if(name==='Расчёт'||name==='Ход работ')await expect(summary).toBeHidden();
   else {
    await expect(summary).toBeVisible();
    for(const metric of await summary.locator('button[data-oc-fin]').all()){
     await expect(metric).toBeVisible();
     await expect(metric.locator('small').first()).toBeVisible();
     await expect(metric.locator('b')).toBeVisible();
    }
   }
   expect(await snapshot()).toEqual(before);
  }
  expect(errors).toEqual([]);
 });
}

for(const width of [320,390,430]){
 test('UX-03 opens saved quote directly and restores the card at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:580});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const rows=[['Синтетические откосы','п.м.',2,1000]];
  const version={rows,version:1,total:2000,mode:'simple',vat:0,fee:16};
  const order={id:'ux03-quote',name:'Контрольный заказ',parent:null,status:'В работе',date:'2026-12-05',
   quoteVersionsV1:[version],quoteDraftsV1:{mode:'simple',simple:rows,extended:[],vat:0,fee:16},
   importedCostsV1:[['Материал','шт.',1,850]],importedTermsV1:{fee:16,vat:0}};
  await page.addInitScript(order=>{
   const key='otkos31_orders_alzex_one_journal_v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
  },order);
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="ux03-quote"]').click();
  const card=page.locator('#ot-order-card');
  const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
  const before=await read();
  const primary=card.getByRole('button',{name:'Открыть КП №1',exact:true});
  await expect(primary).toBeInViewport({ratio:1});
  await expect(card.locator('#oc-plan-link')).toBeInViewport();
  await expect(card.locator('#oc-plan-link b')).toHaveText('1 170,00 ₽');
  await expect(card.locator('#oc-plan-basis')).toContainText('С комиссиями');
  await expect(card.locator('[data-cc=cost]')).toHaveText('850 ₽');
  await expect(card.locator('#oc-management')).not.toHaveAttribute('open','');
  await expect(card.locator('[data-calc-section="measure"]')).toBeHidden();
  await primary.click();
  const dialog=page.getByRole('dialog',{name:'Коммерческое предложение',exact:true});
  await expect(dialog).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  const state=dialog.locator('[data-quote-state]');
  await expect(state).toContainText('изменений нет');
  await expect(state.getByText(/Черновик КП/)).toHaveCount(0);
  await expect(dialog.getByText('Позиции КП №1',{exact:true})).toBeVisible();
  await dialog.locator('[data-quote-draft] summary').filter({hasText:'Синтетические откосы'}).click();
  await dialog.getByLabel('Название',{exact:true}).fill('Другие синтетические откосы');
  await expect(state).toContainText('Черновик отличается, сумма не изменилась');
  await dialog.getByLabel('Цена, ₽',{exact:true}).fill('1250');
  await expect(state).toContainText('Разница к КП №1 · +500,00 ₽');
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(primary).toBeFocused();
  expect(await read()).toEqual(before);
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await expect(card.locator('[data-calc-section="measure"]')).toBeVisible();
  const commercial=await quoteEditorButton(page);
  await card.evaluate(e=>{e.scrollTop=150;});
  await commercial.scrollIntoViewIfNeeded();
  const position=await card.evaluate(e=>e.scrollTop);
  expect(position).toBeGreaterThan(0);
  await commercial.click();
  await expect(dialog).toBeVisible();
  await expect(state).toContainText('изменений нет');
  await dialog.locator('[data-quote-draft] summary').filter({hasText:'Синтетические откосы'}).click();
  await dialog.getByLabel('Цена, ₽',{exact:true}).fill('1100');
  await dialog.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
  await expect(dialog.getByRole('status')).toHaveText('Черновик сохранён');
  await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByRole('tab',{name:'Расчёт',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(commercial).toBeFocused();
  expect(await card.evaluate(e=>e.scrollTop)).toBe(position);
  const after=await read();
  expect(after.journal).toEqual(before.journal);
  expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
  expect(after.orders[0].quoteDraftsV1.simple[0][3]).toBe(1100);
  expect(errors).toEqual([]);
 });
}

for(const width of [320,390,430]){
 test('UX-03 mobile production routes open directly and restore the card at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:580});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   const key='otkos31_orders_alzex_one_journal_v1';
   if(localStorage.getItem(key))return;
   const order={id:'ux03-production',name:'Контрольный заказ',parent:null,status:'В работе',date:'2026-12-05',
    cuttingSettings:{width:1000,height:700},
    windowTypes:[{id:'one',name:'Контрольное окно',count:1,mode:'advanced',geometry:'rectangle',
     parts:[{side:'Верхняя',length:600,depth:200}]}],
   };
   localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
  });
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="ux03-production"]').click();
  const card=page.locator('#ot-order-card');
  const calculation=card.getByRole('tab',{name:'Расчёт',exact:true});
  await calculation.click();
  const read=()=>page.evaluate(()=>({db:window.otDatabaseSnapshot(),stock:window.otStorage.getItem('otRemnantsV1')}));
  const before=await read();
  const section=card.locator('[data-calc-section=measure]');
  const heading=section.locator(':scope > summary');
  const measurements=section.locator('[data-oc-route=windows]');
  const cutting=section.locator('[data-oc-route=cut]');
  const sills=section.locator('[data-oc-route=sills]');
  const formats=section.locator('[data-oc-route=plan]');
  await expect(section).toHaveJSProperty('open',false);
  await heading.click();
  await expect(section).toHaveJSProperty('open',true);
  for(const entry of [heading,measurements,cutting,sills,formats]){
   await expect(entry).toBeVisible();
   const bounds=await entry.boundingBox();
   expect(bounds.height).toBeGreaterThanOrEqual(48);
   expect(bounds.width).toBeGreaterThanOrEqual(48);
  }
  await heading.click();
  await expect(sills).toBeHidden();
  await expect(formats).toBeHidden();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await heading.click();
  await measurements.click();
  const measure=page.getByRole('dialog',{name:'Окна и размеры',exact:true});
  await expect(measure).toBeVisible();
  await expect(page).toHaveURL(/#order-ux03-production\/measurements$/);
  const length=measure.getByLabel('Длина детали, мм',{exact:true});
  await length.fill('700');
  const paste=measure.getByRole('button',{name:'Вставить замеры из чата',exact:true});
  page.once('dialog',d=>d.dismiss());
  await paste.click();
  await expect(length).toHaveValue('700');
  page.once('dialog',d=>d.accept());
  await paste.click();
  const imported=page.getByRole('dialog',{name:'Импорт замеров',exact:true});
  await expect(imported).toBeVisible();
  await expect(measure).toBeHidden();
  await page.goBack();
  await expect(imported).toBeHidden();
  await expect(measurements).toBeFocused();
  await expect(calculation).toHaveAttribute('aria-selected','true');
  expect(await read()).toEqual(before);

  await card.evaluate(e=>{e.scrollTop=135;});
  await cutting.scrollIntoViewIfNeeded();
  const position=await card.evaluate(e=>e.scrollTop);
  expect(position).toBeGreaterThan(0);
  await cutting.click();
  const cut=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
  await expect(cut).toBeVisible();
  await expect(cut.getByText('Предварительный расчёт · без списания со склада')).toBeVisible();
  await expect(cut.getByText(/Размещено: 1 · Не размещено: 0/)).toBeVisible();
  await cut.getByRole('button',{name:'Сравнение форматов и себестоимости',exact:true}).click();
  const comparison=page.getByRole('dialog',{name:'Листы и затраты',exact:true});
  await expect(comparison).toBeVisible();
  await comparison.getByRole('button',{name:'Закрыть',exact:true}).click();
  await expect(page).toHaveURL(/#order-ux03-production$/);
  await expect(cutting).toBeFocused();
  expect(await card.evaluate(e=>e.scrollTop)).toBe(position);
  expect(await read()).toEqual(before);
  expect(errors).toEqual([]);
 });
}

for(const format of ['строки','JSON'])test('UX-04 reviews chat measurements and draft finances without posting: '+format,async({page})=>{
 await page.setViewportSize({width:320,height:740});
 const key='otkos31_orders_alzex_one_journal_v1';
 await page.addInitScript(key=>{
  const order={id:'review-demo',name:'Проверка расчёта',parent:null,status:'В работе',
   importedCostsV1:[['Материал','шт.',2,400]],
   quoteDraftsV1:{mode:'simple',simple:[['Работы','м',2,1000]],extended:[],fee:10,vat:0}};
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
 },key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="review-demo"]').click();
 await openOrderConstructor(page);
 const panel=page.locator('#ot-project-constructor');
 const nav=panel.getByRole('combobox',{name:'Этап конструктора'});
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 await nav.selectOption('measure');
 await panel.getByRole('button',{name:/Вставить замеры из чата/}).click();
 const dialog=page.getByRole('dialog',{name:'Импорт замеров'});
 const input=dialog.getByLabel('Строки замеров или JSON');
 const preview=dialog.getByRole('button',{name:'Проверить замеры'});
 await input.fill('1500×1000×200×1\nнеполная строка');
 await preview.click();
 await expect(dialog.getByRole('button',{name:'Добавить замеры в заказ'})).toHaveCount(0);
 await input.fill(format==='строки'?'1500×1000×200×2':JSON.stringify({schemaVersion:1,units:'mm',windows:[{height:1500,width:1000,depth:200,count:2}]}));
 await preview.click();
 await expect(dialog).toContainText('2 окон · 8.00 п.м.');
 expect(await read()).toEqual(before);
 await dialog.getByRole('button',{name:'Добавить замеры в заказ'}).click();
 await expect(nav).toHaveValue('measure');
 await nav.selectOption('review');
 const totals=panel.locator('dl').first();
 for(const [label,value] of [['Окна и откосы','2 шт. · 8 п.м.'],['Черновик КП','2 000 ₽'],['Плановая себестоимость','800 ₽'],['Комиссия','200 ₽'],['Прогноз прибыли','1 000 ₽'],['Маржинальность','50 %']]){
  await expect(totals.locator('div').filter({has:page.getByText(label,{exact:true})}).locator('dd')).toHaveText(value);
 }
 await panel.getByText('Состав затрат · 1',{exact:true}).click();
 await expect(panel.getByText(/2 шт. × 400 ₽ = 800 ₽/)).toBeVisible();
 expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 const after=await read();
 expect(after.orders[0].windowTypes).toHaveLength(1);
 expect(after.orders[0].quoteVersionsV1).toEqual(before.orders[0].quoteVersionsV1);
 expect(after.orders[0].status).toBe(before.orders[0].status);
 expect(after.journal).toEqual(before.journal);
});

for(const width of [320,390,1024]){
 test('UX-03 daily card sections restore the originating action at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:720});
  await page.addInitScript(()=>{
   const order={id:'daily',name:'Учебный заказ',parent:null,status:'В работе',
    importedCostsV1:[['Материал','шт.',2,400]],
    windowTypes:[{id:'type1',name:'Окно',geometry:'rectangle',mode:'advanced',count:2,parts:[{side:'Верхняя',length:1000,depth:200}]}]};
   const key='otkos31_orders_alzex_one_journal_v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
  });
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="daily"]').click();
  const card=page.locator('#ot-order-card');
  const snapshot=()=>page.evaluate(()=>window.otDatabaseSnapshot());
  const before=await snapshot();
  const tab=name=>card.getByRole('tab',{name,exact:true});
  async function visit(opener,name,parent,viaBrowser){
   await opener.scrollIntoViewIfNeeded();
   const position=await card.evaluate(el=>el.scrollTop);
   await opener.click();
   const d=page.getByRole('dialog',{name,exact:true});
   await expect(d).toBeVisible();
   if(name==='Предпросмотр PDF'){
    await expect(d.getByLabel('Документ PDF')).toBeVisible();
    await d.getByText('Реквизиты заказчика',{exact:true}).click();
    await expect(d.getByText('Заполните карточку стороны договора')).toBeVisible();
   }
   if(viaBrowser)await page.goBack();
   else await d.getByRole('button',{name:'Закрыть',exact:true}).click();
   await expect(opener).toBeFocused();
   await expect(tab(parent)).toHaveAttribute('aria-selected','true');
   expect(await card.evaluate(el=>el.scrollTop)).toBe(position);
  }
  await visit(card.locator('#oc-volume'),'Окна и размеры','Обзор',true);
  await card.locator('#oc-plan-link').click();
  await expect(tab('Расчёт')).toHaveAttribute('aria-selected','true');
  await expect(card.locator('[data-calc-costs]>summary')).toBeFocused();
  await expect(card.locator('[data-calc-costs]')).toHaveAttribute('open','');
  await tab('Обзор').click();
  const documents=card.locator('[data-oc-section="docs"] [data-oc-route="docs"]');
  await visit(documents,'Предпросмотр PDF','Обзор',true);
  await tab('Расчёт').click();
  const measure=await calculationSection(page,'measure');
  await visit(measure.locator('[data-oc-route=plan]'),'Листы и затраты','Расчёт',true);
  const docs=await calculationSection(page,'docs');
  await visit(docs.locator('[data-oc-route=docs]'),'Предпросмотр PDF','Расчёт',false);
  await tab('Обзор').click();
  const wizard=card.locator('[data-oc-route="constructor"]');
  await openOrderConstructor(page);
  await card.getByRole('button',{name:/^Далее ·/}).click();
  await page.goBack();
  await expect(wizard).toBeFocused();
  await expect(tab('Обзор')).toHaveAttribute('aria-selected','true');
  await openCardFinance(page);
  const details=card.locator('#oc-full .oc-finance-details');
  await expect(details.getByText(/Зарплата начислена/)).toBeHidden();
  await details.locator('summary').click();
  await expect(details.getByText(/Зарплата начислена/)).toBeVisible();
  expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await snapshot()).toEqual(before);
 });
}

test('empty order starts with measurements and cutting points back to input',async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:'empty-ux',name:'Учебный объект',status:'В работе',parent:null}],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="empty-ux"]').click();
 const card=page.locator('#ot-order-card');
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 const start=card.getByRole('button',{name:'Ввести замеры',exact:true});
 await start.click();
 await expect(page.getByRole('dialog',{name:'Окна и размеры'})).toBeVisible();
 await page.goBack();
 await expect(start).toBeFocused();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openProduction(page,'cut');
 const cut=page.getByRole('dialog',{name:'Раскрой заказа'});
 await expect(cut.getByLabel('Длина листа, мм')).toBeHidden();
 await cut.getByRole('button',{name:'Ввести замеры'}).click();
 await expect(page.getByRole('dialog',{name:'Окна и размеры'})).toBeVisible();
 await page.goBack();
 await expect(card.locator('[data-calc-section=measure] [data-oc-route=cut]')).toBeFocused();
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
});

test('first window previews measured length, preserves draft on advanced entry and saves once',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:'first-window',name:'Учебный замер',parent:null,status:'В работе'}],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="first-window"]').click();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 const start=page.getByRole('button',{name:'Ввести замеры',exact:true});
 const editor=page.getByRole('dialog',{name:'Окна и размеры'});
 await start.click();
 await editor.getByLabel('Высота, мм',{exact:true}).fill('1500');
 await editor.getByRole('button',{name:'Другая форма или разные глубины'}).click();
 await expect(editor.locator('.wm-type[open]').last()).toHaveAttribute('data-geometry-mode','advanced');
 await expect(editor.getByLabel('Длина детали, мм',{exact:true}).first()).toHaveValue('1500');
 await page.goBack();
 await editor.getByRole('alertdialog').getByText('Выйти без сохранения').click();
 await expect(start).toBeFocused();
 expect(await read()).toEqual(before);
 await start.click();
 await editor.getByLabel('Высота, мм',{exact:true}).fill('1500');
 await editor.getByLabel('Ширина, мм',{exact:true}).fill('1000');
 await editor.getByLabel('Глубина откоса, мм').fill('200');
 await editor.getByLabel('Одинаковых окон, шт.').fill('2');
 await expect(editor.getByRole('status')).toHaveText('Откосы · 8 п.м.');
 await expect(editor.locator('[data-measured-cost-preview]')).toContainText(/Плановые затраты по заказу.+₽/);
 expect(await read()).toEqual(before);
 await editor.getByRole('button',{name:'Сохранить замеры'}).click();
 await expect(editor).toHaveCount(0);
 await expect(page.locator('#oc-volume')).toContainText('8 п.м.');
 const after=await read();
 expect(after.orders[0].windowTypes).toHaveLength(1);
 expect(after.orders[0].windowTypes[0]).toMatchObject({planned:2,geometry:{height:1500,width:1000,depth:200,mode:'simple'}});
 expect(after.orders[0].windowAllocations).toEqual([{projectId:String(after.orders[0].id),typeId:after.orders[0].windowTypes[0].id,quantity:2}]);
 expect(after.journal).toEqual(before.journal);
});

test('consecutive windows show the order total and close without saving an unfinished window',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:'sequence',name:'Учебный заказ',parent:null,status:'В работе'}],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="sequence"]').click();
 await page.getByRole('button',{name:'Ввести замеры',exact:true}).click();
 const d=page.getByRole('dialog',{name:'Окна и размеры'});
 const height=d.getByLabel('Высота, мм',{exact:true});
 const fill=async(h,w)=>{await height.fill(h);await d.getByLabel('Ширина, мм',{exact:true}).fill(w);await d.getByLabel('Глубина откоса, мм').fill('200');};
 const more=d.getByRole('button',{name:'Сохранить и добавить окно'});
 await fill('1500','1000');await more.click();
 await expect(height).toBeFocused();await expect(height).toHaveValue('');
 await expect(d.getByRole('status')).toHaveText('Сохранено в заказе · 4 п.м.');
 await fill('1000','1000');
 await expect(d.getByRole('status')).toHaveText('Всего с этим окном · 7 п.м.');
 await more.click();await height.fill('700');
 await d.getByRole('button',{name:'Другая форма или разные глубины'}).click();
 await expect(d.getByLabel('Длина детали, мм',{exact:true}).filter({visible:true}).first()).toHaveValue('700');
 await page.goBack();
 await d.getByRole('alertdialog').getByText('Выйти без сохранения').click();await expect(d).toHaveCount(0);
 await page.reload();
 await expect(page.locator('#oc-volume')).toContainText('7 п.м.');
 const data=await page.evaluate(()=>window.otDatabaseSnapshot());
 expect(data.orders[0].windowTypes.map(w=>[w.name,w.geometry.height])).toEqual([['Окно 1',1500],['Окно 2',1000]]);
 expect(data.journal).toEqual([]);
});

test('resume measurements from the overview without changing the saved catalog or allocation',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(localStorage.getItem(key))return;
  const type={id:'a',name:'Окно 1',planned:4,revision:1,geometry:{mode:'advanced',geometry:'rectangle',
   parts:[{side:'Верхняя',length:1200,depth:200}]}};
  localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[
   {id:'resume',name:'Учебный замер',status:'В работе',parent:null,windowTypes:[type],
    windowAllocations:[{typeId:'a',projectId:'resume',quantity:2}]}]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="resume"]').click();
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read(),cardUrl=page.url();
 const add=page.getByRole('button',{name:'Добавить окно',exact:true});
 const dlg=page.getByRole('dialog',{name:'Окна и размеры'});
 await add.click();
 await expect(dlg.getByRole('heading')).toHaveText('Окно 2');
 await expect(dlg.getByRole('status')).toHaveText('Сохранено в заказе · 2,4 п.м.');
 await dlg.getByLabel('Высота, мм',{exact:true}).fill('1200');
 await page.goBack();
 await dlg.getByRole('alertdialog').getByText('Выйти без сохранения').click();await expect(add).toBeFocused();
 expect(await read()).toEqual(before);
 await add.click();
 for(const [label,value] of [['Высота, мм','1200'],['Ширина, мм','1000'],['Глубина откоса, мм','200']])
  await dlg.getByLabel(label,{exact:true}).fill(value);
 await expect(dlg.getByRole('status')).toHaveText('Всего с этим окном · 5,8 п.м.');
 await dlg.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(dlg).toHaveCount(0);await expect(page).toHaveURL(cardUrl);
 await expect(add).toBeFocused();await page.reload();
 await expect(page.locator('#oc-volume')).toContainText('5,8 п.м.');
 const data=await read(),order=data.orders[0];
 expect(order.windowTypes).toHaveLength(2);expect(order.windowTypes[0]).toEqual(before.orders[0].windowTypes[0]);
 expect(order.windowTypes[1]).toMatchObject({name:'Окно 2',planned:1,geometry:{height:1200}});
 expect(order.windowAllocations).toEqual([...before.orders[0].windowAllocations,{projectId:'resume',typeId:order.windowTypes[1].id,quantity:1}]);expect(data.journal).toEqual(before.journal);
});

test('internal PDF uses the saved purchase rows without requiring a cutting plan',async({page})=>{
 await page.addInitScript(()=>{
  const order={id:'pdf-cost',name:'Проверка двух смет',status:'В работе',parent:null,
   importedCostsV1:[['Внутренняя пена','балл.',4,550]],
   importedTermsV1:{fee:16},calculationV1:{terms:{fee:4}},
   quoteDraftsV1:{mode:'extended',extended:[['Пена по новому КП','балл.',5,650]],vat:0},
   quoteVersionsV1:[{project:'Проверка двух смет',version:1,mode:'extended',vat:0,total:3250,
    rows:[['Пена по КП','балл.',5,650]]}]};
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="pdf-cost"]').click();
 const card=page.locator('#ot-order-card');
 await card.locator('[data-oc-section="docs"] [data-oc-route="docs"]').click();
 const dialog=page.getByRole('dialog',{name:'Предпросмотр PDF'});
 await dialog.getByLabel('Документ PDF',{exact:true}).selectOption('2');
 await page.evaluate(()=>{
  window.testInternalDocumentLines=[];
  const draw=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   window.testInternalDocumentLines.push(text);
   return draw.call(this,text,...args);
  };
 });
 await dialog.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
 await expect(dialog.getByAltText('Страница документа')).toBeVisible();
 const printed=await page.evaluate(()=>window.testInternalDocumentLines.join('\n'));
 expect(printed).toContain('Внутренняя пена | 4 | балл. | 550 | 2200.00');
 expect(printed).toContain('Выручка: 3250.00 ₽');
 expect(printed).toContain('Расходы плана: 2200.00 ₽');
 expect(printed).toContain('Комиссия: 520.00 ₽');
 expect(printed).toContain('Прогноз прибыли: 530.00 ₽');
 await dialog.getByLabel('Версия КП для PDF',{exact:true}).selectOption('draft');
 await page.evaluate(()=>window.testInternalDocumentLines=[]);
 await dialog.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
 await expect(dialog.getByAltText('Страница документа')).toBeVisible();
 const draft=await page.evaluate(()=>window.testInternalDocumentLines.join('\n'));
 expect(draft).toContain('Комиссия: 130.00 ₽');
 expect(draft).toContain('Прогноз прибыли: 920.00 ₽');
});

test('simple and extended customer PDF and clipboard use the same explicitly grouped sales version',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const priorSimple=[['Самостоятельный черновик','усл.',1,666]];
 const sales=[['Монтаж','п/м',10,500],['Пена по КП','балл.',5,650],['Установка доски','м',4,800],['Доставка','усл.',1,1000]];
 const initialSales=[sales[0],['Убираемая позиция','шт.',1,70],...sales.slice(1)];
 const order={id:'both-forms',name:'Проверка форм',status:'В работе',parent:null,
  importedCostsV1:[['Внутренняя пена','балл.',3,550]],
  quoteDraftsV1:{mode:'extended',extended:initialSales,simple:priorSimple,vat:0,pricingVolumeV1:{extended:{metres:12.45,openings:5}}}};
 await page.addInitScript(([k,initial])=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(initial));},[key,{schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}]);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="both-forms"]').click();
 const card=page.locator('#ot-order-card');
 await card.locator('[data-oc-section=docs] [data-oc-route=docs]').click();
 const dialog=page.locator('dialog[data-order-planning][open]');
 await dialog.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await dialog.getByText('Две формы из продажной сметы',{exact:true}).click();
 const paired=dialog.getByRole('checkbox',{name:/Подготовить простое и расширенное КП/});
 await paired.check();
 for(const [i,role] of ['slopes:metres','slopes','sills:metres','separate'].entries()){
  await dialog.getByRole('combobox',{name:'В простом КП: '+sales[i][0],exact:true}).selectOption(role);
 }
 await expect(dialog.locator('[data-customer-simple]')).toContainText('Выберите представление строки «Убираемая позиция»');
 await dialog.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Подтвердить новую версию КП',exact:true})).toHaveCount(0);
 const removable=dialog.locator('[data-quote-draft] > details').filter({hasText:'Убираемая позиция'});
 await removable.locator('summary').click();
 await removable.getByRole('button',{name:'Убрать строку'}).click();
 await dialog.getByText('Две формы из продажной сметы',{exact:true}).click();
 await expect(dialog.locator('[data-customer-simple]')).toContainText('Откосы под ключ · 10 п.м.');
 await expect(dialog.locator('[data-customer-simple]')).toContainText('Подоконники под ключ · 4 п.м.');
 await paired.uncheck();await paired.check();
 await expect(dialog.getByLabel('В простом КП: Пена по КП')).toHaveValue('slopes');
 await dialog.getByRole('button',{name:'Простое КП',exact:true}).click();
 await dialog.getByRole('button',{name:'Расширенное КП',exact:true}).click();
 await dialog.getByText('Две формы из продажной сметы',{exact:true}).click();
 await expect(dialog.getByLabel('В простом КП: Установка доски')).toHaveValue('sills:metres');
 await dialog.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await dialog.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 const saved=await page.evaluate(()=>window.otDatabaseSnapshot().orders.find(x=>x.id==='both-forms'));
 expect(saved.quoteDraftsV1.simple).toEqual(priorSimple);
 expect(saved.quoteVersionsV1[0].rows).toEqual(sales);
 expect(saved.quoteVersionsV1[0].pricingVolumeV1).toEqual({metres:12.45,openings:5});
 await dialog.getByRole('button',{name:'Подобрать цену',exact:true}).click();
 await dialog.getByText('Объём для сравнения цены',{exact:true}).click();
 await dialog.getByLabel('Оплачиваемый объём всего КП, п.м.',{exact:true}).fill('24.9');
 await dialog.getByLabel('Окон в этом КП, шт.',{exact:true}).fill('10');
 await dialog.getByRole('button',{name:'Применить к черновику КП',exact:true}).click();
 await dialog.getByRole('button',{name:'Предпросмотр PDF',exact:true}).click();
 const form=dialog.getByRole('combobox',{name:'Форма из продажной сметы'});
 await expect(form).toBeVisible();
 await page.evaluate(()=>{
  window.copiedQuote='';
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedQuote=text;}}});
  window.formPrint=[];const draw=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.formPrint.push(text);return draw.call(this,text,...args);};
 });
 const copy=dialog.getByRole('button',{name:'Копировать клиентское КП',exact:true});
 await dialog.getByLabel('Документ PDF',{exact:true}).selectOption('2');
 await expect(copy).toBeHidden();
 await dialog.getByLabel('Документ PDF',{exact:true}).selectOption('0');
 const beforeCopy=await page.evaluate(()=>window.otDatabaseSnapshot());
 for(const [version,windows,metres,perMetre,perWindow] of [
  ['1',5,'12,45','1 000,00','2 490,00'],['draft',10,'24,90','500,00','1 245,00'],
 ]){
  await dialog.getByLabel('Версия КП для PDF').selectOption(version);
  for(const view of ['simple','extended']){
   await form.selectOption(view);
   await page.evaluate(()=>window.formPrint=[]);
   await dialog.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
   await expect(dialog.getByAltText('Страница документа')).toBeVisible();
   const printed=await page.evaluate(()=>window.formPrint.join('\n').replace(/[\u00a0\u202f]/g,' '));
   expect(printed).toContain('Итого: 12450.00 ₽');
   expect(printed).toContain('Окон в КП: '+windows);
   expect(printed).toContain('Оплачиваемый объём: '+metres+' п.м.');
   expect(printed).toContain('Цена за п.м.: '+perMetre+' ₽');
   expect(printed).toContain('Средняя цена за окно: '+perWindow+' ₽');
   expect(printed).toContain('Доставка');
   expect(printed).not.toContain('Внутренняя пена');
   await copy.click({timeout:4000});
   const copied=await page.evaluate(()=>window.copiedQuote.replace(/[\u00a0\u202f]/g,' '));
   expect(copied).toContain('Итого: 12 450,00 ₽');
   expect(copied).toContain('Окон в КП: '+windows);
   expect(copied).toContain('Оплачиваемый объём: '+metres+' п.м.');
   expect(copied).toContain('Цена за п.м.: '+perMetre+' ₽');
   expect(copied).toContain('Средняя цена за окно: '+perWindow+' ₽');
   expect(copied).toContain('Доставка · 1 усл. × 1000 ₽ = 1 000,00 ₽');
   expect(copied).not.toMatch(/Внутренняя пена|себестоимость|закупочн|зарплата|комиссия|прибыль|маржинальность/i);
   if(view==='simple'){
    expect(printed).toContain('Откосы под ключ');expect(printed).toContain('Подоконники под ключ');
    expect(printed).not.toContain('Пена по КП');
    expect(copied).toContain('Откосы под ключ');expect(copied).toContain('Подоконники под ключ');
    expect(copied).not.toContain('Пена по КП');
   }else{
    expect(printed).toContain('Пена по КП');
    expect(copied).toContain('Пена по КП · 5 балл. × 650 ₽ = 3 250,00 ₽');
   }
  }
 }
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(beforeCopy);
});

test('measurement-driven costs preserve manual resource and wage edits while customer metres and margin stay independent',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,
   orders:[{id:'measured-costs',name:'Расчёт по нормам',parent:null,status:'В работе'}],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="measured-costs"]').click();
 const card=page.locator('#ot-order-card');
 const measurement=page.getByRole('dialog',{name:'Окна и размеры'});
 const planning=page.locator('dialog[open][data-order-planning]');
 const cost=planning.locator('[data-normative-costs]');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const row=name=>cost.locator('[data-cost-row]').filter({has:page.locator('summary').filter({hasText:name})});
 const field=(line,name)=>line.getByLabel(name,{exact:true});
 const expand=async line=>{if(!await line.evaluate(el=>el.open))await line.locator(':scope > summary').click();};
 const openPlan=async()=>{
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await openProduction(page,'plan');
  if(await cost.evaluate(el=>el.tagName==='DETAILS'))await expand(cost);
 };
 const saveWindow=async(height,count)=>{
  await field(measurement,'Высота, мм').fill(height);
  await field(measurement,'Ширина, мм').fill('1000');
  await measurement.getByLabel('Глубина откоса, мм').fill('200');
  await measurement.getByLabel('Одинаковых окон, шт.').fill(count);
  await measurement.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
  await expect(page).toHaveURL(/#order-measured-costs$/);
  await expect(measurement).toHaveCount(0);
 };
 await card.getByRole('button',{name:'Ввести замеры',exact:true}).click();
 await saveWindow('1500','1');
 await expect(card.locator('#oc-volume')).toContainText('4 п.м.');
 await openPlan();
 const foam=row('Пена SOUDAL'),labour=row('Монтаж');
 await expand(foam);await expand(labour);
 await expect(field(foam,'Количество')).toHaveValue('1');
 await expect(field(labour,'Количество')).toHaveValue('4');
 await expect(field(labour,'Количество')).toHaveJSProperty('readOnly',true);
 await field(foam,'Цена, ₽').fill('100000000000000');
 await expect(cost.getByText('Проверьте поле: цена в смете')).toBeVisible();
 expect(errors).toEqual([]);
 await field(foam,'Количество').fill('3');await field(foam,'Цена, ₽').fill('560');
 await field(labour,'Цена, ₽').fill('350');
 await cost.getByRole('button',{name:'+ Позиция затрат',exact:true}).click();
 const extra=cost.locator('[data-cost-row]').last();await expand(extra);
 await field(extra,'Вид затрат').selectOption('labour');
 await field(extra,'Название').fill('Подъём коробок');await field(extra,'Единица').fill('шт.');
 await field(extra,'Количество').fill('2');await field(extra,'Цена, ₽').fill('90');
 const compare=planning.getByRole('button',{name:'Сравнить форматы и себестоимость',exact:true});
 await compare.click();
 const narrow=planning.locator('summary').filter({hasText:/^1500×3000 ·/});
 const wide=planning.locator('summary').filter({hasText:/^2000×3000 ·/});
 const initialWide=await wide.innerText();
 await cost.getByRole('button',{name:'Предпросмотр плановых затрат',exact:true}).click();
 await cost.getByRole('button',{name:'Сохранить плановые затраты',exact:true}).click();
 const savedTotal=(await cost.getByText(/^Итого: /).textContent()).replace('Итого: ','');
 await expect(narrow).toContainText(savedTotal);
 expect(await wide.innerText()).not.toBe(initialWide);
 await narrow.click();
 await planning.getByRole('button',{name:'Сохранить вариант 1500×3000',exact:true}).click();
 await expect(planning.getByText(/^Выбран формат 1500×3000/)).toContainText(savedTotal);
 await expect(cost.getByText(/^Итого: /)).toContainText(savedTotal);
 await planning.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
 await planning.getByRole('button',{name:'+ Строка КП',exact:true}).click();
 const sale=planning.locator('[data-quote-draft] > details').first();await expand(sale);
 await field(sale,'Название').fill('Работы по договору');await field(sale,'Единица').fill('п.м.');
 await field(sale,'Количество').fill('10');await field(sale,'Цена, ₽').fill('950');
 await planning.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await planning.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 const before=(await read()).orders[0];
 expect(before.quoteVersionsV1[0]).toMatchObject({total:9500,rows:[['Работы по договору','п.м.',10,950]]});
 await planning.getByRole('button',{name:'Закрыть',exact:true}).click();
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await card.getByRole('button',{name:'Добавить окно',exact:true}).click();
 await saveWindow('1000','5');
 await expect(card.locator('#oc-volume')).toContainText('19 п.м.');
 await page.reload();await openPlan();
 await expect(field(row('Cosmofen Plus'),'Количество')).toHaveValue('2');
 await expect(field(foam,'Количество')).toHaveValue('3');await expect(field(foam,'Цена, ₽')).toHaveValue('560');
 await expect(field(labour,'Количество')).toHaveValue('19');await expect(field(labour,'Цена, ₽')).toHaveValue('350');
 await expect(field(labour,'Количество')).toHaveJSProperty('readOnly',true);
 await expect(field(row('Подъём коробок'),'Количество')).toHaveValue('2');
 const totalCents=await cost.locator('[data-cost-row]').evaluateAll(lines=>lines.reduce((sum,line)=>{
  const qty=line.querySelector('[aria-label="Количество"]').valueAsNumber;
  const price=line.querySelector('[aria-label="Цена, ₽"]').valueAsNumber;
  return sum+Math.round(qty*price*100);
 },0));
 expect(totalCents).toBeGreaterThan((19*350+3*560+2*90)*100);
 await planning.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();await expand(sale);
 await field(sale,'Количество').fill('8');await field(sale,'Цена, ₽').fill('1000');
 await planning.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 expect((await read()).orders[0].quoteDraftsV1.simple).toEqual([['Работы по договору','п.м.',8,1000]]);
 await planning.getByRole('button',{name:'Подобрать цену',exact:true}).click();
 await planning.getByLabel('Целевая маржинальность, %',{exact:true}).fill('50');
 await planning.getByRole('button',{name:'Применить к черновику КП',exact:true}).click();
 const saved=await read(),after=saved.orders[0];
 expect(after.quoteDraftsV1.simple[0].slice(0,3)).toEqual(['Работы по договору','п.м.',8]);
 expect(Math.round(8*after.quoteDraftsV1.simple[0][3]*100)).toBe(totalCents*2);
 expect(after.windowTypes.map(w=>[w.geometry.height,w.planned])).toEqual([[1500,1],[1000,5]]);
 expect(after.windowAllocations).toEqual(after.windowTypes.map(w=>({projectId:'measured-costs',typeId:w.id,quantity:w.planned})));
 expect(after.normCostOverridesV1).toEqual(before.normCostOverridesV1);
 expect(after.quoteVersionsV1).toEqual(before.quoteVersionsV1);
 expect(saved.journal).toEqual([]);
 expect(errors).toEqual([]);
});

test('historical imported labour uses measured metres only after linking and keeps the original quantity',async({page})=>{
 const imported=[['Монтаж откосов','п.м.',3,300],['F-профиль','м',12,40],['Контур Р-19','м',12,10]];
 await page.addInitScript(rows=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[{
   id:'linked-estimate',name:'Сверка импорта',status:'В работе',parent:null,importedCostsV1:rows,
   windowTypes:[{id:'one',name:'Первое окно',mode:'simple',geometry:'rectangle',width:1000,height:1500,depth:200,count:2,
    parts:[{id:'l',side:'Левая',length:1500,depth:200,enabled:true},{id:'r',side:'Правая',length:1500,depth:200,enabled:true},
     {id:'t',side:'Верхняя',length:1000,depth:200,enabled:true}]}]
  }]}));
 },imported);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="linked-estimate"]').click();
 const card=page.locator('#ot-order-card');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const costs=card.locator('[data-calc-costs] > summary > b');
 const calculation=card.getByRole('tab',{name:'Расчёт',exact:true});
 await calculation.click();await expect(costs).toHaveText(/1\s500 ₽/);
 await openProduction(page,'plan');
 const dialog=page.locator('dialog[open][data-order-planning]');
 const labour=dialog.locator('[data-cost-row]').filter({hasText:'Монтаж откосов'});
 const profile=dialog.locator('[data-cost-row]').filter({hasText:'F-профиль'});
 const unclassified=dialog.locator('[data-cost-row]').filter({hasText:'Контур Р-19'});
 await labour.locator('summary').click();
 await expect(labour.getByLabel('Количество',{exact:true})).toHaveValue('3');
 await expect(labour.getByLabel('Количество',{exact:true})).toHaveJSProperty('readOnly',true);
 await expect(labour.getByLabel('Единица',{exact:true})).toHaveJSProperty('readOnly',true);
 await expect(labour.getByRole('button',{name:'Убрать строку'})).toHaveCount(0);
 const source=labour.getByLabel('Источник метража');
 await expect(source).toHaveValue('');
 await source.selectOption({label:'Откосы · основная ставка · 8 п.м.'});
 await expect(labour.getByLabel('Количество',{exact:true})).toHaveValue('8');
 await labour.getByLabel('Цена, ₽',{exact:true}).fill('350');
 await profile.locator('summary').click();
 await profile.getByLabel('Количество',{exact:true}).fill('10');
 await unclassified.locator('summary').click();
 const resourceQty=unclassified.getByLabel('Количество',{exact:true});
 await expect(resourceQty).toHaveJSProperty('readOnly',true);
 await unclassified.getByRole('checkbox',{name:'Материал · расход вручную'}).check();
 await resourceQty.fill('20');
 await expect(labour.getByRole('checkbox',{name:'Материал · расход вручную'})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Предпросмотр плановых затрат',exact:true}).click();
 await expect(dialog.locator('[data-cost-save-review]')).toContainText(/1\s500,00 ₽ → 3\s400,00 ₽/);
 expect((await read()).orders[0].importedCostsV1).toEqual(imported);
 await dialog.getByRole('button',{name:'Сохранить плановые затраты',exact:true}).click();
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();
 await expect(costs).toHaveText(/3\s400 ₽/);
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await card.getByRole('button',{name:'Добавить окно',exact:true}).click();
 const windowEditor=page.getByRole('dialog',{name:'Окна и размеры'});
 for(const [label,value] of [['Высота, мм','1000'],['Ширина, мм','1000'],['Глубина откоса, мм','200']]){
  await windowEditor.getByLabel(label,{exact:true}).fill(value);
 }
 await windowEditor.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(page).toHaveURL(/#order-linked-estimate$/);
 await expect(windowEditor).toHaveCount(0);
 await expect(card.locator('#oc-volume')).toContainText('11 п.м.');
 await page.reload();await calculation.click();
 await expect(card.locator('#oc-volume')).toContainText('11 п.м.');
 await expect(costs).toHaveText(/4\s450 ₽/);
 const saved=await read();
 expect(saved.orders[0].importedCostsV1).toEqual([['Монтаж откосов','п.м.',3,350],['F-профиль','м',10,40],['Контур Р-19','м',20,10]]);
 expect(saved.orders[0].importedCostLinksV1).toHaveLength(1);
 expect(saved.journal).toEqual([]);
});

for(const width of [320,375,430])test('XPS r8 configuration variants on '+width+' CSS px',async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 const quote={project:'Объект XPS',version:1,mode:'simple',vat:0,total:68000,rows:[['Откосы','п.м.',68,1000]]};
 const fixture={schemaVersion:1,devProjectsV1:true,journal:[
  {id:'xps-advance',orderId:'xps-root',kind:'payment',name:'Аванс',date:'2026-12-01',amount:500,account:'Наличные',done:true,paid:true},
 ],orders:[{
  id:'xps-root',name:'Объект XPS',parent:null,status:'В работе',quoteVersionsV1:[quote],
  windowTypes:[{id:'type-xps',number:1,name:'Тип окна XPS',revision:1,planned:20,geometry:{
   geometry:'rectangle',mode:'simple',width:1000,height:1200,
   parts:[{id:'l',side:'Левая',length:1200,depth:200,enabled:true},{id:'r',side:'Правая',length:1200,depth:200,enabled:true},
    {id:'t',side:'Верхняя',length:1000,depth:200,enabled:true}],
  }}],
  windowAllocations:[{projectId:'xps-root',typeId:'type-xps',quantity:20}],
  cuttingSettings:{allowance:{length:50,depth:20}},
 },{id:'xps-child',name:'Учебный подпроект',parent:'xps-root',status:'В работе'}]};
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height:740});
 await page.addInitScript(([k,db])=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(db));},[key,fixture]);
 const home='http://127.0.0.1:8080/';
 await page.goto(home);
 await page.locator('[data-orders-open="xps-root"]').click();
 const card=page.locator('#ot-order-card');
 const panel=card.locator('[data-pass-group="windowTypes"]');
 const reveal=async()=>{
  await calculationSection(page,'measure');
  await disclose(panel);
 };
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const add=panel.getByRole('button',{name:'+ Вариант · Тип окна XPS',exact:true});
 const edit=page.getByRole('dialog',{name:'Добавить вариант комплектации'});
 await reveal();await add.click();
 await edit.getByLabel('Название варианта').fill('Без F');
 await edit.getByRole('button',{name:'Отмена',exact:true}).click();
 expect(await read()).toEqual(fixture);
 await add.click();
 expect(await page.evaluate(()=>innerWidth)).toBe(width);
 expect(await edit.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 expect((await edit.getByRole('button',{name:'Сохранить вариант'}).boundingBox()).height).toBeGreaterThanOrEqual(48);
 await edit.getByLabel('Название варианта').fill('Без F');
 await edit.getByLabel('Количество окон').fill('21');
 await edit.getByRole('button',{name:'Сохранить вариант'}).click();
 await expect(edit).toBeVisible();
 expect(await read()).toEqual(fixture);
 await edit.getByLabel('Количество окон').fill('5');
 await edit.getByLabel('Оформление шва F-профилем').selectOption('no');
 await edit.getByLabel('Припуск панели по длине, мм').fill('0');
 await edit.getByRole('button',{name:'Сохранить вариант'}).click();
 await expect(edit).toHaveCount(0);
 await reveal();
 await expect(panel.getByRole('button',{name:'Основная комплектация · 15 шт.'})).toBeVisible();
 const saved=await read();
 expect(saved.schemaVersion).toBe(5);
 expect(saved.orders[0].windowTypes).toEqual(fixture.orders[0].windowTypes);
 expect(saved.orders[0].quoteVersionsV1).toEqual([quote]);
 expect(saved.journal).toEqual(fixture.journal);
 await page.reload();await reveal();
 const variant=panel.getByRole('button',{name:'Без F · 5 шт.'});
 await variant.click();
 const change=page.getByRole('dialog',{name:'Вариант комплектации',exact:true});
 await expect(change.getByLabel('Количество окон')).toHaveValue('5');
 await expect(change.getByLabel('Оформление шва F-профилем')).toHaveValue('no');
 await change.getByRole('button',{name:'Сохранить вариант'}).click();
 expect(await read()).toEqual(saved);
 if(width===320){
  await reveal();
  await panel.getByRole('button',{name:'Перенести · Тип окна XPS'}).click();
  const transfer=page.getByRole('dialog',{name:'Перенос комплектации'});
  await expect(transfer).toBeVisible({timeout:5000});
  await transfer.getByRole('combobox',{name:'Комплектация',exact:true}).selectOption({label:'Без F · 5 шт.',timeout:5000});
  await transfer.getByLabel('Количество для переноса').fill('2');
  await transfer.getByRole('button',{name:'Перенести окна'}).click();
  await expect(transfer).toHaveCount(0);
  const moved=await read();
  expect(moved.orders[0].windowAllocations.map(a=>[a.projectId,a.quantity,a.variantsV1[0].quantity])).toEqual([['xps-root',18,3],['xps-child',2,2]]);
  expect(moved.journal).toEqual(saved.journal);
  expect(moved.orders[0].quoteVersionsV1).toEqual([quote]);
 }else if(width===375){
  const fs=require('node:fs/promises');
  await page.goto(home);await page.locator('#ot-backup-button').click();
  const downloading=page.waitForEvent('download');await page.locator('#ot-export').click();
  const downloaded=await downloading;
  const raw=await fs.readFile(await downloaded.path());
  const backup=JSON.parse(raw);
  expect(backup.database.orders[0].windowAllocations).toEqual(saved.orders[0].windowAllocations);
  await page.locator('#ot-backup-close').click();
  await page.locator('[data-orders-open="xps-root"]').click();await reveal();await variant.click();
  await change.getByRole('button',{name:'Вернуть в основную комплектацию'}).click();
  expect((await read()).orders[0].windowAllocations[0].variantsV1).toBeUndefined();
  await page.goto(home);await page.locator('#ot-backup-button').click();
  const importFile=page.locator('#ot-import-file');
  const malformed=structuredClone(backup);malformed.database.orders[0].windowAllocations[0].variantsV1[0].quantity=21;
  await importFile.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(malformed))});
  await expect(page.locator('#ot-backup-message')).toContainText('Вариантов больше');
  page.once('dialog',d=>d.accept());
  await Promise.all([page.waitForEvent('load',{timeout:8000}),importFile.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:raw})]);
  expect((await read()).orders[0].windowAllocations).toEqual(saved.orders[0].windowAllocations);
  expect((await read()).journal).toEqual(saved.journal);
  expect((await read()).orders[0].quoteVersionsV1).toEqual([quote]);
 }else{
  await reveal();
  await panel.getByRole('button',{name:'Комплектация по умолчанию',exact:true}).click();
  const defaults=page.getByRole('dialog',{name:'Комплектация по умолчанию',exact:true});
  await defaults.getByRole('combobox',{name:'Вид откосов',exact:true}).selectOption('laminated');
  await defaults.getByLabel('Припуск F-профиля, мм').fill('0');
  await defaults.getByRole('button',{name:'Сохранить комплектацию'}).click();
  await expect(defaults).toHaveCount(0);
  await reveal();
  await variant.click();
  const finish=change.getByRole('combobox',{name:'Вид откосов',exact:true});
  await expect(finish.locator('option[value=""]')).toHaveText('Наследовать · ламинированные');
  await finish.selectOption('white');
  await change.getByRole('button',{name:'Сохранить вариант'}).click();
  await expect(change).toHaveCount(0);
  await page.reload();await reveal();
  const configured=await read();
  expect(configured.schemaVersion).toBe(6);
  expect(configured.orders[0].cuttingSettings).toEqual({allowance:{length:50,depth:20},cutPlanningV1:{allowance:0},cuttingMaterial:'laminated'});
  expect(configured.orders[0].windowTypes).toEqual(fixture.orders[0].windowTypes);
  expect(configured.journal).toEqual(fixture.journal);
  expect(configured.orders[0].quoteVersionsV1).toEqual([quote]);
  await openProduction(page,'cut');
  const cutting=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
  await expect(cutting.getByText('Список деталей · 60 шт.')).toBeVisible();
  await cutting.getByText('Список деталей · 60 шт.').click();
  await expect(cutting.locator('[data-cutting-parts]')).toContainText('Белые · 15 шт. · Ламинированные · 45 шт.');
  await cutting.getByRole('button',{name:'Закрыть',exact:true}).click();
  await openProduction(page,'plan');
  const planning=page.locator('dialog[open][data-order-planning]');
  await planning.getByRole('button',{name:'Сравнить форматы и себестоимость',exact:true}).click();
  await expect(planning.getByText(/20 окон · 60 деталей · 68.00 п.м./)).toBeVisible();
  await planning.getByRole('button',{name:'Коммерческое предложение',exact:true}).click();
  await planning.getByRole('button',{name:'Добавить объём работ',exact:true}).click();
  const draft=planning.locator('[data-quote-draft]');
  for(const [name,metres] of [['Белые откосы','17'],['Ламинированные откосы','51']]){
   const detail=draft.locator(':scope > details').filter({has:page.locator('summary').filter({hasText:name})});
   await detail.locator(':scope > summary').click();
   await expect(detail.getByLabel('Количество',{exact:true})).toHaveValue(metres);
  }
  expect(await read()).toEqual(configured);
 }
 expect(errors).toEqual([]);
});

test('XPS r8 edits arc and segment settings in a detached window copy',async({page})=>{
 const {contour}=require('../measure-custom-contour.js');
 const key='otkos31_orders_alzex_one_journal_v1';
 const nodes=[
  {id:'a',x:0,y:0,depth:200,rise:100},
  {id:'b',x:1000,y:0,depth:180,pieces:[{length:500,depth:170},{length:700,depth:180}]},
  {id:'c',x:1000,y:1200,depth:200},
  {id:'d',x:0,y:1200,depth:200,enabled:false},
 ];
 const fixture=JSON.parse(JSON.stringify({schemaVersion:1,devProjectsV1:true,journal:[],orders:[{
  id:'xps-copy',name:'Учебный проект',parent:null,status:'В работе',
  windowTypes:[{id:'arc',number:1,name:'Арочный тип',revision:1,planned:2,
   geometry:{geometry:'rectangle',mode:'custom',nodes,parts:contour(nodes),cutPlanningV1:{useProfile:false}}}],
  windowAllocations:[{projectId:'xps-copy',typeId:'arc',quantity:2}],
 }]}));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:320,height:740});
 await page.addInitScript(([k,db])=>{if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(db));},[key,fixture]);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="xps-copy"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await calculationSection(page,'measure');
 const panel=card.locator('[data-pass-group="windowTypes"]');
 await panel.locator(':scope > summary').click();
 const copy=panel.getByRole('button',{name:'Копировать · Арочный тип',exact:true});
 const editor=page.getByRole('dialog',{name:'Копирование типа окна',exact:true});
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 await copy.click();
 await editor.getByLabel('Подъём дуги',{exact:true}).first().fill('150');
 await editor.getByRole('button',{name:'Отмена',exact:true}).click();
 await editor.getByRole('alertdialog').getByText('Выйти без сохранения').click();
 expect(await read()).toEqual(fixture);
 await copy.click();
 await editor.getByLabel('Название типа',{exact:true}).fill('Копия арки');
 await editor.getByLabel('Количество окон',{exact:true}).fill('3');
 await editor.getByLabel('Подъём дуги',{exact:true}).first().fill('150');
 const segment=editor.getByText('Составляющая 1',{exact:true}).first().locator('..');
 await segment.getByLabel('Глубина, мм',{exact:true}).fill('210');
 expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await editor.getByRole('button',{name:'Сохранить новый тип',exact:true}).click();
 await expect(editor).toHaveCount(0);
 const saved=await read(),[original,created]=saved.orders[0].windowTypes;
 expect(original).toEqual(fixture.orders[0].windowTypes[0]);
 expect(created.planned).toBe(3);
 expect(created.name).toBe('Копия арки');
 expect(created.geometry.nodes[0].rise).toBe(150);
 expect(created.geometry.nodes[1].pieces[0].depth).toBe(210);
 expect(created.geometry.cutPlanningV1).toEqual({useProfile:false});
 expect(saved.orders[0].windowAllocations.map(a=>a.quantity)).toEqual([2,3]);
 expect(saved.journal).toEqual(fixture.journal);
 expect(errors).toEqual([]);
});

test('XPS r8 joint cost preview consumes each configured allocation once',async({page})=>{
 const home='http://127.0.0.1:8080/';
 const journal=[{id:'advance',orderId:'xps-joint',kind:'payment',name:'Аванс',date:'2026-12-01',amount:500,account:'Наличные',done:true,paid:true}];
 const quote={project:'Объект',version:1,mode:'simple',vat:0,total:20000,rows:[['Откосы','п.м.',20,1000]]};
 const fixture={schemaVersion:6,devProjectsV1:true,journal,orders:[
  {id:'xps-joint',name:'Объект',parent:null,status:'В работе',quoteVersionsV1:[quote],
   cuttingSettings:{cutPlanningV1:{allowance:0,useProfile:false},cuttingMaterial:'laminated'},
   windowTypes:[{id:'t',name:'Тип',revision:1,planned:20,geometry:{parts:[{side:'Верхняя',length:1000,depth:200}]}}],
   windowAllocations:[
    {projectId:'xps-joint-a',typeId:'t',quantity:18,variantsV1:[{id:'f',name:'С F',quantity:3,cutPlanningV1:{useProfile:true}}]},
    {projectId:'xps-joint-b',typeId:'t',quantity:2,variantsV1:[{id:'f',name:'С F',quantity:2,cutPlanningV1:{useProfile:true}}]},
   ]},
  {id:'xps-joint-a',name:'Первый подпроект',parent:'xps-joint',status:'Новый замер'},
  {id:'xps-joint-b',name:'Второй подпроект',parent:'xps-joint',status:'Новый замер'},
 ]};
 await page.setViewportSize({width:375,height:740});
 await page.addInitScript(db=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(db));
 },fixture);
 await page.goto(home);
 await page.locator('[data-orders-open="xps-joint"]').click();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await openProduction(page,'cut');
 const cut=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await cut.getByRole('button',{name:'Совместный раскрой подпроектов',exact:true}).click();
 const joint=page.locator('dialog[open]').filter({has:page.getByRole('heading',{name:'Совместный раскрой · предварительно',exact:true})});
 await joint.getByRole('button',{name:'Общий расчёт материалов и работ',exact:true}).click();
 await expect(joint.getByText('20 окон · 20 п.м. · 2 профилей',{exact:true})).toBeVisible();
 const format=joint.locator('details').filter({has:page.locator('summary').filter({hasText:/^1500×3000 ·/})});
 await format.locator(':scope > summary').click();
 await expect(format.getByText(/^Мешки · 20 шт./)).toBeVisible();
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(fixture);
});

test('full import binds the selected stock number to one side and excludes only that side from new cutting',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const order=require('../full-review-import.js').preview(syntheticFullReview.withSupplement()).order;order.status='В работе';
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',main='Основной склад';
 const a={key:'ready-first',number:11,materialId:'material:сэндвич-панель',location:main,width:600,height:100,status:'available'};
 const b={...a,key:'ready-second',number:12};
 await page.addInitScript(({key,ledgerKey,order,items})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({schemaVersion:7,devProjectsV1:true,orders:[order],journal:[]}));
  localStorage.setItem(ledgerKey,JSON.stringify({items}));
 },{key,ledgerKey,order,items:[a,b]});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(({main,materialId})=>{
  const t={id:'review-matching-receipt',kind:'purchase',qty:3,unit:'лист',price:600,amount:1800,done:true,paid:true,
   location:main,date:'2026-01-02',account:window.otAccountRegistry.options()[0].id,counterparty:'Учебный поставщик'};
  window.otAddStockPurchase({...t,...window.otMaterialCore.bind(t,materialId,null)});
 },{main,materialId:a.materialId});
 const read=()=>page.evaluate(({key,ledgerKey})=>({db:JSON.parse(window.otStorage.getItem(key)),ledger:JSON.parse(window.otStorage.getItem(ledgerKey))}),{key,ledgerKey});
 const before=await read();
 const open=async()=>{
  await page.locator('[data-orders-open="'+order.id+'"]').click();
  await openProduction(page,'cut');
  return page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 };
 let dialog=await open();
 await dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
 await expect(dialog.locator('[data-source-cut-status]')).toContainText('сопоставить складскую деталь');
 let panel=dialog.locator('[data-review-stock-links]');
 const target=panel.getByLabel('Сторона или проём',{exact:true}),detail=panel.getByLabel('Складская деталь',{exact:true});
 await expect(target).toHaveValue('');
 await expect(target).toBeFocused();
 await expect(panel.getByLabel('Сверил цвет и направление детали')).toBeHidden();
 await target.selectOption({label:'Учебный узел с одной готовой стойкой · проём 1 · Правая · 600 × 100 мм'});
 await expect(dialog.locator('[data-source-cut-status]')).toBeHidden();
 await expect(panel.getByLabel('Сверил цвет и направление детали')).toBeHidden();
 await dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
 await expect(detail).toBeFocused();
 await expect(dialog.locator('[data-source-cut-status]')).toBeInViewport({ratio:1});
 await expect(detail).toHaveValue('');
 await expect(detail.locator('option')).toHaveCount(3);
 const button=panel.getByRole('button',{name:'Привязать деталь',exact:true});
 await expect(button).toBeDisabled();
 await detail.selectOption(b.key);
 await expect(dialog.locator('[data-source-cut-status]')).toBeHidden();
 await expect(panel.getByLabel('Сверил цвет и направление детали')).toBeVisible();
 await expect(button).toBeDisabled();
 await panel.getByLabel('Сверил цвет и направление детали').check();
 await page.evaluate(key=>{
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(name,value){
   if(name===key){Storage.prototype.setItem=set;throw Error('Учебный сбой записи заказа');}
   return set.call(this,name,value);
  };
 },key);
 await button.click();
 await expect(panel.getByRole('status')).toContainText('Учебный сбой записи заказа');
 expect(await read()).toEqual(before);
 await button.click();
 await expect(panel).toContainText('Правая · 600 × 100 мм ← №12');
 await expect(panel).toContainText('1 из 1');
 const saved=await read(),persisted=saved.db.orders[0];
 expect(saved.db.schemaVersion).toBe(8);expect(saved.db.journal).toEqual(before.db.journal);
 expect(persisted.fullReviewV1).toEqual(before.db.orders[0].fullReviewV1);
 expect(persisted.windowTypes).toEqual(before.db.orders[0].windowTypes);
 expect(persisted.reviewStockLinksV1).toHaveLength(1);
 expect(saved.ledger.items).toMatchObject([a,{...b,status:'reserved',reviewStockReservationV1:{orderId:order.id}}]);
 await expect(dialog.locator('[data-source-cut-map] [data-cutting-mark]')).toHaveCount(9);
 await page.evaluate(()=>{
  const pack=window.OtCutting.pack;window.newStockCutParts=[];
  window.OtCutting.pack=(parts,options)=>{window.newStockCutParts=parts;return pack(parts,options);};
 });
 await dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
 const newCut=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await expect(newCut).toContainText('Новый предварительный вариант');
 const parts=await page.evaluate(()=>window.newStockCutParts);
 expect(parts.reduce((n,p)=>n+p.count,0)).toBe(9);
 expect(parts.filter(p=>p.partId.startsWith('review-supp-pooled-sides:')).map(p=>p.side)).toEqual(['Левая']);
 expect(await read()).toEqual(saved);
 await page.goto('http://127.0.0.1:8080/');
 dialog=await open();panel=dialog.locator('[data-review-stock-links]');
 await panel.locator('summary').click();
 await expect(panel).toContainText('Правая · 600 × 100 мм ← №12');
 await panel.getByRole('button',{name:'Снять привязку'}).click();
 await expect(panel).toContainText('0 из 1');
 const released=await read();
 expect(released.ledger).toEqual(before.ledger);
 expect(released.db.journal).toEqual(before.db.journal);
 expect(released.db.orders[0].reviewStockLinksV1).toEqual([]);
 await panel.getByLabel('Сторона или проём',{exact:true}).selectOption({label:'Учебный узел с одной готовой стойкой · проём 1 · Правая · 600 × 100 мм'});
 await panel.getByLabel('Складская деталь',{exact:true}).selectOption(b.key);
 await panel.getByLabel('Сверил цвет и направление детали').check();
 await panel.getByRole('button',{name:'Привязать деталь',exact:true}).click();
 await expect(panel).toContainText('Правая · 600 × 100 мм ← №12');
 const reserved=await read();
 const auto=dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true});
 await auto.click();
 const calc=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await calc.getByText('Формат, припуски и склад',{exact:true}).click();
 await calc.getByLabel('Длина листа, мм').fill('3000');
 await calc.getByLabel('Ширина листа, мм').fill('2000');
 await calc.getByLabel('Исходный материал').selectOption(a.materialId);
 await calc.getByLabel('Место хранения').selectOption(main);
 await expectCutControls(calc);
 const confirmCut=calc.getByRole('button',{name:'Подтвердить раскрой',exact:true});
 await expect(confirmCut).toBeEnabled();
 page.once('dialog',d=>d.accept());
 await confirmCut.click();
 await expect(calc).toContainText('Раскрой проведён');
 const posted=await read(),[cut]=posted.ledger.cuts;
 expect(posted.ledger.cuts).toHaveLength(1);
 const cutParts=cut.result.sheets.flatMap(sheet=>sheet.parts);
 expect(cutParts).toHaveLength(9);
 expect(cutParts.filter(p=>p.partId.startsWith('review-supp-pooled-sides:')).map(p=>p.side)).toEqual(['Левая']);
 const producedArea=cutParts.reduce((sum,p)=>sum+p.w*p.h,0)/1e6;
 expect(posted.db.journal.slice(0,reserved.db.journal.length)).toEqual(reserved.db.journal);
 const entries=posted.db.journal.slice(reserved.db.journal.length);
 expect(entries.length).toBeGreaterThan(0);
 expect(entries.every(t=>['detail','cutWaste'].includes(t.cutMovement)&&!t.reviewStockKey)).toBe(true);
 expect(entries.filter(t=>t.cutMovement==='detail').reduce((n,t)=>n+t.qty,0)).toBeCloseTo(producedArea,8);
 expect(posted.ledger.items.find(p=>p.key===b.key)).toEqual(reserved.ledger.items.find(p=>p.key===b.key));
 expect(posted.db.orders[0].reviewStockLinksV1).toEqual(reserved.db.orders[0].reviewStockLinksV1);
 expect(posted.db.orders[0].fullReviewV1).toEqual(reserved.db.orders[0].fullReviewV1);
 await calc.getByRole('button',{name:'Закрыть',exact:true}).click();
 await openProduction(page,'cut');
 dialog=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
 await expect(dialog.locator('[data-source-cut-map] [data-cutting-mark]')).toHaveCount(9);
 await dialog.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
 await expect(calc.getByText(/^Подтверждённый раскрой ·/)).toBeVisible();
 await expect(confirmCut).toHaveCount(0);
 expect(await read()).toEqual(posted);

});

async function confirmReviewRecut(page,stock){
  const cut=page.getByRole('dialog',{name:'Раскрой заказа',exact:true});
  await cut.getByRole('button',{name:'Новый предварительный расчёт',exact:true}).click();
  await cut.getByText('Формат, припуски и склад',{exact:true}).click();
  await cut.getByLabel('Длина листа, мм').fill('3000');
  await cut.getByLabel('Ширина листа, мм').fill('2000');
  await cut.getByLabel('Исходный материал').selectOption(stock.materialId);
  await cut.getByLabel('Место хранения').selectOption(stock.location);
  page.once('dialog',d=>d.accept());
  await cut.getByRole('button',{name:'Подтвердить раскрой',exact:true}).click();
  await expect(cut).toContainText('Раскрой проведён');
  await cut.getByRole('button',{name:'Закрыть',exact:true}).click();
 await openProduction(page,'cut');
}

for(const afterCut of [false,true]){
test('numbered stock detail is issued and installed once through the real mobile order card'+(afterCut?' after a confirmed recut':''),async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 if(afterCut)Object.assign(fixture.db.journal[0],{qty:3,amount:1800});
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 await page.goto('http://127.0.0.1:8080/');
 const snapshot=()=>page.evaluate(({key,ledgerKey,id})=>{
  const db=JSON.parse(window.otStorage.getItem(key)),ledger=JSON.parse(window.otStorage.getItem(ledgerKey));
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger,issues:report.issues,row:report.rows.find(x=>x.id===id),cash:window.otCompanyCash()};
 },{key,ledgerKey,id:fixture.stock.materialId});
 const open=async()=>{
  await page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
  await openProduction(page,'cut');
  const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();return panel;
 };
 let panel=await open();
 if(afterCut){
  await confirmReviewRecut(page,fixture.stock);
  panel=page.locator('[data-review-stock-links]');
  await panel.locator('summary').click();
 }
 let item=panel.locator('[data-review-stock-status]');
 const before=await snapshot(),issue=item.getByRole('button',{name:'Выдать в заказ',exact:true});
 await expect(item).toContainText('Зарезервирована');
 await expect(item).toContainText('Правая · 600 × 100 мм ← №11');
 await expect(item.getByRole('button',{name:'Оформить монтаж'})).toHaveCount(0);
 const dialogMessages=[];page.on('dialog',async d=>{dialogMessages.push(d.message());if(dialogMessages.length===1)await d.dismiss();else await d.accept();});
 await issue.click();expect(await snapshot()).toEqual(before);
 await issue.click();
 await expect(item).toContainText('Выдана в заказ');
 await expect(issue).toHaveCount(0);
 const issued=await snapshot();
 const location='prepared:'+fixture.orderId,keyed=issued.db.journal.filter(t=>t.reviewStockPhase);
 expect(issued.db.schemaVersion).toBe(9);
 if(afterCut){
  expect(before.ledger.cuts).toHaveLength(1);
  expect(issued.db.journal.slice(0,before.db.journal.length)).toEqual(before.db.journal);
  expect(issued.ledger.cuts).toEqual(before.ledger.cuts);
 }
 expect(issued.cash).toEqual(before.cash);
 expect(keyed).toMatchObject([{kind:'stockMove',orderId:null,preparedOrderId:fixture.orderId,location:fixture.stock.location,
  toLocation:location,amount:0,qty:0.06,reviewStockKey:fixture.stock.key,reviewStockPhase:'issue'}]);
 expect(issued.ledger.items[0]).toMatchObject({status:'reserved',location});
 expect(issued.ledger.items[1]).toEqual(before.ledger.items[1]);
 if(!afterCut){
 const anonymous=await page.evaluate(({orderId,location,id})=>{
  try{window.otPostStockOut({id:'numberless-issue',orderId,materialId:id,qty:0.06,unit:'м²',location,date:'2026-12-30'});return '';}
  catch(e){return e.message;}
 },{orderId:fixture.orderId,location,id:fixture.stock.materialId});
 expect(anonymous).toMatch(/учтённые остатки/);
 expect(await snapshot()).toEqual(issued);
 }
 await page.goto('http://127.0.0.1:8080/');
 panel=await open();item=panel.locator('[data-review-stock-status]');
 await expect(item).toContainText('Выдана в заказ');
 const mount=item.getByRole('button',{name:'Оформить монтаж'});await expect(mount).toBeDisabled();
 await item.getByLabel('Работа для монтажа').selectOption(fixture.work.id);
 await mount.click();
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 await expect(stage.getByLabel('Объём работ за этап')).toBeEmpty();
 await stage.getByLabel('Объём работ за этап').fill('1');
 await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
 await stage.getByLabel('Тариф этапа').fill('200');
 await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(stage).toHaveCount(0);
 await expect(item).toContainText('Смонтирована');
 await expect(mount).toHaveCount(0);
 const installed=await snapshot();
 expect(installed.cash).toEqual(issued.cash);
 expect(installed.db.journal.slice(0,issued.db.journal.length)).toEqual(issued.db.journal);
 expect(installed.ledger.cuts).toEqual(issued.ledger.cuts);
 expect(installed.issues).toEqual([]);
 expect(installed.db.journal.filter(t=>t.reviewStockPhase)).toMatchObject([keyed[0],
  {kind:'stockOut',orderId:fixture.orderId,workId:fixture.work.id,qty:0.06,stockCost:6,location,
   reviewStockPhase:'install',reviewStockIssueId:keyed[0].id,reviewStockKey:fixture.stock.key}]);
 expect(installed.db.journal.filter(t=>t.kind==='salaryPlan')).toMatchObject([{qty:1,amount:200,paid:false,workId:fixture.work.id,
  stageId:installed.db.journal.find(t=>t.reviewStockPhase==='install').stageId}]);
 expect(installed.ledger.items[0].status).toBe('used');
 expect(installed.ledger.items[1]).toEqual(before.ledger.items[1]);
 await page.reload();expect(await snapshot()).toEqual(installed);expect(errors).toEqual([]);
});
}

test('return to reserve keeps the exact number and ledger through cancel, write failure, reopen and reissue',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')(),key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 await page.goto('http://127.0.0.1:8080/');
 const open=async()=>{
  await page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
  await openProduction(page,'cut');
  const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();return panel;
 };
 const snapshot=()=>page.evaluate(({key,ledgerKey,materialId})=>{
  const db=JSON.parse(window.otStorage.getItem(key)),ledger=JSON.parse(window.otStorage.getItem(ledgerKey));
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger,issues:report.issues,row:report.rows.find(row=>row.id===materialId),cash:window.otCompanyCash()};
 },{key,ledgerKey,materialId:fixture.stock.materialId});
 let panel=await open(),item=panel.locator('[data-review-stock-status]');
 const reserved=await snapshot(),issue=item.getByRole('button',{name:'Выдать в заказ',exact:true});
 const back=item.getByRole('button',{name:'Вернуть в резерв',exact:true});
 const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());return dialogs.length===2?d.dismiss():d.accept();});
 await issue.click();await expect(item).toContainText('Выдана в заказ');
 const issued=await snapshot(),first=issued.db.journal.find(t=>t.reviewStockPhase==='issue');
 await back.click();expect(await snapshot()).toEqual(issued);
 expect(dialogs[1]).toContain('№11');
 await page.evaluate(key=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(k===key&&JSON.parse(v).schemaVersion===10){Storage.prototype.setItem=write;throw Error('Учебный сбой записи');}
   return write.call(this,k,v);
  };
 },key);
 await back.click();
 await expect(panel.getByRole('status')).toContainText('Учебный сбой записи');
 expect(await snapshot()).toEqual(issued);
 await back.click();await expect(item).toContainText('Зарезервирована');
 await expect(back).toHaveCount(0);
 await expect(item.getByRole('button',{name:'Оформить монтаж',exact:true})).toHaveCount(0);
 const returned=await snapshot();
 expect(returned.db.schemaVersion).toBe(10);
 expect(returned.db.orders).toEqual(reserved.db.orders);
 expect(returned.row).toEqual({...reserved.row,locations:{...reserved.row.locations,[first.toLocation]:0}});
 expect(returned.cash).toEqual(reserved.cash);
 expect(returned.ledger).toEqual(reserved.ledger);expect(returned.issues).toEqual([]);
 expect(returned.db.journal).toEqual([...issued.db.journal,expect.objectContaining({kind:'stockMove',reviewStockPhase:'return',
  amount:0,qty:first.qty,reviewStockIssueId:first.id,correctionOf:first.id,location:first.toLocation,toLocation:first.location})]);
 await page.goto('http://127.0.0.1:8080/');
 panel=await open();item=panel.locator('[data-review-stock-status]');await expect(item).toContainText('Зарезервирована');
 await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await item.getByLabel('Работа для монтажа').selectOption(fixture.work.id);
 await item.getByRole('button',{name:'Оформить монтаж',exact:true}).click();
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 await stage.getByLabel('Объём работ за этап').fill('1');
 await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
 await stage.getByLabel('Тариф этапа').fill('200');
 await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(item).toContainText('Смонтирована');
 await expect(item.getByRole('button',{name:'Вернуть в резерв'})).toHaveCount(0);
 const final=await snapshot(),history=final.db.journal.filter(t=>t.reviewStockPhase);
 expect(history.map(t=>t.reviewStockPhase)).toEqual(['issue','return','issue','install']);
 expect(history[2].id).not.toBe(first.id);expect(history[3].reviewStockIssueId).toBe(history[2].id);
 expect(final.db.journal.filter(t=>t.kind==='salaryPlan')).toHaveLength(1);
 expect(final.issues).toEqual([]);
});

test('mounted numbered detail is excluded from ordinary stock return; stage reversal preserves stock, wages and order status',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const url='http://127.0.0.1:8080/';
 const open=()=>page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
 const card=page.locator('#ot-order-card');
 const read=()=>page.evaluate(({key,ledgerKey,orderId,workId})=>{
  const raw=window.otStorage.getItem(key),stock=window.otStorage.getItem(ledgerKey),db=JSON.parse(raw);
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  const progress=window.OtOrderFinanceBreakdown.workProgress(db.journal).get(db.journal.find(t=>t.id===workId));
  return {raw,stock,db,progress,rows:report.rows,issues:report.issues,cash:window.otCompanyCash(),finance:window.otFinancialSummary(orderId)};
 },{key,ledgerKey,orderId:fixture.orderId,workId:fixture.work.id});
 await page.goto(url);
 await open();
 await openProduction(page,'cut');
 const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
 const item=panel.locator('[data-review-stock-status]');
 page.once('dialog',d=>d.accept());
 await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await item.getByLabel('Работа для монтажа').selectOption(fixture.work.id);
 await item.getByRole('button',{name:'Оформить монтаж',exact:true}).click();
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 await stage.getByLabel('Объём работ за этап').fill('1');
 await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
 await stage.getByLabel('Тариф этапа').fill('200');
 page.once('dialog',d=>d.accept());
 await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(stage).toHaveCount(0);
 await expect(item).toContainText('Смонтирована');
 // Keep an ordinary, returnable material in the same list as the numbered detail.
 await page.evaluate(({orderId,stock})=>window.otPostStockOut({id:'review-ordinary-material',orderId,materialId:stock.materialId,
  qty:.12,unit:'м²',location:stock.location,date:new Date().toLocaleDateString('sv-SE')}),fixture);
 const mounted=await read(),install=mounted.db.journal.find(t=>t.reviewStockPhase==='install');
 const wage=mounted.db.journal.find(t=>t.kind==='salaryPlan'&&t.stageId===install.stageId);
 expect(wage).toMatchObject({workId:install.workId,brigadeId:install.brigadeId,amount:200,paid:false});
 expect(mounted.issues).toEqual([]);expect(mounted.progress.performed).toBe(1);
 expect(JSON.parse(mounted.stock).items[0]).toMatchObject({number:11,key:install.reviewStockKey,status:'used',location:install.location});
 await page.goto(url);
 await page.locator('#ot-module-nav [data-module=stock]').click();
 const returns=page.locator('#ot-module-page details').filter({has:page.locator('summary', {hasText:/^Возвраты с заказов$/})});
 await returns.locator('summary').click();
 await expect(returns.getByRole('button',{name:'Вернуть материал',exact:true})).toHaveCount(1);
 await expect(returns).toContainText('Монтаж складской детали №11 · Обычный возврат недоступен');
 await expect(page.evaluate(t=>window.otReturnStock(t.id,t.qty,'Основной склад',t.date,'Учебная проверка'),install)).rejects.toThrow(/отдельный возврат/);
 expect(await read()).toEqual(mounted);

 const modal=page.getByRole('dialog',{name:'Операция по заказу'});
 const launch=async()=>{
  await openCardFinance(page);
  await disclose(card.locator('#oc-operation-menu'));
  await card.locator('[data-oc-route="order-operation"]').click();
  await modal.getByLabel('Тип операции').selectOption('executionReversal');
 };
 const preview=modal.getByRole('button',{name:'Предпросмотр'});
 await page.goto(url);await open();await launch();
 await expect(modal.getByLabel('Исходная запись')).toHaveValue(String(wage.id));
 await modal.getByLabel('Причина').fill('Учебное исправление объёма этапа');
 await preview.click();
 await expect(modal.getByRole('region',{name:'До → После'})).toContainText('1\u00a0000 ₽ → 0 ₽');
 expect(await read()).toEqual(mounted);
 await modal.getByRole('button',{name:'Провести'}).click();
 await expect(modal).toHaveCount(0);
 const corrected=await read();
 expect(corrected.db.journal).toEqual([...mounted.db.journal,expect.objectContaining({kind:'executionReversal',
  executionId:wage.id,workId:install.workId,qty:1,amount:0,done:true,paid:false})]);
 expect(corrected.db.schemaVersion).toBe(mounted.db.schemaVersion);
 expect(corrected.db.orders).toEqual(mounted.db.orders);
 expect(corrected.stock).toBe(mounted.stock);expect(corrected.rows).toEqual(mounted.rows);
 expect(corrected.cash).toEqual(mounted.cash);expect(corrected.issues).toEqual([]);
 expect(corrected.finance.salaryAccrued).toBe(200);
 expect(corrected.progress.performed).toBe(0);
 await page.reload();expect(await read()).toEqual(corrected);
 await expect(card).toBeVisible();await launch();await expect(preview).toBeDisabled();
 await modal.getByRole('button',{name:'Отмена',exact:true}).click();

 // An independent closed snapshot of the mounted order still contains a source stage.
 await page.evaluate(({key,db})=>{
  db.orders[0].status='Закрыто';
  window.otStorage.setItem(key,JSON.stringify(db));
 },{key,db:mounted.db});
 await page.goto(url);await page.reload();
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips button[data-value="all"]').click();
 const closed=await read();await open();
 await expect(card.locator('#oc-status')).toHaveText('Закрыто');
 await launch();await expect(preview).toBeDisabled();
 await expect(modal.getByRole('button',{name:'Провести'})).toBeDisabled();
 expect(await read()).toEqual(closed);
});

test('closing requires resolving a numbered detail still issued to that order',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 // Other closure checks already pass: finished work with no stage wages, paid in full.
 Object.assign(fixture.work,{done:true});
 fixture.db.journal.push({id:'review-paid-work',orderId:fixture.orderId,kind:'payment',name:'Оплата учёбного заказа',
  date:fixture.work.date,amount:fixture.work.amount,done:true,paid:true,account:'Наличные'});
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=()=>page.evaluate(({key,ledgerKey})=>({db:JSON.parse(window.otStorage.getItem(key)),ledger:window.otStorage.getItem(ledgerKey)}),{key,ledgerKey});
 const url='http://127.0.0.1:8080/';
 const card=page.locator('#ot-order-card');
 const open=()=>page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
 const status=card.locator('#oc-status');
 const menu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
 const transition=async value=>{
  await status.click();
  page.once('dialog',d=>d.accept('Учебное подтверждение'));
  await menu.getByRole('button',{name:value==='Закрыто'?'Закрыть заказ':value+' · Доступно',exact:true}).click();
  await expect(status).toHaveText(value);
 };
 const openStock=async()=>{
  await openProduction(page,'cut');
  const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
  return panel.locator('[data-review-stock-status]');
 };
 await page.goto(url);await open();
 let item=await openStock();
 page.once('dialog',d=>d.accept());
 await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await expect(item).toContainText('Выдана в заказ');
 await page.keyboard.press('Escape');
 await transition('Исполнено');
 const issued=await read();
 await status.click();
 const locked=menu.getByRole('button',{name:'Закрыть заказ · Заблокировано',exact:true});
 const reason='Есть выданные номерные детали без монтажа или возврата в резерв';
 await expect(locked).toBeDisabled();
 await expect(menu).toContainText(reason);
 // The database guard must still reject a stale or misrendered enabled control.
 const messages=[];
 const accept=async d=>{messages.push(d.message());await d.accept('Учебное подтверждение');};
 page.on('dialog',accept);
 await locked.evaluate(button=>{button.disabled=false;button.click();});
 page.off('dialog',accept);
 expect(messages).toEqual([expect.stringContaining('Подтвердите переход'),reason]);
 expect(await read()).toEqual(issued);
 await menu.getByRole('button',{name:'Отмена',exact:true}).click();
 item=await openStock();
 page.once('dialog',d=>d.accept());
 await item.getByRole('button',{name:'Вернуть в резерв',exact:true}).click();
 await expect(item).toContainText('Зарезервирована');
 await page.keyboard.press('Escape');
 const returned=await read();
 expect(returned.db.journal).toEqual([...issued.db.journal,expect.objectContaining({kind:'stockMove',reviewStockPhase:'return',amount:0})]);
 await transition('Закрыто');
 const closed=await read();
 expect(closed.db.journal).toEqual(returned.db.journal);expect(closed.ledger).toBe(returned.ledger);
 await page.reload();expect(await read()).toEqual(closed);
});

test('measurement edits preserve the numbered opening and block ambiguous changes to its group',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 const bound=fixture.db.orders[0].windowTypes.find(r=>r.id===fixture.target.typeId);
 const other=fixture.db.orders[0].windowTypes.find(r=>r.id.startsWith('review-white-'));
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=()=>page.evaluate(({key,ledgerKey})=>({db:JSON.parse(window.otStorage.getItem(key)),ledger:window.otStorage.getItem(ledgerKey)}),{key,ledgerKey});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
 const card=page.locator('#ot-order-card');
 await card.locator('#oc-volume').click();
 const editor=page.getByRole('dialog',{name:'Окна и размеры',exact:true});
 const group=async name=>{
  const summary=editor.locator(':scope > details > div > details > summary').filter({hasText:name});
  await summary.click();return summary.locator('..');
 };
 const linked=await group(bound.name),qty=linked.getByLabel('Количество окон',{exact:true});
 await expect(qty).toHaveJSProperty('readOnly',true);
 await expect(linked.getByRole('button',{name:'Удалить тип',exact:true})).toHaveCount(0);
 await expect(linked).toContainText('к проёму привязана номерная деталь');
 const before=await read(),save=editor.getByRole('button',{name:'Сохранить замеры',exact:true});
 // A conflicting edit from a stale screen is still rejected at the save boundary.
 await qty.evaluate(input=>{input.value='2';input.dispatchEvent(new Event('input',{bubbles:true}));});
 await save.click();
 await expect(editor).toContainText('Состав исходной складской группы изменился');
 expect(await read()).toEqual(before);
 await qty.evaluate(input=>{input.value='1';input.dispatchEvent(new Event('input',{bubbles:true}));});
 await linked.getByLabel('Название типа',{exact:true}).fill('Переименованный учебный проём');
 const unrelated=await group(other.name);
 await unrelated.getByLabel('Количество окон',{exact:true}).fill('3');
 await save.click();await expect(editor).toHaveCount(0);
 const after=await read(),saved=after.db.orders[0];
 expect(saved.windowTypes.find(r=>r.id===bound.id)).toEqual({...bound,name:'Переименованный учебный проём'});
 expect(saved.windowTypes.find(r=>r.id===other.id).count).toBe(3);
 expect(saved.reviewStockLinksV1).toEqual(before.db.orders[0].reviewStockLinksV1);
 expect(after.db.journal).toEqual(before.db.journal);expect(after.ledger).toBe(before.ledger);
 await page.reload();expect(await read()).toEqual(after);
 await openProduction(page,'cut');
 const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
 await expect(panel.locator('[data-review-stock-status]')).toContainText('Переименованный учебный проём · проём 1 · Правая · 600 × 100 мм ← №11');
});

for(const first of ['individual','group'])test(`numbered stages overlap safely when ${first} is first`,async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')(),api=require('../full-review-import.js');
 let order=fixture.db.orders[0];
 const detached=api.changeStockLink({order,orders:[order],ledger:fixture.ledger,targetId:fixture.target.id,remove:true});
 order=detached.order;
 const group=order.windowTypes.find(t=>t.id===fixture.target.typeId);
 group.count=2;group.openingCount=2;Object.assign(group.sourcePools[0],{existingCount:2,newCount:2});
 order.fullReviewV1.typed.geometry.sourceGroups.find(t=>t.source==='existing-stock').count=2;
 const targets=api.stockTargets(order).targets.filter(t=>t.side==='Правая');
 let ledger=detached.ledger;
 for(const [i,target] of targets.entries()){
  ({order,ledger}=api.changeStockLink({order,orders:[order],ledger,catalog:[{id:fixture.stock.materialId}],targetId:target.id,stockKey:ledger.items[i].key}));
 }
 fixture.db.orders=[order];fixture.ledger=ledger;
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=()=>page.evaluate(({key,ledgerKey,orderId,workId})=>{
  const db=JSON.parse(window.otStorage.getItem(key)),work=db.journal.find(t=>t.id===workId);
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger:JSON.parse(window.otStorage.getItem(ledgerKey)),performed:window.OtOrderFinanceBreakdown.workProgress(db.journal).get(work).performed,
   wages:window.otFinancialSummary(orderId).salaryAccrued,cash:window.otCompanyCash(),issues:report.issues};
 },{key,ledgerKey,orderId:order.id,workId:fixture.work.id});
 const url='http://127.0.0.1:8080/',workId=fixture.work.id,crewId=fixture.directory.brigadesV1[0].id;
 const card=page.locator('#ot-order-card');
 const open=async()=>{await page.goto(url);await page.locator('[data-orders-open="'+order.id+'"]').click();};
 const cutting=async()=>{
  await openProduction(page,'cut');
  const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();return panel;
 };
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 const stockBox=(panel,number)=>panel.locator('[data-review-stock-status]').filter({hasText:'№'+number});
 const individual=async number=>{
  const panel=await cutting(),row=stockBox(panel,number);
  await row.getByLabel('Работа для монтажа').selectOption(workId);
  await row.getByRole('button',{name:'Оформить монтаж',exact:true}).click();
  await expect(stage.getByRole('checkbox')).toHaveCount(1);
  const selected=stage.getByRole('checkbox',{name:new RegExp('№'+number+' .*проём '+(number-10)+' .*Правая')});
  await expect(selected).toBeChecked();await expect(selected).toBeDisabled();
 };
 const batch=async number=>{
  await openCardFinance(page);
  await expect(card.locator('#az-app.az-inline')).toBeVisible();
  await page.locator('#az-app [data-mode=list]').click();
  await page.locator('#az-content .az-grow[data-edit="'+workId+'"]').click();
  await page.locator('#az-status-toggle').click();
  await page.locator('#az-status-menu [data-status="confirmed"]').click();
  await expect(stage.getByRole('checkbox')).toHaveCount(number===11?2:1);
  await stage.getByRole('checkbox',{name:new RegExp('№'+number+' .*проём '+(number-10)+' .*Правая')}).check();
 };
 const post=async(number,cancel=false)=>{
  await stage.getByLabel('Объём работ за этап').fill('1');
  await stage.getByLabel('Бригада',{exact:true}).selectOption(crewId);
  await stage.getByLabel('Тариф этапа').fill('200');
  await expect(stage).toContainText('Начисление: 200 ₽');
  const messages=[];
  page.once('dialog',d=>{messages.push(d.message());return cancel?d.dismiss():d.accept();});
  await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
  expect(messages).toEqual([expect.stringContaining('№'+number)]);
  if(!cancel)await expect(stage).toHaveCount(0);
 };
 await open();const panel=await cutting();
 for(const number of [11,12]){
  page.once('dialog',d=>d.accept());
  await stockBox(panel,number).getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 }
 const issued=await read();await page.keyboard.press('Escape');
 await (first==='individual'?individual:batch)(11);
 await post(11,true);expect(await read()).toEqual(issued);
 await post(11);
 const partial=await read();expect(partial).toMatchObject({performed:1,wages:200,issues:[],cash:issued.cash});
 expect(partial.ledger.items.map(p=>p.status)).toEqual(['used','reserved']);
 await open();
 // A mixed request with one completed and one eligible target must not post anything.
 const overlap=page.evaluate(({workId,crewId,targets})=>{
  const work=window.otStockJournal().find(t=>t.id===workId),qty=2;
  const plan=window.OtBrigadeWork.allocate({work,assignments:[{brigadeId:crewId,qty}],brigadeIds:[crewId]});
  return window.otCommitBrigadeStage({plan,work,rate:200,event:{id:'stale-numbered-batch',workId,brigadeId:crewId,qty:1,
   date:new Date().toLocaleDateString('sv-SE')},reviewTargetIds:targets});
 },{workId,crewId,targets:[targets[1].id,targets[0].id]});
 await expect(overlap).rejects.toThrow(/уже смонтирована/);
 expect(await read()).toEqual(partial);
 await (first==='individual'?batch:individual)(12);
 await post(12);
 const final=await read();expect(final).toMatchObject({performed:2,wages:400,issues:[],cash:issued.cash});
 expect(final.ledger.items.map(p=>p.status)).toEqual(['used','used']);
 const installs=final.db.journal.filter(t=>t.reviewStockPhase==='install'),wages=final.db.journal.filter(t=>t.kind==='salaryPlan');
 expect(installs.map(t=>t.reviewStockTarget)).toEqual(targets.map(t=>t.id));
 expect(installs.map(t=>[t.qty,t.stockCost])).toEqual([[.06,6],[.06,6]]);
 expect(installs.map(t=>t.stageId)).toEqual(wages.map(t=>t.stageId));
 await page.reload();expect(await read()).toEqual(final);
});

test('decimal remaining metres after numbered installation finish without a second stock deduction',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 Object.assign(fixture.work,{qty:.3,amount:300});
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=()=>page.evaluate(({key,ledgerKey,orderId,workId})=>{
  const raw=window.otStorage.getItem(key),ledger=window.otStorage.getItem(ledgerKey),db=JSON.parse(raw);
  const work=db.journal.find(t=>t.id===workId);
  const report=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {raw,ledger,work,stock:report.rows,issues:report.issues,journal:db.journal,cash:window.otCompanyCash(),
   finance:window.otFinancialSummary(orderId),metres:window.OtOrderFinanceBreakdown.ledgerMetres(db.journal,true).slopes};
 },{key,ledgerKey,orderId:fixture.orderId,workId:fixture.work.id});
 const open=async()=>{
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open="'+fixture.orderId+'"]').click();
 };
 const card=page.locator('#ot-order-card');
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 const enterWage=async()=>{
  await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
  await stage.getByLabel('Тариф этапа').fill('500');
 };
 const quantity=stage.getByLabel('Объём работ за этап');
 const submit=stage.getByRole('button',{name:'Подтвердить и начислить'});
 await open();await openProduction(page,'cut');
 const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
 const item=panel.locator('[data-review-stock-status]');
 page.once('dialog',d=>d.accept());
 await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await item.getByLabel('Работа для монтажа').selectOption(fixture.work.id);
 await item.getByRole('button',{name:'Оформить монтаж',exact:true}).click();
 await quantity.fill('0.1');await enterWage();
 page.once('dialog',d=>d.accept());await submit.click();await expect(stage).toHaveCount(0);
 const partial=await read();
 expect(partial.metres).toBe(.1);expect(partial.finance).toMatchObject({performed:100,salaryAccrued:50});
 expect(partial.journal.filter(t=>t.reviewStockPhase==='install')).toMatchObject([{qty:.06,stockCost:6}]);
 await open();
 await openCardFinance(page);
 await expect(card.locator('#az-app.az-inline')).toBeVisible();
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+fixture.work.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 await expect(quantity).toHaveValue('0.2');
 await expect(quantity).toHaveAttribute('max','0.2');
 await expect(stage.getByRole('checkbox')).toHaveCount(0);
 await enterWage();await quantity.fill('0.20001');
 const messages=[];page.once('dialog',d=>{messages.push(d.message());return d.dismiss();});
 await submit.click();expect(messages).toEqual(['Проверьте объём и тариф']);
 expect(await read()).toEqual(partial);
 await quantity.fill('0.2');await expect(stage).toContainText('Начисление: 100 ₽');
 page.once('dialog',d=>d.accept());await submit.click();await expect(stage).toHaveCount(0);
 const done=await read();
 expect(done.work.done).toBe(true);expect(done.metres).toBe(.3);
 expect(done.finance).toMatchObject({performed:300,salaryAccrued:150});
 expect(done).toMatchObject({issues:[],stock:partial.stock,ledger:partial.ledger,cash:partial.cash});
 expect(done.journal.slice(0,-1).filter(t=>t.id!==fixture.work.id)).toEqual(partial.journal.filter(t=>t.id!==fixture.work.id));
 expect(done.journal.at(-1)).toMatchObject({kind:'salaryPlan',qty:.2,amount:100,paid:false});
 await page.reload();expect(await read()).toEqual(done);
});

for(const action of ['cancel','replace'])test(`plan ${action} after numbered installation preserves posted fact and approved quote`,async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')();
 const order=fixture.db.orders[0],work=fixture.work;
 order.quoteVersionsV1=[{mode:'simple',rows:[['Монтаж откосов','п/м',4,1000]],version:1,total:4000,vat:0}];
 fixture.db.journal.push({id:'revision-advance',orderId:order.id,kind:'payment',name:'Аванс',date:work.date,
  amount:500,done:true,paid:true,account:'Наличные'});
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=()=>page.evaluate(({key,ledgerKey,id})=>{
  const db=JSON.parse(window.otStorage.getItem(key));
  const stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger:window.otStorage.getItem(ledgerKey),stock:stock.rows,stockIssues:stock.issues,
   summary:window.otFinancialSummary(id),cash:window.otCompanyCash(),issues:window.otJournalIntegrity(db),
   planned:window.OtOrderFinanceBreakdown.ledgerMetres(db.journal).slopes,
   actual:window.OtOrderFinanceBreakdown.ledgerMetres(db.journal,true).slopes};
 },{key,ledgerKey,id:order.id});
 const open=async()=>{
  await page.goto('http://127.0.0.1:8080/');await page.locator('[data-orders-open="'+order.id+'"]').click();
 };
 const card=page.locator('#ot-order-card');
 await open();await openProduction(page,'cut');
 const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
 const item=panel.locator('[data-review-stock-status]');
 page.once('dialog',d=>d.accept());await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await item.getByLabel('Работа для монтажа').selectOption(work.id);
 await item.getByRole('button',{name:'Оформить монтаж',exact:true}).click();
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 await stage.getByLabel('Объём работ за этап').fill('1');
 await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
 await stage.getByLabel('Тариф этапа').fill('200');
 page.once('dialog',d=>d.accept());await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
 await expect(stage).toHaveCount(0);
 const mounted=await read();
 expect(mounted).toMatchObject({planned:4,actual:1,issues:[],stockIssues:[],summary:{accrued:4000,performed:1000,received:500,salaryAccrued:200}});
 expect(mounted.db.journal.filter(t=>t.reviewStockPhase==='install')).toMatchObject([{qty:.06,stockCost:6}]);
 await open();await openCardFinance(page);
 const menu=card.locator('#oc-operation-menu');
 const launch=menu.locator('[data-oc-route="order-operation"]');
 await disclose(menu);
 await launch.click();
 const dialog=page.getByRole('dialog',{name:'Операция по заказу'});
 await expect(dialog.getByLabel('Исходная запись')).toHaveValue(work.id);
 await dialog.getByLabel('Оставшиеся работы').selectOption(action);
 if(action==='replace'){
  await dialog.getByLabel('Объём',{exact:true}).fill('2');
  await dialog.getByLabel('Стоимость оставшихся работ, ₽').fill('2400');
 }
 await dialog.getByLabel('Причина').fill('Учебная корректировка остатка');
 await dialog.getByRole('button',{name:'Предпросмотр'}).click();
 const total=action==='cancel'?1000:3400;
 await expect(dialog.getByRole('region',{name:'До → После'})).toContainText('4\u00a0000 ₽ → '+(total===1000?'1\u00a0000':'3\u00a0400')+' ₽');
 expect(await read()).toEqual(mounted);
 await dialog.getByRole('button',{name:'Провести'}).evaluate(button=>{button.click();button.click();});
 await expect(dialog).toHaveCount(0);
 const corrected=await read(),added=corrected.db.journal.slice(mounted.db.journal.length);
 expect(corrected.db.journal.slice(0,mounted.db.journal.length)).toEqual(mounted.db.journal);
 expect(corrected.db.orders).toEqual(mounted.db.orders);
 expect(corrected).toMatchObject({planned:action==='cancel'?1:3,actual:1,issues:[],stockIssues:[],
  stock:mounted.stock,ledger:mounted.ledger,cash:mounted.cash,
  summary:{accrued:total,performed:1000,received:500,receivable:total-500,salaryAccrued:200,currentProfit:mounted.summary.currentProfit}});
 expect(added).toHaveLength(action==='cancel'?1:2);
 expect(added[0]).toMatchObject({kind:'orderAdjustment',workId:work.id,remainingWorkQty:1,amount:0});
 if(action==='replace')expect(added[1]).toMatchObject({kind:'accrual',id:added[0].replacementId,adjustmentId:added[0].id,qty:2,amount:2400,done:false});
 await disclose(menu);
 await launch.click();
 const choices=dialog.getByLabel('Исходная запись').locator('option');
 expect(await choices.evaluateAll(options=>options.map(o=>o.value))).toEqual(action==='cancel'?[]:[added[1].id]);
 await dialog.getByRole('button',{name:'Отмена',exact:true}).click();
 await page.reload();expect(await read()).toEqual(corrected);
});

for(const settle of [false,true,'advance','firstAdvance','closeAdvance'])test(settle==='closeAdvance'?'closing after confirmed recut and crew advance requires both final payments and preserves the journal':settle==='firstAdvance'?'crew advance before the first stage survives reload and reduces the first debt':settle==='advance'?'crew advance reduces the balance of a later stage without rewriting the payment':settle?'partial crew payment across two completed stages preserves fact and stock':'adding the same work after numbered completion uses a separate plan and a separate stage',async({page,browser})=>{
 await page.setViewportSize({width:320,height:820});
 const fixture=require('./fixtures/review-stock-issue.cjs')(),order=fixture.db.orders[0],work=fixture.work;
 if(settle==='closeAdvance')Object.assign(fixture.db.journal[0],{qty:3,amount:1800});
 order.quoteVersionsV1=[{mode:'simple',rows:[[work.name,'п/м',4,1000]],version:1,total:4000,vat:0}];
 fixture.directory.person=['Учебный монтажник'];
 fixture.directory.brigadesV1.push({id:'archived-review-crew',name:'Архивная учебная бригада',archived:true,members:['Другой монтажник']});
 fixture.db.journal.push({id:'extra-advance',orderId:order.id,kind:'payment',name:'Аванс',date:work.date,
  amount:500,done:true,paid:true,account:'Наличные'});
 const key='otkos31_orders_alzex_one_journal_v1',ledgerKey='otRemnantsV1',dirKey='otkos31_tx_directories_v1';
 await page.addInitScript(({key,ledgerKey,dirKey,fixture})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify(fixture.db));localStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
  localStorage.setItem(dirKey,JSON.stringify(fixture.directory));
 },{key,ledgerKey,dirKey,fixture});
 const read=(target=page)=>target.evaluate(({key,ledgerKey,id})=>{
  const db=JSON.parse(window.otStorage.getItem(key));
  const stock=window.otStockReport(db.journal,window.otMaterialCore.read().items);
  return {db,ledger:window.otStorage.getItem(ledgerKey),stock:stock.rows,stockIssues:stock.issues,
   summary:window.otFinancialSummary(id),cash:window.otCompanyCash(),issues:window.otJournalIntegrity(db),
   planned:window.OtOrderFinanceBreakdown.ledgerMetres(db.journal).slopes,
   actual:window.OtOrderFinanceBreakdown.ledgerMetres(db.journal,true).slopes};
 },{key,ledgerKey,id:order.id});
 const url='http://127.0.0.1:8080/',card=page.locator('#ot-order-card');
 const open=async(filter)=>{
  await page.goto(url);
  if(filter){
   const chip=page.locator('#ot-status-chips button[data-value="'+filter+'"]');
   if(!(await chip.isVisible()))await page.locator('#ot-status-summary').click();
   await chip.click();
  }
  await page.locator('[data-orders-open="'+order.id+'"]').click();
 };
 const stage=page.locator('dialog[open]').filter({hasText:'Подтверждение исполнения'});
 const postStage=async(qty,rate)=>{
  await stage.getByLabel('Объём работ за этап').fill(String(qty));
  await stage.getByLabel('Бригада',{exact:true}).selectOption(fixture.directory.brigadesV1[0].id);
  await stage.getByLabel('Тариф этапа').fill(String(rate));
  page.once('dialog',d=>d.accept());await stage.getByRole('button',{name:'Подтвердить и начислить'}).click();
  await expect(stage).toHaveCount(0);
 };
 const modal=page.locator('#az-modal');
 const crew='Бригада: '+fixture.directory.brigadesV1[0].name,az=page.locator('#az-app');
 const earlyAdvance=settle==='firstAdvance'||settle==='closeAdvance';
 const draftPayment=async sum=>{
  if(await page.locator('#az-app.az-on').isVisible())await az.locator('#az-back').click();
  await openCardFinance(page);
  await disclose(card.locator('#oc-operation-menu'));
  await card.locator('[data-oc-route="quick:payment"]').click();
  await modal.locator('#az-kind').selectOption('salaryPay');
  await modal.locator('#az-name').selectOption({label:work.name});
  await modal.locator('#az-amount').fill(String(sum));
  if(earlyAdvance){
   await expect(modal.locator('#az-person option').filter({hasText:crew})).toHaveCount(1);
   await expect(modal.locator('#az-person option').filter({hasText:'Архивная учебная бригада'})).toHaveCount(0);
  }
  await modal.locator('#az-person').selectOption({label:crew});
  const prompts=[];
  const onDialog=d=>{prompts.push(d.message());return d.dismiss();};
  page.on('dialog',onDialog);
  await modal.locator('#az-save').click();
  page.off('dialog',onDialog);
  expect(prompts).toEqual([]);
  await expect(modal).not.toHaveClass(/az-visible/);
  await az.locator('[data-mode=list]').click();
  return (await read()).db.journal.at(-1);
 };
 let advanceBeforeStage;
 if(earlyAdvance){
  await open();const initial=await read();
  const draft=await draftPayment(250.25),draftState=await read();
  expect(draftState.summary).toMatchObject({salaryAccrued:0,salaryPaid:0,salaryOwed:0});
  expect(draftState.cash).toEqual(initial.cash);
  const warnings=[];
  page.once('dialog',d=>{warnings.push(d.message());return d.accept();});
  await az.locator('input[data-check="'+draft.id+'"]').check();
  await expect(az.locator('input[data-check="'+draft.id+'"]')).toBeEnabled();
  expect(warnings).toEqual([expect.stringContaining('учесть сумму как аванс')]);
  advanceBeforeStage=await read();
  expect(advanceBeforeStage.db.journal.at(-1)).toMatchObject({id:draft.id,kind:'salaryPay',paid:true,amount:250.25,
   brigadeAllocation:{unallocated:0,members:[],advance:25025}});
  expect(advanceBeforeStage.summary).toMatchObject({salaryAccrued:0,salaryPaid:250.25,salaryOwed:0,performed:0});
  expect(advanceBeforeStage.cash.balance).toBe(initial.cash.balance-250.25);
  expect(advanceBeforeStage.db.journal.slice(0,-1)).toEqual(initial.db.journal);
  await page.reload();expect(await read()).toEqual(advanceBeforeStage);
 }
 await open();await openProduction(page,'cut');
 if(settle==='closeAdvance'){
  await confirmReviewRecut(page,fixture.stock);
  expect(JSON.parse((await read()).ledger).cuts).toHaveLength(1);
 }
 const panel=page.locator('[data-review-stock-links]');await panel.locator('summary').click();
 const item=panel.locator('[data-review-stock-status]');
 page.once('dialog',d=>d.accept());await item.getByRole('button',{name:'Выдать в заказ',exact:true}).click();
 await item.getByLabel('Работа для монтажа').selectOption(work.id);
 await item.getByRole('button',{name:'Оформить монтаж',exact:true}).click();await postStage(4,200);
 let first=await read();
 let advanced;
 expect(first).toMatchObject({planned:4,actual:4,stockIssues:[],issues:[],summary:{accrued:4000,performed:4000,salaryAccrued:800,received:500}});
 expect(first.db.journal.find(t=>t.id===work.id).done).toBe(true);
 expect(first.db.journal.filter(t=>t.reviewStockPhase==='install')).toMatchObject([{qty:.06,stockCost:6}]);
 if(earlyAdvance){
  expect(first.summary).toMatchObject({salaryAccrued:800,salaryPaid:250.25,salaryOwed:549.75});
  expect(first.cash).toEqual(advanceBeforeStage.cash);
  const previous=advanceBeforeStage.db.journal.at(-1);
  expect(first.db.journal.find(t=>t.id===previous.id)).toEqual(previous);
  expect(first.db.orders).toEqual(advanceBeforeStage.db.orders);
  await page.reload();expect(await read()).toEqual(first);
  if(settle!=='closeAdvance')return;
  await open();
  const status=card.locator('#oc-status');
  const statusMenu=page.locator('dialog.oc-picker[open]').filter({hasText:'Статус ·'});
  const changeStatus=async (target,reason)=>{
   await status.click();
   page.once('dialog',d=>d.accept(reason));
   await statusMenu.getByRole('button',{name:target==='Закрыто'?'Закрыть заказ':target+' · Доступно',exact:true}).click();
   await expect(status).toHaveText(target);
  };
  const closeCheck=async()=>{
   await status.click();
   await expect(statusMenu.getByRole('button',{name:'Закрыть заказ · Заблокировано',exact:true})).toBeDisabled();
   await expect(statusMenu).toContainText('Долг заказчика по проекту: 3\u00a0500 ₽');
  };
  await changeStatus('Исполнено','Работы приняты');
  const accepted=await read();
  expect(accepted.db.journal).toEqual(first.db.journal);
  await closeCheck();
  await expect(statusMenu).toContainText('Не оплачены обязательства: 549,75 ₽');
  await statusMenu.getByRole('button',{name:'Отмена',exact:true}).click();
  expect(await read()).toEqual(accepted);
  const wageRest=await draftPayment(549.75);
  await az.locator('input[data-check="'+wageRest.id+'"]').check();
  await expect(az.locator('input[data-check="'+wageRest.id+'"]')).toBeEnabled();
  const wagesPaid=await read();
  expect(wagesPaid.summary).toMatchObject({salaryAccrued:800,salaryPaid:800,salaryOwed:0,obligations:0,receivable:3500});
  expect(wagesPaid.db.journal.at(-1)).toMatchObject({kind:'salaryPay',paid:true,brigadeAllocation:{unallocated:54975,members:[],advance:0}});
  expect(wagesPaid.db.journal.slice(0,-1)).toEqual(accepted.db.journal);
  expect(wagesPaid.cash.balance).toBe(accepted.cash.balance-549.75);
  await open('Исполнено');await closeCheck();
  await expect(statusMenu).not.toContainText('Не оплачены обязательства');
  await statusMenu.getByRole('button',{name:'Отмена',exact:true}).click();
  await openCardFinance(page);
  await disclose(card.locator('#oc-operation-menu'));
  await card.locator('[data-oc-route="quick:payment"]').click();
  await modal.locator('#az-kind').selectOption('payment');
  await modal.locator('#az-name').selectOption({label:work.name});
  await modal.locator('#az-amount').fill('3500');
  await modal.locator('#az-purpose').selectOption('Окончательный расчёт');
  await modal.locator('#az-save').click();
  await expect(modal).not.toHaveClass(/az-visible/);
  await az.locator('[data-mode=list]').click();
  const customerRest=(await read()).db.journal.at(-1);
  expect(customerRest).toMatchObject({kind:'payment',amount:3500});
  expect((await read()).summary.receivable).toBe(3500);
  await az.locator('input[data-check="'+customerRest.id+'"]').check();
  await expect(az.locator('input[data-check="'+customerRest.id+'"]')).toBeEnabled();
  const paid=await read();
  expect(paid.summary).toMatchObject({performed:4000,received:4000,receivable:0,salaryOwed:0,obligations:0});
  expect(paid.cash.balance).toBe(wagesPaid.cash.balance+3500);
  await open('Исполнено');await changeStatus('Закрыто','Расчёты сверены');
  const closed=await read();
  expect(closed).toMatchObject({ledger:paid.ledger,stock:paid.stock,cash:paid.cash,summary:paid.summary,issues:[],stockIssues:[]});
  expect(closed.db.journal).toEqual(paid.db.journal);
  expect(closed.db.orders[0]).toEqual({...paid.db.orders[0],status:'Закрыто',statusHistory:[
   {from:'В работе',to:'Исполнено',reason:'Работы приняты',date:expect.any(String)},
   {from:'Исполнено',to:'Закрыто',reason:'Расчёты сверены',date:expect.any(String)},
  ]});
  await open('Закрыто');await expect(status).toHaveText('Закрыто');
  expect(await read()).toEqual(closed);
  await page.goto(url);
  await page.locator('#ot-backup-button').click();
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.locator('#ot-export').click()]);
  const raw=readFileSync(await download.path()),payload=JSON.parse(raw);
  await expect(page.locator('#ot-backup-message')).toContainText('карт раскроя — 1');
  expect(payload).toMatchObject({format:'otkos31-backup',version:3,database:{schemaVersion:9}});
  expect(payload.database).toEqual(closed.db);
  expect(payload.cuttingLedger).toEqual(JSON.parse(closed.ledger));
  const [cut]=payload.cuttingLedger.cuts;
  expect(payload.cuttingLedger.confirmed).toEqual([cut.id]);
  expect(payload.cuttingLedger.items.find(p=>p.key===fixture.stock.key)).toMatchObject({number:11,status:'used'});
  expect(cut.result.sheets.flatMap(s=>s.parts)).toHaveLength(9);

  // The target has its own storage. No reload hook can recreate the closed order.
  const target=await browser.newPage({viewport:{width:320,height:820}});
  try{
   await target.goto(url);
   await target.evaluate(({key,ledgerKey,fixture})=>{
    window.otStorage.setItem(key,JSON.stringify(fixture.db));
    window.otStorage.setItem(ledgerKey,JSON.stringify(fixture.ledger));
   },{key,ledgerKey,fixture});
   await target.reload();
   await target.locator('#ot-backup-button').click();
   const snapshot=()=>target.evaluate(()=>[Object.fromEntries(Object.entries(localStorage)),Object.fromEntries(Object.entries(sessionStorage))]);
   const original=await snapshot();
   const upload=buffer=>target.locator('#ot-import-file').setInputFiles({name:'closed.json',mimeType:'application/json',buffer});
   const message=target.locator('#ot-backup-message');
   for(const [damage,reason] of [
    [ledger=>{delete ledger.cuts},'Карты раскроя'],
    [ledger=>{ledger.items.find(p=>p.key===fixture.stock.key).number=null},'номер привязанной'],
    [ledger=>{
     const side=ledger.cuts[0].result.sheets.flatMap(s=>s.parts).find(p=>p.partId.startsWith('review-supp-pooled-sides:'));
     side.partId=fixture.target.partId;side.side=fixture.target.side;
    },'Карта раскроя не совпадает'],
   ]){
    const damaged=structuredClone(payload);
    damage(damaged.cuttingLedger);
    await upload(Buffer.from(JSON.stringify(damaged)));
    await expect(message).toContainText(reason);
    expect(await snapshot()).toEqual(original);
   }
   const [prompt]=await Promise.all([
    target.waitForEvent('dialog').then(async d=>{const text=d.message();await d.dismiss();return text}),
    upload(raw),
   ]);
   expect(prompt).toContain('карт раскроя — 1');
   expect(prompt).toContain('реестр раскроя');
   expect(await snapshot()).toEqual(original);

   // Simulate a non-throwing storage failure at the final write, after the new ledger.
   await target.evaluate(key=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,value){
     if(this===localStorage&&k===key){Storage.prototype.setItem=write;return;}
     return write.call(this,k,value);
    };
   },key);
   target.once('dialog',d=>d.accept());
   await upload(raw);
   await expect(message).toContainText('Не удалось проверить запись');
   expect(await snapshot()).toEqual(original);
   target.once('dialog',d=>d.accept());
   await Promise.all([target.waitForEvent('load',{timeout:7000}),upload(raw)]);
   expect(await read(target)).toEqual(closed);
   expect(await target.evaluate(k=>JSON.parse(window.otStorage.getItem(k)),dirKey)).toEqual(payload.directories);
   const [after]=await snapshot();
   expect(after[key+'-before-import']).toBe(original[0][key]);
   expect(after[ledgerKey+'-before-import']).toBe(original[0][ledgerKey]);
   expect(JSON.parse(after[key+'-previous-good'])).toEqual(closed.db);
   await target.locator('#ot-backup-button').click();
   const stable=await snapshot();
   target.once('dialog',d=>d.accept());
   await upload(raw);
   await expect(message).toContainText('Эта копия уже восстановлена');
   expect(await snapshot()).toEqual(stable);
   await target.goto(url);
   const closedChip=target.locator('#ot-status-chips button[data-value="Закрыто"]');
   if(!await closedChip.isVisible())await target.locator('#ot-status-summary').click();
   await closedChip.click();
   await target.locator('[data-orders-open="'+order.id+'"]').click();
   await expect(target.locator('#oc-status')).toHaveText('Закрыто');
   await openProduction(target,'cut');
   const maps=target.locator('dialog[data-source-cut][open]');
   await maps.getByText('Подтверждённые карты раскроя · 1',{exact:true}).click();
   await expect(maps.locator('[data-cut-map]:not([data-source-cut-map]) [data-cutting-mark]')).toHaveCount(9);
   await disclose(maps.locator('[data-review-stock-links]'));
   await expect(maps.locator('[data-review-stock-status="installed"]')).toContainText('№11');
   await expect(maps.getByRole('button',{name:'Выдать в заказ',exact:true})).toHaveCount(0);
   expect(await read(target)).toEqual(closed);
  }finally{await target.close()}
  return;
 }
 if(settle==='advance'){
  await open();
  const advance=await draftPayment(950.25),warnings=[];
  page.once('dialog',d=>{warnings.push(d.message());return d.accept();});
  await az.locator('input[data-check="'+advance.id+'"]').check();
  await expect(az.locator('input[data-check="'+advance.id+'"]')).toBeEnabled();
  expect(warnings).toEqual([expect.stringContaining('учесть сумму как аванс')]);
  const paid=await read();
  advanced=paid.db.journal.at(-1);
  expect(advanced).toMatchObject({id:advance.id,paid:true,brigadeAllocation:{unallocated:80000,members:[],advance:15025}});
  expect(paid.summary).toMatchObject({salaryAccrued:800,salaryPaid:950.25,salaryOwed:0});
  expect(paid.cash.balance).toBe(first.cash.balance-950.25);
  expect(paid.db.journal.slice(0,-1)).toEqual(first.db.journal);
  first=paid;
 }
 await open();await openCardFinance(page);
 await disclose(card.locator('#oc-operation-menu'));
 await card.locator('[data-oc-route="quick:payment"]').click();
 await modal.locator('#az-kind').selectOption('accrual');
 await modal.locator('#az-name').selectOption({label:work.name});
 if(!await modal.locator('#az-qty').isVisible())await modal.locator('#az-toggle-quantity').click();
 await modal.locator('#az-qty').fill('2');await modal.locator('#az-price').fill('1200');
 await modal.locator('#az-unit').selectOption('п/м');
 await modal.locator('#az-finance-centre').selectOption('slopes');
 await modal.locator('#az-person').selectOption({label:'Учебный монтажник'});
 await modal.locator('#az-wage-rate').fill('150');
 await modal.locator('#az-save').evaluate(button=>{button.click();button.click();});
 await expect(modal).not.toHaveClass(/az-visible/);
 const planned=await read(),added=planned.db.journal.slice(first.db.journal.length);
 expect(planned.db.journal.slice(0,first.db.journal.length)).toEqual(first.db.journal);
 expect(planned.db.orders).toEqual(first.db.orders);
 expect(added).toHaveLength(2);
 const [extra,wagePlan]=added;
 expect(extra).toMatchObject({kind:'accrual',name:work.name,orderId:order.id,qty:2,unit:'п/м',amount:2400,done:false});
 expect(extra.id).not.toBe(work.id);
 expect(wagePlan).toMatchObject({kind:'salaryPlan',workId:extra.id,qty:2,amount:300,done:false,stageWageBudgetV1:true});
 expect(planned).toMatchObject({planned:6,actual:4,stock:first.stock,ledger:first.ledger,cash:first.cash,
  summary:{accrued:6400,performed:4000,salaryAccrued:800,received:500,receivable:5900,currentProfit:first.summary.currentProfit}});
 await page.locator('#az-app [data-mode=list]').click();
 await page.locator('#az-content .az-grow[data-edit="'+extra.id+'"]').click();
 await page.locator('#az-status-toggle').click();
 await page.locator('#az-status-menu [data-status="confirmed"]').click();
 await expect(stage.getByRole('checkbox')).toHaveCount(0);await postStage(2,150);
 const final=await read();
 expect(final.db.journal.slice(0,first.db.journal.length)).toEqual(first.db.journal);
 expect(final.db.orders).toEqual(first.db.orders);
 expect(final.db.journal.find(t=>t.id===extra.id)).toMatchObject({done:true});
 expect(final.db.journal.at(-1)).toMatchObject({kind:'salaryPlan',workId:extra.id,amount:300,done:true,paid:false});
 expect(final).toMatchObject({planned:6,actual:6,issues:[],stockIssues:[],stock:first.stock,ledger:first.ledger,cash:first.cash,
  summary:{accrued:6400,performed:6400,salaryAccrued:1100,received:500}});
 await page.reload();expect(await read()).toEqual(final);
 if(!settle)return;
 if(settle==='advance'){
  expect(planned.summary).toMatchObject({salaryAccrued:800,salaryPaid:950.25,salaryOwed:0});
  expect(final.summary).toMatchObject({salaryAccrued:1100,salaryPaid:950.25,salaryOwed:149.75});
  expect(final.db.journal.find(t=>t.id===advanced.id)).toEqual(advanced);
  const rest=await draftPayment(149.75),warnings=[];
  const onDialog=d=>{warnings.push(d.message());return d.dismiss();};
  page.on('dialog',onDialog);
  await az.locator('input[data-check="'+rest.id+'"]').check();
  await expect(az.locator('input[data-check="'+rest.id+'"]')).toBeEnabled();
  page.off('dialog',onDialog);
  expect(warnings).toEqual([]);
  const settled=await read();
  expect(settled.summary).toMatchObject({salaryAccrued:1100,salaryPaid:1100,salaryOwed:0,currentProfit:final.summary.currentProfit});
  expect(settled.db.journal.at(-1)).toMatchObject({kind:'salaryPay',paid:true,brigadeAllocation:{unallocated:14975,members:[],advance:0}});
  expect(settled.db.journal.slice(0,-1)).toEqual(final.db.journal);
  expect(settled.db.orders).toEqual(final.db.orders);
  expect(settled).toMatchObject({ledger:final.ledger,stock:final.stock,issues:[],stockIssues:[]});
  expect(settled.cash.balance).toBe(final.cash.balance-149.75);
  await page.reload();expect(await read()).toEqual(settled);return;
 }
 expect(final.summary).toMatchObject({salaryPaid:0,salaryOwed:1100});
 const draft=await draftPayment(450.25),draftState=await read();
 expect(draft).toMatchObject({kind:'salaryPay',person:crew,amount:450.25,paid:false});
 expect(draftState.summary).toMatchObject({salaryAccrued:1100,salaryPaid:0,salaryOwed:1100});
 expect(draftState.cash).toEqual(final.cash);
 const box=az.locator('input[data-check="'+draft.id+'"]');
 await box.check();
 await expect(box).toBeEnabled();
 const paid=await read(),posted=paid.db.journal.find(t=>t.id===draft.id);
 expect(posted).toMatchObject({paid:true,brigadeAllocation:{unallocated:45025,members:[],advance:0}});
 expect(paid.summary).toMatchObject({salaryAccrued:1100,salaryPaid:450.25,salaryOwed:649.75,
  currentProfit:final.summary.currentProfit,performed:6400,received:500,receivable:5900});
 expect(paid.cash).toMatchObject({balance:final.cash.balance-450.25,expenses:final.cash.expenses+450.25});
 expect(paid.db.journal.slice(0,final.db.journal.length)).toEqual(final.db.journal);
 expect(paid).toMatchObject({planned:6,actual:6,stock:final.stock,ledger:final.ledger,stockIssues:[],issues:[]});
 expect(paid.db.orders).toEqual(final.db.orders);
 const tooMuch=await draftPayment(649.76),beforeDecline=await read();
 const warnings=[];
 page.once('dialog',d=>{warnings.push(d.message());return d.dismiss();});
 const over=az.locator('input[data-check="'+tooMuch.id+'"]');
 await over.click();await expect(over).not.toBeChecked();
 expect(warnings).toEqual([expect.stringContaining('Выплата превышает остаток долга')]);
 expect(await read()).toEqual(beforeDecline);
 await page.reload();expect(await read()).toEqual(beforeDecline);
});

test('client PDF optionally prints versioned dimensions and sketches for both quote forms',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const key='otkos31_orders_alzex_one_journal_v1',id='client-quote-geometry';
 const sales=[['Монтаж откосов','п.м.',4,500],['Панель по КП','шт.',2,350]];
 const assignments=sales.map(([name,unit],i)=>({name,unit,role:i?'slopes':'slopes:metres'}));
 const order={id,name:'Учебный заказ с эскизами',parent:null,status:'В работе',
  windowTypes:[{id:'client-window',name:'Учебное окно А',count:2,mode:'simple',geometry:'rectangle',
   width:1280,height:1460,depth:220,parts:[{side:'Левая',length:1460,depth:220},{side:'Правая',length:1460,depth:220},{side:'Верхняя',length:1280,depth:220}]}],
  importedSillsV1:[{label:'Учебный подоконник',material:'Учебное изделие',length:1530,depth:310,count:2}],
  quoteDraftsV1:{mode:'extended',extended:sales,vat:0,fee:16,customerFormV1:assignments},
  importedCostsV1:[['Внутренняя закупочная строка','шт.',2,791]],
  quoteVersionsV1:[{project:'Учебный заказ с эскизами',version:1,mode:'extended',rows:sales,total:2700,vat:0,fee:16,customerFormV1:assignments}]};
 await page.addInitScript(({key,order})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal:[]}));
  window.geometryPDF={lines:[],sketches:0};
  const proto=CanvasRenderingContext2D.prototype, draw=proto.fillText, stroke=proto.stroke;
  proto.fillText=function(text,...args){window.geometryPDF.lines.push(String(text));return draw.call(this,text,...args);};
  proto.stroke=function(...args){window.geometryPDF.sketches++;return stroke.apply(this,args);};
 },{key,order});
 const card=page.locator('#ot-order-card'),planning=page.locator('dialog[data-order-planning][open]');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const open=async()=>{await page.goto('http://127.0.0.1:8080/');await page.locator('[data-orders-open="'+id+'"]').click();};
 const docs=async()=>{await card.getByRole('tab',{name:'Обзор',exact:true}).click();await card.locator('[data-oc-section=docs] [data-oc-route=docs]').click();};
 const render=async()=>{
  await page.evaluate(()=>window.geometryPDF={lines:[],sketches:0});
  await planning.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
  await expect(planning.getByAltText('Страница документа')).toBeVisible();
  return await page.evaluate(()=>({text:window.geometryPDF.lines.join('\n'),sketches:window.geometryPDF.sketches}));
 };
 await open();await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 await (await quoteEditorButton(page)).click();
 await planning.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await planning.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 await expect(planning).toContainText('КП №2 зафиксировано');
 const frozen=(await read()).orders[0].calcPacketsV1.at(-1);
 expect(frozen.spec.rows[0]).toMatchObject({name:'Учебное окно А',width:1280,height:1460});
 await planning.getByRole('button',{name:'Закрыть',exact:true}).click();
 await card.getByRole('tab',{name:'Обзор',exact:true}).click();
 await card.getByRole('button',{name:'Добавить окно',exact:true}).click();
 const measurement=page.getByRole('dialog',{name:'Окна и размеры'});
 await measurement.getByLabel('Высота, мм',{exact:true}).fill('1777');
 await measurement.getByLabel('Ширина, мм',{exact:true}).fill('1155');
 await measurement.getByLabel('Глубина откоса, мм').fill('205');
 await measurement.getByLabel('Одинаковых окон, шт.').fill('1');
 await measurement.getByRole('button',{name:'Сохранить замеры',exact:true}).click();
 await expect(measurement).toHaveCount(0);
 await open();await docs();
 const opt=planning.getByRole('checkbox',{name:'Размеры и эскизы в PDF'});
 const version=planning.getByLabel('Версия КП для PDF');
 const form=planning.getByRole('combobox',{name:'Форма из продажной сметы'});
 const before=await read();
 expect(before.orders[0].calcPacketsV1.at(-1)).toEqual(frozen);
 expect(before.orders[0].windowTypes).toContainEqual(expect.objectContaining({geometry:expect.objectContaining({width:1155,height:1777})}));
 await expect(opt).not.toBeChecked();
 for(const kind of ['simple','extended']){
  await version.selectOption('2');await form.selectOption(kind);
  const clean=await render();
  expect(clean).toMatchObject({sketches:0});
  expect(clean.text).toContain('Итого: 2700.00 ₽');
  expect(clean.text).not.toMatch(/размеры и эскизы|Учебное окно А/);
  await opt.check();
  const withGeometry=await render();
  expect(withGeometry.text).toContain('Итого: 2700.00 ₽');
  expect(withGeometry.text).toContain('Приложение · размеры и эскизы');
  expect(withGeometry.text).toContain('Учебное окно А · 2 шт.');
  expect(withGeometry.text).toContain('1280 × 1460 мм (ширина × высота)');
  expect(withGeometry.text).toContain('1530 × 310 мм (длина × глубина)');
  expect(withGeometry.text).not.toMatch(/1155 × 1777|Внутренняя закупочная строка|себестоимость|комиссия|прибыль/i);
  expect(withGeometry.sketches).toBe(2);
  if(kind==='simple')expect(withGeometry.text).toContain('Откосы под ключ');
  else expect(withGeometry.text).toContain('Панель по КП');
  await opt.uncheck();
  expect(await render()).toEqual(clean);
 }
 await opt.check();await version.selectOption('1');
 const legacy=await render();
 expect(legacy.sketches).toBe(0);
 expect(legacy.text).not.toContain('Приложение · размеры и эскизы');
 await expect(planning).toContainText('Для выбранной версии КП нет размеров и эскизов');
 await version.selectOption('draft');
 const draft=await render();
 expect(draft.text).toContain('1155 × 1777 мм (ширина × высота)');
 expect(draft.sketches).toBe(3);
 const pending=page.waitForEvent('download');
 await planning.getByRole('button',{name:'Скачать PDF',exact:true}).click();
 expect(readFileSync(await (await pending).path()).subarray(0,5).toString()).toBe('%PDF-');
 expect(await read()).toEqual(before);
});

test('manual customer conditions are frozen per quote version without operational writes',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 const key='otkos31_orders_alzex_one_journal_v1',id='client-quote-payment';
 const rows=[['Монтаж откосов','п.м.',4,500],['Панель по КП','шт.',2,350]];
 const roles=rows.map(([name,unit],i)=>({name,unit,role:i?'slopes':'slopes:metres'}));
 const order={id,name:'Учебный заказ с условиями оплаты',parent:null,status:'В работе',
  quoteDraftsV1:{mode:'extended',extended:rows,vat:0,fee:16,customerFormV1:roles},
  quoteVersionsV1:[{project:'Учебный заказ с условиями оплаты',version:1,mode:'extended',rows,total:2700,vat:0,fee:16,customerFormV1:roles}],
  importedCostsV1:[['Внутренняя закупочная строка','шт.',1,791]]};
 const journal=[{id:'quote-prior',kind:'payment',orderId:id,amount:500,done:true,paid:true,date:'2026-01-02',account:'Наличные'}];
 await page.addInitScript(({key,order,journal})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:1,devProjectsV1:true,orders:[order],journal}));
  window.paymentPdf=[];window.paymentCopied='';
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.paymentCopied=text;}}});
  const proto=CanvasRenderingContext2D.prototype, draw=proto.fillText;
  proto.fillText=function(text,...args){window.paymentPdf.push(String(text));return draw.call(this,text,...args);};
 },{key,order,journal});
 const card=page.locator('#ot-order-card'),planning=page.locator('dialog[data-order-planning][open]');
 const read=()=>page.evaluate(()=>{
  const db=window.otDatabaseSnapshot();
  return {db,cash:window.otCompanyCash(),stock:window.otStockReport(db.journal,window.otMaterialCore.read().items).rows};
 });
 const open=async()=>{await page.goto('http://127.0.0.1:8080/');await page.locator('[data-orders-open="'+id+'"]').click();};
 const edit=async()=>{
  await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
  await (await quoteEditorButton(page)).click();
 };
 const docs=async()=>{
  await card.getByRole('tab',{name:'Обзор',exact:true}).click();
  await card.locator('[data-oc-section=docs] [data-oc-route=docs]').click();
 };
 const original='Аванс после согласования заявки.\nОстаток после приёмки.';
 const revision='Оплата после подписания акта.';
 const originalTime='Монтаж в течение 10 рабочих дней.';
 const changedTime='Монтаж в согласованную дату.';
 const originalWarranty='Условия гарантии по договору.';
 const changedWarranty='Обслуживание по согласованному приложению.';
 await open();const initial=await read();await edit();
 const term=planning.getByLabel('Условия оплаты для клиента',{exact:true});
 const timing=planning.getByLabel('Сроки выполнения для клиента',{exact:true});
 const warranty=planning.getByLabel('Гарантийные условия для клиента',{exact:true});
 await term.fill(original);
 await timing.fill(originalTime);
 await warranty.fill(originalWarranty);
 await planning.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 let state=await read();
 expect(state.db.orders[0].quoteDraftsV1.customerPaymentTermsV1).toBe(original);
 expect(state.db.orders[0].quoteDraftsV1).toMatchObject({customerWorkTimelineV1:originalTime,customerWarrantyTermsV1:originalWarranty});
 expect(state.db.orders[0].quoteVersionsV1).toEqual(order.quoteVersionsV1);
 await planning.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await expect(planning).toContainText('Условия оплаты в новой версии');
 await expect(planning).toContainText('Сроки выполнения в новой версии');
 await expect(planning).toContainText('Гарантийные условия в новой версии');
 await timing.fill(changedTime);
 await planning.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 await expect(planning).toContainText('Данные изменились. Повторите сравнение.');
 expect((await read()).db.orders[0].quoteVersionsV1).toEqual(order.quoteVersionsV1);
 await timing.fill(originalTime);
 await planning.getByRole('button',{name:'Зафиксировать версию КП',exact:true}).click();
 await planning.getByRole('button',{name:'Подтвердить новую версию КП',exact:true}).click();
 await expect(planning).toContainText('КП №2 зафиксировано');
 const approved=await read();
 expect(approved.db.orders[0].quoteVersionsV1[1]).toMatchObject({total:2700,customerPaymentTermsV1:original,
  customerWorkTimelineV1:originalTime,customerWarrantyTermsV1:originalWarranty});
 await term.fill(revision);
 await timing.fill(changedTime);
 await warranty.fill(changedWarranty);
 await planning.getByRole('button',{name:'Сохранить черновик',exact:true}).click();
 await open();await docs();
 const before=await read();
 const version=planning.getByLabel('Версия КП для PDF');
 const form=planning.getByRole('combobox',{name:'Форма из продажной сметы'});
 const render=async()=>{
  await page.evaluate(()=>window.paymentPdf=[]);
  await planning.getByRole('button',{name:'Открыть предпросмотр',exact:true}).click();
  await expect(planning.getByAltText('Страница документа')).toBeVisible();
  await planning.getByRole('button',{name:'Копировать клиентское КП',exact:true}).click();
  return page.evaluate(()=>[window.paymentPdf.join('\n'),window.paymentCopied]);
 };
 for(const [v,expected,expectedTime,expectedWarranty] of [
  ['1','','',''],['2',original,originalTime,originalWarranty],['draft',revision,changedTime,changedWarranty],
 ]){
  await version.selectOption(v);
  for(const kind of ['simple','extended']){
   await form.selectOption(kind);
   const [pdf,text]=await render();
   expect(pdf).toContain('Итого: 2700.00 ₽');
   expect(text).toMatch(/Итого: 2\s700,00 ₽/);
   for(const body of [pdf,text]){
    if(expected)expect(body).toContain('Условия оплаты:\n'+expected);
    else expect(body).not.toContain('Условия оплаты:');
    if(expectedTime)expect(body).toContain('Сроки выполнения:\n'+expectedTime);
    else expect(body).not.toContain('Сроки выполнения:');
    if(expectedWarranty)expect(body).toContain('Гарантийные условия:\n'+expectedWarranty);
    else expect(body).not.toContain('Гарантийные условия:');
    expect(body).not.toContain(v==='2'?revision:original);
    expect(body).not.toContain(v==='2'?changedTime:originalTime);
    expect(body).not.toContain(v==='2'?changedWarranty:originalWarranty);
    expect(body).not.toMatch(/Внутренняя закупочная строка|себестоимость|комиссия|прибыль/i);
   }
  }
 }
 state=await read();
 expect(state).toEqual(before);
 expect(state).toMatchObject({cash:initial.cash,stock:initial.stock,db:{journal:initial.db.journal}});
 expect(state.db.orders[0].quoteVersionsV1).toEqual(approved.db.orders[0].quoteVersionsV1);
});
