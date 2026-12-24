(function(root){
'use strict';
const shared=root.OtOrderShared, model=root.OtOrderPlanning;
const rub=n=>n===null?'—':Number(n).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
const percent=n=>n===null?'—':Number(n).toFixed(2)+' %';
const labels=['Коммерческое предложение','Карта раскроя','Внутренний расчёт','Заявка поставщику','Справочник'];
const modes={horizontal:'Горизонтальный',vertical:'Вертикальный',mixed:'Смешанный'};
const number=(input,label)=>{
 if(input.value.trim()===''||!Number.isFinite(Number(input.value)))throw Error('Заполните поле: '+label);
 return Number(input.value);
};

// A blank, saved pair of forms can still start from the measurements.
// A single line in either form, or any previous offer, keeps the full editor.
function firstQuoteAvailable(order){
 const d=order.quoteDraftsV1;
 return !d?.simple?.length&&!d?.extended?.length&&!order.quoteVersionsV1?.length&&
  !order.preEstimate&&!order.commercialOffer;
}

// The three customer units use the same measured pieces, never purchase allowances.
function sillVolume(rows){
 if(!rows?.length||rows.some(r=>!(r.length>0&&r.depth>0&&Number.isSafeInteger(r.count)&&r.count>0)))return null;
 const sum=get=>rows.reduce((n,r)=>n+get(r)*r.count,0);
 const values={'шт.':sum(()=>1),'п/м':sum(r=>r.length)/1000,'м²':sum(r=>r.length*r.depth)/1e6};
 if(Object.values(values).some(n=>!(n>0&&Number.isFinite(n))))return null;
 const caption=Object.entries(values).map(([unit,n])=>n.toLocaleString('ru-RU',{maximumFractionDigits:9})+' '+(unit==='п/м'?'п.м.':unit)).join(' · ');
 return {values,caption};
}
const sillPrices={combined:['Подоконники','Общая цена','work'],install:['Монтаж подоконников','Монтаж','work'],
 product:['Подоконники (изделие)','Изделие','material']};

function materialsDraftPanel(parent,{initial,save,readCatalog,editable,readPreview,startPreview=false}){
 const add=(tag,label,host=parent)=>{
  const el=document.createElement(tag);el.textContent=label;host.append(el);return el;
 };
 const panel=add('details','');panel.className='material-row';panel.dataset.materialDraft='';
 const title=add('summary','Ручные материалы',panel);
 const status=add('p','',panel);status.setAttribute('role','status');status.hidden=true;
 const body=add('div','',panel);
 const announce=value=>{status.hidden=false;status.textContent=value;};
 const button=(label,fn,host=body)=>{
  const b=add('button',label,host);b.type='button';b.onclick=fn;return b;
 };
 let draft,expected=JSON.stringify(initial);
 try{draft=model.materialsDraft(initial);}catch(e){announce(e.message+' Сохранённые данные не изменены.');return panel;}
 const qty=value=>value.toLocaleString('ru-RU',{maximumFractionDigits:9});
 function draw(focusPreview=false){
  body.replaceChildren();
  const subtotal=draft.missingPrices===draft.lines.length?'цены не указаны':
   (draft.missingPrices?'по указанным ценам ':'')+rub(draft.knownTotal/100);
  title.textContent='Ручные материалы · '+draft.lines.length+(draft.lines.length?' · '+subtotal:'');
  add('p','Черновик отдельно от сметы, КП и склада. Добавляйте материалы, которых нет в расчёте.',body);
  if(readPreview&&draft.lines.length){
   const compare=button('Сравнить со сметой',preview);
   if(focusPreview)compare.focus();
  }
  if(draft.missingPrices)add('p','Без цены: '+draft.missingPrices+'. Эти строки не входят в указанную сумму.',body);
  for(const [i,row] of draft.lines.entries()){
   const line=add('div','',body);line.className='manual-material-line';
   add('strong',row.name,line);
   add('p',qty(row.qty)+' '+row.unit+' · '+(row.price===null?'Цена не указана':rub(row.price)+' за ед. · '+rub(row.amount/100)),line);
   if(editable)button('Изменить '+row.name,()=>edit(i),line);
  }
  if(editable)button('+ Материал',()=>edit(-1));
  else add('p','Редактирование недоступно для закрытого заказа.',body);
 }
 function preview(){
  body.replaceChildren();status.hidden=true;
  const view=add('section','',body);view.dataset.materialPreview='';
  const heading=add('h3','Сравнение со сметой',view);heading.tabIndex=-1;
  add('p','Отметьте материалы, чтобы увидеть затраты и прибыль при той же цене заказчику. Выбор действует только в предпросмотре.',view);
  const choices=add('div','',view),controls=[];
  const totals=add('div','',view);totals.setAttribute('aria-live','polite');
  const actions=add('div','',view);actions.className='manual-preview-actions';
  const reset=button('Снять выбор',()=>{
   refresh([]);choices.querySelector('input:not(:disabled)')?.focus();
  },actions);
  button('К списку материалов',()=>{status.hidden=true;draw(true);},actions);
  const prices={saved:'сохранённый подбор',approved:'утверждённое КП',draft:'черновик КП',legacy:'сохранённое КП'};
  const money=cents=>cents==null?'—':rub(cents/100);
  const margin=value=>value==null?'—':qty(Math.round(value*100)/100)+' %';
  function refresh(selected){
   totals.replaceChildren();
   let state;
   try{state=readPreview(selected,expected);}
   catch(error){
    choices.replaceChildren();reset.disabled=true;
    add('p','Сравнение недоступно. '+error.message,totals);return;
   }
   for(const row of state.lines){
    let control=controls[row.index];
    if(!control){
     const label=add('label','',choices);label.className='manual-preview-choice';
     const input=add('input','',label);input.type='checkbox';input.dataset.previewIndex=row.index;
     const text=add('span','',label);add('strong',row.name,text);
     control=controls[row.index]={input,note:add('small','',text)};
     input.onchange=()=>refresh(controls.flatMap(({input},index)=>input.checked?[index]:[]));
    }
    control.input.checked=row.selected;
    control.input.disabled=row.status==='duplicate'||row.status==='review';
    const note=row.status==='duplicate'?'уже в смете':row.status==='review'?'сверьте название и единицу':
     row.amount===null?'цена не указана':money(row.amount);
    control.note.textContent=qty(row.qty)+' '+row.unit+' · '+note;
   }
   reset.disabled=state.selectedCount===0;
   const fixed=add('p','Цена заказчику'+(state.priceSource?' ('+prices[state.priceSource]+')':'')+' · ',totals);
   add('strong',rub(state.price),fixed).dataset.previewMetric='price';
   if(state.priceError)add('p','Проверьте цену заказчику. '+state.priceError,totals);
   else if(state.price===null)add('p','Цена заказчику пока не определена.',totals);
   else if(state.priceSource==='legacy')add('p','В сохранённом КП нет условий для расчёта прибыли.',totals);
   const subtotal=add('p','Выбрано: '+state.selectedCount+' · '+(state.missingPrices?'по известным ценам':'затраты на выбранное')+' ',totals);
   add('strong',money(state.knownAdded),subtotal).dataset.previewMetric='knownAdded';
   if(state.missingPrices)add('p','Без цены: '+state.missingPrices+'. Для полного итога укажите закупочные цены в черновике.',totals);
   if(state.baseCost===null)add('p','Плановая себестоимость пока не определена.',totals);
   const table=add('table','',totals);table.className='manual-preview-totals';table.setAttribute('aria-label','Влияние выбора на расчёт');
   if(state.costSource)add('caption',state.costSource==='imported'?'Себестоимость по импортированной смете':'Себестоимость по замерам',table);
   const head=add('tr','',add('thead','',table));
   for(const label of ['Показатель','Сейчас','С выбором'])add('th',label,head).scope='col';
   const rows=add('tbody','',table);
   const metric=(label,beforeKey,before,afterKey,after)=>{
    const line=add('tr','',rows);add('th',label,line).scope='row';
    add('td',before,line).dataset.previewMetric=beforeKey;add('td',after,line).dataset.previewMetric=afterKey;
   };
   metric('Себестоимость','baseCost',money(state.baseCost),'nextCost',money(state.nextCost));
   metric('Прибыль','profitBefore',rub(state.before?.profit??null),'profitAfter',rub(state.after?.profit??null));
   metric('Маржинальность','marginBefore',margin(state.before?.margin),'marginAfter',margin(state.after?.margin));
  }
  refresh([]);heading.focus();
 }
 function persist(rows,message){
  const next=model.materialsDraft(rows);
  save(next.rows,expected);
  expected=JSON.stringify(next.rows);
  draft=next;draw();announce(message);title.focus();
 }
 function edit(index){
  body.replaceChildren();status.hidden=true;
  const row=draft.rows[index];
  const form=add('form','',body);form.className='manual-material-fields';form.noValidate=true;
  const heading=add('h3',row?'Изменить материал':'Добавить материал',form);
  const input=(label,value,decimal=false)=>{
   const f=add('input','',add('label',label,form));f.type='text';f.value=value??'';
   if(decimal)f.inputMode='decimal';
   else f.maxLength=200;
   return f;
  };
  const name=input('Название',row?.name),unit=input('Единица',row?.unit);
  const quantity=input('Количество',row?.qty,true),price=input('Закупочная цена за единицу, ₽',row?.price,true);
  if(!row){
   // The catalog only supplies the name and unit, never an assumed purchase price.
   let catalog=[];
   try{catalog=readCatalog();}catch(e){add('p','Справочник недоступен. Можно ввести материал вручную.',form);}
   if(catalog.length){
    const wrap=add('label','Из справочника',form);
    const select=add('select','',wrap);select.setAttribute('aria-label','Из справочника');select.add(new Option('Выбрать материал',''));
    catalog.forEach((item,i)=>select.add(new Option(item.name,String(i))));
    select.onchange=()=>{const item=catalog[select.value];if(item){name.value=item.name;unit.value=item.unit;quantity.value='';price.value='';quantity.focus();}};
    heading.after(wrap);
   }
  }
  add('small','Если цена неизвестна, оставьте поле пустым.',form);
  const decimal=(control,optional=false)=>{
   const raw=control.value.trim();
   if(optional&&!raw)return null;
   if(!/^\d+(?:[,.]\d+)?$/u.test(raw))throw Error(optional?'Введите неотрицательную цену или оставьте поле пустым.':'Введите положительное количество.');
   return Number(raw.replace(',','.'));
  };
  const apply=add('button','Сохранить позицию',form);apply.type='submit';
  form.onsubmit=event=>{
   event.preventDefault();
   try{
    const item={name:name.value,unit:unit.value,qty:decimal(quantity),price:decimal(price,true)};
    const rows=draft.rows.slice();
    if(index<0)rows.push(item);else rows[index]=item;
    persist(rows,'Позиция сохранена в черновике.');
   }catch(e){announce(e.message);}
  };
  button('Отмена',()=>{draw();status.hidden=true;title.focus();},form);
  if(row)button('Удалить позицию',()=>{
   try{persist(draft.rows.filter((_,i)=>i!==index),'Позиция удалена из черновика.');}catch(e){announce(e.message);}
  },form);
  name.focus();
 }
 if(startPreview&&readPreview&&draft.lines.length){panel.open=true;preview();}
 else draw();
 return panel;
}

function productionPanel(parent,load){
 const add=(tag,label,host=parent)=>{
  const el=document.createElement(tag);el.textContent=label;host.append(el);return el;
 };
 const panel=add('details','');
 panel.dataset.productionFinance='';
 add('summary','Себестоимость по видам работ',panel);
 const rebuild=add('button','Загрузить позиции расчёта',panel);
 rebuild.type='button';
 const form=add('div','',panel);
 const centres=[['slopes','Откосы'],['sills','Подоконники']];
 const sources=[['','Без распределения'],...centres];
 const kinds=[['','Вид затрат не указан'],['materials','Материалы'],['labour','Зарплата'],['transport','Транспорт'],['extras','Доп. расходы']];
 function select(host,label,options,value=''){
  const input=add('select','',add('label',label,host));
  input.setAttribute('aria-label',label);
  for(const [key,name] of options)input.add(new Option(name,key));
  input.value=value;
  return input;
 }
 function numeric(host,label){
  const input=add('input','',add('label',label,host));
  input.type='number';input.min='0';input.step='any';
  return ()=>input.value===''?null:number(input,label);
 }
 function section(host,name){const fold=add('details','',host);add('summary',name,fold);return fold;}
 rebuild.onclick=()=>{
  form.replaceChildren();
  try{
   const data=load();
   add('p',data.label,form);
   if(data.historic)add('p','Исторически оплаченные работы требуют сверки. В расчёт входят только позиции КП и сметы.',form);
   const commercial=section(form,'Коммерческие позиции');
   const offers=data.offers.map(({id,name,offer})=>{
    const list=section(commercial,name+' · КП '+offer.version);
    const fields=offer.rows.map(([name,unit,qty,price])=>
     select(list,name+' · '+qty+' '+unit+' × '+rub(price),sources),
    );
    return ()=>({id,offer,centres:fields.map(input=>input.value)});
   });
   const purchase=section(form,'Позиции сметы и закупки');
   const costs=data.costs.map(row=>{
    const detail=section(purchase,row.name+' · '+rub(row.amount/100));
    if(row.qty!==undefined)add('p',row.qty+' '+row.unit+' × '+rub(row.price),detail);
    const category=select(detail,'Вид затрат',kinds,row.category);
    const centre=select(detail,'Вид работ',[...sources,['common','Общие затраты']],row.centre);
    return ()=>({...row,category:category.value,centre:centre.value});
   });
   const rules=section(form,'Метраж и общие затраты');
   const metreFields=centres.map(([,label])=>numeric(rules,label+' · оплачиваемые п.м.'));
   const method=select(rules,'Распределение общих затрат',[
    ['none','Только в совместном итоге'],['meters','По метражу'],['revenue','По выручке'],
    ['equal','Поровну'],['manual','По заданным весам'],
   ],'none');
   const manual=add('div','',rules);manual.hidden=true;
   const weightFields=centres.map(([,label])=>numeric(manual,label+' · вес'));
   method.onchange=()=>{manual.hidden=method.value!=='manual';};
   const calculate=add('button','Сверить себестоимость и КП',form);calculate.type='button';
   const result=add('div','',form);result.setAttribute('role','status');
   form.oninput=()=>result.replaceChildren();
   calculate.onclick=()=>{
    result.replaceChildren();
    try{
     const current=load();
     if(JSON.stringify(data)!==JSON.stringify(current))throw Error('Источник расчёта изменился. Загрузите позиции повторно.');
     const byCentre=fields=>Object.fromEntries(centres.map(([key],i)=>[key,fields[i]()]));
     const selectedOffers=offers.map(read=>read());
     const report=model.productionFinance({
      offers:selectedOffers,costs:costs.map(read=>read()),
      expectedRevenue:data.revenue,expectedCost:data.total,metres:byCentre(metreFields),
      allocation:method.value,weights:byCentre(weightFields),
     });
     const labels=[
      ['revenue','Выручка по КП'],['materials','Материалы'],['labour','Зарплата'],
      ['transport','Транспорт'],['extras','Дополнительные расходы'],['cost','Себестоимость без комиссии'],
      ['fee','Комиссия'],['fullCost','Себестоимость с комиссией'],['profitBeforeTax','Прибыль до НДС'],
      ['vat','Включённый НДС'],['profit','Прибыль после НДС'],
     ];
     for(const [key,title] of [['total','Совместно'],...centres]){
      const {margin,unclassifiedCost,...row}=report[key];
      const block=section(result,title+' · '+rub(row.revenue/100));block.open=key==='total';
      for(const [field,label] of labels)add('p',label+' · '+rub(row[field]/100),block);
      if(unclassifiedCost)add('p','Вид затрат не указан · '+rub(unclassifiedCost/100),block);
      add('p','Маржинальность после НДС · '+percent(margin),block);
      const per=report.perMetre[key];
      if(per){
       const unit=section(block,'На погонный метр · '+per.metres.toLocaleString('ru-RU')+' п.м.');
       for(const [field,label] of [['revenue','Цена заказчику'],['costWithoutCommission','Себестоимость без комиссии'],
        ['cost','Себестоимость с комиссией'],['profit','Прибыль после НДС']])add('p',label+' · '+rub(per[field]/100),unit);
      }
     }
     if(!report.splitComplete)add('p','По видам работ показаны распределённые позиции. Осталось распределить: выручка '+rub(report.unassigned.revenue/100)+', затраты '+rub(report.unassigned.cost/100)+'.',result);
     if(!report.commercialRows.unassigned.length){
      for(const [key,title] of centres){
       const rows=report.commercialRows[key];
       if(!rows.length)continue;
       const name='КП · '+title;
       const download=add('button','Скачать '+name,result);
       download.type='button';
       download.onclick=()=>{
        try{
         if(JSON.stringify(data)!==JSON.stringify(load()))throw Error('Источник расчёта изменился. Загрузите позиции повторно.');
         const project=data.project+' · '+title;
         const q=model.quote(rows,{project,version:data.version,mode:'extended',vat:selectedOffers[0].offer.vat});
         const url=URL.createObjectURL(shared.pdfBytes(shared.renderDocumentPages({quote:q},0)));
         const link=add('a','',result);
         link.href=url;link.download=(name+' — '+data.project).replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
         link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
        }catch(e){add('p',e.message,result);}
       };
      }
     }
    }catch(e){add('p',e.message,result);}
   };
  }catch(e){add('p',e.message,form);}
 };
 return panel;
}

function open(ctx,initial){
 const d=document.createElement('dialog');
 d.className='oc-picker';
 d.dataset.orderPlanning='';
 const compactQuote=!!document.querySelector('#ot-order-card.r06');
 d.classList.toggle('r06-quote-dialog',compactQuote);
 function el(tag,text,parent=d){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  parent.append(node);return node;
 }
 const fail=e=>{status.textContent=e.message;};
 const actions=el(initial==='import'?'header':'div','');actions.className='ot-planning-nav';
 const body=el('div','');body.className='ot-planning-body';
 const status=el('p','');
 status.setAttribute('role','status');
 el('style',`
  dialog.oc-picker.r06-quote-dialog[data-order-planning][data-planning-tab=quote]:not([data-stage-price]){
   background:#090909!important;color:#f2f2f2;--line:#303030;--muted:#aaaaaa;--gold:#e6ad55;
   font:14px/1.35 system-ui;font-variant-numeric:tabular-nums;scroll-padding-block:68px 20px;
   &>.ot-planning-nav{grid-template-columns:repeat(3,minmax(0,1fr));background:#090909!important}
   &>.ot-planning-nav button[aria-pressed=true], & [hidden]{display:none!important}
   & h3{margin:8px 0;font-size:17px}
   & button,& select,& input:not([type=checkbox]),& textarea{margin:3px 0;border-radius:9px!important;min-width:0;width:100%;background:#191919!important;border-color:var(--line)!important}
   & button{font:500 14px/1.2 system-ui;color:var(--gold)!important;padding:6px 3px!important}
   & button[aria-pressed=true],& .q-actions>button:first-child{background:var(--gold)!important;color:#171717!important;font-weight:650}
   & .ot-quote-summary{margin:6px 0;padding:4px 0;background:none;color:var(--muted);font-size:13px}
   & .ot-quote-summary p{margin:2px 0}
   & .ot-quote-summary p:only-child,& .ot-quote-summary p:nth-child(2){font-size:16px;color:#75dab0;font-weight:600}
   & .ot-quote-summary[data-invalid] p:last-child{color:var(--gold)}
   & .ot-quote-summary[data-invalid=error] p:last-child{color:#ffaaa0}
   & details{margin:0;padding:0;border:0;border-bottom:1px solid var(--line);border-radius:0;background:none}
   & summary{color:#f2f2f2;font-weight:500;cursor:pointer}
   & details[open]>summary{color:var(--gold)}
   & .q-grid{display:grid;grid-template-columns:minmax(min(44%,128px),1.55fr) minmax(0,.66fr) minmax(0,.9fr) minmax(0,1.02fr);gap:4px;align-items:center;font:400 clamp(12px,3.4vw,14px)/1.28 system-ui;list-style:none;padding:7px 0;overflow-wrap:anywhere}
   & .q-grid>:first-child{word-break:normal;hyphens:manual}
   & .q-grid>:not(:first-child){text-align:right}
   & div.q-grid{color:var(--muted);font-size:11px;border-bottom:1px solid var(--line)}
   & .q-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:6px 0}
   & .q-form-switch{background:#242424;border:1px solid #303030;border-radius:12px;padding:3px;gap:4px}
   & .q-form-switch button{min-height:48px!important;margin:0;color:#cccccc!important;background:transparent!important;border:0!important}
   & .q-form-switch button[aria-pressed=true]{color:#ffcf86!important;background:#3d362b!important}
   & .q-sale label{font-size:13px;color:var(--muted)}
   & .q-sale button{color:#ffaaa0!important;background:transparent!important}
   &[open]{display:flex;flex-direction:column;overflow:hidden}
   &>.ot-planning-nav{flex:none}
   &>.ot-planning-body{min-height:0;overflow-y:auto;overscroll-behavior:contain}
   &>[role=status]:empty{display:none}
   &>[role=status]:not(:empty){flex:none;max-height:22dvh;overflow:auto;margin:0;background:#191919;color:var(--gold);padding:9px}
  }
  dialog[data-order-planning][data-stage-price]{font:15px/1.35 Arial,sans-serif;overflow-wrap:anywhere;background:#191919}
  dialog[data-stage-price] .ot-planning-nav{display:none!important}
  dialog[data-stage-price] h3{margin:0 0 12px}
  dialog[data-stage-price] :is(button,input){box-sizing:border-box;min-width:0;max-width:100%;border-radius:8px;font-size:16px}
  dialog[data-stage-price] [data-quote-draft]{border-top:1px solid #303030;padding:12px 0 6px}
  dialog[data-stage-price] label{display:grid;grid-template-columns:1fr minmax(0,48%);gap:8px;align-items:center;color:#cccccc;margin-top:6px}
  @media(max-height:700px){
   dialog[data-stage-price] .ot-planning-body h3{margin-bottom:5px}
   dialog[data-stage-price] .ot-planning-body [data-quote-draft]{padding:6px 0}
   dialog[data-stage-price] .ot-planning-body [data-quote-draft] input[readonly]{min-height:28px;height:28px;padding-block:2px}
  }
  dialog[data-stage-price] label select{min-width:0;width:100%;margin:0;padding:5px;border:1px solid #505050;background:#101010;color:#eee;font-size:15px;min-height:48px;border-radius:8px}
  dialog[data-stage-price] [data-quote-draft] small{display:block;color:#ced5d3;margin:6px 0;font-size:13px}
  dialog[data-stage-price] label input{margin:0;background:#101010;text-align:right;padding:8px}
  dialog[data-stage-price] label input[readonly]{color:#eee;background:transparent;border:0}
  dialog[data-stage-price] output{display:block;color:#83dfae;margin:4px 0 8px;font-weight:600}
  dialog[data-stage-price] [role=status]{color:#ffc5ac;margin:0}
  dialog[data-stage-price] .ot-planning-body button{margin:6px 0 0;width:100%;white-space:normal}
  dialog[data-stage-price] button[data-save-plan]{background:#e6ad55;color:#191914;font-weight:600}
  dialog[data-stage-price] .ot-planning-body>div:last-child{display:flex;gap:6px}
  dialog[data-order-planning]:is([data-planning-tab=quote],[data-planning-tab=docs])>:is(.ot-planning-nav,.ot-planning-body){
   box-sizing:border-box;min-inline-size:0;max-inline-size:100%;overflow-x:clip;overflow-wrap:anywhere
  }
  dialog[data-order-planning]:is([data-planning-tab=quote],[data-planning-tab=docs]) :is(button,input,select,fieldset,details,summary){
   box-sizing:border-box;min-inline-size:0;max-inline-size:100%;white-space:normal;overflow-wrap:anywhere
  }
  dialog[data-order-planning][data-planning-tab=quote] [data-quote-draft] input{min-block-size:48px}
  dialog.oc-picker[data-order-planning][data-planning-tab=docs] .ot-planning-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
  dialog.oc-picker[data-order-planning][data-planning-tab=docs] button{min-height:48px!important;padding:5px!important;margin:0 0 4px!important}
  dialog.oc-picker[data-planning-tab=docs] .ot-document-geometry{display:flex;align-items:center;gap:8px;min-height:48px;color:#ddd;font-size:14px}
  dialog.oc-picker[data-planning-tab=docs] .ot-document-geometry input{width:22px;min-height:22px;height:22px;accent-color:#e6ad55;order:-1}
  dialog[data-order-planning][data-planning-tab=docs] .ot-planning-body [hidden]{display:none!important}
  dialog[data-order-planning][data-planning-tab=docs] :is(.cc-packet-note,.ot-document-note){color:#c3cecf;font-size:14px;margin:9px 0}
  dialog[data-order-planning][data-planning-tab=docs] .ot-packet-warning{color:#e6ad55}
  dialog[data-order-planning][data-planning-tab=docs] [data-packet="-1"]{background:#e6ad55;color:#171717;font-weight:650}
 `);
 function button(label,fn,parent=body){
  const b=el('button',label,parent);
  b.type='button';
  b.onclick=()=>{try{status.textContent='';fn();}catch(e){fail(e);}};
  return b;
 }
 function fold(parent,label,open=false){
  const det=el('details','',parent);det.open=open;el('summary',label,det);return det;
 }
 function input(parent,label,value,type='number'){
  const wrap=el('label',label,parent), f=el('input','',wrap);
  f.type=type;if(type==='number'){f.min='0';f.step='any';f.inputMode='decimal';}
  f.value=value;
  f.setAttribute('aria-label',label);
  return f;
 }
 const read=(map)=>Object.fromEntries(Object.entries(map).map(([k,f])=>[k,number(f,f.getAttribute('aria-label'))]));
 const current=ctx.load;
 const ownTerms=current().calculationV1?.terms||current().importedTermsV1;
 const inheritedNorms=ctx.inheritedNorms?.();
 const baseTerms=ownTerms|| (inheritedNorms?{norms:inheritedNorms}:undefined);
 const directory=()=>root.OtR05Norms?.context(current(),ctx.sills?.());
 let cfg=model.terms(root.OtR05Norms?.terms(baseTerms,directory())??baseTerms), estimates=null;
 let measuredCache=null;
 function measuredPlan(){
  const order=current(),spec=ctx.measure();
  const terms=order.calculationV1?.terms??order.importedTermsV1??{norms:ctx.inheritedNorms?.()};
  const cuttingSettings=ctx.cuttingSettings?.()??order.cuttingSettings;
  const key=JSON.stringify([spec,terms,cuttingSettings,order.calculationV1?.chosen,
   order.importedTermsV1?.format,order.normCostOverridesV1,ctx.sills?.(),root.otStorage?.getItem('otkos31_tx_directories_v1')]);
  if(measuredCache?.key!==key)measuredCache={key,result:model.measuredCostPlan({order,spec,terms,cuttingSettings,sills:ctx.sills?.()})};
  return measuredCache.result;
 }
 function currentCostSource(){
  const order=current();
  if(!Array.isArray(order.importedCostsV1)){
   const source=model.productionCostSource({plan:measuredPlan().variant});
   if(source.incomplete)throw Error('Для расчёта укажите цены материалов.');
   return source;
  }
  if(!order.importedCostsV1.length)return null;
  return order.importedCostLinksV1?.length?
   model.productionCostSource({order,spec:ctx.measure(),sills:ctx.sills?.()}):model.productionCostSource({order});
 }
 function baseCost(){return currentCostSource()?.total??null;}
 function optionalCost(){try{return baseCost();}catch{return null;}}
 let draft=structuredClone(current().quoteDraftsV1)??model.quoteDraftFromVersion(current().quoteVersionsV1?.at(-1))??
  {mode:'simple',simple:[],extended:[]};
 // First stage entry uses the same unsaved lines as “Добавить объём работ”.
 // Do not replace an existing quote or restore deleted lines on re-render.
 const firstPlan=ctx.fromProgress&&firstQuoteAvailable(current());
 let measuredRows=false;
 if(initial==='quote'&&['simple','extended'].includes(ctx.consoleAction))draft.mode=ctx.consoleAction;
 if(firstPlan){
  draft.mode='simple';
  const rows=ctx.works();
  measuredRows=rows.length>0;
  draft.simple=measuredRows?rows:[['','п/м',null,null]];
  draft.categories={...draft.categories,simple:draft.simple.map(()=>'work')};
 }
 draft.vat??=cfg.vat;
 const quoteRevision=()=>JSON.stringify([current().quoteDraftsV1??null,current().quoteVersionsV1??[]]);
 let originalQuote=quoteRevision();
 const pricingRevision=()=>JSON.stringify(current().pricingScenarioV1??null);
 let originalPricing=pricingRevision(),pricingBook=JSON.parse(originalPricing),undoPricing=false;
 if(initial==='pricing'&&['simple','extended'].includes(pricingBook?.activeMode))draft.mode=pricingBook.activeMode;
 function checkQuote(){
  if(quoteRevision()!==originalQuote)throw Error('Сохранённое КП или черновик изменились. Откройте раздел заново.');
 }
 function checkPricing(){
  if(pricingRevision()!==originalPricing)throw Error('Сохранённый расчёт изменился. Откройте раздел заново.');
 }
 function acceptPricing(book){
  pricingBook=structuredClone(book);originalPricing=pricingRevision();undoPricing=false;
 }
 function saveQuote(patch={},nextDraft=draft){
  checkQuote();
  // The dialog also saves the inactive form. Do not silently persist a
  // half-entered price when the user has switched to the other form.
  for(const mode of ['simple','extended']){
   const rows=nextDraft?.[mode];
   if(!rows?.length||JSON.stringify(rows)===JSON.stringify(current().quoteDraftsV1?.[mode]))continue;
   try{model.quote(rows,{mode,vat:nextDraft.vat});}
   catch(e){throw Error((mode==='simple'?'Простое КП':'Расширенное КП')+' · '+e.message);}
  }
  const lines=nextDraft?.[nextDraft.mode];
  if(lines?.length&&model.quotePayment.suffix.test(nextDraft.customerPaymentTermsV1??''))
   model.quote(lines,nextDraft);
  const withPricing=Object.hasOwn(patch,'pricingScenarioV1')||undoPricing;
  if(withPricing)checkPricing();
  if(undoPricing&&!Object.hasOwn(patch,'pricingScenarioV1'))patch={...patch,pricingScenarioV1:pricingBook};
  ctx.save({...patch,quoteDraftsV1:structuredClone(nextDraft)});
  draft=nextDraft;
  originalQuote=quoteRevision();
  if(withPricing)acceptPricing(patch.pricingScenarioV1);
 }
 let previewUrl=null;
 let tab=ctx.readOnly?'docs':initial;
 const priceScenarios={},pendingPriceSaves=new Map();
 function clearPreview(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}}
 function render(){
  clearPreview();
  body.replaceChildren();
  d.dataset.planningTab=tab;
  d.setAttribute('aria-label',{plan:'Листы и затраты',quote:'Коммерческое предложение',pricing:'Цена и маржинальность',docs:'Предпросмотр PDF',import:'Импорт замеров'}[tab]??'Расчёт заказа');
  if(ctx.readOnly){
   for(const b of Object.values(nav))b.hidden=true;
   el('p','Только просмотр. Для изменения расчёта откройте проект повторно.',body);
   return renderDocuments();
  }
  if(tab==='import')return renderImport();
  for(const [key,b] of Object.entries(nav))b.setAttribute('aria-pressed',String(tab===key));
  if(compactQuote&&tab!=='quote'){
   nav.plan.textContent='Листы и затраты';nav.docs.textContent='Предпросмотр PDF';
  }
  nav.pricing.hidden=tab==='pricing'||tab==='quote';
  nav.plan.hidden=tab==='pricing';
  nav.docs.hidden=tab==='pricing'||tab==='docs';
  nav.quote.hidden=tab==='pricing'&&!draft[draft.mode]?.length;
  nav.quote.textContent=tab==='pricing'?'К позициям КП':'Коммерческое предложение';
  if(tab==='pricing')return renderPricing();
  if(tab==='plan')return renderPlan();
  if(tab==='quote')return renderQuote();
  return renderDocuments();
 }
 function select(key){tab=key;render();}
 const nav=initial==='import'?{}:{
  plan:button('Листы и затраты',()=>select('plan'),actions),
  quote:button('Коммерческое предложение',()=>select('quote'),actions),
  pricing:button('Цена и маржинальность',()=>select('pricing'),actions),
  docs:button('Предпросмотр PDF',()=>select('docs'),actions),
 };
 function finishPricing(){
  for(const [form,save] of pendingPriceSaves){
   const name=form==='extended'?'расширенного':'простого';
   if(confirm('Сохранить расчёт цены для '+name+' КП перед выходом? Отмена — выйти без сохранения.'))save();
   else pendingPriceSaves.delete(form);
  }
 }
 button('Закрыть',()=>{finishPricing();d.close();},actions);
 d.addEventListener('cancel',event=>{
  try{finishPricing();}catch(e){event.preventDefault();fail(e);}
 });
 function committedPlan(){
  const order=current(),saved=order.calculationV1;
  if(!saved&&!order.importedTermsV1)throw Error('Сохраните выбранный вариант в разделе «Листы и затраты»');
  if(saved&&saved.measurements!==JSON.stringify(ctx.measure()))throw Error('Замеры изменились. Сравните форматы и сохраните новый вариант');
  const {plan,variant}=measuredPlan();
  return {plan,variant:plan.variants[variant.index]};
 }
 function renderImport(){
  // The measurements editor returns to the order or the current constructor stage.
  d.classList.add('ot-measure-import');
  el('style',`
   dialog.ot-measure-import[open]{display:flex;flex-direction:column;box-sizing:border-box;width:min(94vw,460px);max-height:92dvh;background:#191919;padding:0!important;overflow:hidden!important;overflow-wrap:anywhere}
   dialog.ot-measure-import .ot-planning-nav{display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:1px solid #303030;padding:4px 12px}
   dialog.ot-measure-import h3{margin:0;font:650 17px/1.3 system-ui}
   dialog.ot-measure-import .ot-planning-body{min-height:0;overflow:auto;overscroll-behavior:contain}
   dialog.ot-measure-import :is(.ot-planning-body,footer){box-sizing:border-box;padding:10px 14px}
   dialog.ot-measure-import :is(.ot-planning-nav,footer){flex:none}
   dialog.ot-measure-import :is(button,input,label){box-sizing:border-box;min-width:0;min-height:48px!important;margin:0!important;cursor:pointer}
   dialog.ot-measure-import .ot-planning-nav button{width:auto;min-width:48px;background:none;border:0;color:#e6ad55;padding:4px!important}
   dialog.ot-measure-import label{display:flex;align-items:center;color:#e6ad55;font-size:15px;position:relative;justify-content:center;padding:6px 12px;border:1px solid #806c4d;border-radius:10px;text-align:center}
   dialog.ot-measure-import label:focus-within{outline:2px solid #e6ad55}
   dialog.ot-measure-import input[type=file]{position:absolute;inset:0;opacity:0;width:100%;height:100%}
   dialog.ot-measure-import textarea{resize:vertical;min-height:76px;max-height:30dvh;padding:9px!important;margin:8px 0;background:#090909;border:1px solid #484848;border-radius:10px}
   dialog.ot-measure-import p{color:#c3c8c9;line-height:1.4;margin:0 0 6px}
   dialog.ot-measure-import [role=status]{color:#ff9797}
   dialog.ot-measure-import [role=status]:empty{display:none}
   dialog.ot-measure-import article{margin-top:8px;padding:10px;background:#242424;border-radius:10px}
   dialog.ot-measure-import article p{padding:8px 0;border-bottom:1px solid #303030;margin:0}
   dialog.ot-measure-import article p:last-child{padding-bottom:0;border-bottom:0}
   dialog.ot-measure-import article strong{color:#86e1ae;font-variant-numeric:tabular-nums}
   dialog.ot-measure-import footer{border-top:1px solid #303030}
   dialog.ot-measure-import footer button{border:none;border-radius:10px;background:#e6ad55;color:#1b1710;font-size:15px!important;font-weight:650}
  `);
  const title=el('h3','Замеры из чата',actions);
  actions.prepend(title);
  const source=el('div','',body);
  el('p','Вставьте замеры в мм или полный расчёт из чата, либо выберите JSON-файл.',source);
  const json=el('textarea','',source);
  json.rows=4;json.setAttribute('aria-label','Строки замеров или JSON');json.placeholder='Высота × ширина × глубина × количество\n1500×1000×200×2';json.spellcheck=false;
  const picker=el('label','',source),filename=el('span','Выбрать файл JSON',picker);
  const file=el('input','',picker);file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Файл замеров JSON');
  const result=el('div','',body);result.setAttribute('aria-live','polite');
  const footer=el('footer','');
  footer.prepend(status);
  const check=button('Проверить замеры',preview,footer);
  let revision=0;
  function reset(){
   revision++;status.textContent='';result.replaceChildren();
   check.disabled=!json.value.trim();
   if(!footer.contains(check))footer.replaceChildren(status,check);
   filename.textContent=file.files[0]?.name||'Выбрать файл JSON';
  }
  json.oninput=()=>{file.value='';reset();};
  file.onchange=async()=>{
   const selected=file.files[0];if(!selected)return;
   json.value='';reset();
   const pending=revision;
   try{
    if(selected.size>2000000)throw Error('Файл замеров слишком большой. Выберите JSON до 2 МБ.');
    const data=await selected.text();
    if(!d.open||pending!==revision)return;
    if(!data.trim())throw Error('Файл замеров пуст.');
    json.value=data;check.disabled=false;
    check.click();
   }catch(e){if(d.open&&pending===revision)fail(e);}
  };
  function preview(){
   reset();
   const raw=json.value;
   const route=root.OtMultiAI.classifyImport(raw);
   if(route.kind==='calculation'){
    if(typeof ctx.importCalculation!=='function')throw Error('Полный расчёт доступен через импорт заказов из чата.');
    d.close();ctx.importCalculation(raw);return;
   }
   let batch;
   try{batch=shared.previewMeasurements(route.text);}catch(e){
    if(e instanceof SyntaxError)throw Error('Не удалось прочитать JSON. Проверьте формат замеров.');
    throw e;
   }
   if(batch.rows.some(row=>Number(row[3])>1000||row.slice(0,2).some(n=>Number(n)>3000)))throw Error('До 1000 окон одного типа. Стороны свыше 3000 мм добавляйте через конструктор.');
   const card=el('article','',result);
   const unit=new Intl.PluralRules('ru').select(batch.count)==='one'?'окна':'окон';
   el('strong','Для '+batch.count+' '+unit+' · '+batch.meters.toFixed(2)+' п.м. · '+batch.area.toFixed(4)+' м²',card);
   for(const [i,row] of batch.rows.entries()){
    const [h,w,left,n,right=left,top=left]=row;
    const depth=left===right&&left===top?'Глубина '+left:'Слева / справа / сверху · '+[left,right,top].join(' / ');
    const line=el('p','Тип '+(i+1)+' · '+h+' × '+w+' мм · '+n+' шт.',card);
    el('br','',line);el('span',depth+' мм',line);
   }
   const pending=revision,base=ctx.load();
   check.remove();
   const apply=button('Добавить замеры в заказ',()=>{
    if(!d.open||pending!==revision||json.value!==raw||ctx.load()!==base)throw Error('Замеры изменились. Повторите проверку.');
    ctx.import(batch.rows);
    d.close();
   },footer);
   body.scrollTop=result.offsetTop-body.offsetTop;
   apply.focus({preventScroll:true});
  }
  reset();
 }
 function normativeEditor(parent,onSaved){
  const group=fold(parent,'Внутренняя смета по нормам',true);group.dataset.normativeCosts='';
  const revision=()=>JSON.stringify([ctx.measure(),current().calculationV1,current().normCostOverridesV1,
   current().importedCostsV1,ctx.inheritedNorms?.(),ctx.cuttingSettings?.(),root.otStorage?.getItem('otkos31_tx_directories_v1')]);
  let original;
  const assertCurrent=()=>{if(original!==revision())throw Error('Замеры или сохранённая смета изменились. Откройте расчёт заново.');};
  const working=structuredClone(current().normCostOverridesV1??{});
  working.changes??={};working.added??=[];
  const summary=el('p','',group),total=el('strong','',group),list=el('div','',group);
  const review=el('div','',group);review.dataset.costSaveReview='';
  let base=null, prior=null;
  const automatic=new Map();
  function calculated(){return model.applyMeasuredCostOverrides(base,working);}
  function refresh(){
   review.replaceChildren();
   const covered=model.coveredMaterials(base,working.added);
   for(const [row,detail] of automatic)detail.hidden=covered.get(model.planKeys.identity(row.name,row.unit))===row;
   try{const c=calculated();total.textContent=c.missingMaterials?.length?'Укажите цены материалов':'Итого: '+rub(c.total/100);}
   catch(e){total.textContent=e.message;}
  }
  function draw(){
   list.replaceChildren();
   automatic.clear();
   if(!base)return;
   for(const baseRow of [...base.costs,...(base.missingMaterials??[])]){
    const key=baseRow.costKey;
    const detail=fold(list,'');detail.dataset.costRow='';
    automatic.set(baseRow,detail);
    const title=detail.querySelector('summary');
    el('strong',baseRow.name,title);
    const amounts=el('small','',title);
    const warning=el('small','',title);
    const state=()=>model.normOverrideState(working,baseRow);
    const value=field=>state()!=='stale'&&Object.hasOwn(working.changes[key]??{},field)?working.changes[key][field]:baseRow[field];
    const show=()=>{
     warning.textContent=state()==='stale'?'Товар или единица изменились. Прежняя поправка не применена.':
      state()==='legacy'?'Старая поправка без привязки. Сверьте товар и единицу.':'';
     warning.hidden=!warning.textContent;
     const qty=value('qty'),price=value('price');
     if(qty===0){amounts.textContent='Исключено из плана';return;}
     amounts.textContent='Проверьте количество и цену';
     if(!Number.isFinite(qty)||qty<0||!Number.isFinite(price)||price<0)return;
     try{amounts.textContent=qty+' '+baseRow.unit+' × '+rub(price)+' = '+rub(shared.lineCents(qty,price)/100);}
     catch(e){amounts.textContent=e.message;}
    };
    for(const [field,label] of [['qty','Количество'],['price','Цена, ₽']]){
     const f=input(detail,label,value(field)??'');
     if(field==='qty'&&baseRow.qtyLocked){
      f.readOnly=true;el('small','Метраж этой работы берётся из замеров.',detail);continue;
     }
     f.oninput=()=>{
      const n=f.value===''?null:Number(f.value);
      model.setNormOverride(working,baseRow,field,n===baseRow[field]?undefined:n);
      show();refresh();
     };
    }
    button('Вернуть по норме',()=>{
     for(const field of ['qty','price'])model.setNormOverride(working,baseRow,field,undefined);
     draw();
    },detail);
    show();
   }
   for(const item of working.added){
    const detail=fold(list,item.name||'Новая позиция',!item.name);detail.dataset.costRow='';
    const type=el('select','',el('label','Вид затрат',detail));type.setAttribute('aria-label','Вид затрат');
    const types={materials:'Материалы',labour:'Зарплата',extras:'Прочие расходы'};
    for(const [key,label] of Object.entries(types)){type.add(new Option(label,key));if(label===item.category)type.value=key;}
    type.onchange=()=>{item.category=types[type.value];refresh();};
    for(const [field,label] of [['name','Название'],['unit','Единица'],['qty','Количество'],['price','Цена, ₽']]){
     const text=field==='name'||field==='unit',f=input(detail,label,item[field],text?'text':'number');
     f.oninput=()=>{
      item[field]=text?f.value:f.value===''?null:Number(f.value);
      if(field==='name')detail.querySelector('summary').textContent=f.value||'Новая позиция';
      refresh();
     };
    }
    button('Убрать строку',()=>{working.added.splice(working.added.indexOf(item),1);draw();},detail);
   }
   refresh();
  }
  function load(){
   try{
    original=revision();
    const {plan,variant}=measuredPlan();
    base=plan.variants[variant.index];prior=variant;
    summary.textContent=variant.sillsOnly?'Подоконники по замерам':'По замерам: '+plan.meters+' п.м. · '+plan.count+' окон · лист '+variant.title+' мм';
    draw();
   }catch(e){base=null;prior=null;summary.textContent=e.message;list.replaceChildren();total.textContent='';review.replaceChildren();}
   add.hidden=check.hidden=!base;
  }
  const add=button('+ Позиция затрат',()=>{
   working.added.push({id:crypto.randomUUID(),name:'',unit:'шт.',qty:1,price:0,category:'Материалы'});draw();
  },group);
  const check=button('Предпросмотр плановых затрат',()=>{
   assertCurrent();review.replaceChildren();const next=calculated(),key=JSON.stringify(working);
   const sum=v=>v.missingMaterials?.length?'не все цены указаны':rub(v.total/100);
   el('p','Плановая себестоимость: '+sum(prior)+' → '+sum(next),review);
   button('Сохранить плановые затраты',()=>{
    assertCurrent();if(JSON.stringify(working)!==key)throw Error('Данные изменились. Повторите предпросмотр.');
    calculated();ctx.save({normCostOverridesV1:structuredClone(working)});
    load();status.textContent='Ручные корректировки внутренней сметы сохранены.';
    onSaved();
   },review);
  },group);
  group.append(review);
  load();
  return {assertCurrent,load};
 }
 function renderPlan(){
  el('h3','Раскрой и плановая себестоимость',body);
  el('small','Здесь можно сравнить форматы, настроить нормы и привязки к замерам. Для изменения сумм откройте «Расчёт» → «Затраты».',body);
  const imported=current().importedCostsV1;
  const normative=Array.isArray(imported)?null:normativeEditor(body,()=>{
   if(result.childElementCount)show(estimates.result);
  });
  if(Array.isArray(imported)){
   const group=fold(body,'Текущая плановая себестоимость',true);
   const rows=structuredClone(imported);
   const savedHistory=structuredClone(current().purchaseDraftAdjustmentsV1||[]);
   const history=Array.isArray(savedHistory)?savedHistory:[];
   let originalKey=JSON.stringify(imported);
   let historyKey=JSON.stringify(savedHistory);
   let links=structuredClone(current().importedCostLinksV1??[]);
   let originalLinks=JSON.stringify(links);
   let materialRows=structuredClone(current().importedMaterialRowsV1??[]);
   let originalMaterials=JSON.stringify(materialRows);
   const sameLine=(a,entry)=>a[0]===entry.name&&a[1]===entry.unit;
   const projected=(items,mapped=links,materials=materialRows)=>{
    if(!mapped.length&&!materials.length)return items;
    return model.linkedImportedCosts({...current(),importedCostsV1:items,importedCostLinksV1:mapped,importedMaterialRowsV1:materials},
     mapped.length?ctx.measure():undefined,mapped.length?ctx.sills?.():undefined);
   };
   const isLocked=a=>model.importedMetreWork(a,materialRows);
   const geometricIdentity=items=>JSON.stringify(items.filter(isLocked).map(a=>JSON.stringify(a.slice(0,3))).sort());
   const groupChoices=()=>model.costMeasurementGroups(current(),ctx.measure(),ctx.sills?.()??[]);
   const audit=fold(group,'История корректировок затрат');
   function showAudit(){
    audit.replaceChildren();el('summary','История корректировок затрат · '+history.length,audit);
    for(const entry of history.slice().reverse())el('p',entry.reason+(entry.recipient?' · '+(entry.recipient.workerName||entry.recipient.brigadeName||'Без назначения'):'')+' · '+rub(entry.beforeTotal/100)+' → '+rub(entry.afterTotal/100)+(entry.undone?' · отменено':''),audit);
    const last=history.slice().reverse().find(e=>!e.undone);
    if(last)button('Отменить последнюю корректировку затрат',()=>{
     if(JSON.stringify(rows)!==JSON.stringify(last.afterRows))throw Error('Затраты изменились. Автоматическая отмена недоступна.');
     if(!confirm('Восстановить затраты до корректировки?'))return;
     rows.splice(0,rows.length,...structuredClone(last.beforeRows));last.undone=true;last.undoneAt=new Date().toISOString();sourceKey='';choices.replaceChildren();preview.replaceChildren();draw();showAudit();
    },audit);
   }

   const total=el('p','',group), list=el('div','',group);
   const sum=items=>model.productionCostSource({order:{importedCostsV1:items}}).total;
   const refresh=()=>{
    try{total.textContent='Итого: '+rub(sum(projected(rows))/100);}
    catch(e){total.textContent=e.message;}
   };
   const draw=(openIndex=-1)=>{
    const openRows=new Set([...list.querySelectorAll('details[open]')].map(d=>d.dataset.costIdentity));
    list.replaceChildren();
    let groups=[],groupError='';
    if(rows.some(isLocked)){
     try{groups=groupChoices();}catch(e){groupError=e.message;}
    }
    for(const entry of materialRows.filter(mark=>!rows.some(a=>sameLine(a,mark)))){
     button('Снять отметку отсутствующего материала «'+entry.name+'»',()=>{
      materialRows=materialRows.filter(mark=>mark!==entry);draw();
     },list);
    }
    for(const entry of links.filter(link=>!rows.some(a=>sameLine(a,link)))){
     button('Снять привязку отсутствующей строки «'+entry.name+'»',()=>{
      links=links.filter(link=>link!==entry);draw();
     },list);
    }
    for(const [i,a] of rows.entries()){
     const identity=JSON.stringify([i,a[0],a[1]]);
     const detail=fold(list,'',i===openIndex||openRows.has(identity));
     detail.dataset.costRow='';detail.dataset.costIdentity=identity;
     const heading=detail.querySelector('summary');
     const name=el('strong','',heading), amounts=el('small','',heading);
     const locked=isLocked(a);
     const marked=materialRows.some(mark=>sameLine(a,mark)),canMark=model.importedCanSetMaterial(a);
     let selected=locked?links.find(link=>sameLine(a,link)):null;
     const shownQty=()=>selected?groups.find(g=>g.id===selected.source)?.qty:a[2];
     const showAmounts=()=>{
      name.textContent=a[0]||'Новая позиция';
      const qty=shownQty(),price=a[3];
      const valid=Number.isFinite(qty)&&qty>=0&&Number.isFinite(price)&&price>=0;
      amounts.textContent=valid?qty+' '+a[1]+' × '+rub(price)+' = '+rub(shared.lineCents(qty,price)/100):'Проверьте количество и цену';
     };
     showAmounts();
     for(const [k,label] of ['Название','Единица','Количество','Цена, ₽'].entries()){
      const f=input(detail,label,k===2?shownQty()??'':a[k],k<2?'text':'number');
      if((locked&&k<3)||(marked&&k<2)){f.readOnly=true;continue;}
      f.oninput=()=>{a[k]=k<2?f.value:f.value===''?null:Number(f.value);showAmounts();refresh();};
      if(k<2)f.onchange=()=>{if(model.importedCanSetMaterial(a)!==canMark||isLocked(a)!==locked)draw(i);};
     }
     if(canMark){
      const label=el('label','Материал · расход вручную',detail),mark=el('input','',label);
      mark.type='checkbox';mark.checked=marked;mark.disabled=!!selected;
      if(selected)el('small','Для смены вида затрат сначала выберите исторический объём.',detail);
      mark.onchange=()=>{
       materialRows=materialRows.filter(entry=>!sameLine(a,entry));
       if(mark.checked)materialRows.push({name:a[0],unit:a[1]});
       draw(i);review.replaceChildren();
      };
     }
     if(locked){
      const label=el('label','Источник метража',detail),pick=el('select','',label);
      pick.setAttribute('aria-label','Источник метража');
      pick.add(new Option('Исторический объём · '+a[2]+' '+a[1],''));
      for(const entry of groups)pick.add(new Option(entry.label+' · '+entry.qty+' п.м.',entry.id));
      if(selected&&!groups.some(g=>g.id===selected.source))pick.add(new Option('Источник недоступен · смените привязку',selected.source));
      pick.value=selected?.source??'';
      if(groupError)el('small',groupError,detail);
      pick.onchange=()=>{
       links=links.filter(link=>!sameLine(a,link));
       selected=pick.value?{name:a[0],unit:a[1],source:pick.value}:null;
       if(selected)links.push(selected);
       draw(i);review.replaceChildren();
      };
     }else button('Убрать строку',()=>{rows.splice(i,1);if(marked)materialRows=materialRows.filter(entry=>!sameLine(a,entry));draw();},detail);
    }
    refresh();
   };
   button('+ Позиция затрат',()=>{rows.push(['','шт.',1,0]);draw();},group);
   const catalog=fold(group,'Добавить из справочника');
   for(const a of current().importedCatalogV1||[]){
    button('+ '+a[0]+' · '+rub(a[2]),()=>{rows.push([a[0],a[1],1,a[2]]);draw();},catalog);
   }
   const discount=fold(group,'Скидка поставщика');
   el('p','Выберите только закупочные позиции. Зарплата, транспорт и складские остатки не включаются автоматически.',discount);
   const method=el('select','',el('label','Способ расчёта',discount));
   for(const [v,t] of [['percent','Процент'],['fixed','Сумма, ₽'],['unit','Снижение цены за единицу, ₽']])method.add(new Option(t,v));
   const amount=input(discount,'Величина скидки',0), basis=input(discount,'Основание','','text');
   const choices=el('div','',discount), preview=el('div','',discount);
   let selected=[],sourceKey='';
   button('Выбрать позиции',()=>{
    choices.replaceChildren();preview.replaceChildren();sourceKey=JSON.stringify(projected(rows));
    selected=projected(rows).map((r,i)=>{const label=el('label',r[0]+' · '+rub(shared.lineCents(r[2],r[3])/100),choices),c=el('input','',label);c.type='checkbox';return c;});
   },discount);
   function supplierPreview(){
    const actual=projected(rows);
    if(sourceKey!==JSON.stringify(actual))throw Error('Позиции изменились. Повторите выбор.');
    const ids=selected.flatMap((c,i)=>c.checked?[String(i)]:[]);
    if(!ids.length)throw Error('Выберите закупочные позиции');
    const value=number(amount,'скидка');
    const reason=basis.value.trim();if(!reason)throw Error('Укажите уникальное основание: номер счета и редакцию скидки');
    if(history.some(e=>!e.undone&&e.domain!=='wage'&&String(e.reason??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()===reason.normalize('NFKC').replace(/\s+/g,' ').toLowerCase()))throw Error('Скидка с этим основанием уже применена. Сначала отмените её или укажите другое основание.');
    if(value<=0||(method.value==='percent'&&value>100))throw Error('Проверьте величину скидки');
    const source=actual.map((r,i)=>({id:String(i),domain:'purchase',qty:r[2],unit:r[1],amount:shared.lineCents(r[2],r[3])}));
    const p=model.adjustmentPreview(source,[{id:'supplier-preview',domain:'purchase',kind:'discount',mode:method.value,value,base:'original',reason:basis.value,scope:{id:ids}}]);
    const next=structuredClone(rows);
    for(const [i,r] of next.entries())if(p.rows[i].amount!==source[i].amount)r[3]=p.rows[i].amount/100/actual[i][2];
    if(projected(next).some((r,i)=>shared.lineCents(r[2],r[3])!==p.rows[i].amount))throw Error('Невозможно сохранить точную сумму позиции');
    return {p,next,key:JSON.stringify({source,ids,value,method:method.value,reason:basis.value})};
   }
   button('Предпросмотр скидки',()=>{
    preview.replaceChildren();const a=supplierPreview();
    el('p','Исходные затраты: '+rub(a.p.totals.purchase.before/100)+' → '+rub(a.p.totals.purchase.after/100),preview);
    button('Применить к черновику затрат',()=>{
     const b=supplierPreview();if(a.key!==b.key)throw Error('Повторите предпросмотр');
     if(!confirm('Применить скидку к выбранным строкам черновика затрат?'))return;
     history.push({reason:basis.value.trim(),date:new Date().toISOString(),method:method.value,value:number(amount,'скидка'),beforeRows:structuredClone(rows),afterRows:structuredClone(b.next),beforeTotal:b.p.totals.purchase.before,afterTotal:b.p.totals.purchase.after});
     rows.splice(0,rows.length,...b.next);showAudit();sourceKey='';choices.replaceChildren();preview.replaceChildren();draw();
     status.textContent='Скидка применена к черновику. Для записи сохраните исходные затраты.';
    },preview);
   },discount);
   const wage=fold(group,'Дополнительные начисления монтажникам');
   el('p','Только плановая зарплата. Выберите строки монтажных работ вручную. Выплата не создаётся.',wage);
   const wageMethod=el('select','',el('label','Способ начисления',wage));
   for(const [v,t] of [['percent','Процент'],['fixed','Сумма, ₽'],['unit','Надбавка за единицу, ₽']])wageMethod.add(new Option(t,v));
   const wageValue=input(wage,'Величина начисления',0),wageReason=input(wage,'Основание (премия, сложность, срочность)','','text');
   const crew=el('select','',el('label','Получатель начисления',wage));
   crew.add(new Option('Без назначения (план)',''));
   for(const b of ctx.brigades?.()||[])crew.add(new Option(b.name,String(b.id)));
   const member=el('select','',el('label','Монтажник',wage));
   function fillMembers(){
    member.replaceChildren();member.add(new Option('Вся бригада',''));
    const b=(ctx.brigades?.()||[]).find(x=>String(x.id)===crew.value);
    for(const name of new Set([b?.leader,...(b?.members||[])].filter(x=>typeof x==='string'&&x.trim())))member.add(new Option(name,name));
    member.disabled=!b;
   }
   fillMembers();crew.onchange=()=>{fillMembers();wageResult.replaceChildren();};
   const wageRecipient=input(wage,'Монтажник / бригада (плановое назначение)','','text');
   const wageWork=input(wage,'Вид работ / помещение','','text');
   const wageChoices=el('div','',wage),wageResult=el('div','',wage);
   let wageKey='',wageChecks=[];
   button('Выбрать работы',()=>{
    wageChoices.replaceChildren();wageResult.replaceChildren();wageKey=JSON.stringify(projected(rows));
    wageChecks=projected(rows).map(r=>{const label=el('label',r[0]+' · '+rub(shared.lineCents(r[2],r[3])/100),wageChoices),c=el('input','',label);c.type='checkbox';return c;});
   },wage);
   function wagePreview(){
    const actual=projected(rows);
    if(wageKey!==JSON.stringify(actual))throw Error('Затраты изменились. Повторите выбор.');
    const ids=wageChecks.flatMap((c,i)=>c.checked?[String(i)]:[]);
    if(!ids.length)throw Error('Выберите строки зарплаты');
    const value=number(wageValue,'начисление'),reason=wageReason.value.trim();
    const brigade=(ctx.brigades?.()||[]).find(b=>String(b.id)===crew.value);
    if(crew.value&&!brigade)throw Error('Бригада больше не назначена заказу');
    if(member.value&&(!brigade||![brigade.leader,...(brigade.members||[])].includes(member.value)))throw Error('Монтажник больше не входит в бригаду');
    const recipient={brigadeId:brigade?String(brigade.id):null,brigadeName:brigade?.name??null,workerName:member.value||null};
    if(value<=0||!reason)throw Error('Укажите положительную величину и основание');
    const normalized=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    if(history.some(e=>!e.undone&&e.domain==='wage'&&normalized(e.reason)===normalized(reason)))throw Error('Начисление с таким основанием уже существует');
    const source=actual.map((r,i)=>({id:String(i),domain:'wage',qty:r[2],unit:r[1],amount:shared.lineCents(r[2],r[3])})).filter(r=>ids.includes(r.id));
    const p=model.adjustmentPreview(source,[{id:'wage-preview',domain:'wage',kind:'increase',mode:wageMethod.value,value,base:'original',reason,scope:{id:ids}}]);
    const amounts=new Map(p.rows.map(r=>[r.id,r.amount]));
    const next=structuredClone(rows);
    for(const [i,r] of next.entries())if(amounts.has(String(i)))r[3]=amounts.get(String(i))/100/actual[i][2];
    if(projected(next).some((r,i)=>amounts.has(String(i))&&shared.lineCents(r[2],r[3])!==amounts.get(String(i))))throw Error('Невозможно сохранить точность до копейки');
    return {next,p,reason,value,recipient,ids,key:JSON.stringify({rows,actual,ids,value,reason,recipient,method:wageMethod.value})};
   }
   button('Предпросмотр начисления',()=>{
    wageResult.replaceChildren();const a=wagePreview();
    el('p','Получатель: '+(a.recipient.workerName||a.recipient.brigadeName||'Не назначен'),wageResult);
    el('p','Выбранная зарплата: '+rub(a.p.totals.wage.before/100)+' → '+rub(a.p.totals.wage.after/100),wageResult);
    el('p','Дополнительные затраты: '+rub((a.p.totals.wage.after-a.p.totals.wage.before)/100),wageResult);
    el('p','Назначение: '+(a.recipient.workerName||a.recipient.brigadeName||'Не распределено')+' · '+(wageWork.value.trim()||'Выбранные работы'),wageResult);
    button('Применить к плановым затратам',()=>{
     const b=wagePreview();if(a.key!==b.key)throw Error('Повторите предпросмотр');
     if(!confirm('Подтвердить дополнительные начисления только в плановой себестоимости?'))return;

     history.push({domain:'wage',recipient:b.recipient,work:wageWork.value.trim(),selectedRows:b.ids.map(i=>structuredClone(rows[Number(i)])),reason:b.reason,date:new Date().toISOString(),method:wageMethod.value,value:b.value,beforeRows:structuredClone(rows),afterRows:structuredClone(b.next),beforeTotal:sum(projected(rows)),afterTotal:sum(projected(b.next))});
     rows.splice(0,rows.length,...b.next);wageKey='';wageChoices.replaceChildren();wageResult.replaceChildren();draw();showAudit();
    },wageResult);
   },wage);
   const review=el('div','',group);
   review.dataset.costSaveReview='';
   group.addEventListener('input',()=>review.replaceChildren());
   const proposal=()=>{
    if(!rows.length||rows.some(a=>!a[0].trim()||!a[1].trim()||!Number.isFinite(a[2])||a[2]<=0||!Number.isFinite(a[3])||a[3]<0))throw Error('Проверьте позиции затрат');
    const order=current();
    if(geometricIdentity(rows)!==geometricIdentity(order.importedCostsV1))throw Error('Для метража работ выберите источник в замерах. Вручную можно изменить ставку.');
    if(JSON.stringify(order.importedCostsV1)!==originalKey||JSON.stringify(order.importedCostLinksV1??[])!==originalLinks||JSON.stringify(order.importedMaterialRowsV1??[])!==originalMaterials||JSON.stringify(order.purchaseDraftAdjustmentsV1||[])!==historyKey)throw Error('Сохранённые затраты изменились. Откройте раздел заново.');
    let offer=order.quoteVersionsV1?.at(-1);
    if(!offer){
     try{offer=model.orderQuote(order);}catch{ /* An incomplete commercial draft does not block cost edits. */ }
    }
    let before=null;
    try{before=sum(projected(order.importedCostsV1,order.importedCostLinksV1??[],order.importedMaterialRowsV1??[]));}catch(e){
     if(!order.importedCostLinksV1?.length&&!order.importedMaterialRowsV1?.length)throw e;
    }
    const proposed=projected(rows),after=sum(proposed);
    return {order,offer,before,after,key:JSON.stringify([rows,proposed,links,materialRows,history,offer,order.importedTermsV1,order.calculationV1])};
   };
   button('Предпросмотр плановых затрат',()=>{
    review.replaceChildren();
    const p=proposal();
    el('h4','Было → Стало',review);
    el('p','Плановая себестоимость: '+(p.order.importedCostsV1.length&&p.before!==null?rub(p.before/100):'—')+' → '+rub(p.after/100),review);
    if(p.offer){
     const result=n=>model.savedQuoteFinance(p.order,p.offer,n).profit;
     el('p','Плановая прибыль по КП: '+(p.order.importedCostsV1.length&&p.before!==null?rub(result(p.before)):'—')+' → '+rub(result(p.after)),review);
     el('p',(p.order.quoteVersionsV1?.length?'Утверждённое КП':'Черновик КП')+': '+rub(p.offer.total)+' · без изменений',review);
    }else el('p','Для прогноза прибыли заполните коммерческие позиции КП.',review);
    el('p','Фактические операции и склад не меняются.',review);
    button('Сохранить плановые затраты',()=>{
     const fresh=proposal();
     if(fresh.key!==p.key)throw Error('Данные изменились. Повторите предпросмотр.');
     const patch={importedCostsV1:structuredClone(rows),purchaseDraftAdjustmentsV1:structuredClone(history)};
     if(links.length||current().importedCostLinksV1!==undefined)patch.importedCostLinksV1=structuredClone(links);
     if(materialRows.length||current().importedMaterialRowsV1!==undefined)patch.importedMaterialRowsV1=structuredClone(materialRows);
     ctx.save(patch);
     originalMaterials=JSON.stringify(current().importedMaterialRowsV1??[]);
     originalLinks=JSON.stringify(current().importedCostLinksV1??[]);
     originalKey=JSON.stringify(current().importedCostsV1);historyKey=JSON.stringify(current().purchaseDraftAdjustmentsV1||[]);
     review.replaceChildren();status.textContent='Плановые затраты сохранены. КП и журнал не изменены.';
    },review);
   },group);
   draw();showAudit();
  }

  const form=el('div','',body);
  const formatGroup=fold(form,'Форматы и цены листов');
  const fields=[];
  const numericFields=(parent,values,keys)=>Object.fromEntries(keys.map(([k,label])=>[k,input(parent,label,values[k])]));
  function addFormat(value){
   const group=fold(formatGroup,value.width+'×'+value.length+' мм',fields.length<2);
   const item={group,inputs:numericFields(group,value,[['length','Длина листа, мм'],['width','Ширина листа, мм'],
    ['cost','Закупочная цена листа, ₽'],['sale','Отпускная цена листа, ₽'],['discount','Скидка поставщика, %']])};
   fields.push(item);
   button('Убрать формат',()=>{if(fields.length===1)throw Error('Оставьте хотя бы один формат');fields.splice(fields.indexOf(item),1);group.remove();result.replaceChildren();},group);
  }
  cfg.formats.forEach(addFormat);
  button('+ Формат листа',()=>{if(fields.length>=8)throw Error('Максимум 8 вариантов');addFormat({length:3000,width:1500,cost:0,sale:0,discount:0});result.replaceChildren();},formatGroup);
  const norms=numericFields(fold(form,'Нормы и припуски'),cfg.norms,[['length','Припуск по длине, мм'],
   ['depth','Припуск по глубине, мм'],['foam','Окон на баллон пены'],['glue','Окон на Cosmofen'],
   ['tape','Окон на рулон ленты'],['profile','Длина F-профиля, мм'],['allowance','Припуск F-профиля, мм']]);
  const prices=numericFields(fold(form,'Ставки и закупочные цены'),cfg.prices,[['foam','Пена, ₽/шт.'],
   ['glue','Cosmofen, ₽/шт.'],['tape','Лента, ₽/шт.'],['bags','Мешок, ₽/шт.'],
   ['profile','F-профиль, ₽/шт.'],['labor','Монтаж, ₽/п.м.'],['delivery','Доставка, ₽']]);
  const finance=numericFields(fold(form,'Дополнительные затраты и удержания'),cfg,[['extras','Дополнительные затраты, ₽'],
   ['fee','Комиссия, %'],['vat','Включённый НДС, %'],['days','Рабочих дней']]);
  const get=()=>({...read(finance),norms:read(norms),prices:read(prices),formats:fields.map(x=>read(x.inputs))});
  const result=el('div','',body);
  form.oninput=()=>result.replaceChildren();
  const run=()=>{
   const spec=ctx.measure();
   cfg=get();
   const key=JSON.stringify(spec)+JSON.stringify(cfg);
   const plan=model.compare(spec,cfg);
   root.OtR05Norms?.apply(plan,directory(),shared);
   estimates={key,result:plan};
   show(plan);
  };
  const b=button('Сравнить форматы и себестоимость',run);
  body.insertBefore(b,result);
  function show(plan){
   result.replaceChildren();
   el('p',plan.count+' окон · '+plan.items.length+' деталей · '+plan.meters.toFixed(2)+' п.м. · '+plan.area.toFixed(4)+' м²',result);
   const overrides=normative?current().normCostOverridesV1:null;
   const variants=plan.variants.map(v=>{
    if(!v.sheets||!overrides)return v;
    try{return model.applyMeasuredCostOverrides(v,overrides);}
    catch(e){return {...v,sheets:null,error:e.message};}
   });
   const valid=variants.filter(x=>x.sheets&&!x.missingMaterials?.length).sort((a,b)=>a.total-b.total);
   if(valid.length)el('p','Минимальные плановые затраты: '+valid[0].title+' · '+rub(valid[0].total/100),result);
   for(const v of variants){
    const row=fold(result,v.title+(v.error?' · вариант недоступен':' · '+v.sheets.length+' лист. · '+(v.missingMaterials?.length?'нужны цены':rub(v.total/100))),false);
    if(v.error){el('p',v.error,row);continue;}
    for(const a of v.missingMaterials??[])el('p',a.name+' · '+a.qty+' '+a.unit+' · укажите закупочную цену',row);
    el('p','Панели '+(v.panel==null?'—':rub(v.panel/100))+' · остаток на последнем листе '+Math.round(v.largest.w)+'×'+Math.round(v.largest.h)+' мм',row);
    el('p',Object.entries(modes).map(([key,title])=>title+' · '+(v.modes[key]?.sheets??'—')).join(' / '),row);
    for(const a of v.costs)el('p',a.name+' · '+a.qty+' '+a.unit+' · '+rub(a.amount/100),row);
    const maps=fold(row,'Карты листов и маркировка деталей');
    maps.addEventListener('toggle',()=>{if(!maps.open||maps.dataset.ready)return;maps.dataset.ready='1';try{const pages=shared.renderDocumentPages({quote:{project:current().name,version:'просчёт'},format:v.format,parts:plan.items.map(x=>({...x,id:x.id+' '+x.label})),sheets:v.sheets,bars:plan.bars},1);for(const [i,page] of pages.entries()){const image=el('img','',maps);image.alt='Карта раскроя, страница '+(i+1);image.style.cssText='display:block;width:100%;height:auto';const reader=new FileReader();reader.onload=()=>{image.src=reader.result;};reader.readAsDataURL(new Blob([page.bytes],{type:'image/jpeg'}));}}catch(e){el('p',e.message,maps);}});

    button('Сохранить вариант '+v.title,()=>{
     const latest=ctx.measure();
     if(JSON.stringify(latest)+JSON.stringify(get())!==estimates.key)throw Error('Данные изменились. Повторите сравнение.');
     const o=current();
     normative?.assertCurrent();
     const calculationV1={terms:cfg,chosen:v.index,measurements:JSON.stringify(latest)};
     const cuttingSettings={...o.cuttingSettings,width:v.format.length,height:v.format.width};
     if(JSON.stringify(calculationV1)!==JSON.stringify(o.calculationV1)||
        JSON.stringify(cuttingSettings)!==JSON.stringify(o.cuttingSettings)){
      ctx.save({calculationV1,cuttingSettings});
     }
     normative?.load();
     status.textContent='Выбран формат '+v.title+' · '+(v.missingMaterials?.length?'нужны цены':rub(v.total/100));
    },row);
   }
  }
  if(estimates&&estimates.key===JSON.stringify(ctx.measure())+JSON.stringify(cfg))show(estimates.result);else if(current().importedTermsV1){try{run();}catch(e){fail(e);}}
  const persisted=current().calculationV1;
  if(persisted){
   const f=persisted.terms.formats[persisted.chosen];
   if(f)el('p','Сохранённый формат: '+f.width+'×'+f.length+' мм',body);
  }
 }
 function customerFormsEditor(lines,onChange){
  const panel=fold(body,'Две формы из продажной сметы');
  const enabled=el('input','',el('label',' Подготовить простое и расширенное КП из этих строк',panel));
  enabled.type='checkbox';enabled.checked=Array.isArray(draft.customerFormV1);
  const choices=el('div','',panel), preview=el('div','',panel);
  preview.setAttribute('aria-live','polite');preview.dataset.customerSimple='';
  let previousKeys=null;
  function draw(){
   choices.hidden=preview.hidden=!enabled.checked;
   if(!enabled.checked)return;
   const rows=lines.map(r=>[String(r[0]??'').trim(),String(r[1]??'').trim()]);
   const key=JSON.stringify(rows);
   if(previousKeys!==key){
    previousKeys=key;choices.replaceChildren();
    el('p','Для каждого комплекса выберите одну строку с его оплачиваемым метражом. Остальные позиции включите в комплекс или покажите отдельно.',choices);
    for(const [i,[name,unit]] of rows.entries()){
     const select=el('select','',el('label',name||'Позиция '+(i+1),choices));
     select.setAttribute('aria-label','В простом КП: '+(name||'позиция '+(i+1)));
     for(const [role,label] of [['','Выберите представление'],['separate','Отдельная строка'],
      ['slopes:metres','Откосы · оплачиваемый метраж'],['slopes','Включить в откосы'],
      ['sills:metres','Подоконники · оплачиваемый метраж'],['sills','Включить в подоконники']])select.add(new Option(label,role));
     const tag=draft.customerFormV1?.length===rows.length?draft.customerFormV1[i]:null;
     select.value=tag?.name===name&&tag.unit===unit?tag.role:'';
     select.onchange=()=>{
      if(draft.customerFormV1.length!==rows.length)draft.customerFormV1=rows.map(()=>null);
      draft.customerFormV1[i]=select.value?{name,unit,role:select.value}:null;
      onChange();
     };
    }
   }
   preview.replaceChildren();
   try{
    const offer=model.quote(lines,{project:current().name,version:'черновик',mode:'extended',vat:draft.vat});
    const {simple}=model.customerQuoteForms(offer,draft.customerFormV1);
    for(const [name,unit,qty,price] of simple.rows){
     const rate=price.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:12});
     el('p',name+' · '+qty+' '+unit+' × '+rate+' ₽ · '+rub(shared.lineCents(qty,price)/100),preview);
    }
    el('strong','Итого в обеих формах · '+rub(simple.total),preview);
    button('Редактировать как отдельное простое КП',()=>{
     if(draft.simple?.length&&!confirm('Заменить строки простого черновика ('+draft.simple.length+') строками из этой сметы? Итог составит '+rub(simple.total)+'.'))return;
     draft.simple=structuredClone(simple.rows);
     draft.categories??={};
     draft.categories.simple=simple.rows.map(()=> 'other');
     draft.pricingVolumeV1??={};
     draft.pricingVolumeV1.simple=structuredClone(draft.pricingVolumeV1.extended??{});
     draft.mode='simple';
     render();
     status.textContent='Строки простого КП готовы к правке. Чтобы оставить изменения, сохраните черновик.';
    },preview);
   }catch(e){el('p',e.message,preview);}
  }
  enabled.onchange=()=>{
   if(enabled.checked){
    draft.customerFormV1=Array.isArray(draft.pausedCustomerFormV1)?draft.pausedCustomerFormV1:lines.map(()=>null);
    delete draft.pausedCustomerFormV1;
   }else{
    draft.pausedCustomerFormV1=draft.customerFormV1;
    delete draft.customerFormV1;
   }
   previousKeys=null;onChange();
  };
  return draw;
 }
 // An imported calculation can name two recipients. Only use that split
 // when it describes the active rate. The pricing engine still takes one fee.
 const feeParts=model.commissionRates;
 function feeAmounts(parts,finance){
  const first=model.commissionCents(shared.lineCents(1,finance.revenue),parts[0].rate);
  return parts.map((p,i)=>({...p,amountCents:i?shared.lineCents(1,finance.fee)-first:first}));
 }
 function renderPricing(){
  const editor=el('section','',body);editor.dataset.priceEditor='';
  el('h3','Калькулятор',editor);
  const sliders=el('div','',editor);sliders.className='ot-price-sliders';
  const mode=draft.mode,lines=draft[mode]??[];
  const storedBasis=draft.pricingVolumeV1?.[mode]??null,beforeFee=draft.fee??cfg.fee;
  let offer=null,invalidOffer='';
  if(lines.length){
   try{offer=model.quote(lines,{mode,vat:draft.vat});}catch(e){invalidOffer=e.message;}
  }
  const saved=pricingBook?.[mode];
  const edits=priceScenarios[mode]??={};
  const defaultScenario={method:offer?'manual':'margin',value:offer?.total??0,fee:beforeFee,vat:draft.vat,
   metres:storedBasis?.metres??null,openings:storedBasis?.openings??null};
  const inherited=feeParts(draft.commissionRowsV1??ownTerms?.commissionRowsV1,beforeFee);
  if(inherited)defaultScenario.commissionRowsV1=inherited;
  const scenario={...defaultScenario,...saved,...edits};
  let method=scenario.method;
  const costsButton=button('',()=>select('plan'),editor);
  costsButton.setAttribute('aria-label','Открыть затраты заказа');
  const controls=el('div','',editor);controls.className='ot-price-controls';
  const manual=input(controls,'Цена заказчику, ₽',method==='manual'?scenario.value:'');
  manual.dataset.priceInput='price';
  function percentField(host,label,sliderLabel,key,value,change){
   const row=el('div','',host);row.className='ot-price-field';
   const field=input(row,label,value);field.max='100';
   const caption=field.parentNode;
   caption.replaceChildren();
   el('span',key==='margin'?'Целевая маржа':label.replace(/, %$/,''),caption);
   const amount=el('span','',caption);amount.append(field,'%');
   if(key==='margin')row.classList.add('ot-price-target');
   const slider=el('input','',row);slider.type='range';slider.min='0';slider.max='100';slider.step='0.01';
   slider.setAttribute('aria-label',sliderLabel);slider.value=value;
   const onChange=()=>{
    if(change)change();
    else if(key==='margin'){method=edits.method='margin';edits.value=field.value;}
    else edits[key]=field.value;
    if(field.value!=='')slider.value=field.value;
    draw();
   };
   field.oninput=onChange;
   slider.oninput=()=>{field.value=slider.value;onChange();};
   return {field,slider};
  }
  const charges=fold(editor,'Комиссия и НДС');
  let parts=feeParts(scenario.commissionRowsV1,Number(scenario.fee));
  let fee;
  if(parts){
   fee=input(charges,'Комиссия, %',scenario.fee);fee.readOnly=true;
   const feeTitle=name=>name==='Банк'?'Комиссия банка':name==='Посредник'?'Комиссия посредника':name;
   const fields=parts.map(({name,rate},i)=>percentField(sliders,feeTitle(name)+', %','Изменить комиссию · '+name,
    'part'+i,edits['part'+i]??rate,changeParts).field);
   function changeParts(){
    fields.forEach((f,i)=>{edits['part'+i]=f.value;});
    const valid=fields.every(f=>f.value!==''&&f.validity.valid);
    if(valid){
     const rates=fields.map(f=>Number(f.value));
     fee.value=edits.fee=Number((rates[0]+rates[1]).toFixed(10));
     edits.commissionRowsV1=parts.map((p,i)=>({...p,rate:rates[i]}));
    }else fee.value='';
   }
   if(Object.hasOwn(edits,'part0'))changeParts();
  }else{
   fee=percentField(sliders,'Комиссия, %','Изменить комиссию','fee',scenario.fee).field;
  }
  const margin=percentField(sliders,'Целевая маржинальность, %','Изменить маржинальность','margin',method==='margin'?scenario.value:'');
  margin.field.dataset.priceInput='margin';
  function syncTracks(){
   for(const slider of sliders.querySelectorAll('input[type=range]'))
    slider.style.setProperty('--ot-rate',slider.value+'%');
  }
  const compare=fold(controls,'Варианты цены',ctx.consoleAction==='pricing'||ctx.consoleAction==='measurePrice');
  compare.className='ot-margin-options';
  const termsHint=el('small','',compare);
  const columnLabels=el('div','',compare);
  for(const label of ['Маржа','Цена','Прибыль'])el('span',label,columnLabels);
  const options=[30,35,40,45,50].map(value=>{
   const row=button('',()=>{
    margin.field.value=String(value);
    margin.field.dispatchEvent(new Event('input',{bubbles:true}));
    compare.open=false;
    compare.querySelector('summary').focus({preventScroll:true});
   },compare);
   row.dataset.marginOption=String(value);
   el('strong',value+' %',row);
   return {row,value,total:el('span','',row),profit:el('span','',row)};
  });
  function comparePrices(cost){
   // Same quote model and same cents as the manual editor. A selection only
   // fills the proposal. It must not save a scenario or rewrite any quote.
   compare.hidden=!(cost>0);
   let config;
   try{
    config={...cfg,fee:number(fee,'комиссия'),vat:number(vat,'НДС')};
    if(config.fee<0||config.fee>100||config.vat<0||config.vat>100)throw Error();
   }catch{config=null;}
   termsHint.textContent=!config?'Проверьте комиссию и НДС.':!cost?'Для сравнения нужна положительная себестоимость.':
    'Комиссия '+percent(config.fee)+' · НДС '+percent(config.vat)+
    (current().fullReviewV1?.summary?.stockCostCents===null?' · затраты неполные':'');
   for(const {row,value,total,profit} of options){
    let result=null;
    if(config&&cost>0){
     try{result=model.quotePricePreview(cost,config,{mode:'margin',value});}
     catch{/* Some margin targets are unreachable after fees and VAT. */}
    }
    row.disabled=!result;
    row.setAttribute('aria-pressed',String(!!result&&method==='margin'&&Number(margin.field.value)===value));
    total.textContent=result?rub(result.revenue):'Недоступно';
    profit.textContent=result?rub(result.profit):'—';
   }
  }
  // A manually entered low price can legitimately display a negative achieved margin.
  margin.field.removeAttribute('min');
  for(const field of [manual,margin.field]){
   field.onfocus=()=>{if(field.value==='0')field.select();};
   field.addEventListener('beforeinput',event=>{
    if(field.value==='0'&&event.inputType.startsWith('insert')&&/^\d/.test(event.data??''))field.value='';
   });
  }
  manual.oninput=()=>{method=edits.method='manual';edits.value=manual.value;draw();};
  const units={
   metres:input(controls,'За оплачиваемый п.м., ₽',''),
   openings:input(controls,'За окно в КП, ₽','')
  };
  // Convert a rate to a total once, using the same rounding as the offer.
  // Never derive the commercial basis from the physical size of the job.
  for(const [key,field] of Object.entries(units)){
   field.dataset.priceInput=key;
   field.placeholder='—';
   field.oninput=()=>{
    try{
     const volume=paidVolume().volume[key];
     const value=number(field,field.getAttribute('aria-label'));
     if(!(volume>0)||value<0)throw Error('Проверьте цену и оплачиваемый объём');
     manual.value=shared.lineCents(volume,value)/100;
    }catch{manual.value='';}
    method=edits.method='manual';edits.value=manual.value;
    draw(field);
   };
   field.onblur=()=>{
    const volume=preview?.volume[key];
    if(volume)field.value=Number((preview.after.revenue/volume).toFixed(2));
   };
  }
  const saveBar=el('div','',editor);saveBar.dataset.priceActions='';
  let preview=null;
  const savePlanButton=button('Сохранить расчёт',()=>persist(preview),saveBar);
  const restore=button('Отменить подбор',()=>{
   delete priceScenarios[mode];
   pendingPriceSaves.delete(mode);
   select('pricing');
   body.querySelector('[data-price-input=price]').focus();
  },saveBar);
  restore.className='ot-restore-price';
  const saveState=el('small','',saveBar);saveState.dataset.priceState='';saveState.setAttribute('aria-live','polite');
  const draftPrice=el('small','',saveBar);

  const vat=input(charges,'НДС, %',scenario.vat);vat.max='100';
  vat.oninput=()=>{edits.vat=vat.value;draw();};
  const basis=fold(editor,'Объём для сравнения цены');
  const metres=input(basis,'Оплачиваемый объём всего КП, п.м.',scenario.metres??'');
  const openings=input(basis,'Окон в этом КП, шт.',scenario.openings??'');openings.step='1';
  metres.oninput=()=>{edits.metres=metres.value;draw();};
  openings.oninput=()=>{edits.openings=openings.value;draw();};
  try{
   const measured=model.measurementVolume(ctx.measure());
   if(measured.metres>0)button('Взять метраж откосов из замеров · '+measured.metres.toLocaleString('ru-RU')+' п.м.',()=>{
    metres.value=measured.metres;metres.oninput();
   },basis);
   if(measured.openings>0)button('Взять все окна из замеров · '+measured.openings,()=>{
    openings.value=measured.openings;openings.oninput();
   },basis);
  }catch{/* Commercial scope can be entered before measurement. */}
  function positiveVolume(field,whole){
   if(!field.validity.badInput&&field.value==='')return null;
   const n=number(field,field.getAttribute('aria-label'));
   if(n<=0||(whole&&!Number.isSafeInteger(n)))throw Error('Проверьте поле: '+field.getAttribute('aria-label'));
   return n;
  }
  const output=el('div','',editor);output.dataset.priceProposal='';
  output.setAttribute('aria-live','polite');
  editor.append(output,saveBar,controls,charges,basis,costsButton);
  function editLines(){
   select('quote');
   const list=body.querySelector('[data-quote-draft]');
   list.open=true;
   const item=list.querySelector('details');
   if(item)item.open=true;
   list.scrollIntoView({block:'center'});
   item?.querySelector('[aria-label="Цена, ₽"]')?.focus({preventScroll:true});
  }
  function paidVolume(){
   const explicit={metres:positiveVolume(metres,false),openings:positiveVolume(openings,true)};
   return {explicit,volume:model.quotePricingVolume(offer??{mode,rows:[]},explicit,draft.customerFormV1)};
  }
  function proposal(cost){
   const config={...cfg,fee:number(fee,'комиссия'),vat:number(vat,'НДС')};
   const amount=number(method==='margin'?margin.field:manual,'маржинальность или цена');
   const after=model.quotePricePreview(cost,config,{mode:method,value:amount});
   const {explicit,volume}=paidVolume();
   const record={method,value:method==='manual'?after.revenue:amount,fee:config.fee,vat:config.vat,...explicit};
   if(parts)record.commissionRowsV1=edits.commissionRowsV1??parts;
   return {after,volume,record,cost,key:JSON.stringify([lines,cost,config,volume,record])};
  }
  function metric(host,label,value){
   const row=el('div','',host);row.className='ot-price-row';row.dataset.priceRow='';
   el('span',label,row);el('strong',value,row);return row;
  }
  function persist(shown,nextRows){
   checkQuote();checkPricing();
   const cost=optionalCost();
   if(shown&&cost!==shown.cost&&d.open&&draft.mode===mode){
    // Keep the user's goal, but require a new confirmation against current costs.
    select('pricing');
    throw Error('Затраты изменились. Проверьте обновлённый расчёт перед подтверждением.');
   }
   if(!shown||proposal(cost).key!==shown.key)throw Error('Затраты или условия изменились. Повторите подбор.');
   const {after,record}=shown;
   const book={...pricingBook,activeMode:mode,[mode]:record};
   if(!nextRows){
    ctx.save({pricingScenarioV1:book});
    acceptPricing(book);pendingPriceSaves.delete(mode);
    if(parts)parts=record.commissionRowsV1;
    for(const key of Object.keys(edits))delete edits[key];
    restore.hidden=true;saveState.textContent='Расчёт сохранён';return;
   }
   const next=structuredClone(draft);
   const basisChanged=(storedBasis?.metres??null)!==record.metres||(storedBasis?.openings??null)!==record.openings;
   const splitChanged=parts&&JSON.stringify(inherited)!==JSON.stringify(record.commissionRowsV1);
   if(offer.total!==after.revenue||beforeFee!==record.fee||draft.vat!==record.vat||basisChanged||splitChanged){
    const change={date:new Date().toISOString(),mode,
     reason:method==='margin'?'Целевая маржинальность':'Договорная цена',
     beforeRows:structuredClone(lines),afterRows:structuredClone(nextRows),beforeFee,afterFee:record.fee,
     beforeVat:draft.vat,afterVat:record.vat,
     beforeTotal:shared.lineCents(1,offer.total),afterTotal:shared.lineCents(1,after.revenue),
     beforePricing:pricingBook?.[mode]??null,afterPricing:record,previousPricingMode:pricingBook?.activeMode??null};
    if(basisChanged){
     change.beforeVolume=structuredClone(storedBasis);change.afterVolume={metres:record.metres,openings:record.openings};
     next.pricingVolumeV1??={};next.pricingVolumeV1[mode]=change.afterVolume;
    }
    next.adjustments=[...(next.adjustments??[]),change];
    if(parts||draft.commissionRowsV1&&beforeFee!==record.fee){
     change.beforeCommissions=structuredClone(draft.commissionRowsV1??null);
     if(parts)next.commissionRowsV1=feeAmounts(record.commissionRowsV1,after);
     else delete next.commissionRowsV1;
     change.afterCommissions=structuredClone(next.commissionRowsV1??null);
    }
    next[mode]=nextRows;next.fee=record.fee;next.vat=record.vat;
   }
   const vatChanged=draft.vat!==record.vat;
   saveQuote({pricingScenarioV1:book},next);
   for(const pending of Object.values(priceScenarios)){
    if(beforeFee!==record.fee||splitChanged){
     delete pending.fee;delete pending.commissionRowsV1;
     delete pending.part0;delete pending.part1;
    }
    if(vatChanged)delete pending.vat;
   }
   pendingPriceSaves.delete(mode);delete priceScenarios[mode];select('quote');
   status.textContent='Цена применена. Черновик КП сохранён.';
  }
  function draw(editing){
   const cost=optionalCost();
   comparePrices(cost);
   restore.hidden=!Object.keys(edits).length;
   let available={};
   try{available=paidVolume().volume;}catch{/* The proposal below shows the validation message. */}
   for(const [key,field] of Object.entries(units)){
    field.disabled=!(available[key]>0);
    if(field!==editing||field.disabled)field.value='';
   }
   costsButton.textContent='Себестоимость · '+rub(cost===null?null:cost/100)+' ›';
   output.replaceChildren();preview=null;pendingPriceSaves.delete(mode);draftPrice.hidden=true;
   saveState.textContent=Object.keys(edits).length?'Есть несохранённые изменения':pricingBook?.[mode]?'Расчёт сохранён':'';
   savePlanButton.disabled=true;
   try{preview=proposal(cost);}
   catch(e){
    if(method==='margin')manual.value='';else {margin.field.value='';margin.slider.value='0';}
    syncTracks();
    el('p',e.message,output);
    if(!offer)button(invalidOffer?'Исправить позиции КП':'Добавить позиции КП',()=>select('quote'),output);
    return;
   }
   const {after,volume,record}=preview;
   const baseline=pricingBook?.[mode]??defaultScenario;
   const dirty=Object.keys(record).some(key=>key==='commissionRowsV1'?
    JSON.stringify(record[key])!==JSON.stringify(baseline[key]??inherited):record[key]!==baseline[key]);
   saveState.textContent=dirty?'Есть несохранённые изменения':pricingBook?.[mode]?'Расчёт сохранён':'';
   if(dirty)pendingPriceSaves.set(mode,()=>persist(preview));
   if(offer&&offer.total!==after.revenue){
    draftPrice.hidden=false;draftPrice.textContent='Сейчас в черновике КП · '+rub(offer.total);
   }
   savePlanButton.disabled=false;
   if(method==='margin')manual.value=after.revenue;
   else{
    margin.field.value=after.margin==null?'':Number(after.margin.toFixed(2));
    margin.slider.value=after.margin??0;
   }
   syncTracks();
   const target=el('div','',output);target.className='ot-price-result';
   el('span',method==='margin'?'Стоимость заказа для такой маржи':'Стоимость заказа',target);
   const headline=el('strong',rub(after.revenue),target);headline.className='ot-price-amount';
   if(current().fullReviewV1?.summary?.stockCostCents===null)
    el('small','Предварительный расчёт. Часть затрат не оценена.',target).className='ot-price-warning';
   const breakdown=el('div','',output);breakdown.className='ot-price-breakdown';breakdown.dataset.priceBreakdown='';
   const profit=metric(breakdown,'Прогноз прибыли',rub(after.profit));
   if(after.profit)profit.dataset.profit=after.profit>0?'positive':'negative';
   for(const [key,field] of Object.entries(units)){
    if(volume[key]&&field!==editing)field.value=Number((after.revenue/volume[key]).toFixed(2));
   }
   if(!volume.metres||!volume.openings)el('small','Для средней цены укажите оплачиваемый объём в разделе «Объём для сравнения цены».',breakdown);
   if(after.revenue>0&&after.profit!==null&&after.profit>=0){
    const bar=el('div','',breakdown);bar.className='ot-price-bar';bar.setAttribute('aria-hidden','true');
    for(const key of ['cost','fee','vat','profit']){
     const segment=el('span','',bar);segment.dataset.part=key;segment.style.flexGrow=String(after[key]/after.revenue);
    }
   }
   if(record.fee)metric(breakdown,'Комиссия',rub(after.fee));
   if(record.vat)metric(breakdown,'Включённый НДС',rub(after.vat));
   if(after.perDay!==null)metric(breakdown,'За рабочий день',rub(after.perDay));
   const approved=current().quoteVersionsV1?.at(-1);
   if(approved)el('small','Зафиксированное КП №'+approved.version+' · '+rub(approved.total),output);
   if(!offer){
    if(invalidOffer)el('p',invalidOffer,output);
    button(invalidOffer?'Исправить позиции КП':'Добавить позиции КП',()=>select('quote'),output);
    return;
   }
   if(beforeFee!==record.fee||draft.vat!==record.vat)
    el('small','Комиссия '+percent(beforeFee)+' → '+percent(record.fee)+' · НДС '+percent(draft.vat)+' → '+percent(record.vat),output);
   let nextRows=lines;
   if(after.revenue!==offer.total){
    try{nextRows=model.quoteAtPrice(lines,{mode,vat:record.vat},after.revenue).rows;}
    catch(e){
     el('p',e.message,output);button('Исправить позиции КП',()=>select('quote'),output);return;
    }
   }
   const shown=preview;
   const apply=button('Применить к черновику КП',()=>persist(shown,nextRows),target);
   apply.className='ot-price-apply';
   el('small','Итог распределяется по позициям пропорционально их стоимости, с округлением до копеек.',target);
   button('Редактировать цены отдельно',editLines,target);
  }
  draw();
 }
 // A short view of the existing simple quote draft. Only its explicit save
 // persists the draft. The order and its transactions are confirmed later.
 function renderStagePrice(){
  d.dataset.stagePrice='';
  d.setAttribute('aria-label','Цена работ');
  el('h3','Цена работ',body);
  const review=()=>model.draftQuote({...current(),quoteDraftsV1:draft});
  const total=document.createElement('output');
  function refresh(){
   status.textContent='';
   try{total.textContent='Итого для заказчика · '+rub(review().total);}
   catch{total.textContent='Итого для заказчика · —';}
  }
  for(const [index,row] of draft.simple.entries()){
   const line=el('div','',body);line.dataset.quoteDraft='';
   const sill=measuredRows&&row[0]==='Подоконники'&&sillVolume(ctx.sills?.());
   if(measuredRows)el('strong',row[0],line);
   if(sill){
    const selectField=(label,items,initial)=>{
     const control=el('select','',el('label',label,line));
     control.setAttribute('aria-label',label);
     for(const [id,title] of items)control.add(new Option(title,id));
     control.value=initial;
     return control;
    };
    el('small',sill.caption,line);
    const purpose=selectField('Вид цены',Object.entries(sillPrices).map(([id,a])=>[id,a[1]]),'combined');
    const unit=selectField('Единица',[['шт.','шт.'],['п/м','п.м.'],['м²','м²']],row[1]);
    const qty=input(line,'Объём',row[2],'text');
    qty.readOnly=true;qty.tabIndex=-1;qty.setAttribute('aria-label','Количество');
    const price=input(line,'Цена',row[3]??'','text');
    price.setAttribute('aria-label','Цена, ₽');price.inputMode='decimal';price.placeholder='0';
    const hint='Изделие и монтаж отдельно — в «Полном КП».';
    const formula=el('small',hint,line);
    formula.dataset.sillFormula='';
    // Keep typed rates local to the chosen role AND unit. Never transfer a price between them.
    const rates=new Map();
    const key=()=>purpose.value+'|'+unit.value;
    price.oninput=()=>{
     rates.set(key(),price.value);
     const v=price.value.trim().replace(',','.');
     row[3]=/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(v)?Number(v):null;
     formula.textContent=hint;
     if(Number.isFinite(row[3])){
      const measure=row[1]==='п/м'?'п.м.':row[1];
      try{
       const amount=shared.lineCents(row[2],row[3]);
       formula.textContent=model.quoteDecimal(row[2],true)+' '+measure+' × '+
        model.quoteDecimal(row[3],true)+' ₽ = '+rub(amount/100);
      }catch{formula.textContent='Проверьте цену.';}
     }
     refresh();
    };
    purpose.onchange=unit.onchange=()=>{
     const [name,,kind]=sillPrices[purpose.value],u=unit.value;
     draft.categories.simple[index]=kind;
     row[0]=name;row[1]=u;row[2]=sill.values[u];
     qty.value=String(row[2]).replace('.',',');
     price.parentElement.firstChild.nodeValue='Цена за '+(u==='п/м'?'п.м.':u)+', ₽';
     price.value=rates.get(key())??'';
     price.oninput();
    };
    purpose.onchange();
    continue;
   }
   for(const [k,name] of ['Название','Единица','Количество','Цена, ₽'].entries()){
    if(measuredRows&&k<2)continue;
    const unit=row[1]==='п/м'?'п.м.':row[1];
    const label=measuredRows?(k===2?'Объём, '+unit:'Цена за '+unit+', ₽'):name;
    const field=input(line,label,row[k]??'','text');
    field.setAttribute('aria-label',name);
    field.readOnly=measuredRows&&k===2;
    if(field.readOnly)field.tabIndex=-1;
    if(k>=2)field.inputMode='decimal';
    if(k===3&&!row[k]){field.value='';field.placeholder='0';row[k]=null;}
    field.oninput=()=>{
     const v=field.value.trim().replace(',','.');
     row[k]=k<2?field.value:/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(v)?Number(v):null;
     refresh();
    };
   }
  }
  body.append(total);refresh();
  el('small','Сохранится черновик КП. План и выполнение подтверждаются отдельно.',body);
  button('Сохранить черновик и вернуться',()=>{
   if(draft.simple.some(row=>row[3]==null)||!review()?.total)throw Error('Укажите цену работ для заказчика.');
   saveQuote();d.close();
  }).dataset.savePlan='';
  const links=el('div','',body);
  button('Полное КП',()=>{delete d.dataset.stagePrice;select('quote');},links);
  button('Отмена',()=>d.close(),links);
 }
 function renderQuote(){
  const heading=el('h3',compactQuote?'КП · '+current().name:'Просчёт и коммерческие предложения',body);
  if(!compactQuote)el('p',current().name,body);
  const state=el('div','',body);state.className='ot-quote-summary';state.dataset.quoteState='';state.setAttribute('aria-live','polite');
  const saved=current().quoteVersionsV1?.at(-1);
  if(saved?.discount&&!current().quoteDraftsV1&&!draft.simple?.length&&!draft.extended?.length){
   const note=el('div','',body);
   el('p','КП №'+saved.version+' · Скидка '+rub(saved.discount)+' учтена в итоге. Новая редакция создаётся отдельно.',note);
   if(saved.rows?.length)button('Скопировать позиции без скидки',()=>{
    checkQuote();
    model.verifyQuoteTotal(saved);
    const copy=model.quoteDraftFromVersion(saved,{copyBeforeDiscount:true});
    if(!copy)throw Error('Проверьте позиции сохранённого КП.');
    copy.vat??=cfg.vat;draft=copy;render();
    status.textContent='Позиции скопированы без скидки. Проверьте сумму перед сохранением.';
   },note);
  }
  const planPreview=fold(body,'Что изменится в расчёте',!compactQuote);
  planPreview.dataset.quotePlanPreview='';
  const planMetrics=el('div','',planPreview);
  const savedDetails=fold(body,'Позиции зафиксированного КП');
  const group=el('div','',body);
  const clientDraft=()=>model.draftQuote({...current(),quoteDraftsV1:draft});
  function chooseMode(mode){
   if(mode===draft.mode)return;
   if(compactQuote&&!draft[mode]?.length&&draft[draft.mode]?.length){
    if(mode==='simple'&&Array.isArray(draft.customerFormV1)){
     root.OtR05Quote.preview(model.customerQuoteForms(clientDraft(),draft.customerFormV1).simple,true);
     return;
    }
    root.OtR05Quote.openSale({host:d,draft,mode,insert:data=>{
     checkQuote();
     if(mode==='extended'&&(draft.customerFormV1||draft.pausedCustomerFormV1)&&data.copy)
      throw Error('Связанные позиции меняются в составе КП.');
     draft[mode]=data.rows;
     draft.categories[mode]=data.categories??data.rows.map(()=>'other');
     draft.mode=mode;render();
     return body.querySelector('[data-quote-draft]');
    }});
    return;
   }
   draft.mode=mode;render();
  }
  for(const [key,title] of [['simple','Простое КП'],['extended','Расширенное КП']]){
   const b=button(compactQuote?title.slice(0,-3):title,()=>chooseMode(key),group);
   b.setAttribute('aria-label',title);
   b.setAttribute('aria-pressed',String(draft.mode===key));
  }
  const priceLink=button('Подобрать цену',()=>select('pricing'),group);
  if(compactQuote){
   group.className='q-columns q-form-switch';group.setAttribute('role','group');group.setAttribute('aria-label','Форма КП');
   heading.after(group);
   if(!ctx.fromProgress){
    const labels=['Листы и затраты','Предпросмотр PDF'];
    for(const [i,control] of [nav.plan,nav.docs].entries()){
     control.setAttribute('aria-label',labels[i]);
     control.textContent=i?'PDF':'Затраты';
    }
   }
   planPreview.append(priceLink);
  }
  if(pendingPriceSaves.has(draft.mode)){
   const savePending=button('Сохранить расчёт',()=>{
    pendingPriceSaves.get(draft.mode)();savePending.hidden=true;
    status.textContent='Расчёт цены сохранён';
   },group);
  }
  const list=fold(body,'Позиции черновика',true);list.dataset.quoteDraft='';
  if(!compactQuote)el('small','Количество и цена каждой строки — продажные значения для заказчика.',list);
  const lines=draft[draft.mode]??=[];
  if(compactQuote&&lines.length){
   const header=el('div','',list);header.className='q-grid';
   for(const name of ['Позиция','Кол-во','Цена, ₽','Сумма, ₽'])el('span',name,header);
  }
  const groupedRows=()=>draft.mode==='extended'?(draft.customerFormV1??draft.pausedCustomerFormV1):null;
  const categoryOptions=[['other','Не определена'],['work','Работы'],['material','Материалы'],['transport','Транспорт'],['extra','Дополнительные расходы']];
  draft.categories??={};
  const categories=draft.categories[draft.mode]??=[];
  if(categories.length!==lines.length){categories.length=0;categories.push(...lines.map(()=> 'other'));}
  function addRows(rows,category='other'){
   const assignments=groupedRows();
   for(const row of rows){
    lines.push(row);categories.push(category);
    if(Array.isArray(assignments))assignments.push(null);
   }
  }
  const drawCustomerForms=draft.mode==='extended'?customerFormsEditor(lines,refresh):null;

  const summary=fold(body,'Сверка с раскроем и фактом');
  const costs=el('div','',summary);
  function quoteVolume(offer){
   return model.quotePricingVolume(offer,draft.pricingVolumeV1?.[draft.mode],draft.customerFormV1);
  }
  function estimate(revenue,cost,fee=draft.fee??cfg.fee){
   return model.finance(revenue,cost,{...cfg,fee,vat:draft.vat});
  }
  function showComparison(host,before,after,volume){
   for(const [label,x,y,format] of [
    ['Себестоимость',before.cost,after.cost,rub],['Комиссия',before.fee,after.fee,rub],
    ['Включённый НДС',before.vat,after.vat,rub],['Прогноз прибыли',before.profit,after.profit,rub],
    ['Маржинальность',before.margin,after.margin,percent],
    ['Средняя цена заказа за оплачиваемый п.м.',volume.metres?before.revenue/volume.metres:null,volume.metres?after.revenue/volume.metres:null,rub],
    ['В среднем за окно в КП',volume.openings?before.revenue/volume.openings:null,volume.openings?after.revenue/volume.openings:null,rub],
   ])el('p',label+' · '+format(x)+' → '+format(y),host);
  }
  function refresh(){
   drawCustomerForms?.();
   state.replaceChildren();
   costs.replaceChildren();
   planMetrics.replaceChildren();
   const order=current(),saved=order.quoteVersionsV1?.at(-1);
   savedDetails.hidden=!saved;
   if(saved&&savedDetails.dataset.version!==String(saved.version)){
    savedDetails.replaceChildren();
    savedDetails.dataset.version=saved.version;
    el('summary','Позиции КП №'+saved.version,savedDetails);
    if(saved.discount)el('p','Скидка · '+rub(saved.discount),savedDetails);
    for(const [name,unit,qty,price] of saved.rows??[]){
     el('p',name+' · '+qty+' '+unit+' × '+rub(price),savedDetails);
    }
   }
   let offer;
   delete state.dataset.invalid;
   const savedLabel=saved?'КП №'+saved.version+' · '+rub(saved.total):'';
   try{offer=model.quote(lines,{project:order.name,version:'черновик',mode:draft.mode,vat:draft.vat});}catch(e){
    state.dataset.invalid=lines.length?'error':'empty';
    if(saved)el('p',savedLabel,state);
    el('p',lines.length?'Проверьте черновик: '+e.message:saved&&!compactQuote?'Черновика нет':'Добавьте позиции КП',state);return;
   }
   const fee=draft.fee??cfg.fee;
   const preview=estimate(offer.total,optionalCost(),fee);
   const length=value=>value>0?value.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:3})+' п.м.':'—';
   const linearRows=offer.rows.filter(([,unit])=>/^(м|пм|мп|погм|погонныйметр)$/iu.test(unit.replace(/[.\s/]/g,'')));
   const details=[
    ['quote','Цена заказчику',rub(preview.revenue)],
    ['linear','Сумма погонных строк КП',length(linearRows.reduce((n,r)=>n+r[2],0))],
   ];
   try{
    const slopes=model.measurementVolume(ctx.measure()).metres;
    const sills=(ctx.sills?.()??[]).reduce((n,s)=>n+s.length*s.count/1000,0);
    details.push(['slopes','Откосы по замерам',length(slopes)],['sills','Подоконники по замерам',length(sills)],
     ['measured','Итого производственный метраж',length(slopes+sills)]);
   }catch{/* Invalid measurements cannot supply a production volume. */}
   details.push(['cost','Производственные затраты без удержаний',rub(preview.cost)],
    ['fee','Комиссия по черновику',rub(preview.fee)]);
   if(draft.vat)details.push(['vat','Включённый НДС',rub(preview.vat)]);
   details.push(['profit','Плановая прибыль по черновику',rub(preview.profit)],
    ['margin','Маржинальность по черновику',percent(preview.margin)]);
   for(const [key,label,value] of details)el('p',label+' · '+value,planMetrics).dataset.quotePlanMetric=key;
   if(preview.cost===null)el('p','Производственные затраты не определены. Прибыль и маржинальность не рассчитаны.',planMetrics);
   const savedFee=saved?.fee??model.terms(order.importedTermsV1??order.calculationV1?.terms).fee;
   const volume=quoteVolume(offer);
   const basis=draft.pricingVolumeV1?.[draft.mode];
   const sameVolume=saved?.pricingVolumeV1?saved.pricingVolumeV1.metres===volume.metres&&saved.pricingVolumeV1.openings===volume.openings:
    basis?.metres==null&&basis?.openings==null;
   const unchanged=saved&&sameVolume&&saved.mode===offer.mode&&saved.vat===offer.vat&&savedFee===fee&&
    (draft.mode!=='extended'||JSON.stringify(saved.customerFormV1)===JSON.stringify(draft.customerFormV1))&&
    saved.total===offer.total&&JSON.stringify(saved.rows)===JSON.stringify(offer.rows);
   if(unchanged)el('p',savedLabel+' · изменений нет',state);
   else {
    if(saved)el('p',savedLabel,state);
    el('p','Черновик КП · '+rub(offer.total),state);
    if(saved){
     const delta=shared.lineCents(1,offer.total)-shared.lineCents(1,saved.total);
     el('p',delta?'Разница к КП №'+saved.version+' · '+(delta>0?'+':'')+rub(delta/100):'Черновик отличается, сумма не изменилась',state);
    }
   }
   if(Array.isArray(order.importedCostsV1)){
    try{
     const {plan,variant}=committedPlan();
     if(variant.missingMaterials?.length)throw Error('Укажите цены материалов');
     const savedPlan=model.finance(offer.total,variant.total,{...plan.config,fee:draft.fee??plan.config.fee,vat:draft.vat});
     const currentPlan=estimate(offer.total,baseCost(),fee);
     if(['cost','profit','perDay'].some(key=>savedPlan[key]!==currentPlan[key])){
      el('h4','По сохранённому раскрою',costs);
      for(const [label,value] of [
       ['Себестоимость',savedPlan.cost],['Прибыль',savedPlan.profit],['За рабочий день',savedPlan.perDay],
      ])el('p',label+' · '+rub(value),costs);
     }
    }catch{/* An imported estimate may have no saved cutting plan. */}
   }
   const actual=ctx.profit();
   el('p','По подтверждённым работам · '+rub(actual.earned>0||actual.hasActualCost?actual.current:null)+' · маржа '+percent(actual.current===null||!actual.earned?null:actual.current/actual.earned*100),costs);
  }
  for(const [i,row] of lines.entries()){
   const detail=fold(list,'');
   const head=detail.querySelector('summary');
   const cells=compactQuote?['span','span','span','strong'].map(tag=>el(tag,'',head)):null;
   if(cells){detail.className='q-sale';head.className='q-grid';}
   const updateRow=()=>{
    let amount=null;
    if(Number.isFinite(row[2])&&row[2]>0&&Number.isFinite(row[3])&&row[3]>=0){
     try{amount=shared.lineCents(row[2],row[3])/100;}catch{/* A partial editor value is not a valid quote line. */}
    }
    const name=row[0]||'Позиция '+(i+1);
    if(!cells){head.textContent=name+' · '+rub(amount);return;}
    const decimal=value=>Number.isFinite(value)?model.quoteDecimal(value,true):'—';
    const values=[name,decimal(row[2])+' '+row[1],decimal(row[3]),amount===null?'—':decimal(amount)];
    cells.forEach((cell,j)=>cell.textContent=values[j]);
    head.setAttribute('aria-label',name+' · '+values[1]+' × '+values[2]+' ₽ · '+rub(amount));
   };
   updateRow();
   const fields=compactQuote?el('div','',detail):detail;
   if(compactQuote)fields.className='q-columns';
   for(const [k,label] of ['Название','Единица','Количество','Цена, ₽'].entries()){
    const f=input(fields,label,row[k]??'','text');
    if(k>=2)f.inputMode='decimal';
    f.oninput=()=>{
     const value=f.value.trim().replace(',','.');
     row[k]=k<2?f.value:/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(value)?Number(value):null;
     updateRow();refresh();
    };
   }
   const category=el('select','',el('label','Категория',detail));
   for(const [v,t] of categoryOptions)category.add(new Option(t,v));
   category.value=categories[i];category.onchange=()=>{categories[i]=category.value;render();};
   button('Убрать строку',()=>{
    lines.splice(i,1);categories.splice(i,1);
    const assignments=groupedRows();
    if(Array.isArray(assignments))assignments.splice(i,1);
    render();
   },detail);
  }
  const quick=compactQuote?el('div','',list):list;
  if(compactQuote)quick.className='q-columns';
  const more=compactQuote?fold(list,'Раскрой, транспорт и доплаты'):list;
  if(compactQuote){
   const add=button('＋ Добавить позицию',()=>root.OtR05Quote.openSale({
    host:d,draft,mode:draft.mode,work:current(),catalog:ctx.saleCatalog,rub,
    insert:data=>{
     checkQuote();
     if(lines.length>=300)throw Error('В КП допускается до 300 позиций.');
     addRows(data.rows,data.categories[0]);render();
     return body.querySelectorAll('[data-quote-draft] > details.q-sale').item(lines.length-1);
    }
   }),quick);
   add.setAttribute('aria-label','Добавить позицию');
  }
  button('+ Строка КП',()=>{
   addRows([['','шт.',1,0]]);render();
   if(compactQuote){
    const row=body.querySelectorAll('[data-quote-draft] > details.q-sale').item(lines.length-1);
    if(row){row.open=true;row.querySelector('input').focus();}
   }
  },compactQuote?more:quick);
  if(ctx.saleCatalog&&!compactQuote){
   try{
    const items=ctx.saleCatalog();
    if(items.length){
     const select=el('select','',list);select.setAttribute('aria-label','Добавить в КП из справочника');
     select.add(new Option('Из справочника…',''));
     for(const [i,item] of items.entries())select.add(new Option(item.name+' · '+(Number.isFinite(item.salePrice)?rub(item.salePrice):'цена не задана'),String(i)));
     select.onchange=()=>{
      if(select.value==='')return;
      const item=items[Number(select.value)];
      addRows([[item.name,item.unit,1,Number.isFinite(item.salePrice)?item.salePrice:null]],'material');
      render();
     };
    }
   }catch{el('small','Справочник недоступен. Добавьте строку вручную.',list);}
  }
  if(current().importedCatalogV1?.length){
   const catalog=fold(list,'Позиции из импортированного справочника');
   for(const a of current().importedCatalogV1)button('+ '+a[0]+' · '+rub(a[3]),()=>{addRows([[a[0],a[1],1,a[3]]]);render();},catalog);
  }

  button('Добавить объём работ',()=>{
   const rows=ctx.works();
   if(!rows.length)throw Error('Сначала добавьте оконные замеры');
   const norm=u=>String(u).trim().toLowerCase().replace(/[.\s/]/g,'').replace(/^(?:пм|мп)$/,'м');
   // The measured sill may already be priced by piece or area in the short form.
   const fresh=rows.filter(([name,u])=>!lines.some(r=>name==='Подоконники'?
    Object.values(sillPrices).some(a=>a[0]===r[0]):r[0]===name&&norm(r[1])===norm(u)));
   if(!fresh.length)throw Error('Работы из замера уже есть в КП. Проверьте объём в существующих строках.');
   addRows(fresh,'work');render();
  },quick);
  button('Добавить материалы из выбранного раскроя',()=>{
   const {variant}=measuredPlan();
   const rows=model.pendingQuoteMaterials(variant,lines);
   if(!rows.length)throw Error('Материалы уже есть в КП или исключены из расчёта.');
   if(lines.length+rows.length>300)throw Error('В КП можно добавить до 300 позиций.');
   addRows(rows,'material');
   render();
   status.textContent='Добавлено позиций из раскроя · '+rows.length;
  },more);
  button('+ Транспорт',()=>{addRows([['Транспорт','усл.',1,0]],'transport');render();},more);
  button('+ Дополнительные расходы',()=>{addRows([['Дополнительные расходы','усл.',1,0]],'extra');render();},more);
  const history=Array.isArray(draft.adjustments)?draft.adjustments:[];
  const log=fold(body,'История корректировок · '+history.length);
  for(const entry of history.slice().reverse()){
   el('p',entry.date+' · '+entry.reason+' · '+rub(entry.beforeTotal/100)+' → '+rub(entry.afterTotal/100)+(entry.undone?' · отменено':''),log);
  }
  const last=history.at(-1);
  if(last&&!last.undone&&last.mode===draft.mode){
   button('Отменить последнюю корректировку',()=>{
    const basis=draft.pricingVolumeV1?.[draft.mode]??null;
    if(JSON.stringify(lines)!==JSON.stringify(last.afterRows)||(draft.fee??cfg.fee)!==last.afterFee||
       (last.afterVat!==undefined&&draft.vat!==last.afterVat)||
       ('afterCommissions' in last&&JSON.stringify(draft.commissionRowsV1??null)!==JSON.stringify(last.afterCommissions))||
       (last.afterVolume!==undefined&&JSON.stringify(basis)!==JSON.stringify(last.afterVolume)))throw Error('Черновик изменился. Автоматическая отмена недоступна.');
    if(!confirm('Восстановить условия черновика до этой корректировки?'))return;
    draft[draft.mode]=structuredClone(last.beforeRows);draft.fee=last.beforeFee;
    if(last.beforeVat!==undefined)draft.vat=last.beforeVat;
    if('beforeCommissions' in last){
     if(last.beforeCommissions===null)delete draft.commissionRowsV1;
     else draft.commissionRowsV1=structuredClone(last.beforeCommissions);
    }
    if(last.beforeVolume!==undefined){
     if(last.beforeVolume===null)delete draft.pricingVolumeV1[draft.mode];
     else draft.pricingVolumeV1[draft.mode]=structuredClone(last.beforeVolume);
    }
    if(last.afterPricing&&JSON.stringify(pricingBook?.[draft.mode])===JSON.stringify(last.afterPricing)){
     const restored={...pricingBook};
     if(last.beforePricing)restored[draft.mode]=last.beforePricing;else delete restored[draft.mode];
     if(restored.activeMode===draft.mode)restored.activeMode=last.previousPricingMode??(restored.simple?'simple':'extended');
     pricingBook=restored.simple||restored.extended?restored:null;undoPricing=true;
    }
    pendingPriceSaves.delete(draft.mode);delete priceScenarios[draft.mode];
    draft.adjustments=history.map((e,i)=>i===history.length-1?{...e,undone:true,undoneAt:new Date().toISOString()}:e);
    render();
   },log);
  }
  const adjust=fold(body,'Корректировка коммерческой стоимости');
  const kind=el('select','',adjust);
  kind.add(new Option('Скидка','discount'));kind.add(new Option('Надбавка','increase'));
  const method=el('select','',adjust);
  for(const [v,t] of [['percent','Процент'],['fixed','Сумма, ₽'],['unit','Изменение ставки, ₽/ед.']])method.add(new Option(t,v));
  const value=input(adjust,'Величина корректировки',0);
  const reason=input(adjust,'Основание','','text');
  const scope=el('select','',adjust);scope.setAttribute('aria-label','Область корректировки');
  for(const [v,t] of [['all','Всё КП'],['work','Работы'],['material','Материалы'],['transport','Транспорт'],['extra','Дополнительные расходы'],['selected','Выбранные позиции']])scope.add(new Option(t,v));
  const targets=fold(adjust,'Позиции и категории',false);
  const fields=lines.map((r,i)=>{
   const item=fold(targets,r[0]||'Позиция '+(i+1));
   const label=el('label','Включить в выбранные позиции',item),check=el('input','',label);check.type='checkbox';check.checked=true;
   const category=el('select','',item);category.setAttribute('aria-label','Категория позиции '+(i+1));
   for(const [v,t] of [['other','Не определена'],['work','Работы'],['material','Материалы'],['transport','Транспорт'],['extra','Дополнительные расходы']])category.add(new Option(t,v));
   category.value=categories[i];category.onchange=()=>{categories[i]=category.value;result.replaceChildren();};
   return {check,category};
  });
  scope.onchange=()=>{targets.open=scope.value!=='all';result.replaceChildren();};
  el('p','Для скидки по категории укажите её у нужных строк. Категории не угадываются по названию.',adjust);
  const result=el('div','',adjust);result.dataset.quoteAdjustment='';
  function calculateAdjustment(){
   model.quote(lines,{mode:draft.mode,vat:draft.vat});
   const source=lines.map((r,i)=>({id:String(i),domain:'commercial',qty:r[2],unit:r[1],amount:shared.lineCents(r[2],r[3])}));
   const ids=fields.flatMap((f,i)=>scope.value==='all'||(scope.value==='selected'?f.check.checked:f.category.value===scope.value)?[String(i)]:[]);
   if(!ids.length&&number(value,'корректировка')!==0)throw Error('Выберите позиции или назначьте категорию');
   const p=model.adjustmentPreview(source,number(value,'корректировка')===0?[]:[{id:'preview',domain:'commercial',kind:kind.value,mode:method.value,value:number(value,'корректировка'),scope:{id:ids},base:'original',reason:reason.value}]);
   const next=lines.map((r,i)=>p.rows[i].amount===source[i].amount?[...r]:[...r.slice(0,3),p.rows[i].amount/100/r[2]]);
   const q=model.quote(next,{mode:draft.mode,vat:draft.vat});
   if(Math.round(q.total*100)!==p.totals.commercial.after)throw Error('Цена единицы не сохраняет итог до копейки');
   const cost=optionalCost(),volume=quoteVolume(q);
   return {next,p,cost,volume,signature:JSON.stringify({lines,ids,categories,cost,volume,kind:kind.value,mode:method.value,value:value.value,reason:reason.value,vat:draft.vat})};
  }
  button('Сравнить стоимость',()=>{
   result.replaceChildren();
   const a=calculateAdjustment();
   el('p','Было '+rub(a.p.totals.commercial.before/100)+' → '+rub(a.p.totals.commercial.after/100),result);
   el('p','Внутренняя себестоимость не меняется. Согласованное КП не изменяется.',result);
   const before=estimate(a.p.totals.commercial.before/100,a.cost),after=estimate(a.p.totals.commercial.after/100,a.cost);
   showComparison(result,before,after,a.volume);

   button('Применить к черновику',()=>{
    const b=calculateAdjustment();
    if(a.signature!==b.signature)throw Error('Данные изменились. Повторите сравнение.');
    if(!confirm('Применить корректировку только к черновику КП?'))return;
    if(JSON.stringify(lines)===JSON.stringify(b.next))throw Error('Нет изменений');
    draft.adjustments=[...history,{date:new Date().toISOString(),mode:draft.mode,reason:reason.value.trim()||(kind.value==='discount'?'Скидка':'Надбавка'),beforeRows:structuredClone(lines),afterRows:structuredClone(b.next),beforeFee:draft.fee??cfg.fee,afterFee:draft.fee??cfg.fee,beforeTotal:b.p.totals.commercial.before,afterTotal:b.p.totals.commercial.after,details:b.p.history}];
    draft[draft.mode]=b.next;render();
   },result);
  },adjust);
  const terms=compactQuote?fold(body,'Оплата, сроки и гарантия'):body;
  for(const [key,label] of model.customerConditionFields){
   const caption=label+' для клиента';
   const field=el('textarea','',el('label',caption,terms));
   field.setAttribute('aria-label',caption);
   field.rows=3;field.value=draft[key]??'';
   field.oninput=()=>{
    if(field.value.trim())draft[key]=field.value;
    else delete draft[key];
   };
  }
  el('small','Необязательные условия для клиентского КП. Не меняют график работ, оплаты и начисления.',terms);
  if(!compactQuote)el('small','Черновик сохраняется только в этом заказе и не меняет зафиксированное КП.',body);
  const saveDraft=button(ctx.fromProgress?'Сохранить черновик и вернуться':'Сохранить черновик',()=>{
   const q=model.quote(lines,{project:current().name,version:'черновик',mode:draft.mode,vat:draft.vat});
   if(ctx.fromProgress&&q.total<=0)throw Error('Укажите цену работ для заказчика.');
   quoteVolume({rows:lines,mode:draft.mode});
   saveQuote();status.textContent='Черновик сохранён';
   if(ctx.fromProgress)d.close();
  });
  const approvedHistory=fold(body,'Сохранённые редакции КП');
  const drawVersions=()=>{
   approvedHistory.replaceChildren();
   el('summary','Сохранённые редакции КП',approvedHistory);
   for(const q of [...(current().quoteVersionsV1||[])].reverse()){
    el('p','КП №'+q.version+' · '+rub(q.total)+(q.approvedAt?' · '+new Date(q.approvedAt).toLocaleDateString('ru-RU'):''),approvedHistory);
   }
  };
  drawVersions();

  if(!compactQuote)el('small','Фиксация создаёт новую версию КП. Статус заказа и журнал не меняются.',body);
  const approval=el('div','',body);
  const offerForApproval=()=>{
   const o=current(), versions=o.quoteVersionsV1||[];
   const snapshot={...model.quote(lines,{project:o.name,version:(versions.at(-1)?.version??0)+1,mode:draft.mode,vat:draft.vat,...model.customerConditions(draft)}),fee:draft.fee??cfg.fee};
   const parts=feeParts(draft.commissionRowsV1,snapshot.fee);
   if(parts)snapshot.commissionRowsV1=feeAmounts(parts,model.savedQuoteFinance(o,snapshot,null));
   if(categories.length===lines.length&&categories.some(v=>v!=='other'))snapshot.categoriesV1=categories.slice();
   if(draft.mode==='extended'&&draft.customerFormV1){
    model.customerQuoteForms(snapshot,draft.customerFormV1);
    snapshot.customerFormV1=structuredClone(draft.customerFormV1);
   }
   snapshot.pricingVolumeV1=quoteVolume(snapshot);
   if(draft.mode==='simple'){
    try{
     const volume=model.measurementVolume(ctx.measure());
     if(volume.openings>0&&volume.metres>0)snapshot.measurementVolume=volume;
    }catch{/* Physical measurements are optional for a commercial quote. */}
   }
   const cost=optionalCost();
   return {o,versions,snapshot,cost,key:JSON.stringify({versions,snapshot,cost})};
  };
  const freeze=button('Зафиксировать версию КП',()=>{
   approval.replaceChildren();
   const plan=offerForApproval(), previous=plan.versions.at(-1);
   el('p','Стоимость КП · '+(previous?rub(previous.total):'—')+' → '+rub(plan.snapshot.total),approval);
   for(const [key,label] of model.customerConditionFields)
    if(plan.snapshot[key]||previous?.[key])el('p',label+' в новой версии · '+(plan.snapshot[key]||'не указаны'),approval);
   for(const [key,label] of [['metres','Оплачиваемый объём всего КП, п.м.'],['openings','Окон в этом КП, шт.']]){
    const before=previous?.pricingVolumeV1?.[key],after=plan.snapshot.pricingVolumeV1[key];
    if(before!=null||after!==null)el('p',label+' · '+(before??'—')+' → '+(after??'—'),approval);
   }
   if(plan.cost!==null){
    const from=previous?model.savedQuoteFinance(plan.o,previous,plan.cost):null;
    const to=model.savedQuoteFinance(plan.o,plan.snapshot,plan.cost);
    for(const [label,x,y,format] of [
     ['Плановая себестоимость',from?.cost,to.cost,rub],['Комиссия',from?.fee,to.fee,rub],
     ['Включённый НДС',from?.vat,to.vat,rub],['Плановая прибыль',from?.profit,to.profit,rub],
     ['Маржинальность',from?.margin,to.margin,percent],
    ])el('p',label+' · '+format(x??null)+' → '+format(y),approval);
   }
   button('Подтвердить новую версию КП',()=>{
    const now=offerForApproval();
    if(now.key!==plan.key)throw Error('Данные изменились. Повторите сравнение.');
    const saved={...now.snapshot,approvedAt:new Date().toISOString()};
    const patch={quoteVersionsV1:[...now.versions,saved]};
    if(!now.versions.length&&!now.o.costCompareBaselineV1&&now.cost!==null){
     const initialPlan=model.savedQuoteFinance(now.o,saved,now.cost);
     patch.costCompareBaselineV1=root.OtCostCompare.snapshot({
      quote:saved.total,cost:now.cost/100,profit:initialPlan.profit,sourceId:'quote:'+saved.version,
     });
    }
    saveQuote(patch);
    status.textContent='КП №'+saved.version+' зафиксировано';
    approval.replaceChildren();drawVersions();refresh();
   },approval);
  });
  if(compactQuote){
   const actions=el('div','',body);actions.className='q-columns q-actions';
   actions.append(saveDraft,freeze);
   const options=fold(body,'Расчёт и история');
   options.append(planPreview,summary,savedDetails,log,approvedHistory);
   const preview=button('КП для клиента',()=>{
    const source=clientDraft()??(saved?.rows?.length?{...saved,project:saved.project||current().name}:null);
    if(!source)throw Error('Добавьте позиции КП.');
    root.OtR05Quote.preview(source,false);
   });
   preview.hidden=!lines.length&&!(saved?.discount&&!draft.simple?.length&&!draft.extended?.length);
   list.after(terms,preview,actions,approval,options);
  }
  refresh();
  ctx.mountLegacyQuote?.(body);
  const analysis=productionPanel(body,()=>{
   const order=current();
   const offer=version.value==='saved'?model.orderQuote(order):
    {...model.quote(lines,{project:order.name,version:'черновик',mode:draft.mode,vat:draft.vat}),fee:draft.fee??cfg.fee};
   if(order.importedCostsV1?.length===0)throw Error('Для сверки добавьте позиции плановой себестоимости.');
   const source=currentCostSource();
   return {project:order.name,version:offer.version,offers:[{id:order.id,name:order.name,offer}],revenue:shared.lineCents(1,offer.total),
    costs:source.rows,total:source.total,historic:!!order.importedPaidWorksV1?.length,
    label:(version.value==='saved'?'Зафиксированное КП':'Черновик КП')+
     (Array.isArray(order.importedCostsV1)?' и текущая смета затрат':' и смета по замерам')};
  });
  const versionLabel=el('label','Версия для сверки',analysis);
  analysis.querySelector('summary').after(versionLabel);
  const version=el('select','',versionLabel);
  if(current().quoteVersionsV1?.length)version.add(new Option('Зафиксированное КП','saved'));
  version.add(new Option('Черновик КП','draft'));
  version.onchange=()=>analysis.querySelector('button').click();
 }
 function renderDocuments(){
  el('h3','Документы заказа',body);
  const o=current();
  const packet=ctx.packet?.(o);
  function checkDocument(){
   if(packet&&!packet.fresh())throw Error('Карточка изменилась. Откройте документы заново.');
  }
  if(ctx.mountRequisites)ctx.mountRequisites(fold(body,'Реквизиты заказчика'));
  const versions=o.quoteVersionsV1||[];
  const version=el('select','',el('label','Версия КП для PDF',body));
  version.setAttribute('aria-label','Версия КП для PDF');
  for(const q of [...versions].reverse())version.add(new Option('КП №'+q.version+' · '+rub(q.total),String(q.version)));
  if(o.commercialOffer)version.add(new Option('Ранее сохранённое КП','legacy'));
  version.add(new Option('Текущий черновик','draft'));
  const documentType=el('select','',el('label','Документ PDF',body));
  documentType.setAttribute('aria-label','Документ PDF');
  labels.forEach((name,i)=>documentType.add(new Option(i===0?'КП заказчику':name,String(i))));
  if(ctx.consoleAction==='supply')documentType.value='3';
  const packetOption=new Option('Комплект · 7 PDF и ZIP','packet');
  if(packet)documentType.add(packetOption);
  const note=el('p','',body);note.className='ot-document-note';
  const single=el('div','',body),bundle=el('div','',body);
  const singleAction=(label,fn)=>button(label,fn,single);
  const formLabel=el('label','Форма из продажной сметы',single);
  const form=el('select','',formLabel);
  form.setAttribute('aria-label','Форма из продажной сметы');
  form.add(new Option('Расширенное КП','extended'));form.add(new Option('Простое КП','simple'));
  const geometryLabel=el('label','Размеры и эскизы в PDF',single);
  geometryLabel.className='ot-document-geometry';
  const geometry=el('input','',geometryLabel);geometry.type='checkbox';
  const screen=document.createElement('div');
  const savedVersion=()=>versions.find(q=>String(q.version)===version.value);
  function selectedQuote(){
   if(version.value==='legacy'){
    const a=ctx.legacy();
    return {project:o.name,version:'сохранённая',rows:a.lines.map(x=>[x.name,x.unit,x.quantity,x.amount/100/x.quantity]),
     discount:a.discount/100,total:a.total/100,vat:0};
   }
   const saved=savedVersion();
   // Older versions may have no project label. Keep the saved snapshot immutable.
   if(saved)return String(saved.project??'').trim()?saved:{...saved,project:o.name};
   if(version.value!=='draft')throw Error('Выберите версию КП.');
   const offer=model.draftQuote({...o,quoteDraftsV1:{...draft,fee:draft.fee??cfg.fee}});
   if(!offer)throw Error('Добавьте позиции КП');
   return offer;
  }
  function customerQuote(source=selectedQuote()){
   model.verifyQuoteTotal(source);
   model.quotePayment.validate(source);
   const assignments=currentForms();
   return assignments&&form.value==='simple'?model.customerQuoteForms(source,assignments).simple:source;
  }
  function payload(i){
   if(i===0){
    const source=selectedQuote();
    const quote=customerQuote(source);
    if(!geometry.checked)return {quote};
    const rows=root.OtCalcPacket.customerGeometry(o,source,{draft:version.value==='draft',measure:ctx.measure,sills:ctx.sills});
    if(!rows.length)status.textContent='Для выбранной версии КП нет размеров и эскизов. PDF сформирован без приложения.';
    return {quote,customerGeometry:rows};
   }
   const order=current(), header={project:o.name,version:'просчёт'};
   if(i===1){
    const {plan,variant}=committedPlan();
    return {quote:header,format:variant.format,parts:plan.items.map(x=>({...x,id:x.id+' '+x.label})),sheets:variant.sheets,bars:plan.bars};
   }
   const source=currentCostSource();
   if(!source)throw Error('Заполните плановые затраты для внутреннего расчёта');
   const costs=source.rows.map(a=>[null,order.id,a.name,a.category,a.qty,a.unit,a.price]);
   if(i===2){
    const quote=selectedQuote();
    return {quote,costs,finance:model.savedQuoteFinance(order,quote,source.total)};
   }
   if(!Array.isArray(order.importedCostsV1)){
    const {variant}=measuredPlan();
    const catalog=variant.costs.map(a=>[a.name,a.unit,a.price,a.sale??'—',a.category]);
    const planned=variant.costs.map(a=>[null,order.id,a.name,a.category,a.qty,a.unit,a.price]);
    return {quote:header,costs:planned,catalog};
   }
   const materials=new Set(model.calculationCostGroups(source).groups.find(g=>g.id==='materials').rows.map(a=>a.id));
   const catalog=source.rows.map((a,i)=>{
    const item=order.importedCatalogV1?.find(row=>row[0]===a.name&&row[1]===a.unit);
    const category=item?.[4]??(materials.has(a.id)?'Материалы':'—');
    costs[i][3]=category==='Материал'?'Материалы':category;
    return [a.name,a.unit,a.price,item?.[3]??'—',category];
   });
   return {quote:header,costs,catalog};
  }
  function clear(){clearPreview();screen.replaceChildren();}
  function currentForms(){
   if(version.value==='draft')return draft.mode==='extended'?draft.customerFormV1:null;
   const saved=savedVersion();
   return saved?.mode==='extended'?saved.customerFormV1:null;
  }
  function selectDocument(){
   clear();status.textContent='';
   const saved=savedVersion();
   packetOption.disabled=!saved;
   // A draft never inherits the preceding version's frozen packet or preview.
   if(!saved&&documentType.value==='packet')documentType.value='0';
   single.hidden=documentType.value==='packet';
   bundle.replaceChildren();
   if(single.hidden){
    note.textContent='Зафиксированное КП №'+saved.version;
    root.OtCalcPacket.mount(el('div','',bundle),o,packet,saved);
   }else{
    const i=Number(documentType.value);
    note.textContent=[
     'Только коммерческие условия', 'Карта по сохранённому раскрою',
     'Внутренний документ по текущей смете затрат', 'Заявка по текущему плану', 'Внутренний справочник'
    ][i]+([0,2].includes(i)?'':' · выбор КП не влияет на этот документ');
    if(!saved&&packet)note.textContent+='. Для комплекта выберите зафиксированное КП.';
   }
   form.value='extended';formLabel.hidden=documentType.value!=='0'||!currentForms();
   copy.disabled=copy.hidden=documentType.value!=='0';
   copy.style.display=copy.hidden?'none':'';copyStatus.textContent='';
   geometry.disabled=documentType.value!=='0';geometryLabel.hidden=geometry.disabled;
   geometryLabel.style.display=geometry.disabled?'none':'';
  }
  const renderPdf=()=>{
   checkDocument();
   const i=Number(documentType.value);
   return shared.renderDocumentPages(payload(i),i);
  };
  singleAction('Открыть предпросмотр',()=>{
   clear();
   const pages=renderPdf();
   const info=el('p','',screen);
   const image=el('img','',screen);image.alt='Страница документа';image.style.cssText='display:block;width:100%;height:auto';
   let index=0;
   const move=()=>{
    clearPreview();
    previewUrl=URL.createObjectURL(new Blob([pages[index].bytes],{type:'image/jpeg'}));
    image.src=previewUrl;info.textContent='Страница '+(index+1)+' из '+pages.length;
    previous.disabled=index===0;next.disabled=index===pages.length-1;
   };
   const previous=button('‹ Предыдущая',()=>{index--;move();},screen);
   const next=button('Следующая ›',()=>{index++;move();},screen);
   move();
  });
  singleAction('Скачать PDF',()=>{
   const i=Number(documentType.value);
   const url=URL.createObjectURL(shared.pdfBytes(renderPdf()));
   const a=document.createElement('a');
   a.href=url;
   const revision=version.value==='draft'?'Черновик':version.value==='legacy'?'Ранее сохранённое КП':'КП №'+version.value;
   a.download=(labels[i]+' — '+o.name+([0,2].includes(i)?' — '+revision:'')).replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
   d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  });
  const copy=singleAction('Копировать клиентское КП',async()=>{
   if(documentType.value!=='0')return;
   try{checkDocument();await navigator.clipboard.writeText(model.customerQuoteText(customerQuote(),shared));copyStatus.textContent='КП скопировано';}
   catch(e){copyStatus.textContent='Не удалось скопировать КП. '+e.message;}
  });
  const copyStatus=el('p','',single);copyStatus.setAttribute('role','status');
  version.onchange=documentType.onchange=selectDocument;form.onchange=()=>{clear();copyStatus.textContent='';};
  geometry.onchange=()=>{clear();status.textContent='';};
  selectDocument();
  single.append(screen);
 }
 d.onclose=()=>{
  // Browser history can close this dialog directly, bypassing its close button.
  try{finishPricing();}catch(e){alert(e.message);}
  finally{clearPreview();d.remove();ctx.close?.();}
 };
 try{if(firstPlan&&!ctx.readOnly)renderStagePrice();else render();document.body.append(d);d.showModal();return d;}
 catch(e){d.remove();throw e;}
}
root.OtOrderPlanningUI={open,productionPanel,materialsDraftPanel,sillVolume,firstQuoteAvailable};
})(globalThis);
