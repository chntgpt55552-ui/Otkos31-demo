'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','order-site.js'),'utf8'),{window,document});
const {sketchHeading,sketchState,sketchGroups,drawing}=window.OtOrderSite;
const entry={owner:'root',projectId:'root',projectName:'Учебный 1',code:'Т1',label:'Проём 01',title:'Тип окна',
 row:{geometry:'rectangle',parts:[{side:'Левая',length:1500,depth:350},{side:'Правая',length:1500,depth:350},{side:'Верхняя',length:2500,depth:350}]}};
test('heading identifies the selected physical window, group and owner without mutation',()=>{
 const original=JSON.stringify(entry);
 assert.equal(sketchHeading(entry,{number:3},false).title,'Окно № 3');
 assert.match(sketchHeading(entry,{number:3},false).detail,/Проём 01.*Учебный 1/);
 assert.equal(sketchHeading(entry,null,false).title,'Проём 01 · Тип окна');
 assert.equal(sketchHeading(entry,{number:3},true).title,'Выбор окон');
 assert.equal(JSON.stringify(entry),original);
});
test('unknown and absent plan are distinct; invalid identity never becomes eligible',()=>{
 assert.equal(sketchState(entry,{status:'unknown',noPlan:true},true),'unplanned');
 assert.equal(sketchState(entry,{status:'unknown'},true),'unknown');
 assert.equal(sketchState(entry,{status:'done'},false),'unknown');
 assert.equal(sketchState(entry,{status:'partial'},true),'partial');
});
test('all windows are grouped by owner and type, without losing equal physical IDs',()=>{
 const child={...entry,owner:'child',projectId:'child',projectName:'Учебный 2'};
 const rows=[{i:0,e:entry,x:{id:'same'}},{i:1,e:child,x:{id:'same'}},{i:0,e:entry,x:{id:'another'}}];
 const groups=sketchGroups(rows,true);
 assert.equal(groups.length,2);
 assert.equal(groups[0].rows.length,2);
 assert.equal(groups[1].rows.length,1);
 assert.match(groups[1].label,/Учебный 2/);
 assert.equal(sketchGroups(rows,false)[0].rows.length,3);
});
test('rectangular drawing preserves dimensional ratio and uses selected identity',()=>{
 const box={innerHTML:'',classList:{add(){}}};
 drawing({...entry,label:'Окно № 3'},box,()=>assert.fail('rectangular fallback'));
 const m=box.innerHTML.match(/data-sketch-frame-width="([^"]+)" data-sketch-frame-height="([^"]+)"/);
 assert.ok(m);assert.ok(Math.abs(+m[1]/+m[2]-2500/1500)<1e-10);
 assert.match(box.innerHTML,/Эскиз Окно № 3/);
 assert.match(box.innerHTML,/Глубина 350 мм/);
 let fallback=false;
 drawing({...entry,row:{...entry.row,mode:'custom'}},box,()=>fallback=true);
 assert.equal(fallback,true);
});
