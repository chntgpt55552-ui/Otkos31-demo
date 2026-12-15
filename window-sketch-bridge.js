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
function makeSheet(spec,groups,title='Эскиз замера'){
 const {rows,issues,total,supported}=inspect(spec,groups);
 if(issues.length){
  const extra=issues.length>6?'\nДругих строк с ошибками: '+(issues.length-6):'';
  throw Error('SVG не создан. Поддержано проёмов: '+supported+' из '+total+'.\n'+issues.slice(0,6).join('\n')+extra);
 }
 if(!rows.length)throw Error('Нет сохранённых замеров окон для SVG.');
 return renderer.renderWindowSketchSvg(rows,title);
}
function saveSvg(svg,name){
 const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name+'.svg';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function download(spec,name,groups){saveSvg(makeSheet(spec,groups),name);}
function projectSheet(db,id,title){
 const draft=root.OtOpeningKit.getDraft(db,id);
 const groups=draft.groups.filter(g=>g.row); // Standalone sills are not windows.
 // The kit deliberately omits independent parts. Do not lose such rows silently.
 const rows=root.projectBaseMeasurementRows?.(db,id)??groups.map(g=>g.row);
 if(rows.some(r=>r.measurementKind==='parts'))throw Error('SVG не создан. В проекте есть отдельные детали без геометрии окна.');
 if(rows.length!==groups.length||rows.some((r,i)=>String(r.id)!==String(groups[i].row.id)))
  throw Error('SVG не создан. Список проёмов изменился. Откройте замеры заново.');
 return makeSheet({rows},groups,title);
}
const sheetStyle=`
#ot-sketch-sheet[open]{box-sizing:border-box;display:flex;flex-direction:column;position:fixed;inset:0;width:min(100%,1120px);max-width:100%;height:100dvh;max-height:100dvh;overflow:hidden;padding:0;margin:auto;border:0;background:#14191a;color:#f1f3f2;font:15px/1.35 system-ui}
#ot-sketch-sheet::backdrop{background:#000c}
#ot-sketch-sheet header,#ot-sketch-sheet footer{display:flex;align-items:center;gap:7px;flex:none;padding:9px 12px}
#ot-sketch-sheet header{padding-top:max(9px,env(safe-area-inset-top))}
#ot-sketch-sheet header div{flex:1;min-width:0;overflow-wrap:anywhere;max-height:24dvh;overflow:auto}
#ot-sketch-sheet strong{display:block;font-size:18px}
#ot-sketch-sheet small{display:block;font-size:13px;color:#c0cccf}
#ot-sketch-sheet button{cursor:pointer;min-height:48px;min-width:48px;border-radius:10px;padding:5px 8px;font:600 14px/1.2 system-ui;background:#2b3234;color:inherit;margin:0}
#ot-sketch-sheet header button{font-size:24px;color:#f0c77e;background:none}
#ot-sketch-sheet footer{padding-bottom:max(10px,env(safe-area-inset-bottom))}
#ot-sketch-sheet footer button{flex:1}
#ot-sketch-sheet footer button:last-child{background:#e5b970;color:#171410}
#ot-sketch-sheet .sheet-pan{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;display:grid;align-items:safe center;grid-template-columns:100%;background:#272e30}
#ot-sketch-sheet svg{display:block;width:100%;height:auto;max-width:none;cursor:zoom-in}
#ot-sketch-sheet .enlarged svg{min-width:max(1150px,155%);cursor:zoom-out}
@page{size:A4 landscape;margin:6mm}
@media print{
 html,body{height:auto!important;display:block!important;overflow:visible!important;margin:0!important;padding:0!important;background:white!important}
 body:has(>#ot-sketch-sheet[open])>:not(#ot-sketch-sheet),#ot-sketch-sheet header,#ot-sketch-sheet footer{display:none!important}
 #ot-sketch-sheet::backdrop{display:none!important}
 #ot-sketch-sheet[open],#ot-sketch-sheet .sheet-pan{position:static!important;display:block!important;height:auto!important;max-height:none!important;margin:0!important;width:100%!important;overflow:visible!important;background:white!important}
 #ot-sketch-sheet .sheet-pan svg{width:100%;min-width:0;height:195mm;cursor:auto}
}`;
function preview(db,order){
 const project=db?.orders?.find(o=>String(o.id)===String(order?.id));
 if(!project)throw Error('Проект не найден. Откройте заказ заново.');
 const name=String(project.name||'').trim();
 const svg=projectSheet(db,project.id,name?'Эскиз замера · '+name:'Эскиз замера');
 const parsed=new DOMParser().parseFromString(svg,'image/svg+xml');
 if(parsed.documentElement.localName!=='svg'||parsed.querySelector('parsererror'))throw Error('Не удалось открыть эскиз.');
 const dialog=document.createElement('dialog');
 dialog.id='ot-sketch-sheet';dialog.setAttribute('aria-label','Лист замера');
 function add(parent,tag,text=''){
  const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
 }
 function action(parent,label,click){
  const b=add(parent,'button',label);b.type='button';b.onclick=click;return b;
 }
 add(dialog,'style',sheetStyle);
 const head=add(dialog,'header'),title=add(head,'div');
 add(title,'strong','Лист замера');
 add(title,'small',name?'Только проект «'+name+'»':'Только текущий проект');
 const pan=add(dialog,'div');pan.className='sheet-pan';
 const drawing=document.importNode(parsed.documentElement,true);pan.append(drawing);
 const zoom=action(head,'＋',()=>{
  const big=pan.classList.toggle('enlarged');
  zoom.textContent=big?'−':'＋';zoom.setAttribute('aria-label',big?'Уменьшить':'Увеличить');
  pan.scrollTo(0,0);
 });
 zoom.setAttribute('aria-label','Увеличить');
 drawing.onclick=()=>zoom.click();
 action(head,'×',()=>dialog.close()).setAttribute('aria-label','Закрыть');
 const foot=add(dialog,'footer');
 action(foot,'Скачать SVG',()=>saveSvg(svg,'Эскиз замеров'));
 action(foot,'Печать / PDF',()=>root.print());
 // The order route owns browser Back. Consume only this nested layer.
 dialog.otCanLeave=()=>{dialog.close();return false;};
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);
 try{dialog.showModal();}catch(e){dialog.remove();throw e;}
 return dialog;
}
const originalBoard=root.OtKitUI.board;
root.OtKitUI.board=function(args){
 const dialog=originalBoard(args);
 const button=document.createElement('button');button.type='button';button.textContent='SVG';
 button.setAttribute('aria-label','Эскиз замеров · SVG');
 button.setAttribute('data-window-sketch-export','');button.className='ok-link';
 button.title='Экспорт сохранённых прямоугольных замеров; изменения черновика сначала сохраните';
 button.onclick=()=>{
  try{
   const source=dialog.otSketchSource?.()||args;
   saveSvg(projectSheet(source.db,source.order.id),'Эскиз замеров');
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
root.OtSketchDocumentBridge={rowsFromSpec,preview};
})(globalThis);
