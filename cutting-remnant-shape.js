(function(root){
'use strict';
const sameEdge=(a,b)=>Math.abs(a-b)<=8*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
function overlaps(a0,a1,b0,b1){
 const start=Math.max(a0,b0),end=Math.min(a1,b1);
 return end>start&&!sameEdge(start,end);
}
function components(rects){
 const a=rects.map(r=>({...r}));for(const r of a)if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0)throw Error('Некорректный участок');
 const overlapX=(a,b)=>overlaps(a.x,a.x+a.w,b.x,b.x+b.w);
 const overlapY=(a,b)=>overlaps(a.y,a.y+a.h,b.y,b.y+b.h);
 const touch=(a,b)=>((sameEdge(a.x+a.w,b.x)||sameEdge(b.x+b.w,a.x))&&overlapY(a,b))||
  ((sameEdge(a.y+a.h,b.y)||sameEdge(b.y+b.h,a.y))&&overlapX(a,b));
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(overlapX(a[i],a[j])&&overlapY(a[i],a[j]))throw Error('Перекрытие участков');
 const seen=new Set(),out=[];for(let i=0;i<a.length;i++){if(seen.has(i))continue;const queue=[i];seen.add(i);for(let k=0;k<queue.length;k++)for(let j=0;j<a.length;j++)if(!seen.has(j)&&touch(a[queue[k]],a[j])){seen.add(j);queue.push(j)}const cells=queue.map(j=>a[j]),x=Math.min(...cells.map(r=>r.x)),y=Math.min(...cells.map(r=>r.y));out.push({x,y,width:Math.max(...cells.map(r=>r.x+r.w))-x,height:Math.max(...cells.map(r=>r.y+r.h))-y,area:cells.reduce((n,r)=>n+r.w*r.h,0),cells:cells.map(r=>({...r,x:r.x-x,y:r.y-y}))})}return out;
}
function fits(cells,r){if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0)return false;return Math.abs(cells.reduce((n,c)=>n+Math.max(0,Math.min(c.x+c.w,r.x+r.w)-Math.max(c.x,r.x))*Math.max(0,Math.min(c.y+c.h,r.y+r.h)-Math.max(c.y,r.y)),0)-r.w*r.h)<1e-7}
function intersectSpans(a,b){
 const shared=[];
 let i=0,j=0;
 while(i<a.length&&j<b.length){
  const start=Math.max(a[i][0],b[j][0]),end=Math.min(a[i][1],b[j][1]);
  if(end>start)shared.push([start,end]);
  if(a[i][1]<b[j][1])i++;
  else j++;
 }
 return shared;
}
function largestRectangle(cells,{minLength=300,minDepth=100}={}){
 const edges=cells.flatMap(c=>[c.y,c.y+c.h]).sort((a,b)=>a-b)
  .filter((edge,i,all)=>i===0||!sameEdge(edge,all[i-1]));
 const atMost=(a,b)=>a<=b||sameEdge(a,b);
 // Each horizontal band contains the merged spans of material at that height.
 const bands=edges.slice(0,-1).map((top,i)=>{
  const spans=cells.filter(c=>atMost(c.y,top)&&atMost(edges[i+1],c.y+c.h))
   .map(c=>[c.x,c.x+c.w]).sort((a,b)=>a[0]-b[0]);
  const merged=[];
  for(const span of spans){
   const last=merged.at(-1);
   if(last&&atMost(span[0],last[1]))last[1]=Math.max(last[1],span[1]);
   else merged.push(span);
  }
  return merged;
 });
 let best=null;
 for(let top=0;top<bands.length;top++){
  let spans=bands[top];
  for(let bottom=top;bottom<bands.length&&spans.length;bottom++){
   if(bottom>top)spans=intersectSpans(spans,bands[bottom]);
   const h=edges[bottom+1]-edges[top];
   if(!atMost(minDepth,h))continue;
   for(const [x,end] of spans){
    const w=end-x,area=w*h;
    if(atMost(minLength,w)&&(!best||area>best.area))best={x,y:edges[top],w,h,area};
   }
  }
 }
 return best;
}
const api={components,fits,largestRectangle};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OtRemnantShape=api;
})(globalThis);
