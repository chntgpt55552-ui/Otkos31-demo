// The card edits a private working copy. Only an explicit save reaches the app.
window.otCalculationCard=function otCalculationCard(host,{order,offer,spec,sills,sourceFor,variantFor,save,reset,packet,onDirty,onSummary,favoriteCosts,integratedMeasurements=false}){
 const model=window.OtOrderPlanning;
 const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node;
 };
 const num=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3});
 const saleNum=n=>model.quoteDecimal(n,true);
 const kopecks=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
 const money=n=>Number.isFinite(n)?kopecks.format(n)+' ₽':'—';
 const rub=n=>Number.isInteger(n)?saleNum(n)+' ₽':money(n);
 const pct=n=>Number.isFinite(n)?num(Math.round(n*100)/100)+' %':'—';
 const metric=(parent,label)=>{
  const line=el(parent,'div',null,'cc-pair');
  el(line,'span',label);
  return el(line,'strong','—');
 };
 const route=(parent,text,key)=>{
  const b=el(parent,'button',text,'cc-link');b.type='button';b.dataset.ocRoute=key;return b;
 };
 const work=structuredClone(order);
 if(!work.quoteDraftsV1&&offer)work.quoteDraftsV1=model.quoteDraftFromVersion(offer);
 const draft=work.quoteDraftsV1;
 const originalMode=draft?.mode;
 let quoteTools=null,calculator=null;
 let addedSales=false;
 const quoteSettingsChanged=()=>addedSales||draft?.mode!==originalMode||quoteTools?.dirty();
 const editable=otCalculationCard.editable(order);
 const sale=draft?.[draft.mode];
 const hasDraft=Array.isArray(sale)&&sale.length>0;
 const ownDraft=!!order.quoteDraftsV1&&hasDraft;
 const imported=Array.isArray(work.importedCostsV1);
 const version=offer?'КП №'+offer.version:'Без версии КП';
 const button=(p,label,fn)=>{
  const b=el(p,'button',label);b.type='button';b.onclick=fn;return b;
 };
 // The same DOM owns the draft for the lifetime of the card. Opening or
 // collapsing a section never copies its inputs into a second editor.
 host.classList.add('vc-calc');
 const fullReview=order.fullReviewV1;
 const incompleteCost=fullReview?.summary?.stockCostCents===null;
 const top=el(host,'section',null,'cc-head');
 top.setAttribute('aria-label','Сводка расчёта');
 const context=el(top,'div',null,'cc-context');
 const basis=el(context,'small',null,'cc-basis');
 basis.dataset.calcBasis='';
 const versions=integratedMeasurements&&(offer||order.pricingScenarioV1)?button(context,offer?version:'Подбор цены',()=>{
  const history=host.querySelector('[data-oc-quote-history]');
  if(history){select('КП');history.open=true;reveal(history.querySelector('summary'));}
 }):null;
 if(versions)versions.setAttribute('aria-label',offer?'Сравнить с '+version:'Сохранённая цена');
 const stats=el(top,'div',null,'vc-stats');
 const [earn,margin]=['Прибыль до налога','Маржинальность'].map((name,i)=>{
  const cell=el(stats,'div');el(cell,'small',name);
  const value=el(cell,'b');value.dataset.cc=i?'margin':'profit';return value;
 });
 const perUnit=el(top,'div',null,'vc-stats cc-unit-values');
 const rates=['За оплачиваемый п.м.','За окно в КП'].map((name,i)=>{
  const cell=el(perUnit,'div');el(cell,'small',name);
  const value=el(cell,'strong','—');value.dataset.cc=i?'perWindow':'perMetre';return value;
 });
 const bar=el(top,'div',null,'cc-bar');
 bar.setAttribute('role','img');
 // Shortcuts point to the existing rows, including their unsaved values and locks.
 const shortcuts=el(top,'div',null,'cc-breakdown');
 const subtotals={};
 function reveal(node){
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'center'});
 }
 for(const [id,title] of [['materials','Материалы'],['labour','Зарплата']]){
  const shortcut=button(shortcuts,'',()=>{
   select('Затраты');
   for(const [name,panel] of Object.entries(panels))panel.d.open=name===id;
   reveal(panels[id].heading);
  });
  shortcut.dataset.calcJump=id;
  el(shortcut,'small',title);
  if(id==='materials')shortcut.title='Материалы и закупки';
  subtotals[id]=el(shortcut,'strong','—');
 }
 if(incompleteCost)el(top,'p','Известные плановые затраты не включают складскую деталь без цены. Прибыль и маржа предварительные.','cc-note');
 const warning=el(top,'div',null,'cc-note');
 const hub=el(host,'div',null,'vc-hub');
 const mainSections=new Map();
 function section(parent,id,name,icon){
  const main=parent===hub;
  const d=el(parent,'details',null,id==='costs'?'cc-cost-stack':'cc-block');
  if(main){
   d.dataset.calcSection=id;
   mainSections.set(name,d);
   d.addEventListener('toggle',()=>{
    if(!host.contains(d))return;
    if(d.open)select(name);
    else if(host.dataset.view===name)delete host.dataset.view;
   });
  }else d.dataset.costGroup=id;
  const heading=el(d,'summary');
  if(icon){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icon);svg.append(path);heading.append(svg);
  }
  const label=el(heading,'span',name);
  const body=el(d,'div',null,id==='costs'?'cc-cost-body':'cc-content');
  return {d,heading,body,label};
 }
 function select(key){
  const active=mainSections.get(key);
  if(!active)return;
  host.dataset.view=key;
  for(const d of mainSections.values())if(d.open!==(d===active))d.open=d===active;
 }
 const quote=section(hub,'quote','КП','M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4');
 const currentSource=quote.label;currentSource.className='cc-current-source';
 const quoteVolume=el(quote.body,'small',null,'cc-quote-volume');
 const amount=el(quote.heading,'b');amount.dataset.cc='revenue';
 const costs=section(hub,'costs','Затраты','M4 3h16v18H4z M8 7h8 M8 12h1m3 0h1m3 0h.1 M8 16h1m3 0h1m3 0h.1');
 costs.label.textContent='Себестоимость';
 costs.d.dataset.calcCosts='';
 costs.heading.className='oc-cost-disclosure';
 const costBasis=el(costs.label,'small','С комиссиями');
 const planned=el(costs.heading,'b');planned.dataset.cc='planned';
 if(favoriteCosts)costs.heading.addEventListener('contextmenu',favoriteCosts);
 const lock=el(costs.body,'label',null,'vc-lock');lock.hidden=!editable;
 const allow=el(lock,'input');allow.type='checkbox';lock.append('Разрешить корректировку затрат');
 const panels={};
 for(const [id,title] of [['labour','Зарплата'],['materials','Материалы и сэндвич'],['transport','Транспорт'],['extras','Прочие расходы'],['unassigned','Без категории']]){
  const panel=panels[id]=section(costs.body,id,title);
  panel.value=el(panel.heading,'b','—');
 }
 const {materials}=panels;
 // Remain in the current project and use the same navigation stack as the card.
 const openEditor=(parent,label,action)=>{
  const b=el(parent,'button',label,'cc-link');b.type='button';b.dataset.consoleOpen=action;return b;
 };
 const costTotal=metric(costs.body,'Без комиссий');costTotal.dataset.cc='cost';
 const deductions=el(costs.body,'div',null,'cc-deductions');
 const measure=section(hub,'measure','Замеры','M3 16L16 3l5 5L8 21z M7 12l3 3m0-6 2 2m1-5 3 3');
 measure.label.textContent='Замеры и раскрой';
 measure.value=el(measure.label,'small');
 let priceHint,priceLaunch;
 if(integratedMeasurements){
  hub.append(measure.d,costs.d);
  if(editable){
   const price=priceLaunch=openEditor(hub,'','pricing');
   price.className='cc-price-launch';
   el(price,'span','Цена и маржа','cc-price-caption');
   el(price,'span','Расширенный подбор цены','r06-advanced-price');
   priceHint=el(price,'small','Сравнить варианты');
   priceHint.style.overflowWrap='anywhere';
  }else{
   priceLaunch=el(hub,'div',null,'cc-price-launch');
   el(priceLaunch,'span','Подбор цены недоступен для закрытого заказа');
  }
  hub.append(quote.d);
 }
 const analysis=section(hub,'analysis','Аналитика','M3 3v18h18M7 17v-5m5 5V6m5 11V9');
 const legend=el(analysis.body,'div',null,'vc-legend');
 const comparison=el(analysis.body,'div',null,'cc-note');
 const docs=section(hub,'docs','Документы','M3 5h7l3 3h8v12H3z M3 11h18');
 if(offer)el(docs.heading,'small',version);
 let sourceStatus=null;
 if(fullReview?.summary?.lines){
  const source=section(hub,'source','Исходный полный расчёт');
  source.d.classList.add('cc-source');
  sourceStatus=el(source.body,'small');
  for(const line of fullReview.summary.lines)el(source.body,'p',line);
  for(const warning of fullReview.warnings||[])el(source.body,'small',warning);
 }
 let quoteText='';
 const copy=(p,label,get)=>{
  const status=el(p,'small');status.setAttribute('role','status');
  const b=button(p,label,async()=>{
   let text;
   try{text=get();}catch(e){status.textContent=e.message||'Проверьте расчёт.';return;}
   try{await navigator.clipboard.writeText(text);status.textContent='Скопировано';}
   catch{
    status.textContent='Скопируйте выделенный текст.';
    const field=el(status,'textarea');field.readOnly=true;field.value=text;
    field.setAttribute('aria-label','Текст для копирования');field.select();
   }
  });b.className='cc-link';return b;
 };
 function gate(){
  for(const f of fields)if(f.kind!=='quote')f.input.readOnly=!allow.checked;
  const b=materials.body.querySelector('[data-edit-list]');
  const dirty=quoteSettingsChanged()||calculator?.pricing.dirty()||fields.some(f=>f.resetNorm||f.input.value!==f.input.defaultValue);
  if(b)b.disabled=!allow.checked||dirty;
  for(const link of host.querySelectorAll('button[data-oc-route],button[data-console-open],button[data-r05-procure],button[data-stock-link]'))link.disabled=dirty;
  onDirty?.(dirty);
 }
 allow.onchange=gate;
 host.changePane=(tab,key)=>{
  if(tab!=='calculation')allow.checked=false;
  else if(key)select(key);
  gate();
 };
 // The focused console opens the same editable draft directly. A user can lock
 // it again. The full breakdown retains its original opt-in and explicit Save.
 host.r04Show=(view,previous)=>{
  if(host.dataset.dirty==='true')return;
  for(const block of host.querySelectorAll('.r04-one-trip')){
   const price=block.querySelector('.cc-fields label:last-child input');
   price.setAttribute('aria-label',view==='costs'?'Сумма, ₽ · '+block.querySelector('.cc-pair span').textContent:price.dataset.unitLabel);
  }
  if(editable&&(view!==previous||!host.dataset.r04View)){
   if(['materials','costs'].includes(view))allow.checked=true;
   else if(['materials','costs'].includes(previous))allow.checked=false;
   host.dataset.r04View=view;
   gate();
  }
 };
 // All four compact calculator sections share the same sale inputs. КП shows every
 // group in its original order, with a separate on-demand document preview.
 let saleSummary=null,salePreview=null,saleTable=null,saleEmpty=null,pendingRows=null;
 if(integratedMeasurements){
  const summary=el(hub,'section',null,'cc-sale-summary');
  summary.hidden=true;summary.setAttribute('aria-label','Итоги коммерческого предложения');
  const label=el(summary,'small','КП');
  label.className='r06-form-name';
  el(summary,'small',offer?'Сравнить с '+version:'Состав КП','r06-compare');
  const total=el(summary,'strong','—','cc-sale-total');total.dataset.saleMetric='total';
  const columns=el(summary,'div',null,'cc-sale-columns');
  const cell=(title,key)=>{
   const node=el(columns,'div');const caption=el(node,'small',title);
   const value=el(node,'strong','—');value.dataset.saleMetric=key;
   return {node,caption,value};
  };
  const materials=cell('Материалы и доставка','materials'),labour=cell('Монтаж','labour');
  const other=cell('Прочие позиции','other');
  const approved=cell(offer?'Утверждённое '+version:'Утверждённое КП','approved'),delta=cell('Разница с КП','delta');
  approved.node.hidden=delta.node.hidden=!offer;other.node.hidden=true;
  const nav=el(hub,'div',null,'cc-calculator-tabs');
  nav.hidden=true;nav.setAttribute('role','group');nav.setAttribute('aria-label','Разделы калькулятора');
  hub.prepend(summary,nav);
  const tabs=new Map(), partValues=new Map();
  function show(part,toggle=false){
   if(!tabs.has(part)||toggle&&host.dataset.calculatorPart===part)part='';
   host.dataset.calculatorPart=part;
   for(const [key,b] of tabs){
    b.setAttribute('aria-pressed',String(key===part));
    b.setAttribute('aria-expanded',String(key===part));
   }
   for(const d of mainSections.values())d.hidden=d!==quote.d||!part||part==='pricing';
   if(part&&part!=='pricing')select('КП');
   if(priceLaunch)priceLaunch.hidden=part!=='pricing';
   hub.dataset.r06Part=part;
   if(part==='quote')renderSaleRows();
   const compact=!!host.closest?.('.r06');
   saleEmpty.hidden=!['labour','materials'].includes(part)||calculator?.hasGroup(part)||
    (!compact&&saleItems.some(r=>part==='labour'?r.group==='labour':r.group!=='labour'));
   saleEmpty.replaceChildren();
   if(!saleEmpty.hidden){
    saleEmpty.textContent=part==='labour'?'Нет работ в плане.':'Нет материалов в плане.';
    if(editable&&compact){
     openEditor(saleEmpty,'Ввести замеры','addWindow').disabled=host.dataset.dirty==='true';
    }
   }
  }
  for(const [id,title] of [['materials','Материалы'],['labour','Монтаж'],['quote','КП'],['pricing','Подбор цены']]){
   if(id==='pricing'&&!priceLaunch)continue;
   const b=button(nav,'',()=>{
    show(id,true);
    if(id==='quote'&&host.closest?.('.r06')&&host.dataset.calculatorPart===id)
     b.scrollIntoView({block:'start'});
   });
   b.dataset.r06Section=id;b.setAttribute('aria-label',title);b.setAttribute('aria-expanded','false');
   el(b,'span',title);partValues.set(id,el(b,'strong','—'));tabs.set(id,b);
  }
  host.calculatorShow=active=>{
   nav.hidden=summary.hidden=!active;
   if(!active&&priceLaunch)priceLaunch.hidden=false;
   if(active){
    show(host.dataset.calculatorPart??'');
   }
  };
  // Read only. Retain the same cost source (including unassigned costs) and
  // the pricing engine's fee, tax and rounding. Missing inputs stay unknown.
  const costs=el(hub,'div',null,'r06-budget');
  const sales=el(hub,'div',null,'r06-budget r06-budget-sales');
  const line=(parent,key,title,total=false)=>{
   const row=el(parent,'div',null,total?'r06-total':'');
   row.dataset.budget=key;
   el(row,'span',title);
   const amount=el(row,'strong');
   return (value,visible=value!=null,tone='')=>{
    row.hidden=!visible;
    amount.className=tone;
    amount.textContent=typeof value==='string'?value:rub(value);
   };
  };
  const delivery=line(costs,'transport','Транспорт и доставка');
  const extras=line(costs,'extras','Прочие затраты');
  const unassigned=line(costs,'unassigned','Без категории');
  const cost=line(costs,'cost','Себестоимость',true);
  const fees=line(sales,'fee','Комиссия');
  const vat=line(sales,'vat','НДС в цене');
  const profit=line(sales,'profit','Плановая прибыль',true);
  const difference=el(sales,'small');
  difference.dataset.draftDelta='';
  const updateBudget=p=>{
   delivery(p.transport);extras(p.extras);unassigned(p.unassigned);
   cost(p.incomplete?'Уточните затраты':p.cost,true);
   const complete=!p.incomplete&&p.hasQuote&&p.profit!=null;
   fees(p.fee,complete&&p.fee!=null);vat(p.vat,complete&&!!p.vat);
   profit(p.profit,complete,p.profit<0?'r06-negative':'r06-positive');
   sales.hidden=!complete&&!p.comparison;
   difference.hidden=!p.comparison;
   difference.textContent=p.comparison||'';
  };
  saleSummary={summary,label,total,materials,labour,other,approved,delta,partValues,updateBudget};
  saleEmpty=el(quote.body,'p',null,'cc-sale-empty');saleEmpty.hidden=true;
 }
 const saleItems=[];
 const metres=spec?model.measurementVolume(spec):null;
 const sillLength=sills?.reduce((n,s)=>n+s.length*s.count/1000,0);
 const measured=metres&&sills?metres.metres+sillLength:null;
 measure.value.textContent=metres?.openings?'Окон — '+metres.openings+' · '+num(metres.metres)+' п.м. откосов':
  !metres?'Проверьте замеры':sillLength?'Подоконники · '+num(sillLength)+' п.м.':'Нет замеров';
 if(spec?.rows.some(row=>row.measurementKind==='parts')){
  const known=spec.rows.filter(row=>row.measurementKind!=='parts').reduce((n,row)=>n+row.count,0);
  measure.value.textContent='Проёмов с количеством — '+num(known)+' · остальные позиции — детали · '+num(metres.metres)+' п.м.';
 }
 // The integrated card lists these groups in its expandable measurement table.
 // Sill rows and actions are separate from that table.
 if(!integratedMeasurements)for(const w of spec?.rows||[]){
  metric(measure.body,w.name||'Окно').textContent=otCalculationCard.describeWindow(w)+' · '+w.count+' шт.';
 }
 for(const s of sills||[])metric(measure.body,s.label||'Подоконник').textContent=s.length+' × '+s.depth+' мм · '+s.count+' шт.';
 route(measure.body,'Замеры и эскизы','windows');
 if(integratedMeasurements&&editable)openEditor(measure.body,'Добавить проём','addWindow');
 route(measure.body,'Размеры подоконников','sills');route(measure.body,'Открыть раскрой','cut');
 if(integratedMeasurements&&editable)openEditor(measure.body,'Вернуться к цене и марже','measurePrice');
 const fields=[],lineSums=[];
 const totals=[costTotal,earn,margin];
 function position(parent,row,kind,index,canWrite,locked){
  const [name,unit,qty,price]=row;
  const item=el(parent,'div',null,'cc-item');
  const sum=metric(item,name);item.dataset.kind=kind;
  lineSums.push({sum,row});
  if(kind==='quote'&&saleSummary){
   const group=otCalculationCard.commercialGroup(row,draft?.categories?.[draft.mode]?.[index],draft?.mode??offer?.mode);
   item.dataset.ccSaleGroup=group;
   const compact=el(item,'details',null,'r06-sale-disclosure');
   const head=el(compact,'summary',null,'r05-heading');
   head.setAttribute('aria-label',name+' · продажа');
   const saleName=el(head,'span',null,'r06-name');
   el(saleName,'span','КП: ','r06-quote-prefix');saleName.append(name);
   const qtyValue=el(head,'span',null,'r06-qty');
   const priceValue=el(head,'span',null,'r06-price-unit');
   const sumValue=el(head,'strong',null,'r06-amount');
   saleItems.push({row,group,item,index,compact,qtyValue,priceValue,sumValue});
   if(group==='other')el(item,'small','Без категории / прочее','cc-sale-kind');
  }
  if(!canWrite&&price==null){el(item,'small',num(qty)+' '+unit+' · нет цены');return;}
  if(!canWrite){el(item,'small',(kind==='quote'?saleNum(qty):num(qty))+' '+unit+' × '+(kind==='quote'?saleNum(price)+' ₽':rub(price)));return;}
  const grid=el(item,'div',null,'cc-fields');
  // A single transport service has the same amount and unit price. Keep
  // both original inputs for multi-trip estimates and explicit itemisation.
  const singleTrip=kind==='transport'&&qty===1;
  if(singleTrip&&!locked){
   const expand=el(item,'button','Указать количество','r04-trip-toggle');
   expand.type='button';expand.setAttribute('aria-expanded','false');
   expand.onclick=()=>{
    item.classList.remove('r04-one-trip');expand.hidden=true;
    expand.setAttribute('aria-expanded','true');
    grid.lastElementChild.querySelector('input').setAttribute('aria-label',priceName+' · '+name);
    grid.querySelector('input').focus();
   };
  }
  if(singleTrip)item.classList.add('r04-one-trip');
  const linearUnit=/^(?:м|пм|мп|погм|погонныйметр)$/iu.test(unit.replace(/[.\s/-]/g,''));
  const qtyName=(kind==='labour'&&linearUnit?'Метраж':'Количество')+', '+unit;
  const priceName=kind==='quote'?'Продажная цена, ₽':(kind==='labour'?'Зарплата':'Цена')+', ₽/'+unit;
  for(const [col,label] of [[2,qtyName],[3,priceName]]){
   const wrap=el(grid,'label',label);
   if(singleTrip&&col===3){
    el(wrap,'span','Сумма, ₽','r04-trip-price');
    wrap.firstChild.remove();
    el(wrap,'span',label,'r04-unit-price');
   }
   const input=el(wrap,'input');
   input.inputMode='decimal';input.value=Number.isFinite(row[col])?model.quoteDecimal(row[col]):String(row[col]).replace('.',',');
   input.dataset.ccField=kind+'-'+index+'-'+col;
   input.setAttribute('aria-label',(kind==='labour'&&col===3?'Ставка, ₽/'+unit:label)+' · '+name);
   if(singleTrip&&col===3)input.dataset.unitLabel=input.getAttribute('aria-label');
   if(locked&&col===2){input.readOnly=true;wrap.className='cc-derived';input.title='Из замера или сметы';continue;}
   fields.push({input,row,col,name,kind});
  }
 }
 const sets=new Map();
 (hasDraft?sale:offer?.rows||[]).forEach((r,i)=>position(quote.body,r,'quote',i,editable&&hasDraft));
 if(saleSummary){
  salePreview=el(quote.body,'details',null,'cc-sale-preview');
  el(salePreview,'summary','Предпросмотр КП');
  saleTable=el(salePreview,'table',null,'cc-sale-table');
  saleTable.setAttribute('aria-label','Позиции коммерческого предложения');
  const heading=el(el(saleTable,'thead'),'tr');
  for(const title of ['Позиция','Количество','Цена, ₽','Сумма, ₽'])el(heading,'th',title).setAttribute('scope','col');
  saleTable=el(saleTable,'tbody');
  salePreview.addEventListener('toggle',renderSaleRows);
 }
 if(hasDraft)sets.set(originalMode,[...saleItems]);
 // Reuse the same input nodes when returning to another form. Only newly
 // added rows need listeners. Changing the view never posts a transaction.
 function switchMode(mode,addition){
  if(!editable||!['simple','extended'].includes(mode))return;
  if(fields.some(f=>f.kind==='quote'&&f.input.getAttribute('aria-invalid')==='true')){
   delete note.dataset.quoteOnly;note.textContent='Исправьте количество или цену перед сменой формы КП.';return;
  }
  if(hasDraft&&draft[draft.mode]?.length){
   try{model.quote(draft[draft.mode],{mode:draft.mode,vat:draft.vat});}
   catch(e){delete note.dataset.quoteOnly;note.textContent=e.message;return;}
  }
  if(!hasDraft||(!draft[mode]?.length&&!addition)){
   if(hasDraft&&host.closest?.('.r06')&&quoteTools){
    quoteTools.addPosition(mode);return;
   }
   const open=openEditor(quote.body,'',mode);
   open.hidden=true;open.click();open.remove();
   return;
  }
  if(mode===draft.mode&&!addition)return;
  if(addition){
   if(mode==='extended'&&(draft.customerFormV1||draft.pausedCustomerFormV1))
    throw Error('Связанные позиции меняются в составе КП.');
   const lines=draft[mode]??=[];
   const count=lines.length;
   if(count+addition.rows.length>300)throw Error('В КП допускается до 300 позиций.');
   if(addition.copy&&count)throw Error('В выбранном КП уже есть позиции.');
   const tags=draft.categories?.[mode];
   if(tags&&(!Array.isArray(tags)||tags.length!==count))throw Error('Проверьте категории в составе КП.');
   if(tags||addition.categories){
    draft.categories??={};
    const categories=draft.categories[mode]??=Array(count).fill('other');
    categories.push(...(addition.categories??addition.rows.map(()=>'other')));
   }
   lines.push(...structuredClone(addition.rows));
   draft[mode]=lines;
   if(!addition.blank)addedSales=true;
  }
  calculator?.clear();
  for(const entry of saleItems)entry.item.remove();
  saleItems.length=0;draft.mode=mode;
  saleItems.push(...(sets.get(mode)??[]));
  const from=fields.length;
  for(let i=saleItems.length;i<draft[mode].length;i++)position(quote.body,draft[mode][i],'quote',i,editable);
  sets.set(mode,[...saleItems]);
  for(const f of fields.slice(from)){
   f.input.defaultValue=f.input.value;f.input.addEventListener('input',()=>{f.resetNorm=false;refresh();});
  }
  for(const {item} of saleItems)quote.body.insertBefore(item,quoteTools?.terms??salePreview);
  calculator?.build();refresh();
  return addition?.copy||addition?.blank?quote.body.querySelector('.r05-quote-mode'):saleItems.at(-1)?.item;
 }
 const restore=button(quote.body,'Восстановить КП',()=>{
  quoteTools?.reset();
  for(const f of fields)if(f.kind==='quote')f.input.value=f.input.defaultValue;
  refresh();
  if(hasDraft&&draft.mode!==originalMode)switchMode(originalMode);
 });
 restore.className='cc-link cc-restore-quote';
 const quoteActions=el(quote.body,'details',null,'cc-options');
 quoteActions.dataset.quoteActions='';
 el(quoteActions,'summary','Действия с КП');
 const editQuote=route(quoteActions,'Состав, условия и версии КП','kp');
 if(editable)editQuote.dataset.editList='quote';
 const quoteCopy=hasDraft||offer?copy(quoteActions,'Копировать КП',()=>{if(!quoteText)throw Error();return quoteText;}):null;
 const calcCopy=copy(analysis.body,'Копировать полный расчёт',()=>{
  if(!quoteText||!report.textContent)throw Error();
  return quoteText+'\n\n'+report.innerText;
 });
 // A working copy can be exported before saving. Keep the approved quote intact.
 const directQuote=el(quote.body,'div',null,'r04-quote-total');
 const vatLine=el(directQuote,'small'),gross=el(directQuote,'strong');
 let exportQuote=null;
 const excel=copy(directQuote,'Копировать в Excel',()=>window.OtCalcPacket.excel(order,exportQuote,order.name,currentSource.textContent));
 excel.dataset.r04Excel='';
 const openCommission=editable?openEditor(costs.body,'Редактировать комиссии','commission'):null;
 if(openCommission)openCommission.className+=' r04-commission';
 const costEnd=el(costs.body,'strong',null,'r04-cost-total');
 let source=null,sourceError='';
 try{source=sourceFor(work);}catch(error){sourceError=error.message;}
 const variant=source&&!imported?variantFor(work):null;
 // Delivery is a display subgroup of extras. Keep the original row ID,
 // calculation bucket and norm key when saving and building documents.
 function displayGroups(current){
  const grouped=model.calculationCostGroups(current).groups;
  const rows=Object.fromEntries(grouped.map(g=>[g.id,g.rows]));
  const isTransport=r=>r.category==='transport'||/^(?:транспорт|доставка|логистика)(?=$|[\s,.:;(/-])/iu.test(String(r.name??'').trim());
  rows.transport=rows.extras.filter(isTransport);
  rows.extras=rows.extras.filter(r=>!isTransport(r));
  return rows;
 }
 const groups=displayGroups(source);
 const unpriced=source?.missingMaterials??[];
 const materialRows=[...groups.materials,...unpriced];
 // Zero overrides remain editable but are absent from procurement and totals.
 const missing=[...unpriced,...(variant?.excludedMaterials??[])];
 const linkMaterials=editable&&materialRows.length?window.OtR05Supply?.linkControls({
  order,rows:materialRows,fresh:packet?.fresh,onSaved:reset
 }):null;
 const procure=parent=>{
  if(!materialRows.length||!editable||!window.OtR05Supply)return;
  linkMaterials?.(parent);
  const b=button(parent,'Закупка по дефициту',()=>window.OtR05Supply.open({
   order,rows:materialRows,fresh:packet?.fresh,onSaved:reset
  }));
  b.className='cc-link r05-procure';b.dataset.r05Procure='';
  return b;
 };
 if(integratedMeasurements){
  const supply=el(host,'section',null,'vc-hub');
  supply.id='oc-supply';supply.hidden=true;supply.r04Materials=materialRows;procure(supply);procure(materials.body);
  el(supply,'h2','Закупки');
  el(supply,'small',groups.materials.length?'План потребности. Получение и оплата учитываются отдельно на складе.':'В плане нет материалов.');
  for(const row of groups.materials){
   const item=el(supply,'div',null,'cc-item');
   metric(item,row.name).textContent=rub(row.amount/100);
   el(item,'small',row.unit==='сумма'?'Количество не указано':num(row.qty)+' '+row.unit+' × '+rub(row.price));
  }
 }
 for(const [id,rows] of Object.entries(groups)){
  const panel=panels[id];
  if(integratedMeasurements&&id==='materials'&&rows.some(row=>row.qty>0))
   openEditor(materials.body,'Заявка поставщику','supply');
  if(!rows.length&&!(id==='materials'&&missing.length)){
   if(['extras','transport','unassigned'].includes(id)){panel.d.remove();continue;}
   el(panel.body,'small','Нет позиций');
  }
  if(id==='unassigned')el(panel.body,'small','Учтены в плане, но вид затрат не указан.');
  for(const r of rows){
   const raw=imported?work.importedCostsV1[r.id]:null;
   const normal=variant?.costs[r.id];
   const locked=normal?.qtyLocked||(raw&&model.importedMetreWork(raw,order.importedMaterialRowsV1));
   const row=[r.name,r.unit,r.qty,r.price];
   position(panel.body,row,id,r.id,editable&&!!(raw||normal?.costKey),locked);
   for(const f of fields)if(f.row===row){f.target=raw;f.key=normal?.costKey;f.normRow=normal;}
  }
 }
 // A material without a price still participates in demand and supplier selection.
 for(const [i,r] of missing.entries()){
  const row=[r.name,r.unit,r.qty,r.price];
  position(materials.body,row,'materials','missing'+i,editable,false);
  for(const f of fields)if(f.row===row){
   f.key=r.costKey;f.normRow=r;f.missing=r.price==null;
   if(f.col===3&&f.missing){f.input.value='';f.input.placeholder='Цена заказа';}
  }
 }
 const indicators=['Оплачиваемый объём КП, п.м.','По замерам с подоконниками, п.м.','Цена за п.м. КП','Затраты на п.м. замера','Маржа','План по '+version+' при сохранённых затратах','Отклонение от плана'].map(l=>metric(analysis.body,l));
 let saved=null;
 if(offer&&source&&!source.incomplete){
  try{saved=model.savedQuoteFinance(order,offer,source.total);}
  catch(e){el(analysis.body,'p','Проверьте сохранённое КП. '+e.message,'cc-red');}
 }
 el(docs.body,'p','Несохранённые правки в документы не попадают.');
 route(docs.body,'Открыть PDF и комплект документов','docs');
 const report=el(analysis.body,'div',null,'cc-report');
 const prior=window.OtCalcPacket.previous(order,hasDraft?offer:order.quoteVersionsV1?.at(-2));
 let physical=spec;
 try{physical=packet.measure();}catch{}
 function summary(q,r,by,source){
  const f=r.result;
  planned.textContent=q?rub(r.full):costTotal.textContent;
  costBasis.textContent=f?.fee?'В том числе комиссия '+rub(f.fee):'Без комиссий';
  costTotal.parentElement.hidden=!q;
  bar.hidden=f?.profit==null;
  bar.setAttribute('aria-label',f?.profit<0?'Состав расходов. Убыток.':'Состав цены. Подробности в аналитике.');
  for(const [label,n] of r.fees)metric(deductions,label).textContent=rub(n);
  if(f?.vat)metric(deductions,'НДС в цене').textContent=rub(f.vat);
  for(const n of [earn,margin])n.className=f?.profit<0?'cc-red':'';
  const lines=[['Зарплата',source?by('labour')??0:null,'#db810a'],['Материалы',source?by('materials')??0:null,'#72859c'],
   ...r.rows('extras').map(a=>[a.name,a.amount/100,'#b499ff']),
   ...(by('unassigned')?[['Без категории',by('unassigned'),'#c4b099']]:[]),
   ...(r.demoBreakdown||r.fees).map(([label,n],i)=>[label,n,i?'#da2574':'#67a4fc']),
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
  if(!q)return;
  quoteText=[order.name,...q.rows.map(a=>a[0]+' · '+saleNum(a[2])+' '+a[1]+' × '+saleNum(a[3])+' ₽'+' = '+money(window.OtOrderShared.lineCents(a[2],a[3])/100)),...(q.discount?['Скидка '+money(q.discount)]:[]),'Итого '+money(q.total),q.vat?'В том числе НДС '+money(f.vat):'Без НДС'].join('\n');
  const conditions=model.customerConditionLines(q);
  if(conditions.length)quoteText+='\n'+conditions.join('\n');
 }
 const actions=el(host,'div',null,'cc-actions');
 const note=el(actions,'div',null,'cc-note');note.setAttribute('role','status');
 const buttons=el(actions,'div',null,'cc-controls');
 const cancel=el(buttons,'button','Отменить правки');
 const apply=el(buttons,'button','Сохранить изменения');
 apply.className='r06-save';
 for(const b of [cancel,apply])b.type='button';
 cancel.onclick=reset;
 // Export the same in-memory draft the owner is looking at, never a second journal.
 host.readDraft=()=>{
  if(fields.some(f=>f.input.getAttribute('aria-invalid')==='true')||host.dataset.dirty==='true'&&!changes)return null;
  const lines=[];
  for(const w of spec?.rows||[])lines.push((w.name||'Проём')+' · '+otCalculationCard.describeWindow(w)+' · '+w.count+' шт.');
  for(const s of sills||[])lines.push((s.label||'Подоконник')+' · '+s.length+' × '+s.depth+' мм · '+s.count+' шт.');
  const costs=lineSums.filter(({sum})=>sum.closest('[data-cost-group]'));
  if(costs.length)lines.push('План затрат');
  for(const {row:[name,unit,qty,price],sum} of costs)lines.push(name+' · '+num(qty)+' '+unit+' × '+rub(price)+' = '+sum.textContent);
  if(quoteText)lines.push(currentSource.textContent,quoteText);
  for(const n of deductions.children)lines.push([...n.children].map(c=>c.textContent).join(' · '));
  return lines.join('\n');
 };
 let changes=null;
 // Project the saved price on the working costs, without applying it to sales.
 function priceImpact(q,cost){
  const book=work.pricingScenarioV1;
  if(!book||book.activeMode!==(q?.mode??draft?.mode??book.activeMode))return null;
  if(incompleteCost)return {hint:'Затраты неполные',text:'Часть затрат не оценена. Подбор предварительный.'};
  let scenario;
  try{scenario=model.savedPriceResult(work,cost);}
  catch(e){return {hint:'Проверить подбор',text:'Подбор цены · '+e.message};}
  if(!scenario)return null;
  const {after,method,value}=scenario;
  const target=method==='margin';
  const hint=target?'Цель '+saleNum(value)+' % · '+rub(after.revenue):'Фиксированная цена '+rub(after.revenue);
  if(!target)return {hint,text:'При цене '+rub(after.revenue)+' · прибыль '+rub(after.profit)+' · маржа '+pct(after.margin)};
  if(!q)return {hint,text:hint};
  const describe=(price,name,match=name)=>{
   const delta=Math.round(after.revenue*100)-Math.round(price*100);
   return delta?(delta>0?'+':'')+rub(delta/100)+' к '+name:'совпадает с '+match;
  };
  const frozen=Number.isFinite(offer?.total);
  const different=frozen&&Math.round(offer.total*100)!==Math.round(q.total*100);
  const parts=[hint];
  if(!frozen||different)parts.push(describe(q.total,'черновику','черновиком'));
  if(frozen)parts.push(describe(offer.total,version));
  return {hint,text:parts.join(' · ')};
 }
 function renderSaleRows(){
  if(!pendingRows||!salePreview.open||saleSummary.summary.hidden||host.dataset.calculatorPart!=='quote')return;
  for(const [name,unit,qty,price] of pendingRows){
   const tr=el(saleTable,'tr');
   el(tr,'th',name).setAttribute('scope','row');
   const cents=window.OtOrderShared.lineCents(qty,price);
   for(const [caption,value] of [['Количество',saleNum(qty)+' '+unit],['Цена, ₽',saleNum(price)],['Сумма, ₽',money(cents/100)]]){
    const td=el(tr,'td');el(td,'small',caption);el(td,'span',value);
   }
  }
  pendingRows=null;
 }
 function refreshCommercial(q,draftActive){
  if(!saleSummary)return;
  const {summary,label,total,materials,labour,other,approved,delta}=saleSummary;
  const mode=q?.mode??draft?.mode??offer?.mode;
  label.textContent=(mode==='extended'?'Расширенное коммерческое предложение':mode==='simple'?'Простое коммерческое предложение':'Коммерческое предложение')+(draftActive?' · черновик':'');
  total.textContent=money(q?.total);
  materials.caption.textContent='Материалы и доставка';
  labour.caption.textContent=q?.mode==='simple'?'Работы / комплексы':'Монтаж';
  other.node.hidden=!saleItems.some(r=>r.group==='other');
  approved.value.textContent=money(offer?.total);
  const difference=q&&offer?Math.round((q.total-offer.total)*100)/100:null;
  delta.value.textContent=(difference>0?'+':'')+money(difference);
  delta.value.className=difference>0?'cc-sale-positive':difference<0?'cc-red':'';
  for(const c of [materials,labour,other])c.value.textContent='—';
  // Keep totals live while the exact document table stays collapsed.
  pendingRows=q?.rows??null;
  saleTable.replaceChildren();
  if(!q){
   const tr=el(saleTable,'tr'),td=el(tr,'td',hasDraft?'Проверьте количество и цены.':'Добавьте позиции КП.');
   td.setAttribute('colspan','4');return;
  }
  const sums={materials:0,labour:0,other:0};
  for(const [i,[,,qty,price]] of q.rows.entries())
   sums[saleItems[i].group]+=window.OtOrderShared.lineCents(qty,price);
  for(const [key,cell] of Object.entries({materials,labour,other}))cell.value.textContent=money(sums[key]/100);
  renderSaleRows();
 }
 function refresh(){
  changes=null;apply.disabled=true;
  if(priceHint)priceHint.textContent='Проверить расчёт';
  const changed=fields.filter(f=>f.resetNorm||f.input.value!==f.input.defaultValue);
  if(quoteSettingsChanged())changed.push({kind:'quote'});
  if(calculator?.pricing.dirty())changed.push({kind:'pricing'});
  actions.hidden=!changed.length;
  const draftActive=ownDraft||changed.some(f=>f.kind==='quote');
  restore.hidden=addedSales||!changed.some(f=>f.kind==='quote');
  let error=sourceError;
  if(variant)work.normCostOverridesV1=structuredClone(order.normCostOverridesV1??{});
  for(const {input,row,target,col,name,key,normRow,missing:unset,resetNorm} of fields){
   if(resetNorm&&key)model.setNormOverride(work.normCostOverridesV1,normRow,col===2?'qty':'price',undefined);
   if((unset||resetNorm)&&col===3&&!input.value.trim()){
    row[col]=null;input.setAttribute('aria-invalid','false');continue;
   }
   const str=input.value.trim().replace(',','.');
   const v=/^(?:\d+\.?\d*|\.\d+)$/.test(str)?Number(str):NaN;
   const valid=Number.isFinite(v)&&v>=0&&(col!==2||v>0||!!key||(target&&Number(input.defaultValue)===0))&&Number.isSafeInteger(Math.round(v*1000));
   input.setAttribute('aria-invalid',String(!valid));
   if(!valid)error=error||'Проверьте '+(col===2?'количество':'цену')+' — '+name;
   row[col]=v;
   if(target)target[col]=v;
   if(key&&!resetNorm&&input.value!==input.defaultValue){
    const overrides=work.normCostOverridesV1;
    const field=col===2?'qty':'price';
    if(key.startsWith('added:'))overrides.added.find(r=>r.id===key.slice(6))[field]=v;
    else model.setNormOverride(overrides,normRow,field,v);
   }
  }
  for(const n of [amount,...totals,...rates,...indicators,...Object.values(subtotals),...Object.values(panels).map(p=>p.value)])n.textContent='—';
  shortcuts.hidden=!source;
  bar.hidden=true;
  stats.hidden=perUnit.hidden=basis.hidden=false;
  for(const n of [earn,margin])n.className='';
  costBasis.textContent='С комиссиями';
  costTotal.parentElement.hidden=false;
  for(const p of [bar,legend,deductions])p.replaceChildren();
  if(sourceStatus)sourceStatus.textContent=window.OtFullReviewImport.freshness(work).label;
  planned.textContent='—';quoteText='';
  gross.textContent=costEnd.textContent='—';exportQuote=null;excel.disabled=true;
  vatLine.textContent='';
  directQuote.hidden=!hasDraft&&!offer;
  comparison.textContent='';
  warning.textContent='';
  quoteVolume.textContent='';
  currentSource.textContent=draftActive?'Черновик КП':offer?'Утверждённое '+version:'Без КП';
  basis.textContent=(draftActive?'Черновик КП':offer?'План по '+version:'Нет КП')+
   (changed.length?' · есть несохранённые правки':incompleteCost?' · известные затраты':' · плановые затраты');
  if(quoteCopy)quoteCopy.disabled=true;
  const preview={draft:draftActive,source:currentSource.textContent,incomplete:incompleteCost,dirty:!!changed.length,
   revenue:null,cost:null,planned:null,profit:null,margin:null};
  report.replaceChildren();calcCopy.disabled=true;
  for(const b of host.querySelectorAll('[data-edit-list]'))b.disabled=!!changed.length;
  gate();
  let q=null,quoteError=null;
  try{
   quoteTools?.check();
   if(!hasDraft&&offer?.rows?.length){
    model.verifyQuoteTotal(offer);
    model.quotePayment.validate(offer);
    q=String(offer.project??'').trim()?offer:{...offer,project:order.name};
   }else q=hasDraft?model.draftQuote(work):offer;
  }catch(e){quoteError=e;}
  refreshCommercial(q,draftActive);
  for(const entry of saleItems){
   const [,unit,qty,price]=entry.row;
   entry.qtyValue.textContent=Number.isFinite(qty)?saleNum(qty)+' '+unit:'—';
   entry.priceValue.textContent=Number.isFinite(price)?saleNum(price)+' ₽':'—';
   try{entry.sumValue.textContent=rub(window.OtOrderShared.lineCents(qty,price)/100);}catch{entry.sumValue.textContent='—';}
  }
  quoteTools?.update(q);
  calculator?.sync(q);
  try{
   for(const {sum,row} of lineSums){
    if(row[3]==null){sum.textContent=row[2]===0?'Исключено из плана':'Нужна цена';continue;}
    try{sum.textContent=rub(window.OtOrderShared.lineCents(row[2],row[3])/100);}catch{sum.textContent='—';}
   }
   if(error)throw Error(error);
   if(quoteError)throw quoteError;
   // No quote means no profit or sale rates. Keep cost, source warnings and actions.
   stats.hidden=perUnit.hidden=!q;
   basis.hidden=!q&&!changed.length&&!incompleteCost;
   const current=imported||changed.some(f=>f.key)?sourceFor(work):source;
   const partial=!!current?.incomplete;
   if(partial)preview.incomplete=true;
   const rows=displayGroups(current);
   const by=id=>rows[id].length?rows[id].reduce((sum,r)=>sum+r.amount,0)/100:null;
   const cost=current&&!partial?current.total/100:null;
   const impact=partial?null:priceImpact(q,current?.total??null);
   if(priceHint)priceHint.textContent=impact?.hint??(order.pricingScenarioV1?'Открыть подбор':cost>0?'Сравнить варианты':'Задать цену');
   const details=window.OtCalcPacket.live(report,{q,source:partial?null:current,spec:physical,sills,facts:packet.facts,prior,planOrder:work,example:order.id==='calc-ui-r04'&&order.testFixtureR04V1===true});
   const result=details.result;
   const income=q?.total,profit=result?.profit;
   // Only commercial quantities can define a selling price per unit.
   const paid=q?model.quotePricingVolume(q,q.pricingVolumeV1,q.customerFormV1):{};
   rates[0].textContent=paid.metres?rub(income/paid.metres):'—';
   rates[1].textContent=paid.openings?rub(income/paid.openings):'—';
   perUnit.hidden=!paid.metres&&!paid.openings;
   const linear=q?.rows?.filter(r=>/^(м|пм|мп|погм|погонныйметр)$/.test(r[1].toLowerCase().replace(/[\s./-]/g,''))).reduce((n,r)=>n+r[2],0);
   amount.textContent=rub(income);
   [rub(cost),rub(profit),pct(result?.margin)].forEach((v,i)=>totals[i].textContent=v);
   summary(q,details,by,partial?null:current);calcCopy.disabled=!q||partial;
   costEnd.textContent=planned.textContent;
   if(q){
    exportQuote=q;
    vatLine.textContent=q.vat?'В том числе НДС '+rub(result?.vat):'Без НДС';
    gross.textContent=rub(income);
    excel.disabled=false;
   }
   if(quoteCopy)quoteCopy.disabled=!q;
   const mode=q?.mode==='extended'?'Расширенное КП':'Простое КП';
   quoteVolume.textContent=q?mode+(linear?' · '+num(linear)+' п.м. в строках КП':'')+'. Цены и объёмы КП не меняют замеры.':'Добавьте позиции КП.';
   for(const [id,panel] of Object.entries(panels))panel.value.textContent=rub(by(id));
   for(const [id,subtotal] of Object.entries(subtotals))subtotal.textContent=panels[id].value.textContent;
   if(!q||cost===null)warning.textContent=!q&&cost===null?'Начните с замеров или добавьте позиции КП.':!q?'Без КП прибыль и комиссии не рассчитаны.':'Без сметы прибыль не рассчитана.';
   Object.assign(preview,{revenue:income??null,cost,planned:details.full??null,profit:profit??null,margin:result?.margin??null,
    costCents:current?.total,fee:result?.fee,vat:result?.vat,quoteVat:q?.vat??0,hasQuote:!!q,
    measured:details.measured,linear:details.linear,materials:by('materials'),labour:by('labour'),
    transport:by('transport'),extras:by('extras'),unassigned:by('unassigned')});
   if(draftActive&&q&&offer&&Number.isFinite(offer.total)){
    const delta=(Math.round(q.total*100)-Math.round(offer.total*100))/100;
    if(delta||q.mode!==offer.mode||(q.vat??0)!==(offer.vat??0)||(q.fee??0)!==(offer.fee??0)||
       JSON.stringify(q.rows)!==JSON.stringify(offer.rows)){
     preview.comparison='Черновик '+rub(q.total)+' · '+(delta?(delta>0?'+':'')+rub(delta)+' к ':'сумма как в ')+version;
    }
   }
   if(partial){
    warning.textContent='Расчёт неполный · укажите закупочные цены в материалах.';
    for(const node of [subtotals.materials,panels.materials.value,planned,costEnd,earn,margin])node.textContent='—';
    preview.cost=preview.planned=preview.profit=preview.margin=preview.materials=null;
    bar.hidden=true;calcCopy.disabled=true;
   }
   const delta=saved?.profit!=null&&profit!=null?Math.round((profit-saved.profit)*100)/100:null;
   for(const node of indicators.slice(-2))node.parentElement.hidden=!offer||(!draftActive&&!changed.length);
   [paid.metres?num(paid.metres):'—',measured?num(measured):'—',paid.metres?rub(income/paid.metres):'—',measured&&cost!=null?rub(cost/measured):'—',pct(result?.margin),rub(saved?.profit),rub(delta)].forEach((v,i)=>indicators[i].textContent=v);
   if(offer&&draftActive)comparison.textContent='Цена по '+version+' · '+rub(offer.total)+
    '. Разница в цене · '+rub(Math.round((income-offer.total)*100)/100)+'.';
   changes={};
   if(changed.some(f=>f.kind==='quote'))changes.quoteDraftsV1=work.quoteDraftsV1;
   if(changed.some(f=>f.target))changes.importedCostsV1=work.importedCostsV1;
   if(changed.some(f=>f.key))changes.normCostOverridesV1=work.normCostOverridesV1;
   const before=!source?.incomplete&&(changes.importedCostsV1||changes.normCostOverridesV1)?rub(source.total/100)+' → ':'';
   note.textContent='Смета без комиссий '+before+rub(cost)+'. '+(q?
    'КП '+rub(income)+' · прибыль '+rub(profit)+' · маржа '+pct(result?.margin)+'.':'КП не задано.');
   if(changed.length&&impact)el(note,'small',impact.text).dataset.priceImpact='';
   else if(changed.length)note.textContent+=' Сохраняются только черновик и план.';
   if(partial)note.textContent='Не все цены известны. План можно сохранить и дополнить после закупки.';
   apply.disabled=!changed.length;
   if(hasDraft&&!draft[draft.mode]?.length){
    // An empty form may be viewed without invalidating the cost plan.
    changes=null;apply.disabled=true;
    note.textContent='Добавьте позицию КП или вернитесь к заполненной форме.';
   }
  }catch(e){
   if(changed.length)note.textContent=e.message;
   else warning.textContent='Расчёт неполный · '+e.message;
   preview.incomplete=true;
  }
  delete note.dataset.quoteOnly;
  if(host.closest?.('.r06')&&host.dataset.calculatorPart==='quote'&&changes&&
     changed.length&&changed.every(f=>f.kind==='quote')&&q){
   note.dataset.quoteOnly='';
  }
  delete note.dataset.priceEcho;
  calculator?.summary(preview);
  if(calculator){
   try{
    const scenario=calculator.pricing.update(preview);
    if(changes&&scenario){
     changes.pricingScenarioV1=scenario;
     note.textContent='Цена подбора не переносится в КП автоматически.';
     note.dataset.priceEcho='';
    }
   }catch(e){
    if(changes){delete note.dataset.quoteOnly;note.textContent=e.message;note.dataset.priceEcho='';}
    changes=null;apply.disabled=true;
   }
  }
  if(saleSummary){
   const needsPrice=preview.incomplete&&missing.length&&preview.materials==null;
   const values={materials:needsPrice?'Нужна цена':rub(preview.materials),labour:rub(preview.labour),quote:rub(preview.revenue),pricing:preview.margin==null?'—':'Маржа '+pct(preview.margin)};
   for(const [id,node] of saleSummary.partValues)node.textContent=values[id];
   saleSummary.partValues.get('pricing')?.classList.toggle('r06-negative',preview.margin<0);
   saleSummary.updateBudget(preview);
  }
  onSummary?.(preview);
 }
 if(editable){
  const b=el(materials.body,'button','Состав материалов','cc-link');
  b.type='button';b.dataset.editList='materials';
  b.onclick=()=>window.otCalculationEditor({order,variant,source,sourceFor,save,packet});
 }
 if(integratedMeasurements){
  quoteTools=window.OtR05Quote?.mount({host,body:quote.body,before:quote.body.firstChild,work,offer,
   editable,refresh,button,el,money,rub,switchMode,hasDraft,packet,activeMode:()=>draft?.mode??offer?.mode});
  calculator=window.OtR05Calculator?.mount({host,order,quote,saleSummary,saleItems,salePreview,
   fields,groups,missing,editable,imported,variant,variantFor,el,button,procure,rub,num,pct,refresh,
   activeMode:()=>draft?.mode??offer?.mode});
  if(host.closest?.('.r06')&&saleSummary){
   // Keep secondary actions below the customer's prices.
   quoteActions.append(directQuote);
  }
 }
 for(const f of fields){f.input.defaultValue=f.input.value;f.input.addEventListener('input',()=>{f.resetNorm=false;refresh();});}
 apply.onclick=()=>{
  delete apply.dataset.saveError;
  refresh();if(!changes||apply.disabled)return;
  try{save(changes);}catch(error){
   delete note.dataset.priceEcho;delete note.dataset.quoteOnly;
   apply.dataset.saveError=error.message;
   note.textContent=error.message;
   note.scrollIntoView({block:'nearest'});
  }
 };
 refresh();
};

// Display-only classification: explicit commercial categories win. Never
// save a guessed category or infer payroll/purchase prices from the quote.
window.otCalculationCard.commercialGroup=([name,unit],tag,mode)=>{
 if(tag==='work')return 'labour';
 if(['material','transport'].includes(tag))return 'materials';
 if(tag==='extra')return 'other';
 const n=String(name).normalize('NFKC').trim().toLowerCase().replace(/ё/g,'е');
 const u=String(unit).toLowerCase().replace(/[.\s/-]/g,'');
 if(/^(?:монтаж|демонтаж|установка)(?=$|[\s,.:;(/-])/u.test(n))return 'labour';
 if(mode==='simple'&&/откос|подоконник/u.test(n)&&/^(?:м|пм|мп|погм|погонныйметр)$/.test(u))return 'labour';
 if(/^(?:ламин(?:ация|ирование)|монтажный угол|доставка|транспорт|логистика)(?=$|[\s,.:;(/-])/u.test(n))return 'materials';
 const group=window.OtOrderPlanning.calculationCostGroups({total:0,rows:[{name,amount:0}]}).groups.find(g=>g.rows.length)?.id;
 return group==='materials'?'materials':'other';
};
window.otCalculationCard.editable=order=>!!order&&!order.archived&&window.otCalculationCard.pathEditable?.(order.id)!==false&&
 !['Закрыто','Закрыт','Отказ','Отказан','Отказанные'].includes(order.status);

// For irregular groups the table cannot infer a single height, width and depth.
window.otCalculationCard.describeWindow=window.otDescribeWindow=function(w){
 const hasSize=n=>Number.isFinite(n)&&n>0;
 const model=window.OtMeasurementModel;
 const size=model?.dimensions(w)??w;
 if(hasSize(size?.width)&&hasSize(size?.height)&&(!w.parts?.length||model?.uniformRectangle(w)))return 'Ш '+size.width+' × В '+size.height+(hasSize(size.depth)?' × Г '+size.depth:'')+' мм';
 const parts=Array.isArray(w?.parts)?w.parts:[];
 return parts.filter(p=>p&&p.enabled!==false).map(p=>{
  const length=hasSize(p.length)?p.length:'—',depth=hasSize(p.depth)?p.depth:'—';
  return (p.side||'Деталь')+' '+length+' × '+depth+' мм';
 }).join(' · ')||'См. замер';
};

// Reuse the live map and its selection. The full editor stays available for
// stock, settings and print. Never hide notices about unplaced parts or shortages.
window.otCalculationCard.cutOverview=function(dialog){
 const overview=dialog.querySelector('.cut-index');
 if(!overview)return;
 const open=document.createElement('button');
 open.type='button';open.className='r04-cut-open';
 open.textContent='Открыть раскрой и эскизы';
 const header=dialog.querySelector('h3');
 const restore=()=>{
  dialog.classList.remove('r04-cut-brief');
  open.remove();
  dialog.removeEventListener('click',choose,true);
 };
 function choose(event){
  if(event.target.closest('[data-sheet-index]'))restore();
 }
 open.onclick=()=>{
  restore();
  const first=dialog.querySelector('.cut-thumbs button[aria-current=true]');
  first?.focus({preventScroll:true});
  first?.scrollIntoView({block:'center'});
 };
 dialog.classList.add('r04-cut-brief');
 dialog.addEventListener('click',choose,true);
 // The map host can be remounted when switching format. Keep the action
 // outside it so there is always a way back to detailed settings.
 const map=overview.closest('[data-cut-map]');
 const container=map?.closest('dialog > *');
 (container||header).after(open);
 header.tabIndex=-1;header.focus({preventScroll:true});dialog.scrollTop=0;
};

window.otCalculationCard.factMode=function(host,add){
 const mode={fields:[],cumulative:false};
 const panel=host.closest('#oc-progress');
 if(panel){
  const guide=panel.querySelector('.r04-progress-guide');
  const controls=add(host,'div');controls.className='r04-fact-mode';
  controls.setAttribute('role','group');controls.setAttribute('aria-label','Способ ввода факта');
  const period=add(controls,'button','За период'),total=add(controls,'button','Накопительно');
  period.type=total.type='button';
  const setMode=cumulative=>{
   if(mode.cumulative===cumulative)return;
   if(mode.fields.some(({input})=>input.value||input.validity.badInput)&&
      !confirm('Очистить введённый факт и сменить способ ввода? Проведённые этапы сохранятся.'))return;
   mode.cumulative=cumulative;
   for(const {input,apply} of mode.fields){input.value='';apply(cumulative);}
   for(const out of host.querySelectorAll('.r04-facts output')){out.textContent='';delete out.dataset.error;}
   period.setAttribute('aria-pressed',String(!cumulative));total.setAttribute('aria-pressed',String(cumulative));
   guide.textContent=cumulative?'Укажите итог с начала работ. В этап попадет только разница с уже выполненным объёмом.':'Факт за период. Расход и выплату укажите при подтверждении этапа.';
  };
  period.setAttribute('aria-pressed','true');total.setAttribute('aria-pressed','false');
  period.onclick=()=>setMode(false);total.onclick=()=>setMode(true);
 }
 return mode;
};

// R04 manual readings are temporary, keyed by the actual order object. They
// are included in an explicit text copy only, never persisted or posted.
(()=>{
 const readings=new WeakMap();
 const parse=(raw,precision)=>{
  const s=raw.trim().replace(',','.');
  if(!s)return null;
  if(!/^\d+(?:\.\d+)?$/.test(s)||(s.split('.')[1]?.length||0)>precision)return NaN;
  const n=Number(s),scale=10**precision;
  const units=Math.round(n*scale);
  if(!Number.isSafeInteger(units)||units/scale!==n)return NaN;
  return precision===2?units:n;
 };
 const money=n=>Number.isSafeInteger(n)?(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽':'—';
 const valid=entry=>entry.fields.every(([,places],i)=>!Number.isNaN(parse(entry.values[i],places)));
 const entered=entry=>entry.values.some(v=>v.trim());
 window.otCalculationCard.readChecks=order=>{
  const result=[];
  for(const entry of readings.get(order)?.values()||[]){
   if(!entered(entry))continue;
   if(!valid(entry))throw Error('Проверьте черновик · '+entry.title);
   result.push(entry.title+' · вручную, без проведения');
   entry.fields.forEach(([label],i)=>result.push(label+' · '+(entry.values[i].trim()||'Нет данных')));
  }
  return result.join('\n');
 };
 window.otCalculationCard.checkPanel=({host,order,add,row,index,drawTable})=>{
  const finance=!row;
  const key=finance?'finance':JSON.stringify([index,row.name,row.unit]);
  const entries=readings.get(order)||new Map();
  readings.set(order,entries);
  if(!entries.has(key)){
   const fields=finance?[['Получено от заказчика, ₽',2],['Возвращено заказчику, ₽',2],
    ['Фактически признанная выручка, ₽',2],['Полная фактическая себестоимость, ₽',2]]:
    [['Получено фактически'+(row.unit==='сумма'?'':', '+row.unit),6],['Оплачено поставщику, ₽',2]];
   entries.set(key,{fields,title:finance?'Финансы':'Закупки · '+row.name,values:fields.map(()=> '')});
  }
  const entry=entries.get(key);
  const group=add(host,'div',null,'r04-source');
  group.setAttribute('role','group');group.setAttribute('aria-label','Источник данных');
  const ledger=add(group,'button',finance?'Журнал':'Общий склад');
  const manual=add(group,'button','Вручную');
  ledger.type=manual.type='button';
  const form=add(host,'section',null,'r04-check');
  add(form,'small','Черновик без записи в журнал. Скопируйте до сохранения заказа или перезагрузки.');
  const fields=[],values=[];
  function pair(label){
   const pair=add(form,'div',null,'oc-r04-pair');
   add(pair,'span',label);
   return add(pair,'strong','—');
  }
  let net,due,profit,base=null;
  entry.fields.forEach(([title,precision],i)=>{
   const label=add(form,'label',title);
   const input=add(label,'input',null,'oc-r04-box');
   input.inputMode='decimal';input.autocomplete='off';input.placeholder='Нет данных';
   input.value=entry.values[i];input.dataset.reading=String(i);
   fields.push(input);
   if(finance&&i===1){
    net=pair('Чистые поступления');
    try{base=window.OtOrderPlanning.draftQuote(order)?.total??null;}catch{}
    due=pair('Мне должны по сумме черновика');
   }
  });
  if(finance){
   const result=add(form,'div',null,'oc-r04-result');
   add(result,'span','Фактическая прибыль до налогов');
   profit=add(result,'strong','Не установлена');
  }
  const error=add(form,'small');error.setAttribute('role','status');
  const reset=add(form,'button','Очистить поля','oc-r04-action');reset.type='button';
  const update=()=>{
   fields.forEach((f,i)=>{
    entry.values[i]=f.value;
    values[i]=parse(f.value,entry.fields[i][1]);
    f.setAttribute('aria-invalid',String(Number.isNaN(values[i])));
   });
   const bad=values.findIndex(Number.isNaN);
   error.textContent=bad<0?'':entry.fields[bad][1]===2?'Укажите неотрицательную сумму с точностью до копейки.':'Укажите неотрицательное количество, до 6 знаков после запятой.';
   if(finance){
    const [received,refund,revenue,cost]=values;
    const cash=[received,refund].every(Number.isFinite)?received-refund:null;
    const actual=[revenue,cost].every(Number.isFinite)?revenue-cost:null;
    net.textContent=money(cash);
    const balance=cash===null||base===null?null:Math.round(base*100)-cash;
    due.previousElementSibling.textContent=balance<0?'Аванс по сумме черновика':'Мне должны по сумме черновика';
    due.textContent=money(balance===null?null:Math.abs(balance));
    profit.textContent=actual===null?'Не установлена':money(actual);
    profit.className=actual>0?'gain':actual<0?'loss':'';
   }
   reset.disabled=!entry.values.some(Boolean);
   manual.textContent=entered(entry)?'Вручную · есть ввод':'Вручную';
   if(!form.hidden)drawTable?.(entries);
  };
  form.oninput=update;
  reset.onclick=()=>{fields.forEach(f=>f.value='');update();fields[0].focus();};
  function show(on){
   if(row)entries.manualSupply=on;
   else entry.manual=on;
   ledger.setAttribute('aria-pressed',String(!on));manual.setAttribute('aria-pressed',String(on));
   host.classList.toggle('r04-manual',on);
   form.hidden=!on;
   if(on)group.after(form);else form.remove();
   if(!on)drawTable?.(null);
   update();
  }
  ledger.onclick=()=>show(false);manual.onclick=()=>show(true);
  show(finance?!!entry.manual:!!entries.manualSupply);
 };
})();

// R06: projections of already validated work facts, not an additional ledger.
window.otCalculationCard.isLinearWorkUnit=function(unit){
 return /^(?:м|пм|мп|погм|метр|погонныйметр)$/.test(String(unit??'').toLowerCase().replace(/[.\/\s]/g,''));
};
window.otCalculationCard.progressProjection=function(rows,unit){
 const meter=unit==='metres',items=new Map(),occurrences=new Map();let plan=0,done=0,unknown=0,known=0;
 const key=work=>JSON.stringify([String(work.orderId),String(work.id)]);
 for(const {work} of rows)occurrences.set(key(work),(occurrences.get(key(work))??0)+1);
 for(const {work,item,model} of rows){
  if(occurrences.get(key(work))!==1||model?.blocked||!item?.valid||!Number.isFinite(item.planned)||!Number.isFinite(item.performed)||
     item.planned<0||item.performed<0||item.performed>item.planned+1e-8||
     (item.staged??0)+(item.manual??0)>item.planned+1e-8){unknown++;continue;}
  if(meter){
   if(!window.otCalculationCard.isLinearWorkUnit(work.unit)){unknown++;continue;}
   plan+=item.planned;done+=item.performed;known++;
  }else{
   if(!model||model.blocked||!Array.isArray(model.items)){unknown++;continue;}
   known++;
   for(const opening of model.items){
    const key=JSON.stringify([String(work.orderId),opening.id]);
    // The same physical construction may have more than one operation.
    // Count it once, complete only when all linked operations are complete.
    items.set(key,(items.get(key)??true)&&opening.done===true);
   }
  }
 }
 if(!meter){plan=items.size;done=[...items.values()].filter(Boolean).length;}
 return {plan,done,remaining:Math.max(0,plan-done),known,unknown,percent:plan>0?Math.min(100,Math.max(0,done/plan*100)):null};
};
// Read the actual text. Number inputs can silently discard a decimal
// comma before the input event, turning e.g. 2,5 into 25.
window.otCalculationCard.progressNumber=function(input){
 const text=input.value.trim();
 if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text))return NaN;
 const value=Number(text.replace(',','.'));
 return Number.isFinite(value)?value:NaN;
};
window.otCalculationCard.progressDelta=function(fields,cumulative,fmt,remaining,difference){
  const ids=[];let volume=null;
  let entered=null;
  for(const field of fields){
   const {input,available,unit,done,total}=field;
   const factor=available?(field.factor??1):1;
   const shown=window.otCalculationCard.progressNumber(input),raw=shown/factor;
   const rounded=available?Math.round(raw):raw;
   // For a linked group, the user may enter metres only if the reading
   // represents an exact integer number of the group's measured instances.
   // Numeric tolerance handles binary floating-point representation only.
   const exact=!available||factor===1?(!available||Number.isSafeInteger(raw)):
    Number.isSafeInteger(rounded)&&Math.abs(raw-rounded)<=Math.min(1e-8,8*Number.EPSILON*Math.max(1,Math.abs(raw)));
   const value=available?rounded:raw;
   const noise=available?0:Math.min(1e-8,4*Number.EPSILON*Math.max(1,done,total));
   const min=cumulative?done:0,max=cumulative?total:available?available.length:Number(input.max);
   if(input.validity.badInput||input.value!==''&&(!Number.isFinite(value)||!Number.isFinite(factor)||factor<=0||value<0||
      value<min-noise||value>max+noise||(!cumulative&&value===0)||!exact)){
    input.setAttribute('aria-invalid','true');
    const range=cumulative?'итог от '+fmt(done*factor):available&&factor===1?'целое количество от 1':'объём больше нуля';
    const linked=available&&factor!==1?' · кратно '+fmt(factor)+' '+unit+' (целая конструкция)':'';
    throw Error('Укажите '+range+' до '+fmt(max*factor)+' '+unit+linked);
   }
   if(!input.value)continue;
   entered=input;
   // An accumulated reading is never itself a new wage or material issue.
   if(cumulative&&value<=done+noise)continue;
   const delta=cumulative?difference(Math.min(value,total),done):value;
   if(available)for(const opening of available.slice(0,delta))ids.push(opening.id);
   else volume=Math.min(delta,remaining);
  }
  if(cumulative&&!ids.length&&volume==null){
   if(entered)entered.setAttribute('aria-invalid','true');
   throw Error(entered?'Этот объём уже учтён. Укажите новый итог.':'Укажите выполненный объём с начала работ.');
  }
  return {ids,volume};
};
