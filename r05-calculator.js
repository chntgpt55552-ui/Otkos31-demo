// R05 shares the calculation card's working copy, validators and single explicit Save.
(function(root){
'use strict';
// The compact panel edits the existing scenario book. It never writes a sale
// price or a payment. Recalculate against the same working costs as the card.
function pricePanel({top,order,editable,activeMode,el,refresh,rub,num}){
 const model=root.OtOrderPlanning;
 const book=order.pricingScenarioV1;
 const terms=model.terms(order.calculationV1?.terms??order.importedTermsV1);
 const states=new Map();
 const box=el(top,'section',null,'r06-price-panel');
 const line=label=>{
  const row=el(box,'div',null,'r06-price-line');
  el(row,'span',label);
  return el(row,'strong','—');
 };
 const cost=line('Затраты с доставкой'),fee=line('Комиссия по КП'),vat=line('НДС в цене');
 const profit=line('Плановая прибыль');
 const fields=el(box,'div',null,'r05-grid');
 const input=label=>{
  const field=el(el(fields,'label',label),'input');
  field.inputMode='decimal';field.autocomplete='off';field.placeholder='—';
  return field;
 };
 const rate=input('Комиссия, %'),goal=input('Целевая маржа, %');
 const result=line('Рекомендуемая цена');
 const hint=el(box,'small','');hint.setAttribute('role','status');
 const mode=()=>activeMode()||book?.activeMode||'simple';
 function state(){
  const key=mode();
  if(!states.has(key)){
   const saved=book?.[key],draft=order.quoteDraftsV1??order.quoteVersionsV1?.at(-1);
   const fee=saved?.fee??draft?.fee??terms.fee;
   const split=model.commissionRates(saved?.commissionRowsV1??draft?.commissionRowsV1??terms.commissionRowsV1,fee);
   const basis=order.quoteDraftsV1?draft.pricingVolumeV1?.[key]:draft?.pricingVolumeV1;
   const initial={fee:model.quoteDecimal(fee),target:saved?.method==='margin'?model.quoteDecimal(saved.value):''};
   states.set(key,{...initial,initial,saved,split,vat:saved?.vat??draft?.vat??terms.vat,basis});
  }
  return states.get(key);
 }
 for(const [field,key] of [[rate,'fee'],[goal,'target']]){
  field.oninput=()=>{state()[key]=field.value;refresh();};
 }
 const changed=s=>s.fee!==s.initial.fee||s.target!==s.initial.target;
 const dirty=()=>[...states.values()].some(changed);
 function percent(value){
  if(!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value.trim()))throw Error('Проверьте комиссию и целевую маржу.');
  return Number(value.trim().replace(',','.'));
 }
 function calculate(s,cents){
  if(!s.target.trim())throw Error('Укажите целевую маржу для подбора цены.');
  const fee=percent(s.fee),value=percent(s.target);
  const record={metres:s.basis?.metres??null,openings:s.basis?.openings??null,...s.saved,
   method:'margin',value,fee,vat:s.vat};
  if(s.split&&!record.commissionRowsV1)record.commissionRowsV1=s.split;
  const after=model.quotePricePreview(cents,record,{mode:'margin',value});
  return {after,record};
 }
 function update(p){
  const current=state(),fixed=current.saved?.method==='manual';
  const quoteValid=p.hasQuote&&Number.isFinite(p.revenue);
  const cents=p.incomplete?null:p.costCents??null;
  cost.textContent=rub(cents==null?null:cents/100);
  fee.textContent=rub(p.fee);
  vat.parentElement.hidden=!p.vat;
  vat.textContent=rub(p.vat);
  profit.textContent=rub(p.incomplete?null:p.profit);
  profit.className=p.profit<0?'negative':'positive';
  if(rate.value!==current.fee)rate.value=current.fee;
  if(goal.value!==current.target)goal.value=current.target;
  fields.hidden=fixed||!editable||((cents==null||!quoteValid)&&!changed(current));
  rate.readOnly=!!current.split;
  result.parentElement.firstChild.textContent=fixed?'Договорная цена':'Рекомендуемая цена';
  result.textContent=fixed?rub(current.saved.value):'—';
  hint.className='';
  const tax=quoteValid&&p.quoteVat!==current.vat?
   'НДС в КП '+num(p.quoteVat)+' %, в подборе '+num(current.vat)+' %. ':
   current.vat?'НДС '+num(current.vat)+' %. ':'';
  hint.textContent=cents==null?'Уточните затраты для подбора цены.':!p.hasQuote?'Укажите позиции КП.':
   fixed?tax+'Договорная цена сохранена.':(current.split?'Разбивка комиссии сохранена. ':'')+
    tax+'Подбор не меняет цены в КП.';
  let next;
  for(const [key,s] of states){
   if(!changed(s)&&(s!==current||!s.target||cents==null))continue;
   try{
    const {after,record}=calculate(s,cents);
    if(current===s)result.textContent=rub(after.revenue);
    if(changed(s)){
     next??={...book,activeMode:mode()};
     next[key]=record;
     if(!changed(current))next.activeMode=key;
    }
   }catch(e){
    hint.className='negative';
    hint.textContent=(current===s?'':key==='simple'?'Простое КП. ':'Расширенное КП. ')+e.message;
    if(changed(s))throw Error(hint.textContent);
   }
  }
  return next;
 }
 return {update,dirty};
}
function mount({host,order,quote,saleSummary,saleItems,salePreview,fields,groups,missing,
 editable,imported,variant,variantFor,el,button,procure,rub,num,pct,refresh,activeMode}){
 if(!saleSummary||!salePreview)return;
 const stock=root.OtR05Materials?.snapshot(order);
 const baseUnits=new Map(stock?.items.map(m=>[m.id,m.unit]));
 const directory=root.otDirectoryAPI?.read();
 const archived=new Set(stock?.items.filter(m=>directory&&root.otDirectoryAPI.archived(directory,'material',m.id)).map(m=>m.id));
 const nodes=[],links=[];
 const text=x=>String(x).trim().toLowerCase().replace(/\s+/g,' ');
 const key=(name,unit)=>JSON.stringify([text(name),text(unit)]);
 const items={materials:[...groups.materials,...missing.map((r,i)=>({...r,id:'missing'+i}))],labour:groups.labour};
 const top=saleSummary.summary;
 const columns=top.querySelector('.cc-sale-columns');
 const priceBox=el(top,'div',null,'r05-price');
 const left=el(priceBox,'div');
 el(left,'small','Стоимость заказа');left.append(saleSummary.total);
 const right=el(priceBox,'div');
 const resultLabel=el(right,'small','Плановая прибыль');
 const profit=el(right,'strong');
 const bar=el(top,'div',null,'r05-bar');bar.setAttribute('aria-hidden','true');
 const bottom=el(top,'div',null,'r05-breakdown');
 const cell=title=>{const box=el(bottom,'div');el(box,'small',title);return el(box,'b');};
 const materials=cell('Материалы'),wages=cell('Зарплата'),margin=cell('Маржа');
 const breakdown=el(top,'details',null,'r05-more');
 const title=el(breakdown,'summary');title.append(saleSummary.label,top.querySelector('.r06-compare'));
 breakdown.append(columns);
 const pricing=pricePanel({top,order,editable,activeMode,el,refresh,rub,num});
 const quoteHeader=el(quote.body,'div',null,'r06-column-head r06-quote-head');
 quote.body.querySelector('.r05-quote-mode')?.after(quoteHeader);
 for(const label of ['Позиция','Кол-во','Цена','Сумма'])el(quoteHeader,'span',label);
 const primary=new Map(fields.filter(f=>f.kind!=='quote').map(f=>[f.input.dataset.ccField,f]));
 // Rebuild unmodified norms only for an existing individual correction.
 const defaults=new Map();
 if(variant&&order.normCostOverridesV1?.changes){
  try{
   const base=variantFor({...order,normCostOverridesV1:undefined});
   for(const r of [...(base?.costs??[]),...(base?.missingMaterials??[])])defaults.set(r.costKey,r);
  }catch{} // A missing measurement must not overwrite an existing correction.
 }
 function clear(){
  for(const l of links)l.unbind?.();
  for(const node of nodes)node.remove();
  nodes.length=links.length=0;
 }
 function section(part,cls,sale){
  const node=el(sale?.item??quote.body,cls.startsWith('r05-entry')?'details':'div',null,cls);
  node.dataset.r05Part=part;
  if(!sale)quote.body.insertBefore(node,salePreview);
  nodes.push(node);return node;
 }
 function build(){
  for(const [part,rows] of Object.entries(items)){
   const materials=part==='materials';
   const header=el(quote.body,'div',null,'r06-column-head');
   header.dataset.r05Part=part;quote.body.prepend(header);nodes.push(header);
   for(const label of [materials?'Название':'Работа','Кол-во',materials?'Цена':'Ставка','Сумма'])el(header,'span',label);
   header.hidden=!rows.length;
   const counts=new Map();
   for(const r of rows){
    const k=key(r.name,r.unit);counts.set(k,(counts.get(k)??0)+1);
   }
   for(const r of rows){
    const k=key(r.name,r.unit);
    // Only group an unambiguous pair visually. Quantities are always independent.
    const candidates=activeMode()==='extended'&&counts.get(k)===1?
     saleItems.filter(s=>s.group===part&&key(...s.row)===k):[];
    const sale=candidates.length===1?candidates[0]:null;
    const node=section(part,'r05-entry'+(sale?' r05-linked':''),sale);
    if(materials&&r.price==null&&r.qty>0)node.dataset.missingPrice=r.costKey;
    const heading=el(node,'summary',null,'r05-heading');
    const name=el(heading,'span',r.name,'r06-name');
    const quantity=el(heading,'span',null,'r06-qty');
    const unitPrice=el(heading,'span',null,'r06-price-unit');
    const amount=el(heading,'strong',null,'r06-amount');
    const deficit=el(name,'small',null,'r06-deficit');deficit.hidden=true;
    heading.setAttribute('aria-label',r.name);
    const body=el(node,'div',null,'r06-row-detail');
    el(body,'small',materials?'Плановая закупка / расход':'Плановая зарплата');
    const grid=el(body,'div',null,'r05-grid');
    const entry={r,materials,sale,amount,quantity,unitPrice,deficit,inputs:[]};links.push(entry);
    const original=defaults.get(r.costKey);
    const state=original&&root.OtOrderPlanning.normOverrideState(order.normCostOverridesV1,original);
    if(state){
     entry.review=el(name,'small','Сверьте поправку','r05-low');
     entry.reviewText=el(body,'small',state==='stale'?'Товар или единица изменились. Прежняя поправка не применена.':
      'Старая поправка без привязки. Сверьте товар и единицу.');
    }
    for(const [col,label,value] of [[2,(materials?'В плане, ':'Объём, ')+r.unit,r.qty],
     [3,(materials?'Закупка':'Монтажнику')+', ₽/'+r.unit,r.price]]){
     const id=part+'-'+r.id+'-'+col,field=primary.get(id);
     const wrap=el(grid,'label',label);
     if(!field||!editable){el(wrap,'b',value==null?'—':num(value));continue;}
     const input=el(wrap,'input');
     input.inputMode='decimal';input.dataset.r05Field=id;
     input.setAttribute('aria-label',label+' · '+r.name);
     input.placeholder=field.input.placeholder||'—';
     input.oninput=()=>{field.resetNorm=false;field.input.value=input.value;refresh();};
     const prop=col===2?'qty':'price';
     const base=defaults.get(field.key),allowReset=base&&(state==='stale'?col===2:Object.hasOwn(order.normCostOverridesV1.changes[field.key]??{},prop));
     let reset;
     if(allowReset){
      reset=button(body,state==='stale'?'Убрать прежнюю поправку':col===2?'Вернуть количество по норме':'Вернуть цену из расчёта',()=>{
       field.resetNorm=!field.resetNorm;
       field.input.value=field.resetNorm?(base[prop]==null?'':root.OtOrderPlanning.quoteDecimal(base[prop])):field.input.defaultValue;
       refresh();
      });
      reset.className='r05-reset';reset.dataset.label=reset.textContent;
     }
     entry.inputs.push({field,input,reset,stale:state==='stale'});
    }
    const plan=entry.inputs.find(i=>i.field.col===2);
    const sold=sale?.item.querySelector('[data-cc-field="quote-'+sale.index+'-2"]');
    if(plan&&sold&&plan.field.input.value===sold.value){
     const label=el(body,'label',null,'r05-link');
     const same=el(label,'input');same.type='checkbox';
     el(label,'span','Одинаковый объём в плане и КП');
     same.onchange=()=>{
      if(same.checked){sold.value=plan.field.input.value;refresh();}
     };
     const copyToPlan=()=>{
      if(!same.checked)return;
      plan.field.resetNorm=false;plan.field.input.value=sold.value;
     };
     const copyToSale=()=>{if(same.checked)sold.value=plan.input.value;};
     sold.addEventListener('input',copyToPlan,true);
     plan.input.addEventListener('input',copyToSale,true);
     entry.unbind=()=>sold.removeEventListener('input',copyToPlan,true);
     entry.pair={plan,sold,same};
    }
    entry.basis=el(body,'small');
    if(materials)entry.stock=el(body,'small',null,'r05-stock');
    if(sale){
     entry.delta=el(body,'small');
     const go=button(body,'К позиции КП',()=>{
      host.querySelector('[data-r06-section=quote]').click();
      sale.compact.open=true;
      sale.compact.querySelector('summary').focus({preventScroll:true});
      sale.item.scrollIntoView({block:'center'});
     });
     go.className='r06-to-quote';
    }
   }
   if(materials&&rows.length&&editable)procure(section(part,'r05-request'));
  }
 }
 function sync(q){
  // Shared stock covers repeated positions only once, including alternative units.
  const totals=new Map();
  for(const entry of links){
   if(!entry.materials)continue;
   const field=entry.inputs.find(i=>i.field.col===2)?.field;
   const qty=field?field.row[2]:entry.r.qty;
   const info=stock?.lookup({...entry.r,qty});
   entry.info=info;
   if(!info?.materialId||!info.unitFactor)continue;
   const acc=totals.get(info.materialId)??{n:0,demand:0};
   acc.n++;acc.last=entry;acc.demand+=qty/info.unitFactor;totals.set(info.materialId,acc);
  }
  for(const entry of links){
   const {r,materials,amount,inputs,sale}=entry;
   let qty=r.qty,price=r.price,manual=false,corrected=false;
   for(const {field,input,reset,stale} of inputs){
    const orig=field.input;
    if(input.value!==orig.value)input.value=orig.value;
    const bad=orig.getAttribute('aria-invalid')==='true';
    input.setAttribute('aria-invalid',String(bad));
    if(reset){
     reset.textContent=field.resetNorm?'Отменить возврат':reset.dataset.label;
     if(stale)reset.hidden=inputs.some(i=>i.field.input.value!==i.field.input.defaultValue);
    }
    const override=!field.resetNorm&&(orig.value!==orig.defaultValue||!!reset&&!stale);
    if(field.col===2){qty=bad?null:field.row[2];corrected=override;}
    else{price=bad?null:field.row[3];manual=override;}
   }
   if(entry.pair&&entry.pair.plan.field.input.value!==entry.pair.sold.value)entry.pair.same.checked=false;
   const combined=totals.get(entry.info?.materialId);
   // Report one total in the base unit, on the last row for this material.
   const grouped=combined?.n>1;
   const unit=grouped?baseUnits.get(entry.info.materialId):r.unit;
   const a=grouped?stock.lookup({...r,unit,qty:combined.demand}):entry.info;
   const source=inputs.some(i=>i.field.col===3&&i.field.resetNorm)?a?.source:r.priceSource;
   if(entry.review)entry.review.hidden=entry.reviewText.hidden=inputs.some(i=>i.field.resetNorm||i.field.input.value!==i.field.input.defaultValue);
   const label=qty===0?'Исключено из плана':price==null?'Нужна цена':manual?'Цена вручную':imported?'Цена из сметы':
    ({warehouse:'Средневзвешенная цена склада',order:'Закупка по заказу',manual:'Цена вручную',catalog:'Расценка сметы'})[source]??'Цена сметы';
   entry.basis.textContent=materials?[corrected?'Количество вручную':r.costKey?.startsWith('measured:')?'По замеру · нет нормы':r.costKey&&!r.costKey.startsWith('added:')?'По норме':'',label].filter(Boolean).join(' · '):
    imported?'Зарплата по смете':'Зарплата по плану';
   if(a){
    const line=entry.stock;
    line.classList.toggle('r05-low',a.deficit>0);
    const show=n=>num(n)+' '+unit;
    line.textContent=a.available==null?a.reason:(grouped?'По всем строкам · ':'')+[
     (a.direct?'По заказу ':'На складе ')+show(a.available),
     a.consumed?'выдано '+show(a.consumed):'',a.incoming?'ожидается '+show(a.incoming):'',
     a.deficit===0?'хватает':'',
     a.supplier?'Поставщик · '+a.supplier:''
    ].filter(Boolean).join(' · ');
   }
   entry.quantity.textContent=qty==null?'—':root.OtOrderPlanning.quoteDecimal(qty)+' '+r.unit;
   entry.unitPrice.textContent=price==null?'—':rub(price);
   const inactive=archived.has(a?.materialId);
   const shortage=materials&&!inactive&&a?.deficit>0&&(!grouped||combined.last===entry);
   const unlinked=materials&&qty>0&&a&&(!a.materialId||inactive);
   entry.deficit.hidden=!shortage&&!unlinked;
   entry.deficit.textContent=shortage?(grouped?'Общий дефицит ':'Дефицит ')+num(a.deficit)+' '+unit:
    inactive?'В архиве':unlinked?'Нет связи со складом':'';
   amount.textContent=materials&&qty===0?'0 ₽':'—';
   if(sale)entry.delta.textContent='';
   if(price==null||qty==null)continue;
   try{
    const cents=root.OtOrderShared.lineCents(qty,price);
    amount.textContent=rub(cents/100);
    if(q&&sale){
     const gross=root.OtOrderShared.lineCents(sale.row[2],sale.row[3]);
     entry.delta.textContent='Разница до прочих затрат  '+rub((gross-cents)/100);
    }
   }catch{} // The existing form reports validation errors and blocks saving.
  }
 }
 function summary(p){
  resultLabel.textContent=p.incomplete?'Расчёт неполный':p.profit==null?'Затраты':'Плановая прибыль';
  profit.textContent=p.incomplete?'—':rub(p.profit??p.cost);
  profit.classList.toggle('r05-negative',p.profit<0);
  materials.textContent=rub(p.materials);
  wages.textContent=rub(p.labour);
  margin.textContent=p.incomplete?'—':pct(p.margin);
  bar.hidden=p.incomplete||!(p.revenue>0)||p.profit==null||p.profit<0;
  if(!bar.hidden){
   const m=100*(p.materials??0)/p.revenue;
   const w=m+100*(p.labour??0)/p.revenue;
   const other=100-p.margin;
   bar.style.background='linear-gradient(to right,#ecac59 '+m+'%,#8eaee8 '+m+'% '+w+'%,#727982 '+w+'% '+other+'%,#60dbb6 '+other+'%)';
  }
 }
 build();
 return {build,clear,sync,summary,pricing,hasGroup:part=>!!items[part]?.length};
}
root.OtR05Calculator={mount};
})(globalThis);
