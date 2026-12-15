'use strict';
// Pure project-wide window allocation model. No journal side effects.
function summarizeWindowTypes(orders,rootId,types,allocations){
 const ids=new Map(orders.map(o=>[String(o.id),o]));
 const root=String(rootId);
 if(!ids.has(root)||ids.size!==orders.length)throw Error('Некорректное дерево');
 function belongs(id){
  const seen=new Set();
  while(ids.has(id)){
   if(seen.has(id))throw Error('Цикл проектов');
   seen.add(id);if(id===root)return true;
   const p=ids.get(id).parent;if(p==null)return false;id=String(p);
  }return false;
 }
 const result=new Map();
 for(const t of types){
  const id=String(t.id);
  if(result.has(id)|| (t.planned!=null&&(!Number.isSafeInteger(t.planned)||t.planned<0)))throw Error('Некорректный тип');
  result.set(id,{typeId:id,planned:t.planned??null,allocated:0,remaining:null});
 }
 const seen=new Set();
 const catalog=new Map(types.map(t=>[String(t.id),t]));
 for(const a of allocations){
  const project=String(a.projectId),type=String(a.typeId),key=JSON.stringify([project,type]);
  if(!belongs(project)||!result.has(type)||seen.has(key)||!Number.isSafeInteger(a.quantity)||a.quantity<0)throw Error('Некорректное распределение');
  seen.add(key);
  if(a.variantsV1!==undefined||a.variantFinishesV1!==undefined){
   if(!Array.isArray(a.variantsV1)||!catalog.get(type).geometry?.parts?.length)throw Error('Некорректные варианты комплектации');
   const variants=new Set();let remaining=a.quantity;
   for(const v of a.variantsV1){
    if(!v||typeof v.id!=='string'||!v.id.trim()||variants.has(v.id)||!Number.isSafeInteger(v.quantity)||v.quantity<1
      ||Object.keys(v).some(k=>!['id','name','quantity','cutPlanningV1'].includes(k))
      ||typeof v.name!=='string'||!v.name.trim()||v.name.length>120)throw Error('Некорректный вариант комплектации');
    windowVariantOverrides(v);
    variants.add(v.id);remaining-=v.quantity;
    if(remaining<0)throw Error('Вариантов больше, чем окон в проекте');
   }
   if(a.variantFinishesV1!==undefined){
    const finishes=a.variantFinishesV1;
    if(!finishes||typeof finishes!=='object'||Array.isArray(finishes)||
       Object.entries(finishes).some(([id,finish])=>!variants.has(id)||!['white','laminated'].includes(finish)))
     throw Error('Некорректный вид откосов варианта');
   }
  }
  const r=result.get(type);r.allocated+=a.quantity;
  if(!Number.isSafeInteger(r.allocated))throw Error('Превышение количества');
 }
 for(const r of result.values()){
  if(r.planned!==null){r.remaining=r.planned-r.allocated;if(r.remaining<0)throw Error('Превышен план типа');}
 }
 return [...result.values()];
}

// Return a new allocation list only after validating the entire proposed change.
function setWindowAllocation(orders,rootId,types,allocations,change){
 const projectId=String(change.projectId),typeId=String(change.typeId);
 const matches=a=>String(a.projectId)===projectId&&String(a.typeId)===typeId;
 const previous=allocations.find(matches);
 const next=allocations.filter(a=>!matches(a));
 next.push({...previous,projectId,typeId,quantity:change.quantity});
 summarizeWindowTypes(orders,rootId,types,next);
 return next.filter(a=>a.quantity!==0);
}
function windowConfiguration(value){
 // The calculation engine owns validation of the four existing cut-planning fields.
 if(!globalThis.OtOrderPlanning&&typeof module!=='undefined'&&module.exports)require('./order-planning.js');
 const cutPlanningV1=globalThis.OtOrderPlanning.windowCutPlanning(value.cutPlanningV1);
 const finish=value.cuttingMaterial;
 if(finish!==undefined&&!['white','laminated'].includes(finish))throw Error('Некорректный вид откосов');
 return {...(cutPlanningV1?{cutPlanningV1}:{}),...(finish===undefined?{}:{cuttingMaterial:finish})};
}
function windowVariantOverrides(variant){return windowConfiguration(variant);}

