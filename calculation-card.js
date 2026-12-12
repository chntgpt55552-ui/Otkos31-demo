// The card edits a private working copy. Only an explicit save reaches the app.
window.otCalculationCard=function(host,{order,offer,spec,sills,sourceFor,variantFor,save,reset,packet}){
 const model=window.OtOrderPlanning;
 const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node;
 };
 const num=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3});
 const rub=n=>Number.isFinite(n)?n.toLocaleString('ru-RU',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})+' ₽':'—';
 const pct=n=>Number.isFinite(n)?num(Math.round(n*100)/100)+' %':'—';
 const metric=(parent,label)=>{
  const line=el(parent,'div',null,'cc-pair');
  el(line,'span',label);
  return el(line,'strong','—');
 };
 const route=(parent,text,key)=>{
  const b=el(parent,'button',text,'cc-link');b.type='button';b.dataset.ocRoute=key;
 };
 const work=structuredClone(order);
 if(!work.quoteDraftsV1&&offer?.rows?.length&&['simple','extended'].includes(offer.mode)){
  work.quoteDraftsV1={mode:offer.mode,vat:offer.vat,fee:offer.fee,simple:[],extended:[],[offer.mode]:structuredClone(offer.rows)};
 }
 const draft=work.quoteDraftsV1;
 const editable=!order.archived&&!['Закрыто','Закрыт','Отказ','Отказан','Отказанные'].includes(order.status);
 const sale=draft?.[draft.mode];
 const hasDraft=Array.isArray(sale)&&sale.length>0;
 const imported=Array.isArray(work.importedCostsV1);
 const version=offer?'КП №'+offer.version:'Без версии КП';
 const button=(p,label,fn)=>{
  const b=el(p,'button',label);b.type='button';b.onclick=fn;return b;
 };
 const hub=el(host,'div',null,'vc-hub');
 const head=el(hub,'div',null,'vc-title');
 el(head,'b',order.name||'Заказ');
 el(head,'small',hasDraft?'Черновик':offer?version:'Без КП');
 const top=el(host,'div',null,'cc-head');
 el(top,'h3','Финансовая сводка');
 const stats=el(top,'div',null,'vc-stats');
 const [amount,planned,earn,margin]=['Стоимость заказа','Плановая себестоимость','Прибыль до налогов','Маржинальность'].map((name,i)=>{
  const cell=el(stats,'div');el(cell,'small',name);
  const value=el(cell,'b');value.dataset.cc=['revenue','planned','profit','margin'][i];return value;
 });
 const bar=el(top,'div',null,'cc-bar');
 const legend=el(top,'div',null,'vc-legend');
 const comparison=el(top,'div',null,'cc-note');
 const wages=el(host,'div',null,'vc-wages');
 const nav=el(host,'div',null,'vc-nav');
 const sections=[];
 const iconRow=(h,name,icon)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icon);svg.append(path);h.append(svg);
  const label=el(h,'span',name);
  return el(label,'small');
 };
 const section=(name,icon,rank)=>{
  const d=el(hub,'details',null,'cc-block');d.style.order=rank;
  const h=el(d,'summary'),value=iconRow(h,name,icon);
  const body=el(d,'div',null,'cc-content');
  const item={body,value,d};sections.push(item);return item;
 };
 const link=(name,icon,rank,fn)=>{
  const b=button(hub,'',fn);b.style.order=rank;b.className='vc-jump';
  return iconRow(b,name,icon);
 };
 const folder='M3 5h7l3 3h8v12H3z M3 11h18';
 const wallet='M3 6h16v14H3z M3 6l13-3v3 M21 11h-7v5h7z';
 const measure=section('Замеры','M3 16L16 3l5 5L8 21z M7 12l3 3m0-6 2 2m1-5 3 3',1);
 const quote=section('КП','M5 3h10l4 4v14H5z M14 3v6h5M9 13h6m-6 4h4',7);
 const materials=section('Реестр материалов','M3 8l9-5 9 5-9 5z M3 8v9l9 5 9-5V8m-9 5v9',4);
 const labour=section('Зарплата монтажников','M4 13a8 8 0 0 1 16 0M2 14h20v3H2z M10 9V3h4v6M7 20h10',9);
 const costs=section('Себестоимость','M5 2h14v20H5z M8 6h8v3H8z M9 13h.1m3 0h.1m3 0h.1M9 17h.1m3 0h.1m3 0h.1',6);
 const analysis=section('Аналитика','M3 3v18h18M7 17v-5m5 5V6m5 11V9',10);
 const docs=section('Документы',folder,11);
 const cut=link('Совместный раскрой','M9 8a3 3 0 1 0-6 0 3 3 0 1 0 6 0M9 17a3 3 0 1 0-6 0 3 3 0 1 0 6 0M8 10l13 9M8 15l13-10',2);
 cut.parentElement.parentElement.dataset.ocRoute='cut';
 cut.textContent=spec?.parts.length?'Открыть раскрой · '+spec.parts.length+' поз.':'Нужны замеры';
 function focusDoc(i){
  docs.d.open=true;
  const target=docs.body.querySelector('[data-packet="'+i+'"]')||docs.body;
  target.scrollIntoView({block:'center'});target.focus({preventScroll:true});
 }
 const lam=link('Задание на ламинацию','M2 9l10-6 10 6-10 5z M3 14l9 5 9-5 M4 19l8 4 8-4',3,()=>focusDoc(3));
 const purchase=link('Закупки','M2 4h3l3 12h11l3-9H6 M11 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M20 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',5,()=>focusDoc(2));
 const alz=link('Финансы и Alzex',wallet,8,()=>{select('Alzex');document.getElementById('oc-tab-calculation').click();});
 alz.textContent='План · журнал для переноса';
 const ledger=el(host,'div',null,'vc-ledger');ledger.hidden=true;
 const switches=['КП','Затраты','Аналитика','Alzex'].map(k=>button(nav,k,()=>select(k)));
 const lock=el(hub,'label',null,'vc-lock');
 const allow=el(lock,'input');allow.type='checkbox';lock.append('Разрешить корректировку затрат');
 el(quote.body,'h3','Поступления от заказчика');
 el(quote.body,'small','Коммерческие объёмы и цены не меняют замеры.');
 el(materials.body,'h3','Материалы');el(labour.body,'h3','Зарплата монтажников');
 el(costs.body,'h3','Транспорт и комиссии');
 const restore=button(quote.body,'Восстановить КП',()=>{
  for(const f of fields)if(f.kind==='quote')f.input.value=f.input.defaultValue;
  refresh();
 });
 restore.hidden=!hasDraft||!editable;
 const copy=(p,label,get)=>{
  const status=el(p,'small');status.setAttribute('role','status');
  const b=button(p,label,async()=>{
   try{await navigator.clipboard.writeText(get());status.textContent='Скопировано';}
   catch{status.textContent='Не удалось скопировать. Выделите текст вручную.';}
  });b.className='cc-link';return b;
 };
 let active='КП',calc=false,flags=[],quoteText='';
 function select(key){
  active=key;host.dataset.view=key;
  for(const b of switches)b.setAttribute('aria-pressed',String(b.textContent===key));
  if(!calc)return;
  const visible={'КП':[quote],'Затраты':[labour,materials,costs],'Аналитика':[analysis],Alzex:[]}[key];
  for(const s of sections){s.d.hidden=!visible.includes(s);s.d.open=!s.d.hidden;}
  hub.hidden=key==='Alzex';ledger.hidden=!hub.hidden;
  lock.hidden=key!=='Затраты'||!editable;
  gate();
 }
 function gate(){
  for(const f of fields)if(f.kind!=='quote')f.input.readOnly=calc&&!allow.checked;
  const b=materials.body.querySelector('[data-edit-list]');
  const dirty=fields.some(f=>f.input.value!==f.input.defaultValue);
  if(b)b.disabled=(calc&&!allow.checked)||dirty;
  for(const link of host.querySelectorAll('[data-oc-route]'))link.disabled=dirty||(calc&&!allow.checked&&link.dataset.ocRoute==='plan');
 }
 allow.onchange=gate;
 host.changePane=(tab,key)=>{
  if(key)active=key;
  if(tab==='calculation'){
   if(!calc)flags=sections.map(s=>s.d.open);
   calc=true;host.classList.add('vc-calc');select(active);
  }else if(calc){
   calc=false;host.classList.remove('vc-calc');allow.checked=false;
   for(const [i,s] of sections.entries()){s.d.hidden=false;s.d.open=flags[i];}
   ledger.hidden=true;hub.hidden=false;gate();
  }
 };
 const metres=spec?model.measurementVolume(spec):null;
 const sillLength=sills?.reduce((n,s)=>n+s.length*s.count/1000,0);
 const measured=metres&&sills?metres.metres+sillLength:null;
 measure.value.textContent=metres?'Окон — '+metres.openings+' · '+num(metres.metres)+' п.м. откосов':'Проверьте замеры';
 for(const w of spec?.rows||[])metric(measure.body,w.name||'Окно').textContent=w.width+' × '+w.height+' мм · '+w.count+' шт.';
 for(const s of sills||[])metric(measure.body,s.label||'Подоконник').textContent=s.length+' × '+s.depth+' мм · '+s.count+' шт.';
 route(measure.body,'Размеры окон','windows');route(measure.body,'Размеры подоконников','sills');route(measure.body,'Открыть раскрой','cut');
 const fields=[],lineSums=[];
 const totals=[metric(costs.body,'Производственные затраты'),earn,margin];totals[0].dataset.cc='cost';
 function position(parent,row,kind,index,canWrite,locked){
  const [name,unit,qty,price]=row;
  const item=el(parent,'div',null,'cc-item');
  const sum=metric(item,name);item.dataset.kind=kind;
  lineSums.push({sum,row});
  if(!canWrite){el(item,'small',num(qty)+' '+unit+' × '+rub(price));return;}
  const grid=el(item,'div',null,'cc-fields');
  for(const [col,label] of [[2,'Кол-во, '+unit],[3,kind==='labour'?'Ставка, ₽':'Цена, ₽']]){
   const wrap=el(grid,'label',label);
   const input=el(wrap,'input');
   input.inputMode='decimal';input.value=String(row[col]).replace('.',',');
   input.dataset.ccField=kind+'-'+index+'-'+col;
   if(locked&&col===2){input.readOnly=true;wrap.append('Из замера или сметы');continue;}
   fields.push({input,row,col,name,kind});
  }
 }
 if(offer)metric(quote.body,version+' · сохранено').textContent=rub(offer.total);
 if(hasDraft)el(quote.body,'small',draft.mode==='extended'?'Расширенное КП · черновик':'Простое КП · черновик');
 (hasDraft?sale:offer?.rows||[]).forEach((r,i)=>position(quote.body,r,'quote',i,editable&&hasDraft));
 if(hasDraft||offer)copy(quote.body,'Копировать КП',()=>{if(!quoteText)throw Error();return quoteText;});
 quote.body.append(restore);
 const calcCopy=copy(analysis.body,'Копировать полный расчёт',()=>{
  if(!quoteText||!report.textContent)throw Error();
  return quoteText+'\n\n'+report.innerText;
 });
 route(quote.body,'Версии и редактор КП','kp');
 let source=null,sourceError='';
 try{source=sourceFor(work);}catch(error){sourceError=error.message;}
 const variant=source&&!imported?variantFor(work):null;
 const groups=model.calculationCostGroups(source).groups;
 const panels={materials,labour,extras:costs,unassigned:costs};
 for(const group of groups){
  const panel=panels[group.id];
  if(group.rows.length&&panel===costs)el(panel.body,'small',group.label);
  for(const r of group.rows){
   const raw=imported?work.importedCostsV1[r.id]:null;
   const normal=variant?.costs[r.id];
   const locked=normal?.qtyLocked||(raw&&model.importedMetreWork(raw,order.importedMaterialRowsV1));
   const row=[r.name,r.unit,r.qty,r.price];
   position(panel.body,row,group.id,r.id,editable&&!!(raw||normal?.costKey),locked);
   for(const f of fields)if(f.row===row){f.target=raw;f.key=normal?.costKey;}
  }
 }
 route(materials.body,'Смета и закупочные цены','plan');
 route(labour.body,'План работ и ставки','plan');
 const breakdown=['Материалы','Оплата труда','Прочие расходы','Без категории','Себестоимость','Комиссия','НДС','Плановая прибыль'].map(l=>metric(costs.body,l));
 const indicators=['Объём КП, п.м.','По замерам с подоконниками, п.м.','Цена за п.м. КП','Затраты на п.м. замера','Маржа','Прибыль по сохранённому КП','Разница по прибыли'].map(l=>metric(analysis.body,l));
 const saved=offer&&source?model.savedQuoteFinance(order,offer,source.total):null;
 docs.value.textContent=offer?version+' · '+rub(offer.total):'Выбор документов';
 el(docs.body,'p','Несохранённые правки в документы не попадают.');
 route(docs.body,'Выбрать документы и PDF','docs');
 const report=el(analysis.body,'div',null,'cc-report');
 const fullCost=metric(costs.body,'С учётом комиссий');
 const prior=window.OtCalcPacket.previous(order,hasDraft?offer:order.quoteVersionsV1?.at(-2));
 let physical=spec;
 try{physical=packet.measure();}catch{}
 const laminated=physical?.parts.filter(a=>a.finish==='laminated').length;
 lam.textContent=!offer?'Сначала зафиксируйте КП':laminated?'Позиции откосов · '+laminated+' · PDF':'Проверить состав · PDF';
 purchase.textContent=!offer?'Сначала зафиксируйте КП':source?'Потребность и остатки · PDF':'Проверьте смету';
 const packetBody=el(docs.body,'div');
 window.OtCalcPacket.mount(packetBody,order,packet);
 function summary(q,r,by,source){
  const money=n=>Number.isFinite(n)?n.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽':'—';
  const f=r.result;
  planned.textContent=rub(r.full);
  for(const n of [earn,margin])n.className=f?.profit<0?'cc-red':'';
  const lines=[['Зарплата',source?by('labour')??0:null,'#db810a'],['Материалы',source?by('materials')??0:null,'#72859c'],
   ...r.rows('extras').map(a=>[a.name,a.amount/100,'#b499ff']),
   ...(by('unassigned')?[['Без категории',by('unassigned'),'#c4b099']]:[]),
   ...r.fees.map(([label,n],i)=>[label,n,i?'#da2574':'#67a4fc']),
   ...(f?.vat?[['НДС в цене',f.vat,'#d7bd54']]:[]),['Прибыль',f?.profit,f?.profit<0?'#ed6060':'#16a756']];
  const base=lines.reduce((s,[,v])=>s+Math.max(0,v||0),0);
  for(const [name,n,color] of lines){
   if(base&&n>0&&f?.profit!=null){
    const part=el(bar,'i');part.style.background=color;part.style.width=n/base*100+'%';part.title=name+' · '+money(n);
   }
   const row=el(legend,'div');el(row,'i').style.background=color;
   el(row,'span',name);el(row,'span',money(n));
  }
  if(f?.vat)el(legend,'small','НДС в цене вычтен отдельно от себестоимости.');
  if(f?.profit<0)el(legend,'small','Убыток. Полоса показывает состав расходов.');
  const wageRows=r.rows('labour');
  if(wageRows.length){
   const table=el(wages,'table');table.createCaption().textContent='Зарплата монтажников';
   for(const [i,cols] of [['Работы','Объём','Ставка','Сумма'],...wageRows.map(a=>[a.name,num(a.qty)+' '+a.unit,rub(a.price),rub(a.amount/100)]),['Итого','','',rub(by('labour'))]].entries()){
    const tr=table.insertRow();for(const v of cols)el(tr,i?'td':'th',v);
   }
  }
  if(!q){el(ledger,'p','Заполните КП');return;}
  quoteText=[order.name,...q.rows.map(a=>a[0]+' · '+num(a[2])+' '+a[1]+' × '+rub(a[3])+' = '+money(window.OtOrderShared.lineCents(a[2],a[3])/100)),'Итого '+money(q.total),q.vat?'В том числе НДС '+money(f.vat):'Без НДС'].join('\n');
  el(ledger,'h3','Alzex Finance — журнал');
  el(ledger,'small','План для ручного переноса. Комиссии уже вычтены из доходов.');
  const journal=el(ledger,'div');
  el(journal,'h4','Доходы за вычетом комиссий');
  const net=window.OtCalcPacket.netRows(q,f);
  for(const [name,sum] of net)metric(journal,name).textContent='+'+sum;
  metric(journal,'Всего доходы').textContent=money((Math.round(q.total*100)-Math.round(f.fee*100))/100);
  el(journal,'h4','Расходы');
  for(const a of source?.rows||[])metric(journal,a.name).textContent='−'+money(a.amount/100);
  if(f.vat)metric(journal,'НДС в цене').textContent=money(f.vat);
  metric(journal,'Всего расходы без НДС').textContent=money(f.cost);
  metric(journal,'Прибыль до налогов').textContent=money(f.profit);
  if(source)copy(ledger,'Копировать журнал Alzex',()=>journal.innerText);
 }
 const actions=el(host,'div',null,'cc-actions');
 const note=el(actions,'div',null,'cc-note');note.setAttribute('role','status');
 const buttons=el(actions,'div',null,'cc-controls');
 const cancel=el(buttons,'button','Отменить правки');
 const apply=el(buttons,'button','Сохранить изменения');
 for(const b of [cancel,apply])b.type='button';
 cancel.onclick=reset;
 let changes=null;
 function refresh(){
  changes=null;apply.disabled=true;
  const changed=fields.filter(f=>f.input.value!==f.input.defaultValue);
  actions.hidden=!changed.length&&!sourceError;
  let error=sourceError;
  if(variant)work.normCostOverridesV1=structuredClone(order.normCostOverridesV1??{});
  for(const {input,row,target,col,name,key} of fields){
   const str=input.value.trim().replace(',','.');
   const v=/^(?:\d+\.?\d*|\.\d+)$/.test(str)?Number(str):NaN;
   const valid=Number.isFinite(v)&&v>=0&&(col!==2||v>0||!!key)&&Number.isSafeInteger(Math.round(v*1000));
   input.setAttribute('aria-invalid',String(!valid));
   if(!valid)error=error||'Проверьте '+(col===2?'количество':'цену')+' — '+name;
   row[col]=v;
   if(target)target[col]=v;
   if(key&&input.value!==input.defaultValue){
    const overrides=work.normCostOverridesV1;
    const field=col===2?'qty':'price';
    if(key.startsWith('added:'))overrides.added.find(r=>r.id===key.slice(6))[field]=v;
    else{
     overrides.changes??={};
     overrides.changes[key]={...overrides.changes[key],[field]:v};
    }
   }
  }
  for(const n of [amount,...totals,...indicators,...breakdown,quote.value,analysis.value,materials.value,labour.value,costs.value])n.textContent='—';
  for(const p of [bar,legend,wages,ledger])p.replaceChildren();
  planned.textContent='—';quoteText='';
  comparison.textContent='';
  report.replaceChildren();fullCost.textContent='—';calcCopy.disabled=true;
  for(const b of host.querySelectorAll('[data-edit-list],[data-packet]'))b.disabled=!!changed.length;
  gate();
  try{
   for(const {sum,row} of lineSums){
    try{sum.textContent=rub(window.OtOrderShared.lineCents(row[2],row[3])/100);}catch{sum.textContent='—';}
   }
   if(error)throw Error(error);
   const q=hasDraft?model.draftQuote(work):offer;
   const current=imported||changed.some(f=>f.key)?sourceFor(work):source;
   const buckets=model.calculationCostGroups(current).groups;
   const by=id=>{const c=buckets.find(g=>g.id===id).total;return c==null?null:c/100;};
   const cost=current?current.total/100:null;
   const result=q?model.savedQuoteFinance(work,q,current?.total??null):null;
   const income=q?.total,profit=result?.profit;
   const details=window.OtCalcPacket.live(report,{q,source:current,spec:physical,sills,facts:packet.facts,prior,planOrder:work,example:order.id==='calc-ui-r04'&&order.testFixtureR04V1===true});
   fullCost.textContent=rub(details.full);
   const linear=q?.rows?.filter(r=>/^(м|пм|мп|погм|погонныйметр)$/.test(r[1].toLowerCase().replace(/[\s./-]/g,''))).reduce((n,r)=>n+r[2],0);
   amount.textContent=income==null?'КП не заполнено':rub(income);
   [rub(cost),rub(profit),pct(result?.margin)].forEach((v,i)=>totals[i].textContent=v);
   totals[1].className=profit<0?'cc-red':'';
   summary(q,details,by,current);calcCopy.disabled=!q;
   quote.value.textContent=q?rub(income)+(linear?' · '+num(linear)+' п.м.':''):'Заполнить КП';
   materials.value.textContent=by('materials')==null?'Добавить материалы':rub(by('materials'));labour.value.textContent=by('labour')==null?'Указать ставки':rub(by('labour'));
   costs.value.textContent=cost==null?'Нужна смета':rub(cost)+' · без комиссий';
   analysis.value.textContent=result?.margin==null?'Нужны КП и смета':'Маржа '+pct(result.margin);
   [by('materials'),by('labour'),by('extras'),by('unassigned'),cost,result?.fee,result?.vat,profit].forEach((v,i)=>breakdown[i].textContent=rub(v));
   const delta=saved?.profit!=null&&profit!=null?Math.round((profit-saved.profit)*100)/100:null;
   [linear?num(linear):'—',measured?num(measured):'—',linear?rub(income/linear):'—',measured&&cost!=null?rub(cost/measured):'—',pct(result?.margin),rub(saved?.profit),rub(delta)].forEach((v,i)=>indicators[i].textContent=v);
   if(offer&&hasDraft)comparison.textContent=version+' · '+rub(offer.total)+'  /  Разница '+rub(Math.round((income-offer.total)*100)/100);
   changes={};
   if(changed.some(f=>f.kind==='quote'))changes.quoteDraftsV1=work.quoteDraftsV1;
   if(changed.some(f=>f.target))changes.importedCostsV1=work.importedCostsV1;
   if(changed.some(f=>f.key))changes.normCostOverridesV1=work.normCostOverridesV1;
   note.textContent='КП '+rub(income)+' · затраты '+rub(cost)+' · прибыль '+rub(profit)+
    (changes.importedCostsV1||changes.normCostOverridesV1?' · было затрат '+rub(source.total/100):'')+
    '. Сохраняются только черновик и план.';
   apply.disabled=!changed.length;
  }catch(e){note.textContent=e.message;actions.hidden=false;comparison.textContent='Расчёт неполный · '+e.message;}
 }
 if(editable){
  for(const [section,kind,label] of [[quote,'quote','Редактировать КП'],[materials,'materials','Редактировать материалы']]){
   const b=el(section.body,'button',label,'cc-link');b.type='button';b.dataset.editList=kind;section.body.append(b);
   b.onclick=()=>window.otCalculationEditor({order,kind,variant,draft,source,sourceFor,save,packet});
  }
 }
 for(const f of fields){f.input.defaultValue=f.input.value;f.input.addEventListener('input',refresh);}
 apply.onclick=()=>{
  refresh();if(!changes||apply.disabled)return;
  try{save(changes);}catch(error){note.textContent=error.message;}
 };
 refresh();
};
