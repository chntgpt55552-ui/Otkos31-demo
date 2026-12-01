// Deterministic multi-strategy rectangular packing. Not a proof of global optimality.
export function cut(parts,W,H){
 if(!Number.isFinite(W)||!Number.isFinite(H)||W<=0||H<=0||!Array.isArray(parts)||parts.length>10000)throw Error("Invalid input");
 const ids=new Set();
 for(const p of parts){if(!p||typeof p.id!=="string"||ids.has(p.id)||![p.w,p.h].every(x=>Number.isFinite(x)&&x>0))throw Error("Invalid part");ids.add(p.id);if(!(p.w<=W&&p.h<=H)&&!(p.rotate!==false&&p.h<=W&&p.w<=H))throw Error("Part exceeds sheet: "+p.id);}
 function pack(sort,policy){
 const sheets=[];
 for(const p of [...parts].sort(sort)){
 let best=null;
 for(let i=0;i<=sheets.length;i++){
 const free=i===sheets.length?[{x:0,y:0,w:W,h:H}]:sheets[i].free;
 for(let j=0;j<free.length;j++){const f=free[j];for(const [w,h] of p.rotate===false?[[p.w,p.h]]:[[p.w,p.h],[p.h,p.w]]){
 if(w>f.w||h>f.h)continue;
 const score=[i===sheets.length?1:0,policy===0?f.w*f.h-w*h:Math.min(f.w-w,f.h-h),Math.max(f.w-w,f.h-h),i,j];
 if(!best||score.some((v,k)=>v<best.score[k]&&score.slice(0,k).every((x,l)=>x===best.score[l])))best={i,j,f,w,h,score};
 }}}
 const {i,j,f,w,h}=best;if(i===sheets.length)sheets.push({parts:[],free:[f]});
 const s=sheets[i];s.parts.push({id:p.id,x:f.x,y:f.y,w,h});s.free.splice(j,1);
 const split=policy===0?f.w-w>f.h-h:f.w-w<=f.h-h;
 const rest=split?[{x:f.x+w,y:f.y,w:f.w-w,h:f.h},{x:f.x,y:f.y+h,w,h:f.h-h}]:[{x:f.x+w,y:f.y,w:f.w-w,h},{x:f.x,y:f.y+h,w:f.w,h:f.h-h}];
 s.free.push(...rest.filter(a=>a.w>0&&a.h>0));
 }return sheets;
 }
 const sorts=[(a,b)=>b.w*b.h-a.w*a.h,(a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h),(a,b)=>Math.min(b.w,b.h)-Math.min(a.w,a.h),(a,b)=>b.w-a.w,(a,b)=>b.h-a.h];
 const rem=s=>Math.max(0,...(s.at(-1)?.free||[]).map(f=>f.w*f.h));
 const candidates=sorts.flatMap(s=>[pack(s,0),pack(s,1)]);
 candidates.sort((a,b)=>a.length-b.length||rem(b)-rem(a));
 const result=candidates[0];validateCut(parts,result,W,H);return result;
}
export function validateCut(parts,sheets,W,H){
 const expected=new Map(parts.map(p=>[p.id,p])),seen=new Set();
 for(const s of sheets)for(let i=0;i<s.parts.length;i++){const a=s.parts[i],p=expected.get(a.id);
 if(!p||seen.has(a.id)||![a.x,a.y,a.w,a.h].every(Number.isFinite)||a.x<0||a.y<0||a.x+a.w>W||a.y+a.h>H||!((a.w===p.w&&a.h===p.h)||(p.rotate!==false&&a.w===p.h&&a.h===p.w)))throw Error("Invalid placement");
 seen.add(a.id);for(const b of s.parts.slice(0,i))if(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)throw Error("Overlap");
 }if(seen.size!==parts.length)throw Error("Missing parts");return true;
}
