// Optional per-opening choices. The catalog continues to own the geometry and quantities.
// Existing five-field sill records remain the only input to billing, export and costing.
(function(root){
'use strict';
const catalog=typeof module!=='undefined' ? require('./project-window-types.js') : root;
const rowKey=(rowId,copy)=>JSON.stringify([String(rowId),copy]);
const orderFor=(db,id)=>db.orders.find(o=>String(o.id)===String(id));
const baseRows=(db,id)=>catalog.projectBaseMeasurementRows(db,id);
const material=c=>c.brand==='LG Hausys'?'LG Hausys · '+c.sillFilm:
 c.brand?[c.brand,c.decor].filter(Boolean).join(' · '):'Не выбрано';
const text=x=>typeof x==='string'&&x.trim()===x&&x.length<=88;
const sameSill=(a,b)=>['label','material','length','depth','count'].every(k=>a[k]===b[k]);
function checkChoice(c){
 if(!c||typeof c!=='object'||Array.isArray(c)||!Object.values(c).every(text)||
   !['','white','laminated'].includes(c.wall||'')||c.wall==='laminated'&&!c.film||
   c.brand==='LG Hausys'&&!c.sillFilm||material(c).length>200||
   !['','profile','plaster'].includes(c.seam||'')||!['','plastic','start'].includes(c.joint||''))
   throw Error('Проверьте комплектацию и артикул плёнки');
}
function validate(db,o){
 const kit=o.openingKitV1;
 if(kit===undefined)return;
 if(!kit||!Array.isArray(kit.items))throw Error('Проверьте список проёмов');
 checkChoice(kit.defaults||{});
 const raw=baseRows(db,o.id),rows=new Map(raw.map(w=>[String(w.id),w]));
 if(rows.size!==raw.length)throw Error('Повтор идентификатора типа окна');
 const taken=new Set(),numbers=new Set(),ids=new Set(),labels=new Set();
 const list=o.importedSillsV1??[];
 for(const item of kit.items){
  if(!item||!text(item.id)||!item.id||ids.has(item.id)||!Number.isSafeInteger(item.no)||item.no<1||numbers.has(item.no))
   throw Error('Некорректный номер проёма');
  numbers.add(item.no);ids.add(item.id);checkChoice(item.choice);
  if(item.rowId!==undefined){
   const key=rowKey(item.rowId,item.copy),w=rows.get(item.rowId);
   if(!w||!Number.isInteger(item.copy)||item.copy<1||item.copy>w.count||taken.has(key))
    throw Error('Изменится привязка проёма №'+item.no+'. Проверьте распределение окон.');
   taken.add(key);
  }else if(!item.sill)throw Error('В проёме нет изделий');
  if(item.sill){
   const s=item.sill;
   if(![s.length,s.depth].every(x=>Number.isFinite(x)&&x>0)||s.count!==1||!text(s.label)||!s.label||
     labels.has(s.label)||list.filter(v=>v.label===s.label).length!==1||!list.some(v=>sameSill(v,s))||s.material!==material(item.choice))
    throw Error('Связанный подоконник №'+item.no+' изменяйте через «Комплектация».');
   labels.add(s.label);
  }
 }
}
function canEdit(db,o){
 return !!o&&!o.archived&&!o.fullReviewV1&&!o.reviewStockLinksV1?.length&&
  ['Новый замер','Замеры','Просчёт'].includes(o.status)&&!o.quoteVersionsV1?.length&&!o.commercialOffer&&
  !o.jointQuoteVersionsV1?.length&&!db.journal.some(t=>String(t.orderId)===String(o.id));
}
function inherited(db,id){
 const chain=[],seen=new Set();
 for(let o=orderFor(db,id);o;o=o.parent==null?null:orderFor(db,o.parent)){
  if(seen.has(o))throw Error('Цикл проектов');
  seen.add(o);chain.unshift(o.openingKitV1?.defaults||{});
 }
 return Object.assign({},...chain);
}
function getDraft(db,id){
 const o=orderFor(db,id);
 validate(db,o);
 const kit=structuredClone(o.openingKitV1??{items:[]});
 const byKey=new Map(kit.items.map(i=>[rowKey(i.rowId,i.copy),i]));
 let last=kit.items.reduce((n,i)=>Math.max(n,i.no),0);
 const fresh=()=>({id:crypto.randomUUID(),no:++last,choice:{}});
 const groups=[],sillOnly=new Map();
 const numbers=Object.fromEntries(catalog.projectWindowCatalog(db,id).types.map(t=>[String(t.id),t.number]));
 for(const row of baseRows(db,id)){
  if(row.measurementKind==='parts')continue;
  if(!Number.isInteger(row.count)||row.count<1||row.count>1000)throw Error('Проверьте количество окон');
  const group={row,items:[]};groups.push(group);
  for(let copy=1;copy<=row.count;copy++){
   const rowId=String(row.id);
   let item=byKey.get(rowKey(rowId,copy));
   if(!item){
    item={...fresh(),rowId,copy};kit.items.push(item);
   }
   group.items.push(item);
  }
 }
 const linked=new Set(kit.items.map(i=>i.sill?.label));
 for(const item of kit.items.filter(i=>i.rowId===undefined)){
  const key=JSON.stringify([item.sill.length,item.sill.depth]);
  if(!sillOnly.has(key))sillOnly.set(key,{items:[]});
  sillOnly.get(key).items.push(item);
 }
 groups.push(...sillOnly.values());
 const other=(o.importedSillsV1??[]).filter(s=>!linked.has(s.label));
 return {kit,groups,other,numbers};
}
function linkedSill(item,length,depth){
 if(![length,depth].every(x=>Number.isFinite(x)&&x>0))throw Error('Укажите длину и глубину подоконника');
 return {label:'Проём №'+item.no,material:material(item.choice),length,depth,count:1};
}
function apply(item,patch){
 const c=item.choice;
 if(item.rowId!==undefined){
  if(patch.wall!==undefined){c.wall=patch.wall;c.film=patch.wall==='laminated'?patch.film:'';}
  for(const key of ['seam','joint'])if(patch[key]!==undefined)c[key]=patch[key];
 }
 if(item.sill&&patch.brand!==undefined){
  c.brand=patch.brand;c.decor=patch.decor||'';c.sillFilm=patch.sillFilm||'';
  item.sill.material=material(c);
 }
 checkChoice(c);
}
function save(db,id,draft){
 const o=orderFor(db,id);
 if(!canEdit(db,o))throw Error('Изменения доступны в черновике без утверждённого КП и операций');
 const linked=draft.kit.items.filter(i=>i.sill).map(i=>i.sill);
 const patch={openingKitV1:structuredClone(draft.kit)};
 if(linked.length){
  const all=[...draft.other,...linked];
  if(all.length>300)throw Error('Больше 300 строк подоконников. Уменьшите количество в замере.');
  root.OtOrderPlanning.validateSills(all.map(s=>[s.label,s.material,s.length,s.depth,s.count]));
  patch.importedSillsV1=structuredClone(all);
 }
 const updated={...o,...patch};
 const next={...db,orders:db.orders.map(v=>v===o?updated:v)};
 validate(next,updated);
 return next;
}
// Bind only the newly added copies, never an old sill by its dimensions or position.
function add(db,id,rowId,count,sill,choice,defaults){
 if(!Number.isInteger(count)||count<1||count>1000)throw Error('Проверьте количество окон');
 const draft=getDraft(db,id);
 let targets;
 if(rowId==null){
  let no=draft.kit.items.reduce((n,i)=>Math.max(n,i.no),0);targets=Array.from({length:count},()=>({id:crypto.randomUUID(),no:++no,choice:{}}));draft.kit.items.push(...targets);
 }else{
  targets=draft.groups.find(g=>g.row&&String(g.row.id)===String(rowId))?.items.slice(-count);
  if(targets?.length!==count)throw Error('Проверьте количество новых проёмов');
 }
 for(const i of targets){
  if(sill)i.sill=linkedSill(i,sill.length,sill.depth);
  apply(i,choice);
 }
 if(defaults)draft.kit.defaults={...draft.kit.defaults,...defaults};
 return save(db,id,draft);
}
// Same physical quantities, split only when a choice affects the cutting specification.
function project(rows,kit){
 if(!kit)return rows;
 const choices=new Map(kit.items.filter(i=>i.rowId!==undefined).map(i=>[rowKey(i.rowId,i.copy),i.choice]));
 return rows.flatMap(row=>{
  if(row.measurementKind==='parts')return [row];
  if(!Number.isInteger(row.count)||row.count<1||row.count>1000)throw Error('Проверьте количество окон');
  const groups=new Map();
  for(let n=1;n<=row.count;n++){
   const c=choices.get(rowKey(row.id,n))||{};
   const finish=c.wall||row.cuttingMaterial,film=c.wall==='laminated'?c.film:undefined;
   const seam=c.seam||'';
   const key=JSON.stringify([finish,film,seam]);
   if(!groups.has(key))groups.set(key,{finish,film,seam,copies:[]});
   groups.get(key).copies.push(n);
  }
  return [...groups.values()].map(({finish,film,seam,copies})=>{
   const split=groups.size>1;
   if(!split&&!film&&!seam&&finish===row.cuttingMaterial)return row;
   return {...row,...(finish?{cuttingMaterial:finish}:{}),...(film?{filmLG:film}:{}),
    ...(seam?{cutPlanningV1:{...row.cutPlanningV1,useProfile:seam==='profile'}}:{}),
    ...(split?{count:copies.length,copyNos:copies}:{})};
  });
 });
}
function rectangle(w){
 if(!w||w.mode!=='simple'||w.geometry!=='rectangle'||w.parts?.length!==3||
  w.parts.some(p=>p.enabled===false||p.pieces?.length||p.geometry&&p.geometry!=='straight'))return false;
 const a=w.parts.find(p=>p.side==='Левая'),b=w.parts.find(p=>p.side==='Правая'),t=w.parts.find(p=>p.side==='Верхняя');
 return !!(a&&b&&t&&a.length===b.length&&a.depth===b.depth&&a.depth===t.depth);
}
function canResize(db,id,row){
 if(!rectangle(row))return false;
 const c=catalog.projectWindowCatalog(db,id);
 const t=c.types.find(t=>String(t.id)===String(row.id));
 const a=c.allocations.find(a=>String(a.projectId)===String(id)&&String(a.typeId)===String(row.id));
 return !!(t&&a&&!a.variantsV1?.length&&Number.isSafeInteger(t.planned)&&t.planned>=a.quantity&&a.quantity===row.count&&
  !orderFor(db,c.rootId).archived);
}
// Separate an exception into a real type so every reader sees its true measurements.
// The selected physical ID survives. Peers keep their IDs and their own sills.
function resize(db,id,draft,item,size){
 const row=baseRows(db,id).find(w=>String(w.id)===item.rowId);
 if(!canResize(db,id,row))throw Error('Для этой геометрии используйте редактор типа окна');
 const {width,height,depth}=size;
 if(![width,height,depth].every(x=>Number.isFinite(x)&&x>0))throw Error('Укажите все размеры окна');
 if(width>3000||height>3000)throw Error('Для составных сторон используйте редактор типа окна');
 const c=catalog.projectWindowCatalog(db,id),t=c.types.find(w=>String(w.id)===item.rowId);
 const geometry={...t.geometry,width,height,depth,parts:t.geometry.parts.map(p=>({...p,depth,length:p.side==='Верхняя'?width:height}))};
 const solo=t.planned===1&&c.rootId===String(id);
 const changed=solo?{...t,geometry,revision:(t.revision||1)+1}:{...t,planned:t.planned-1};
 let next={...db,orders:db.orders.map(o=>String(o.id)===c.rootId?{...o,windowTypes:o.windowTypes.map(w=>w===t?changed:w)}:o)};
 if(solo)return next;
 next=catalog.updateProjectWindowAllocation(next,id,t.id,row.count-1);
 const newId=crypto.randomUUID();
 next=catalog.addMeasuredWindowType(next,id,{...geometry,id:newId,name:t.name+' · №'+item.no,count:1});
 for(const peer of draft.kit.items)if(peer.rowId===item.rowId&&peer.copy>item.copy)peer.copy--;
 item.rowId=newId;item.copy=1;
 return next;
}
const api={canResize,resize,canEdit,validate,getDraft,save,add,apply,material,project,inherited,linkedSill};
if(typeof module!=='undefined')module.exports=api;else root.OtOpeningKit=api;
})(globalThis);
