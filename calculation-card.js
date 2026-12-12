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
 const top=el(host,'div',null,'cc-head');
 const caption=el(top,'div',null,'cc-caption');
 el(caption,'b',hasDraft?'Черновик расчёта':'Расчёт заказа');
 el(caption,'span',version);
 const amount=el(top,'strong','—','cc-amount');
 amount.dataset.cc='revenue';
 const bar=el(top,'div',null,'cc-bar');
 const parts=['Затраты','Комиссия и НДС','Прибыль'].map(name=>el(bar,'i'));
 const stats=el(top,'div',null,'cc-stats');
 const totals=['Себестоимость','Прибыль','Маржа'].map((name,i)=>{
  const cell=el(stats,'div');el(cell,'small',name);
  const value=el(cell,'b');value.dataset.cc=['cost','profit','margin'][i];return value;
 });
 const comparison=el(top,'div',null,'cc-note');
 const section=(name,icon)=>{
  const d=el(host,'details',null,'cc-block');
  const h=el(d,'summary');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icon);svg.append(path);h.append(svg);
  const label=el(h,'span',name);
  const value=el(label,'small');
  el(h,'i','›');
  return {body:el(d,'div',null,'cc-content'),value};
 };
 const measure=section('Замеры и раскрой','M3 16L16 3l5 5L8 21z M7 12l3 3m0-6 2 2m1-5 3 3');
 const quote=section('Коммерческое предложение','M5 3h10l4 4v14H5z M14 3v6h5M9 13h6m-6 4h4');
 const materials=section('Материалы и закупка','M3 8l9-5 9 5-9 5z M3 8v9l9 5 9-5V8m-9 5v9');
 const labour=section('Зарплата монтажников','M4 13a8 8 0 0 1 16 0M2 14h20v3H2z M10 9V3h4v6M7 20h10');
 const costs=section('Себестоимость и прибыль','M3 6h16v14H3z M3 6l13-3v3 M21 11h-7v5h7z');
 const analysis=section('Аналитика','M3 3v18h18M7 17v-5m5 5V6m5 11V9');
 const docs=section('Документы','M3 5h7l3 3h8v12H3z M3 11h18');
 const metres=spec?model.measurementVolume(spec):null;
 const sillLength=sills?.reduce((n,s)=>n+s.length*s.count/1000,0);
 const measured=metres&&sills?metres.metres+sillLength:null;
 measure.value.textContent=metres?'Окон — '+metres.openings+' · '+num(metres.metres)+' п.м. откосов':'Проверьте замеры';
 for(const w of spec?.rows||[])metric(measure.body,w.name||'Окно').textContent=w.width+' × '+w.height+' мм · '+w.count+' шт.';
 for(const s of sills||[])metric(measure.body,s.label||'Подоконник').textContent=s.length+' × '+s.depth+' мм · '+s.count+' шт.';
 route(measure.body,'Размеры окон','windows');route(measure.body,'Размеры подоконников','sills');route(measure.body,'Открыть раскрой','cut');
 const fields=[],lineSums=[];
 function position(parent,row,kind,index,canWrite,locked){
  const [name,unit,qty,price]=row;
  const item=el(parent,'div',null,'cc-item');
  const sum=metric(item,name);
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
 const packetBody=el(docs.body,'div');
 window.OtCalcPacket.mount(packetBody,order,packet);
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
  for(const p of parts)p.style.width='0';
  comparison.textContent='';
  report.replaceChildren();fullCost.textContent='—';
  for(const b of host.querySelectorAll('[data-edit-list],[data-packet]'))b.disabled=!!changed.length;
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
   if(income>0&&profit!=null){
    const denominator=Math.max(income,cost+result.fee+result.vat);
    [cost,result.fee+result.vat,Math.max(profit,0)].forEach((v,i)=>parts[i].style.width=v/denominator*100+'%');
   }
   quote.value.textContent=q?rub(income)+(linear?' · '+num(linear)+' п.м.':''):'Заполнить КП';
   materials.value.textContent=rub(by('materials'));labour.value.textContent=rub(by('labour'));
   costs.value.textContent=rub(cost)+' · прибыль '+rub(profit);
   analysis.value.textContent='Маржа '+pct(result?.margin);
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
   const b=el(section.body,'button',label,'cc-link');b.type='button';b.dataset.editList=kind;section.body.prepend(b);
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
