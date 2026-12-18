/* A payment condition belongs to the private commercial draft. It is not a receipt.
   Keep the condition as a single readable line so existing editors, copies and
   frozen versions work without a schema change. Never persist a computed balance. */
window.OtR05Quote=(()=>{
 'use strict';
 const key='customerPaymentTermsV1';
 const suffix=/(?:^|\r?\n)Предоплата по КП — (\d{1,14}(?:,\d{1,12})?) (%|₽)\.$/u;
 const decimal=(n,places)=>{
  const digits=String(n).padStart(places+1,'0');
  return (digits.slice(0,-places)+','+digits.slice(-places)).replace(/0+$/,'').replace(/,$/,'');
 };
 function amount(text,unit){
  const raw=text.trim().replace('.',',');
  if(!raw)return null;
  const [whole,fraction='']=raw.split(',');
  const places=unit==='%'?12:2;
  if(!/^\d{1,14}(?:,\d*)?$/.test(raw)||fraction.length>places)
   throw Error(unit==='%'?'Введите предоплату от 0 до 100%.':'Укажите предоплату в рублях с точностью до копейки.');
  const value=BigInt(whole+fraction.padEnd(places,'0'));
  if(unit==='%'&&value>100000000000000n)throw Error('Предоплата не может превышать 100%.');
  if(value>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Проверьте размер предоплаты.');
  return {value,label:decimal(value,places)};
 }
 function paid(part,unit,cents){
  if(!part)return null;
  // Half a kopeck always rounds up, e.g. 4.1% of 10 005 ₽ = 410.21 ₽.
  return unit==='₽'?Number(part.value):Number((BigInt(cents)*part.value+50000000000000n)/100000000000000n);
 }
 function mount({host,body,before,work,editable,refresh,button,el,money,rub,switchMode,activeMode}){
  const draft=work.quoteDraftsV1;
  const shared=window.OtOrderShared, model=window.OtOrderPlanning;
  const root=el(body,'div',null,'r05-quote-mode');
  body.insertBefore(root,before??null);
  const modes=el(root,'div',null,'r05-q-switch');
  modes.setAttribute('role','group');modes.setAttribute('aria-label','Форма КП');
  const modeNotice=el(root,'small','');
  modeNotice.hidden=true;
  const switches=new Map();
  const linked=()=>!draft?.simple?.length&&Array.isArray(draft?.customerFormV1)&&activeMode()==='extended';
  for(const [id,title] of [['simple','Простое'],['extended','Расширенное']]){
   const btn=button(modes,title,()=>{
    if(id===activeMode())return;
    if(id==='simple'&&linked()){
     try{
      if(!current)throw Error('Проверьте позиции и предоплату.');
      preview(model.customerQuoteForms(current,draft.customerFormV1).simple,true);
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
  const total=line(terms,'Итого по КП');
  const original=typeof draft?.[key]==='string'?draft[key]:'';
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
  form.hidden=manual||(!editable&&!match);
  const problem=el(terms,'small',null,'r05-q-error');problem.setAttribute('role','alert');
  const result=el(terms,'div',null,'r05-q-balance');
  const advance=line(result,'К предоплате'),balance=line(result,'Остаток после неё');
  const hint=el(terms,'small','Условие КП. Поступление денег оформляется отдельно.');
  const show=button(terms,'КП для клиента',()=>{if(current)preview(current,false);});
  show.className='r05-q-client';
  function preview(q,grouped){
   // The prepared text and the PDF are from the same immutable commercial snapshot.
   const text=model.customerQuoteText(q);
   const dialog=el(document.body,'dialog',null,'r05-q-dialog');
   const title=grouped?'Простое КП из сметы':'КП для клиента';
   dialog.setAttribute('aria-label',title);
   const bar=el(dialog,'div',null,'r05-q-line');
   el(bar,'strong',title);button(bar,'Закрыть',()=>dialog.close());
   if(grouped)el(dialog,'small','Одна смета для двух форм. Измените позиции в расширенном КП.');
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
     link.download=(q.mode==='simple'?'Простое':'Расширенное')+' КП — '+String(q.project??work.name).replace(/[\\/:*?"<>|]/g,'_')+'.pdf';
     link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(error){status.textContent=error.message;}
   });
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.showModal();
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
   terms.hidden=!draft?.[draft.mode]?.length;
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
  return {check,dirty,reset,update,terms};
 }
 return {mount};
})();
