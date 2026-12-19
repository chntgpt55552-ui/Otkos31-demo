/* A payment condition belongs to the private commercial draft. It is not a receipt.
   Keep the condition as a single readable line so existing editors, copies and
   frozen versions work without a schema change. Never persist a computed balance. */
window.OtR05Quote=(()=>{
 'use strict';
 const key='customerPaymentTermsV1';
 const {suffix,decimal,amount,paid}=window.OtOrderPlanning.quotePayment;
 const shared=window.OtOrderShared, model=window.OtOrderPlanning;
 const el=(parent,tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);return node;
 };
 const button=(parent,title,action)=>{
  const b=el(parent,'button',title);b.type='button';b.onclick=action;return b;
 };
 // Only commercial rows enter this dialog. A second form starts with
 // explicit sales lines, never amounts from the cost or payroll plans.
 function openSale({host,draft,mode,work,catalog:readCatalog,rub,insert}){
  const creating=mode!==draft.mode;
  const title=creating?(mode==='simple'?'Простое КП':'Расширенное КП'):'Добавить позицию';
  const dialog=el(document.body,'dialog',null,'r05-q-dialog r06-add-sale');
  dialog.setAttribute('aria-label',title);
  const bar=el(dialog,'div',null,'r05-q-line');
  el(bar,'strong',title);
  button(bar,'Закрыть',()=>dialog.close());
  dialog.otCanLeave=()=>{dialog.close();return false;};
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  const feedback=el(dialog,'small',null,'r05-q-error');feedback.setAttribute('role','alert');
  function append(data){
   try{
    if(!host.isConnected||!dialog.open)return;
    const item=insert(data);
    if(!item)throw Error('Проверьте количество и цены в текущем КП.');
    dialog.close();
    item.scrollIntoView({block:'center'});
   }catch(error){feedback.textContent=error.message;}
  }
  if(creating){
   const from=draft.mode;
   const source=draft[from];
   const copy=button(dialog,from==='simple'?'Взять позиции простого КП':'Взять позиции расширенного КП',()=>{
    try{
     if(draft.mode!==from||draft[mode]?.length)throw Error('Форма КП изменилась. Откройте её заново.');
     model.quote(source,{mode:from,vat:draft.vat});
     const categories=draft.categories?.[from];
     append({copy:true,rows:structuredClone(source),categories:categories?.length===source.length?categories.slice():null});
    }catch(error){feedback.textContent=error.message;}
   });
   copy.className='r06-copy-lines';
   el(dialog,'small','Скопируются количество и цены для клиента. Дальше формы можно менять отдельно.');
   const blank=button(dialog,'Начать с пустого КП',()=>append({blank:true,rows:[]}));
   blank.className='r06-empty-lines';
   dialog.append(feedback);
   dialog.showModal();
   return;
  }
  const form=el(dialog,'form');
  const label=(title)=>el(form,'label',title);
  const input=(title,value='',decimal=false)=>{
   const f=el(label(title),'input');f.value=value;f.autocomplete='off';
   if(decimal)f.inputMode='decimal';
   return f;
  };
  const rows=el(form,'select');
  rows.setAttribute('aria-label','Источник позиции');
  rows.add(new Option('Ввести вручную',''));
  let catalog=[];
  try{catalog=readCatalog?.()??[];}catch{}
  for(const [i,m] of catalog.entries())rows.add(new Option(m.name+' · '+(Number.isFinite(m.salePrice)?rub(m.salePrice):'без цены'),String(i)));
  rows.hidden=!catalog.length;
  const name=input('Название'),unit=input('Единица','шт.'),qty=input('Количество','1',true),price=input('Цена для клиента, ₽','',true);
  name.parentNode.className='wide';
  const kind=el(label('Категория'),'select');
  for(const [id,title] of [['other','Прочее'],['work','Работы'],['material','Материалы'],['transport','Транспорт'],['extra','Доп. расходы']])kind.add(new Option(title,id));
  const sum=el(form,'output','');
  const submit=el(form,'button','Добавить в КП');submit.type='submit';
  function proposal(){
   const read=window.otCalculationCard.progressNumber;
   const line=[name.value,unit.value,read(qty),read(price)];
   return model.quote([line],{mode,vat:draft.vat,project:work.name,version:'черновик'});
  }
  function refreshLine(){
   feedback.textContent='';
   try{sum.textContent='Сумма · '+rub(proposal().total);}catch{sum.textContent='';}
  }
  rows.onchange=()=>{
   const m=rows.value===''?null:catalog[Number(rows.value)];
   name.value=m?.name??'';unit.value=m?.unit??'шт.';
   price.value=Number.isFinite(m?.salePrice)?model.quoteDecimal(m.salePrice):'';
   kind.value=m?'material':'other';refreshLine();
  };
  form.oninput=refreshLine;
  form.onsubmit=e=>{
   e.preventDefault();
   try{append({rows:proposal().rows,categories:[kind.value]});}
   catch{feedback.textContent='Проверьте название, единицу, количество и цену.';}
  };
  dialog.append(feedback);
  dialog.showModal();
 }
 function preview(q,grouped){
  // The prepared text and the PDF are from the same immutable commercial snapshot.
  const text=model.customerQuoteText(q);
  const dialog=el(document.body,'dialog',null,'r05-q-dialog');
  const title=grouped?'Простое КП из сметы':'КП для клиента';
  dialog.setAttribute('aria-label',title);
  const bar=el(dialog,'div',null,'r05-q-line');
  el(bar,'strong',title);button(bar,'Закрыть',()=>dialog.close());
  if(grouped)el(dialog,'small',q.discount?'Позиции объединены по сохранённому КП. Скидка учтена в итоге.':'Одна смета для двух форм. Измените позиции в расширенном КП.');
  const doc=el(dialog,'div',text,'r05-q-document');
  const actions=el(dialog,'div',null,'r05-q-switch');
  const status=el(dialog,'small','');status.setAttribute('role','status');
  button(actions,'Скопировать',async()=>{
   try{await navigator.clipboard.writeText(text);status.textContent='КП скопировано';}
   catch{
    const range=document.createRange();range.selectNodeContents(doc);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    status.textContent='Скопируйте выделенный текст.';
   }
  });
  button(actions,'Скачать PDF',()=>{
   try{
    const url=URL.createObjectURL(shared.pdfBytes(shared.renderDocumentPages({quote:q},0)));
    const link=el(dialog,'a');link.href=url;
    link.download=(q.mode==='simple'?'Простое':'Расширенное')+' КП — '+String(q.project??'КП').replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
    link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   }catch(error){status.textContent=error.message;}
  });
  dialog.otCanLeave=()=>{dialog.close();return false;};
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
 }

 function mount({host,body,before,work,offer,editable,refresh,button,el,money,rub,switchMode,hasDraft,packet,activeMode}){
  const draft=work.quoteDraftsV1;
  const saved=!hasDraft&&offer?.discount?offer:null;
  const root=el(body,'div',null,'r05-quote-mode');
  body.insertBefore(root,before??null);
  const modes=el(root,'div',null,'r05-q-switch');
  modes.setAttribute('role','group');modes.setAttribute('aria-label','Форма КП');
  const modeNotice=el(root,'small','');
  modeNotice.hidden=true;
  const switches=new Map();
  // A discounted version cannot be turned into an editable draft implicitly.
  // Its grouping still belongs to the same snapshot as the rows and discount.
  const groups=(saved??draft)?.customerFormV1;
  const linked=()=>!draft?.simple?.length&&Array.isArray(groups)&&activeMode()==='extended';
  for(const [id,title] of [['simple','Простое'],['extended','Расширенное']]){
   const btn=button(modes,title,()=>{
    if(id===activeMode()&&(hasDraft||saved)){
     if(saved&&current)preview(current,false);
     return;
    }
    if(id==='simple'&&linked()){
     try{
      if(!current)throw Error('Проверьте позиции и предоплату.');
      preview(model.customerQuoteForms(current,groups).simple,true);
      modeNotice.hidden=true;
     }catch(e){modeNotice.textContent=e.message;modeNotice.hidden=false;}
    }else if(editable)switchMode(id);
   });
   switches.set(id,btn);
  }
  const terms=el(body,'section',null,'r05-quote-terms');
  body.insertBefore(terms,body.querySelector('.cc-sale-preview'));
  const line=(parent,caption)=>{
   const row=el(parent,'div',null,'r05-q-line');el(row,'span',caption);
   return el(row,'strong','—');
  };
  const more=el(terms,'div',null,'r06-line-tools');
  const add=button(more,'＋ Добавить позицию',()=>addPosition(draft.mode));
  add.setAttribute('aria-label','Добавить позицию');
  const tax=el(more,'small');
  // R06 hides the direct total row because it repeats the section header.
  // Keep the discount visible in both layouts, alongside the saved total.
  if(saved){
   const rebate=el(terms,'div',null,'r06-discount');
   line(rebate,'Скидка по КП №'+saved.version).textContent='−'+rub(saved.discount);
  }
  const total=line(terms,'Итого по КП');
  if(editable&&!hasDraft){
   const create=button(root,saved?'Новая редакция КП':'Создать КП',()=>switchMode(activeMode()??'simple'));
   create.className='r06-create-quote';create.dataset.editList='quote';
  }
  const original=typeof (saved??draft)?.[key]==='string'?(saved??draft)[key]:'';
  const hadTerm=!!draft&&Object.hasOwn(draft,key),initialTerm=draft?.[key];
  let match=original.match(suffix);
  if(match){try{amount(match[1],match[2]);}catch{match=null;}}
  const prefix=match?original.slice(0,match.index):original;
  const initial=match?.[1]??'',initialUnit=match?.[2]??'%';
  const manual=!match&&/аванс|предоплат/iu.test(prefix);
  if(prefix.trim()){
   const text=el(terms,'small',prefix,'r05-q-original');
   text.style.whiteSpace='pre-wrap';
   if(manual)el(terms,'small','Предоплата уже указана в тексте. Для изменения откройте «Состав, условия и версии КП».');
  }
  let unit=initialUnit,current=null,warning='';
  const form=el(terms,'div',null,'r05-q-advance');
  const field=el(el(form,'label','Предоплата'),'input');
  field.type='text';field.inputMode='decimal';field.autocomplete='off';field.placeholder='Не задана';field.maxLength=28;
  field.setAttribute('aria-label','Предоплата');field.value=initial;field.readOnly=!editable;
  field.addEventListener('input',refresh);
  const units=el(form,'div',null,'r05-q-switch');
  units.setAttribute('role','group');units.setAttribute('aria-label','Единица предоплаты');
  const toggles=new Map();
  for(const label of ['%', '₽']){
   const btn=button(units,label,()=>{
    if(unit===label)return;
    const value=field.value.trim();
    if(value){
     if(!current){field.focus();return;}
     const cents=shared.lineCents(1,current.total);
     const deposit=paid(amount(value,unit),unit,cents);
     field.value=label==='₽'?decimal(deposit,2):cents?
      decimal((BigInt(deposit)*100000000000000n+BigInt(cents)/2n)/BigInt(cents),12):'0';
    }
    unit=label;refresh();
   });
   btn.disabled=!editable;toggles.set(label,btn);
  }
  form.hidden=!!saved||manual||(!editable&&!match);
  const problem=el(terms,'small',null,'r05-q-error');problem.setAttribute('role','alert');
  const result=el(terms,'div',null,'r05-q-balance');
  const advance=line(result,'К предоплате'),balance=line(result,'Остаток после неё');
  const hint=el(terms,'small','Условие КП. Поступление денег оформляется отдельно.');
  const show=button(terms,'КП для клиента',()=>{if(current)preview(current,false);});
  show.className='r05-q-client';
  function addPosition(mode){
   return openSale({host,draft,mode,work,catalog:packet.catalog,rub,insert:data=>switchMode(mode,data)});
  }
  function dirty(){
   return editable&&!manual&&(field.value!==initial||unit!==initialUnit&&!!(field.value||initial));
  }
  function reset(){
   field.value=initial;unit=initialUnit;
  }
  function check(){
   warning='';
   if(!draft||!editable||manual||!draft[draft.mode]?.length)return;
   try{
    const part=amount(field.value,unit);
    if(part&&unit==='₽'){
     const rows=draft[draft.mode]??[];
     if(!rows.every(r=>Number.isFinite(r[2])&&Number.isFinite(r[3])))return;
     const gross=rows.reduce((n,r)=>n+shared.lineCents(r[2],r[3]),0);
     if(part.value>BigInt(gross))throw Error('Предоплата больше суммы КП.');
    }
    if(!dirty()){
     if(hadTerm)draft[key]=initialTerm;
     else delete draft[key];
     return;
    }
    const value=part?prefix+(prefix?'\n':'')+'Предоплата по КП — '+part.label+' '+unit+'.':prefix;
    if(value)draft[key]=value;
    else delete draft[key];
   }catch(error){warning=error.message;throw error;}
  }
  function update(q){
   current=q;
   const mode=activeMode();
   for(const [id,btn] of switches){
    btn.setAttribute('aria-pressed',String(id===mode));
    btn.disabled=id!==mode&&!editable&&!(id==='simple'&&linked());
   }
   for(const [id,btn] of toggles)btn.setAttribute('aria-pressed',String(id===unit));
   const blank=hasDraft&&!draft?.[mode]?.length;
   terms.hidden=!saved&&!hasDraft;
   terms.toggleAttribute('data-empty',blank);
   const assigned=mode==='extended'&&(draft?.customerFormV1||draft?.pausedCustomerFormV1);
   add.hidden=!!saved||!editable||!!assigned;
   add.disabled=!hasDraft||!!host.querySelector('[data-cc-sale-group] input[aria-invalid=true]');
   tax.textContent=q?(q.vat?'Включая НДС '+q.vat+'%':'Без НДС'):'';
   hint.textContent=saved?'Предоплата по КП · '+initial+' '+unit:'Предоплата в КП не создаёт платёж.';
   problem.hidden=!warning;problem.textContent=warning;
   modeNotice.hidden=true;
   field.setAttribute('aria-invalid',String(!!warning));
   total.textContent=rub(q?.total);show.disabled=!q;
   result.hidden=hint.hidden=true;
   if(q&&field.value.trim()&&!manual&&!warning){
    const cents=shared.lineCents(1,q.total),deposit=paid(amount(field.value,unit),unit,cents);
    result.hidden=hint.hidden=false;
    advance.textContent=rub(deposit/100);balance.textContent=rub((cents-deposit)/100);
   }
  }
  return {check,dirty,reset,update,terms,addPosition};
 }
 return {mount,openSale,preview};
})();
