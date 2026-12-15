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
function picker(p,initial={},batch=false,onChange=()=>{}){
 const box=div(p,'ok-options');
 const w=div(box,''),s=div(box,'');
 const wall=option(w,'Откосы',[['','Не выбрано'],['white','Белые'],['laminated','Ламинация LG Hausys']],initial.wall,batch);
 const filmBox=div(w,'');
 const brand=option(s,'Подоконник',[['','Не выбрано'],...Object.keys(decor).map(v=>[v,v]),['LG Hausys','Ламинация LG Hausys']],initial.brand,batch);
 const decorBox=div(s,'');
 const trims=el(box,'details');el(trims,'summary','Шов и примыкание');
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
 let readSill;
 const updateDecor=()=>{
  const b=brand.value,lg=b==='LG Hausys';
  decorBox.replaceChildren();readSill=null;
  if(b&&b!=='keep'){
   readSill=finish(decorBox,lg?'Плёнка подоконника':'Декор · '+b,lg?films:decor[b],
    b===initial.brand?(lg?initial.sillFilm:initial.decor):'',lg);
   if(lg)el(decorBox,'small','Основа производства включена в цену готового изделия.');
   if(b==='Эконом'&&!initial.decor)el(decorBox,'small','Укажите декор через «Другой вариант» или оставьте выбор на потом.');
  }
 };
 el(filmBox,'small','Передаём свои заготовки. Тариф ламинации проверяется отдельно.');
 const updateWall=()=>filmBox.hidden=wall.value!=='laminated';
 updateWall();updateDecor();wall.onchange=updateWall;brand.onchange=updateDecor;
 box.addEventListener('change',onChange);
 return {
  show(slopes,sill){w.hidden=trims.hidden=!slopes;s.hidden=!sill;},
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
function dimensions(row){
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
 const roof=g==='arch'?' Q120 '+(y-crown)+' '+right+' '+left:
  g==='halfarch'?' Q'+x+' '+y+' '+right+' '+y:
  crown?' L120 '+y+' L'+right+' '+left:' H'+right;
 const outline='M'+x+' '+base+' V'+left+roof+' V'+base;
 draw('path',{d:outline+' Z',fill:'#30474e',stroke:'#9baeb0','stroke-width':3,opacity:slopes?1:.4,'data-shape':g});
 path('M'+(x+w*.15)+' '+(y+h*.61)+'l'+w*.29+' '+(-h*.33)+' M'+(x+w*.26)+' '+(y+h*.62)+'l'+w*.18+' '+(-h*.2),'#526e77',1.8);
 if(slopes)path(outline+(g==='square'||size.parts?.some(p=>p.side==='Нижняя')?' Z':''),edge,6);
 if(sill)draw('rect',{x:x-10,y:base-1,width:w+20,height:8,rx:1,fill:sillColor});
 if(large&&slopes&&!crown){
  path('M'+x+' '+(y-5)+'v-10m0 5h'+w+'m0 -5v10 M'+(x-6)+' '+y+'h-10m5 0v'+h+'m-5 0h10','#dfb985',1.2);
 }
 host.replaceChildren(svg);
}
function drawing(p,inputs,read,update,size={}){
 const box=div(p,'ok-drawing'),picture=div(box,'ok-picture');
 const keys=[['width','Ширина'],['height','Высота'],['depth','Глубина'],['length','Подоконник'],['sillDepth','Глубина подоконника']];
 const buttons=[],events=new AbortController();
 for(const [key,title] of keys){
  const input=inputs[key];if(!input)continue;
  const b=button(box,'',()=>{
   if(input.disabled)return;
   // Edit in place on the drawing. The original form field remains authoritative.
   const inline=el(box,'input','','ok-inline ok-'+key);
   inline.type='number';inline.inputMode='decimal';inline.step='any';inline.value=input.value;
   inline.setAttribute('aria-label',title+' на эскизе, мм');
   b.style.visibility='hidden';
   inline.oninput=()=>{input.value=inline.value;input.dispatchEvent(new Event('input',{bubbles:true}));};
   inline.onkeydown=e=>{
    if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();inline.blur();}
   };
   inline.onblur=()=>{inline.remove();b.style.visibility='';};
   inline.focus();inline.select();
  },'ok-dim ok-'+key);
  b.setAttribute('aria-label','Изменить · '+title);
  input.addEventListener('input',()=>{refresh();update?.();},{signal:events.signal});
  buttons.push({b,key,title,input});
 }
 function refresh(){
  const {slopes,sill,choice}=read();
  sketch(picture,{...size,width:inputs.width?.value??size.width,height:inputs.height?.value??size.height},slopes,sill,choice,true);
  for(const {b,key,title,input} of buttons){
   b.hidden=['length','sillDepth'].includes(key)?!sill:!slopes;
   b.textContent=(key==='sillDepth'?'Гл. подок.':key==='depth'?'Гл. откоса':title)+' '+(input.value||'—');
  }
  box.classList.toggle('has-sill',sill);
 }
 refresh();return {box,refresh,detach:()=>events.abort()};
}
function quick({db,order,form,fields,width,height,depth,quantity,refresh,initialKind}){
 const enabled=model.canEdit(db,order);
 const controls=div(form,'ok-kit');form.insertBefore(controls,fields);
 const kindSection=div(controls,'ok-kind');
 kindSection.hidden=!enabled;
 el(kindSection,'span','Что замеряем','ok-kind-label');
 const kinds=div(kindSection,'ok-tabs ok-kind-choices');
 kinds.setAttribute('role','group');kinds.setAttribute('aria-label','Что замеряем');
 const kindButtons=new Map([
  ['slopes',button(kinds,'Только откосы',()=>chooseKind('slopes'))],
  ['sill',button(kinds,'Только подоконник',()=>chooseKind('sill'))],
  ['both',button(kinds,'Вместе',()=>chooseKind('both'))],
 ]);
 let kind=enabled&&kindButtons.has(initialKind)?initialKind:'slopes';
 const hasWall=()=>kind!=='sill',hasSill=()=>kind!=='slopes';
 const focus=()=>(hasWall()?height:length).focus();
 const chooseKind=value=>{kind=value;sync();};
 const countLabel=quantity.parentElement.firstChild;
 if(!enabled)el(controls,'small','Подоконники можно ввести в черновике без утверждённого КП и операций.');
 const switcher=div(controls,'ok-pair ok-tabs');
 const list=button(switcher,'Список',()=>mode(false)),plan=button(switcher,'Эскиз',()=>mode(true));
 const extras=div(form,'ok-kit');fields.after(extras);
 const sillFields=div(extras,'ok-pair ok-sill');
 const length=number(sillFields,'Длина подоконника, мм'),sillDepth=number(sillFields,'Глубина подоконника, мм');
 const sillShortcut=button(extras,'Оставить только подоконник',()=>{chooseKind('sill');focus();},'ok-sill-shortcut');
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
   for(const g of groups){
    const size=dimensions(g.row);
    for(const i of g.items){
     const a=g.row?[sizeCaption(size),depthCaption(size)].filter(Boolean).join(' · '):'';
     const b=i.sill?'Под. '+i.sill.length+' × '+i.sill.depth:'';
     el(saved,'p','№'+i.no+'   '+[a,b].filter(Boolean).join(' / '));
    }
   }
  }catch(error){saved.hidden=false;el(saved,'summary',error.message);}
 }
 lines(db);
 const label=el(info,'summary','Комплектация');
 let initial=model.inherited(db,order.id);
 let inAdvanced=false;
 let options=picker(info,initial,false,()=>sync());
 const persist=tick(info,'Для следующих замеров заказа');
 const choices=()=>JSON.stringify([...info.querySelectorAll('input,select')].map(e=>e.type==='checkbox'?e.checked:e.value));
 let originalChoices=choices();
 const state=()=>({slopes:hasWall(),sill:hasSill(),choice:options.read(false)});
 const frame=drawing(controls,{width,height,depth,length,sillDepth},state);
 function mode(show){
  list.setAttribute('aria-pressed',String(!show));plan.setAttribute('aria-pressed',String(show));frame.box.hidden=!show;
  if(show)frame.refresh();
 }
 function updateShortcut(){
  sillShortcut.hidden=kind!=='both'||(!length.value&&!sillDepth.value)||[width,height,depth].every(i=>+i.value>0);
 }
 function sync(){
  const wall=hasWall(),pane=hasSill();
  for(const [key,control] of kindButtons)control.setAttribute('aria-pressed',String(kind===key));
  for(const i of [height,width,depth]){i.disabled=!wall;i.required=wall;i.parentElement.hidden=!wall;}
  for(const i of [length,sillDepth]){i.required=pane;i.disabled=!pane;}
  if(countLabel?.nodeType===Node.TEXT_NODE)countLabel.nodeValue=wall?'Одинаковых окон, шт.':'Одинаковых подоконников, шт.';
  quantity.parentElement.classList.toggle('ok-single',!wall);
  sillFields.hidden=!pane;info.hidden=!enabled;
  options.show(wall,pane);
  label.textContent='Комплектация';
  const c=state().choice;
  if(c.wall||c.brand)label.textContent+=' · '+brief(c,wall,pane);
  if(!inAdvanced){updateShortcut();frame.refresh();refresh();}
 }
 for(const i of [width,height,depth,length,sillDepth])i.addEventListener('input',updateShortcut);
 mode(false);sync();
 return {
  hasWall,hasSill,focus,switcher,
  changed:()=>choices()!==originalChoices,
  hasInput:()=>!!(length.value||sillDepth.value),
  hasChoice:()=>Object.values(options.read(false)).some(Boolean),
  mountAdvanced(host){
   inAdvanced=true;
   const panel=el(host,'section','','ok-kit ok-advanced-opening');
   panel.setAttribute('aria-label','Комплектация нового проёма');
   if(hasSill()){
    el(panel,'strong','Подоконник');
    panel.append(sillFields);
   }
   panel.append(info);
   return {panel,first:hasSill()?length:null,missing:()=>hasSill()&&[length,sillDepth].find(i=>!(+i.value>0))};
  },
  data(){
   const choice=options.read(),size=hasSill()?{length:+length.value,depth:+sillDepth.value}:null;
   if(size&&!(size.length>0&&size.depth>0))throw Error('Заполните оба размера подоконника');
   return {size,choice,defaults:persist.checked?choice:null,needed:!!(size||Object.values(choice).some(Boolean)||persist.checked)};
  },
  clear(source){
   lines(source);
   for(const i of [width,height,depth,length,sillDepth])i.value='';
   quantity.value='1';
   if(persist.checked)initial={...initial,...options.read(false)};
   if(!persist.checked){
    info.querySelector('.ok-options').remove();options=picker(info,initial,false,sync);
    info.append(persist.parentElement);
   }
   originalChoices=choices();info.open=false;sync();focus();
  }
 };
}
function board({db,order,commit,addWindow,editSills,editGeometry,protectDraft}){
 const dialog=el(document.body,'dialog','','ok-board ok-kit');
 dialog.setAttribute('aria-label','Комплектация');
 const header=el(dialog,'header'),back=button(header,'‹',()=>dialog.close());
 back.setAttribute('aria-label','Назад к заказу');
 const title=div(header,'');el(title,'small',order.name);
 const heading=el(title,'h3','Комплектация');
 const main=el(dialog,'main'),footer=el(dialog,'footer');
 const status=el(footer,'p','','ok-error');status.setAttribute('role','alert');
 const hint=el(footer,'p','','ok-pending');hint.setAttribute('role','status');
 const actions=div(footer,'ok-pair');
 const id=order.id,editable=model.canEdit(db,order);
 let work=db,selection=new Set(),pending=false,listMode=false,folded=false,editing=false,scroll=0;
 let currentDraft,editDirty;
 const closed=new Set();
 function finish(){
  pending=false;
  if(!dialog.otReturnToOrder){dialog.close();return;}
  dialog.inert=true;
  dialog.otReturnToOrder();
 }
 const close=protectDraft(dialog,()=>editing?!!editDirty?.():pending,{
  close:finish,
  title:'Изменения не сохранены',stay:'Продолжить правку',cancel:'Отменить правки',
  note:()=>editing?'Правки этой карточки будут отменены. Остальные проёмы сохранятся в списке.':
   'При выходе все изменения в списке будут отменены. Чтобы записать их в заказ, вернитесь и нажмите «Сохранить».',
  discard:()=>editing?gallery():finish()
 });
 const checkDraft=dialog.otCanLeave;
 dialog.otCanLeave=()=>{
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
  main.replaceChildren();actions.replaceChildren();status.textContent='';heading.textContent=t;main.scrollTop=0;
 }
 function gallery(){
  editing=false;editDirty=null;reset('Комплектация');back.setAttribute('aria-label','Назад к заказу');
  hint.textContent=pending?'Изменения ещё не записаны в заказ':'';
  const draft=currentDraft??=model.getDraft(work,id),{groups,other}=draft;
  const all=groups.flatMap(g=>g.items);
  const controls=div(main,'ok-pair ok-tabs');
  for(const [name,list] of [['По типам',false],['Список',true]]){
   const b=button(controls,name,()=>{listMode=list;scroll=0;gallery();});
   b.setAttribute('aria-pressed',String(list===listMode));
  }
  if(!editable)el(main,'p','Только просмотр. Изменения доступны в черновике без утверждённого КП, операций и складских привязок.','ok-note');
  if(!all.length)el(main,'p','Добавьте замер или задайте комплектацию для следующих окон.','ok-note');
  const toolbar=div(main,'ok-line');
  const checks=[];
  function mark(p,items,t){
   const i=tick(p,t);checks.push({i,items});
   i.onchange=()=>{for(const item of items)i.checked?selection.add(item.id):selection.delete(item.id);sync();};
   i.disabled=!editable;
  }
  if(all.length){
   mark(toolbar,all,'Все · '+all.length);
   if(!listMode)button(toolbar,folded?'Развернуть':'Свернуть',()=>{
    folded=!folded;closed.clear();if(folded)groups.forEach(g=>closed.add(g.items[0].id));gallery();
   },'ok-link');
  }
  function open(items,row){
   scroll=main.scrollTop;edit(draft,items,row);
  }
  function thumb(p,row,item,group=false){
   const holder=div(p,'ok-thumb');
   sketch(holder,dimensions(row),!!row,!!item.sill,group?{}:item.choice);
  }
  function entry(parent,row,item){
   const line=div(parent,'ok-entry');
   mark(line,[item],'№'+item.no);
   const b=button(line,'',()=>open([item],row),'ok-item');
   const c=item.choice,s=item.sill,size=dimensions(row);
   if(!listMode)thumb(b,row,item);
   const caption=div(b,'ok-caption');
   const dims=row?sizeCaption(size):'';
   if(dims)el(caption,'strong',dims);
   if(depthCaption(size))el(caption,'small',depthCaption(size));
   if(s)el(caption,'strong','Под. '+s.length+' × '+s.depth);
   const inherited=!c.wall&&(row?.cuttingMaterial||row?.finish);
   const wallLabel=inherited==='laminated'?'Ламинация по типу':inherited==='white'?'Белые по типу':'';
   el(caption,'small',brief(c,!!row,!!s).replace('Откосы · не выбрано',wallLabel||'Откосы · не выбрано'));el(b,'span','›');
   b.setAttribute('aria-label','Проём №'+item.no+' · '+[...caption.children].map(c=>c.textContent).join(' · '));
  }
  groups.forEach(({row,items},index)=>{
   const section=el(main,'section','','ok-type');
   const bar=div(section,'ok-line');
   const first=items[0],key=first.id,collapsed=!listMode&&closed.has(key);
   const name=row?.name||'Подоконники';
   const fold=button(bar,'',()=>{
    if(listMode){open(items,row);return;}
    collapsed?closed.delete(key):closed.add(key);
    scroll=main.scrollTop;gallery();
   },'ok-type-name');
   if(!listMode)thumb(fold,row,first,true);
   const label=div(fold,'');
   el(label,'strong',name);el(label,'small',(row?'Тип '+(draft.numbers[row.id]??index+1):first.sill.length+' × '+first.sill.depth)+' · '+items.length+' шт.');
   if(!listMode){fold.setAttribute('aria-expanded',String(!collapsed));el(fold,'span',collapsed?'＋':'−');}
   mark(bar,items,'Тип');
   if(!collapsed)items.forEach(item=>entry(section,row,item));
  });
  if(other.length){
   const legacy=el(main,'details','','ok-fold');
   el(legacy,'summary','Без привязки · подоконники '+other.reduce((n,s)=>n+s.count,0)+' шт.');
   other.forEach(s=>el(legacy,'p',s.label+' · '+s.material+' · '+s.length+' × '+s.depth+' · '+s.count+' шт.'));
   button(legacy,'Открыть подоконники',()=>openOther(editSills));
  }
  if(editable)button(main,'Для новых окон…',()=>open([],null),'ok-link');
  if(!order.archived)button(main,'＋ Новый замер',()=>openOther(addWindow),'ok-link');
  const apply=button(actions,'',()=>{
   const selected=all.filter(i=>selection.has(i.id));
   open(selected,selected.length===1?groups.find(g=>g.items.includes(selected[0])).row:null);
  });
  const save=button(actions,'Сохранить',()=>{
   try{if(work!==db)commit(work);finish();}catch(e){status.textContent=e.message;}
  },'ok-primary');
  function sync(){
   for(const {i,items} of checks){
    const checked=items.filter(item=>selection.has(item.id)).length;
    i.checked=checked===items.length;i.indeterminate=checked>0&&!i.checked;
   }
   apply.textContent=selection.size?'Изменить · '+selection.size:'Выберите окна';
   apply.disabled=!editable||!selection.size;save.disabled=!pending;
  }
  sync();
  if(!editable){actions.replaceChildren();button(actions,'Закрыть',close,'ok-primary');}
  main.scrollTop=scroll;
 }
 function edit(draft,items,row){
  const one=items.length===1?items[0]:null,defaults=!items.length;
  const slopes=defaults||items.some(i=>i.rowId!==undefined),sills=defaults||items.some(i=>i.sill);
  editing=true;reset(one?'Проём №'+one.no:defaults?'Для новых окон':'Выбрано · '+items.length);
  back.setAttribute('aria-label','К списку проёмов');
  hint.textContent=editable?'Сохранение — в списке проёмов':'';
  const initial=one?.choice||model.inherited(work,id);
  let size=dimensions(row),staged,frame,addSill,drawingView;
  const inputs={};
  if(one){
   const source=model.editableType(work,id,row);
   el(main,'p',row?.name||'Только подоконник','ok-note');
   frame=div(main,'');
   const measures=div(main,'ok-measures'),fields=div(main,'ok-pair');
   if(model.isSimple(source)){
    for(const [key,t] of [['width','Ширина, мм'],['height','Высота, мм'],['depth','Глубина откоса, мм']])
     inputs[key]=number(fields,t,size[key]);
   }
   function showMeasures(){
    measures.replaceChildren();measures.hidden=!row;
    if(source){
     const edit=button(measures,'',()=>{
      try{
       const seed=inputs.width?model.withDimensions(source,{
        width:+inputs.width.value,height:+inputs.height.value,depth:+inputs.depth.value
       }):structuredClone(staged||source);
       if(seed.mode==='simple')seed.mode='advanced';
       const before=JSON.stringify(seed);
       editGeometry(seed,one.no,edited=>{
        if(!edited.parts.some(p=>p.enabled!==false))throw Error('Добавьте хотя бы одну деталь откоса');
        if(JSON.stringify(edited)===before)return;
        staged=structuredClone(edited);size=dimensions(staged);
        for(const key of ['width','height','depth']){
         inputs[key]?.parentElement.remove();delete inputs[key];
        }
        showMeasures();draw();status.textContent='';
        measures.querySelector('button').focus({preventScroll:true});
       });
      }catch(e){status.textContent=e.message;}
     },'ok-geometry');
     edit.setAttribute('aria-label','Форма и глубины');
     const label=el(edit,'span','Форма и глубины');
     if(!inputs.width){
      el(label,'small',sizeCaption(size));
      if(depthCaption(size))el(label,'small',depthCaption(size));
     }
    }
    if(row&&!inputs.width){
     const details=el(measures,'details');
     el(details,'summary','Размеры деталей · '+size.parts.length);
     for(const p of size.parts)el(details,'small',p.side+' · '+Number(Number(p.length).toFixed(2))+' × '+p.depth+' мм');
     if(!source)details.open=true;
    }
   }
   showMeasures();
   if(!one.sill&&editable){
    addSill=tick(main,'Добавить подоконник');
    addSill.onchange=()=>{
     inputs.length.parentElement.hidden=inputs.sillDepth.parentElement.hidden=!addSill.checked;
     picks.show(slopes,addSill.checked);drawingView.refresh();
    };
   }
   if(one.sill||addSill){
    inputs.length=number(fields,'Длина подоконника, мм',one.sill?.length);
    inputs.sillDepth=number(fields,'Глубина подоконника, мм',one.sill?.depth);
    if(addSill)inputs.length.parentElement.hidden=inputs.sillDepth.parentElement.hidden=true;
   }
  }else if(!defaults)el(main,'p','Изменятся только выбранные свойства существующих изделий. Размеры сохранятся.','ok-note');
  else el(main,'p','Выбор подставится в следующие замеры. Сохранённые окна останутся прежними.','ok-note');
  const picks=picker(main,initial,items.length>1,()=>drawingView?.refresh());
  picks.show(slopes,sills);
  function draw(){
   if(!frame)return;
   drawingView?.detach();frame.replaceChildren();
   drawingView=drawing(frame,inputs,()=>({slopes,sill:sills||!!addSill?.checked,choice:picks.read(false)}),undefined,size);
  }
  draw();
  const values=()=>JSON.stringify([...main.querySelectorAll('input:not(.ok-inline),select')].map(e=>e.type==='checkbox'?e.checked:e.value));
  const original=values();
  editDirty=()=>!!staged||values()!==original;
  if(!editable){
   main.querySelectorAll('input,select,button').forEach(e=>e.disabled=true);button(actions,'Назад',gallery);return;
  }
  button(actions,'Отмена',gallery);
  button(actions,'Применить',()=>{
   try{
    const patch=picks.read(),copy=structuredClone(draft);
    if(!Object.keys(patch).length)throw Error('Выберите, что изменить');
    const chosen=new Set(items.map(i=>i.id));
    if(defaults)copy.kit.defaults={...copy.kit.defaults,...patch};
    let next=work;
    for(const item of copy.kit.items.filter(i=>chosen.has(i.id))){
     if(one){
      if(one.sill||addSill?.checked)item.sill=model.linkedSill(item,+inputs.length.value,+inputs.sillDepth.value);
      if(staged)next=model.reshape(work,id,copy,item,staged);
      else if(inputs.width){
       const changed={width:+inputs.width.value,height:+inputs.height.value,depth:+inputs.depth.value};
       if(Object.keys(changed).some(k=>changed[k]!==size[k]))next=model.resize(work,id,copy,item,changed);
      }
     }
     model.apply(item,patch);
    }
    work=model.save(next,id,copy);currentDraft=null;pending=true;selection.clear();gallery();
   }catch(e){status.textContent=e.message;}
  },'ok-primary');
 }
 dialog.onclose=()=>dialog.remove();
 try{gallery();}catch(e){reset('Комплектация');status.textContent=e.message;}
 dialog.showModal();return dialog;
}
root.OtKitUI={quick,board};
})(globalThis);