// Keep the schema-5 records readable by the former build: it can see and block
// the schema-6 envelope instead of treating its primary database as corrupt.
function hasInheritedWindowConfiguration(database){
 return database.orders.some(o=>o.cuttingSettings?.cutPlanningV1!==undefined||o.cuttingSettings?.cuttingMaterial!==undefined||
  (Array.isArray(o.windowAllocations)&&o.windowAllocations.some(a=>a?.variantFinishesV1!==undefined)));
}
function windowAllocationVariants(allocation){
 const finishes=allocation?.variantFinishesV1??{};
 return (allocation?.variantsV1??[]).map(v=>Object.hasOwn(finishes,v.id)?{...v,cuttingMaterial:finishes[v.id]}:v);
}
function withWindowVariants(allocation,variants){
 const {variantsV1,variantFinishesV1,...next}=allocation;
 const finishes=Object.fromEntries(variants.filter(v=>v.cuttingMaterial!==undefined).map(v=>[v.id,v.cuttingMaterial]));
 if(variants.length)next.variantsV1=variants.map(({cuttingMaterial,...v})=>v);
 if(Object.keys(finishes).length)next.variantFinishesV1=finishes;
 return next;
}
function hasWindowVariants(database){
 return database.orders.some(o=>Array.isArray(o.windowAllocations)&&o.windowAllocations.some(a=>a&&(Object.hasOwn(a,'variantsV1')||Object.hasOwn(a,'variantFinishesV1'))));
}
function validateWindowVariants(database){
 for(const owner of database.orders){
  if(owner.openingKitV1!==undefined)(globalThis.OtOpeningKit||require('./opening-kit.js')).validate(database,owner);
  if(owner.cuttingSettings)windowConfiguration(owner.cuttingSettings);
  if(!Array.isArray(owner.windowAllocations)||!owner.windowAllocations.some(a=>a&&(Object.hasOwn(a,'variantsV1')||Object.hasOwn(a,'variantFinishesV1'))))continue;
  const c=projectWindowCatalog(database,owner.id);
  summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
  for(const a of c.allocations.filter(a=>a.variantsV1!==undefined||a.variantFinishesV1!==undefined)){
   if(projectWindowCatalog(database,a.projectId).rootId!==c.rootId)throw Error('Вариант относится к другому каталогу');
  }
 }
}
function snapshotWindowType(type){
 if(!type||!Number.isSafeInteger(type.revision)||type.revision<1||!type.geometry)throw Error('Некорректная версия типа');
 return JSON.parse(JSON.stringify(type));
}

function isCatalogWindowType(type){
 return Object.hasOwn(type,'planned') || (Number.isSafeInteger(type.revision) && !Array.isArray(type.parts));
}

function projectWindowCatalog(database,projectId){
 const orders=new Map(database.orders.map(o=>[String(o.id),o]));
 const seen=new Set();let id=String(projectId);
 while(orders.has(id)){
  if(seen.has(id))throw Error('Цикл проектов');
  seen.add(id);
  const o=orders.get(id);
  const types=Array.isArray(o.windowTypes)?o.windowTypes.filter(isCatalogWindowType):[];
  const allocations=o.windowAllocations||[];
  if(types.length||allocations.length||o.parent==null)return {rootId:id,types,allocations};
  id=String(o.parent);
 }
 throw Error('Проект не найден');
}

