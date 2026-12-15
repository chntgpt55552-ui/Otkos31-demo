/* UX-04 document bridge: read-only export from existing measured geometry. */
(function(root){
'use strict';
const renderer=root.OtWindowSketchDocument;
if(!renderer||!root.OtKitUI||!root.OtCalcPacket)return;
const positive=n=>Number.isFinite(n)&&n>0;
function rectangle(w){
 if(w.mode==='custom'||w.geometry&&w.geometry!=='rectangle')
  return {reason:w.geometry==='arch'?'арка':'сложный контур'};
 const parts=Array.isArray(w.parts)?w.parts.filter(p=>p?.enabled!==false):[];
 if(!parts.length||parts.some(p=>!positive(p?.depth)))return {reason:'не задана глубина стороны'};
 const depth=parts[0].depth;
 for(const p of parts){
  if(p.geometry&&p.geometry!=='straight'||p.rise)return {reason:'криволинейная сторона'};
  if(p.depth!==depth)return {reason:'разные глубины сторон'};
  if(p.pieces!=null&&(!Array.isArray(p.pieces)||p.pieces.some(s=>!s||(s.depth??depth)!==depth)))
   return {reason:'проверьте глубины составных деталей'};
 }
 const side=s=>parts.find(p=>p.side===s)?.length;
 const width=Number(w.width||side('Верхняя')),height=Number(w.height||side('Левая')||side('Правая'));
 if(!positive(width)||!positive(height))return {reason:'не заданы ширина или высота'};
 for(const p of parts){
  const expected=['Левая','Правая'].includes(p.side)?height:['Верхняя','Нижняя'].includes(p.side)?width:null;
  if(expected!==null&&p.length!=null&&Number(p.length)!==expected)return {reason:'размеры сторон не совпадают'};
 }
 return {row:{width,height,depth,quantity:w.count??1}};
}
// The public adapter projects supported rows for callers. Both download paths
// must instead check coverage by physical quantity BEFORE creating a Blob.
function inspect(spec,groups){
 const rows=[],issues=[];
 let total=0,supported=0;
 for(const [index,w] of (spec?.rows||[]).entries()){
  const items=groups?.[index]?.items;
  const numbers=items?.slice(0,5).map(item=>item.no).filter(Number.isSafeInteger);
  const where='Строка '+(index+1)+(numbers?.length?' (№ '+numbers.join(', ')+(items.length>5?'…':'')+')':'');
  if(w?.measurementKind==='parts'){issues.push(where+' — отдельные детали без геометрии окна');continue;}
  const n=Number(w?.count??1);
  if(!w||!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(total+n))
   throw Error('SVG не создан. '+where+' — проверьте количество окон.');
  total+=n;
  const {row,reason}=rectangle(w);
  if(reason||items&&items.length!==n){
   issues.push(where+' — '+(reason||'количество проёмов не совпадает с замером'));
   continue;
  }
  supported+=n;rows.push(row);
 }
 return {rows,issues,total,supported};
}
function rowsFromSpec(spec){return inspect(spec).rows;}
function download(spec,name,groups){
 const {rows,issues,total,supported}=inspect(spec,groups);
 if(issues.length){
  const extra=issues.length>6?'\nДругих строк с ошибками: '+(issues.length-6):'';
  throw Error('SVG не создан. Поддержано проёмов: '+supported+' из '+total+'.\n'+issues.slice(0,6).join('\n')+extra);
 }
 if(!rows.length)throw Error('Нет сохранённых замеров окон для SVG.');
 const svg=renderer.renderWindowSketchSvg(rows,'Эскиз замера');
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name+'.svg';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const originalBoard=root.OtKitUI.board;
root.OtKitUI.board=function(args){
 const dialog=originalBoard(args);
 const button=document.createElement('button');button.type='button';button.textContent='Эскиз замеров · SVG';
 button.setAttribute('data-window-sketch-export','');button.className='ok-link';
 button.title='Экспорт сохранённых прямоугольных замеров; изменения черновика сначала сохраните';
 button.onclick=()=>{
  try{
   const draft=root.OtOpeningKit.getDraft(args.db,args.order.id);
   const groups=draft.groups.filter(g=>g.row); // Standalone sills are not windows.
   download({rows:groups.map(g=>g.row)},'Эскиз замеров',groups);
  }catch(e){alert(e.message)}
 };
 // The gallery replaces <main> on every render; keep export outside that transient subtree.
 dialog.querySelector('header')?.append(button);
 return dialog;
};
const originalMount=root.OtCalcPacket.mount;
root.OtCalcPacket.mount=function(parent,order,ctx,q){
 const result=originalMount(parent,order,ctx,q);
 const button=document.createElement('button');button.type='button';button.className='cc-link';
 button.textContent='Эскиз замеров · SVG (приложение к документам)';
 button.onclick=()=>{
  try{
   if(!ctx.fresh())throw Error('Карточка изменилась. Откройте заказ заново.');
   const packet=order.calcPacketsV1?.find(s=>s.reference?.version===q.version);
   // Only legacy quotes without a stored packet use the current plan.
   const spec=packet?packet.spec:ctx.measure();
   download(spec,'КП-'+q.version+'-эскиз-замеров');
  }catch(e){alert(e.message)}
 };
 parent.append(button);return result;
};
root.OtSketchDocumentBridge={rowsFromSpec};
})(globalThis);
