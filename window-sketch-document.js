/* OTKOS31 UX-04: read-only SVG measurement document. No order writes. */
(function(root){
'use strict';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function group(windows){
 if(!Array.isArray(windows))throw Error('Ожидается список окон');
 const out=new Map();
 for(const w of windows){
  const width=Number(w.width),height=Number(w.height),depth=Number(w.depth),quantity=Number(w.quantity??1);
  if(![width,height,depth,quantity].every(Number.isFinite)||![width,height,depth].every(n=>n>0)||!Number.isSafeInteger(quantity)||quantity<1)throw Error('Некорректный размер или количество');
  const key=JSON.stringify([height,width,depth]),prev=out.get(key);
  if(prev)prev.quantity+=quantity;else out.set(key,{height,width,depth,quantity});
 }
 return [...out.values()];
}
function render(windows,title='Эскиз замера'){
 const types=group(windows),total=types.reduce((n,w)=>n+w.quantity,0),top=210+types.length*38;
 const height=top+Math.ceil(types.length/4)*290+45;
 let body='<rect width="100%" height="100%" fill="white"/><g font-family="Arial,sans-serif" fill="#111">';
 body+='<text x="35" y="58" font-size="35" font-weight="bold">'+esc(title)+' — '+total+' окна</text>';
 body+='<text x="35" y="102" font-size="23" font-weight="bold">Типоразмеры окон</text>';
 body+='<rect x="35" y="117" width="1320" height="42" fill="#dceaf5"/>';
 body+='<text x="50" y="146" font-size="19">№</text><text x="155" y="146" font-size="19">Высота, мм</text><text x="420" y="146" font-size="19">Ширина, мм</text><text x="700" y="146" font-size="19">Глубина, мм</text><text x="1040" y="146" font-size="19">Кол-во</text>';
 types.forEach((w,i)=>{const y=192+i*38;body+='<text x="50" y="'+y+'">'+(i+1)+'</text><text x="155" y="'+y+'">'+w.height+'</text><text x="420" y="'+y+'">'+w.width+'</text><text x="700" y="'+y+'">'+w.depth+'</text><text x="1040" y="'+y+'">'+w.quantity+'</text>';});
 types.forEach((w,i)=>{
  const x=75+i%4*330,y=top+Math.floor(i/4)*290;
  body+='<rect x="'+x+'" y="'+(y-33)+'" width="275" height="30" rx="8" fill="#dceaf5"/><text x="'+(x+10)+'" y="'+(y-12)+'" font-size="18" font-weight="bold">Тип '+(i+1)+' — '+w.quantity+' шт.</text>';
  const a=x+18,b=y+15;
  body+='<rect x="'+a+'" y="'+b+'" width="238" height="180" fill="#f3f3f3" stroke="#111" stroke-width="2"/><rect x="'+(a+20)+'" y="'+(b+20)+'" width="198" height="140" fill="#d5ecfa" stroke="#111"/>';
  body+='<path d="M'+a+' '+b+'l20 20 M'+(a+238)+' '+b+'l-20 20 M'+a+' '+(b+180)+'l20 -20 M'+(a+238)+' '+(b+180)+'l-20 -20 M'+(a+119)+' '+(b+20)+'v140" fill="none" stroke="#111" stroke-width="2"/>';
  body+='<text x="'+(a+119)+'" y="'+(b-5)+'" text-anchor="middle" font-size="17">'+w.width+' мм</text><text x="'+(a-7)+'" y="'+(b+95)+'" text-anchor="middle" transform="rotate(-90 '+(a-7)+' '+(b+95)+')" font-size="17">'+w.height+' мм</text>';
  body+='<text x="'+a+'" y="'+(b+225)+'" font-size="18">Г = '+w.depth+' мм</text>';
 });
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="'+height+'" viewBox="0 0 1400 '+height+'" role="img" aria-label="'+esc(title)+'">'+body+'</g></svg>';
}
const api={groupWindowTypes:group,renderWindowSketchSvg:render};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.OtWindowSketchDocument=api;
})(globalThis);
