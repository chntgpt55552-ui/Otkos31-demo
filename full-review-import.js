/* Private review snapshots become new local drafts; never journal or stock entries. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.OtFullReviewImport=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const FORMAT='otkos31.private.review-snapshot',VERSION=1,MAX=2000000;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
function text(v,label,max=500){
 if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Проверьте '+label);
 return v.trim();
}
function number(v,label,{positive=false,integer=false,max=1e9,signed=false}={}){
 if(!['number','string'].includes(typeof v)||!String(v).trim())throw Error('Проверьте '+label);
 const n=Number(typeof v==='string'?v.replace(',','.'):v);
 if(!Number.isFinite(n)||!signed&&n<0||positive&&n===0||Math.abs(n)>max||integer&&!Number.isSafeInteger(n))throw Error('Проверьте '+label);
 return n;
}
function list(v,label,max=300){
 if(!Array.isArray(v)||v.length>max)throw Error('Проверьте '+label);
 return v;
}
function cents(v,label='сумму',signed=false){
 const n=number(v,label,{signed}),c=Math.round(n*100);
 if(!Number.isSafeInteger(c)||Math.abs(c/100-n)>1e-8)throw Error('Сумма должна быть до копейки: '+label);
 return c;
}
function rounded(q,p){
 let coefficient=1n,exponent=2;
 for(const value of [q,p]){
  if(!Number.isFinite(value))throw Error('Некорректная сумма');
  const [digits,power='0']=String(value).split('e'),fractions=(digits.split('.')[1]||'').length;
  coefficient*=BigInt(digits.replace('.',''));exponent+=Number(power)-fractions;
 }
 const magnitude=coefficient<0n?-coefficient:coefficient,divisor=exponent<0?10n**BigInt(-exponent):1n;
 const result=Number(exponent>=0?coefficient*10n**BigInt(exponent):(magnitude+divisor/2n)/divisor*(coefficient<0n?-1n:1n));
 if(!Number.isSafeInteger(result))throw Error('Превышена точность суммы');
 return result;
}
function close(a,b,label,tolerance=1e-7){
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>tolerance)throw Error('Не сходится '+label);
}
function same(a,b,label){if(a!==b)throw Error('Не сходится '+label);}
function stable(value){
 if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
 if(record(value))return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';
 return JSON.stringify(value);
}
function parse(input){
 let raw;
 try{raw=typeof input==='string'?input:JSON.stringify(input);}catch{throw Error('Некорректный JSON снимка');}
 if(typeof raw!=='string'||raw.length>MAX)throw Error('Размер снимка превышен');
 let value;try{value=JSON.parse(raw);}catch{throw Error('Некорректный JSON снимка');}
 function check(v,depth=0){
  if(depth>32)throw Error('Слишком глубокая структура снимка');
  if(Array.isArray(v)){for(const item of v)check(item,depth+1);return;}
  if(record(v))for(const [k,item] of Object.entries(v)){
   if(['__proto__','prototype','constructor'].includes(k))throw Error('Недопустимый ключ снимка');
   check(item,depth+1);
  }
 }
 check(value);
 if(!record(value)||value['формат']!==FORMAT||value['версия_формата']!==VERSION)throw Error('Неподдерживаемый формат полного расчёта');
 return value;
}
const dimensions=(p,label)=>({
 length:number(p['длина_мм'],label+' длину',{positive:true,max:3000}),
 depth:number(p['глубина_мм'],label+' глубину',{positive:true,max:3000}),
 count:number(p['шт'],label+' количество',{positive:true,integer:true,max:1000})
});
function addCounter(target,key,count){target.set(key,(target.get(key)||0)+count);}
const partKey=(color,length,depth)=>JSON.stringify([color,length,depth]);
const safeId=value=>encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
function mapsOf(g,expected){
 const result={};let labelsOfFirst=null;
 const maps=g['карты_без_пересечений'];
 if(!record(maps)||Object.keys(maps).length>8)throw Error('Проверьте карты раскроя');
 for(const [format,sheets] of Object.entries(maps)){
  const match=/^(\d+)x(\d+)$/.exec(format);
  if(!match)throw Error('Проверьте формат карты раскроя');
  const height=number(match[1],'ширину листа',{positive:true,max:100000}),width=number(match[2],'длину листа',{positive:true,max:100000});
  const counts=new Map(),marks=new Map(),sheetIds=new Set();let total=0,area=0;
  for(const sheet of list(sheets,'листы карты',1000)){
   const sheetId=number(sheet['лист'],'номер листа',{positive:true,integer:true,max:1000});
   if(sheetIds.has(sheetId))throw Error('Повтор листа в карте');sheetIds.add(sheetId);
   const placed=list(sheet['детали'],'детали листа',500);
   for(const [i,p] of placed.entries()){
    const color=text(p['цветовой_код'],'код цвета',10),mark=text(p['марка'],'марку детали',200);
    const length=number(p['длина_мм'],'длину детали',{positive:true,max:3000}),depth=number(p['глубина_мм'],'глубину детали',{positive:true,max:3000});
    const x=number(p['x_мм'],'координату X'),y=number(p['y_мм'],'координату Y'),w=number(p['проекция_x_мм'],'проекцию X',{positive:true}),h=number(p['проекция_y_мм'],'проекцию Y',{positive:true});
    if(x+w>width+1e-7||y+h>height+1e-7)throw Error('Деталь выходит за границы листа');
    if(!(Math.abs(w-length)<1e-7&&Math.abs(h-depth)<1e-7||Math.abs(w-depth)<1e-7&&Math.abs(h-length)<1e-7))throw Error('Проекции не совпадают с размерами детали');
    for(const q of placed.slice(0,i)){
     const qx=Number(q['x_мм']),qy=Number(q['y_мм']),qw=Number(q['проекция_x_мм']),qh=Number(q['проекция_y_мм']);
     if(!(x+w<=qx+1e-7||qx+qw<=x+1e-7||y+h<=qy+1e-7||qy+qh<=y+1e-7))throw Error('Детали пересекаются в карте');
    }
    if(marks.has(mark))throw Error('Повтор марки детали в карте');
    const key=partKey(color,length,depth);marks.set(mark,key);addCounter(counts,key,1);total++;area+=length*depth/1e6;
   }
  }
  same(stable([...counts].sort()),stable([...expected].sort()),'состав деталей карты');
  if(labelsOfFirst!==null)same(stable([...marks].sort()),labelsOfFirst,'марки между альтернативными картами');
  else labelsOfFirst=stable([...marks].sort());
  result[format]={width,height,sheets:sheets.length,parts:total,area,placements:copy(sheets)};
 }
 return result;
}
function geometryOf(source){
 const g=source['геометрия'];
 if(!record(g))throw Error('Нет геометрии снимка');
 if(g['без_припусков']!==true)throw Error('Требуется явное описание припусков; размеры не преобразованы');
 const kerf=number(g['расчётная_ширина_реза_мм'],'ширину реза',{max:100});
 const windows=[],expected=new Map();let knownOpenings=0,newParts=0,newArea=0,slopes=0,unassignedParts=0;
 const newType=(id,name,count,parts,finish,color,kind)=>({
  id,name,count,mode:kind==='opening'?'simple':'advanced',geometry:'rectangle',
  cuttingMaterial:finish,color,measurementKind:kind,openingCount:kind==='opening'?count:null,
  cutPlanningV1:{length:0,depth:0},
  parts:parts.map((p,i)=>({...p,id:id+':'+i,geometry:'straight',enabled:true}))
 });
 for(const [i,t] of list(g['белые_типы'],'белые типы').entries()){
  const name=text(t['тип'],'тип окна',200),floor=t['этаж'];
  const count=number(t['проёмы'],'число проёмов',{positive:true,integer:true,max:1000});
  const width=number(t['ширина_мм'],'ширину окна',{positive:true,max:3000}),height=number(t['высота_мм'],'высоту окна',{positive:true,max:3000}),depth=number(t['глубина_мм'],'глубину окна',{positive:true,max:3000});
  const metres=(2*height+width)*count/1000,area=metres*depth/1000;
  same(number(t['детали'],'количество деталей',{integer:true}),3*count,'количество белых деталей');
  close(number(t['пог_м'],'метраж типа'),metres,'метраж типа');close(number(t['м2'],'площадь типа'),area,'площадь типа');
  const row=newType('review-white-'+i,name+(floor==null?'':' · этаж '+String(floor)),count,[{side:'Левая',length:height,depth},{side:'Правая',length:height,depth},{side:'Верхняя',length:width,depth}],'white','white','opening');
  windows.push({...row,width,height,depth});
  addCounter(expected,partKey('W',height,depth),2*count);addCounter(expected,partKey('W',width,depth),count);
  knownOpenings+=count;newParts+=3*count;newArea+=area;slopes+=metres;
 }
 const sourceGroups=[];
 for(const [key,color,code,label] of [['антрацит_раскрой','anthracite','A','Антрацит'],['базальт_раскрой','basalt','B','Базальт']]){
  for(const [i,p] of list(g[key],label+' детали').entries()){
   const d=dimensions(p,label),zone=text(p['зона'],'зону детали',300),area=d.length*d.depth*d.count/1e6;
   close(number(p['м2'],'площадь детали'),area,'площадь цветной детали');
   const row=newType('review-'+color+'-'+i,label+' · '+zone,d.count,[{side:zone,length:d.length,depth:d.depth}],'laminated',color,'parts');
   windows.push(row);sourceGroups.push({...d,color,zone,source:'new',typeId:row.id});
   addCounter(expected,partKey(code,d.length,d.depth),d.count);newParts+=d.count;newArea+=area;slopes+=d.length*d.count/1000;unassignedParts+=d.count;
  }
 }
 const stock=g['базальт_склад'];
 if(!record(stock))throw Error('Проверьте складскую деталь');
 const d=dimensions(stock,'Складская деталь'),stockArea=d.length*d.depth*d.count/1e6;
 close(number(stock['м2'],'площадь складской детали'),stockArea,'площадь складской детали');
 const stockValue=stock['стоимость_руб']===null?null:cents(stock['стоимость_руб'],'стоимость складской детали');
 const stockRow=newType('review-basalt-existing','Базальт · существующая складская деталь',d.count,[{side:'Складская деталь',length:d.length,depth:d.depth,stockSource:'existing'}],'laminated','basalt','parts');
 stockRow.stockSource='existing';windows.push(stockRow);sourceGroups.push({...d,color:'basalt',zone:'Складская деталь',source:'existing-stock',costCents:stockValue,typeId:stockRow.id});
 slopes+=d.length*d.count/1000;unassignedParts+=d.count;
 same(newParts,number(g['сэндвич_детали_нового_раскроя'],'число новых деталей',{integer:true}),'число новых деталей');
 close(newArea,number(g['сэндвич_площадь_нового_раскроя_м2'],'площадь новых деталей'),'площадь новых деталей');
 close(slopes,number(g['откосы_пог_м'],'метраж откосов'),'метраж откосов');
 const sills=list(g['подоконники'],'подоконники').map(s=>{
  const label=text(s['марка'],'марку подоконника',200),length=number(s['длина_мм'],'длину подоконника',{positive:true,max:100000}),depth=number(s['глубина_мм'],'глубину подоконника',{positive:true,max:10000}),count=number(s['шт'],'число подоконников',{positive:true,integer:true,max:1000});
  close(length*depth*count/1e6,number(s['м2'],'площадь подоконника'),'площадь подоконника');
  return {label,material:'Антрацит',length,depth,count};
 });
 if(new Set(sills.map(s=>s.label)).size!==sills.length)throw Error('Повтор марки подоконника');
 const sillMetres=sills.reduce((n,s)=>n+s.length*s.count/1000,0),sillArea=sills.reduce((n,s)=>n+s.length*s.depth*s.count/1e6,0);
 close(sillMetres,number(g['подоконники_пог_м'],'метраж подоконников'),'метраж подоконников');close(sillArea,number(g['подоконники_м2'],'площадь подоконников'),'площадь подоконников');
 const angles=g['углы'];
 if(!record(angles))throw Error('Нет карты монтажного угла');
 const barLength=number(angles['хлыст_мм'],'длину угла',{positive:true,max:100000}),anglePieces=new Map();let used=0;
 const bars=list(angles['карта'],'карту угла',1000);
 same(bars.length,number(angles['шт'],'количество углов',{integer:true}),'количество углов');
 for(const bar of bars){
  let length=0;
  for(const part of list(bar['фрагменты'],'фрагменты угла',1000)){
   const label=text(part['подоконник'],'марку угла',200),piece=number(part['длина_мм'],'длину фрагмента',{positive:true});
   length+=piece;addCounter(anglePieces,label,piece);
  }
  if(length>barLength+1e-7)throw Error('Фрагменты не помещаются в монтажный угол');used+=length;
 }
 for(const s of sills){close(anglePieces.get(s.label)||0,s.length*s.count,'угол подоконника '+s.label);anglePieces.delete(s.label);}
 if(anglePieces.size)throw Error('Угол ссылается на неизвестный подоконник');
 close(used,number(angles['сегменты_мм'],'длину углов'),'длина углов');close(bars.length*barLength-used,number(angles['остаток_мм'],'остаток углов'),'остаток углов');
 return {windows,sills,sourceGroups,maps:mapsOf(g,expected),angles:copy(angles),knownOpenings,unassignedParts,newParts,allParts:newParts+d.count,newArea,slopes,sillMetres,sillArea,productionMetres:slopes+sillMetres,kerf,stockCostCents:stockValue};
}
function supplementalGeometry(source,geometry,supplement){
 if(!record(supplement)||supplement.version!==1||supplement.scope!=='colored-parts')throw Error('Неподдерживаемое дополнение геометрии');
 same(supplement.sourceSnapshotId,source['снимок'],'идентификатор исходного снимка дополнения');
 if(typeof supplement.sourceSha256!=='string'||!/^[a-f0-9]{64}$/i.test(supplement.sourceSha256))throw Error('Укажите контрольную сумму исходного файла дополнения');
 const provenance=list(supplement.provenance,'источники дополнения',10);
 if(!provenance.length)throw Error('Нет источника дополнения');
 for(const p of provenance){
  text(p.name,'имя источника дополнения',300);
  if(typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(p.sha256))throw Error('Нет контрольной суммы документа дополнения');
  const pages=list(p.pages,'страницы источника',1000);
  if(!pages.length)throw Error('Не указаны страницы источника');
  for(const page of pages)number(page,'страницу источника',{positive:true,integer:true,max:10000});
 }
 const expectedNew=new Map(),expectedStock=new Map(),actualNew=new Map(),actualStock=new Map(),marks=new Map();
 for(const group of geometry.sourceGroups)addCounter(group.source==='new'?expectedNew:expectedStock,partKey(group.color,group.length,group.depth),group.count);
 const colors={A:'anthracite',B:'basalt'};
 const firstMap=Object.values(geometry.maps)[0];
 if(!firstMap)throw Error('Для проверки группировки нужны исходные марки деталей');
 for(const sheet of firstMap.placements)for(const p of sheet['детали']){
  if(colors[p['цветовой_код']])marks.set(p['марка'],partKey(colors[p['цветовой_код']],p['длина_мм'],p['глубина_мм']));
 }
 const consumedMarks=new Set(),ids=new Set(),windows=[];
 let openingCount=0,unassignedParts=0;
 for(const group of list(supplement.groups,'группы дополнения')){
  const id=text(group.id,'идентификатор группы',100),name=text(group.name,'название группы',300);
  const nativeId='review-supp-'+safeId(id);
  if(ids.has(id))throw Error('Повтор группы дополнения');ids.add(id);
  if(!['opening','parts'].includes(group.kind)||!['anthracite','basalt'].includes(group.color))throw Error('Проверьте вид или цвет группы дополнения');
  const count=number(group.count,'количество групп',{positive:true,integer:true,max:1000}),newHere=new Map(),stockHere=new Map(),pools=new Map();
  for(const pool of list(group.sourcePools??[],'группы складских деталей',100)){
   const poolId=text(pool.id,'идентификатор складской группы',100);
   if(pools.has(poolId))throw Error('Повтор складской группы');
   const length=number(pool.length,'длину складской группы',{positive:true,max:3000}),depth=number(pool.depth,'глубину складской группы',{positive:true,max:3000}),newCount=number(pool.newCount,'новые детали складской группы',{integer:true,max:100000}),existingCount=number(pool.existingCount,'готовые детали складской группы',{integer:true,max:100000});
   if(!newCount&&!existingCount)throw Error('Пустая складская группа');
   pools.set(poolId,{length,depth,newCount,existingCount,assigned:0});
  }
  let pieceCount=0;
  const nativeParts=list(group.parts,'стороны группы',100).map((part,i)=>{
   const side=text(part.side,'сторону детали',200),length=number(part.length,'длину стороны',{positive:true,max:100000}),depth=number(part.depth,'глубину стороны',{positive:true,max:3000});
   let pieces;
   if(part.pieces!==undefined){
    pieces=list(part.pieces,'составляющие стороны',100).map(p=>({length:number(p.length,'длину составляющей',{positive:true,max:3000}),depth:number(p.depth,'глубину составляющей',{positive:true,max:3000})}));
    if(!pieces.length)throw Error('Пустая составная сторона');
    close(pieces.reduce((n,p)=>n+p.length,0),length,'длины составной стороны');
   }else if(length>3000)throw Error('Для длинной стороны нужны исходные составляющие');
   const sourceKind=part.source;
   if(sourceKind!=='new'&&sourceKind!=='existing-stock'&&!(typeof sourceKind==='string'&&sourceKind.startsWith('pool:')))throw Error('Не указан источник детали дополнения');
   for(const p of pieces??[{length,depth}]){
    const key=partKey(group.color,p.length,p.depth);pieceCount+=count;
    if(sourceKind.startsWith('pool:')){
     const pool=pools.get(sourceKind.slice(5));
     if(!pool)throw Error('Неизвестная складская группа');
     close(pool.length,p.length,'длина детали складской группы');close(pool.depth,p.depth,'глубина детали складской группы');
     pool.assigned+=count;
    }else addCounter(sourceKind==='new'?newHere:stockHere,key,count);
   }
   return {id:nativeId+':'+i,side,length,depth,geometry:'straight',enabled:true,...(pieces?{pieces}:{}),
    ...(sourceKind==='existing-stock'?{stockSource:'existing'}:sourceKind.startsWith('pool:')?{stockSource:'unassigned',sourcePool:sourceKind.slice(5)}:{})};
  });
  if(!nativeParts.length)throw Error('Нет деталей группы');
  for(const pool of pools.values()){
   same(pool.assigned,pool.newCount+pool.existingCount,'распределение складской группы');
   const key=partKey(group.color,pool.length,pool.depth);
   if(pool.newCount)addCounter(newHere,key,pool.newCount);
   if(pool.existingCount)addCounter(stockHere,key,pool.existingCount);
  }
  const suppliedMarks=new Map();
  for(const mark of list(group.newMarks,'марки новых деталей',10000)){
   text(mark,'марку новой детали',200);
   if(consumedMarks.has(mark)||!marks.has(mark))throw Error('Повторная или неизвестная марка дополнения');
   consumedMarks.add(mark);addCounter(suppliedMarks,marks.get(mark),1);
  }
  same(stable([...newHere].sort()),stable([...suppliedMarks].sort()),'детали группы и исходные марки');
  for(const [key,n] of newHere)addCounter(actualNew,key,n);
  for(const [key,n] of stockHere)addCounter(actualStock,key,n);
  const native={id:nativeId,name,count,mode:'advanced',geometry:'rectangle',cuttingMaterial:'laminated',color:group.color,
   measurementKind:group.kind,openingCount:group.kind==='opening'?count:null,
   cutPlanningV1:{length:0,depth:0},parts:nativeParts,supplementalGroupId:id,
   ...(pools.size?{sourcePools:copy(group.sourcePools)}:{}),
   ...(group.comment?{comment:text(group.comment,'комментарий группы',2000)}:{})};
  const left=nativeParts.find(p=>p.side==='Левая'),right=nativeParts.find(p=>p.side==='Правая'),top=nativeParts.find(p=>p.side==='Верхняя');
  if(left&&right&&top&&nativeParts.length===3&&left.length===right.length){
   native.width=top.length;native.height=left.length;
   if(left.depth===right.depth&&left.depth===top.depth)native.depth=left.depth;
  }
  if(group.kind==='opening')openingCount+=count;else unassignedParts+=pieceCount;
  windows.push(native);
 }
 same(stable([...actualNew].sort()),stable([...expectedNew].sort()),'новые детали дополнения и исходного снимка');
 same(stable([...actualStock].sort()),stable([...expectedStock].sort()),'складские детали дополнения и исходного снимка');
 same(consumedMarks.size,marks.size,'полнота марок дополнения');
 const originalWhite=geometry.windows.filter(w=>w.color==='white');
 return {...geometry,windows:[...originalWhite,...windows],knownOpenings:geometry.knownOpenings+openingCount,unassignedParts,
  supplementalGrouping:{provenance:copy(provenance),groups:copy(supplement.groups),sourceSha256:supplement.sourceSha256}};
}

function financeOf(source,geometry){
 const q=source['кп'],f=source['финансы']?.['утверждённый_расчёт'];
 if(!record(q)||!record(f))throw Error('Нет явно утверждённого расчёта; выбор финансовой редакции не выполнен');
 let revenue=0,commercialMetres=0,measuredMetres=0;
 const sales=list(q['позиции'],'строки КП').map(r=>{
  const name=text(r['позиция'],'название КП'),quantity=number(r['кп_пог_м'],'метраж КП',{positive:true}),measured=number(r['замер_пог_м'],'замер КП'),price=number(r['тариф_руб_пог_м'],'тариф КП'),amount=cents(r['сумма_руб'],'сумму КП');
  same(rounded(quantity,price),amount,'сумма строки КП');close(quantity-measured,Number(r['разница_пог_м']),'разница метража КП');
  revenue+=amount;commercialMetres+=quantity;measuredMetres+=measured;
  return {name,unit:'п.м.',quantity,measured,price,amountCents:amount};
 });
 same(revenue,cents(q['итого_руб']),'итог КП');close(commercialMetres,number(q['итого_пог_м'],'метраж КП'),'метраж КП');close(measuredMetres,geometry.productionMetres,'производственный метраж');close(number(q['замер_пог_м'],'замер КП'),measuredMetres,'замер КП');close(Number(q['разница_пог_м']),commercialMetres-measuredMetres,'общая разница метража');
 const payroll=list(source['зарплата'],'зарплату').map(r=>{
  const name=text(r['работы'],'работу'),quantity=number(r['пог_м'],'метраж зарплаты',{positive:true}),price=number(r['ставка_руб_пог_м'],'ставку зарплаты'),amountCents=cents(r['сумма_руб'],'зарплату');
  same(rounded(quantity,price),amountCents,'зарплата строки');return {name,unit:'п.м.',quantity,price,amountCents};
 });
 close(payroll.reduce((n,r)=>n+r.quantity,0),geometry.productionMetres,'метраж зарплаты');
 const wages=payroll.reduce((n,r)=>n+r.amountCents,0);same(wages,cents(f['зарплата_руб']),'итог зарплаты');
 const consumables=list(source['расходники'],'расходники').map(r=>{
  const name=text(r['материал'],'материал'),quantity=number(r['план_упаковок'],'количество расходников',{positive:true,integer:true,max:100000}),price=number(r['цена_руб'],'цену расходников'),amountCents=cents(r['сумма_руб'],'стоимость расходников');
  same(rounded(quantity,price),amountCents,'сумма расходника');return {name,unit:'уп.',quantity,price,amountCents};
 });
 const expenses=list(f['строки_затрат'],'затраты').map(r=>{
  if(typeof r['включено_в_затраты']!=='boolean')throw Error('Укажите включение строки затрат');
  const name=text(r['позиция'],'статью затрат'),included=r['включено_в_затраты'],amountCents=cents(r['сумма_руб'],'строку затрат'),known=consumables.filter(x=>x.name===name);
  if(known.length>1)throw Error('Неоднозначная строка расходников');
  if(known.length)same(known[0].amountCents,amountCents,'расходники в финансовой редакции');
  return {name,included,amountCents,comment:r['комментарий']??null,...(known[0]?{quantity:known[0].quantity,unit:known[0].unit,price:known[0].price}:{quantity:null,unit:null,price:null})};
 });
 const baseExpenses=expenses.filter(r=>r.included).reduce((n,r)=>n+r.amountCents,0),materials=cents(f['материалы_руб']),transport=cents(f['транспорт_руб']);
 same(baseExpenses,materials+transport,'материалы и транспорт');same(baseExpenses+wages,cents(f['расходы_без_комиссий_руб']),'затраты до комиссий');
 const rates=list(source['исходные_параметры_пользователя']?.['комиссии_проц'],'ставки комиссий',2);
 if(rates.length!==2)throw Error('Нужны две исходные ставки комиссий');
 const commissions=[['Банк','комиссия_банк_руб'],['Посредник','комиссия_сергею_руб']].map(([name,key],i)=>{
  const rate=number(rates[i],'ставку комиссии',{max:100}),amountCents=cents(f[key],'комиссию');
  same(rounded(revenue/100,rate/100),amountCents,'отдельная комиссия');return {name,rate,amountCents,sourceKey:key};
 });
 const commission=commissions.reduce((n,r)=>n+r.amountCents,0),fee=commissions.reduce((n,r)=>n+r.rate,0),cost=baseExpenses+wages+commission,profit=revenue-cost;
 if(fee>100)throw Error('Сумма комиссий превышает 100%');
 if(rounded(revenue/100,fee/100)!==commission)throw Error('Раздельное округление комиссий требует поддержки ядром; исходные суммы сохранены в файле');
 same(cost,cents(f['затраты_руб']),'полные известные затраты');same(profit,cents(f['прибыль_до_налогов_руб'],'прибыль',true),'прибыль');
 if(f['маржа_проц']!==undefined)same(rounded(profit/revenue,100),cents(f['маржа_проц'],'маржу',true),'маржа');
 if(f['себестоимость_руб_пог_м_замера']!==undefined)same(rounded(cost/100/geometry.productionMetres,1),cents(f['себестоимость_руб_пог_м_замера']),'себестоимость метра');
 if(f['прибыль_руб_пог_м_замера']!==undefined)same(rounded(profit/100/geometry.productionMetres,1),cents(f['прибыль_руб_пог_м_замера'],'прибыль метра',true),'прибыль метра');
 const vatLabel=text(q['ндс'],'налоговый режим');
 if(!/^без\s+ндс(?:\b|\s|$)/iu.test(vatLabel))throw Error('Ставка НДС не задана числом; автоматический перенос налогового режима остановлен');
 if(q['фактически_получено_руб']!==null&&q['фактически_получено_руб']!==undefined&&Number(q['фактически_получено_руб'])!==0)throw Error('Снимок содержит фактическую оплату; требуется отдельная сверка');
 const rows=expenses.filter(r=>r.included).map(r=>[r.name,r.unit??'сумма',r.quantity??1,r.price??r.amountCents/100]);
 rows.push(...payroll.map(r=>['Монтаж · '+r.name,r.unit,r.quantity,r.price]));
 same(rows.reduce((n,r)=>n+rounded(r[2],r[3]),0),baseExpenses+wages,'передаваемые строки затрат');
 const totalMetres=geometry.productionMetres;
 return {sales,payroll,expenses,consumables,commissions,revenue,commercialMetres,measuredMetres,materials,transport,wages,commission,fee,cost,profit,baseCost:baseExpenses+wages,rows,vat:0,vatLabel,margin:revenue?profit/revenue*100:null,productionMetres:totalMetres};
}
const money=n=>(n/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
const metric=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
 function supplementalOrder(source,value){
 if(!record(value)||value.version!==1)throw Error('Неподдерживаемое дополнение заказа');
 const allowed=['version','sourceSnapshotId','sourceSha256','customerName','note','provenance'];
 if(Object.keys(value).some(k=>!allowed.includes(k)))throw Error('Неподдерживаемые поля дополнения заказа');
 same(value.sourceSnapshotId,source['снимок'],'идентификатор исходного снимка дополнения заказа');
 if(typeof value.sourceSha256!=='string'||!/^[a-f0-9]{64}$/i.test(value.sourceSha256))throw Error('Укажите контрольную сумму исходного файла заказа');
 const customerName=text(value.customerName,'заказчика',500),note=text(value.note,'границу заказа / счёта',4000);
 const provenance=list(value.provenance,'источники реквизитов',10);
 if(!provenance.length)throw Error('Нет источника реквизитов');
 for(const p of provenance){
  text(p.name,'имя источника реквизитов',300);
  if(typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/i.test(p.sha256))throw Error('Нет контрольной суммы источника реквизитов');
  const pages=list(p.pages,'страницы источника реквизитов',1000);
  if(!pages.length)throw Error('Не указаны страницы источника реквизитов');
  for(const page of pages)number(page,'страницу источника',{positive:true,integer:true,max:10000});
 }
 return {...copy(value),customerName,note};
}
function preview(input){
 const source=parse(input),supplement=source.supplementalGeometryV1??null,orderSupplement=source.supplementalOrderV1??null;
 delete source.supplementalGeometryV1;
 delete source.supplementalOrderV1;
 const sourceId=text(source['снимок'],'идентификатор снимка',200),name=text(source['проект'],'название проекта',200);
 const date=text(source['дата'],'дату снимка',10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('Некорректная дата снимка');
 let geometry=geometryOf(source);
 if(supplement)geometry=supplementalGeometry(source,geometry,supplement);
 const orderDetails=orderSupplement?supplementalOrder(source,orderSupplement):null;
 if(orderDetails&&supplement)same(orderDetails.sourceSha256,supplement.sourceSha256,'контрольные суммы исходника дополнений');
 const finance=financeOf(source,geometry);
 const warnings=['Переносится план. Финансовые операции, оплаты, закупки и движения склада не создаются.',
  geometry.unassignedParts+' отдельных деталей сохранены без выдуманного числа проёмов. Известные узлы взяты из исходников; размеры не достраиваются.',
  'Исходные карты раскроя сохранены отдельно от нового расчёта. Складская деталь входит в замеры, но исключена из новых заготовок.',
  'Карты рассчитаны с шириной реза '+metric(geometry.kerf)+' мм. Перед производством нужна проверка технологии.',
  ...list(source['ограничения']??[],'ограничения',100).map(s=>text(s,'ограничение',2000))];
 if(geometry.stockCostCents===null)warnings.push('Себестоимость существующей складской детали неизвестна и не учтена. Прибыль предварительная, по известным затратам.');
 const summary={
  sourceId,date,name,...(orderDetails?{customerName:orderDetails.customerName,orderNote:orderDetails.note}:{}),commercialMetres:finance.commercialMetres,productionMetres:geometry.productionMetres,
  knownOpeningCount:geometry.knownOpenings,unassignedPartCount:geometry.unassignedParts,
  newPartCount:geometry.newParts,partCount:geometry.allParts,sillCount:geometry.sills.reduce((n,s)=>n+s.count,0),
  revenueCents:finance.revenue,knownCostCents:finance.cost,knownProfitCents:finance.profit,
  stockCostCents:geometry.stockCostCents,
  lines:[
   name+' · '+sourceId+' · '+date,
   ...(orderDetails?['Заказчик: '+orderDetails.customerName,orderDetails.note]:[]),
   'КП: '+money(finance.revenue)+' · коммерческий метраж '+metric(finance.commercialMetres)+' м',
   'Замеры: '+metric(geometry.slopes)+' м откосов + '+metric(geometry.sillMetres)+' м подоконников = '+metric(geometry.productionMetres)+' м',
   'Проёмы / узлы с указанным количеством: '+geometry.knownOpenings+'; отдельные детали: '+geometry.unassignedParts+' (число проёмов не задано)',
   'Новые заготовки: '+geometry.newParts+' · всего деталей откосов со складской: '+geometry.allParts+' · подоконников: '+geometry.sills.reduce((n,s)=>n+s.count,0),
   'Материалы: '+money(finance.materials)+' · зарплата: '+money(finance.wages)+' · транспорт: '+money(finance.transport),
   'Комиссии: '+finance.commissions.map(c=>c.name+' '+metric(c.rate)+'% — '+money(c.amountCents)).join('; '),
   'Известные затраты: '+money(finance.cost)+' · предварительная прибыль до налогов по известным затратам: '+money(finance.profit),
   ...Object.entries(geometry.maps).map(([format,map])=>'Карта '+format+': '+map.sheets+' листов · '+map.parts+' новых деталей'),
   'Создаётся один новый черновик с полным приватным источником. Существующие заказы сохраняются.'
  ]
 };
 const {windows:typedWindows,...typedGeometry}=geometry,{rows:typedRows,...typedFinance}=finance;
 const typed={geometry:typedGeometry,finance:typedFinance,provenance:copy(source['источники']??{}),sourceStatus:source['статус']??null,boundaries:source['границы']??null,...(orderDetails?{orderDetails}:{} )};
 const terms={fee:finance.fee,vat:0,commissionRowsV1:copy(finance.commissions)};
 const formats=new Set(finance.expenses.filter(r=>r.included).flatMap(r=>{
  const match=/сэндвич.*?(\d+)\s*[×xх]\s*(\d+)/iu.exec(r.name);
  return match?[Number(match[1])+'x'+Number(match[2])]:[];
 }));
 let cuttingSettings;
 if(formats.size===1){
  const key=[...formats][0],map=geometry.maps[key];
  if(map){terms.format=map.height;cuttingSettings={width:map.width,height:map.height,allowance:{length:0,depth:0}};}
 }
 const materialRows=finance.expenses.filter(r=>r.included&&r.quantity===null&&/^(?:ламинация|монтажный\s+угол)(?=$|[\s,.:;(/-])/iu.test(r.name)).map(r=>({name:r.name,unit:'сумма'}));
 const order={
  id:'private-review-'+safeId(sourceId),name,parent:null,status:'Просчёт',
  ...(orderDetails?{counterparty:orderDetails.customerName,customer:orderDetails.customerName,customerSame:true,reviewOrderNoteV1:orderDetails.note}:{}),
  windowTypes:geometry.windows,importedSillsV1:geometry.sills,importedCostsV1:finance.rows,
  importedPaidWorksV1:[],importedTermsV1:terms,
  quoteDraftsV1:{mode:'simple',simple:finance.sales.map(r=>[r.name,r.unit,r.quantity,r.price]),extended:[],fee:finance.fee,vat:0,commissionRowsV1:copy(finance.commissions)},
  quoteVersionsV1:[],
  ...(cuttingSettings?{cuttingSettings}:{}),
  fullReviewV1:{version:1,sourceId,source:copy(source),supplementalGeometryV1:copy(supplement),supplementalOrderV1:copy(orderDetails),typed,summary:copy(summary),warnings:[...warnings]}
 };
 // Tag only ambiguous rows; known categories are already handled by the real engine.
 order.importedMaterialRowsV1=materialRows;
 order.fullReviewV1.nativeBaseline=nativeState(order);
 return {sourceId,source,supplementalGeometryV1:copy(supplement),supplementalOrderV1:copy(orderDetails),canonical:stable({source,supplementalGeometryV1:supplement,supplementalOrderV1:orderDetails}),order,summary,warnings};
}
// A source placement is a slot in the imported order, not a catalog window type.
const slotKey=(typeId,partId,copyNo,segment)=>JSON.stringify([typeId,partId,copyNo,segment]);
function stockTargets(order){
 const source=order?.fullReviewV1;
 if(!source)return {required:0,targets:[],groups:new Map()};
 const sourceGroups=source.typed?.geometry?.sourceGroups;
 if(!Array.isArray(sourceGroups))throw Error('Нет исходных групп складских деталей');
 const expected=new Map(),add=(map,key,n)=>map.set(key,(map.get(key)||0)+n);
 for(const row of sourceGroups.filter(r=>r.source==='existing-stock')){
  if(!Number.isSafeInteger(row.count)||row.count<1)throw Error('Некорректное количество складских деталей');
  add(expected,partKey(row.color,row.length,row.depth),row.count);
 }
 const required=[...expected.values()].reduce((a,b)=>a+b,0),actual=new Map(),groups=new Map(),targets=[];
 for(const row of order.windowTypes??[]){
  const pools=new Map(),count=row.count;
  if(!row.stockSource&&!(row.sourcePools?.length)&&!row.parts?.some(p=>p.stockSource))continue;
  if(typeof row.id!=='string'||!row.id||!Number.isSafeInteger(count)||count<1||count>1000)throw Error('Проверьте исходные позиции складских деталей');
  for(const p of row.sourcePools??[]){
   if(typeof p.id!=='string'||!p.id||pools.has(p.id)||!Number.isSafeInteger(p.existingCount)||p.existingCount<0||!Number.isSafeInteger(p.newCount)||p.newCount<0)throw Error('Некорректная складская группа');
   pools.set(p.id,{...p,actual:0});
  }
  for(const part of row.parts??[]){
   if(!part.stockSource||part.enabled===false)continue;
   if(typeof part.id!=='string'||!part.id||typeof part.side!=='string'||!part.side.trim()||part.geometry!=='straight')throw Error('Нужна исходная прямая сторона с идентификатором');
   if(!['existing','unassigned'].includes(part.stockSource))throw Error('Неизвестный источник складской детали');
   const pool=part.stockSource==='unassigned'?pools.get(part.sourcePool):null;
   if(part.stockSource==='unassigned'&&!pool)throw Error('Не найдена исходная складская группа');
   for(const [index,piece] of (part.pieces?.length?part.pieces:[part]).entries()){
    const {length}=piece,depth=piece.depth??part.depth,segment=index+1;
    if(![length,depth].every(n=>Number.isFinite(n)&&n>0)||pool&&(length!==pool.length||depth!==pool.depth))throw Error('Размер складской стороны изменился');
    const group=JSON.stringify(pool?[row.id,'pool',pool.id]:[row.id,'side',part.id,segment]);
    if(pool)pool.actual+=count;
    else add(actual,partKey(row.color,length,depth),count);
    const limit=pool?.existingCount??count;
    if(!limit)continue;
    groups.set(group,limit);
    for(let copyNo=1;copyNo<=count;copyNo++){
     if(targets.length>=100000)throw Error('Слишком много позиций складских деталей');
     targets.push({id:slotKey(row.id,part.id,copyNo,segment),typeId:row.id,partId:part.id,segment,copyNo,group,
      length,depth,color:row.color,side:part.side,typeName:row.name,opening:row.measurementKind==='opening',count});
    }
   }
  }
  for(const p of pools.values()){
   if(p.actual!==p.existingCount+p.newCount)throw Error('Состав исходной складской группы изменился');
   if(p.existingCount)add(actual,partKey(row.color,p.length,p.depth),p.existingCount);
  }
 }
 same(stable([...actual].sort()),stable([...expected].sort()),'складские детали и стороны исходного снимка');
 return {required,targets,groups};
}
const targetSignature=t=>stable([t.id,t.group,t.side,t.length,t.depth,t.color,t.count,t.opening]);
function readStockLinks(order,plan=stockTargets(order)){
 const links=order?.reviewStockLinksV1??[];
 if(!Array.isArray(links))throw Error('Некорректные привязки складских деталей');
 const targets=new Map(plan.targets.map(t=>[t.id,t])),keys=new Set(),slots=new Set(),used=new Map();
 if(targets.size!==plan.targets.length)throw Error('Стороны складской детали не уникальны');
 const rows=new Map((links.length?order.windowTypes??[]:[]).map(row=>[row.id,row]));
 const sourceGroups=new Map((links.length?order.fullReviewV1?.supplementalGeometryV1?.groups??[]:[]).map(g=>['review-supp-'+safeId(g.id),g.id]));
 for(const link of links){
  const t=targets.get(link?.targetId);
  if(!t||link.targetSignature!==targetSignature(t)||typeof link.key!=='string'||!link.key||slots.has(t.id)||keys.has(link.key))
   throw Error('Привязка складской детали не соответствует стороне. Сначала снимите привязку.');
  // A mutable row ID and equal dimensions alone cannot identify a source opening.
  const sourceGroup=sourceGroups.get(t.typeId),row=rows.get(t.typeId);
  if((sourceGroup!==undefined||t.typeId.startsWith('review-supp-')||row?.supplementalGroupId!==undefined)&&
     (sourceGroup===undefined||row?.supplementalGroupId!==sourceGroup))
   throw Error('Изменилась исходная группа проёма с номерной деталью. Привязка не перенесена.');
  slots.add(t.id);keys.add(link.key);
  const n=(used.get(t.group)||0)+1;used.set(t.group,n);
  if(n>plan.groups.get(t.group))throw Error('Превышено число готовых деталей исходной группы');
 }
 return {links,targets,keys,slots,used};
}
function validateStockLinks(orders){
 const keys=new Set();
 for(const order of orders){
  if(order.reviewStockLinksV1===undefined)continue;
  if(!Array.isArray(order.reviewStockLinksV1))throw Error('Некорректные привязки складских деталей');
  if(!order.reviewStockLinksV1.length)continue;
  for(const key of readStockLinks(order).keys){
   if(keys.has(key))throw Error('Складская деталь уже привязана к другому заказу');
   keys.add(key);
  }
 }
}
function coversDetail(piece,t,allowPrepared=false){
 if(piece?.width!==t.length||piece.height!==t.depth||typeof piece.location!=='string'||!piece.location.trim()||
  !allowPrepared&&piece.location.startsWith('prepared:')||typeof piece.materialId!=='string'||!piece.materialId||
  piece.color&&piece.color!==t.color||piece.finish==='white'&&t.color!=='white')return false;
 if(piece.cells===undefined)return true;
 if(!Array.isArray(piece.cells)||!piece.cells.length)return false;
 const cells=piece.cells;
 let area=0;
 for(let i=0;i<cells.length;i++){
  const {x,y,w,h}=cells[i]??{};
  if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>t.length||y+h>t.depth)return false;
  area+=w*h;
  for(let j=0;j<i;j++){const c=cells[j];if(Math.min(x+w,c.x+c.w)>Math.max(x,c.x)&&Math.min(y+h,c.y+c.h)>Math.max(y,c.y))return false;}
 }
 return Math.abs(area-t.length*t.depth)<1e-7;
}
const reservationMatches=(piece,order,link)=>piece?.status==='reserved'&&
 piece.reviewStockReservationV1?.orderId===String(order.id)&&piece.reviewStockReservationV1?.targetId===link.targetId;
const lifecycleId=(phase,orderId,stockKey,attempt=1)=>'review-stock:'+phase+':'+
 encodeURIComponent(JSON.stringify(attempt===1?[String(orderId),stockKey]:[String(orderId),stockKey,attempt]));
const preparedLocation=orderId=>'prepared:'+encodeURIComponent(String(orderId));
const attemptKey=(orderId,key)=>JSON.stringify([String(orderId),key]);
const stockDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date);
function stockHistory(journal){
 const active=new Map(),attempts=new Map(),lastReturns=new Map(),ids=new Set();
 const invalid=()=>{throw Error('Проводка складской детали без привязки к выдаче или с неверной историей');};
 for(const t of journal){
  const phase=t.reviewStockPhase;
  if(!phase)continue;
  const key=t.reviewStockKey,target=t.reviewStockTarget,now=active.get(key),issue=now?.issue;
  if(typeof key!=='string'||!key||typeof target!=='string'||!target||ids.has(t.id)||!stockDate(t.date))invalid();
  ids.add(t.id);
  if(phase==='issue'){
   const orderId=t.preparedOrderId,slot=attemptKey(orderId,key),attempt=(attempts.get(slot)??0)+1;
   if(orderId==null||!String(orderId).trim()||now||t.id!==lifecycleId('issue',orderId,key,attempt)||
    t.kind!=='stockMove'||t.orderId!==null||t.toLocation!==preparedLocation(orderId)||
    typeof t.location!=='string'||!t.location.trim()||t.location.startsWith('prepared:')||
    typeof t.materialId!=='string'||!t.materialId||!['м²','м2'].includes(t.unit)||!Number.isFinite(t.qty)||t.qty<=0||
    !Number.isFinite(t.materialFactor)||t.materialFactor<=0||typeof t.materialBaseUnit!=='string'||!t.materialBaseUnit||
    t.amount!==0||t.price!==0||t.done!==true||t.paid!==false||t.correctionOf!=null||
    t.date<(lastReturns.get(key)?.date??''))invalid();
   attempts.set(slot,attempt);active.set(key,{issue:t,attempt});
  }else if(phase==='return'){
   if(!issue||now.install||t.id!==lifecycleId('return',issue.preparedOrderId,key,now.attempt)||
    t.kind!=='stockMove'||t.orderId!==null||t.preparedOrderId!==issue.preparedOrderId||t.date<issue.date||
    t.correctionOf!==issue.id||t.reviewStockIssueId!==issue.id||target!==issue.reviewStockTarget||
    t.location!==issue.toLocation||t.toLocation!==issue.location||t.materialId!==issue.materialId||
    t.unit!==issue.unit||t.materialFactor!==issue.materialFactor||t.materialBaseUnit!==issue.materialBaseUnit||
    t.qty!==issue.qty||t.amount!==0||t.price!==0||t.done!==true||t.paid!==false||!String(t.comment??'').trim())invalid();
   active.delete(key);lastReturns.set(key,t);
  }else if(phase==='install'){
   if(!issue||now.install||t.id!==lifecycleId('install',issue.preparedOrderId,key)||t.reviewStockIssueId!==issue.id)invalid();
   now.install=t;
  }else invalid();
 }
 return {active,attempts,lastReturns};
}
function hasPendingStockIssue(orderId,journal){
 const {active}=stockHistory(journal);
 return [...active.values()].some(({issue,install})=>!install&&String(issue.preparedOrderId)===String(orderId));
}
function stockLifecycle(order,link,ledger,journal,history=stockHistory(journal)){
 const stock=ledger?.items?.filter(p=>p.key===link.key)??[];
 const {issue,install,attempt}=history.active.get(link.key)??{};
 const owner=stock[0]?.reviewStockReservationV1,loc=preparedLocation(order.id);
 if(stock.length!==1||owner?.orderId!==String(order.id)||owner.targetId!==link.targetId)throw Error('Складская деталь не принадлежит этой привязке');
 const piece=stock[0],area=piece.width*piece.height/1e6;
 const tagged=t=>t?.reviewStockTarget===link.targetId&&t.materialId===piece.materialId&&['м²','м2'].includes(t.unit)&&t.qty===area&&t.done===true;
 if(issue&&(!tagged(issue)||issue.preparedOrderId!==order.id||piece.location!==loc))throw Error('Проверьте запись выдачи складской детали');
 if(!issue&&piece.location.startsWith('prepared:'))throw Error('Нет связанной записи выдачи складской детали');
 if(install&&(!tagged(install)||install.kind!=='stockOut'||install.orderId!==order.id||install.location!==loc||
  install.date<issue.date||install.unit!==issue.unit||install.materialFactor!==issue.materialFactor||
  install.materialBaseUnit!==issue.materialBaseUnit||!install.stageId||install.workId==null||
  !(Number.isFinite(install.brigadeId)||typeof install.brigadeId==='string'&&install.brigadeId.trim())||
  !journal.some(t=>t.kind==='salaryPlan'&&t.done===true&&t.stageId===install.stageId&&
   t.orderId===install.orderId&&t.workId===install.workId&&t.brigadeId===install.brigadeId)))throw Error('Проверьте связь детали с этапом монтажа');
 if(piece.status!==(install?'used':'reserved'))throw Error('Состояние складской детали не соответствует журналу');
 // After installation the warehouse may assign this number to a new remnant.
 if(!install&&ledger.items.some(p=>p!==piece&&p.number===piece.number&&['available','reserved'].includes(p.status)))
  throw Error('Повтор номера активной складской детали №'+piece.number);
 return {piece,issue,install,attempt,status:install?'installed':issue?'issued':'reserved',area,location:loc};
}
function issueStockDetail({order,link,ledger,journal,material,unit,date}){
 if(order.archived||['Закрыто','Выполнено','Отказ'].includes(order.status))throw Error('Заказ недоступен для выдачи');
 const history=stockHistory(journal),state=stockLifecycle(order,link,ledger,journal,history),{piece,location,area}=state;
 if(state.status!=='reserved')throw Error('Деталь уже выдана');
 if(piece.materialId!==material?.id||!['м²','м2'].includes(unit?.name)||!(unit.factor>0)||!Number.isFinite(unit.factor)||
  !stockDate(date))throw Error('Проверьте материал, единицу и дату выдачи');
 if(date<(history.lastReturns.get(link.key)?.date??''))throw Error('Выдача не может быть раньше возврата детали');
 const attempt=(history.attempts.get(attemptKey(order.id,link.key))??0)+1;
 const entry={id:lifecycleId('issue',order.id,link.key,attempt),kind:'stockMove',orderId:null,preparedOrderId:order.id,
  materialId:material.id,materialBaseUnit:material.unit,materialFactor:unit.factor,unit:unit.name,qty:area,
  date,location:piece.location,toLocation:location,amount:0,price:0,done:true,paid:false,name:material.name,
  category:'Перемещение материалов',comment:'Выдача готовой детали №'+piece.number+' в заказ',
  reviewStockPhase:'issue',reviewStockKey:link.key,reviewStockTarget:link.targetId};
 return {entry,ledger:{...ledger,items:ledger.items.map(p=>p===piece?{...p,location}:p)}};
}
function returnStockDetail({order,link,ledger,journal,date}){
 if(order.archived||['Закрыто','Выполнено','Отказ'].includes(order.status))throw Error('Заказ недоступен для возврата');
 const state=stockLifecycle(order,link,ledger,journal),{piece,issue,attempt}=state;
 if(state.status!=='issued')throw Error('Возврат возможен только для выданной, ещё не смонтированной детали');
 if(!stockDate(date)||date<issue.date)throw Error('Дата возврата не может быть раньше выдачи');
 const entry={...issue,id:lifecycleId('return',order.id,link.key,attempt),date,location:issue.toLocation,toLocation:issue.location,
  correctionOf:issue.id,reviewStockIssueId:issue.id,reviewStockPhase:'return',comment:'Возврат детали №'+piece.number+' в резерв до монтажа'};
 delete entry.favorite;
 return {entry,ledger:{...ledger,items:ledger.items.map(p=>p===piece?{...p,location:issue.location}:p)}};
}
// A confirmed sheet and a numbered stock reservation must cover disjoint
// copies of the same source group. Equal sheet areas cannot prove this.
function validateStockCut(order,cuts,plan,{targets,slots}){
 const fail=()=>{throw Error('Карта раскроя не совпадает с привязкой складской детали. Проверьте номер проёма, сторону и сегмент.');};
 const id=String(order.id);
 const own=cuts.filter(c=>{
  if(!c||c.participantIds!==undefined&&!Array.isArray(c.participantIds))fail();
  // A joint cut can be filed under a parent which is not a participant.
  const participants=c.participantIds??c.movements?.map(m=>m.orderId)??[c.orderId];
  return participants.some(v=>String(v)===id);
 });
 if(!own.length)return;
 if(own.length!==1||slots.size!==plan.required)fail();
 const [cut]=own;
 if(String(cut.orderId)!==id||cut.participantIds?.length>1||!Array.isArray(cut.result?.sheets))fail();
 // windowId in an older production map is a display name. Imported part
 // IDs are scoped to a source group, even after renaming or reordering it.
 const groups=new Map(),remaining=new Set();
 for(const t of targets.values()){
  if(groups.has(t.partId)&&groups.get(t.partId)!==t.typeId)fail();
  groups.set(t.partId,t.typeId);
  if(!slots.has(t.id))remaining.add(t.id);
 }
 for(const sheet of cut.result.sheets){
  if(!Array.isArray(sheet?.parts))fail();
  for(const p of sheet.parts){
   if(!groups.has(p?.partId))continue;
   const key=slotKey(groups.get(p.partId),p.partId,p.copy,p.segment);
   if(!remaining.delete(key)||p.side!==targets.get(key).side||p.orderId!=null&&String(p.orderId)!==id)fail();
  }
 }
 if(remaining.size)fail();
}
function validateStockReservationLedger(orders,ledger,journal=[]){
 validateStockLinks(orders);
 if(!record(ledger)||!Array.isArray(ledger.items)||ledger.items.some(p=>!record(p))||
    ledger.cuts!==undefined&&!Array.isArray(ledger.cuts))throw Error('Некорректный реестр складских деталей');
 const history=stockHistory(journal),reservations=new Map();
 for(const order of orders){
  if(!order.reviewStockLinksV1?.length)continue;
  const plan=stockTargets(order),checked=readStockLinks(order,plan),{links,targets}=checked;
  validateStockCut(order,ledger.cuts??[],plan,checked);
  for(const link of links){
   let state;
   try{state=stockLifecycle(order,link,ledger,journal,history);}
   catch(e){throw Error('Копия не содержит соответствующую складскую деталь заказа. '+e.message);}
   if(!Number.isSafeInteger(state.piece.number)||state.piece.number<1)throw Error('Некорректный номер привязанной складской детали');
   if(!coversDetail(state.piece,targets.get(link.targetId),!!state.issue))throw Error('Размеры привязанной складской детали изменились');
   reservations.set(link.key,state.piece);
  }
 }
 if(ledger.items.some(p=>p.reviewStockReservationV1&&reservations.get(p.key)!==p))throw Error('Копия содержит резерв без привязки к заказу');
 if([...history.active.keys()].some(key=>!reservations.has(key)))throw Error('Проводка складской детали без привязки к заказу');
}
function stockCandidates({order,orders,ledger,catalog,targetId}){
 if(!Array.isArray(ledger?.items))throw Error('Некорректный реестр складских деталей');
 const plan=stockTargets(order),{targets,slots,used}=readStockLinks(order,plan),t=targets.get(targetId);
 if(!t||slots.has(t.id)||(used.get(t.group)||0)>=plan.groups.get(t.group))return [];
 const claimed=new Set(orders.flatMap(o=>Array.isArray(o.reviewStockLinksV1)?o.reviewStockLinksV1.map(x=>x.key):[]));
 const counts=new Map(),numbers=new Map(),materials=new Set(catalog.map(m=>m.id));
 for(const item of ledger.items){
  counts.set(item?.key,(counts.get(item?.key)||0)+1);
  if(item&&['available','reserved'].includes(item.status))numbers.set(item.number,(numbers.get(item.number)||0)+1);
 }
 return ledger.items.filter(item=>item&&typeof item.key==='string'&&item.key&&counts.get(item.key)===1&&item.status==='available'&&
  Number.isSafeInteger(item.number)&&item.number>0&&numbers.get(item.number)===1&&
  !item.reviewStockReservationV1&&!claimed.has(item.key)&&materials.has(item.materialId)&&coversDetail(item,t));
}
function changeStockLink({order,orders,ledger,catalog,targetId,stockKey,confirmAppearance=false,remove=false,journal=[]}){
 if(!order?.fullReviewV1||order.archived||['Закрыто','Выполнено','Отказ'].includes(order.status))throw Error('Заказ недоступен для привязки');
 if(!Array.isArray(ledger?.items))throw Error('Некорректный реестр складских деталей');
 if((ledger.cuts??[]).some(c=>(c.participantIds??[c.orderId]).some(id=>String(id)===String(order.id))))throw Error('Раскрой уже проведён. Привязка защищена.');
 const plan=stockTargets(order),{targets,links}=readStockLinks(order,plan);
 if(remove){
  const link=links.find(x=>x.targetId===targetId);
  if(!link)throw Error('Привязка уже снята');
  if(stockHistory(journal).active.has(link.key))throw Error('Сначала верните выданную деталь.');
  const matching=ledger.items.filter(p=>p.key===link.key&&reservationMatches(p,order,link));
  if(matching.length>1)throw Error('Повтор идентификатора на складе');
  const items=ledger.items.map(p=>{if(p!==matching[0])return p;const {reviewStockReservationV1,...rest}=p;return {...rest,status:'available'};});
  return {order:{...order,reviewStockLinksV1:links.filter(x=>x!==link)},ledger:{...ledger,items}};
 }
 if(typeof stockKey!=='string'||!stockKey)throw Error('Выберите конкретную складскую деталь');
 const piece=stockCandidates({order,orders,ledger,catalog,targetId}).find(x=>x.key===stockKey);
 if(!piece)throw Error('Складская деталь недоступна или не подходит. Проверьте выбор.');
 if(!piece.color&&confirmAppearance!==true)throw Error('Подтвердите цвет и направление детали');
 const link={targetId,key:piece.key,targetSignature:targetSignature(targets.get(targetId))};
 const items=ledger.items.map(p=>p===piece?{...p,status:'reserved',reviewStockReservationV1:{orderId:String(order.id),targetId}}:p);
 const next={...order,reviewStockLinksV1:[...links,link]};
 readStockLinks(next,plan);
 return {order:next,ledger:{...ledger,items},piece};
}
function newCutParts(order,spec,ledger,journal=[]){
 const plan=stockTargets(order),{links,targets,slots}=readStockLinks(order,plan);
 if(links.length!==plan.required)throw Error('Сначала нужно сопоставить складскую деталь с замером и исключить её из новых заготовок. Сторона не выбирается автоматически.');
 if(!links.length)return spec.parts;
 if(!Array.isArray(ledger?.items))throw Error('Некорректный реестр складских деталей');
 const history=stockHistory(journal);
 for(const link of links){
  try{const state=stockLifecycle(order,link,ledger,journal,history);if(!coversDetail(state.piece,targets.get(link.targetId),!!state.issue))throw Error();}
  catch{throw Error('Привязанная складская деталь изменилась. Откройте привязку заново.');}
 }
 const actual=new Set(),seen=new Set(),totals=new Map();let offset=0;
 for(const row of spec.rows)totals.set(row.id,(totals.get(row.id)??0)+row.count);
 const parts=spec.rows.flatMap(row=>{
  const count=(row.parts??[]).filter(p=>p.enabled!==false).reduce((n,p)=>n+(p.pieces?.length||1),0);
  const group=spec.parts.slice(offset,offset+count);offset+=count;
  return group.flatMap(part=>{
   const copyNos=[];
   const physical=part.copyNos??Array.from({length:part.count},(_,i)=>i+1);
   if(!Array.isArray(physical)||physical.length!==part.count||
      Array.from(physical).some(i=>!Number.isSafeInteger(i)||i<1||i>totals.get(row.id)))
    throw Error('Некорректные номера проёмов в раскрое');
   for(const i of physical){
    const key=slotKey(row.id,part.partId,i,part.segment);
    if(seen.has(key))throw Error('Повтор экземпляра стороны в раскрое');
    seen.add(key);
    if(slots.has(key)){
     const t=targets.get(key);
     if(t.length!==part.length||t.depth!==part.depth||t.side!==part.side||t.count!==totals.get(row.id))throw Error('Размеры привязанной стороны изменились');
     actual.add(key);
    }else copyNos.push(i);
   }
   const remaining=copyNos.length;
   if(remaining===part.count)return [part];
   return remaining?[{...part,count:remaining,copyNos,area:part.length*part.depth*remaining/1e6,linear:part.length*remaining/1000}]:[];
  });
 });
 if(offset!==spec.parts.length||actual.size!==slots.size||plan.targets.some(t=>!seen.has(t.id)))
  throw Error('Нельзя однозначно исключить привязанные стороны из раскроя');
 return parts;
}
function nativeState(order){
 const fields=Object.fromEntries(Object.entries(order).filter(([key])=>/^(?:window|imported|quote|calculation|cutting|jointEstimate|price|material|production|finance)/.test(key)||['counterparty','customer','customerSame','reviewOrderNoteV1'].includes(key)));
 return stable(fields);
}
function freshness(order){
 const archive=order?.fullReviewV1;
 if(!archive)return null;
 const fresh=typeof archive.nativeBaseline==='string'&&archive.nativeBaseline===nativeState(order);
 return {fresh,label:fresh?'Исходный снимок при импорте. Суммы сверены с черновиком.':'Исходный снимок при импорте. Данные заказа изменены; суммы ниже исторические.'};
}
function orderKey(name){return String(name).trim().toLocaleLowerCase('ru').replace(/\s*—\s*\d+\s*окна?$/iu,'').replace(/\s+/g,'');}
function apply(database,review){
 if(!record(database)||!Array.isArray(database.orders)||!Array.isArray(database.journal))throw Error('База заказов недоступна');
 if(!record(review)||!record(review.source))throw Error('Сначала проверьте полный расчёт');
 const fresh=preview({...review.source,...(review.supplementalGeometryV1?{supplementalGeometryV1:review.supplementalGeometryV1}:{}),...(review.supplementalOrderV1?{supplementalOrderV1:review.supplementalOrderV1}:{})});
 if(fresh.canonical!==review.canonical||stable(fresh.order)!==stable(review.order)||stable(fresh.summary)!==stable(review.summary)||stable(fresh.warnings)!==stable(review.warnings))throw Error('Предпросмотр изменился. Проверьте файл заново.');
 const matches=database.orders.filter(o=>o.fullReviewV1?.sourceId===fresh.sourceId||String(o.id)===fresh.order.id);
 if(matches.length>1)throw Error('Несколько заказов с этим снимком; требуется сверка');
 if(matches.length){
  const existing=matches[0];
  if(existing.fullReviewV1?.source&&stable({source:existing.fullReviewV1.source,supplementalGeometryV1:existing.fullReviewV1.supplementalGeometryV1??null,supplementalOrderV1:existing.fullReviewV1.supplementalOrderV1??null})===fresh.canonical)return {database,orderId:existing.id,alreadyImported:true};
  throw Error('Эта редакция снимка уже существует с другими данными. Заказ не изменён.');
 }
 if(database.orders.some(o=>orderKey(o.name)===orderKey(fresh.order.name)))throw Error('Заказ с таким названием уже существует. Автоматическая замена запрещена.');
 return {database:{...database,schemaVersion:Math.max(database.schemaVersion??1,7),orders:[...database.orders,copy(fresh.order)]},orderId:fresh.order.id,alreadyImported:false};
}
return Object.freeze({FORMAT,VERSION,preview,apply,freshness,stockTargets,readStockLinks,validateStockLinks,validateStockReservationLedger,stockCandidates,changeStockLink,newCutParts,stockLifecycle,hasPendingStockIssue,issueStockDetail,returnStockDetail,lifecycleId});
});

