(function(root){
'use strict';
function expand(parts){
 const items=[];
 for(const {copyNos,openingNos,...p} of parts){
  if(![p.length,p.depth].every(n=>Number.isFinite(n)&&n>0)||!Number.isInteger(p.count)||p.count<1||p.count>1000)throw Error('Размер или количество детали');
  if(copyNos!==undefined&&(!Array.isArray(copyNos)||copyNos.length!==p.count||new Set(copyNos).size!==p.count||
    Array.from(copyNos).some(n=>!Number.isInteger(n)||n<1||n>1000)))throw Error('Некорректные номера экземпляров детали');
  if(openingNos!==undefined){
   if(!Array.isArray(openingNos)||openingNos.length!==p.count)throw Error('Некорректные номера проёмов детали');
   const linked=openingNos.filter(n=>n!=null);
   if(linked.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(linked).size!==linked.length)
    throw Error('Некорректные номера проёмов детали');
  }
  for(let i=0;i<p.count;i++)items.push({...p,copy:copyNos?.[i]??i+1,
   ...(openingNos?.[i]!=null?{openingNo:openingNos[i]}:{}),
   material:p.material||'white',fixed:['arch','halfarch'].includes(p.geometry)||p.fixed===true});
 }
 return items;
}
function run(expanded,{width=3000,height=1500,remnants=[]}={},strategy,preferRotated,index,seen){
 if(![width,height].every(n=>Number.isFinite(n)&&n>0))throw Error('Размер листа');
 const items=expanded.slice(),unplaced=[],sheets=remnants.filter(r=>r.status==='available'&&r.width>0&&r.height>0).map(r=>({material:r.material,width:r.width,height:r.height,remnantKey:r.key,remnantNumber:r.number,free:(r.cells||[{x:0,y:0,w:r.width,h:r.height}]).map(c=>({...c})),parts:[]}));
 const scores=[p=>p.length*p.depth,p=>Math.max(p.length,p.depth),p=>p.length,p=>p.depth,p=>Math.min(p.length,p.depth),p=>2*(p.length+p.depth)];items.sort((a,b)=>scores[strategy](b)-scores[strategy](a)||b.length*b.depth-a.length*a.depth);
 // A failed placement remains impossible for the same orientations and
 // the exact same free cells. A successful cut always replaces s.free.
 const misses=new WeakMap();
 // Several strategies often sort repeated window types identically.
 const order=items.map(p=>index.get(p)).join(',');
 if(seen.has(order))return null;
 seen.add(order);
 for(const p of items){
 const options=[{w:p.length,h:p.depth,rotated:false},...(!p.fixed&&p.length!==p.depth?[{w:p.depth,h:p.length,rotated:true}]:[])];
 if(preferRotated)options.reverse();
 if(!options.some(o=>o.w<=width&&o.h<=height||sheets.some(s=>s.material===p.material&&o.w<=s.width&&o.h<=s.height))){unplaced.push(p);continue}
 const key=p.length+'/'+p.depth+'/'+p.fixed;
 function best(){let result=null;for(const s of sheets){
  if(s.material!==p.material||misses.get(s.free)===key)continue;
  let fits=false;
  for(const o of options){const xs=[...new Set(s.free.flatMap(c=>[c.x,c.x+c.w-o.w]))],ys=[...new Set(s.free.flatMap(c=>[c.y,c.y+c.h-o.h]))];for(const x of xs)for(const y of ys){if(x<0||y<0||x+o.w>s.width||y+o.h>s.height)continue;const area=s.free.reduce((n,c)=>n+Math.max(0,Math.min(c.x+c.w,x+o.w)-Math.max(c.x,x))*Math.max(0,Math.min(c.y+c.h,y+o.h)-Math.max(c.y,y)),0);if(Math.abs(area-o.w*o.h)>1e-7)continue;fits=true;const score=s.free.reduce((n,c)=>n+c.w*c.h,0)-area;if(!result||Boolean(s.remnantKey)>Boolean(result.s.remnantKey)||Boolean(s.remnantKey)===Boolean(result.s.remnantKey)&&score<result.score)result={s,r:{x,y},o,score}}}
  if(!fits)misses.set(s.free,key);
 }return result}
 let b=best();if(!b&&!options.some(o=>o.w<=width&&o.h<=height)){unplaced.push(p);continue}if(!b){sheets.push({material:p.material,width,height,free:[{x:0,y:0,w:width,h:height}],parts:[]});b=best()}
 const {s,r,o}=b;s.parts.push({...p,...o,x:r.x,y:r.y});s.free=s.free.flatMap(c=>{const x1=Math.max(c.x,r.x),y1=Math.max(c.y,r.y),x2=Math.min(c.x+c.w,r.x+o.w),y2=Math.min(c.y+c.h,r.y+o.h);if(x2<=x1||y2<=y1)return [c];return [{x:c.x,y:c.y,w:c.w,h:y1-c.y},{x:c.x,y:y2,w:c.w,h:c.y+c.h-y2},{x:c.x,y:y1,w:x1-c.x,h:y2-y1},{x:x2,y:y1,w:c.x+c.w-x2,h:y2-y1}].filter(c=>c.w>0&&c.h>0)});
 }
 return {sheets:sheets.filter(s=>s.parts.length),unplaced};
}
function rank(result,shape){
 const usedArea=s=>s.parts.reduce((total,p)=>total+p.w*p.h,0);
 const reused=result.sheets.filter(s=>s.remnantKey);
 const stock=result.sheets.filter(s=>!s.remnantKey).map(sheet=>({
  sheet,used:usedArea(sheet),rectangleArea:shape.largestRectangle(sheet.free)?.area??0,
 }));
 stock.sort((a,b)=>b.used-a.used);
 // For equal rectangles, leave the least used sheet at the end.
 let lastIndex=-1,largestArea=0;
 for(const [i,entry] of stock.entries()){
  if(entry.rectangleArea>=largestArea){lastIndex=i;largestArea=entry.rectangleArea;}
 }
 const last=lastIndex<0?[]:stock.splice(lastIndex,1);
 const sheets=[...reused,...stock.map(s=>s.sheet),...last.map(s=>s.sheet)];
 const fragments=sheets.reduce((total,s)=>total+shape.components(s.free).length,0);
 return {sheets,score:[result.unplaced.length,stock.length+last.length,
  -reused.reduce((total,s)=>total+usedArea(s),0),-largestArea,
  ...stock.map(s=>-s.used),fragments]};
}
function nativePack(parts,options={}){
 const shape=root.OtRemnantShape||(typeof require==='function'?require('./cutting-remnant-shape.js'):null);
 let best=null,bestScore=null;
 const better=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]<b[i]}return false};
 const canRotate=parts.some(p=>p.length!==p.depth&&p.fixed!==true&&!['arch','halfarch'].includes(p.geometry));
 const index=new Map(parts.map((part,i)=>[part,i]));
 for(const preferRotated of canRotate?[false,true]:[false]){
  const seen=new Set();
  for(let strategy=0;strategy<6;strategy++){
   const result=run(parts,options,strategy,preferRotated,index,seen);
   if(!result)continue;
   const {sheets,score}=rank(result,shape);
   if(!bestScore||better(score,bestScore)){
    best={...result,sheets,strategy};
    bestScore=score;
   }
  }
 }
 return best;
}
// Only replace a layout when it saves a whole sheet. Keep both existing
// tie-breakers, all remnant decisions and the submitted order unchanged.
function canSave(parts,count,width,height){
 return count>1&&parts.length<=10000&&
  parts.reduce((total,p)=>total+p.w*p.h,0)<=(count-1)*width*height+1e-7;
}
function validLayout(parts,sheets,width,height){
 const shape=root.OtRemnantShape||(typeof require==='function'&&require('./cutting-remnant-shape.js'));
 const todo=new Map(parts.map(p=>[p.id,p]));
 if(todo.size!==parts.length)return false;
 for(const sheet of sheets){
  const cells=[...sheet.parts,...sheet.free];
  if(!sheet.parts.length||cells.some(p=>p.x<0||p.y<0||p.x+p.w>width+1e-8||p.y+p.h>height+1e-8))return false;
  if(Math.abs(cells.reduce((sum,c)=>sum+c.w*c.h,0)-width*height)>1e-6)return false;
  shape.components(cells); // Detect overlapping cells, including remainders.
  for(const p of sheet.parts){
   const item=todo.get(p.id);
   if(!item||!(p.w===item.w&&p.h===item.h||item.rotate&&p.h===item.w&&p.w===item.h))return false;
   todo.delete(p.id);
  }
 }
 return !todo.size;
}
function improvePlan(plan,items,width,height){
 if(!canSave(items,plan.sheets.length,width,height))return plan;
 try{
  const result=nativePack(items.map(p=>({id:p.id,length:p.w,depth:p.h,material:'white',fixed:!p.rotate})),{width,height});
  if(result.unplaced.length||result.sheets.length>=plan.sheets.length||!validLayout(items,result.sheets,width,height))return plan;
  const sheets=result.sheets.map(s=>({free:s.free,parts:s.parts.map(({id,x,y,w,h})=>({id,x,y,w,h}))}));
  const largest=sheets.at(-1).free.reduce((max,r)=>Math.max(max,r.w*r.h),0);
  return {sheets,modes:{...plan.modes,mixed:{sheets:sheets.length,largest:Math.round(largest)}}};
 }catch{return plan;} // The original, validated calculation is still available.
}
function pack(parts,options={}){
 const expanded=expand(parts);
 const original=nativePack(expanded,options);
 const {width=3000,height=1500,remnants=[]}=options;
 if(remnants.length||original.unplaced.length||original.sheets.length<2||
    expanded.some(p=>p.material!==expanded[0].material))return original;
 const items=expanded.map((p,i)=>({id:String(i),w:p.length,h:p.depth,rotate:!p.fixed}));
 if(!canSave(items,original.sheets.length,width,height))return original;
 try{
  const shared=root.OtOrderShared||(typeof require==='function'&&require('./chat-lab/cut.mjs'));
  const {sheets}=shared.compareCuts(items,width,height);
  if(sheets.length>=original.sheets.length||!validLayout(items,sheets,width,height))return original;
  return {strategy:'plan',unplaced:[],sheets:sheets.map(sheet=>({
   material:expanded[0].material,width,height,free:sheet.free,
   parts:sheet.parts.map(({id,x,y,w,h})=>{
    const item=expanded[Number(id)];
    return {...item,x,y,w,h,rotated:w!==item.length};
   })
  }))};
 }catch{return original;}
}

const api={pack,improvePlan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OtCutting=api;
})(globalThis);
