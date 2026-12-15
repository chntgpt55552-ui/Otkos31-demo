/* UX-04 document bridge: read-only export from existing measured geometry. */
(function(root){
'use strict';
const renderer=root.OtWindowSketchDocument;
if(!renderer||!root.OtKitUI||!root.OtCalcPacket)return;
function rowsFromSpec(spec){
 return (spec?.rows||[]).flatMap(w=>{
  const parts=(w.parts||[]).filter(p=>p.enabled!==false);
  const side=s=>parts.find(p=>p.side===s)?.length;
  const depths=parts.map(p=>p.depth).filter(n=>Number.isFinite(n)&&n>0);
  const width=Number(w.width||side('Верхняя')),height=Number(w.height||side('Левая')||side('Правая'));
  if(w.geometry&&w.geometry!=='rectangle'||w.mode==='custom'||!depths.length||depths.some(n=>n!==depths[0])||!(width>0&&height>0))return [];
  return [{width,height,depth:depths[0],quantity:w.count??1}];
 });
}
function download(rows,name){
 if(!rows.length)throw Error('Для SVG нужны прямоугольные окна с одинаковой глубиной сторон. Сложные формы сохраняются в исходном редакторе.');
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
   const rows=draft.groups.filter(g=>g.row).flatMap(g=>rowsFromSpec({rows:[g.row]}));
   download(rows,'Эскиз замеров');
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
   const spec=packet?.spec||ctx.measure();
   download(rowsFromSpec(spec),'КП-'+q.version+'-эскиз-замеров');
  }catch(e){alert(e.message)}
 };
 parent.append(button);return result;
};
root.OtSketchDocumentBridge={rowsFromSpec};
})(globalThis);