// Each explicit field wins independently. The older order-level allowance pair
// is still read as-is. Unset fields defer to the existing calculation defaults.
function projectWindowDefaults(database,projectId){
 const byId=new Map(database.orders.map(o=>[String(o.id),o])),chain=[],seen=new Set();
 let o=projectId==null?null:byId.get(String(projectId));
 while(o){
  const id=String(o.id);
  if(seen.has(id))throw Error('Цикл проектов');
  seen.add(id);chain.push(o);
  o=o.parent==null?null:byId.get(String(o.parent));
 }
 const planning={};let finish;
 for(const project of chain.reverse()){
  const settings=project.cuttingSettings??{},a=settings.allowance;
  if(a&&['length','depth'].every(k=>Number.isSafeInteger(a[k])&&a[k]>=0)){
   planning.length=a.length;planning.depth=a.depth;
  }
  const own=windowConfiguration(settings);
  Object.assign(planning,own.cutPlanningV1);
  finish=own.cuttingMaterial??finish;
 }
 return {...(Object.keys(planning).length?{cutPlanningV1:planning}:{}),...(finish===undefined?{}:{cuttingMaterial:finish})};
}
function applyWindowConfiguration(row,configuration){
 const effective={...configuration.cutPlanningV1,...row.cutPlanningV1};
 const finish=row.cuttingMaterial??configuration.cuttingMaterial;
 if(!Object.keys(effective).length&&finish===undefined)return row;
 return {...row,...(Object.keys(effective).length?{cutPlanningV1:effective}:{}),...(finish===undefined?{}:{cuttingMaterial:finish})};
}
function inheritedWindowCutPlanning(database,projectId,geometry){
 return applyWindowConfiguration(geometry,projectWindowDefaults(database,projectId));
}

function updateProjectWindowDefaults(database,projectId,change){
 const project=database.orders.find(o=>String(o.id)===String(projectId));
 if(!project||project.archived)throw Error('Проект недоступен');
 const {cutPlanningV1,cuttingMaterial,...other}=project.cuttingSettings??{};
 const updates=windowConfiguration(change);
 if(JSON.stringify(windowConfiguration({cutPlanningV1,cuttingMaterial}))===JSON.stringify(updates))return database;
 return {...database,orders:database.orders.map(o=>o===project?{...o,cuttingSettings:{...other,...updates}}:o)};
}

