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
