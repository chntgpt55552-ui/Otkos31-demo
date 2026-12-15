const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('UX-04 bridge loads after both adapters and exposes document geometry',()=>{
 const root={OtWindowSketchDocument:require('../window-sketch-document.js'),OtKitUI:{board:()=>({querySelector:()=>({prepend(){}})})},OtCalcPacket:{mount:()=>true},OtOpeningKit:{getDraft:()=>({groups:[]})}};
 const ctx={globalThis:root};vm.runInNewContext(fs.readFileSync(require.resolve('../window-sketch-bridge.js'),'utf8'),ctx);
 assert.equal(typeof root.OtSketchDocumentBridge.rowsFromSpec,'function');
 assert.deepEqual(JSON.parse(JSON.stringify(root.OtSketchDocumentBridge.rowsFromSpec({rows:[{width:1200,height:1420,count:13,parts:[{side:'Левая',depth:210}]}]}))),[{width:1200,height:1420,depth:210,quantity:13}]);
});
test('UX-04 bridge excludes complex and unequal-depth measurements without modifying input',()=>{
 const root={OtWindowSketchDocument:require('../window-sketch-document.js'),OtKitUI:{board(){}},OtCalcPacket:{mount(){}}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../window-sketch-bridge.js'),'utf8'),{globalThis:root});
 const spec={rows:[{geometry:'arch',width:1200,height:1420,parts:[{depth:210}]},{geometry:'rectangle',width:1200,height:1420,parts:[{depth:210},{depth:450}]}]};
 const before=JSON.stringify(spec);assert.equal(root.OtSketchDocumentBridge.rowsFromSpec(spec).length,0);assert.equal(JSON.stringify(spec),before);
});

const model=require('../measure-model.js');
const source=fs.readFileSync(require.resolve('../window-sketch-bridge.js'),'utf8');
function rectangle(height=1420,width=1200,depth=210,count=1){
 return {height,width,count,mode:'simple',geometry:'rectangle',parts:model.simpleParts(width,height,depth)};
}
// Execute the actual click handlers and renderer with an in-memory download target.
function attempt(via,rows,opts={}){
 const before=JSON.stringify(rows),alerts=[],blobs=[],downloads=[];
 let control,number=0,currentReads=0;
 const parent={append(button){control=button;}};
 const draft={groups:(rows||[]).map(row=>({row,items:Array.from({length:row.count||0},()=>({no:++number}))}))};
 draft.groups.push({items:[{no:99,sill:{length:1800,depth:300}}]});
 if(opts.drop)draft.groups[0].items.pop();
 const root={OtWindowSketchDocument:require('../window-sketch-document.js'),
  OtKitUI:{board:()=>({querySelector:()=>parent})},OtCalcPacket:{mount:()=>true},OtOpeningKit:{getDraft:()=>draft}};
 const sandbox={globalThis:root,Blob,alert:m=>alerts.push(m),setTimeout(){},
  URL:{createObjectURL(blob){blobs.push(blob);return 'blob:test';},revokeObjectURL(){}},
  document:{body:{append(){}},createElement:()=>({setAttribute(){},click(){downloads.push(this.download);},remove(){}})}};
 vm.runInNewContext(source,sandbox);
 if(via==='gallery')root.OtKitUI.board({db:{},order:{id:'sample'}});
 else{
  const packet={reference:{version:2},spec:rows===null?null:{rows}};
  const ctx={fresh:()=>!opts.stale,measure(){currentReads++;return {rows:opts.legacy?rows:[rectangle()]};}};
  const order={calcPacketsV1:opts.legacy?[]:[{reference:{version:1},spec:{rows:[rectangle()]}},packet]};
  root.OtCalcPacket.mount(parent,order,ctx,{version:2});
 }
 control.onclick();
 assert.equal(JSON.stringify(rows),before);
 return {alerts,blobs,downloads,currentReads};
}
for(const via of ['gallery','packet']){
 test('UX-04 '+via+': mixed geometry blocks incomplete 13/15 SVG before creating a file',()=>{
  const arc={...rectangle(),geometry:'arch'},split=rectangle();
  split.parts[1].depth=450;
  const r=attempt(via,[rectangle(1420,1200,210,13),arc,split]);
  assert.equal(r.blobs.length,0);assert.equal(r.downloads.length,0);assert.equal(r.currentReads,0);
  assert.equal(r.alerts.length,1);const [message]=r.alerts;
  assert.match(message,/13 из 15/);assert.match(message,/Строка 2.*арка/);assert.match(message,/Строка 3.*разные глубины/);
  if(via==='gallery'){assert.match(message,/№ 14/);assert.match(message,/№ 15/);}
 });
 test('UX-04 '+via+': 23 windows, repeated rows and dimensions from sides export once',async()=>{
  const first=rectangle(1420,1200,210,8);delete first.width;delete first.height;
  first.parts.push({enabled:false,depth:700});
  const all=[first,rectangle(1420,1200,210,5),rectangle(1420,2200),rectangle(1450,2200,450),rectangle(1420,1210,450,8)];
  const r=attempt(via,all);
  assert.deepEqual(r.alerts,[]);assert.equal(r.currentReads,0);
  assert.equal(r.blobs.length,1);assert.equal(r.downloads.length,1);assert.match(r.downloads[0],/\.svg$/);
  const svg=await r.blobs[0].text();
  assert.match(svg,/23 окна/);assert.match(svg,/Тип 4 — 8 шт/);assert.match(svg,/Г = 450 мм/);
 });
 test('UX-04 '+via+': invalid active depth, different piece depth, stale dimensions and curves fail closed',()=>{
  for(const [patch,reason] of [[{depth:0},/не задана глубина/],[{depth:undefined},/не задана глубина/],
    [{pieces:[{depth:210,length:720},{depth:350,length:700}]},/глубины составных/],
    [{length:1410},/размеры сторон/],[{geometry:'arch',rise:130},/криволинейная/]]){
   const row=rectangle();Object.assign(row.parts[0],patch);
   const r=attempt(via,[rectangle(),row]);
   assert.equal(r.blobs.length,0);assert.match(r.alerts[0],/1 из 2/);assert.match(r.alerts[0],reason);
  }
 });
}
test('UX-04 gallery: refuse mismatched instance count',()=>{
 const r=attempt('gallery',[rectangle()],{drop:true});
 assert.equal(r.blobs.length,0);assert.match(r.alerts[0],/количество проёмов/);
});
test('UX-04 packet: missing saved measurements never fall back to another revision or live geometry',()=>{
 const r=attempt('packet',null);
 assert.equal(r.blobs.length,0);assert.equal(r.currentReads,0);assert.match(r.alerts[0],/Нет сохранённых/);
 const stale=attempt('packet',[rectangle()],{stale:true});
 assert.equal(stale.blobs.length,0);assert.match(stale.alerts[0],/Карточка изменилась/);
 const legacy=attempt('packet',[rectangle()],{legacy:true});
 assert.equal(legacy.currentReads,1);assert.equal(legacy.blobs.length,1);
});

test('UX-04: project sheet and direct SVG use only the active project, protect drafts, close one layer',()=>{
 require('../order-planning.js');
 const types=require('../project-window-types.js'),kit=require('../opening-kit.js');
 const db={orders:[{id:'p',name:'Объект',parent:null,status:'Просчёт'},
  {id:'a',name:'Зал <А> & Б',parent:'p',status:'Просчёт'},
  {id:'b',name:'Этаж 2',parent:'p',status:'Просчёт'}],journal:[]};
 const a=types.addMeasuredWindowType(db,'a',{...rectangle(1420,1200,210,13),id:'first',name:'Окно 1'});
 const saved=types.addMeasuredWindowType(a,'b',{...rectangle(1450,2200,450,1),id:'second',name:'Окно 2'});
 const before=structuredClone(saved),buttons=[],alerts=[],downloads=[],openDialogs=[];
 let printed=0;
 function element(tag){
  const node={tag,children:[],append(child){this.children.push(child);},setAttribute(k,v){this[k]=v;},
   classList:{toggle(){return true;}},scrollTo(){},showModal(){openDialogs.push(this);},
   click(){this.onclick?.();},close(){this.onclose();},remove(){if(tag==='dialog')openDialogs.splice(openDialogs.indexOf(this),1);}};
  if(tag==='button')buttons.push(node);
  return node;
 }
 const board={querySelector:()=>element('header')};
 const root={OtWindowSketchDocument:require('../window-sketch-document.js'),OtKitUI:{board:()=>board},
  OtCalcPacket:{mount(){}},OtOpeningKit:kit,projectBaseMeasurementRows:types.projectBaseMeasurementRows,print:()=>printed++};
 const sandbox={globalThis:root,Blob:class {constructor([text]){downloads.push(text);}},
  alert:m=>alerts.push(m),setTimeout(){},URL:{createObjectURL(){return 'blob:test'}},
  DOMParser:class {parseFromString(svg){return {documentElement:{localName:'svg',svg},querySelector:()=>null};}},
  document:{body:element('body'),createElement:element,importNode:node=>node}};
 vm.runInNewContext(source,sandbox);
 root.OtKitUI.board({db:saved,order:saved.orders[1]});
 const direct=buttons[0];
 board.otSketchSource=()=>{throw Error('Сначала сохраните замеры');};
 direct.click();assert.deepEqual(alerts,['Сначала сохраните замеры']);assert.equal(downloads.length,0);
 board.otSketchSource=()=>({db:saved,order:saved.orders[2]});
 direct.click();assert.match(downloads[0],/1 окно/);assert.match(downloads[0],/Г = 450 мм/);
 const sheet=root.OtSketchDocumentBridge.preview(saved,saved.orders[1]);
 assert.equal(openDialogs.length,1);assert.equal(sheet['aria-label'],'Лист замера');
 const zoom=buttons.find(b=>b['aria-label']==='Увеличить');zoom.click();assert.equal(zoom['aria-label'],'Уменьшить');
 buttons.find(b=>b.textContent==='Печать / PDF').click();assert.equal(printed,1);
 buttons.find(b=>b.textContent==='Скачать SVG').click();
 assert.match(downloads[1],/Зал &lt;А&gt; &amp; Б — 13 окон/);
 assert.doesNotMatch(downloads[1],/Г = 450 мм|Этаж 2|<А>/);
 assert.equal(sheet.otCanLeave(),false);assert.equal(openDialogs.length,0);assert.deepEqual(saved,before);
 assert.throws(()=>root.OtSketchDocumentBridge.preview(saved,{id:'missing'}),/Проект не найден/);
 const parts=structuredClone(saved);
 parts.orders[1].windowTypes=[{id:'part',measurementKind:'parts',count:1}];
 assert.throws(()=>root.OtSketchDocumentBridge.preview(parts,parts.orders[1]),/отдельные детали/);
 const mixed=structuredClone(saved);
 mixed.orders[0].windowTypes[0].geometry.parts[0].depth=450;
 assert.throws(()=>root.OtSketchDocumentBridge.preview(mixed,mixed.orders[1]),/разные глубины/);
 assert.equal(openDialogs.length,0);assert.equal(downloads.length,2);
});
