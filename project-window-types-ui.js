// UI adapter: uses existing project card styling and the shared database commit.
function renderProjectWindowPanel({database,projectId,save,editCopy,opened=false}){
 const c=projectWindowCatalog(database,projectId);
 const owner=database.orders.find(o=>String(o.id)===c.rootId);
 const project=database.orders.find(o=>String(o.id)===String(projectId));
 const editable=!owner.archived&&!project.archived;
 const panel=document.createElement('details');panel.className='oc-panel oc-pass-group';panel.dataset.passGroup='windowTypes';panel.open=opened;
 const summary=document.createElement('summary');summary.textContent='Каталог типов проекта'+(c.types.length?' · '+c.types.length:'');panel.append(summary);
 const hint=document.createElement('small');hint.textContent='Каталог нужен для распределения окон по проектам. Отдельные замеры добавлять повторно не нужно.';panel.append(hint);
 const totals=summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 function row(label,action){const div=document.createElement('div');div.className='oc-pass-row';const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!action;if(action)b.onclick=()=>{try{action()}catch(e){alert(e.message)}};div.append(b);panel.append(div);}
 function numberInput(label,value,optional=false){const raw=prompt(label,value);if(raw===null)return undefined;if(!raw.trim()){if(optional)return null;throw Error('Введите количество');}if(!/^\d+$/.test(raw.trim()))throw Error('Введите целое количество');return Number(raw);}
 if(String(projectId)!==c.rootId)row('Каталог: '+owner.name);
 if(editable)row('Комплектация по умолчанию',()=>editProjectWindowDefaults({
  own:project.cuttingSettings,
  inherited:projectWindowDefaults(database,project.parent),
  save:change=>save(updateProjectWindowDefaults(database,projectId,change)),
 }));

 for(const t of c.types){
 const total=totals.find(x=>x.typeId===String(t.id));
 const allocation=c.allocations.find(a=>String(a.projectId)===String(projectId)&&String(a.typeId)===String(t.id));
 const qty=allocation?.quantity??0,variants=windowAllocationVariants(allocation);
 const base=qty-variants.reduce((n,v)=>n+v.quantity,0);
 row(t.name+' · '+qty+' шт. здесь · '+total.allocated+'/'+(total.planned??'без плана')+' всего',editable?()=>{const n=numberInput('Количество в этом проекте',String(qty));if(n!==undefined)save(updateProjectWindowAllocation(database,projectId,t.id,n));}:null);
 if(variants.length)row('Основная комплектация · '+base+' шт.');
 const inherited=()=>inheritedWindowCutPlanning(database,projectId,t.geometry);
 for(const variant of variants)row(variant.name+' · '+variant.quantity+' шт.',editable?()=>editWindowVariant({
  type:t,variant,base,inherited:inherited(),
  save:change=>save(updateProjectWindowVariant(database,projectId,t.id,change)),
 }):null);
 if(editable&&base>0&&t.geometry?.parts?.length)row('+ Вариант · '+t.name,()=>editWindowVariant({
  type:t,base,inherited:inherited(),save:change=>save(updateProjectWindowVariant(database,projectId,t.id,change)),
 }));
 if(editable&&editCopy&&t.geometry?.parts?.length)row('Копировать · '+t.name,()=>{
  editCopy(measuredWindowCopyDraft(t,crypto.randomUUID()));
 });
 if(editable&&qty>0){
 const destinations=database.orders.filter(o=>{
  if(o.archived||String(o.id)===String(projectId))return false;
  try{return projectWindowCatalog(database,o.id).rootId===c.rootId;}catch{return false;}
 });
 if(destinations.length)row('Перенести · '+t.name,()=>{
  const bindings=project.openingKitV1?.items.length?windowTransferRows(database,projectId,t.id):new Map();
  const physical=new Map(Array.from(bindings,([group,row])=>[group,project.openingKitV1.items.filter(i=>i.rowId===String(row.id))]));
  if(variants.length||Array.from(physical.values()).some(items=>items.length))
   return moveWindowVariant({type:t,qty,base,variants,destinations,physical,
    save:(to,n,group,ids)=>save(transferProjectWindowAllocation(database,projectId,to,t.id,n,group,ids))});
  const selected=numberInput('Куда перенести?\\n'+destinations.map((o,i)=>(i+1)+'. '+o.name).join('\\n'),'1');
  if(selected===undefined)return;
  if(!Number.isSafeInteger(selected)||selected<1||selected>destinations.length)throw Error('Выберите проект из списка');
  const n=numberInput('Количество для переноса (до '+qty+')',String(qty));
  if(n!==undefined)save(transferProjectWindowAllocation(database,projectId,destinations[selected-1].id,t.id,n));
 });
 }
 }
 if(editable&&String(projectId)===c.rootId)row('+ Тип окна',()=>{const name=prompt('Название типа (необязательно)','');if(name===null)return;const planned=numberInput('Плановое количество (пусто — без плана)','',true);if(planned===undefined)return;save(addProjectWindowType(database,projectId,{id:crypto.randomUUID(),name,planned}));});
 return panel;
}