function projectMeasurementRows(database,projectId){
 const rows=projectBaseMeasurementRows(database,projectId);
 const kit=database.orders.find(o=>String(o.id)===String(projectId))?.openingKitV1;
 if(!kit)return rows;
 return (globalThis.OtOpeningKit||require('./opening-kit.js')).project(rows,kit);
}
// A finish belongs to a physical opening. The shared type is only a selection
// key: changing its geometry or its inherited defaults would affect future copies.
function projectWindowFinishPlan(database,projectId){
 const model=globalThis.OtOpeningKit||require('./opening-kit.js');
 const byId=new Map(database.orders.map(o=>[String(o.id),o]));
 const current=String(projectId),catalog=projectWindowCatalog(database,current);
 const members=[current,...model.projectChoices(database,current).map(p=>p.id)];
 const types=new Map(catalog.types.map((t,i)=>[String(t.id),{name:t.name,number:t.number??i+1}]));
 const drafts=new Map(),projects=[],groups=[];
 function locked(id){
  if(!model.canEdit(database,byId.get(id)))return true;
  const path=new Set();
  for(let o=byId.get(id);o;o=o.parent==null?null:byId.get(String(o.parent))){
   if(path.has(String(o.id)))throw Error('Цикл проектов');
   path.add(String(o.id));
   if(o.archived||o.jointQuoteVersionsV1?.length||o.jointEstimateV1?.status==='confirmed'||
     o.jointEstimateV1?.postedAt||o.jointEstimateV1?.consumablesPostedAt||
     ['Исполнено','Выполнено','Закрыто'].includes(o.status))return true;
  }
  return database.journal.some(t=>t.done&&(path.has(String(t.preparedOrderId))||
   path.has(String(t.orderId))&&(t.cutMovement||t.kind==='stockOut'||t.kind==='accrual'||t.kind==='salaryPlan'&&t.stageId!=null&&t.stageId!=='')));
 }
 for(const owner of members){
  const bindings=new Map(),rows=new Map();
  projectBaseMeasurementRows(database,owner,bindings);
  for(const [key,row] of bindings)rows.set(String(row.id),JSON.parse(key)[0]);
  const draft=model.getDraft(database,owner);
  if(!draft.groups.length)continue;
  drafts.set(owner,draft);
  const project={id:owner,locked:locked(owner)};
  projects.push(project);
  for(const [i,{row,items}] of draft.groups.entries()){
   // Local rows with identical names or IDs are unrelated across projects.
   // The base and all variants of a catalog type share one explicit binding.
   const type=row&&rows.get(String(row.id)),shared=types.get(type);
   const key=!row?'sill':shared?JSON.stringify([type]):JSON.stringify([owner,String(row.id)]);
   const name=!row?'Отдельные подоконники':shared?
    [...new Set(['Тип '+shared.number,shared.name].filter(Boolean))].join(' · '):
    (row.name||'Тип '+(i+1))+' · '+byId.get(owner).name;
   groups.push({project,key,name,items});
  }
 }
 function preview(owner=null,key=null){
  const selected=new Map();
  let slopes=0,sills=0;
  for(const group of groups){
   if(owner!=null&&group.project.id!==String(owner)||key!=null&&group.key!==key)continue;
   if(!selected.has(group.project))selected.set(group.project,[]);
   for(const item of group.items){
    selected.get(group.project).push(item);
    if(item.rowId!==undefined)slopes++;
    if(item.sill)sills++;
   }
  }
  const targets=Array.from(selected,([project,items])=>({...project,numbers:items.map(i=>i.no).sort((a,b)=>a-b)}));
  function apply(patch){
   if(!targets.length)throw Error('Нет подходящих проёмов');
   if(targets.some(t=>t.locked))throw Error('Выберите доступный подпроект без утверждённого КП и операций');
   let next=database;
   for(const [project,items] of selected){
    const copy=structuredClone(drafts.get(project.id));
    const ids=new Set(items.map(item=>item.id));
    let changed=false;
    for(const item of copy.kit.items){
     if(!ids.has(item.id))continue;
     const before=JSON.stringify(item.choice);
     model.apply(item,patch);
     if(before!==JSON.stringify(item.choice))changed=true;
    }
    if(changed)next=model.save(next,project.id,copy);
   }
   return next;
  }
  return {targets,slopes,sills,apply};
 }
 function options(owner=null){
  return Array.from(new Map(groups.filter(g=>owner==null||g.project.id===String(owner)).map(g=>[g.key,g.name])));
 }
 return {projects,options,preview};
}
function projectBaseMeasurementRows(database,projectId,bindings){
 const id=String(projectId);
 const catalog=projectWindowCatalog(database,id);
 summarizeWindowTypes(database.orders,catalog.rootId,catalog.types,catalog.allocations);
 const project=database.orders.find(o=>String(o.id)===id);
 const rows=(project.windowTypes||[]).filter(t=>!isCatalogWindowType(t));
 const types=new Map(catalog.types.map(t=>[String(t.id),t]));
 const occupied=new Set([...rows,...catalog.types].map(t=>String(t.id)));
 let defaults;
 for(const allocation of catalog.allocations){
  if(String(allocation.projectId)!==id||!allocation.quantity)continue;
  const type=types.get(String(allocation.typeId));
  if(!Array.isArray(type.geometry?.parts)||!type.geometry.parts.length)throw Error('Сохраните размеры типа «'+type.name+'» в каталоге проекта');
  defaults??=projectWindowDefaults(database,id);
  const geometry=applyWindowConfiguration(type.geometry,defaults),variants=windowAllocationVariants(allocation);
  const base=allocation.quantity-variants.reduce((sum,v)=>sum+v.quantity,0);
  if(base){
   rows.push({...geometry,id:type.id,name:type.name,count:base});
   bindings?.set(JSON.stringify([String(type.id),null]),rows.at(-1));
  }
  for(const v of variants){
   const effective=applyWindowConfiguration({...geometry,...windowVariantOverrides(v)},geometry);
   let rowId=JSON.stringify(['window-variant',String(type.id),v.id]);
   while(occupied.has(rowId))rowId+=':';
   occupied.add(rowId);
   rows.push({...effective,id:rowId,name:type.name+' · '+v.name,count:v.quantity});
   bindings?.set(JSON.stringify([String(type.id),v.id]),rows.at(-1));
  }
 }
 return rows;
}

