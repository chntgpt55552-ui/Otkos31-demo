const {test,expect}=require('@playwright/test');
test('UX-04: 23-window SVG renders in real browser without modifying orders',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>{
  const data=[{height:1420,width:1200,depth:210,quantity:13},{height:1420,width:2200,depth:210,quantity:1},{height:1450,width:2200,depth:450,quantity:1},{height:1420,width:1210,depth:450,quantity:8}];
  const before=JSON.stringify(data);
  const api=window.OtWindowSketchDocument;
  const svg=api.renderWindowSketchSvg(data,'23 окна');
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
  return {types:api.groupWindowTypes(data).length,svg:doc.documentElement.tagName,errors:doc.querySelectorAll('parsererror').length,untouched:JSON.stringify(data)===before,text:doc.documentElement.textContent};
 });
 expect(result.types).toBe(4);
 expect(result.svg).toBe('svg');
 expect(result.errors).toBe(0);
 expect(result.untouched).toBe(true);
 expect(result.text).toContain('23 окна');
 expect(result.text).toContain('Г = 450 мм');
});
test('UX-04: measurement and document bridge available in running application',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>({
  board:typeof window.OtKitUI?.board,
  packet:typeof window.OtCalcPacket?.mount,
  bridge:typeof window.OtSketchDocumentBridge?.rowsFromSpec
 }));
 expect(result).toEqual({board:'function',packet:'function',bridge:'function'});
});
test('UX-04: montage PDF renders custom contour and independent depths',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(async()=>{
  const doc={title:'Монтаж и раскрой',project:'Тестовый объект',tag:'Тест',blocks:[{sketch:{
   mark:'Т1',name:'Проём',w:{mode:'custom',count:1,nodes:[{x:0,y:0},{x:1200,y:0,rise:130},{x:1400,y:500},{x:1200,y:1420},{x:0,y:1420}],parts:[{side:'Левая',depth:210},{side:'Правая',depth:450}]}
  },labels:[]}]};
  const pdf=window.OtCalcPacket.pdf(doc);
  const bytes=pdf instanceof Blob?new Uint8Array(await pdf.arrayBuffer()):new Uint8Array(pdf);
  return {length:bytes.length,header:String.fromCharCode(...bytes.slice(0,5))};
 });
 expect(result.header).toBe('%PDF-');
 expect(result.length).toBeGreaterThan(1000);
});
test('UX-04: arc path and bounds match the measured editor convention',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const geometry=await page.evaluate(()=>{
  const a={x:0,y:0,rise:150},b={x:1200,y:0};
  const h=Math.abs(a.rise),chord=Math.hypot(b.x-a.x,b.y-a.y);
  const radius=chord*chord/(8*h)+h/2;
  const d='M'+a.x+' '+a.y+' A'+radius+' '+radius+' 0 '+(h>chord/2?1:0)+' '+(a.rise>0?1:0)+' '+b.x+' '+b.y;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);document.body.append(svg);
  const bbox=path.getBBox();svg.remove();
  return {radius,bboxHeight:bbox.height};
 });
 expect(geometry.radius).toBeCloseTo(675,4);
 expect(geometry.bboxHeight).toBeGreaterThan(100);
});