function windowVariantDialog(title){
 const dialog=document.createElement('dialog');dialog.className='oc-picker ot-window-variant';
 dialog.setAttribute('aria-label',title);
 const make=(tag,label,parent=dialog)=>{const el=document.createElement(tag);el.textContent=label;parent.append(el);return el;};
 make('h3',title);
 const form=make('form','');
 const field=(tag,label)=>make(tag,'',make('label',label,form));
 const select=(label,items)=>{const el=field('select',label);el.setAttribute('aria-label',label);for(const [value,name] of items)el.add(new Option(name,value));return el;};
 const info=text=>make('p',text,form);
 const actions=make('div','',form);actions.className='ot-window-variant-actions';
 const error=make('p','',form);error.setAttribute('role','alert');error.hidden=true;
 const run=fn=>{try{fn();dialog.close();}catch(e){error.textContent=e.message;error.hidden=false;}};
 function action(label,fn){
  const b=make('button',label,actions);b.type=fn?'button':'submit';
  if(fn)b.onclick=fn;
 }
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 return {dialog,form,field,select,info,run,action,open(fn){
  // Keep the action row last, after all fields created by the caller.
  form.append(error,actions);
  form.onsubmit=e=>{e.preventDefault();run(fn);};
  action('Отмена',()=>dialog.close());
  document.body.append(dialog);dialog.showModal();
 }};
}

function windowConfigurationFields(ui,own={},inherited={},dimensions=false){
 const planning=own.cutPlanningV1,defaults=inherited.cutPlanningV1;
 const finish=ui.select('Вид откосов',[['','Наследовать · '+(inherited.cuttingMaterial==='laminated'?'ламинированные':'белые')],['white','Белые'],['laminated','Ламинированные']]);
 finish.value=own.cuttingMaterial??'';
 const profile=ui.select('Оформление шва F-профилем',[['','Наследовать · '+(defaults?.useProfile===false?'без F-профиля':'с F-профилем')],['yes','С F-профилем'],['no','Без F-профиля']]);
 profile.value=planning?.useProfile===undefined?'':planning.useProfile?'yes':'no';
 const labels=[['length','Припуск панели по длине, мм'],['depth','Припуск панели по глубине, мм'],['allowance','Припуск F-профиля, мм']];
 const allowances=labels.filter(([key])=>dimensions||key==='allowance').map(([key,label])=>{
  const input=ui.field('input',label);input.type='number';input.inputMode='decimal';input.min='0';input.max='3000';input.step='any';
  input.placeholder=defaults?.[key]===undefined?'Наследовать':('Наследовать · '+defaults[key]+' мм');
  input.value=planning?.[key]??'';
  return [key,input];
 });
 return ()=>{
  const cutPlanningV1=dimensions?{}:Object.fromEntries(['length','depth'].filter(key=>planning?.[key]!==undefined).map(key=>[key,planning[key]]));
  for(const [key,input] of allowances)if(input.value!=='')cutPlanningV1[key]=input.valueAsNumber;
  if(profile.value)cutPlanningV1.useProfile=profile.value==='yes';
  return {cutPlanningV1,...(finish.value?{cuttingMaterial:finish.value}:{})};
 };
}