function projectWindowSpecification(rows,measurement,expand){
 if(!globalThis.OtOrderPlanning&&typeof module!=='undefined'&&module.exports)require('./order-planning.js');
 const parts=rows.flatMap((row,i)=>{
  const planning=globalThis.OtOrderPlanning.windowCutPlanning(row.cutPlanningV1);
  return measurement.specification(row,expand).map(part=>({...part,
   windowId:row.name||('Окно '+(i+1)),material:'white',
   finish:row.cuttingMaterial==='laminated'?'laminated':'white',
   ...(row.copyNos?{copyNos:row.copyNos}:{}),...(row.filmLG?{filmLG:row.filmLG}:{}),
   ...(planning?{cutPlanningV1:planning}:{}),
  }));
 });
 return {rows,parts};
}

function updateProjectWindowVariant(database,projectId,typeId,change){
 const id=String(projectId),type=String(typeId),c=projectWindowCatalog(database,id);
 if(database.orders.some(o=>[id,c.rootId].includes(String(o.id))&&o.archived))throw Error('Архивный проект');
 summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 const a=c.allocations.find(a=>String(a.projectId)===id&&String(a.typeId)===type);
 if(!a?.quantity)throw Error('Сначала распределите окна');
 if(typeof change?.id!=='string'||!change.id.trim()||!Number.isSafeInteger(change.quantity)||change.quantity<0)
  throw Error('Некорректный вариант комплектации');
 const variants=windowAllocationVariants(a),i=variants.findIndex(v=>v.id===change.id);
 if(change.quantity===0){
  if(i<0)return database;
  variants.splice(i,1);
 }else{
  const variant={id:change.id,name:typeof change.name==='string'?change.name.trim():'',quantity:change.quantity,...windowVariantOverrides(change)};
  if(i>=0&&JSON.stringify(variants[i])===JSON.stringify(variant))return database;
  if(i<0)variants.push(variant);else variants[i]=variant;
 }
 const next=c.allocations.map(item=>item===a?withWindowVariants(a,variants):item);
 summarizeWindowTypes(database.orders,c.rootId,c.types,next);
 return {...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowAllocations:next}:o)};
}

function updateProjectWindowAllocation(database,projectId,typeId,quantity){
 const c=projectWindowCatalog(database,projectId);
 const project=database.orders.find(o=>String(o.id)===String(projectId));
 const owner=database.orders.find(o=>String(o.id)===c.rootId);
 if(project.archived||owner.archived)throw Error('Архивный проект');
 const next=setWindowAllocation(database.orders,c.rootId,c.types,c.allocations,{projectId,typeId,quantity});
 return {...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowAllocations:next}:o)};
}

