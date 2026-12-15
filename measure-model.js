/* Shared measurement model, issue #3. */
(function(root){
'use strict';
const modes=['simple','advanced','custom'];
function normalize(w){
 const mode=w.mode??'advanced';
 if(!modes.includes(mode))throw Error('Неизвестный режим замера');
 if(!Array.isArray(w.parts))throw Error('Нет деталей окна');
 return {...w,mode,parts:w.parts.map((p,i)=>({...p,id:p.id??String(w.id)+':'+i,geometry:p.geometry??(/арка/i.test(p.side)?(/полуарка/i.test(p.side)?'halfarch':'arch'):'straight'),pieces:p.pieces?.map(x=>({...x}))}))};
}
function windowParts(geometry){
 const types={
  rectangle:['Левая','Правая','Верхняя'],
  triangle:['Левая','Правая','Верхняя наклонная левая','Верхняя наклонная правая'],
  house:['Левая','Правая','Верхняя левая','Верхняя правая'],
  arch:['Левая','Правая','Арка'],
  halfarch:['Левая','Правая','Полуарка'],
  square:['Левая','Правая','Верхняя','Нижняя']
 };
 if(!Object.hasOwn(types,geometry))throw Error('Неизвестная геометрия');
 return types[geometry].map(side=>({side,length:0,depth:0}));
}
function simpleParts(width,height,depth,bottom=false){
 if(![width,height,depth].every(n=>Number.isFinite(n)&&n>0))throw Error('Укажите размеры окна');
 return [['Левая',height],['Правая',height],['Верхняя',width],...(bottom?[['Нижняя',width]]:[])].map(([side,length])=>({side,length,depth,geometry:'straight'}));
}
// Dimensions are projections of the measured sides. Never infer a common
// height or depth from the first side of an asymmetric opening.
function dimensions(w){
 const parts=w?.parts?.filter(p=>p.enabled!==false)??[];
 if(!w?.parts?.length)return {width:w?.width,height:w?.height,depth:w?.depth};
 if(w.mode==='custom'||w.geometry&&w.geometry!=='rectangle'||w.measurementKind==='parts')return {};
 const side=name=>parts.find(p=>p.side===name&&(!p.geometry||p.geometry==='straight'));
 const top=side('Верхняя'),bottom=side('Нижняя'),left=side('Левая'),right=side('Правая');
 const result={};
 if(top&&(!bottom||bottom.length===top.length))result.width=top.length;
 if(left&&left.length===right?.length)result.height=left.length;
 if(parts.length&&parts.every(p=>p.depth===parts[0].depth&&!p.pieces?.some(x=>x.depth!=null&&x.depth!==p.depth)))result.depth=parts[0].depth;
 return result;
}
function syncDimensions(row){
 const values=dimensions(row);
 for(const key of ['width','height','depth']){
  if(values[key]==null)delete row[key];
  else row[key]=values[key];
 }
 return row;
}
function uniformRectangle(w){
 if(w?.parts?.length!==3||w.parts.some(p=>p.enabled===false||p.pieces?.length||p.segments?.length))return false;
 const values=dimensions(w);
 return ['width','height','depth'].every(k=>Number.isFinite(values[k]));
}
function specification(w,expand){
 w=normalize(w);
 if(!Number.isInteger(w.count)||w.count<1||w.count>1000)throw Error('Некорректное количество окон');
 if(w.mode!=='custom'&&w.parts.some(p=>p.enabled!==false&&p.length>3000&&!p.pieces?.length))throw Error('Для стороны длиннее 3000 мм используйте конструктор');
 return w.parts.filter(p=>p.enabled!==false).flatMap(p=>expand(p).map(x=>({windowId:w.id,partId:p.id,side:p.side,geometry:p.geometry,segment:x.segment,length:x.length,depth:x.depth,count:w.count,area:x.length*x.depth*w.count/1e6,linear:x.length*w.count/1000})));
}
function constructorNodes(w,idFactory){
 const parts=w.parts||[],find=s=>parts.find(p=>p.side===s);
 const top=find('Верхняя'),right=find('Правая'),bottom=find('Нижняя'),left=find('Левая');
 if(!top||!right||!left||parts.length!==(bottom?4:3)||parts.some(p=>p.geometry&&p.geometry!=='straight')||left.length!==right.length||(bottom&&bottom.length!==top.length))throw Error('Для сложного контура задайте узлы вручную; исходные размеры сохранены');
 if(![top.length,left.length].every(n=>Number.isFinite(n)&&n>0))throw Error('Укажите размеры окна');
 return [[0,0,top],[top.length,0,right],[top.length,left.length,bottom],[0,left.length,left]].map(([x,y,p])=>({id:idFactory(),x,y,depth:p?.depth??top.depth,enabled:!!p&&p.enabled!==false,pieces:p?.pieces?.map(s=>({...s}))}));
}
const api={dimensions,syncDimensions,uniformRectangle,windowParts,normalize,simpleParts,specification,constructorNodes};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OtMeasurementModel=api;
})(globalThis);