function editProjectWindowDefaults({own,inherited,save}){
 const ui=windowVariantDialog('Комплектация по умолчанию');
 ui.info('Для типов окон этого проекта и его подпроектов. Явные настройки типов и вариантов сохраняются. Припуски панели задаются в настройках раскроя.');
 const read=windowConfigurationFields(ui,own,inherited);
 ui.action('Сохранить комплектацию');
 ui.open(()=>save(read()));
}

function editWindowVariant({type,variant,base,inherited,save}){
 const ui=windowVariantDialog(variant?'Вариант комплектации':'Добавить вариант комплектации');
 const max=base+(variant?.quantity??0),id=variant?.id??crypto.randomUUID();
 ui.info(type.name+' · доступно для этого варианта '+max+' шт. Размеры берутся из типа.');
 const name=ui.field('input','Название варианта');name.required=true;name.maxLength=120;name.value=variant?.name??'';
 const quantity=ui.field('input','Количество окон');quantity.type='number';quantity.inputMode='numeric';quantity.required=true;quantity.min='1';quantity.max=String(max);quantity.value=String(variant?.quantity??1);
 const read=windowConfigurationFields(ui,variant,inherited,true);
 ui.action('Сохранить вариант');
 if(variant)ui.action('Вернуть в основную комплектацию',()=>ui.run(()=>save({id,quantity:0})));
 ui.open(()=>save({id,name:name.value,quantity:quantity.valueAsNumber,...read()}));
}

function moveWindowVariant({type,qty,base,variants,destinations,physical,save}){
 const ui=windowVariantDialog('Перенос комплектации');
 ui.info(type.name+' · явные настройки сохранятся, наследуемые возьмутся из нового проекта.');
 const dest=ui.select('Куда перенести',destinations.map((o,i)=>[String(i),o.name]));
 const groups=[{name:'Все окна',quantity:qty},...(base?[{name:'Основная комплектация',quantity:base,id:null}]:[]),...variants];
 const group=ui.select('Комплектация',groups.map((g,i)=>[String(i),g.name+' · '+g.quantity+' шт.']));
 const quantity=ui.field('input','Количество для переноса');quantity.type='number';quantity.inputMode='numeric';quantity.min='1';quantity.required=true;
 const openings=document.createElement('fieldset');
 const legend=document.createElement('legend');legend.textContent='Физические проёмы';openings.append(legend);
 quantity.closest('label').after(openings);
 const update=()=>{
  const g=groups[Number(group.value)];
  quantity.max=String(g.quantity);quantity.value=quantity.max;quantity.readOnly=group.value==='0';
  const items=g.id===undefined?Array.from(physical.values()).flat():physical.get(g.id)??[];
  openings.replaceChildren(legend);
  openings.hidden=!items.length;
  for(const item of items){
   const label=document.createElement('label'),input=document.createElement('input');
   label.style.cssText='display:flex;align-items:center;gap:8px;min-height:44px';
   input.type='checkbox';input.value=item.id;input.checked=true;input.disabled=g.id===undefined;
   input.style.cssText='width:20px;min-height:20px;margin:0;flex:none';
   label.append(input,' №'+item.no+(item.sill?' · с подоконником':''));
   openings.append(label);
  }
  if(items.length&&g.id!==undefined){
   const hint=document.createElement('p');hint.textContent='Выберите номера и укажите общее количество. Незамаркированные окна дополнят его.';
   openings.append(hint);
  }
 };
 group.onchange=update;update();
 ui.action('Перенести окна');
 ui.open(()=>{
  const g=groups[Number(group.value)];
  const ids=g.id===undefined?undefined:Array.from(openings.querySelectorAll('input:checked'),i=>i.value);
  save(destinations[Number(dest.value)].id,quantity.valueAsNumber,g.id,ids);
 });
}
