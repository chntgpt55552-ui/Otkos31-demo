(function(root){
'use strict';
const ns = 'http://www.w3.org/2000/svg';
const dimensions = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2,useGrouping:false});
const printStyles = `
@media print {
 @page { size: A4; margin: 12mm; }
 html[data-cutting-print], html[data-cutting-print] body {
  background: white !important; color: #111 !important; margin: 0 !important;
  padding: 0 !important; height: auto !important; overflow: visible !important;
 }
 html[data-cutting-print] body > :not([data-cutting-print-document]),
 html[data-cutting-print] dialog::backdrop { display: none !important; }
 [data-cutting-print-document] {
  display: block !important; color: #111; font: 11pt system-ui, sans-serif;
  print-color-adjust: exact; -webkit-print-color-adjust: exact;
 }
 [data-cutting-print-document] section { break-before: page; break-inside: avoid; }
 [data-cutting-print-document] svg { display: block; max-height: 225mm; }
 [data-cutting-print-document] tr { break-inside: avoid; }
 [data-cutting-print-document] summary { list-style: none; font-weight: bold; }
}
`;

function clearPrint() {
 document.querySelector('[data-cutting-print-document]')?.remove();
 delete document.documentElement.dataset.cuttingPrint;
 root.removeEventListener('afterprint',clearPrint);
}

function printCutting(content,{orderName,confirmed,statusLabel}) {
 clearPrint();
 const report = document.createElement('article');
 report.dataset.cuttingPrintDocument = '';
 report.hidden = true;
 const style = document.createElement('style');
 style.textContent = printStyles;
 const title = document.createElement('h1');
 title.textContent = orderName ? 'Раскрой · '+orderName : 'Раскрой';
 const status = document.createElement('p');
 status.textContent = statusLabel || (confirmed ? 'Подтверждённый раскрой' : 'Предварительный раскрой');
 const layout = content.cloneNode(true);
 for (const list of layout.querySelectorAll('details')) list.open = true;
 for(const section of layout.querySelectorAll('section'))section.hidden=false;
 report.append(style,title,status,layout);
 document.documentElement.dataset.cuttingPrint = '';
 document.body.append(report);
 root.addEventListener('afterprint',clearPrint);
 try {
  root.print();
 } catch (error) {
  clearPrint();
  throw error;
 }
}

function freeCells(sheet) {
 return sheet.free.flatMap(r => Array.isArray(r.cells)
  ? r.cells.map(c => ({...c,x:r.x+c.x,y:r.y+c.y,usable:r.usable}))
  : [r]);
}

function partKey(part) {
 return JSON.stringify([part.windowId,part.partId,part.side,part.segment,
  part.length,part.depth,part.geometry,part.material,part.finish === 'laminated']);
}

