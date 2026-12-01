import {encode,decode} from "./backup.mjs";
import {measuredOrder} from "./measurements.mjs";

function parseInput(raw) {
  const text=raw.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"");
  if(text.startsWith("{"))return JSON.parse(text);
  const number="([0-9]+(?:[.,][0-9]+)?)";
  const single=new RegExp("^"+number+"\\s*[×xх]\\s*"+number+"\\s*[×xх]\\s*"+number+"(?:\\s*[×xх]\\s*"+number+")?$","i");
  const windows=text.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const numbers=line.trim().match(single);
    if(!numbers)throw Error("Укажите строку В×Ш×Г×количество в мм или вставьте подтверждённый JSON");
    const [height,width,depth,count=1]=numbers.slice(1).map(n=>n===undefined?undefined:Number(n.replace(",",".")));
    return {height,width,depth,count};
  });
  return {schemaVersion:1,units:"mm",windows};
}

export function previewMeasurements(raw) {
  if (typeof raw !== "string" || raw.length > 2000000) throw Error("Недопустимый размер файла");
  const x = parseInput(raw);
  if (x?.schemaVersion !== 1 || x.units !== "mm" || !Array.isArray(x.windows) || !x.windows.length) {
    throw Error("Ожидается JSON замеров версии 1, единицы mm");
  }
  const rows = x.windows.map(a => {
    const specific = a?.leftDepth !== undefined || a?.rightDepth !== undefined || a?.topDepth !== undefined;
    const values = specific
      ? [a.height, a.width, a.leftDepth, a.count, a.rightDepth, a.topDepth]
      : [a?.height, a?.width, a?.depth, a?.count];
    if (!values.every(n => typeof n === "number" && Number.isFinite(n) && n > 0) || !Number.isSafeInteger(a.count)) {
      throw Error("Некорректные размеры или количество");
    }
    return values.map(String);
  });
  const {count, meters, area} = measuredOrder(rows);
  return {rows, count, meters, area};
}

export function importMeasurements(state,id,raw,confirmed=false){
 if(confirmed!==true)throw Error("Требуется подтверждение");
 const p=previewMeasurements(raw),s=decode(encode(state));
 if(!s.projects.some(x=>x.id===id))throw Error("Проект не найден");
 s.windows[id]=p.rows;
 return s;
}
