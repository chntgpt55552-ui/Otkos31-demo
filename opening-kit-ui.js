// UX-04: one set of fields drives the list, the sketch and the order-wide picker.
(function(root){
'use strict';
const model=root.OtOpeningKit;
const samples=[
 ['UK117-Z8','Золотой дуб','#bd8244'],['UQ901-U4','Тёмный дуб','#73503c'],['KDB74-Z8','Антрацит','#454d52'],['KDB74-34','Брашированный антрацит','#555b60'],['KACV8-Z8','Серый','#808381'],['WAQ50-Z6','Белый','#ebece6'],['UJ301-Z8','Махагон','#8e4533']
];
const decor={
 'Danke':['101 · Белый глянец','102 · Белый сатин','103 · Серый мрамор','104 · Белое дерево','105 · Светлый дуб','106 · Бежевый мрамор','110 · Венге','116 · Гранит'],
 'Möller LD-S 30':['Белый матовый','Белый глянец','Белый ручей','Золотой дуб матовый','Золотой дуб глянец','Светлый дуб матовый'],
 'Crystallit':['Антрацит','Белый','Дуб натуральный','Альпийский шифер','Бетон','Графит','Венге','Орех','Дуб золотой'],
 'Estera':['Дуб золотой','Венге','Белый','Мрамор','Фиеста','Белый дуб','Бристол','Дуб натуральный','Орех','Антрацит'],
 'Витраж VPL':['Венге матовый','Золотой дуб матовый','Орех матовый','Белый дуб матовый','Белый сатин','Натуральный дуб матовый','Белый матовый','Мрамор матовый'],
 'Эконом':[]
};
const films=samples.map(([code,name])=>name+' · '+code);
function el(p,tag,t='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=t;p.append(e);return e;
}
const div=(p,cls)=>el(p,'div','',cls);
function button(p,t,act,cls=''){
 const b=el(p,'button',t,cls);b.type='button';b.onclick=act;return b;
}
function tick(p,t,on=false){
 const l=el(p,'label','','ok-check'),i=el(l,'input');i.type='checkbox';i.checked=on;
 el(l,'span',t);return i;
}
function number(p,t,v=''){
 const i=el(el(p,'label',t),'input');i.type='number';i.inputMode='decimal';i.step='any';i.min='0';i.value=v;return i;
}
function option(p,label,entries,v,batch=false){
 const l=el(p,'label',label),s=el(l,'select');
 s.setAttribute('aria-label',label);
 if(batch)s.add(new Option('Оставить как есть','keep'));
 for(const [key,name] of entries)s.add(new Option(name,key));
 s.value=batch?'keep':v||'';
 return s;
}
// The quick form and the individual editor expose the same choices as batch
// editing. Move the controls, never copy or synchronise two sets of inputs.
function picker(p,initial={},batch=false,onChange=()=>{},pair){
 const box=div(p,'ok-options');
 const w=div(box,''),filmBox=div(box,''),s=div(box,'');
 const wall=option(w,'Откосы',[['',pair?'По типу':'Не выбрано'],['white','Белые'],['laminated',pair?'Ламинация':'Ламинация LG Hausys']],initial.wall,batch);
 const brand=option(s,pair?'Марка подоконника':'Подоконник',[['','Не выбрано'],...Object.keys(decor).map(v=>[v,v]),['LG Hausys','Ламинация LG Hausys']],initial.brand,batch);
 const decorBox=div(s,'');
 const quick=!!pair&&p.tagName==='DETAILS';
 const trims=el(box,quick?'div':'details');
 if(!quick)el(trims,'summary','Шов и примыкание');
 const seam=option(trims,'Оформление шва',[['','По настройкам типа'],['profile','F-профиль'],['plaster','Под штукатурку']],initial.seam,batch);
 const joint=option(trims,'Примыкание',[['','Не выбрано'],['plastic','Жидкий пластик'],['start','Стартовый профиль']],initial.joint,batch);
 function finish(container,label,list,value,isFilm){
  const values=[...list];
  if(value&&!values.includes(value))values.push(value);
  const sel=option(container,label,[['',isFilm?'Выберите плёнку':'Выберите декор'],...values.map(v=>[v,v]),['custom','Другой вариант…']],value);
  const fields=div(container,'');
  const custom=el(el(fields,'label',isFilm?'Название плёнки':'Свой декор'),'input');
  custom.maxLength=isFilm?52:80;
  const code=isFilm?el(el(fields,'label','Артикул LG Hausys'),'input'):null;
  if(code)code.maxLength=28;
  if(!values.length)sel.value='';
  const refresh=()=>fields.hidden=sel.value!=='custom';
  sel.addEventListener('change',refresh);refresh();
  return strict=>{
   if(sel.value!=='custom')return sel.value;
   if(!custom.value.trim()||code&&!code.value.trim()){
    if(strict)throw Error(isFilm?'Укажите название и артикул плёнки':'Укажите декор подоконника');
    return '';
   }
   return custom.value.trim()+(code?' · '+code.value.trim():'');
  };
 }
 const readWall=finish(filmBox,'Плёнка откосов',films,initial.film,true);
 // Keep unfinished custom fields local to this picker. Only the active
 // brand belongs in the form and participates in validation or saving.
 const decorDrafts=new Map();
 let readSill;
 const updateDecor=()=>{
  const b=brand.value,lg=b==='LG Hausys';
  const saved=decorDrafts.get(b);
  if(saved){
   decorBox.replaceChildren(...saved.fields);readSill=saved.read;return;
  }
  decorBox.replaceChildren();readSill=null;
  if(b&&b!=='keep'){
   readSill=finish(decorBox,lg?'Плёнка подоконника':'Декор · '+b,lg?films:decor[b],
    b===initial.brand?(lg?initial.sillFilm:initial.decor):'',lg);
   if(lg)el(decorBox,'small','Основа производства включена в цену готового изделия.');
   if(b==='Эконом'&&!initial.decor)el(decorBox,'small','Укажите декор через «Другой вариант» или оставьте выбор на потом.');
   decorDrafts.set(b,{fields:[...decorBox.children],read:readSill});
  }
 };
 if(!pair)el(filmBox,'small','Передаём свои заготовки. Тариф ламинации проверяется отдельно.');
 const updateWall=()=>filmBox.hidden=w.hidden||wall.value!=='laminated';
 updateWall();updateDecor();wall.onchange=updateWall;brand.onchange=updateDecor;
 if(pair){
  pair.append(w);pair.after(filmBox);
  if(quick)p.before(s);
 }
 const blocks=[w,filmBox,s,trims];
 for(const block of blocks)block.addEventListener('change',onChange);
 return {
  show(slopes,sill){w.hidden=trims.hidden=!slopes;s.hidden=!sill;updateWall();},
  attach(container){container.append(w,filmBox,s);},
  dispose(){for(const node of [w,filmBox,s,box])node.remove();},
  values(){return blocks.flatMap(block=>Array.from(block.querySelectorAll('input,select'),e=>e.value));},
  read(strict=true){
   const out={};
   if(!w.hidden){
    if(wall.value!=='keep'){
     out.wall=wall.value;
     out.film=out.wall==='laminated'?readWall(strict):'';
     if(strict&&out.wall==='laminated'&&!out.film)throw Error('Выберите плёнку откосов');
    }
    if(seam.value!=='keep')out.seam=seam.value;
    if(joint.value!=='keep')out.joint=joint.value;
   }
   if(!s.hidden&&brand.value!=='keep'){
    out.brand=brand.value;
    const lg=out.brand==='LG Hausys',chosen=readSill?.(strict)||'';
    if(strict&&lg&&!chosen)throw Error('Выберите плёнку подоконника');
    out.sillFilm=lg?chosen:'';out.decor=lg?'':chosen;
   }
   return out;
  }
 };
}
function brief(c,slopes,sill){
 const parts=[];
 if(slopes)parts.push(c.wall==='laminated'?c.film||'Плёнка LG':c.wall==='white'?'Белые':'Откосы · не выбрано');
 if(sill)parts.push(c.brand?model.material(c):'Подоконник · не выбрано');
 return parts.join(' / ');
}
function openingDimensions(row){
 const part=side=>row?.parts?.find(p=>p.side===side&&p.enabled!==false);
 const parts=row?.parts?.filter(p=>p.enabled!==false)||[];
 const depths=parts.map(p=>p.depth);
 const custom=row?.mode==='custom';
 const span=key=>Math.max(...row.nodes.map(n=>n[key]))-Math.min(...row.nodes.map(n=>n[key]));
 if(custom&&row.nodes?.length)return {width:span('x'),height:span('y'),nodes:row.nodes,parts,custom:true};
 return {width:part('Верхняя')?.length||row?.width,height:part('Левая')?.length||part('Правая')?.length||row?.height,
  depth:depths.length&&depths.every(d=>d===depths[0])?depths[0]:undefined,parts,geometry:row?.geometry};
}
function sizeCaption(size){
 const {width,height,depth,parts,geometry,custom}=size;
 if(custom)return 'Контур · '+parts.length+' дет.';
 const shaped=parts.find(p=>kindOf(p)!=='straight'&&!['Арка','Полуарка'].includes(p.side));
 if(shaped)return shaped.side+' · '+({arch:'Арка',halfarch:'Полуарка',triangle:'Треугольная',house:'Домик'}[kindOf(shaped)]||'По деталям');
 if(geometry&&geometry!=='rectangle'){
  const shape={triangle:'Треугольный верх',house:'Верх домиком',arch:'Арка',halfarch:'Полуарка',square:'С нижним откосом'};
  return shape[geometry]||'По деталям';
 }
 if(!width||!height||parts.some(p=>p.geometry&&p.geometry!=='straight')||parts.some(p=>p.side==='Правая'&&p.length!==height))return 'По деталям';
 return [width,height,depth].filter(Boolean).join(' × ');
}
function depthCaption(size){
 const parts=size.parts||[];
 if(!parts.length||parts.every(p=>p.depth===parts[0].depth))return '';
 const label=s=>({'Левая':'Л','Правая':'П','Верхняя':'В','Нижняя':'Н'}[s]||s);
 return 'Глубины, мм · '+parts.map(p=>label(p.side)+' '+p.depth).join(' / ');
}
function kindOf(p){
 return p?.geometry||(/полуарка/i.test(p?.side)?'halfarch':/арка/i.test(p?.side)?'arch':'straight');
}
// Same edge on the editable diagram and the saved thumbnail, in clockwise order.
function edgePath(part,x,y,endX,endY,rise){
 const dx=endX-x,dy=endY-y,size=Math.hypot(dx,dy)||1;
 const offset=(part?.direction==='in'?-1:1)*rise/size;
 const point=(k,bend=0)=>[x+dx*k+dy*offset*bend,y+dy*k-dx*offset*bend].join(' ');
 const shape=kindOf(part);
 return (shape==='arch'?' Q'+point(.5,2)+' ':
  shape==='halfarch'?' Q'+point(0,1.5)+' ':
  shape==='triangle'?' L'+point(.5,1)+' ':
  shape==='house'?' L'+point(.2,.5)+' '+point(.5,1)+' '+point(.8,.5)+' ':' L')+point(1);
}
// A scaled front elevation. No user text or markup is interpolated into the SVG.
function sketch(host,size,slopes,sill,c={},large=false){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 240 160');svg.setAttribute('aria-hidden','true');
 const draw=(name,attrs)=>{
  const e=document.createElementNS(svg.namespaceURI,name);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));svg.append(e);return e;
 };
 const ratio=Math.max(.35,Math.min(2.6,(+size.width||1200)/(+size.height||1400)));
 const w=Math.min(172,112*ratio),h=w/ratio,x=120-w/2,y=80-h/2;
 const color=film=>samples.find(([code])=>film?.endsWith(' · '+code))?.[2]||'#b88a52';
 const edge=c.wall==='laminated'?color(c.film):'#ebe9df';
 const sillColor=c.brand==='LG Hausys'?color(c.sillFilm):'#d9d3c5';
 const path=(d,stroke,sw=1)=>draw('path',{d,fill:'none',stroke,'stroke-width':sw});
 if(large){
  for(let i=0;i<240;i+=16)path('M'+i+' 0v160 M0 '+i+'h240','#2b3537',.5);
 }
 if(!slopes&&sill){
  const length=+size.length||1500,depth=+size.sillDepth||300;
  const h=Math.min(84,Math.max(18,184*depth/length)),y=80-h/2;
  draw('rect',{x:28,y,width:184,height:h,rx:2,fill:sillColor,stroke:'#eee3cd','data-shape':'sill'});
  path('M28 '+(y-5)+'v-10m0 5h184m0 -5v10 M217 '+y+'h10m-5 0v'+h+'m-5 0h10','#dfb985',1.5);
  path('M29 '+(y+h-5)+'h182','#746854',1.5);
  host.replaceChildren(svg);return;
 }
 if(size.custom&&size.nodes.length>=3){
  // Use the measured contour including arcs; a disabled edge closes the glass only.
  const contour=draw('g',{'data-shape':'custom'});
  const edges=size.nodes.map((a,i)=>{
   const b=size.nodes[(i+1)%size.nodes.length],h=Math.abs(a.rise||0);
   const chord=Math.hypot(a.x-b.x,a.y-b.y);
   const r=h&&chord?chord*chord/(8*h)+h/2:0;
   return {start:'M'+a.x+' '+a.y,segment:(r?' A'+r+' '+r+' 0 '+(h>chord/2?1:0)+' '+(a.rise>0?1:0)+' ':' L')+b.x+' '+b.y,enabled:a.enabled!==false};
  });
  const glass=draw('path',{d:edges[0].start+edges.map(e=>e.segment).join('')+' Z',fill:'#30474e'});
  contour.append(glass);
  for(const e of edges)if(e.enabled)contour.append(draw('path',{d:e.start+e.segment,fill:'none',stroke:edge,'stroke-width':large?4:2,'vector-effect':'non-scaling-stroke'}));
  const bounds=()=>{const box=glass.getBBox();
   if(!box.width||!box.height)return;
   const scale=Math.min(172/box.width,112/box.height);
   contour.setAttribute('transform','translate('+(120-scale*(box.x+box.width/2))+' '+(80-scale*(box.y+box.height/2))+') scale('+scale+')');
   if(sill)draw('rect',{x:110-scale*box.width/2,y:79+scale*box.height/2,width:scale*box.width+20,height:8,rx:1,fill:sillColor});
  };
  host.replaceChildren(svg);
  if(svg.isConnected&&svg.getBoundingClientRect().width)bounds();
  else requestAnimationFrame(()=>{if(svg.isConnected)bounds();});
  return;
 }
 const g=size.geometry||'rectangle';
 const crown=['triangle','house','arch','halfarch'].includes(g)?h*.28:0;
 const left=y+crown,base=y+h,right=x+w;
 const named=side=>size.parts?.find(p=>p.side===side);
 const top=root.OtMeasurementModel.windowParts(profiles.some(([k])=>k===g)?g:'rectangle').filter(p=>p.side!=='Нижняя').slice(2);
 const edgeOf=(p,...points)=>edgePath(p,...points,p?.rise>0?Math.min(20,p.rise*h/(+size.height||1400)):17);
 const roof=top.length===2?
  edgeOf(named(top[0].side),x,left,120,y)+edgeOf(named(top[1].side),120,y,right,left):
  edgeOf(named(top[0].side)||top[0],x,left,right,left);
 const outline='M'+x+' '+base+edgeOf(named('Левая'),x,base,x,left)+roof+edgeOf(named('Правая'),right,left,right,base);
 const lower=named('Нижняя'),closed=outline+edgeOf(lower,right,base,x,base)+' Z';
 draw('path',{d:closed,fill:'#30474e',stroke:'#9baeb0','stroke-width':3,opacity:slopes?1:.4,'data-shape':g});
 // Inset glass illustrates the reveal. Never invent a sash count or redraw custom geometry.
 if(slopes&&!crown&&!size.parts?.some(p=>kindOf(p)!=='straight')){
  const inset=Math.min(9,w*.1,h*.1);
  draw('rect',{x:x+inset,y:y+inset,width:w-2*inset,height:h-2*inset,fill:'#446774',stroke:'#b4ced5','stroke-width':1.5});
  path('M'+x+' '+y+'l'+inset+' '+inset+' M'+right+' '+y+'l-'+inset+' '+inset,'#b4ced5',1.5);
 }
 path('M'+(x+w*.15)+' '+(y+h*.61)+'l'+w*.29+' '+(-h*.33)+' M'+(x+w*.26)+' '+(y+h*.62)+'l'+w*.18+' '+(-h*.2),'#7ba5b5',2.4);
 if(slopes)path(g==='square'||lower?closed:outline,edge,6);
 if(sill)draw('rect',{x:x-10,y:base-1,width:w+20,height:8,rx:1,fill:sillColor});
 if(large&&slopes&&!crown&&!size.parts?.some(p=>kindOf(p)!=='straight')){
  path('M'+x+' '+(y-5)+'v-10m0 5h'+w+'m0 -5v10 M'+(x-6)+' '+y+'h-10m5 0v'+h+'m-5 0h10','#dfb985',1.2);
 }
 host.replaceChildren(svg);
}
// The sketch and the list share these inputs. Keep inactive measurements only
// in the dialog. A straight width is not an arc length or a roof slope.
const profiles=[
 ['rectangle','Прямое','M4 23V5H28V23'],
 ['arch','Арка','M4 23V14A12 11 0 0 1 28 14V23'],
 ['house','Домик','M4 23V12L16 3 28 12V23'],
 ['halfarch','Полуарка','M4 23V19Q4 4 28 4V23'],
 ['triangle','Треугольник','M4 23V13L16 3 28 13V23M4 13H28'],
 ['square','С нижним откосом','M4 23V5H28V23Z']
];
function icon(control,d){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 32 27');svg.setAttribute('aria-hidden','true');
 path.setAttribute('d',d);svg.append(path);control.prepend(svg);
}
function profileBar(host,dims,change,title='Форма проёма',separateBottom=false){
 const bar=div(host,'ok-shape-bar');
 bar.setAttribute('role','group');bar.setAttribute('aria-label',title);
 const extra=div(host,'ok-more-shapes');
 const buttons=new Map();
 function collapse(){
  const wasOpen=!extra.hidden;
  extra.hidden=true;more.setAttribute('aria-expanded','false');
  if(wasOpen)more.focus({preventScroll:true});
  return wasOpen;
 }
 if(separateBottom)extra.style.gridTemplateColumns='1fr 1fr';
 const current=()=>separateBottom&&dims.current()==='square'?'rectangle':dims.current();
 for(const [i,[key,label,path]] of profiles.entries()){
  if(separateBottom&&key==='square')continue;
  const b=button(i<3?bar:extra,label,()=>{
   if(key!==current()){dims.select(key);change();}
   collapse();sync();
  });
  icon(b,path);buttons.set(key,b);
 }
 const more=button(bar,'Ещё',()=>{
  if(!extra.hidden)collapse();
  else{extra.hidden=false;more.setAttribute('aria-expanded','true');}
 });
 function sync(){
  const active=current();
  for(const [key,b] of buttons)b.setAttribute('aria-pressed',String(key===active));
  const other=profiles.slice(3).find(([key])=>key===active);
  more.textContent=other?({halfarch:'½ арки',triangle:'Треуг.',square:'С низом'})[active]:'Ещё';
  more.setAttribute('aria-label',other?'Ещё формы · '+other[1]:'Ещё формы');
  more.classList.toggle('ok-more-selected',!!other);
  icon(more,other?other[2]:'M7 11L16 19 25 11');
 }
 collapse();sync();
 return {bar,extra,collapse,sync,show(v){bar.hidden=!v;if(!v)collapse();}};
}
function dimensionsEntry(fields,inputs,size,quantity,previous=new Map()){
 const parts=size?.parts||[];
 let profile=size?.geometry||'rectangle';
 const options=div(fields.parentElement,'ok-dimension-options ok-kit');
 fields.after(options);
 const splitBefore=!!parts.length&&(!size.depth||[...previous.values()].some(p=>p.depth>0&&p.depth!==size.depth));
 const toggle=tick(options,'Разные глубины',splitBefore);
 const bySide=div(fields,'ok-depths');
 const splitKeys=['left','right','top','topRight','lowDepth'];
 const keys=['height','width','second','bottom','depth',...splitKeys];
 for(const k of ['second','bottom'])inputs[k]=number(fields,'');
 for(const k of splitKeys)inputs[k]=number(bySide,'');
 const sides=()=>root.OtMeasurementModel.windowParts(profile).map(p=>p.side);
 const cache=new Map([...previous,...parts.map(p=>[p.side,p])]);
 const pitched=()=>profile==='triangle'||profile==='house';
 const arc=()=>profile==='arch'||profile==='halfarch';
 const roles=()=>sides().map((side,i)=>({
  side,len:i<2?'height':i===2?'width':pitched()?'second':'bottom',
  dep:i===3&&!pitched()?'lowDepth':splitKeys[i]
 }));
 function saveFields(){
  for(const {side,len,dep} of roles())cache.set(side,{...cache.get(side),side,length:inputs[len].value,
   depth:toggle.checked||separatedBefore?inputs[dep].value:undefined});
 }
 // Only the active profile belongs in the order. The other sides live in this editor.
 function otherSides(){
  const active=new Set(sides()),drafts=new Map();
  for(const [side,p] of cache){
   if(active.has(side))continue;
   const depth=toggle.checked?(p.depth??inputs.depth.value):inputs.depth.value;
   drafts.set(side,{...p,side,length:+p.length,depth:+depth});
  }
  return drafts;
 }
 function loadFields(){
  for(const {side,len,dep} of roles()){
   const old=cache.get(side);
   inputs[len].value=old?.length||'';
   inputs[dep].value=(old?.depth??inputs.depth.value)||'';
  }
 }
 if(parts.length)loadFields();
 let separatedBefore=toggle.checked;
 const captions=()=>{
  const slopes=pitched(),roof=slopes?'Левый скат':arc()?'По дуге':'Ширина';
  return {height:['Высота',profile==='rectangle'?'Высота':'Высота боковин'],
   width:[roof,arc()?'Длина по дуге':slopes?'Длина левого ската':'Ширина'],
   second:['Правый скат','Длина правого ската'],bottom:['Низ','Длина нижнего откоса'],
   depth:['Гл. откоса','Глубина откоса'],left:['Гл. слева','Глубина слева'],right:['Гл. справа','Глубина справа'],
   top:[slopes?'Гл. лев.':arc()?'Гл. дуги':'Гл. верха',slopes?'Глубина левого ската':'Глубина сверху'],
   topRight:['Гл. прав.','Глубина правого ската'],lowDepth:['Гл. низа','Глубина снизу']};
 };
 const active=()=>['height','width',...(pitched()?['second']:profile==='square'?['bottom']:[]),
  ...(toggle.checked?roles().map(x=>x.dep):['depth'])];
 function sync(wall){
  const split=toggle.checked;
  toggle.parentElement.hidden=!wall;
  if(split&&!separatedBefore){
   for(const {dep} of roles())inputs[dep].value=inputs.depth.value;
   separatedBefore=true;
  }
  bySide.hidden=!wall||!split;
  const labels=captions(),enabled=new Set(active());
  for(const k of keys){
   const f=inputs[k],label=f.parentElement,visible=wall&&enabled.has(k);
   f.disabled=label.hidden=!visible;f.required=visible;
   const [short,long]=labels[k];
   f.setAttribute('aria-label',long+', мм');
   if(label.firstChild===f)label.prepend(document.createTextNode(''));
   label.firstChild.nodeValue=label.classList.contains('ok-dim')?short:long+', мм';
  }
  bySide.classList.toggle('ok-four',roles().length===4);
  if(quantity)quantity.parentElement.classList.toggle('ok-single',!wall||split);
 }
 function apply(row){
  const split=toggle.checked,source=new Map([...previous,...row.parts.map(p=>[p.side,p])]);
  const list=roles().map(({side,len,dep})=>({...source.get(side),side,length:+inputs[len].value,depth:+inputs[split?dep:'depth'].value}));
  const result={...row,geometry:profile,parts:list};
  const common=list.every(p=>p.depth===list[0].depth);
  if(profile!=='rectangle'||!common)result.mode='advanced';
  if(profile==='rectangle')result.width=+inputs.width.value;
  else if(profile!==row.geometry)delete result.width;
  result.height=+inputs.height.value;
  if(common)result.depth=list[0].depth;
  else delete result.depth;
  return result;
 }
 return {toggle,options,sync,apply,otherSides,keys,current:()=>profile,active:()=>active().map(k=>inputs[k]),
  select(v){saveFields();profile=v;loadFields();},
  reset(){cache.clear();profile='rectangle';toggle.checked=false;separatedBefore=false;},
  hasDepth:()=>keys.some(k=>!!inputs[k].value)||[...cache.values()].some(p=>!!(p.length||p.depth))};
}
function drawing(p,inputs,read,dimensions,size={},quantity){
 const box=div(p,'ok-drawing'),picture=div(box,'ok-picture'),events=new AbortController();
 const labels={length:'Длина подок.',sillDepth:'Гл. подок.'};
 const places=[];
 for(const key of [...(dimensions?.keys||[]),'length','sillDepth']){
  const input=inputs[key];if(!input)continue;
  const label=input.parentElement,slot=document.createComment(key);
  label.before(slot);
  if(label.firstChild===input)label.prepend(document.createTextNode(''));
  const title=input.getAttribute('aria-label')||label.firstChild.textContent;
  input.setAttribute('aria-label',title);
  input.placeholder='—';
  input.addEventListener('input',refresh,{signal:events.signal});
  places.push({key,input,label,slot,title});
 }
 function display(show){
  box.hidden=!show;
  for(const {key,input,label,slot,title} of places){
   if(show){
    label.classList.add('ok-dim','ok-'+key);box.append(label);
    if(labels[key])label.firstChild.nodeValue=labels[key];
   }else{
    label.classList.remove('ok-dim','ok-'+key);slot.after(label);
    label.firstChild.nodeValue=title;
   }
  }
  refresh();
 }
 const sequence=()=>[...places.map(v=>v.input),quantity].filter(i=>i&&!i.disabled&&!i.parentElement.hidden);
 for(const input of [...places.map(v=>v.input),quantity].filter(Boolean)){
  input.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.isComposing)return;
   e.preventDefault();e.stopPropagation();
   if(!input.reportValidity())return;
   const list=sequence(),next=list[list.indexOf(input)+1];
   if(next){next.focus();next.select();}else input.blur();
  },{signal:events.signal});
  input.addEventListener('focus',()=>input.select(),{signal:events.signal});
 }
 function refresh(){
  const {slopes,sill,choice}=read();
  for(const {key,label} of places){
   if(key==='length'||key==='sillDepth')label.hidden=!sill;
   if(!box.hidden&&key==='length')label.firstChild.nodeValue=slopes?labels.length:'Длина';
   if(!box.hidden&&key==='sillDepth')label.firstChild.nodeValue=slopes?labels.sillDepth:'Глубина';
  }
  const visible=sequence();
  visible.forEach((f,i)=>f.enterKeyHint=i+1<visible.length?'next':'done');
  if(box.hidden)return;
  box.classList.toggle('has-sill',sill);
  box.classList.toggle('ok-only-sill',!slopes);
  const geometry=dimensions?.current()||size.geometry;
  const pitched=['house','triangle'].includes(geometry);
  box.classList.toggle('ok-split',slopes&&!!dimensions?.toggle.checked);
  box.classList.toggle('ok-pitched',slopes&&pitched&&!!dimensions);
  box.classList.toggle('ok-low',slopes&&geometry==='square'&&!!dimensions);
  const width=pitched?+inputs.width?.value + +inputs.second?.value:['arch','halfarch'].includes(geometry)?null:inputs.width?.value??size.width;
  sketch(picture,{...size,parts:dimensions&&geometry!==size.geometry?[]:size.parts,geometry,width,height:inputs.height?.value??size.height,
   length:inputs.length?.value,sillDepth:inputs.sillDepth?.value},slopes,sill,choice,true);
 }
 return {box,refresh,display,detach(){events.abort();display(false);for(const {slot} of places)slot.remove();}};
}
// The 'square' profile is the existing four-sided measurement. A sill has
// separate dimensions and is never projected as another slope.
function bottomPicker(pair,initial,standalone,apply){
 const entries=[['slopes','Без отделки'],['both','Подоконник'],['square','Нижний откос']];
 if(standalone)entries.push(['sill','Только подоконник']);
 if(initial==='conflict')entries.unshift(['conflict','Выберите низ']);
 const field=option(pair,'Низ окна',entries,initial);
 const lower=[...field.options].find(o=>o.value==='square');
 if(initial==='conflict')field.options[0].disabled=true;
 field.onchange=()=>apply(field.value);
 return {field,show(value,canSwitch,lowerActive){
  field.value=value;
  lower.disabled=!canSwitch&&!lowerActive;
  for(const opt of field.options)if(['both','slopes'].includes(opt.value))opt.disabled=!canSwitch&&lowerActive;
  field.parentElement.style.gridColumn=value==='sill'?'1 / -1':'';
 }};
}
function quick({db,order,form,fields,width,height,depth,quantity,refresh,initialKind,initialShape}){
 const enabled=model.canEdit(db,order);
 const controls=div(form,'ok-kit');form.insertBefore(controls,fields);
 const kindSection=div(controls,'ok-kind');
 kindSection.hidden=!enabled;
 const units=el(form.previousElementSibling,'small','мм','ok-units');
 form.previousElementSibling.querySelector('h3').after(units);
 const kinds=div(kindSection,'ok-pair');
 kinds.setAttribute('role','group');kinds.setAttribute('aria-label','Отделка окна');
 let kind=enabled&&['both','sill'].includes(initialKind)?initialKind:'slopes';
 let advancedBottom=false;
 const hasWall=()=>kind!=='sill',hasSill=()=>!advancedBottom&&(kind==='sill'||kind==='both');
 const focus=()=>(hasWall()?height:length).focus();
 const bottom=bottomPicker(kinds,kind,true,value=>{
  if(value==='square'||dimensions.current()==='square')dimensions.select(value==='square'?'square':'rectangle');
  kind=value==='square'?'slopes':value;
  sync();
 });
 const countLabel=quantity.parentElement.firstChild;
 if(!enabled)el(controls,'small','Подоконники можно ввести в черновике без утверждённого КП и операций.');
 const views=div(controls,'ok-view-switch');
 const plan=button(views,'',()=>mode(true)),list=button(views,'',()=>mode(false));
 for(const [v,t,path] of [[plan,'Эскиз','M5 22V5H27V22ZM16 5V22M3 23H29'],[list,'Список','M4 6H6M4 13H6M4 20H6M11 6H28M11 13H28M11 20H28']]){
  v.setAttribute('aria-label',t);v.title=t;icon(v,path);
 }
 units.after(views);views.classList.add('ok-kit');
 plan.dataset.sketchView='';
 const extras=div(form,'ok-kit');fields.after(extras);
 const sillFields=div(extras,'ok-pair ok-sill');
 const length=number(sillFields,'Длина подоконника, мм'),sillDepth=number(sillFields,'Глубина подоконника, мм');
 const info=el(extras,'details','','ok-fold');
 const saved=el(extras,'details','','ok-fold ok-notebook');
 function lines(source){
  saved.replaceChildren();saved.hidden=true;
  if(!enabled)return;
  try{
   const {groups}=model.getDraft(source,order.id);
   const count=groups.reduce((n,g)=>n+g.items.length,0);
   if(!count)return;
   saved.hidden=false;
   el(saved,'summary','В заказе · '+count+' шт.');
   // Combine consecutive numbers within one type only. Keep sill exceptions and gaps visible.
   for(const g of groups){
    const size=openingDimensions(g.row);
    const slopes=g.row?[sizeCaption(size),depthCaption(size)].filter(Boolean).join(' · '):'';
    const runs=[];
    for(const i of [...g.items].sort((a,b)=>a.no-b.no)){
     const sill=i.sill?'Под. '+i.sill.length+' × '+i.sill.depth:'';
     const last=runs.at(-1);
     if(last&&last.to+1===i.no&&last.sill===sill)last.to=i.no;
     else runs.push({from:i.no,to:i.no,sill});
    }
    for(const {from,to,sill} of runs){
     const line=el(saved,'p');
     el(line,'strong','№'+from+(from===to?'':'–'+to));
     el(line,'span',[slopes,sill].filter(Boolean).join(' / '));
    }
   }
  }catch(error){saved.hidden=false;el(saved,'summary',error.message);}
 }
 lines(db);
 const label=el(info,'summary','Шов и настройки');
 let initial=model.inherited(db,order.id);
 let inAdvanced=false;
 let options=picker(info,initial,false,sync,kinds);
 const persist=tick(info,'Для следующих замеров заказа');
 const choices=()=>JSON.stringify([persist.checked,...options.values()]);
 let originalChoices=choices();
 const state=()=>({slopes:hasWall(),sill:hasSill(),choice:options.read(false)});
 const inputs={width,height,depth,length,sillDepth};
 const dimensions=dimensionsEntry(fields,inputs,null,quantity);
 if(enabled&&initialShape)dimensions.select(initialShape);
 const profiles=enabled?profileBar(controls,dimensions,sync,undefined,true):null;
 const switcher=profiles?.bar||div(controls,'ok-pair ok-tabs');
 const frame=drawing(controls,inputs,state,dimensions,{},quantity);
 dimensions.toggle.onchange=sync;
 const countBox=div(form,'ok-sketch-meta ok-kit');
 extras.before(countBox);
 const countSlot=document.createComment('quantity');
 quantity.parentElement.before(countSlot);
 function mode(show){
  list.setAttribute('aria-pressed',String(!show));plan.setAttribute('aria-pressed',String(show));
  fields.hidden=sillFields.hidden=show;
  if(show)countBox.append(dimensions.options,quantity.parentElement);
  else{fields.after(dimensions.options);countSlot.after(quantity.parentElement);}
  countBox.hidden=!show;
  frame.display(show);sync();
 }
 const wallInputs=dimensions.active;
 function sync(){
  const wall=hasWall(),pane=hasSill();
  const profile=dimensions.current();
  bottom.show(profile==='square'?'square':kind,['rectangle','square'].includes(profile),profile==='square');
  dimensions.sync(wall);profiles?.show(wall);profiles?.sync();
  for(const i of [length,sillDepth]){i.required=pane;i.disabled=!pane;}
  if(countLabel?.nodeType===Node.TEXT_NODE)countLabel.nodeValue=wall?'Одинаковых окон, шт.':'Одинаковых подоконников, шт.';
  quantity.setAttribute('aria-label',countLabel.nodeValue);
  if(!frame.box.hidden)countLabel.nodeValue=wall?'Шт.':'Количество';
  sillFields.hidden=!pane||!frame.box.hidden;info.hidden=!enabled;
  countBox.classList.toggle('ok-count-only',!wall);
  options.show(wall,pane);
  label.textContent=wall?'Шов и настройки':'Настройки';
  if(!inAdvanced){frame.refresh();refresh();}
 }
 mode(enabled);
 return {
  hasWall,hasSill,sillMetres:()=>hasSill()?Number(length.value)*Number(quantity.value)/1000:0,
  sillDimensions:()=>hasSill()?[{length:Number(length.value),depth:Number(sillDepth.value),count:Number(quantity.value)}]:[],
  focus:()=>frame.box.hidden?focus():plan.focus({preventScroll:true}),switcher,
  geometry:dimensions.apply,otherSides:dimensions.otherSides,collapse:()=>profiles?.collapse(),
  ready:()=>wallInputs().every(i=>!!i.value),
  firstMissing:()=>[...(hasWall()?wallInputs():[]),...(hasSill()?[length,sillDepth]:[])].find(i=>!(+i.value>0)),
  changed:()=>choices()!==originalChoices||dimensions.current()!=='rectangle',
  hasInput:()=>!!(length.value||sillDepth.value||dimensions.hasDepth()),
  hasChoice:()=>Object.values(options.read(false)).some(Boolean),
  mountAdvanced(host){
   inAdvanced=true;frame.detach();sillFields.hidden=!hasSill();
   const panel=el(host,'section','','ok-kit ok-advanced-opening');
   panel.setAttribute('aria-label','Комплектация нового проёма');
   const select=option(panel,'Низ окна',[['slopes','Без отделки'],['both','Подоконник'],['square','Нижний откос']],kind);
   const fourth=select.options[2];
   panel.append(sillFields);options.attach(panel);panel.append(info);
   function update(){
    select.value=advancedBottom?'square':kind;
    select.disabled=advancedBottom;fourth.hidden=!advancedBottom;
    const visible=hasSill();
    sillFields.hidden=!visible;
    for(const input of [length,sillDepth]){
     input.disabled=input.parentElement.hidden=!visible;input.required=visible;
    }
    options.show(true,visible);
    if(view.jump)view.jump.hidden=!visible;
   }
   select.onchange=()=>{kind=select.value;update();};
   const view={panel,first:length,missing:()=>hasSill()&&[length,sillDepth].find(i=>!(+i.value>0)),
    sync(row){advancedBottom=model.hasLowerSlope(row);update();}
   };
   return view;
  },
  data(){
   const choice=options.read(),size=hasSill()?{length:+length.value,depth:+sillDepth.value}:null;
   if(size&&!(size.length>0&&size.depth>0))throw Error('Заполните оба размера подоконника');
   return {size,choice,defaults:persist.checked?choice:null,needed:!!(size||Object.values(choice).some(Boolean)||persist.checked)};
  },
  clear(source){
   lines(source);
   for(const i of Object.values(inputs))i.value='';
   dimensions.reset();profiles?.collapse();quantity.value='1';
   if(persist.checked)initial={...initial,...options.read(false)};
   // New measurement, new cache. Only explicitly retained choices should carry over.
   options.dispose();options=picker(info,initial,false,sync,kinds);
   info.append(persist.parentElement);
   originalChoices=choices();info.open=false;sync();focus();
  }
 };
}
function board({db,order,commit,isCurrent,addWindow,editSills,editGeometry,protectDraft,finishMeasurement,initialOpening,canEditOrder}){
 const dialog=el(document.body,'dialog','','ok-board ok-kit');
 dialog.setAttribute('aria-label','Комплектация');
 el(dialog,'style',`
 dialog.ok-board[open]:has(.kg-focus){height:fit-content;max-height:min(100dvh,940px);border-radius:16px}
 dialog.ok-board[open]:has(.kg-focus)::backdrop{background:#090c0de8}
 dialog.ok-board .kg-focus{display:flex;align-items:baseline;gap:8px;justify-content:space-between;margin:9px 2px 6px}
 dialog.ok-board .kg-focus strong{font-size:clamp(15px,4.6vw,18px);font-weight:600;line-height:1.3}
 dialog.ok-board .kg-focus small{white-space:nowrap;font-size:12px}
 dialog.ok-board .kg-preview{margin:5px 0;padding:2px 0;background:#142022;border:1px solid #3c5050;border-radius:12px}
 dialog.ok-board .kg-preview svg{height:clamp(124px,24dvh,192px)}
 dialog.ok-board .kg-work:empty{display:none}
 dialog.ok-board .kg-work:not(:empty){margin:8px 0;display:grid;gap:5px}
 dialog.ok-board .kg-work>button{width:100%}
 dialog.ok-board .kg-spec{background:#1d2223;border-radius:10px;padding:0 10px;margin-top:8px}
 dialog.ok-board .kg-spec .ok-line{min-height:36px;border-top:1px solid #333a3c;cursor:auto}
 dialog.ok-board .kg-spec .ok-line span:last-child{text-align:right}
 dialog.ok-board .kg-spec summary{min-height:44px}
 dialog.ok-board .kg-spec .kg-part{display:flex;justify-content:space-between;align-items:baseline;gap:7px;line-height:1.5;margin:0;padding:4px 0}
 dialog.ok-board .kg-spec .kg-part:last-child{padding-bottom:10px}
 dialog.ok-board .kg-spec .kg-part span:last-child{white-space:nowrap}
 dialog.ok-board .ok-caption .kg-shared{display:none}
 dialog.ok-board .kg-read:after{content:'›';color:var(--ochre);font-size:18px}
 dialog.ok-board .kg-static{color:#c1cac9;margin:0 3px 5px}
 dialog.ok-board .kg-steps{margin:0}
 dialog.ok-board .kg-steps button{color:var(--ochre);background:#262a2b}
 `);
 const header=el(dialog,'header'),back=button(header,'‹',()=>dialog.close());
 back.setAttribute('aria-label','Назад к заказу');
 const title=div(header,'');el(title,'small',order.name);
 const heading=el(title,'h3','Комплектация');
 const main=el(dialog,'main'),footer=el(dialog,'footer');
 const status=el(footer,'p','','ok-error');status.setAttribute('role','alert');
 const hint=el(footer,'p','','ok-pending');hint.setAttribute('role','status');
 const actions=div(footer,'ok-pair');
 const mayEdit=(source,owner)=>model.canEdit(source,owner)&&(!canEditOrder||canEditOrder(owner));
 let id=order.id,editable=mayEdit(db,order);
 let work=db,selection=new Set(),pending=false,listMode=false,folded=false,editing=false,scroll=0;
 let currentDraft,editDirty,stopWatching,initialResolved;
 const defaultName=name=>!name||/^(?:Окно|Тип|Проём)\s*№?\s*\d+$/i.test(String(name).trim());
 const closed=new Set();
 function finish(){
  pending=false;
  finishMeasurement(dialog);
 }
 const close=protectDraft(dialog,()=>editing?!!editDirty?.():pending,{
  close:finish,
  title:'Изменения не сохранены',stay:'Продолжить правку',cancel:'Отменить правки',
  note:()=>editing?'Правки этой карточки будут отменены. Остальные проёмы сохранятся в списке.':
   'При выходе все изменения в списке будут отменены. Чтобы записать их в заказ, вернитесь и нажмите «Сохранить».',
  discard:()=>editing?gallery():finish()
 });
 let choosing=false,closeShapes;
 const checkDraft=dialog.otCanLeave;
 dialog.otCanLeave=()=>{
  if(editing&&closeShapes?.())return false;
  if(!editing&&choosing){selection.clear();choosing=false;scroll=main.scrollTop;gallery();return false;}
  if(!checkDraft())return false;
  if(editing){gallery();return false;}
  return true;
 };
 back.onclick=close;
 function openOther(open){
  const go=()=>{dialog.close();open();};
  if(checkDraft(go))go();
 }
 function reset(t){
  stopWatching?.();stopWatching=null;
  footer.hidden=false;actions.classList.remove('ok-single-action','kg-steps');
  main.replaceChildren();actions.replaceChildren();status.textContent='';heading.textContent=t;main.scrollTop=0;
 }

 const findOrder=(key=id)=>work.orders.find(o=>String(o.id)===String(key));
 dialog.otSketchSource=()=>{
  if(pending||editing&&editDirty?.())throw Error('Сначала сохраните изменения в заказе.');
  if(isCurrent&&!isCurrent())throw Error('Карточка изменилась. Откройте заказ заново.');
  return {db:work,order:findOrder()};
 };
 const paper=button(header,'Лист замера',()=>{
  try{
   const args=dialog.otSketchSource();
   root.OtSketchDocumentBridge.preview(args.db,args.order);
  }catch(e){status.textContent=e.message;footer.hidden=false;}
 },'ok-link kg-paper');
 let mode='types',filter='all',autoFold=true;
 const remember=()=>{selection.clear();choosing=false;filter='all';scroll=0;closed.clear();autoFold=true;};
 const switchTo=(project,nextDraft)=>{
  id=project.id;editable=mayEdit(work,project);currentDraft=nextDraft;remember();listMode=false;
  title.querySelector('small').textContent=projectName(project);
 };
 function projectName(o){
  const chain=[o.name],seen=new Set([String(o.id)]);
  while(o.parent!=null){
   o=findOrder(o.parent);
   if(!o||seen.has(String(o.id)))break;
   seen.add(String(o.id));if(o.parent!=null)chain.unshift(o.name);
  }
  return chain.join(' / ');
 }
 function metrics(groups){
  const rows=groups.filter(g=>g.row);
  const n=rows.reduce((s,g)=>s+g.items.length,0);
  const sills=groups.filter(g=>!g.row).reduce((s,g)=>s+g.items.length,0);
  if(!n)return sills?'Подоконники · '+sills:'Нет замеров';
  let text='Окна · '+n;
  try{
   const total=rows.flatMap(g=>root.OtMeasurementModel.specification(g.row,root.OtMeasureGeometry.expand)).reduce((s,p)=>s+p.linear,0);
   if(Number.isFinite(total)&&total>0)text+='  ·  '+total.toLocaleString('ru-RU',{maximumFractionDigits:3})+' п.м.';
  }catch{ text+=' · проверьте замер'; }
  return text+(sills?' · Под. '+sills:'');
 }
 const finishOf=(row,item)=>item.choice.wall||row?.cuttingMaterial||row?.finish||'';
 const wallKey=(row,item)=>['white','laminated'].includes(finishOf(row,item))?finishOf(row,item):'';
 function watchHold(b,items){
  if(choosing||!editable)return;
  let timer,x,y,held=false;
  const cancel=()=>clearTimeout(timer);
  b.addEventListener('pointerdown',e=>{
   cancel();if(!e.isPrimary||e.button!==0)return;
   x=e.clientX;y=e.clientY;held=false;
   timer=setTimeout(()=>{
    if(!b.isConnected)return;
    held=true;choosing=true;for(const item of items)selection.add(item.id);
    scroll=main.scrollTop;gallery();
   },500);
  });
  b.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)cancel();});
  for(const name of ['pointerup','pointercancel','pointerleave','lostpointercapture'])b.addEventListener(name,cancel);
  b.addEventListener('click',e=>{if(held){e.stopImmediatePropagation();e.preventDefault();}},true);
  b.oncontextmenu=e=>e.preventDefault();
 }
 function finishByProject(){
  let plan;
  try{
   plan=root.projectWindowFinishPlan(work,id);
   if(!plan.projects.length)throw Error('Сначала добавьте проёмы.');
  }catch(e){footer.hidden=false;status.textContent=e.message;return;}
  scroll=main.scrollTop;closeShapes=null;editing=true;
  paper.hidden=true;header.classList.add('kg-no-export');
  reset('Ламинация и декор');back.setAttribute('aria-label','К списку проёмов');
  const projectLabel=key=>projectName(findOrder(key));
  const scopes=plan.projects.map(({id:key},i)=>['p'+i,projectLabel(key)]);
  const local=plan.projects.findIndex(p=>p.id===String(id));
  const filters=div(main,'ok-options');
  const owner=option(filters,'Подпроект',[['','Все проекты с общими типами'],...scopes],
   local<0?'':scopes[local][0]);
  owner.parentElement.hidden=scopes.length===1;
  const ownerId=()=>owner.value?plan.projects[owner.selectedIndex-1].id:null;
  if(scopes.length===1){
   owner.value=scopes[0][0];
   if(local<0)el(main,'strong',scopes[0][1]);
  }
  const type=option(filters,'Тип окна',[],'');
  const coverage=el(main,'details','','ok-fold');
  const overview=el(coverage,'summary');
  const where=div(coverage,'ok-note');
  const picks=picker(main,{},true,()=>{status.textContent='';});
  editDirty=()=>!!Object.keys(picks.read(false)).length;
  button(actions,'Отмена',gallery);
  const selected=()=>plan.preview(ownerId(),type.value||null);
  const apply=button(actions,'Применить',()=>{
   try{
    const patch=picks.read();
    if(!Object.keys(patch).length)throw Error('Выберите отделку для изменения');
    const next=selected().apply(patch);
    if(next===work)throw Error('Эта отделка уже выбрана');
    work=next;currentDraft=null;pending=true;remember();
    if(ownerId()!==String(id))mode='projects';
    gallery();
   }catch(e){status.textContent=e.message;}
  },'ok-primary');
  function showScope(){
   const {slopes,sills,targets}=selected();
   const locked=targets.filter(t=>t.locked);
   overview.textContent=[slopes?'Откосы · '+slopes:'',sills?'Подоконники · '+sills:''].filter(Boolean).join(' / ');
   coverage.hidden=!targets.length;
   where.replaceChildren();
   for(const target of targets){
    el(where,'small',projectLabel(target.id)+' · № '+target.numbers.join(', ')+(target.locked?' · только просмотр':''));
   }
   picks.show(!!slopes,!!sills);
   status.textContent='';
   hint.textContent=!targets.length?'В подпроекте нет этого типа. Выберите другой.':
    locked.length?'Есть проекты только для просмотра · '+locked.length:'Размеры сохранятся. Выбор заменит прежнюю отделку.';
   apply.disabled=!!locked.length||!targets.length;
   apply.textContent='Применить · '+targets.reduce((n,t)=>n+t.numbers.length,0);
  }
  function showTypes(){
   const types=plan.options(ownerId()),old=type.value;
   type.replaceChildren(new Option('Все типы',''),...types.map(([key,name])=>new Option(name,key)));
   if(old){
    if(!types.some(([key])=>key===old)){
     const missing=new Option('Выберите тип окна','missing');
     missing.disabled=true;type.add(missing);type.value=missing.value;
    }else type.value=old;
   }
   type.parentElement.hidden=types.length<2&&type.value!=='missing';
   showScope();
  }
  owner.onchange=showTypes;type.onchange=showScope;showTypes();
 }
 function gallery(){
  editing=false;editDirty=null;reset('Комплектация');back.setAttribute('aria-label','Назад к заказу');
  hint.textContent=pending?'Изменения ещё не записаны в заказ':'';
  const draft=currentDraft??=model.getDraft(work,id),{groups,other}=draft;
  const all=groups.flatMap(g=>g.items);

  title.querySelector('small').textContent=projectName(findOrder());
  const visible=(row,item)=>mode!=='windows'||filter==='all'||filter===wallKey(row,item);
  const shown=groups.flatMap(g=>g.items.filter(i=>visible(g.row,i)));
  const projectMode=mode==='projects',windows=mode==='windows';
  const projects=model.projectChoices(work,id);
  if(autoFold){
   folded=all.length>8;
   if(folded)groups.forEach(g=>closed.add(g.items[0].id));
   autoFold=false;
  }
  const paperCount=groups.reduce((n,g)=>n+(g.row?g.items.length:0),0);
  paper.hidden=!paperCount;
  paper.setAttribute('aria-label','Лист замера');
  paper.textContent='Лист замера';
  if(projects.length&&paperCount)el(paper,'small','В листе · '+paperCount);
  paper.disabled=pending;
  paper.title=pending?'Сначала сохраните изменения':'Лист текущего проекта';
  header.classList.toggle('kg-no-export',pending||!paperCount);
  const controls=div(main,'ok-pair ok-tabs kg-tabs');
  for(const [name,value] of [['По типам','types'],['Окна','windows'],['Подпроекты','projects']]){
   const b=button(controls,name,()=>{
    if(choosing&&value===mode&&!listMode)return;
    mode=value;listMode=false;filter='all';scroll=0;gallery();
   });
   b.setAttribute('aria-pressed',String(mode===value));
  }
  const summary=div(main,'kg-summary');
  const filtered=windows&&filter!=='all';
  const filterNames=[['white','Белые'],['laminated','Ламинация'],['','Не задано']];
  const shownText=filtered?filterNames.find(([key])=>key===filter)[1]+' · '+shown.length+' из '+all.length:metrics(groups);
  el(summary,'strong',shownText);
  if(mode==='types'&&groups.some(g=>g.row))el(summary,'small','Ш × В × Г, мм','kg-units');
  if(windows&&all.length&&!choosing){
   const filters=div(main,'kg-filters');
   for(const [key,name] of filterNames){
    const n=groups.reduce((s,g)=>s+g.items.filter(i=>wallKey(g.row,i)===key).length,0);
    const f=button(filters,name+' · '+n,()=>{filter=filter===key?'all':key;scroll=0;gallery();});
    f.setAttribute('aria-pressed',String(filter===key));f.disabled=!n;
   }
  }

  if(!editable)el(main,'small','Замеры доступны для просмотра.','kg-static');
  if(!all.length&&!projectMode)el(main,'p','Добавьте замер или задайте комплектацию для следующих окон.','ok-note');
  const toolbar=div(main,'ok-line ok-select');
  const select=editable&&all.length?button(toolbar,choosing?'Снять выбор':'Выбрать',()=>{
   choosing=!choosing;if(!choosing)selection.clear();scroll=main.scrollTop;gallery();
  },'ok-link'):null;
  select?.setAttribute('aria-pressed',String(choosing));
  if(editable&&!choosing&&!filtered&&(all.length||projects.length))
   button(toolbar,'Отделка',finishByProject,'ok-link').title='Ламинация и декор по типу и подпроекту';
  if(all.length&&!projectMode)button(toolbar,listMode?'Эскизы':'Список',()=>{listMode=!listMode;scroll=0;gallery();},'ok-link');
  toolbar.hidden=!toolbar.childElementCount;
  const checks=[];
  function mark(p,items,t){
   if(!choosing)return;
   const i=tick(p,t);checks.push({i,items});
   i.onchange=()=>{for(const item of items)i.checked?selection.add(item.id):selection.delete(item.id);sync();};
   i.disabled=!editable;
  }
  if(all.length){
   mark(toolbar,shown,'Все · '+shown.length);
   if(!choosing&&!listMode&&!windows&&!projectMode&&groups.some(g=>g.items.length>1))button(toolbar,folded?'Развернуть':'Свернуть',()=>{
    folded=!folded;closed.clear();if(folded)groups.forEach(g=>closed.add(g.items[0].id));gallery();
   },'ok-link');
  }
  function open(items,row){
   scroll=main.scrollTop;edit(draft,items,row);
  }
  function thumb(p,row,item,group=false){
   const holder=div(p,'ok-thumb');
   sketch(holder,{...openingDimensions(row),length:item.sill?.length,sillDepth:item.sill?.depth},!!row,!!item.sill,group?{}:{...item.choice,wall:finishOf(row,item)});
  }
  function entry(parent,row,item,mini=false,remote=null,typeLabel=''){
   const line=div(parent,'ok-entry'+(mini?' kg-mini':''));
   if(!remote)mark(line,[item],'№'+item.no);
   const b=button(line,'',()=>{
    if(remote){switchTo(remote.project,remote.draft);edit(remote.draft,[item],row);}
    else if(choosing)line.querySelector('input').click();
    else open([item],row);
   },'ok-item');
   if(!choosing)el(b,'strong','№'+item.no,'ok-number');
   const c=item.choice,s=item.sill,size=openingDimensions(row);
   if(!listMode&&(mini||!choosing))thumb(b,row,item);
   const caption=div(b,'ok-caption');
   if(typeLabel){
    b.classList.add('ok-type-name');
    if(row)el(caption,'small',typeLabel);
   }
   const dims=row?sizeCaption(size):'';
   // The type header already carries the shared dimensions. Keep them in
   // each accessible name, without repeating a line per physical window.
   const shared=!editable&&mode==='types'&&!typeLabel&&row?'kg-shared':'';
   if(!editable&&!mini)b.classList.add('kg-read');
   if(dims)el(caption,'strong',dims,shared);
   if(depthCaption(size))el(caption,'small',depthCaption(size),shared);
   if(s)el(caption,'strong','Под. '+s.length+' × '+s.depth);
   const inherited=!c.wall&&(row?.cuttingMaterial||row?.finish);
   const wallLabel=inherited==='laminated'?'Ламинация по типу':inherited==='white'?'Белые по типу':'';
   const finish=brief(c,!!row,!!s).replace('Откосы · не выбрано',wallLabel||'Откосы · не выбрано');
   if(wallLabel||c.wall||c.brand)el(caption,'small',finish);
   if(!remote){if(choosing)checks.at(-1).button=b;else watchHold(b,[item]);}
   if(mini)line.dataset.wall=wallKey(row,item)||'unset';
   b.setAttribute('aria-label','Проём №'+item.no+' · '+[...caption.children].map(c=>c.textContent).join(' · '));
  }

  function drawProjects(){
   const active=findOrder();
   const projectList=[active,...projects.map(p=>findOrder(p.id))];
   const aggregate=[];
   let incomplete=false;
   for(const project of projectList){
    const here=project===active;
    if(choosing&&!here)continue;
    const card=el(main,'section','','ok-type kg-project');
    if(here)card.classList.add('kg-current');
    const label=projectName(project);
    let source;
    try{source=here?draft:model.getDraft(work,project.id);}
    catch(e){el(card,'strong',label);el(card,'p',e.message,'ok-error');incomplete=true;continue;}
    aggregate.push(...source.groups);
    const link=button(card,'',()=>{
     if(here){mode='types';scroll=0;gallery();return;}
     switchTo(project,source);gallery();
    },'kg-project-title');
    const h=div(link,'');el(h,'strong',label);if(projects.length&&!choosing)el(h,'small',metrics(source.groups));
    el(link,'span',here?'Открыто':'Открыть');
    if(project.parent==null&&projects.length)el(card,'small','Без подпроекта','kg-root');
    const tiles=div(card,'kg-grid');
    for(const g of source.groups)for(const item of g.items)entry(tiles,g.row,item,true,here?null:{project,draft:source});
   }
   if(!choosing&&projects.length)summary.firstChild.textContent=incomplete?'Проверьте замеры проектов':'Всего · '+metrics(aggregate);
   if(!projects.length&&editable)el(main,'p','Откройте проём или выберите несколько. В поле «Подпроект» можно создать новый.','ok-note');
  }
  function drawWindows(){
   const deck=div(main,listMode?'kg-list':'kg-grid');
   const rows=groups.flatMap(g=>g.items.filter(i=>visible(g.row,i)).map(i=>({i,row:g.row})));
   for(const {i,row} of rows.sort((a,b)=>a.i.no-b.i.no))entry(deck,row,i,!listMode);
  }
  if(projectMode)drawProjects();else if(windows)drawWindows();else groups.forEach(({row,items},index)=>{
   const section=el(main,'section','','ok-type');
   const first=items[0],key=first.id,collapsed=!listMode&&closed.has(key);
   const name=row?.name||'Подоконники';
   const type=row?'Тип '+(draft.numbers[row.id]??index+1):'Подоконники';
   const custom=row&&!defaultName(name);
   if(items.length===1&&(!listMode||!editable)&&!choosing){
    entry(section,row,first,false,null,custom?type+' · '+name:type);return;
   }
   const bar=div(section,'ok-line');
   const fold=button(bar,'',()=>{
    if(choosing){bar.querySelector('input').click();return;}
    if(listMode){if(editable)open(items,row);return;}
    collapsed?closed.delete(key):closed.add(key);folded=closed.size>0;
    scroll=main.scrollTop;gallery();
   },'ok-type-name');
   if(!listMode)thumb(fold,row,first,items.some(i=>wallKey(row,i)!==wallKey(row,first)||i.choice.film!==first.choice.film));
   const label=div(fold,'');
   el(label,'strong',type+' · '+items.length+' шт.');
   const size=openingDimensions(row);
   el(label,'small',row?sizeCaption(size):first.sill.length+' × '+first.sill.depth);
   if(row&&depthCaption(size))el(label,'small',depthCaption(size));
   if(custom)el(label,'small',name,'kg-desc');
   if(row&&(collapsed||listMode)&&!choosing){
    const walls=new Set(items.map(item=>wallKey(row,item)==='laminated'?item.choice.film||'Ламинация':wallKey(row,item)==='white'?'Белые':''));
    const detail=walls.size>1?'Разная отделка':walls.values().next().value;
    if(detail)el(label,'small',detail,'kg-finish');
   }
   if(!listMode&&!choosing){
    fold.setAttribute('aria-expanded',String(!collapsed));
    el(fold,'span','','kg-chevron').setAttribute('aria-hidden','true');
   }
   watchHold(fold,items);
   mark(bar,items,'Тип');
   if(listMode&&!editable)fold.disabled=true;
   if(listMode&&!choosing&&editable){
    el(fold,'span','›').setAttribute('aria-hidden','true');
    return;
   }
   if(collapsed&&editable&&!choosing){
    const change=button(bar,'',()=>open(items,row),'kg-edit');
    change.setAttribute('aria-label','Изменить '+type.toLowerCase()+' · '+items.length+' шт.');
    change.title='Откосы, подоконник и подпроект';
    icon(change,'M6 23l5.5-1.3L26 7.2a2 2 0 0 0 0-3l-1.4-1.4a2 2 0 0 0-3 0L7.1 17.3 6 23zM19 5.5l4.4 4.4');
   }
   if(!collapsed){
    if(!listMode&&items.length>1&&editable&&!choosing)button(section,'Изменить весь тип',()=>open(items,row),'ok-link kg-type-action');
    const mini=items.length>4&&!listMode;
    const holder=mini?div(section,'kg-grid'):section;
    items.forEach(item=>entry(holder,row,item,mini));
   }
  });
  if(other.length&&String(id)===String(order.id)){
   const legacy=el(main,'details','','ok-fold');
   el(legacy,'summary','Без привязки · подоконники '+other.reduce((n,s)=>n+s.count,0)+' шт.');
   other.forEach(s=>el(legacy,'p',s.label+' · '+s.material+' · '+s.length+' × '+s.depth+' · '+s.count+' шт.'));
   button(legacy,'Открыть подоконники',()=>openOther(editSills));
  }
  const newActions=div(main,'ok-pair kg-add');
  if(!order.archived&&String(id)===String(order.id))button(newActions,'＋ Новый замер',()=>openOther(addWindow),'ok-primary');
  if(editable)button(newActions,'Для новых окон…',()=>open([],null),'ok-link');
  newActions.hidden=choosing||!newActions.childElementCount;
  const apply=button(actions,'',()=>{
   const selected=all.filter(i=>selection.has(i.id));
   open(selected,selected.length===1?groups.find(g=>g.items.includes(selected[0])).row:null);
  });
  const save=button(actions,'Сохранить',()=>{
   try{if(work!==db)commit(work,initialResolved);finish();}catch(e){status.textContent=e.message;}
  },'ok-primary');
  function sync(){
   for(const {i,items,button} of checks){
    const checked=items.filter(item=>selection.has(item.id)).length;
    i.checked=checked===items.length;i.indeterminate=checked>0&&!i.checked;
    button?.setAttribute('aria-pressed',String(i.checked));
   }
   apply.textContent=selection.size?'Изменить · '+selection.size:'Выберите проёмы';
   apply.disabled=!editable||!selection.size;save.disabled=!pending;
   apply.hidden=!choosing;save.hidden=!pending;
   actions.classList.toggle('ok-single-action',!choosing||!pending);
   footer.hidden=editable&&!pending&&!choosing;
  }
  sync();
  if(!editable&&!pending){actions.replaceChildren();actions.classList.add('ok-single-action');button(actions,'Закрыть',close,'ok-primary');}
  main.scrollTop=scroll;
 }
 // The list can include synthetic IDs for old measurements. Only a physical
 // ID that also exists in the stored order is eligible for a direct handoff.
 function workPanel(one){
  if(typeof root.otOpeningWorkActions!=='function')return;
  const host=div(main,'kg-work'),owner=findOrder(),orderId=owner.id;
  const stored=owner.openingKitV1?.items.find(i=>i.id===one.id&&i.no===one.no&&i.rowId===one.rowId&&i.copy===one.copy);
  const number=one.no,openingId=stored?.id??null,rowId=one.rowId,copy=one.copy;
  let leaving=false;
  function usable(){
   if(!host.isConnected||!dialog.open||dialog.inert||leaving)return false;
   if(pending||work!==db||editDirty?.()){
    host.textContent='Сохраните изменения в списке проёмов.';
    return false;
   }
   if(isCurrent&&!isCurrent()){
    host.textContent='Заказ изменился. Откройте его заново.';
    return false;
   }
   return true;
  }
  function goBack(after){
   if(!usable())return false;
   leaving=true;
   if(typeof after==='function')dialog.addEventListener('close',()=>after(),{once:true});
   finish();
   return true;
  }
  if(!usable())return;
  root.addEventListener('storage',usable);
  root.addEventListener('focus',usable);
  stopWatching=()=>{
   root.removeEventListener('storage',usable);
   root.removeEventListener('focus',usable);
  };
  try{root.otOpeningWorkActions({host,orderId,number,openingId,rowId,copy,goBack});}
  catch(error){host.textContent=error.message;}
 }
 function openingView(draft,one,row){
  editDirty=null;
  const area=openingDimensions(row),sill=one.sill;
  const c={...one.choice,wall:finishOf(row,one)};
  const dimensions=row?sizeCaption(area):sill.length+' × '+sill.depth;
  const measured=dimensions.includes(' × ');
  const cap=div(main,'kg-focus');
  el(cap,'strong',dimensions+(measured?' мм':''));
  if(measured)el(cap,'small',row?area.depth?'Ш × В × Г':'Ш × В':'Подоконник');
  const picture=div(main,'ok-picture kg-preview');
  sketch(picture,{...area,length:sill?.length,sillDepth:sill?.depth},!!row,!!sill,c,true);
  workPanel(one);
  const specs=div(main,'kg-spec');
  if(row){
   const details=el(specs,'details');
   el(details,'summary','Размеры деталей · '+area.parts.length);
   for(const p of area.parts){
    const part=el(details,'small','','kg-part');
    el(part,'span',p.side);el(part,'span',Number(Number(p.length).toFixed(2))+' × '+p.depth+' мм');
   }
  }
  function info(label,value){
   if(!value)return;
   const line=div(specs,'ok-line');
   el(line,'span',label);el(line,'span',value);
  }
  if(row){
   info('Откосы',c.wall==='laminated'?c.film||'Ламинация':c.wall==='white'?'Белые':'');
   info('Шов',({profile:'F-профиль',plaster:'Под штукатурку'})[c.seam]);
   info('Примыкание',({plastic:'Жидкий пластик',start:'Стартовый профиль'})[c.joint]);
   if(sill)info('Подоконник',sill.length+' × '+sill.depth+' мм');
  }
  if(sill&&c.brand)info('Материал',model.material(c));
  // Step through the same project and filter. Never reuse an earlier work
  // status or an action bound to a different opening.
  const peers=draft.groups.flatMap(g=>g.items.filter(i=>mode!=='windows'||filter==='all'||filter===wallKey(g.row,i))
   .map(item=>({item,row:g.row}))).sort((a,b)=>a.item.no-b.item.no);
  const position=peers.findIndex(p=>p.item.id===one.id);
  if(position<0||peers.length<2){footer.hidden=true;return;}
  actions.classList.add('kg-steps');
  for(const dir of [-1,1]){
   const target=peers[position+dir];
   const move=button(actions,dir<0?'‹ Предыдущий':'Следующий ›',()=>edit(draft,[target.item],target.row));
   move.disabled=!target;
  }
 }
 function edit(draft,items,row){
  closeShapes=null;paper.hidden=true;header.classList.add('kg-no-export');
  const one=items.length===1?items[0]:null,defaults=!items.length;
  const slopes=defaults||items.some(i=>i.rowId!==undefined),sills=defaults||items.some(i=>i.sill);
  editing=true;reset(one?'Проём №'+one.no:defaults?'Для новых окон':'Выбрано · '+items.length);
  back.setAttribute('aria-label','К списку проёмов');
  hint.textContent=editable?'Сохранение — в списке проёмов':'';
  if(one){
   if(row&&!defaultName(row.name))el(main,'small',row.name,'ok-note');
   if(!editable){openingView(draft,one,row);return;}
   el(heading,'span',' · мм');
  }
  const initial=one?.choice||model.inherited(work,id);
  let size=openingDimensions(row),staged,frame,drawingView,dims,geometry,previous=new Map();
  let bottom,pair,picks,sillSelected=sills;
  const source=one?model.editableType(work,id,row):null;
  const inputs={};
  function showBottom(){
   const base=staged||source||row,shape=dims?.current();
   const low=shape?shape==='square':model.hasLowerSlope(base);
   const canSwitch=shape==='rectangle'||shape==='square';
   bottom?.show(low&&sillSelected?'conflict':low?'square':sillSelected?'both':'slopes',canSwitch,low);
   for(const input of [inputs.length,inputs.sillDepth].filter(Boolean)){
    input.disabled=input.parentElement.hidden=!sillSelected;
   }
   picks?.show(slopes,sillSelected);
   drawingView?.refresh();
  }
  if(one){
   if(slopes&&editable){
    pair=div(main,'ok-pair');
    const low=model.hasLowerSlope(row);
    bottom=bottomPicker(pair,low&&sills?'conflict':low?'square':sills?'both':'slopes',false,value=>{
     const shape=dims?.current();
     if(dims&&(value==='square'||shape==='square')){
      dims.select(value==='square'?'square':'rectangle');dims.sync(true);
     }
     sillSelected=value==='both';
     showBottom();
    });
   }
   frame=div(main,'');
   const measures=div(main,'ok-measures'),fields=div(main,'ok-pair');fields.hidden=true;
   let profiles;
   closeShapes=()=>profiles?.collapse();
   function createDimensions(){
    const base=staged||source;
    if(!base||base.mode==='custom'||!['rectangle','triangle','house','arch','halfarch','square'].includes(base.geometry))return;
    const template=root.OtMeasurementModel.windowParts(base.geometry);
    const needsDetails=p=>p.enabled===false||p.pieces?.length||kindOf(p)!==kindOf({side:p.side});
    if(template.length!==base.parts.length||base.parts.some((p,i)=>p.side!==template[i].side||needsDetails(p))||
       base.parts[0].length!==base.parts[1].length)return;
    for(const [key,t] of [['height','Высота, мм'],['width','Ширина, мм'],['depth','Глубина откоса, мм']])
     inputs[key]=number(fields,t,size[key]);
    dims=dimensionsEntry(fields,inputs,size,null,previous);
    dims.sync(true);
    const refresh=()=>{dims.sync(true);showBottom();};
    dims.toggle.onchange=refresh;
    // Keep an alternate shape with joints in the full editor, where they are visible.
    if([...previous.values()].some(needsDetails))return;
    profiles=profileBar(frame,dims,refresh,undefined,true);
    frame.before(profiles.bar,profiles.extra);
   }
   createDimensions();
   geometry=()=>{
    const base=staged||source;
    if(!inputs.width)return structuredClone(base);
    return dims.apply(base);
   };
   function showMeasures(){
    measures.replaceChildren();measures.hidden=!row;
    if(source){
     const edit=button(measures,'',()=>{
      try{
       const seed=geometry();
       if(seed.mode==='simple')seed.mode='advanced';
       const drafts=dims?.otherSides()??previous;
       const before=JSON.stringify([seed,...drafts]);
       editGeometry(seed,one.no,(edited,otherSides)=>{
        if(!edited.parts.some(p=>p.enabled!==false))throw Error('Добавьте хотя бы одну деталь откоса');
        if(sillSelected&&model.hasLowerSlope(edited))throw Error('Сначала замените подоконник в поле «Низ окна».');
        if(JSON.stringify([edited,...otherSides])===before)return;
        previous=otherSides;
        staged=structuredClone(edited);size=openingDimensions(staged);
        drawingView.detach();drawingView=null;
        profiles?.bar.remove();profiles?.extra.remove();profiles=null;
        dims?.options.remove();fields.querySelector('.ok-depths')?.remove();
        for(const key of dims?.keys||[]){
         inputs[key]?.parentElement.remove();delete inputs[key];
        }
        dims=null;createDimensions();showMeasures();draw();status.textContent='';
        measures.querySelector('button').focus({preventScroll:true});
       },drafts);
      }catch(e){status.textContent=e.message;}
     },'ok-geometry');
     edit.setAttribute('aria-label','Вид детали и стыки');
     const label=el(edit,'span','Вид детали и стыки');
     if(inputs.width&&!profiles)el(label,'small','Здесь можно вернуться к сложной форме');
     if(!inputs.width){
      el(label,'small',sizeCaption(size));
      if(depthCaption(size))el(label,'small',depthCaption(size));
     }
    }
    if(row&&!inputs.width){
     const details=el(measures,'details');
     el(details,'summary','Размеры деталей · '+size.parts.length);
     for(const p of size.parts)el(details,'small',p.side+' · '+Number(Number(p.length).toFixed(2))+' × '+p.depth+' мм');
    }
   }
   showMeasures();
   if(one.sill||bottom){
    inputs.length=number(fields,'Длина подоконника, мм',one.sill?.length);
    inputs.sillDepth=number(fields,'Глубина подоконника, мм',one.sill?.depth);
   }
  }else if(!defaults)el(main,'p','Изменятся только выбранные свойства существующих изделий. Размеры сохранятся.','ok-note');
  else el(main,'p','Выбор подставится в следующие замеры. Сохранённые окна останутся прежними.','ok-note');
  picks=picker(main,initial,items.length>1,()=>drawingView?.refresh(),pair);
  picks.show(slopes,sills);

  const targetable=editable&&!defaults&&items.every(i=>i.rowId!==undefined);
  let move,targetName,targets=[];
  if(targetable){
   targets=model.projectChoices(work,id);
   move=option(main,'Подпроект',[['','Оставить · '+projectName(findOrder())],
    ...targets.map((p,i)=>['to'+i,projectName(findOrder(p.id))]),['new','＋ Новый подпроект']],'');
   targetName=el(el(main,'label','Название подпроекта'),'input');
   targetName.parentElement.hidden=true;targetName.placeholder='Например, 2-й этаж';targetName.autocomplete='off';
   move.onchange=()=>{
    targetName.parentElement.hidden=move.value!=='new';
    if(move.value==='new')targetName.focus();
   };
  }
  function applyAssignment(next,ids){
   if(!move?.value)return next;
   let destination;
   if(move.value==='new'){
    const name=targetName.value.trim();
    if(!name)throw Error('Введите название подпроекта.');
    if(next.orders.some(o=>String(o.parent)===String(id)&&String(o.name||'').trim().toLowerCase()===name.toLowerCase()))
     throw Error('Подпроект уже существует. Выберите его из списка.');
    destination='project_'+crypto.randomUUID();
    next={...next,orders:[...next.orders,{id:destination,name,parent:id,status:'Новый замер'}]};
   }else destination=targets.find((p,i)=>move.value==='to'+i)?.id;
   return model.assignProject(next,id,destination,ids);
  }
  function draw(){
   if(!frame)return;
   drawingView?.detach();frame.replaceChildren();
   showBottom();
   drawingView=drawing(frame,inputs,()=>({slopes,sill:sillSelected,choice:picks.read(false)}),dims,size);
   drawingView.display(true);dims?.sync(true);
  }
  draw();
  const values=()=>JSON.stringify([dims?.current(),...[...main.querySelectorAll('input,select')].map(e=>e.type==='checkbox'?e.checked:e.value)]);
  const original=values();
  editDirty=()=>!!staged||values()!==original;
  if(!editable){
   main.querySelectorAll('input,select,button').forEach(e=>e.disabled=true);button(actions,'Назад',gallery);return;
  }
  button(actions,'Отмена',gallery);
  button(actions,'Применить',()=>{
   try{
    const patch=picks.read(),copy=structuredClone(draft);
    if(!move?.value&&!Object.keys(patch).length)throw Error('Выберите, что изменить');
    const chosen=new Set(items.map(i=>i.id));
    if(defaults)copy.kit.defaults={...copy.kit.defaults,...patch};
    let next=work;
    for(const item of copy.kit.items.filter(i=>chosen.has(i.id))){
     if(one){
      if(bottom?.field.value==='conflict')throw Error('Выберите один вариант в поле «Низ окна».');
      if(sillSelected)item.sill=model.linkedSill(item,+inputs.length.value,+inputs.sillDepth.value);
      else if(item.sill)model.removeSill(item);
      if(staged||inputs.width){
       const edited=geometry();
       const invalid=Object.values(inputs).find(i=>!i.parentElement.hidden&&!i.disabled&&!(+i.value>0));
       if(invalid){invalid.focus();throw Error('Укажите размер больше нуля');}
       if(!staged&&model.isSimple(source)&&edited.mode==='simple'){
        const {width,height,depth}=edited;
        if(width!==size.width||height!==size.height||depth!==size.depth)
         next=model.resize(work,id,copy,item,{width,height,depth});
       }else next=model.reshape(work,id,copy,item,edited);
      }
     }
     model.apply(item,patch);
    }
    const updated=applyAssignment(model.save(next,id,copy),[...chosen]);
    work=updated;currentDraft=null;pending=true;selection.clear();choosing=false;
    filter='all';
    if(move?.value){remember();mode='projects';listMode=false;}
    gallery();
   }catch(e){status.textContent=e.message;}
  },'ok-primary');
 }
 dialog.onclose=()=>{stopWatching?.();dialog.remove();};
 try{
  if(!initialOpening)gallery();
  else{
   // Resolve the exact owner and slot on the live native draft. Legacy
   // synthetic IDs are validated by slot; generating the draft is read-only.
   const target=findOrder(initialOpening.orderId);
   const seen=new Set(),belongs=()=>{
    for(let o=target;o&&!seen.has(String(o.id));o=o.parent==null?null:findOrder(o.parent)){
     seen.add(String(o.id));
     if(o.archived||['Отказ','Отказан','Отказанные'].includes(o.status))return false;
     if(String(o.id)===String(order.id))return true;
    }
    return false;
   };
   if(!belongs())throw Error('Подпроект недоступен. Выберите окно заново.');
   const draft=model.getDraft(work,target.id);
   const matches=draft.groups.flatMap(g=>{
    if(initialOpening.sillOnly===true){
     return !g.row&&target.openingKitV1?g.items.filter(i=>i.rowId===undefined&&i.copy===undefined&&
      i.no===initialOpening.number&&i.id===initialOpening.id&&i.sill?.label===initialOpening.sillLabel).map(i=>({g,i})):[];
    }
    return g.row&&String(g.row.id)===initialOpening.rowId?
     g.items.filter(i=>i.copy===initialOpening.copy&&i.no===initialOpening.number&&
      (target.openingKitV1?i.id===initialOpening.id:initialOpening.id===JSON.stringify([String(target.id),String(i.rowId),i.copy])))
      .map(i=>({g,i})):[];
   });
   if(matches.length!==1)throw Error('Связь с окном изменилась. Выберите окно заново.');
   initialResolved={id:matches[0].i.id,orderId:String(target.id)};
   switchTo(target,draft);edit(draft,[matches[0].i],matches[0].g.row);
  }
 }catch(e){reset('Комплектация');status.textContent=e.message;}
 dialog.showModal();return dialog;
}
root.OtKitUI={quick,board,icon,kindOf,edgePath,profileBar};
})(globalThis);
