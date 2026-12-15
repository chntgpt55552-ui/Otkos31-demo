const {test}=require('node:test');
const assert=require('node:assert/strict');
const {groupWindowTypes,renderWindowSketchSvg}=require('../window-sketch-document.js');
const example=[{height:1420,width:1200,depth:210,quantity:13},{height:1420,width:2200,depth:210},{height:1450,width:2200,depth:450},{height:1420,width:1210,depth:450,quantity:8}];
test('UX-04 sketch: 23 windows, four types',()=>{const t=groupWindowTypes(example);assert.equal(t.length,4);assert.equal(t.reduce((n,w)=>n+w.quantity,0),23)});
test('UX-04 sketch: merge identical geometry',()=>assert.equal(groupWindowTypes([{height:1,width:2,depth:3},{height:1,width:2,depth:3}])[0].quantity,2));
test('UX-04 sketch: depth differentiates types',()=>assert.equal(groupWindowTypes([{height:1,width:2,depth:3},{height:1,width:2,depth:4}]).length,2));
test('UX-04 sketch: reject zero and invalid count',()=>{assert.throws(()=>groupWindowTypes([{height:0,width:2,depth:3}]));assert.throws(()=>groupWindowTypes([{height:1,width:2,depth:3,quantity:1.5}]))});
test('UX-04 sketch: title escaped in SVG',()=>assert.match(renderWindowSketchSvg(example,'A < B & C'),/A &lt; B &amp; C/));
test('UX-04 sketch: all types visible',()=>{const s=renderWindowSketchSvg(example);assert.match(s,/23 окна/);assert.match(s,/Тип 4 — 8 шт/);assert.match(s,/Г = 450 мм/)});

test('UX-04 sketch: measured elevations share a scale, with a section and explicit total',()=>{
 const original=JSON.stringify(example);
 const svg=renderWindowSketchSvg(example);
 assert.equal(JSON.stringify(example),original);
 for(const label of ['Высота (В)','Ширина (Ш)','Глубина (Г)','Створки показаны условно','Схемы по типам'])assert.ok(svg.includes(label));
 assert.match(svg,/data-view="section"[\s\S]+?fill="url\(#wall\)"/);
 assert.match(svg,/>Итого<\/text><text [^>]+>23<\/text>/);
 const illustrated=[...svg.matchAll(/data-type="(\d+)"[^>]*>[\s\S]*?<rect data-part="opening" width="([\d.]+)" height="([\d.]+)"/g)];
 assert.equal(illustrated.length,4);
 const scale=+illustrated[0][2]/example[0].width;
 assert.ok(scale>0);
 illustrated.forEach(([,type,w,h],i)=>{
  assert.equal(+type,i+1);
  assert.ok(Math.abs(+w-scale*example[i].width)<.002);
  assert.ok(Math.abs(+h-scale*example[i].height)<.002);
 });
});
test('UX-04 sketch: one, two, many and teens, without duplicating an existing count title',()=>{
 for(const [quantity,noun] of [[1,'окно'],[2,'окна'],[5,'окон'],[11,'окон'],[14,'окон'],[21,'окно'],[23,'окна'],[111,'окон']]){
  assert.ok(renderWindowSketchSvg([{...example[0],quantity}]).includes('Эскиз замера — '+quantity+' '+noun));
 }
 assert.doesNotMatch(renderWindowSketchSvg(example,'23 окна'),/23 окна — 23 окна/);
 assert.throws(()=>renderWindowSketchSvg([{...example[0],quantity:Number.MAX_SAFE_INTEGER},example[1]]));
});
test('UX-04 sketch: additional types extend the sheet without overwriting the table',()=>{
 for(const n of [1,4,5,8,17]){
  const svg=renderWindowSketchSvg(Array.from({length:n},(_,i)=>({...example[0],width:1200+i+.5})));
  const height=+svg.match(/<svg [^>]*height="(\d+)"/)[1];
  const cards=[...svg.matchAll(/data-type="(\d+)" transform="translate\((\d+) (\d+)\)"/g)];
  const [,y,h]=svg.match(/data-view="table" transform="translate\(\d+ (\d+)\)"><rect width="\d+" height="(\d+)"/);
  assert.equal(cards.length,n);
  assert.ok(+cards[0][3]>+y+(n+2)*h+50);
  assert.ok(+cards.at(-1)[3]+320<height-55);
  assert.match(svg,/1200,5 мм/);
  assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
 }
});
