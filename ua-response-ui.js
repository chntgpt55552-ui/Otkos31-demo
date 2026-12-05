(function(root){
 'use strict';
 const format=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});
 const money=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'});
 const show=(value,key)=>{
  if(value===null)return 'нет данных';
  return ['windows','slopes','sills','sillMetres','paidWorks'].includes(key)?format.format(value):money.format(value);
 };
 function mount({body,add,button,input,order,dialog,api}){
  const fold=add('details','',body);
  fold.className='ot-ai-response';
  add('summary','Проверка и сравнение ответов ИИ',fold);
  add('p','Вставьте JSON одного или двух ответов. Для сравнения с программой используется заказ, выбранный выше. Заказ и журнал не меняются при проверке.',fold);
  const rawA=input('textarea','Ответ А · JSON',fold),rawB=input('textarea','Ответ Б · JSON (необязательно)',fold);
  const file=input('input','Загрузить JSON ответа А',fold);
  file.type='file';file.accept='.json,application/json';
  const selectA=input('select','Заказ из ответа А',fold),selectB=input('select','Заказ из ответа Б',fold);
  const variant=input('select','Какой ответ сохранить',fold);
  const verify=button('Проверить и сравнить',fold);
  const status=add('p','',fold);
  status.setAttribute('role','status');
  const output=add('div','',fold);
  output.className='ot-ai-response-output';
  const save=button('Добавить как новый черновик',fold);
  save.disabled=true;
  let reviewed=null, pending=0;
  const setOptions=(node,items)=>{
   node.replaceChildren(...items.map(([value,name])=>new Option(name,value)));
   node.parentElement.hidden=items.length<2;
  };
  function reset(message=''){
   pending++;
   reviewed=null;
   for(const node of [selectA,selectB,variant])setOptions(node,[]);
   output.replaceChildren();
   save.disabled=true;
   status.textContent=message;
  }
  function metrics(title,left,right,leftLabel,rightLabel){
   const el=add('section','',output);
   add('h3',title,el);
   const dl=add('dl','',el);
   for(const row of root.OtUAResponse.differences(left,right)){
    const group=add('div','',dl);
    add('dt',row.label,group);
    const dd=add('dd','',group);
    add('span',leftLabel+' · '+show(row.left,row.key),dd);
    if(rightLabel){
     add('span',rightLabel+' · '+show(row.right,row.key),dd);
     add('span','Разница · '+(row.delta>0?'+':'')+show(row.delta,row.key),dd);
    }
   }
  }
  function render(){
   output.replaceChildren();
   save.disabled=true;
   if(!reviewed)return;
   try{
    if(api.revision()!==reviewed.revision||order.value!==reviewed.orderId)throw Error('Данные изменились. Повторите проверку.');
    const a=reviewed.a.orders[Number(selectA.value)],b=reviewed.b?.orders[Number(selectB.value)];
    const left=api.measure(a),right=b?api.measure(b):null;
    const local=reviewed.local;
    metrics('Ответ А · '+a.name,left,local,'А',local?'Программа'+(local.source?' ('+local.source+')':''):null);
    if(b){
     metrics('Ответ Б · '+b.name,right,local,'Б',local?'Программа'+(local.source?' ('+local.source+')':''):null);
     metrics('Сравнение ответов А и Б',left,right,'А','Б');
     const changes=root.OtUAResponse.changedSections(a,b);
     add('p',changes.length?'Различаются данные: '+changes.join(', ')+'.':'Данные выбранных заказов в обоих ответах совпадают.',output);
    }
    const candidate=variant.value==='b'?b:a;
    if(api.duplicate(candidate.name)){
     status.textContent='Заказ уже существует: '+candidate.name+'. Импорт не изменяет существующие заказы.';
     return;
    }
    status.textContent='Проверен формат и пересчитан план по данным ответа. Сохранится только выбранный заказ, без согласования КП, оплат и записей в журнал.';
    save.disabled=false;
   }catch(error){reset(error.message);}
  }
  reset();
  for(const node of [rawA,rawB])node.oninput=()=>reset('Проверьте изменённый ответ.');
  order.addEventListener('change',()=>reset('Заказ для сравнения изменился. Повторите проверку.'));
  file.onchange=async()=>{
   rawA.value='';
   reset();
   const selected=file.files[0],token=pending;
   if(!selected)return;
   if(selected.size>2000000){status.textContent='Файл превышает 2 МБ.';return;}
   try{
    const value=await selected.text();
    if(token!==pending||!dialog.open)return;
    rawA.value=value;
    status.textContent='Файл загружен. Проверьте ответ.';
   }catch{if(token===pending)status.textContent='Не удалось прочитать файл.';}
  };
  verify.onclick=()=>{
   reset();
   try{
    const revision=api.revision();
    const inputs=[rawA.value,rawB.value];
    const inspect=(raw,label)=>{
     try{return api.inspect(raw);}
     catch(error){throw Error(label+' · '+error.message);}
    };
    const a=inspect(inputs[0],'Ответ А');
    const b=inputs[1].trim()?inspect(inputs[1],'Ответ Б'):null;
    const orderId=order.value;
    reviewed={revision,orderId,a,b,inputs,local:api.reference(orderId)};
    setOptions(selectA,a.orders.map((o,i)=>[String(i),o.name]));
    setOptions(selectB,b?.orders.map((o,i)=>[String(i),o.name])??[]);
    setOptions(variant,b?[['a','Ответ А'],['b','Ответ Б']]:[['a','Ответ А']]);
    render();
   }catch(error){reset(error.message);}
  };
  for(const node of [selectA,selectB,variant])node.onchange=render;
  save.onclick=()=>{
   if(!reviewed||save.disabled)return;
   try{
    if(rawA.value!==reviewed.inputs[0]||rawB.value!==reviewed.inputs[1])throw Error('Ответ изменился. Повторите проверку.');
    const useB=variant.value==='b';
    const batch=useB?reviewed.b:reviewed.a;
    const candidate=batch.orders[Number((useB?selectB:selectA).value)];
    if(api.save(candidate,batch.catalog,reviewed.revision))dialog.close();
   }catch(error){reset(error.message);}
  };
 }
 root.OtUAResponseUI=Object.freeze({mount});
})(globalThis);
