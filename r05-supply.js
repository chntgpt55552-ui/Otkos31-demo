// R05 — supplier requests for the remaining quantities in the saved plan.
(function(root){
'use strict';
const qty=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:9});
const rub=n=>n.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
const round=n=>Math.round(n*1e9)/1e9;
const stale='План, остатки или цены изменились. Откройте закупку заново.';
function suppliers(d){
 return root.otDirectoryAPI.values('counterparty',(d.partyProfiles||[]).map(p=>p.name))
  .filter(n=>!root.otDirectoryAPI.archived(d,'counterparty',n));
}
function offer(d,supplier,materialId,unit){
 const offers=Array.isArray(d.purchaseOffers)?d.purchaseOffers:[];
 return offers.find(o=>o.materialId===materialId&&o.unit===unit&&o.supplier===supplier);
}
// Merge plan rows before applying stock, incoming deliveries and consumption.
// Otherwise the same remainder could cover two rows or be purchased twice.
function needsFor(order,rows){
 const snapshot=root.OtR05Materials.snapshot(order);
 const {d,items}=root.otMaterialCore.read();
 // Keep the row identity until rendering. Equal names can use incompatible units.
 const grouped=new Map(),excluded=new Set(),needs=[];
 for(const row of rows){
  if(row.qty===0||row.kind==='materialPlan'&&!root.OtR05Materials.openPlan(row,order))continue;
  const info=snapshot.lookup(row);
  const item=items.find(m=>m.id===info.materialId);
  if(!item||root.otDirectoryAPI.archived(d,'material',item.id)||
     !Number.isFinite(info.unitFactor)||info.unitFactor<=0||!Number.isFinite(row.qty)||row.qty<0||
     !Number.isFinite(info.deficit)){
   excluded.add(row);continue;
  }
  const group=grouped.get(item.id);
  if(!group){
   grouped.set(item.id,{item,row,rows:[row],info,qty:row.qty,base:row.qty/info.unitFactor});
  }else{
   if(!!group.info.direct!==!!info.direct)throw Error('Разные способы закупки для одного материала. Проверьте справочник.');
   group.rows.push(row);
   group.base+=row.qty/info.unitFactor;
   group.qty=group.row.unit===row.unit&&group.qty!==null?group.qty+row.qty:null;
  }
 }
 for(const {item,row,rows:members,info,base,qty} of grouped.values()){
  const unit=qty===null?item.unit:row.unit;
  const plan=round(qty??base);
  const s=snapshot.lookup({...row,materialId:item.id,unit,qty:plan});
  const u=root.otMaterialCore.units(item).find(x=>x.name===unit);
  if(!u||s.materialId!==item.id||u.factor!==s.unitFactor||!Number.isFinite(s.deficit)){
   for(const member of members)excluded.add(member);
   continue;
  }
  if(!(s.deficit>0))continue;
  needs.push({id:item.id,name:item.name,unit,factor:u.factor,plan,direct:!!info.direct,
    deficit:round(s.deficit),incoming:s.incoming,available:s.available,step:u.step});
 }
 return {d,items,needs,excluded,unlinked:[...excluded].map(r=>r.name)};
}
const terms=o=>[o?.price??null,o?.discount??0,o?.mode??'percent'];
const signature=(need,o)=>JSON.stringify([need,terms(o)]);
function validate(need,qty,price,discount,mode){
 if(!Number.isFinite(qty)||qty<=0||qty>need.deficit)throw Error('Укажите количество больше нуля, до '+qtyText(need)+'.');
 if(need.step>0&&Math.abs(qty/need.step-Math.round(qty/need.step))>1e-7)
  throw Error('Допустимый шаг количества: '+need.step+' '+need.unit+'.');
 if(!Number.isFinite(price)||price<0)throw Error('Укажите цену поставщика.');
 return root.otPurchaseAmount(qty,price,discount,mode);
}
function qtyText(n){return qty(n.deficit)+' '+n.unit;}
// Receipt/payment are always separate operations. The order reference identifies
// direct costs without treating the purchase as an order expense or stock issue.
function append({order,rows,request,journal}){
 const {d,items,needs}=needsFor(order,rows);
 const {supplier,account,location,requestId,selected}=request;
 if(!suppliers(d).includes(supplier))throw Error('Выберите действующего поставщика.');
 if(!root.otAccountRegistry.options().some(a=>a.id===account))throw Error('Выберите счёт оплаты.');
 if(typeof location!=='string'||!location.trim()||location.trim().startsWith('prepared:'))throw Error('Укажите место хранения.');
 if(!Array.isArray(selected)||!selected.length)throw Error('Выберите позиции для закупки.');
 const date=new Date().toLocaleDateString('sv-SE');
 const lines=selected.map(line=>{
  const n=needs.find(v=>v.id===line.id);
  if(!n)throw Error(stale);
  const o=offer(d,supplier,n.id,n.unit);
  if(signature(n,o)!==line.signature)throw Error(stale);
  const [,discountValue,discountMode]=terms(o);
  const {qty,price}=line;
  const amount=validate(n,qty,price,discountValue,discountMode);
  const t={id:crypto.randomUUID(),kind:'purchase',group:'Закупка материалов',article:'Основные материалы',
    procurementOrderIdV1:String(order.id),...(n.direct?{direct:true}:{}),qty,unit:n.unit,price,...amount,discountMode,discountValue,
    account,location:location.trim(),counterparty:supplier,date,done:false,paid:false,origin:'Заявка'};
  return Object.assign(t,root.otMaterialCore.bind(t,n.id,null));
 });
 // The shared guard compares quantities in the material's base units.
 // An open plan in an unknown unit was excluded by coverage. Recheck
 // only this order's selected products without those incompatible plans.
 // Keep all stock movements, historic conversions and the journal itself.
 const selectedItems=new Map(lines.map(t=>[t.materialId,items.find(m=>m.id===t.materialId)]));
 const checkRows=journal.filter(t=>{
  if(t.kind!=='materialPlan'||String(t.orderId)!==String(order.id)||t.materialFactor!=null)return true;
  const item=selectedItems.get(t.materialId);
  return !item||root.otMaterialCore.units(item).some(u=>u.name===t.unit);
 });
 const checked={rows:needs.map(n=>({id:n.id,deficit:n.deficit/n.factor})),issues:root.otPurchaseNeeds(checkRows,items).issues};
 return root.OtCutStock.purchaseGroup({journal,needs:checked,requestId,supplier,lines,
  baseQuantity:t=>root.otMaterialCore.convert(items.find(m=>m.id===t.materialId),t.qty,t.unit)});
}
const el=(parent,tag,text,cls)=>{
 const n=document.createElement(tag);parent.append(n);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
function field(host,title,tag='input'){
 const n=el(el(host,'label',title),tag);
 n.setAttribute('aria-label',title);return n;
}
function numeric(host,title,initial=''){
 const f=field(host,title);f.inputMode='decimal';f.value=String(initial).replace('.',',');return f;
}
const parse=input=>{
 const raw=input.value.trim().replace(',','.');
 return /^(?:\d+\.?\d*|\.\d+)$/.test(raw)?Number(raw):NaN;
};
// Directory creation is a separate confirmation. Do not equate products
// by similar spelling, alternate units or a missing historical ID.
function linkControls({order,rows,fresh,onSaved}){
 let snapshot;
 try{snapshot=needsFor(order,rows);}catch{return;}
 const {items,unlinked,d,excluded}=snapshot;
 if(!unlinked.length)return;
 const expected=JSON.stringify(d);
 const normalize=root.OtOrderPlanning.planKeys.key;
 const groups=new Map();
 for(const r of rows){
  if(!(r.qty>0)||!excluded.has(r))continue;
  const key=normalize(r.name);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return parent=>{
  const control=el(parent,'button','Связать со складом · '+unlinked.length,'cc-link r05-procure');
  control.type='button';control.dataset.stockLink='';
  control.onclick=()=>show(control);
 };
 function show(control){
  if(!control.isConnected||control.disabled||!root.otSupplyCardActive(order.id))return;
  const dialog=document.createElement('dialog');
  dialog.className='oc-picker r05-supply';dialog.setAttribute('aria-label','Связь со складом');
  document.body.append(dialog);
  let saved=false;
  dialog.onclose=()=>{dialog.remove();if(saved&&root.otSupplyCardActive(order.id))onSaved?.();};
  el(dialog,'h3','Связь со складом');
  el(dialog,'small','Проверьте названия и единицы. Выбранные позиции добавятся в общий справочник без прихода и оплаты.');
  const choices=[];
  for(const [key,group] of groups){
   const {name,unit}=group[0];
   const existing=items.find(m=>normalize(m.name)===key);
   const conflict=group.some(r=>r.name!==name||r.unit!==unit||r.materialId!=null);
   const special=group.some(r=>root.OtR05Materials.directMaterial(r));
   if(existing||conflict||special||!key||!unit?.trim()||unit==='сумма'){
    const why=existing&&root.otDirectoryAPI.archived(d,'material',existing.id)?'в архиве':
      special?'проверьте норму и декор для закупки под заказ':'сверьте название и единицу в справочнике';
    el(dialog,'p',name+' · '+unit+' — '+why+'.');
    continue;
   }
   const label=el(dialog,'label',null,'r05-include');
   const input=el(label,'input');input.type='checkbox';input.checked=true;
   label.append(name+' · '+unit);
   choices.push({input,name,unit});
  }
  if(choices.length){
   el(dialog,'small','До приёмки средневзвешенной цены нет. Для расчёта примите закупку или укажите цену вручную. Сохранённое КП не изменится.');
   if(order.status==='В работе')el(dialog,'small','Для уже переданного заказа проверьте и подтвердите обновление плана в ходе работ. Проведённые этапы не меняются.');
  }
  const error=el(dialog,'output');error.setAttribute('role','alert');
  if(choices.length){
   const save=el(dialog,'button','Добавить в справочник','r05-submit');
   dialog.onchange=()=>{save.disabled=!choices.some(x=>x.input.checked);};
   save.onclick=()=>{
    if(saved||!dialog.open||!dialog.isConnected)return;
    try{
     if(!root.otSupplyCardActive(order.id)||!control.isConnected||control.disabled||!root.otCalculationCard.editable(order)||fresh&&!fresh())
      throw Error('Заказ изменился. Откройте расчёт заново.');
     root.otMaterialCore.addMaterials(choices.filter(x=>x.input.checked),expected);
     saved=true;dialog.close();
    }catch(e){error.textContent=e.message;}
   };
  }
  if(choices.length<groups.size)el(dialog,'button','Открыть справочник').onclick=()=>{
   dialog.close();root.otOpenMaterials();
  };
  el(dialog,'button','Отмена').onclick=()=>dialog.close();
  dialog.showModal();
 }
}
function open({order,rows,fresh,onSaved}){
 if(!root.otSupplyCardActive(order.id))return;
 const dialog=document.createElement('dialog');
 dialog.className='oc-picker r05-supply';dialog.setAttribute('aria-label','Закупка по дефициту');
 document.body.append(dialog);
 let completed=false;
 dialog.onclose=()=>{dialog.remove();if(completed&&root.otSupplyCardActive(order.id))onSaved?.();};
 const close=()=>dialog.close();
 const cancel=(node,label)=>{el(node,'button',label).onclick=close;};
 el(dialog,'h3','Закупка по дефициту');
 const check=()=>{
  if(!dialog.isConnected||!root.otSupplyCardActive(order.id)||!root.otCalculationCard.editable(order)||fresh&&!fresh())
   throw Error('Откройте актуальную карточку заказа.');
 };
 try{
  check();
  const {d,needs,unlinked,excluded}=needsFor(order,rows);
  el(dialog,'small',order.name+' · учтены остатки и ожидаемые поставки.');
  if(unlinked.length)el(dialog,'small','Проверьте материал и единицу в справочнике. В заявку не входят '+[...excluded].map(r=>r.name+' · '+(Number.isFinite(r.qty)?qty(r.qty)+' ':'')+(r.unit||'без единицы')).join(', ')+'.');
  if(!needs.length){
   el(dialog,'p',unlinked.length?'Нет подтверждённых позиций для закупки.':'Дефицита нет.');cancel(dialog,'Закрыть');
  }else{
   const requestId=crypto.randomUUID(),parties=suppliers(d);
   const party=field(dialog,'Поставщик','select');
   party.add(new Option('Выберите поставщика',''));
   for(const name of parties)party.add(new Option(name,name));
   // Use the same counterparty editor as the warehouse. Selecting a
   // supplier must not silently turn the customer into a supplier.
   el(dialog,'button','+ Поставщик').onclick=()=>{
    if(!dialog.open)return;
    try{
     check();
     const name=root.prompt('Название поставщика')?.trim();
     if(!name)return;
     const directory=root.otDirectoryAPI;
     if(directory.archived(directory.read(),'counterparty',name))throw Error('Сначала восстановите контрагента из архива.');
     const choose=selected=>{
      if(!dialog.open)return;
      if(![...party.options].some(o=>o.value===selected))party.add(new Option(selected,selected));
      party.value=selected;party.onchange();
     };
     const existing=suppliers(directory.read()).find(v=>v.trim().toLowerCase()===name.toLowerCase());
     if(existing)choose(existing);
     else directory.editParty(name,()=>choose(name));
    }catch(error){msg.textContent=error.message;}
   };
   const options=el(dialog,'details');
   el(options,'summary','Счёт и место хранения');
   const account=field(options,'Счёт оплаты','select');
   for(const a of root.otAccountRegistry.options())account.add(new Option(a.name,a.id));
   const location=field(options,'Место хранения');location.value='Основной склад';
   const inputs=needs.map(n=>{
    const row=el(dialog,'section',null,'r05-request-line');
    const label=el(row,'label',null,'r05-include');
    const include=el(label,'input');include.type='checkbox';include.checked=true;label.append(n.name);
    el(row,'small',(n.direct?'Под заказ · ':'')+'План '+qty(n.plan)+' '+n.unit+' · к закупке '+qtyText(n));
    const grid=el(row,'div',null,'r05-request-grid');
    return {n,include,units:numeric(grid,'Количество',n.deficit),price:numeric(grid,'Цена, ₽'),info:el(row,'small')};
   });
   const footer=el(dialog,'footer');
   const total=el(footer,'strong'),msg=el(footer,'output');msg.setAttribute('role','status');
   el(footer,'small','Без оплаты и получения. Отправки поставщику нет.');
   const actions=el(footer,'div',null,'r05-request-grid');
   cancel(actions,'Отмена');
   const save=el(actions,'button','Создать заявку','r05-submit');
   const refresh=()=>{
    save.disabled=true;msg.textContent='';
    let cents=0,invalid=false;
    const selected=[],copyLines=[];
    for(const {n,include,units,price,info} of inputs){
     units.disabled=price.disabled=!include.checked;
     info.textContent='';
     if(!include.checked)continue;
     const o=offer(d,party.value,n.id,n.unit),[,discount,mode]=terms(o);
     try{
      const amount=validate(n,parse(units),parse(price),discount,mode);
      cents+=Math.round(amount.amount*100);
      info.textContent=(discount?'Скидка '+discount+(mode==='percent'?'%':' ₽')+' · ':'')+rub(amount.amount);
      selected.push({id:n.id,qty:parse(units),price:parse(price),signature:signature(n,o)});
      copyLines.push(n.name+' — '+qty(parse(units))+' '+n.unit+' — '+rub(amount.amount));
     }catch(e){invalid=true;info.textContent=party.value?e.message:'';}
    }
    total.textContent='Итого '+(invalid?'—':rub(cents/100));
    if(completed)return;
    if(!party.value){msg.textContent='Выберите поставщика.';return;}
    if(invalid)return;
    if(!selected.length){msg.textContent='Выберите материалы.';return;}
    save.disabled=false;
    const request={requestId,supplier:party.value,account:account.value,location:location.value.trim(),selected};
    const text=['Заявка поставщику '+request.supplier,...copyLines,total.textContent].join('\n');
    return {request,text};
   };
   // Opening the same supplier again must not replace prices already entered.
   let pricedFor=party.value;
   party.onchange=()=>{
    if(pricedFor===party.value){refresh();return;}
    pricedFor=party.value;
    for(const {n,price} of inputs){
     const o=offer(d,party.value,n.id,n.unit);
     price.value=o?String(o.price).replace('.',','):'';
    }
    refresh();
   };
   dialog.addEventListener('input',refresh);
   save.onclick=()=>{
    if(!dialog.open)return;
    const draft=refresh();if(!draft)return;
    const {request,text}=draft;
    save.disabled=true;
    try{
     check();root.otAddR05Purchase({orderId:order.id,request});completed=true;
     dialog.replaceChildren();el(dialog,'h3','Заявка создана');
     el(dialog,'p',request.supplier+' · '+request.selected.length+' поз. · '+total.textContent);
     el(dialog,'small','Заявка в разделе «Склад» → «Закупки». Получение и оплату отметьте отдельно.');
     const copy=el(dialog,'button','Скопировать заявку','r05-submit');
     copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(text);copy.textContent='Заявка скопирована';}
      catch{
       const content=field(dialog,'Текст заявки','textarea');
       content.value=text;content.readOnly=true;content.rows=6;content.style.width='100%';
       copy.remove();content.focus();content.select();
      }
     };
     cancel(dialog,'Готово');dialog.querySelector('button').focus();
    }catch(error){msg.textContent=error.message;save.disabled=false;}
   };
   refresh();
  }
 }catch(e){el(dialog,'p',e.message);cancel(dialog,'Закрыть');}
 dialog.showModal();
}
root.OtR05Supply={open,append,needsFor,linkControls};
})(window);
