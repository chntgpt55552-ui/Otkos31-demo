(function(root){
'use strict';
const ns = 'http://www.w3.org/2000/svg';
const dimensions = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2,useGrouping:false});

function freeCells(sheet) {
 return sheet.free.flatMap(r => Array.isArray(r.cells)
  ? r.cells.map(c => ({...c,x:r.x+c.x,y:r.y+c.y,usable:r.usable}))
  : [r]);
}

function mount(host,result) {
 host.replaceChildren();
 for (const [i,s] of result.sheets.entries()) {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  const sheetLabel = 'Лист '+(i+1);
  heading.textContent = sheetLabel+' · '+s.material+' · '+s.width+' × '+s.height+' мм';
  section.append(heading);
  host.append(section);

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

  const fontSize = s.width/65;
  for (const p of s.parts) {
   const rect = draw('rect',{x:p.x,y:p.y,width:p.w,height:p.h,
    fill:p.finish==='laminated'?'#e6c49d':'#dce8f3',stroke:'#333','stroke-width':2});
   const label = [p.finish==='laminated'?'Ламинация':'Белый',p.windowId,p.side,'№'+p.segment,
    'экз. '+p.copy,p.length+' × '+p.depth].join(' · ');
   const title = document.createElementNS(ns,'title');
   title.textContent = label;
   rect.append(title);
   if (p.w>fontSize*4&&p.h>fontSize*2) {
    const t = draw('text',{x:p.x+p.w/2,y:p.y+p.h/2,
     'font-size':Math.min(fontSize,p.w/(label.length*.6)),fill:'#222','text-anchor':'middle'});
    t.textContent = label;
   }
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
  host.append(p);
 }
}
root.OtCuttingMap={mount};
})(globalThis);
