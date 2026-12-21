'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','order-site.js'),'utf8'),{window,document});
const {catalogue}=window.OtOrderSite;
const sill=(label,length)=>({label,material:'Эконом',length,depth:300,count:1});
function fixture(projectId='root',sills=[sill('Проём №1',1800),sill('Проём №2',2600)]){
 const row={id:'type',name:'Окна',count:3},kit=sills.map((s,i)=>({id:'phys-'+(i+1),no:i+1,rowId:row.id,copy:i+1,sill:s}));
 const windows={row,projectId,owner:projectId,kitItems:kit,instances:kit.map(k=>({id:k.id,number:k.no,rowId:k.rowId,copy:k.copy,orderId:projectId}))};
 return [windows,...sills.map(row=>({row:{...row},sill:true,owner:projectId,projectId}))];
}
const project=entries=>Array.from(catalogue({gallery:{entries},kit:[]}));
test('mixed type keeps linked sills on exact physical windows and shows free sills only once',()=>{
 const entries=fixture();
 entries.push({sill:true,owner:'root',projectId:'root',row:sill('Свободный',2400)});
 const before=JSON.stringify(entries),result=project(entries);
 assert.equal(result.length,2);
 assert.equal(result[0].linked,null); // no common sill across all three windows
 assert.equal(result[1].row.label,'Свободный');
 assert.equal(JSON.stringify(entries),before);
});
test('same labels and IDs in different owners do not conceal an independent sill',()=>{
 const entries=fixture();
 entries.push({sill:true,owner:'child',projectId:'child',row:sill('Проём №1',1800)});
 const result=project(entries);
 assert.equal(result.length,2);
 assert.equal(result[1].projectId,'child');
});
test('duplicate labels and stale lengths remain visible instead of being silently hidden',()=>{
 const entries=fixture();
 entries[2].row.length=2700; // imported row contradicts the kit
 entries.push({...entries[1],row:{...entries[1].row}});
 const result=project(entries);
 assert.equal(result.length,4);
 assert.equal(result.filter(e=>e.sill).length,3);
});
test('missing physical identity does not hide a sill by label alone',()=>{
 const entries=fixture();
 entries[0].instances=[];
 assert.equal(project(entries).length,3);
});
