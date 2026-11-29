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
 for(const a of allocations){
  const project=String(a.projectId),type=String(a.typeId),key=JSON.stringify([project,type]);
  if(!belongs(project)||!result.has(type)||seen.has(key)||!Number.isSafeInteger(a.quantity)||a.quantity<0)throw Error('Некорректное распределение');
  seen.add(key);
  const r=result.get(type);r.allocated+=a.quantity;
  if(!Number.isSafeInteger(r.allocated))throw Error('Превышение количества');
 }
 for(const r of result.values()){
  if(r.planned!==null){r.remaining=r.planned-r.allocated;if(r.remaining<0)throw Error('Превышен план типа');}
 }
 return [...result.values()];
}
if(typeof module!=='undefined')module.exports={summarizeWindowTypes};