function addProjectWindowType(database,projectId,type){
 const c=projectWindowCatalog(database,projectId);
 if(c.rootId!==String(projectId))throw Error('Тип создается в родительском проекте');
 const owner=database.orders.find(o=>String(o.id)===c.rootId);
 if(owner.archived)throw Error('Архивный проект');
 if(!type||typeof type.id!=='string'||!type.id.trim()||(type.name!=null&&typeof type.name!=='string'))throw Error('Укажите корректный ID и название типа');
 if((owner.windowTypes||[]).some(t=>String(t.id)===type.id))throw Error('Тип с таким ID уже есть');
 const used=new Set(c.types.map(t=>t.number).filter(n=>Number.isSafeInteger(n)&&n>0));
 let number=1;while(used.has(number))number++;
 const created={id:type.id,number,name:type.name?.trim()||'Тип '+number,planned:type.planned??null,revision:1,geometry:null};
 summarizeWindowTypes(database.orders,c.rootId,[...c.types,created],c.allocations);
 return {...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowTypes:[...(o.windowTypes||[]),created]}:o)};
}
// Save a measured type and its initial allocation as one immutable database change.
function addMeasuredWindowType(database,projectId,row){
 const c=projectWindowCatalog(database,projectId);
 const project=database.orders.find(o=>String(o.id)===String(projectId));
 if(project.archived||!Number.isSafeInteger(row.count)||row.count<1||!Array.isArray(row.parts)||!row.parts.length)throw Error('Некорректный замер');
 const {id,name,count,...geometry}=row;
 let next=addProjectWindowType(database,c.rootId,{id,name,planned:count});
 next={...next,orders:next.orders.map(o=>String(o.id)===c.rootId?{...o,windowTypes:o.windowTypes.map(t=>t.id===id?{...t,geometry:JSON.parse(JSON.stringify(geometry))}:t)}:o)};
 return updateProjectWindowAllocation(next,projectId,id,count);
}

function measuredWindowMatches(database,projectId,row){
 const {id,name,count,...geometry}=row;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const key=JSON.stringify(canonical(geometry));
 return projectWindowCatalog(database,projectId).types.filter(t=>Number.isSafeInteger(t.planned)&&t.geometry&&JSON.stringify(canonical(t.geometry))===key);
}
function mergeMeasuredWindowType(database,projectId,row,typeId){
 const c=projectWindowCatalog(database,projectId);
 const t=measuredWindowMatches(database,projectId,row).find(t=>String(t.id)===String(typeId));
 if(!t||!Number.isSafeInteger(row.count)||row.count<1||!Number.isSafeInteger(t.planned+row.count))throw Error('Несовместимый тип или количество');
 const qty=c.allocations.find(a=>String(a.projectId)===String(projectId)&&String(a.typeId)===String(typeId))?.quantity||0;
 const next={...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowTypes:o.windowTypes.map(w=>w===t?{...w,planned:w.planned+row.count}:w)}:o)};
 return updateProjectWindowAllocation(next,projectId,typeId,qty+row.count);
}