function collectParts(result) {
 const groups = new Map();
 const counts = {white:0,laminated:0};
 const addPart = (part,unplaced) => {
  const finish = part.finish === 'laminated' ? 'laminated' : 'white';
  const key = partKey(part);
  let group = groups.get(key);
  if (!group) {
   group = {key,part,finish,total:0,unplaced:0};
   groups.set(key,group);
  }
  group.total++;
  if (unplaced) group.unplaced++;
  counts[finish]++;
 };
 for (const sheet of result.sheets) {
  for (const part of sheet.parts) addPart(part,false);
 }
 for (const part of result.unplaced) addPart(part,true);
 const ordered = [...groups.values()].sort((a,b) =>
  String(a.part.windowId??'').localeCompare(String(b.part.windowId??''),'ru',{numeric:true}) ||
  String(a.part.side??'').localeCompare(String(b.part.side??''),'ru') ||
  (a.part.segment??0)-(b.part.segment??0) ||
  (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
 for (const [i,group] of ordered.entries()) group.number = i+1;
 return {groups,counts,ordered};
}

function mountPartsList(host,{counts,ordered}) {
 if (!ordered.length) return;
 const details = document.createElement('details');
 details.dataset.cuttingParts = '';
 const summary = document.createElement('summary');
 summary.textContent = 'Список деталей · '+(counts.white+counts.laminated)+' шт.';
 const totals = document.createElement('p');
 totals.textContent = 'Белые · '+counts.white+' шт. · Ламинированные · '+counts.laminated+' шт.';
 const table = document.createElement('table');
 table.style.cssText = 'width:100%;border-collapse:collapse;text-align:left';
 const heading = table.createTHead().insertRow();
 for (const name of [ordered.some(row=>row.part.sourceMark)?'Марка':'№','Деталь','Размер, мм','Шт.']) {
  const th = document.createElement('th');
  th.scope = 'col';
  th.textContent = name;
  heading.append(th);
 }

 const body = table.createTBody();
 for (const {part,finish,total,unplaced,number} of ordered) {
  const row = body.insertRow();
  row.style.cssText = 'vertical-align:top;border-top:1px solid #444';
  const marker = row.insertCell();
  marker.style.cssText = 'font-weight:600;padding:6px 8px 6px 0;overflow-wrap:anywhere;max-width:90px';
  marker.textContent = part.sourceMark || number;
  const entry = row.insertCell();
  entry.style.cssText = 'overflow-wrap:anywhere;padding:6px 8px 6px 0';
  entry.textContent = part.windowId || 'Окно';
  const label = document.createElement('small');
  label.style.display = 'block';
  label.textContent = [part.side,part.segment ? 'Сегмент '+part.segment : '',
   finish === 'laminated' ? 'Ламинированная' : 'Белая'].filter(Boolean).join(' · ');
  entry.append(label);
  if (unplaced) {
   const status = document.createElement('small');
   status.style.display = 'block';
   status.textContent = 'Не размещено · '+unplaced+' шт.';
   entry.append(status);
  }
  const size = row.insertCell();
  size.style.cssText = 'white-space:nowrap;padding:6px 8px 6px 0';
  size.textContent = dimensions.format(part.length)+' × '+dimensions.format(part.depth);
  const quantity = row.insertCell();
  quantity.style.padding = '6px 0';
  quantity.textContent = total;
 }
 details.append(summary,totals,table);
 host.append(details);
}

function mount(host,result,context = {}) {
 host.replaceChildren();
 const content = document.createElement('div');
 const parts = collectParts(result);
 mountPartsList(content,parts);
 for (const [i,s] of result.sheets.entries()) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  const sheetLabel = 'Лист '+(i+1);
  heading.textContent = sheetLabel+' · '+(s.material==='white'?'Белый':s.material==='laminated'?'Ламинированный':s.material)+' · '+s.width+' × '+s.height+' мм';
  section.append(heading);
  content.append(section);

  const cells = freeCells(s);
  const remnant = root.OtRemnantShape.largestRectangle(cells.filter(c => c.usable !== false));
  if (remnant) {
   const size = document.createElement('p');
   size.textContent = 'Цельный остаток · '+dimensions.format(remnant.w)+' × '+dimensions.format(remnant.h)+' мм';
   section.append(size);
  }

  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 '+s.width+' '+s.height);
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Карта раскроя · '+sheetLabel.toLowerCase());
  svg.style.cssText = 'width:100%;background:#f4f4f0';
  section.append(svg);
  const draw = (tag,attrs) => {
   const e = document.createElementNS(ns,tag);
   for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
   svg.append(e);
   return e;
  };

  const step = s.width/50;
  for (const r of cells) {
   draw('rect',{x:r.x,y:r.y,width:r.w,height:r.h,fill:'#eee',stroke:'#888','stroke-width':1});
   for (let x=r.x+step;x<r.x+r.w;x+=step) {
    draw('line',{x1:x,y1:r.y,x2:x,y2:r.y+r.h,stroke:'#aaa','stroke-width':1});
   }
  }

  for (const p of s.parts) {
   const number = parts.groups.get(partKey(p)).number;
   const mark = p.sourceMark || '№'+number;
   const size = dimensions.format(p.length)+' × '+dimensions.format(p.depth);
   const label = [mark,p.windowId,p.side,size].filter(Boolean).join(' · ');
   const rect = draw('rect',{x:p.x,y:p.y,width:p.w,height:p.h,
    fill:p.finish==='laminated'?'#e6c49d':'#dce8f3',stroke:'#333','stroke-width':2});
   const title = document.createElementNS(ns,'title');
   title.textContent = [label,p.finish==='laminated'?'Ламинация':'Белая',
    p.segment ? 'Сегмент '+p.segment : '',p.copy ? 'экз. '+p.copy : ''].filter(Boolean).join(' · ');
   rect.append(title);
   const along = Math.max(p.w,p.h), across = Math.min(p.w,p.h);
   const maxFont = Math.min(s.width/26,across*.7);
   const labelFont = Math.min(maxFont,along/(label.length*.7+1));
   const showLabel = labelFont >= s.width/55;
   const x = p.x+p.w/2, y = p.y+p.h/2;
   const t = draw('text',{x,y,'font-size':showLabel ? labelFont : Math.min(maxFont,along/(mark.length*.7+1)),
    fill:'#222','text-anchor':'middle','dominant-baseline':'central','font-weight':600,'data-cutting-mark':p.sourceMark||number});
   if (p.h>p.w) t.setAttribute('transform','rotate(-90 '+x+' '+y+')');
   t.textContent = showLabel ? label : mark;
  }

  if (remnant) {
   draw('rect',{x:remnant.x,y:remnant.y,width:remnant.w,height:remnant.h,
    fill:'none',stroke:'#995500','stroke-width':2,'stroke-dasharray':'5 3',
    'vector-effect':'non-scaling-stroke','pointer-events':'none','data-cutting-remnant':''});
  }
 }

 if (result.unplaced.length) {
  const p = document.createElement('p');
  p.textContent = 'Не размещено: '+result.unplaced.length;
  content.append(p);
 }
 if (content.childElementCount && typeof root.print === 'function') {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Печать / PDF';
  button.onclick = () => printCutting(content,context);
  host.append(button);
 }
 const sections=[...content.querySelectorAll('section')];
 if(sections.length>1){const nav=document.createElement('div');nav.style.cssText='display:flex;align-items:center;gap:8px';const prev=document.createElement('button'),next=document.createElement('button'),label=document.createElement('span');prev.textContent='‹';next.textContent='›';prev.type=next.type='button';prev.style.width=next.style.width='48px';label.style.cssText='flex:1;text-align:center';let index=0;const show=()=>{sections.forEach((s,i)=>s.hidden=i!==index);label.textContent='Лист '+(index+1)+' из '+sections.length;prev.disabled=index===0;next.disabled=index===sections.length-1;};prev.onclick=()=>{index--;show()};next.onclick=()=>{index++;show()};nav.append(prev,label,next);host.append(nav);show();}
 host.append(content);
}
root.OtCuttingMap={mount};
})(globalThis);
