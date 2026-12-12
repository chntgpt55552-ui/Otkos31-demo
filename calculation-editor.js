'use strict';
// Detached line editor. Derived norm keys and imported work links never change identity.
window.otCalculationEditor=function({order,kind,variant,draft,source,sourceFor,save,packet}){
 const model=window.OtOrderPlanning;
 const sales=kind==='quote',imported=Array.isArray(order.importedCostsV1);
 const manual=!sales&&!imported&&!variant;
 const config=model.terms(order.importedTermsV1??order.calculationV1?.terms);
 const quote=structuredClone(draft||{mode:'simple',simple:[],extended:[],fee:config.fee,vat:config.vat});
 const mode=quote.mode;
 quote.vat??=config.vat;quote.fee??=config.fee;
 const assigned=sales&&mode==='extended'&&!!quote.customerFormV1;
 const dialog=document.createElement('dialog');dialog.id='cc-editor';
 const el=(parent,tag,text='',cls='')=>{
  const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n;
 };
 const button=(p,title,click)=>{const b=el(p,'button',title);b.type='button';b.onclick=click;return b;};
 const money=v=>v==null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
 const title=sales?'Редактор строк КП':'Редактор материалов';
 dialog.setAttribute('aria-label',title);
 const head=el(dialog,'header');
 el(head,'strong',title);button(head,'Закрыть',()=>dialog.close());
 const intro=el(dialog,'article');
 el(intro,'small',sales?'Черновик · '+(mode==='extended'?'расширенное':'простое')+' КП. Сохранённые редакции не изменятся.':
  manual?'Ручная ведомость до замера. В смету автоматически не включается.':
  'Только план заказа. Количество 0 исключает нормативную позицию из закупки. Справочник и склад не меняются.');
 if(assigned)el(intro,'p','Строки связаны с группами КП. Для изменения состава используйте редактор версий и назначений.');
 const catalog=el(intro,'select');catalog.setAttribute('aria-label','Добавить из справочника');
 catalog.add(new Option('Из справочника…',''));
 const items=[];
 try{
  for(const a of packet.catalog())items.push([a.name,a.unit,a.purchasePrice,a.salePrice]);
 }catch{el(intro,'small','Справочник недоступен.');}
 for(const a of order.importedCatalogV1||[])if(Array.isArray(a))items.push(a);
 for(const [i,a] of items.entries()){
  const price=a[sales?3:2];
  catalog.add(new Option(a[0]+' · '+a[1]+' · '+(Number.isFinite(price)?money(price):'цена не задана'),String(i)));
 }
 catalog.disabled=assigned||!items.length;
 const list=el(dialog,'div'),foot=el(dialog,'footer');
 const status=el(foot,'div');status.setAttribute('role','status');
 const controls=el(foot,'div','','cc-pair');
 const rows=[],originalIds=new Set(),mapped=new Set();
 const readNumber=v=>/^(?:\d+[.,]?\d*|[.,]\d+)$/.test(v.trim())?Number(v.trim().replace(',','.')):NaN;
 const add=button(controls,sales?'＋ Позиция':'＋ Материал',()=>append(['','шт.',1,null],{},true));add.disabled=assigned;
 const commit=button(controls,sales?'Сохранить черновик КП':'Сохранить материалы',()=>{
  try{
   const {patch}=calculate();
   if(!packet.fresh())throw Error('Заказ изменился. Откройте карточку заново.');
   save(patch);dialog.close();
  }catch(e){status.textContent=e.message;}
 });
 commit.className='cc-primary';
 function append(a,meta={},focus=false){
  const node=el(list,'article');
  const row={...meta,node,fields:[]};rows.push(row);
  const title=el(node,'div','','cc-pair'),total=el(title,'strong');
  if(!meta.norm&&!assigned){
   const remove=button(title,'Убрать',()=>{rows.splice(rows.indexOf(row),1);node.remove();refresh();});
   remove.dataset.remove='';
  }else if(meta.norm)el(title,'small','По норме');
  const field=(p,label,v,numeric)=>{
   const l=el(p,'label',label),f=el(l,'input');f.maxLength=numeric?24:200;
   f.value=v==null?'':numeric?String(v).replace('.',','):v;
   if(numeric)f.inputMode='decimal';
   if(!numeric&&meta.norm)f.readOnly=true;
   row.fields.push(f);
  };
  field(node,'Наименование',a[0],false);
  const grid=el(node,'div','','cc-grid');
  field(grid,'Единица',a[1],false);field(grid,'Количество',a[2],true);
  field(node,sales?'Цена продажи, ₽':'Цена закупки, ₽',a[3],true);
  row.total=total;
  if(focus){refresh();row.fields[0].focus();node.scrollIntoView({block:'center'});}
 }
 catalog.onchange=()=>{
  const a=items[Number(catalog.value)];if(!a||catalog.value==='')return;
  const price=a[sales?3:2];append([a[0],a[1],1,Number.isFinite(price)?price:null],{},true);catalog.value='';
 };
 if(sales)(quote[mode]||[]).forEach(a=>append(a));
 else if(manual)for(const a of order.materialsDraftV1||[])append([a.name,a.unit,a.qty,a.price]);
 else{
  const group=model.calculationCostGroups(source).groups.find(g=>g.id==='materials');
  for(const a of group.rows){
   const key=variant?.costs[a.id]?.costKey;
   if(imported)originalIds.add(a.id);
   else if(key?.startsWith('added:'))mapped.add(key.slice(6));
   append([a.name,a.unit,a.qty,a.price],{index:a.id,norm:key&&!key.startsWith('added:')?key:null,id:key?.startsWith('added:')?key.slice(6):null});
  }
 }
 function calculate(){
  let problem='',known=0;
  const values=rows.map((r,i)=>{
   const data=r.fields.map((input,k)=>{
    const v=k<2?input.value.trim():readNumber(input.value);
    const valid=k<2?!!v:Number.isFinite(v)&&v<=1e9&&v>=0&&(k===3||r.norm||v>0);
    input.setAttribute('aria-invalid',String(!valid));
    if(!valid&&!problem)problem='Строка '+(i+1)+' · '+['укажите название','укажите единицу','проверьте количество','укажите цену'][k];
    return v;
   });
   const valid=r.fields.every(f=>f.getAttribute('aria-invalid')==='false');
   const line=valid?window.OtOrderShared.lineCents(data[2],data[3]):null;
   r.total.textContent=line==null?'Не оценено':money(line/100);known+=line??0;
   return data;
  });
  if(problem)throw Error(problem+' · известно '+money(known/100)+'. Итог неполный.');
  if(rows.length>300)throw Error('Слишком много строк');
  const patch={};
  let cost=source?.total??null;
  if(sales){
   quote[mode]=values;
   if(!values.length)throw Error('Добавьте позицию КП');
   patch.quoteDraftsV1=quote;
   if(assigned)model.customerQuoteForms(model.draftQuote({...order,...patch}),quote.customerFormV1);
  }else if(manual){
   patch.materialsDraftV1=model.materialsDraft(values.map(([name,unit,qty,price])=>({name,unit,qty,price}))).rows;
   return {patch,info:'Ручная ведомость · '+money(known/100)};
  }else if(imported){
   const lines=[],tags=[];
   const put=a=>{
    const item={name:a[0],unit:a[1]};
    if(model.importedCanSetMaterial(a))tags.push(item);
    else if(model.calculationCostGroups({rows:[{...item,amount:0}],total:0}).groups.find(g=>g.rows.length)?.id!=='materials')throw Error('Проверьте назначение позиции «'+a[0]+'». Работы и транспорт редактируются в смете.');
    lines.push(a);
   };
   order.importedCostsV1.forEach((a,i)=>{
    if(!originalIds.has(i)){lines.push(a);return;}
    const j=rows.findIndex(r=>r.index===i);
    if(j>=0)put([...values[j],...a.slice(4)]);
   });
   rows.forEach((r,i)=>{if(r.index===undefined)put(values[i]);});
   if(!lines.length)throw Error('Смета не может быть пустой');
   patch.importedCostsV1=lines;
   if(tags.length||order.importedMaterialRowsV1)patch.importedMaterialRowsV1=tags;
  }else{
   const overrides=structuredClone(order.normCostOverridesV1||{});
   overrides.changes??={};
   overrides.added=(overrides.added||[]).filter(r=>!mapped.has(r.id));
   rows.forEach((r,i)=>{
    const [name,unit,qty,price]=values[i];
    if(r.norm){
     const old=variant.costs[r.index];
     for(const k of ['price','qty'])if(old[k]!==({price,qty})[k]){
      overrides.changes[r.norm]={...overrides.changes[r.norm],[k]:({price,qty})[k]};
     }
    }else{
     r.id??=crypto.randomUUID();
     const previous=order.normCostOverridesV1?.added?.find(a=>a.id===r.id);
     overrides.added.push({...previous,id:r.id,name,unit,qty,price,category:'Материалы'});
    }
   });
   patch.normCostOverridesV1=overrides;
  }
  const next={...order,...patch};
  if(!sales)cost=sourceFor(next)?.total??null;
  const q=sales?model.draftQuote(next):model.orderQuote(next);
  const profit=q?model.savedQuoteFinance(next,q,cost).profit:null;
  return {patch,info:(sales?'Черновик КП · ':'Материалы · ')+money(known/100)+' · затраты '+money(source?.total==null?null:source.total/100)+' → '+money(cost==null?null:cost/100)+' · прибыль '+money(profit)};
 }
 function refresh(){
  try{const p=calculate();status.textContent=p.info;commit.disabled=false;}
  catch(e){commit.disabled=true;status.textContent=e.message;}
 }
 list.addEventListener('input',refresh);
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);refresh();dialog.showModal();
};
