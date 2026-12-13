import {sheetFormat} from "./order-options.mjs";
import {lineCents, quoteRowAmount} from "./money.mjs";
// Standalone raster PDF writer: browser fonts render Cyrillic without external dependencies.
export function pdfBytes(images){
 const chunks=[];let pos=0;const offsets=[0];const enc=new TextEncoder();const put=x=>{const a=typeof x==="string"?enc.encode(x):x;chunks.push(a);pos+=a.length;};const obj=(n,body)=>{offsets[n]=pos;put(n+" 0 obj\n");body();put("\nendobj\n");};
 put("%PDF-1.4\n");obj(1,()=>put("<< /Type /Catalog /Pages 2 0 R >>"));obj(2,()=>put("<< /Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"] >>"));
 images.forEach((a,i)=>{const n=3+i*3;obj(n,()=>put("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 "+(n+1)+" 0 R >> >> /Contents "+(n+2)+" 0 R >>"));obj(n+1,()=>{put("<< /Type /XObject /Subtype /Image /Width "+a.width+" /Height "+a.height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+a.bytes.length+" >>\nstream\n");put(a.bytes);put("\nendstream");});const stream="q 595 0 0 842 0 0 cm /Im0 Do Q";obj(n+2,()=>put("<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"));});
 const start=pos;put("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");for(const x of offsets.slice(1))put(String(x).padStart(10,"0")+" 00000 n \n");put("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");return new Blob(chunks,{type:"application/pdf"});
}
const titles=["Коммерческое предложение","Карта раскроя","Внутренний расчёт","Заявка поставщику","Справочник","Отчёт о выполненных работах"];
export function renderDocumentPages(s,i){
 if(!titles[i])throw Error("Unknown document");
 const images=[];let canvas,ctx,y;function flush(){if(!canvas)return;const data=atob(canvas.toDataURL("image/jpeg",.92).split(",")[1]);images.push({width:canvas.width,height:canvas.height,bytes:Uint8Array.from(data,c=>c.charCodeAt(0))});}
 function page(){flush();canvas=document.createElement("canvas");canvas.width=1190;canvas.height=1684;ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,1190,1684);ctx.fillStyle="#111";ctx.font="bold 34px Arial";ctx.fillText(titles[i],60,75);ctx.font="24px Arial";ctx.fillText(s.quote.project+" · версия "+s.quote.version,60,120,1070);y=170;}
 function line(t){for(const paragraph of String(t).split("\n")){let rest=paragraph;do{if(y>1590)page();let n=rest.length;while(n>1&&ctx.measureText(rest.slice(0,n)).width>1070)n--;ctx.fillText(rest.slice(0,n),60,y);y+=36;rest=rest.slice(n);}while(rest.length);}}
 function quoteTable() {
   const widths = [435,100,150,185,200];
   const header = ["Наименование","Ед.","Количество","Цена, ₽","Сумма, ₽"];
   const cellLines = (value, limit) => {
     const chunks = [];
     let remaining = String(value).trim();
     while (remaining.length) {
       let end = Math.min(remaining.length, 100);
       while (end > 1 && ctx.measureText(remaining.slice(0,end)).width > limit) end--;
       const space = remaining.lastIndexOf(" ",end);
       if (end < remaining.length && space > 0) end = space;
       chunks.push(remaining.slice(0,end));
       remaining = remaining.slice(end).trimStart();
     }
     return chunks;
   };
   function row(cells, heading = false) {
     ctx.font = heading ? "bold 22px Arial" : "22px Arial";
     const split = cells.map((v,j) => cellLines(v,widths[j]-20));
     const lines = Math.max(1,...split.map(a=>a.length));
     for (let first=0; first<lines;) {
       const available = Math.floor((1595-y-18)/30);
       if (available < 1) {
         page();
         row(header,true);
         ctx.font = "22px Arial";
         continue;
       }
       const count = Math.min(lines-first,available);
       const height = 18+count*30;
       if (heading) {
         ctx.fillStyle = "#eceff2";
         ctx.fillRect(60,y,1070,height);
       }
       ctx.fillStyle = "#111";
       ctx.strokeStyle = "#a9b0b7";
       let x = 60;
       for (const [j,width] of widths.entries()) {
         ctx.strokeRect(x,y,width,height);
         ctx.textAlign = j>=2 ? "right" : "left";
         for (let k=0; k<count; k++) {
           const t = split[j][first+k];
           if (t !== undefined) ctx.fillText(t,j>=2?x+width-10:x+10,y+30+k*30);
         }
         x += width;
       }
       ctx.textAlign = "left";
       y += height;
       first += count;
     }
   }
   row(header,true);
   for (const a of s.quote.rows) row([...a,quoteRowAmount(a)]);
   y += 38;
   ctx.font = "bold 28px Arial";
   if(s.quote.discount)line("Скидка: "+s.quote.discount.toFixed(2)+" ₽");
   line("Итого: " + s.quote.total.toFixed(2) + " ₽");
   ctx.font = "24px Arial";
   if (s.quote.vat) line("Включая НДС " + s.quote.vat + "%");
   const paid=s.quote.pricingVolumeV1;
   const {openings,metres}=paid??s.quote.measurementVolume??{};
   const hasOpenings=Number.isSafeInteger(openings)&&openings>0;
   const hasMetres=Number.isFinite(metres)&&metres>0;
   const fmt=n=>n.toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
   if(paid){
     if(hasOpenings)line("Окон в КП: "+openings);
     if(hasMetres)line("Оплачиваемый объём: "+fmt(metres)+" п.м.");
   }else if(hasOpenings&&hasMetres){
     line("Окон: "+openings+" · Объём: "+fmt(metres)+" п.м.");
   }
   if(hasMetres&&(paid||hasOpenings))line("Цена за п.м.: "+fmt(s.quote.total/metres)+" ₽");
   if(hasOpenings&&(paid||hasMetres))line("Средняя цена за окно: "+fmt(s.quote.total/openings)+" ₽");
 }
 page();const rows=a=>a.forEach(r=>line(r.join(" | ")));
 if(i===0){
  quoteTable();
  for(const [key,label] of [
   ["customerPaymentTermsV1","Условия оплаты"],
   ["customerWorkTimelineV1","Сроки выполнения"],
   ["customerWarrantyTermsV1","Гарантийные условия"],
  ]){
   const value=s.quote[key];
   const byProject=(s.quote.customerConditionsByProjectV1??[]).filter(s=>s.conditions[key]);
   if(!value&&!byProject.length)continue;
   if(y+72>1590)page();
   if(value){line(label+":");line(value);}
   if(byProject.length){
    line(label+" по подпроектам:");
    for(const {name,conditions} of byProject)line(name+" — "+conditions[key]);
   }
  }
  if(s.customerGeometry?.length){
   page();
   ctx.font="bold 28px Arial";line("Приложение · размеры и эскизы");
   for(const {label,count,dimensions,outline} of s.customerGeometry){
    if(y+220>1590)page();
    ctx.font="bold 24px Arial";line(label+" · "+count+" шт.");
    ctx.font="24px Arial";
    for(const size of dimensions)line(size);
    if(!outline)continue;
    const bounds=outline.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)],[Infinity,Infinity,-Infinity,-Infinity]);
    const [l,t,r,b]=bounds, w=r-l,h=b-t;
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)continue;
    if(y+170>1590)page();
    line("Эскиз · условный масштаб");
    const scale=Math.min(300/w,100/h),top=y;
    ctx.strokeStyle="#334155";ctx.lineWidth=2;ctx.beginPath();
    outline.forEach(([x,z],j)=>ctx[j===0?"moveTo":"lineTo"](65+(x-l)*scale,top+(z-t)*scale));
    ctx.closePath();ctx.stroke();y+=h*scale+24;
   }
  }
 }
 if(i===1){
   const {length,width}=sheetFormat(s.format);
   for(const [j,sheet] of s.sheets.entries()){
     const scale=Math.min(1050/length,650/width);
     if(y+width*scale>1500)page();
     line("Лист "+(j+1)+" — "+length+"×"+width);
     ctx.strokeRect(60,y,length*scale,width*scale);
     for(const a of sheet.parts){
       ctx.fillStyle="#ddd";
       ctx.fillRect(60+a.x*scale,y+a.y*scale,a.w*scale,a.h*scale);
       ctx.strokeRect(60+a.x*scale,y+a.y*scale,a.w*scale,a.h*scale);
       ctx.fillStyle="#111";
       ctx.font="16px Arial";
       ctx.fillText(a.id+" "+a.w+"×"+a.h,64+a.x*scale,y+a.y*scale+20,Math.max(1,a.w*scale-8));
     }
     ctx.font="24px Arial";
     y+=width*scale+45;
   }
   rows([["Деталь","Длина, мм","Ширина, мм"],...s.parts.map(a=>[a.id,a.w,a.h])]);
   rows(s.bars.map((a,j)=>[j+1,a.parts.map(x=>x.id+":"+x.length).join(", "),a.remaining]));
 }
 if(i===2){
   rows([["Затраты","Количество","Ед.","Цена","Сумма"],...s.costs.map(a=>[a[2],a[4],a[5],a[6],(lineCents(a[4],a[6])/100).toFixed(2)])]);
   for(const [key,label] of [["revenue","Выручка"],["cost","Расходы плана"],["fee","Комиссия"],["vat","НДС"],["profit","Прогноз прибыли"]])line(label+": "+s.finance[key].toFixed(2)+" ₽");
 }
 if(i===3){
   if(s.supplier)line("Поставщик — "+s.supplier);
   rows([["Материал","Количество","Ед."],...s.costs.filter(a=>a[3]==="Материалы").map(a=>[a[2],a[4],a[5]])]);
 }
 if(i===4)rows([["Название","Ед.","Закупка / ставка","Продажа","Тип"],...s.catalog]);
 if(i===5){
   line("На "+s.asOf+" · по согласованному КП");
   rows([["Позиция","Ед.","Согласовано","Выполнено","Осталось","Цена, ₽","Выполнено, ₽"],
     ...s.lines.map(a=>[a.name,a.unit,a.quantity,a.performed,a.remaining,a.price.toFixed(2),(a.amount/100).toFixed(2)])]);
   for(const [k,v] of [["Стоимость заказа",s.total],["Выполнено",s.completed],["Осталось выполнить",s.total-s.completed],
     ["Получено оплат",s.received],["Остаток оплаты по заказу",s.receivable],["Выполнено за вычетом оплат",s.performedDue]])
     line(k+" — "+(v/100).toFixed(2)+" ₽");
 }
 flush();return images;
}
export function renderDocumentPdf(s,i){return pdfBytes(renderDocumentPages(s,i));}
export function downloadDocument(s,i,blob=renderDocumentPdf(s,i)){
 const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=titles[i]+" — "+s.quote.project.replace(/[\\/:*?"<>|]/g,"_")+" v"+s.quote.version+".pdf";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
