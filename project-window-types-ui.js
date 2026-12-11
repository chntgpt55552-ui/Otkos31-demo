// UI adapter: uses existing project card styling and the shared database commit.
function renderProjectWindowPanel({database,projectId,save,opened=false}){
 const c=projectWindowCatalog(database,projectId);
 const owner=database.orders.find(o=>String(o.id)===c.rootId);
 const project=database.orders.find(o=>String(o.id)===String(projectId));
 const editable=!owner.archived&&!project.archived;
 const panel=document.createElement('details');panel.className='oc-panel oc-pass-group';panel.dataset.passGroup='windowTypes';panel.open=opened;
 const summary=document.createElement('summary');summary.textContent='Типы окон · '+c.types.length;panel.append(summary);
 const totals=summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 function row(label,action){const div=document.createElement('div');div.className='oc-pass-row';const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!action;if(action)b.onclick=()=>{try{action()}catch(e){alert(e.message)}};div.append(b);panel.append(div);}
 function numberInput(label,value,optional=false){const raw=prompt(label,value);if(raw===null)return undefined;if(!raw.trim()){if(optional)return null;throw Error('Введите количество');}if(!/^\d+$/.test(raw.trim()))throw Error('Введите целое количество');return Number(raw);}
 if(String(projectId)!==c.rootId)row('Каталог: '+owner.name);
 for(const t of c.types){
 const total=totals.find(x=>x.typeId===String(t.id));
 const qty=c.allocations.find(a=>String(a.projectId)===String(projectId)&&String(a.typeId)===String(t.id))?.quantity||0;
 row(t.name+' · '+qty+' шт. здесь · '+total.allocated+'/'+(total.planned??'без плана')+' всего',editable?()=>{const n=numberInput('Количество в этом проекте',String(qty));if(n!==undefined)save(updateProjectWindowAllocation(database,projectId,t.id,n));}:null);
 if(editable&&t.geometry?.parts?.length)row('Копировать · '+t.name,()=>{
  const name=prompt('Название нового типа (необязательно)','');if(name===null)return;
  const count=numberInput('Количество новых окон','1');if(count===undefined)return;
  // Preserve complex geometry unchanged; only simple rectangular parts can be edited here.
  const parts=[];
  const simple=t.geometry.parts.every(p=>Number.isSafeInteger(p.length)&&Number.isSafeInteger(p.depth)&&Object.keys(p).every(k=>['length','depth','name','side','id'].includes(k)));
  if(simple)for(const p of t.geometry.parts){
   const length=numberInput('Длина детали, мм',String(p.length));if(length===undefined)return;
   const depth=numberInput('Глубина детали, мм',String(p.depth));if(depth===undefined)return;
   parts.push({length,depth});
  }
  save(copyMeasuredWindowType(database,projectId,t.id,{id:crypto.randomUUID(),name,count,...(simple?{parts}:{})}));
 });
 if(editable&&qty>0){
 const destinations=database.orders.filter(o=>{
  if(o.archived||String(o.id)===String(projectId))return false;
  try{return projectWindowCatalog(database,o.id).rootId===c.rootId;}catch{return false;}
 });
 if(destinations.length)row('Перенести · '+t.name,()=>{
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
