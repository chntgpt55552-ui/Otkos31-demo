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
 return {...item.sill,label:item.sill?.label??'Проём №'+item.no,material:material(item.choice),length,depth,count:1};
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
// Only a measured lower edge competes with the sill. A disabled contour
// edge closes the sketch but contributes no material and no running length.
function hasLowerSlope(row){
 if(row?.mode!=='custom')return !!row?.parts?.some(p=>p.enabled!==false&&p.side==='Нижняя');
 if(!row.nodes?.length)return false;
 const bottom=Math.max(...row.nodes.map(n=>n.y));
 return row.nodes.some((n,k)=>n.enabled!==false&&n.y===bottom&&row.nodes[(k+1)%row.nodes.length].y===bottom);
}
function removeSill(item){
 if(item.rowId===undefined)throw Error('Нельзя удалить единственное изделие проёма');
 delete item.sill;
 for(const k of ['brand','decor','sillFilm'])delete item.choice[k];
}
function save(db,id,draft){
 const o=orderFor(db,id);
 if(!canEdit(db,o))throw Error('Изменения доступны в черновике без утверждённого КП и операций');
 const linked=draft.kit.items.filter(i=>i.sill).map(i=>i.sill);
 const patch={openingKitV1:structuredClone(draft.kit)};
 // Keep legacy orders readable, but never create a second bottom finish.
 const rows=new Map(baseRows(db,id).map(row=>[String(row.id),row]));
 const old=new Map((o.openingKitV1?.items||[]).map(item=>[item.id,item]));
 for(const item of draft.kit.items){
  if(!item.sill||item.rowId===undefined||!hasLowerSlope(rows.get(item.rowId)))continue;
  const before=old.get(item.id);
  if(before?.rowId!==item.rowId||!before.sill||!sameSill(before.sill,item.sill))
   throw Error('Проём №'+item.no+' · выберите либо нижний откос, либо подоконник.');
 }
 if(linked.length||o.openingKitV1?.items.some(i=>i.sill)){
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
// Copy is a position within the current allocation, not the physical identity.
function transfer(db,next,from,to,movements,openingIds){
 const source=orderFor(db,from),destination=orderFor(db,to);
 validate(db,source);validate(db,destination);
 const sourceKit=source.openingKitV1, targetKit=destination.openingKitV1;
 if(openingIds!==undefined&&!Array.isArray(openingIds))throw Error('Проверьте список выбранных проёмов.');
 const ids=new Set(openingIds??[]);
 if(openingIds!==undefined&&ids.size!==openingIds.length)
  throw Error('Выберите каждый проём один раз.');
 const moved=[],positions=new Map(),remainingIds=new Set(ids);
 for(const {row,remaining,target,offset} of movements){
  const n=row.count-(remaining?.count??0);
  const items=(sourceKit?.items??[]).filter(i=>i.rowId===String(row.id));
  if(!items.length)continue;
  if(row.count>1000||target.count>1000)throw Error('Больше 1000 экземпляров в комплектации.');
  const bound=new Map(items.map(i=>[i.copy,i]));
  const chosen=new Set(items.filter(i=>ids.has(i.id)).map(i=>i.copy));
  if(n===row.count&&openingIds===undefined)for(const i of items)chosen.add(i.copy);
  if(chosen.size>n)throw Error('Выбрано больше проёмов, чем переносится.');
  for(let copy=row.count;copy>0&&chosen.size<n;copy--)if(!bound.has(copy))chosen.add(copy);
  if(chosen.size!==n)throw Error('Выберите номера физических проёмов для переноса.');
  let take=0,keep=0;
  for(let copy=1;copy<=row.count;copy++){
   const item=bound.get(copy);
   if(chosen.has(copy)){
    take++;
    if(item){moved.push({...item,rowId:String(target.id),copy:offset+take});remainingIds.delete(item.id);}
   }else{
    keep++;
    if(item)positions.set(item.id,{rowId:String(remaining.id),copy:keep});
   }
  }
 }
 if(remainingIds.size)throw Error('Выбранный проём больше не входит в эту комплектацию.');
 if(!moved.length&&!positions.size){validate(next,orderFor(next,from));validate(next,orderFor(next,to));return next;}
 // Historical facts have no reliable per-opening allocation. Do not infer it from dimensions or position.
 const affected=new Set([from,to]);
 for(const x of [source,destination]){
  for(let parent=x.parent;parent!=null;){
   const o=orderFor(db,parent);
   if(!o||affected.has(String(o.id)))break;
   affected.add(String(o.id));parent=o.parent;
  }
 }
 const protectedPlan=db.orders.some(o=>affected.has(String(o.id))&&(
  o.jointQuoteVersionsV1?.length||o.jointEstimateV1?.status==='confirmed'||
  o.jointEstimateV1?.postedAt||o.jointEstimateV1?.consumablesPostedAt));
 if(!canEdit(db,source)||!canEdit(db,destination)||protectedPlan)
  throw Error('Перенос физических проёмов доступен только в черновике без КП, складских привязок и операций. Проведённый факт остаётся на месте.');
 const movedIds=new Set(moved.map(i=>i.id)),marks=new Set(targetKit?.items.map(i=>i.no)),
  targetIds=new Set(targetKit?.items.map(i=>i.id)),targetLabels=new Set(destination.importedSillsV1?.map(s=>s.label));
 for(const i of moved)if(marks.has(i.no)||targetIds.has(i.id)||i.sill&&targetLabels.has(i.sill.label))
  throw Error('В принимающем проекте уже есть маркировка проёма №'+i.no+'. Перенос отменён, чтобы не менять номера.');
 const movedSills=moved.flatMap(i=>i.sill?[i.sill]:[]),labels=new Set(movedSills.map(s=>s.label));
 const srcItems=sourceKit.items.filter(i=>!movedIds.has(i.id)).map(i=>positions.has(i.id)?{...i,...positions.get(i.id)}:i);
 const dstItems=[...targetKit?.items??[],...moved];
 const srcSills=(source.importedSillsV1??[]).filter(s=>!labels.has(s.label));
 const dstSills=[...destination.importedSillsV1??[],...movedSills];
 if(dstSills.length>300)throw Error('В принимающем проекте будет больше 300 строк подоконников.');
 const orders=next.orders.map(o=>String(o.id)===from?{...o,openingKitV1:{...sourceKit,items:srcItems},
  ...(movedSills.length?{importedSillsV1:srcSills}:{})}:String(o.id)===to&&moved.length?{...o,
  openingKitV1:{...targetKit,items:dstItems},...(movedSills.length?{importedSillsV1:dstSills}:{})}:o);
 const result={...next,orders};
 validate(result,orderFor(result,from));validate(result,orderFor(result,to));
 return result;
}
// Only the projects sharing this catalog can receive its physical openings.
// An archived branch or a nested catalog is a boundary, even several levels down.
function projectChoices(db,id){
 const current=String(id),{rootId}=catalog.projectWindowCatalog(db,current);
 const byId=new Map(db.orders.map(o=>[String(o.id),o]));
 if(byId.size!==db.orders.length)throw Error('Повтор идентификатора проекта');
 const seen=new Set();
 for(let o=byId.get(rootId);o;o=o.parent==null?null:byId.get(String(o.parent))){
  if(o.archived)return [];
  if(seen.has(o))throw Error('Цикл проектов');
  seen.add(o);
 }
 const children=new Map();
 for(const o of db.orders){
  if(o.parent==null||o.archived||o.windowAllocations?.length||o.windowTypes?.some(catalog.isCatalogWindowType))continue;
  const key=String(o.parent);
  if(!children.has(key))children.set(key,[]);
  children.get(key).push(String(o.id));
 }
 const members=new Set([rootId]);
 for(const key of members)for(const child of children.get(key)??[])members.add(child);
 if(!members.has(current))return [];
 members.delete(current);
 return Array.from(members,key=>({id:key,name:String(byId.get(key).name||key)}));
}
function assignProject(db,from,to,ids){
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)
  throw Error('Выберите один или несколько проёмов без повторов.');
 if(!projectChoices(db,from).some(p=>p.id===String(to)))
  throw Error('Выберите другой доступный проект из этого каталога.');
 const source=orderFor(db,from);
 validate(db,source);
 const byId=new Map(source.openingKitV1?.items.map(i=>[i.id,i]));
 // A variant row ID may be disambiguated by the catalog. Never parse that ID
 // or infer a match from dimensions, array order, labels or opening numbers.
 const bindings=new Map(),groups=new Map();
 catalog.projectBaseMeasurementRows(db,from,bindings);
 for(const [key,row] of bindings)groups.set(String(row.id),{key,selected:[]});
 for(const id of ids){
  const item=byId.get(id);
  if(!item)throw Error('Выбранный проём больше не входит в эту комплектацию.');
  if(item.rowId===undefined)throw Error('Отдельный подоконник нельзя перенести вместе с проёмами.');
  const group=groups.get(item.rowId);
  if(!group)throw Error('Проём №'+item.no+' не привязан к типу в каталоге проекта. Перенос отменён.');
  group.selected.push(id);
 }
 // The existing transfer validates each group and returns a new database.
 // No intermediate result is committed if a later group fails.
 let next=db;
 for(const {key,selected} of groups.values()){
  if(!selected.length)continue;
  const [type,variant]=JSON.parse(key);
  next=catalog.transferProjectWindowAllocation(next,from,to,type,selected.length,variant,selected);
 }
 return next;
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
// Decorate the full specification only for the cutting engine. The local copy
// is still the stock slot. Its physical opening number can survive a transfer
// even when the new allocation starts at copy 1 or is split across finishes.
function withOpeningNumbers(spec,kit){
 const {parts,rows}=spec;
 if(!kit?.items?.length)return parts;
 const numbers=new Map(),used=new Set();
 for(const item of kit.items){
  if(item.rowId===undefined)continue;
  const key=rowKey(item.rowId,item.copy);
  if(numbers.has(key)||used.has(item.no)||!Number.isSafeInteger(item.no)||item.no<1)
   throw Error('Проверьте номера проёмов в комплектации');
  numbers.set(key,item.no);used.add(item.no);
 }
 if(!numbers.size)return parts;
 // Match the exact order of measurement.specification, including every
 // segment. Type names and part IDs alone can repeat across variants.
 let offset=0,result=parts;
 const mismatch=()=>{throw Error('Не удалось сопоставить детали с проёмами. Пересчитайте раскрой.');};
 for(const row of rows){
  for(const [index,side] of row.parts.entries()){
   if(side.enabled===false)continue;
   const length=side.pieces?.length||1;
   for(let segment=1;segment<=length;segment++){
    const p=parts[offset++];
    if(!p||p.partId!==(side.id??String(row.id)+':'+index)||p.segment!==segment||p.count!==row.count)mismatch();
    if(row.measurementKind==='parts')continue;
    const openingNos=Array.from({length:p.count},(_,i)=>numbers.get(rowKey(row.id,p.copyNos?.[i]??i+1))??null);
    if(!openingNos.some(n=>n!==null))continue;
    if(result===parts)result=parts.slice();
    result[offset-1]={...p,openingNos};
   }
  }
 }
 if(offset!==parts.length)mismatch();
 return result;
}
function rectangle(w){
 if(!w||w.mode!=='simple'||w.geometry!=='rectangle'||w.parts?.length!==3||
  w.parts.some(p=>p.enabled===false||p.pieces?.length||p.geometry&&p.geometry!=='straight'))return false;
 const a=w.parts.find(p=>p.side==='Левая'),b=w.parts.find(p=>p.side==='Правая'),t=w.parts.find(p=>p.side==='Верхняя');
 return !!(a&&b&&t&&a.length===b.length&&a.depth===b.depth&&a.depth===t.depth);
}
// Edit the stored template, never the projected row with inherited finishes and allowances.
function editableType(db,id,row){
 if(!row||row.measurementKind==='parts'||!canEdit(db,orderFor(db,id)))return null;
 const c=catalog.projectWindowCatalog(db,id);
 const t=c.types.find(t=>String(t.id)===String(row.id));
 const a=c.allocations.find(a=>String(a.projectId)===String(id)&&String(a.typeId)===String(row.id));
 if(!t?.geometry?.parts?.length||!a||a.variantsV1?.length||!Number.isSafeInteger(t.planned)||
    t.planned<a.quantity||a.quantity!==row.count||!canEdit(db,orderFor(db,c.rootId)))return null;
 return structuredClone({...t.geometry,id:t.id,name:t.name,count:1});
}
function canResize(db,id,row){
 return rectangle(row)&&!!editableType(db,id,row);
}
function withDimensions(row,{width,height,depth}){
 return {...row,width,height,depth,parts:row.parts.map(p=>({...p,depth,length:p.side==='Верхняя'?width:height}))};
}
function resizedRow(row,{width,height,depth}){
 if(!rectangle(row))throw Error('Для этой геометрии используйте редактор типа окна');
 if(![width,height,depth].every(x=>Number.isFinite(x)&&x>0))throw Error('Укажите все размеры окна');
 if(width>3000||height>3000)throw Error('Для составных сторон используйте редактор типа окна');
 return withDimensions(row,{width,height,depth});
}
function resize(db,id,draft,item,size){
 const row=baseRows(db,id).find(w=>String(w.id)===item.rowId);
 return reshape(db,id,draft,item,resizedRow(editableType(db,id,row),size));
}
// Switching a part kind can restore its fields in a different insertion order.
// Side, node and segment order still matters for the drawing and cutting list.
function geometryKey(value){
 return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
}
function checkedGeometry(source,edited){
 if(!edited||edited.id!==source.id||edited.count!==1)throw Error('Проверьте тип и количество окон');
 const m=root.OtMeasurementModel||require('./measure-model.js');
 const geo=root.OtMeasureGeometry||require('./measure-geometry.js');
 const {id,name,count,...geometry}=source;
 const keys=['mode','geometry','parts','nodes','previousMode','previousParts','drawingWidth','drawingHeight'];
 for(const key of keys){
  if(edited[key]===undefined)delete geometry[key];
  else geometry[key]=structuredClone(edited[key]);
 }
 if(geometry.mode==='custom')geometry.parts=(root.OtCustomContour||require('./measure-custom-contour.js')).contour(geometry.nodes);
 if(!m.specification({...geometry,id,count},geo.expand).length)throw Error('Добавьте хотя бы одну деталь откоса');
 // Opening the advanced controls alone must not create another type.
 const sameMode=source.mode!=='custom'&&geometry.mode!=='custom';
 if(keys.every(k=>(k==='mode'&&sameMode)||geometryKey(geometry[k])===geometryKey(source[k])))return null;
 // Legacy scalar dimensions are only valid when all corresponding sides agree.
 for(const k of ['width','height','depth'])delete geometry[k];
 if(geometry.mode!=='custom'&&geometry.geometry==='rectangle'){
  const parts=geometry.parts.filter(p=>p.enabled!==false);
  const top=parts.find(p=>p.side==='Верхняя'),left=parts.find(p=>p.side==='Левая'),right=parts.find(p=>p.side==='Правая');
  if(top)geometry.width=top.length;
  if(left&&left.length===right?.length)geometry.height=left.length;
  if(parts.every(p=>p.depth===parts[0].depth&&!p.pieces?.some(x=>x.depth!=null&&x.depth!==p.depth)))geometry.depth=parts[0].depth;
 }
 return geometry;
}
// Separate an exception into a real type so every reader sees its true measurements.
// The selected physical ID survives. Peers keep their IDs and their own sills.
function reshape(db,id,draft,item,edited){
 const row=baseRows(db,id).find(w=>String(w.id)===item.rowId);
 const source=editableType(db,id,row);
 const original=orderFor(db,id).openingKitV1?.items.find(i=>i.id===item.id||(i.rowId===item.rowId&&i.copy===item.copy));
 if(!source||!draft.kit.items.includes(item)||!Number.isInteger(item.copy)||item.copy<1||item.copy>row.count||
  original&&(original.id!==item.id||original.no!==item.no||original.rowId!==item.rowId||original.copy!==item.copy))throw Error('Проверьте привязку проёма и доступность замера');
 const geometry=checkedGeometry(source,edited);
 if(!geometry)return db;
 if(item.sill&&hasLowerSlope(geometry))throw Error('Выберите либо нижний откос, либо подоконник.');
 const c=catalog.projectWindowCatalog(db,id),t=c.types.find(w=>String(w.id)===item.rowId);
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
const api={hasLowerSlope,removeSill,projectChoices,assignProject,transfer,editableType,isSimple:rectangle,withDimensions,reshape,canResize,resize,canEdit,validate,getDraft,save,add,apply,material,project,withOpeningNumbers,inherited,linkedSill};
if(typeof module!=='undefined')module.exports=api;else root.OtOpeningKit=api;
})(globalThis);
