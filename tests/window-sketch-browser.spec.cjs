const {test,expect}=require('@playwright/test');
test('UX-04: 23-window SVG renders in real browser without modifying orders',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const result=await page.evaluate(()=>{
  const data=[{height:1420,width:1200,depth:210,quantity:13},{height:1420,width:2200,depth:210,quantity:1},{height:1450,width:2200,depth:450,quantity:1},{height:1420,width:1210,depth:450,quantity:8}];
  const before=JSON.stringify(data);
  const api=window.OtWindowSketchDocument;
  const svg=api.renderWindowSketchSvg(data,'23 окна');
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
  const openings=[...doc.querySelectorAll('[data-type] [data-part="opening"]')];
  const sizes=openings.map(n=>[Number(n.getAttribute('width')),Number(n.getAttribute('height'))]);
  return {sizes,section:!!doc.querySelector('[data-view="section"]'),types:api.groupWindowTypes(data).length,svg:doc.documentElement.tagName,errors:doc.querySelectorAll('parsererror').length,untouched:JSON.stringify(data)===before,text:doc.documentElement.textContent};
 });
 expect(result.types).toBe(4);
 expect(result.section).toBe(true);
 expect(result.sizes).toHaveLength(4);
 expect(result.sizes[1][0]/result.sizes[0][0]).toBeCloseTo(2200/1200,3);
 expect(result.sizes[3][0]).toBeGreaterThan(result.sizes[0][0]);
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
test('UX-04: montage PDF strokes the actual editor arcs and prints per-side depths',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const results=await page.evaluate(async()=>{
  const results=[];
  for(const rise of [150,-150,750]){
   const nodes=[{x:0,y:0,rise},{x:1200,y:0},{x:1200,y:1400},{x:0,y:1400}];
   const before=JSON.stringify(nodes);
   const host=document.createElement('div');document.body.append(host);
   const editor=window.OtContourEditor.mount(host,nodes);
   const segments=[...editor.querySelectorAll('path')].map(e=>e.getAttribute('d'));
   const expected=segments[0]+segments.slice(1).map(d=>d.slice(d.indexOf(' L')>=0?d.indexOf(' L'):d.indexOf(' A'))).join('')+' Z';
   const rects=[...editor.querySelectorAll('path')].map(e=>e.getBBox());
   const bounds={width:Math.max(...rects.map(b=>b.x+b.width))-Math.min(...rects.map(b=>b.x)),height:Math.max(...rects.map(b=>b.y+b.height))-Math.min(...rects.map(b=>b.y))};
   host.remove();
   const paths=[],strokes=[],printed=[];
   const Native=window.Path2D,proto=CanvasRenderingContext2D.prototype,stroke=proto.stroke,fillText=proto.fillText;
   window.Path2D=new Proxy(Native,{construct(target,args){const path=Reflect.construct(target,args);paths.push({d:args[0],path});return path;}});
   proto.stroke=function(path,...args){if(path)strokes.push(path);return stroke.call(this,path,...args);};
   proto.fillText=function(text,...args){printed.push(String(text));return fillText.call(this,text,...args);};
   let bytes;
   try{
    const doc={title:'Монтаж и раскрой',project:'Учебный объект',tag:'Тест',blocks:[{sketch:{
     mark:'Т1',name:'Проём',w:{mode:'custom',count:1,nodes,parts:[{side:'Левая',depth:210},{side:'Правая',depth:450}]}
    },labels:[]}]};
    const pdf=window.OtCalcPacket.pdf(doc);
    bytes=pdf instanceof Blob?new Uint8Array(await pdf.arrayBuffer()):new Uint8Array(pdf);
   }finally{window.Path2D=Native;proto.stroke=stroke;proto.fillText=fillText;}
   const chosen=paths.find(p=>p.d===expected);
   results.push({rise,expected,actual:paths.map(p=>p.d),drawn:!!chosen&&strokes.includes(chosen.path),untouched:JSON.stringify(nodes)===before,
    width:bounds.width,height:bounds.height,printed,length:bytes.length,header:String.fromCharCode(...bytes.slice(0,5))});
  }
  return results;
 });
 for(const r of results){
  expect(r.actual).toContain(r.expected);
  expect(r.drawn).toBe(true);
  expect(r.untouched).toBe(true);
  expect(r.header).toBe('%PDF-');
  expect(r.length).toBeGreaterThan(1000);
  expect(r.printed).toContain('Левая: 210 / Правая: 450');
  expect(r.printed).toContain(r.width.toLocaleString('ru-RU',{maximumFractionDigits:3})+' мм');
  expect(r.printed).toContain(r.height.toLocaleString('ru-RU',{maximumFractionDigits:3})+' мм');
 }
 // Known independent geometry: chord 1200, sagitta 150 -> radius 1275.
 expect(results[0].expected).toContain('A1275 1275 0 0 1');
 expect(results[1].expected).toContain('A1275 1275 0 0 0');
 expect(results[2].expected).toContain('A615 615 0 1 1');
 expect(results[0].height).toBeCloseTo(1550,3);
});
for(const count of [1,2])test('UX-04: SVG download stays available after gallery rerenders and does not change order · '+count,async({page})=>{
 const key='otkos31_orders_alzex_one_journal_v1';
 await page.setViewportSize({width:360,height:820});
 await page.addInitScript(key=>localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,
  orders:[{id:'sample-svg',name:'Учебный объект SVG',parent:null,status:'Просчёт'}],journal:[]})),key);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').click();
 await page.locator('[data-orders-open="sample-svg"]').click();
 await page.locator('#oc-add-window').click();
 const d=page.locator('dialog[open]').last();
 const button=name=>d.getByRole('button',{name,exact:true});
 await d.getByLabel('Высота, мм',{exact:true}).fill('1400');
 await d.getByLabel('Ширина, мм',{exact:true}).fill('1500');
 await d.getByLabel('Глубина откоса, мм',{exact:true}).fill('200');
 await d.getByLabel('Одинаковых окон, шт.',{exact:true}).fill(String(count));
 await button('Сохранить замеры').click();
 await expect(d).toHaveCount(0);
 const before=await page.evaluate(()=>window.otDatabaseSnapshot());
 await page.locator('#oc-opening-kit').click();
 const exportButton=d.locator('[data-window-sketch-export]');
 await expect(exportButton).toBeVisible();
 for(const name of ['Список','По типам',...(count>1?['Свернуть','Развернуть']:[])]){
  await button(name).click();await expect(exportButton).toBeVisible();
 }
 if(count===1)await expect(button('Свернуть')).toHaveCount(0);
 const pending=page.waitForEvent('download');await exportButton.click();const downloaded=await pending;
 expect(downloaded.suggestedFilename()).toMatch(/\.svg$/);
 const svg=require('node:fs').readFileSync(await downloaded.path(),'utf8');
 expect(svg).toContain('Эскиз замера — '+(count===1?'1 окно':'2 окна'));
 expect(svg).toContain('Г = 200 мм');
 expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
});
