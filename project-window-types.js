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
  if(a.variantsV1!==undefined){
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
function windowVariantOverrides(variant){
 // Use the same validation, including explicit false and zero, as all measured rows.
 if(!globalThis.OtOrderPlanning&&typeof module!=='undefined'&&module.exports)require('./order-planning.js');
 const planning=globalThis.OtOrderPlanning.windowCutPlanning(variant.cutPlanningV1);
 return planning?{cutPlanningV1:planning}:{};
}
function hasWindowVariants(database){
 return database.orders.some(o=>Array.isArray(o.windowAllocations)&&o.windowAllocations.some(a=>a&&Object.hasOwn(a,'variantsV1')));
}
function validateWindowVariants(database){
 for(const owner of database.orders){
  if(!Array.isArray(owner.windowAllocations)||!owner.windowAllocations.some(a=>a&&Object.hasOwn(a,'variantsV1')))continue;
  const c=projectWindowCatalog(database,owner.id);
  summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
  for(const a of c.allocations.filter(a=>a.variantsV1!==undefined)){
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

// Resolve existing cutting allowances per measured row, preserving explicit zero and false.
function inheritedWindowCutPlanning(database,projectId,geometry){
 const map=new Map(database.orders.map(o=>[String(o.id),o])),seen=new Set();
 let o=map.get(String(projectId)), inherited={};
 while(o){
  const id=String(o.id);if(seen.has(id))throw Error('Цикл проектов');seen.add(id);
  const a=o.cuttingSettings?.allowance;
  if(a&&['length','depth'].every(k=>Number.isSafeInteger(a[k])&&a[k]>=0)){
   inherited={length:a.length,depth:a.depth};break;
  }
  o=o.parent==null?null:map.get(String(o.parent));
 }
 const own=geometry.cutPlanningV1??{};
 const effective={...inherited,...own};
 return Object.keys(effective).length?{...geometry,cutPlanningV1:effective}:geometry;
}

function projectMeasurementRows(database,projectId){
 const id=String(projectId);
 const catalog=projectWindowCatalog(database,id);
 summarizeWindowTypes(database.orders,catalog.rootId,catalog.types,catalog.allocations);
 const project=database.orders.find(o=>String(o.id)===id);
 const rows=(project.windowTypes||[]).filter(t=>!isCatalogWindowType(t));
 const types=new Map(catalog.types.map(t=>[String(t.id),t]));
 const occupied=new Set([...rows,...catalog.types].map(t=>String(t.id)));
 for(const allocation of catalog.allocations){
  if(String(allocation.projectId)!==id||!allocation.quantity)continue;
  const type=types.get(String(allocation.typeId));
  if(!Array.isArray(type.geometry?.parts)||!type.geometry.parts.length)throw Error('Сохраните размеры типа «'+type.name+'» в каталоге проекта');
  const geometry=inheritedWindowCutPlanning(database,id,type.geometry),variants=allocation.variantsV1??[];
  const base=allocation.quantity-variants.reduce((sum,v)=>sum+v.quantity,0);
  if(base)rows.push({...geometry,id:type.id,name:type.name,count:base});
  for(const v of variants){
   const {cutPlanningV1}=windowVariantOverrides(v);
   const effective=cutPlanningV1?{cutPlanningV1:{...geometry.cutPlanningV1,...cutPlanningV1}}:{};
   let rowId=JSON.stringify(['window-variant',String(type.id),v.id]);
   while(occupied.has(rowId))rowId+=':';
   occupied.add(rowId);
   rows.push({...geometry,...effective,id:rowId,name:type.name+' · '+v.name,count:v.quantity});
  }
 }
 return rows;
}

function updateProjectWindowVariant(database,projectId,typeId,change){
 const id=String(projectId),type=String(typeId),c=projectWindowCatalog(database,id);
 if(database.orders.some(o=>[id,c.rootId].includes(String(o.id))&&o.archived))throw Error('Архивный проект');
 summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 const a=c.allocations.find(a=>String(a.projectId)===id&&String(a.typeId)===type);
 if(!a?.quantity)throw Error('Сначала распределите окна');
 if(typeof change?.id!=='string'||!change.id.trim()||!Number.isSafeInteger(change.quantity)||change.quantity<0)
  throw Error('Некорректный вариант комплектации');
 const variants=(a.variantsV1??[]).slice(),i=variants.findIndex(v=>v.id===change.id);
 if(change.quantity===0){
  if(i<0)return database;
  variants.splice(i,1);
 }else{
  const variant={id:change.id,name:typeof change.name==='string'?change.name.trim():'',quantity:change.quantity,...windowVariantOverrides(change)};
  if(i>=0&&JSON.stringify(variants[i])===JSON.stringify(variant))return database;
  if(i<0)variants.push(variant);else variants[i]=variant;
 }
 const {variantsV1,...allocation}=a;
 const next=c.allocations.map(item=>item===a?{...allocation,...(variants.length?{variantsV1:variants}:{})}:item);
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
function transferProjectWindowAllocation(database,fromId,toId,typeId,quantity,variantId){
 const from=String(fromId),to=String(toId),type=String(typeId);
 if(from===to||!Number.isSafeInteger(quantity)||quantity<1)throw Error('Некорректный перенос');
 const c=projectWindowCatalog(database,from),target=projectWindowCatalog(database,to);
 if(c.rootId!==target.rootId)throw Error('Разные каталоги проектов');
 const byId=new Map(database.orders.map(o=>[String(o.id),o]));
 if([from,to,c.rootId].some(id=>byId.get(id)?.archived))throw Error('Архивный проект');
 summarizeWindowTypes(database.orders,c.rootId,c.types,c.allocations);
 const get=id=>c.allocations.find(a=>String(a.projectId)===id&&String(a.typeId)===type);
 const fromAllocation=get(from),toAllocation=get(to);
 const source=fromAllocation?.quantity??0,destination=toAllocation?.quantity??0;
 if(quantity>source||!Number.isSafeInteger(destination+quantity))throw Error('Недостаточно окон или превышение количества');
 const incoming=[],left=[];
 const variants=fromAllocation.variantsV1??[];
 const selected=variants.find(v=>v.id===variantId);
 if(variantId!=null&&(!selected||quantity>selected.quantity))throw Error('Недостаточно окон в варианте');
 if(variantId===undefined&&quantity<source&&variants.length)throw Error('Выберите основную комплектацию или вариант');
 if(variantId===null&&quantity>source-variants.reduce((n,v)=>n+v.quantity,0))throw Error('Недостаточно окон в основной комплектации');
 for(const v of variants){
  const n=variantId===undefined? v.quantity:v===selected?quantity:0;
  if(n)incoming.push({...v,quantity:n});
  if(n<v.quantity)left.push({...v,quantity:v.quantity-n});
 }
 const targetVariants=(toAllocation?.variantsV1??[]).slice();
 for(const v of incoming){
  const matching=x=>x.name===v.name&&JSON.stringify(windowVariantOverrides(x))===JSON.stringify(windowVariantOverrides(v));
  const existing=targetVariants.findIndex(x=>x.id===v.id);
  if(existing>=0&&matching(targetVariants[existing])){
   targetVariants[existing]={...v,quantity:v.quantity+targetVariants[existing].quantity};
  }else{
   // The two halves may have been edited independently. Do not silently overwrite either.
   let id=v.id;
   for(let suffix=2;targetVariants.some(x=>x.id===id);suffix++)id=v.id+'~'+suffix;
   targetVariants.push({...v,id});
  }
 }
 const withVariants=(projectId,quantity,values)=>({projectId,typeId:type,quantity,...(values.length?{variantsV1:values}:{})});
 const next=c.allocations.filter(a=>String(a.typeId)!==type||![from,to].includes(String(a.projectId)));
 if(source>quantity)next.push(withVariants(from,source-quantity,left));
 next.push(withVariants(to,destination+quantity,targetVariants));
 summarizeWindowTypes(database.orders,c.rootId,c.types,next);
 return {...database,orders:database.orders.map(o=>String(o.id)===c.rootId?{...o,windowAllocations:next}:o)};
}
// Copy a measured type as new planned volume, without copying posted operations.
function measuredWindowCopyDraft(type,id){
 const source=snapshotWindowType(type);
 if(!Array.isArray(source.geometry.parts)||!source.geometry.parts.length)throw Error('Исходный тип без замера');
 return {...source.geometry,id,name:'',count:1};
}
function copyMeasuredWindowType(database,projectId,sourceId,change){
 const c=projectWindowCatalog(database,projectId);
 const source=c.types.find(t=>String(t.id)===String(sourceId));
 if(!source?.geometry?.parts?.length)throw Error('Исходный тип без замера');
 const geometry=JSON.parse(JSON.stringify(source.geometry));
 if(change.parts!==undefined){
  if(!Array.isArray(change.parts)||change.parts.length!==geometry.parts.length)throw Error('Некорректные детали');
  geometry.parts=geometry.parts.map((p,i)=>{
   const q=change.parts[i];
   if(!q||!Number.isFinite(q.length)||q.length<=0||!Number.isFinite(q.depth)||q.depth<=0)throw Error('Некорректные размеры');
   return {...p,length:q.length,depth:q.depth};
  });
 }
 return addMeasuredWindowType(database,projectId,{...geometry,id:change.id,name:change.name,count:change.count});
}
if(typeof module!=='undefined')module.exports={summarizeWindowTypes,setWindowAllocation,snapshotWindowType,isCatalogWindowType,projectWindowCatalog,projectMeasurementRows,updateProjectWindowAllocation,addProjectWindowType,addMeasuredWindowType,measuredWindowMatches,mergeMeasuredWindowType,transferProjectWindowAllocation,copyMeasuredWindowType,inheritedWindowCutPlanning,updateProjectWindowVariant,hasWindowVariants,validateWindowVariants,measuredWindowCopyDraft};