// A partial transfer selects a group explicitly. Moving the entire allocation
// without a group moves every variant. Only the inherited defaults follow the destination.
function windowTransferRows(database,projectId,typeId){
 const bindings=new Map();
 projectBaseMeasurementRows(database,projectId,bindings);
 const rows=new Map();
 for(const [key,row] of bindings){
  const [type,variant]=JSON.parse(key);
  if(type===String(typeId))rows.set(variant,row);
 }
 return rows;
}
// A type-only allocation has no reliable link to completed metres or issued pieces.
// Do not guess which windows the historical facts belong to. Payment alone is
// independent of execution and must not block an otherwise safe draft transfer.
function assertWindowTransferHistory(database,byId,from,to){
 const scope=new Set();
 for(const start of [from,to]){
  for(let id=start;id!=null&&!scope.has(id);){
   scope.add(id);
   const parent=byId.get(id)?.parent;
   id=parent==null?null:String(parent);
  }
 }
 const protectedPlan=Array.from(scope,id=>byId.get(id)).some(o=>o&&(
  ['Выполнено','Закрыто'].includes(o.status)||o.fullReviewV1||o.reviewStockLinksV1?.length||
  o.jointEstimateV1?.status==='confirmed'||o.jointEstimateV1?.postedAt||o.jointEstimateV1?.consumablesPostedAt));
 const historicalFact=(database.journal??[]).some(t=>t.done===true&&
  (scope.has(String(t.orderId))||scope.has(String(t.preparedOrderId)))&&
  (['accrual','stockOut','executionReversal','orderAdjustment'].includes(t.kind)||
   t.kind==='salaryPlan'&&t.stageId!=null&&t.stageId!==''||t.cutMovement));
 if(protectedPlan||historicalFact)
  throw Error('Перенос отменён: есть проведённый факт или подтверждённый раскрой. Нельзя определить исполненные окна по общему объёму. Создайте новый тип в принимающем подпроекте для дополнительного объёма.');
}
function transferProjectWindowAllocation(database,fromId,toId,typeId,quantity,variantId,openingIds){
 const from=String(fromId),to=String(toId),type=String(typeId);
 if(from===to||!Number.isSafeInteger(quantity)||quantity<1)throw Error('Некорректный перенос');
 const c=projectWindowCatalog(database,from),target=projectWindowCatalog(database,to);
 if(c.rootId!==target.rootId)throw Error('Разные каталоги проектов');
 const byId=new Map(database.orders.map(o=>[String(o.id),o]));
 if([from,to,c.rootId].some(id=>byId.get(id)?.archived))throw Error('Архивный проект');
 assertWindowTransferHistory(database,byId,from,to);
 if(openingIds!==undefined&&!Array.isArray(openingIds))throw Error('Проверьте список выбранных проёмов.');
 summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 const get=id=>c.allocations.find(a=>String(a.projectId)===id&&String(a.typeId)===type);
 const fromAllocation=get(from),toAllocation=get(to);
 const source=fromAllocation?.quantity??0,destination=toAllocation?.quantity??0;
 if(quantity>source||!Number.isSafeInteger(destination+quantity))throw Error('Недостаточно окон или превышение количества');
 const incoming=[],left=[];
 const variants=windowAllocationVariants(fromAllocation);
 const selected=variants.find(v=>v.id===variantId);
 if(variantId!=null&&(!selected||quantity>selected.quantity))throw Error('Недостаточно окон в варианте');
 if(variantId===undefined&&quantity<source&&variants.length)throw Error('Выберите основную комплектацию или вариант');
 if(variantId===null&&quantity>source-variants.reduce((n,v)=>n+v.quantity,0))throw Error('Недостаточно окон в основной комплектации');
 for(const v of variants){
  const n=variantId===undefined? v.quantity:v===selected?quantity:0;
  if(n)incoming.push({...v,quantity:n});
  if(n<v.quantity)left.push({...v,quantity:v.quantity-n});
 }
 const targetVariants=windowAllocationVariants(toAllocation),destinationGroups=new Map([[null,null]]);
 for(const v of incoming){
  const matching=x=>x.name===v.name&&JSON.stringify(windowVariantOverrides(x))===JSON.stringify(windowVariantOverrides(v));
  const existing=targetVariants.findIndex(x=>x.id===v.id);
  if(existing>=0&&matching(targetVariants[existing])){
   targetVariants[existing]={...v,quantity:v.quantity+targetVariants[existing].quantity};
   destinationGroups.set(v.id,v.id);
  }else{
   // The two halves may have been edited independently. Do not silently overwrite either.
   let id=v.id;
   for(let suffix=2;targetVariants.some(x=>x.id===id);suffix++)id=v.id+'~'+suffix;
   targetVariants.push({...v,id});
   destinationGroups.set(v.id,id);
  }
 }
 const withVariants=(allocation,projectId,quantity,values)=>withWindowVariants({...allocation,projectId,typeId:type,quantity},values);
 const next=c.allocations.filter(a=>String(a.typeId)!==type||![from,to].includes(String(a.projectId)));
 if(source>quantity)next.push(withVariants(fromAllocation,from,source-quantity,left));
 next.push(withVariants(toAllocation,to,destination+quantity,targetVariants));
 summarizeWindowTypes(database.orders,c.rootId,c.types,next);
 const candidate={...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowAllocations:next}:o)};
 const sourceOrder=byId.get(from),targetOrder=byId.get(to);
 if(!sourceOrder.openingKitV1&&!targetOrder.openingKitV1&&!openingIds?.length)return candidate;
 const oldRows=windowTransferRows(database,from,type),oldTarget=windowTransferRows(database,to,type);
 const newRows=windowTransferRows(candidate,from,type),newTarget=windowTransferRows(candidate,to,type);
 const movements=[];
 for(const [group,row] of oldRows){
  const remaining=newRows.get(group);
  if(row.count===(remaining?.count??0))continue;
  const targetGroup=destinationGroups.get(group);
  movements.push({row,remaining,target:newTarget.get(targetGroup),offset:oldTarget.get(targetGroup)?.count??0});
 }
 return (globalThis.OtOpeningKit||require('./opening-kit.js')).transfer(database,candidate,from,to,movements,openingIds);
}
// Copy a measured type as new planned volume, without copying posted operations.
function measuredWindowCopyDraft(type,id){
 const source=snapshotWindowType(type);
 if(!Array.isArray(source.geometry.parts)||!source.geometry.parts.length)throw Error('Исходный тип без замера');
 return {...source.geometry,id,name:'',count:1};
}
// Both the catalog editor and programmatic copy use the same validated geometry.
// The old scalar dimensions are a derived cache, never an input for a new type.
function normalizeMeasuredWindowCopy(row){
 const copy=structuredClone(row);
 if(copy.mode==='custom')copy.parts=(globalThis.OtCustomContour||require('./measure-custom-contour.js')).contour(copy.nodes);
 const m=globalThis.OtMeasurementModel||require('./measure-model.js');
 const geo=globalThis.OtMeasureGeometry||require('./measure-geometry.js');
 if(!m.specification(copy,geo.expand).length)throw Error('Добавьте хотя бы одну деталь откоса');
 return m.syncDimensions(copy);
}
function copyMeasuredWindowType(database,projectId,sourceId,change){
 const c=projectWindowCatalog(database,projectId);
 const source=c.types.find(t=>String(t.id)===String(sourceId));
 if(!source?.geometry?.parts?.length)throw Error('Исходный тип без замера');
 const geometry=JSON.parse(JSON.stringify(source.geometry));
 if(change.parts!==undefined){
  if(geometry.mode==='custom')throw Error('Изменяйте узлы контура в редакторе замеров');
  if(!Array.isArray(change.parts)||change.parts.length!==geometry.parts.length)throw Error('Некорректные детали');
  geometry.parts=geometry.parts.map((p,i)=>{
   const q=change.parts[i];
   if(!q||!Number.isFinite(q.length)||q.length<=0||!Number.isFinite(q.depth)||q.depth<=0)throw Error('Некорректные размеры');
   return {...p,length:q.length,depth:q.depth};
  });
 }
 return addMeasuredWindowType(database,projectId,normalizeMeasuredWindowCopy({...geometry,id:change.id,name:change.name,count:change.count}));
}
if(typeof module!=='undefined')module.exports={projectWindowFinishPlan,projectBaseMeasurementRows,summarizeWindowTypes,setWindowAllocation,snapshotWindowType,isCatalogWindowType,projectWindowCatalog,projectMeasurementRows,updateProjectWindowAllocation,addProjectWindowType,addMeasuredWindowType,measuredWindowMatches,mergeMeasuredWindowType,transferProjectWindowAllocation,copyMeasuredWindowType,normalizeMeasuredWindowCopy,inheritedWindowCutPlanning,updateProjectWindowVariant,hasWindowVariants,validateWindowVariants,measuredWindowCopyDraft,projectWindowDefaults,updateProjectWindowDefaults,hasInheritedWindowConfiguration,projectWindowSpecification,windowAllocationVariants};
