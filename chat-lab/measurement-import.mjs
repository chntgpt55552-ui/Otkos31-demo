import {encode,decode} from "./backup.mjs";
export function previewMeasurements(raw){
 if(typeof raw!=="string"||raw.length>2000000)throw Error("Недопустимый размер файла");
 const x=JSON.parse(raw);
 if(x.schemaVersion!==1||x.units!=="mm"||!Array.isArray(x.windows)||!x.windows.length)throw Error("Ожидается JSON замеров версии 1, единицы mm");
 let count=0,meters=0;
 const rows=x.windows.map(a=>{const v=[a.height,a.width,a.depth,a.count];if(!v.every(n=>typeof n==="number"&&Number.isFinite(n)&&n>0)||!Number.isSafeInteger(v[3]))throw Error("Некорректные размеры или количество");count+=v[3];meters+=(2*v[0]+v[1])*v[3]/1000;return v.map(String);});
 if(count>3333)throw Error("Превышен лимит окон");
 return {rows,count,meters};
}
export function importMeasurements(state,id,raw,confirmed=false){
 if(confirmed!==true)throw Error("Требуется подтверждение");
 const p=previewMeasurements(raw),s=decode(encode(state));
 if(!s.projects.some(x=>x.id===id))throw Error("Проект не найден");
 s.windows[id]=p.rows;
 return s;
}
