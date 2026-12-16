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
 layout.querySelectorAll('[data-cutting-screen]').forEach(node=>node.remove());
 layout.querySelectorAll('[data-cut-selected]').forEach(node=>node.removeAttribute('data-cut-selected'));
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
  part.length,part.depth,part.geometry,part.material,part.finish === 'laminated',part.filmLG,hasOpening(part)?part.orderId:null]);
}

// Physical numbers survive transfers. A local copy index is only a fallback for older maps.
const hasOpening = p => Number.isSafeInteger(p.openingNo) && p.openingNo>0;
const openingLabel = p => hasOpening(p) ? 'Проём №'+p.openingNo : '';
function openingList(numbers) {
 const sorted = [...numbers].sort((a,b)=>a-b);
 if (!sorted.length) return '';
 if (sorted.length===1) return 'Проём №'+sorted[0];
 const ranges = [];
 for (let i=0;i<sorted.length;i++) {
  const first = sorted[i];
  while (sorted[i+1]===sorted[i]+1) i++;
  ranges.push(first===sorted[i] ? first : first+'–'+sorted[i]);
 }
 return 'Проёмы №'+ranges.join(', ');
}

function collectParts(result) {
 const groups = new Map();
 const counts = {white:0,laminated:0};
 const addPart = (part,unplaced) => {
  const finish = part.finish === 'laminated' ? 'laminated' : 'white';
  const key = partKey(part);
  let group = groups.get(key);
  if (!group) {
   group = {key,part,finish,total:0,unplaced:0,openings:new Set()};
   groups.set(key,group);
  }
  group.total++;
  if (hasOpening(part)) group.openings.add(part.openingNo);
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
 for (const {part,finish,total,unplaced,number,openings} of ordered) {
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
   finish === 'laminated' ? 'Ламинированная' : 'Белая',part.filmLG].filter(Boolean).join(' · ');
  entry.append(label);
  if (openings.size) {
   const ids = document.createElement('small');
   ids.style.display = 'block';
   ids.textContent = openingList(openings);
   entry.append(ids);
  }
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

function installMapStyles() {
 if (document.querySelector('style[data-cut-map-styles]')) return;
 const style = document.createElement('style');
 style.dataset.cutMapStyles = '';
 style.textContent = `
 @media screen {
  [data-cut-map] { min-width:0; overflow-wrap:anywhere; }
  [data-cut-map] [data-cutting-parts] th { padding:4px 6px 6px 0; overflow-wrap:normal; }
  [data-cut-map] [data-cutting-parts] tr > :last-child { padding-right:0; text-align:right; white-space:nowrap; }
  [data-cut-map] [data-cutting-parts] td:nth-child(3) { width:6.25em; white-space:normal !important; }
  [data-cut-map] [data-cutting-parts] > p { text-wrap:balance; }
  [data-cut-map] [data-cutting-parts] td small { margin-top:3px; font-size:12px; color:#d5d5d5; }
  [data-cut-map] section > h3 { margin:8px 0; }
  [data-cut-map] section > h3 span { display:inline-block; }
  [data-cut-map] svg { display:block; }
  [data-cut-map] svg rect:has(title), [data-cut-map] svg text { cursor:pointer; }
  [data-cut-map] svg rect[data-cut-selected] {
   fill:#ffd38b; stroke:#843c05; stroke-width:3px; vector-effect:non-scaling-stroke;
  }
  [data-cut-map] [data-sheet-nav] { display:flex; align-items:center; gap:8px; }
  [data-cut-map] [data-sheet-nav] button {
   flex:0 0 48px; min-height:48px; padding:0; border-radius:8px; font-size:26px;
  }
  [data-cut-map] [data-sheet-nav] span { flex:1; text-align:center; font-variant-numeric:tabular-nums; }
  [data-cut-map] [data-sheet-stock] { color:#dcb477; font-weight:600; }
  [data-cut-map] [data-sheet-parts] { margin:8px 0; background:#202425; border-radius:9px; }
  [data-cut-map] [data-sheet-parts] summary, [data-cut-map] [data-sheet-parts] button {
   cursor:pointer; color:#eee; min-height:48px; padding:10px 12px; text-align:left;
   white-space:normal; overflow-wrap:anywhere; line-height:1.35; box-sizing:border-box;
  }
  [data-cut-map] [data-sheet-parts] summary { scroll-margin-block:8px; }
  [data-cut-map] [data-sheet-parts] strong { color:#edc58b; font-size:16px; }
  [data-cut-map] [data-sheet-parts] span { display:block; margin-top:3px; color:#dedede; font-size:14px; }
  [data-cut-map] [data-sheet-parts] button[aria-pressed=true] { box-shadow:inset 4px 0 #dcb477; background:#332e25; }
  [data-cut-map] :is(button,summary):focus-visible { outline:2px solid #edc58b; outline-offset:-2px; }
 }`;
 document.head.append(style);
}

// Keep the interactive selection local to the preview, including for saved cuts.
function sheetPicker(section,svg,entries) {
 if (!entries.length) return ()=>{};
 const list = document.createElement('details');
 list.dataset.cuttingScreen = list.dataset.sheetParts = '';
 const summary = document.createElement('summary');
 summary.setAttribute('aria-live','polite');
 summary.setAttribute('aria-atomic','true');
 const buttons = document.createElement('div');
 list.append(summary,buttons);
 section.append(list);
 let selected;
 function describe(node,entry) {
  const title = document.createElement('strong');
  const info = document.createElement('span');
  title.textContent = entry ? entry.mark+' · '+entry.size+' мм' : 'Детали листа · '+entries.length+' шт.';
  info.textContent = entry ? entry.description : 'Коснитесь детали на карте или выберите её из списка';
  node.replaceChildren(title,info);
 }
 function select(entry) {
  selected?.rect.removeAttribute('data-cut-selected');
  selected?.button?.setAttribute('aria-pressed','false');
  selected = entry===selected ? undefined : entry;
  selected?.rect.setAttribute('data-cut-selected','');
  selected?.button?.setAttribute('aria-pressed','true');
  describe(summary,selected);
  list.open = false;
 }
 list.ontoggle = ()=>{
  if (!list.open || buttons.childElementCount) return;
  for (const entry of entries) {
   const button = document.createElement('button');
   button.type = 'button';
   button.setAttribute('aria-pressed',String(entry===selected));
   describe(button,entry);
   button.onclick = ()=>{
    select(entry);
    summary.focus({preventScroll:true});
    section.scrollIntoView({block:'nearest'});
   };
   entry.button = button;
   buttons.append(button);
  }
 };
 svg.onclick = event=>{
  const entry = entries.find(item=>item.rect===event.target || item.text===event.target);
  if (!entry) return;
  select(entry);
  summary.scrollIntoView({block:'nearest'});
 };
 select();
 return ()=>select();
}

// The overview and the cutting map share the same sheet selector. Keep
// summaries out of the printable layout and never alter packed coordinates.
function sheetOverview(host,result,select){
 const add=(parent,tag,text)=>{
  const el=document.createElement(tag);if(text!=null)el.textContent=text;parent.append(el);return el;
 };
 const fresh=result.sheets.filter(s=>!s.remnantKey&&s.remnantNumber==null);
 const formats=new Set(fresh.map(s=>Math.min(s.width,s.height)+' × '+Math.max(s.width,s.height)));
 const overview=document.createElement('div');
 overview.className='cut-index';overview.dataset.cuttingScreen='';host.prepend(overview);
 const head=add(overview,'div'),n=fresh.length;
 const form=new Intl.PluralRules('ru').select(n);
 add(head,'strong',n+(form==='one'?' лист':form==='few'?' листа':' листов'));
 add(head,'small',formats.size===1?[...formats][0]+' мм':formats.size?'Разные форматы':'Из остатков');
 const grid=add(overview,'div');grid.className='cut-thumbs';
 const counts=[0,0,0];let area=0;
 const buttons=result.sheets.map((sheet,i)=>{
  const remnant=sheet.remnantKey||sheet.remnantNumber!=null;
  const film=p=>p.finish==='laminated'||p.finish==null&&sheet.material==='laminated';
  const kind=sheet.parts.some(film)?sheet.parts.every(film)?1:2:0;
  if(!remnant){
   counts[kind]++;
   for(const p of sheet.parts)area+=p.w*p.h;
  }
  const label=['Белый','Ламинация','Смешанный'][kind];
  const button=add(grid,'button');button.type='button';
  button.dataset.sheetIndex=String(i);button.dataset.finish=String(kind);
  button.setAttribute('aria-label','Перейти к карте № '+(i+1)+' · '+(remnant?'Остаток · ':'')+label);
  add(button,'span',String(i+1));
  add(button,'small',remnant?'Остаток':label);
  button.onclick=()=>select(i);
  return button;
 });
 const lines=[];
 if(n)lines.push('Белые — '+counts[0], 'Под ламинацию — '+counts[1], 'Смешанные — '+counts[2]);
 if(n<result.sheets.length)lines.push('Остатки — '+(result.sheets.length-n));
 add(overview,'p',lines.join(' · '));
 if(n&&Number.isFinite(area))add(overview,'small','Площадь деталей на новых листах · '+dimensions.format(area/1e6)+' м²');
 return buttons;
}

function sheetNavigation(host,sheets,result) {
 if(!sheets.length)return;
 const nav=document.createElement('div');nav.dataset.sheetNav='';
 const prev=document.createElement('button'),next=document.createElement('button');
 prev.type=next.type='button';prev.textContent='‹';next.textContent='›';
 prev.setAttribute('aria-label','Предыдущий лист');
 next.setAttribute('aria-label','Следующий лист');
 const label=document.createElement('span');label.setAttribute('aria-live','polite');
 let index=0;
 const thumbs=host.closest('[data-order-cut]')?sheetOverview(host,result,i=>{
  show(i);
  const title=sheets[i].section.querySelector('h3');
  title.tabIndex=-1;title.focus({preventScroll:true});
  (sheets.length>1?nav:title).scrollIntoView({block:'start',inline:'nearest'});
 }):[];
 function show(target){
  if(!sheets[target])return;
  sheets[index].reset();
  thumbs[index]?.removeAttribute('aria-current');
  index=target;
  thumbs[index]?.setAttribute('aria-current','true');
  sheets.forEach(({section},i)=>section.hidden=i!==index);
  label.textContent='Лист '+(index+1)+' из '+sheets.length;
  prev.disabled=index===0;next.disabled=index===sheets.length-1;
 }
 prev.onclick=()=>show(index-1);next.onclick=()=>show(index+1);
 if(sheets.length>1){nav.append(prev,label,next);host.append(nav);}
 show(0);
}

function mount(host,result,context = {}) {
 host.replaceChildren();
 installMapStyles();
 host.dataset.cutMap = '';
 const content = document.createElement('div');
 const sheets = [];
 const parts = collectParts(result);
 mountPartsList(content,parts);
 for (const [i,s] of result.sheets.entries()) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  const sheetLabel = 'Лист '+(i+1);
  const sheetSize = document.createElement('span');
  sheetSize.textContent = s.width+' × '+s.height+' мм';
  heading.append(sheetLabel+' · '+(s.material==='white'?'Белый':s.material==='laminated'?'Ламинированный':s.material)+' · ',sheetSize);
  section.append(heading);
  content.append(section);
  if (s.remnantNumber!=null || s.remnantKey) {
   const stock = document.createElement('p');
   stock.dataset.cuttingScreen = stock.dataset.sheetStock = '';
   stock.textContent = 'Складской остаток'+(s.remnantNumber!=null?' №'+s.remnantNumber:'');
   section.append(stock);
  }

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

  const entries = [];
  for (const p of s.parts) {
   const number = parts.groups.get(partKey(p)).number;
   const mark = p.sourceMark || '№'+number;
   const size = dimensions.format(p.length)+' × '+dimensions.format(p.depth);
   const opening = openingLabel(p);
   const copy = !opening && p.copy ? 'экз. '+p.copy : '';
   const label = [mark,opening,p.windowId,p.side,size].filter(Boolean).join(' · ');
   const rect = draw('rect',{x:p.x,y:p.y,width:p.w,height:p.h,
    fill:p.finish==='laminated'?'#e6c49d':'#dce8f3',stroke:'#333','stroke-width':2});
   const title = document.createElementNS(ns,'title');
   title.textContent = [label,p.finish==='laminated'?'Ламинация':'Белая',
    p.segment ? 'Сегмент '+p.segment : '',copy].filter(Boolean).join(' · ');
   rect.append(title);
   const along = Math.max(p.w,p.h), across = Math.min(p.w,p.h);
   const maxFont = Math.min(s.width/26,across*.7);
   const labelFont = Math.min(maxFont,along/(label.length*.7+1));
   const showLabel = labelFont >= s.width/55;
   const x = p.x+p.w/2, y = p.y+p.h/2;
   const shortLabel = opening ? mark+' · '+opening : mark;
   const t = draw('text',{x,y,'font-size':showLabel ? labelFont : Math.min(maxFont,along/(shortLabel.length*.7+1)),
    fill:'#222','text-anchor':'middle','dominant-baseline':'central','font-weight':600,'data-cutting-mark':p.sourceMark||number});
   if (p.h>p.w) t.setAttribute('transform','rotate(-90 '+x+' '+y+')');
   t.textContent = showLabel ? label : shortLabel;
   const imported = p.sourceMark && p.windowId===p.sourceMark;
   const finish = p.finish==='laminated'?'Ламинация':'Белая';
   const description = [!imported && p.windowId,opening || copy,
    imported && p.side ? 'Цвет · '+p.side : p.side,p.segment ? 'Сегмент '+p.segment : '',
    imported && p.side ? '' : finish].filter(Boolean).join(' · ');
   entries.push({rect,text:t,mark,size,description});
  }

  if (remnant) {
   draw('rect',{x:remnant.x,y:remnant.y,width:remnant.w,height:remnant.h,
    fill:'none',stroke:'#995500','stroke-width':2,'stroke-dasharray':'5 3',
    'vector-effect':'non-scaling-stroke','pointer-events':'none','data-cutting-remnant':''});
  }
  sheets.push({section,reset:sheetPicker(section,svg,entries)});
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
 sheetNavigation(host,sheets,result);
 host.append(content);
}
root.OtCuttingMap={mount};
if (typeof module!=='undefined' && module.exports) module.exports={collectParts,openingLabel,openingList};
})(globalThis);
