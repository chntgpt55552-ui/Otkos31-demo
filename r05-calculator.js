// R05 shares the calculation card's working copy, validators and single explicit Save.
(function(root){
'use strict';
function mount({host,order,quote,saleSummary,saleItems,salePreview,fields,groups,missing,
 editable,imported,variant,variantFor,el,button,procure,rub,num,pct,refresh,activeMode}){
 if(!saleSummary||!salePreview)return;
 const stock=root.OtR05Materials?.snapshot(order);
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
 const title=el(breakdown,'summary');title.append(saleSummary.label);
 breakdown.append(columns);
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
   for(const label of ['Название','Кол-во','Цена','Сумма'])el(header,'span',label);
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
     const base=defaults.get(field.key),allowReset=base&&Object.hasOwn(order.normCostOverridesV1.changes[field.key]??{},prop);
     let reset;
     if(allowReset){
      reset=button(body,col===2?'Вернуть количество по норме':'Вернуть цену из расчёта',()=>{
       field.resetNorm=!field.resetNorm;
       field.input.value=field.resetNorm?(base[prop]==null?'':root.OtOrderPlanning.quoteDecimal(base[prop])):field.input.defaultValue;
       refresh();
      });
      reset.className='r05-reset';reset.dataset.label=reset.textContent;
     }
     entry.inputs.push({field,input,reset});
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
    if(sale)entry.delta=el(body,'small');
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
   acc.n++;acc.demand+=qty/info.unitFactor;totals.set(info.materialId,acc);
  }
  for(const entry of links){
   const {r,materials,amount,inputs,sale}=entry;
   let qty=r.qty,price=r.price,manual=false,corrected=false;
   for(const {field,input,reset} of inputs){
    const orig=field.input;
    if(input.value!==orig.value)input.value=orig.value;
    const bad=orig.getAttribute('aria-invalid')==='true';
    input.setAttribute('aria-invalid',String(bad));
    if(reset)reset.textContent=field.resetNorm?'Отменить возврат':reset.dataset.label;
    const override=!field.resetNorm&&(orig.value!==orig.defaultValue||!!reset);
    if(field.col===2){qty=bad?null:field.row[2];corrected=override;}
    else{price=bad?null:field.row[3];manual=override;}
   }
   if(entry.pair&&entry.pair.plan.field.input.value!==entry.pair.sold.value)entry.pair.same.checked=false;
   const combined=totals.get(entry.info?.materialId);
   const a=combined?.n>1?stock.lookup({...r,qty:combined.demand*entry.info.unitFactor}):entry.info;
   const source=inputs.some(i=>i.field.col===3&&i.field.resetNorm)?a?.source:r.priceSource;
   const label=price==null?'Нужна цена':manual?'Цена вручную':imported?'Цена из сметы':
    ({warehouse:'Средневзвешенная цена склада',order:'Закупка по заказу',manual:'Цена вручную',catalog:'Расценка сметы'})[source]??'Цена сметы';
   entry.basis.textContent=materials?[corrected?'Количество вручную':r.costKey&&!r.costKey.startsWith('added:')?'По норме':'',label].filter(Boolean).join(' · '):
    imported?'Зарплата по смете':'Зарплата по плану';
   if(a){
    const line=entry.stock;
    line.classList.toggle('r05-low',a.deficit>0);
    const show=n=>num(n)+' '+r.unit;
    line.textContent=a.available==null?a.reason:(combined?.n>1?'По всем строкам · ':'')+[
     (a.direct?'По заказу ':'На складе ')+show(a.available),
     a.consumed?'выдано '+show(a.consumed):'',a.incoming?'ожидается '+show(a.incoming):'',
     a.deficit==null?'':a.deficit>0?'дефицит '+show(a.deficit):'хватает'
    ].filter(Boolean).join(' · ');
   }
   entry.quantity.textContent=qty==null?'—':root.OtOrderPlanning.quoteDecimal(qty)+' '+r.unit;
   entry.unitPrice.textContent=price==null?'—':rub(price);
   const shortage=materials&&a?.deficit>0;
   entry.deficit.hidden=!shortage;
   entry.deficit.textContent=shortage?'Дефицит '+num(a.deficit)+' '+r.unit:'';
   amount.textContent='—';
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
 return {build,clear,sync,summary,hasGroup:part=>!!items[part]?.length};
}
root.OtR05Calculator={mount};
})(globalThis);
