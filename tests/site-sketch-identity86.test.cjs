'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','order-site.js'),'utf8'),{window,document});
const {indexSketchOpenings,exactSketchOpening,indexSketchKit,resolveSketchScope,catalogue}=window.OtOrderSite;
const opening=(orderId,id,number)=>({orderId,id,number});
const entry=(owner,id,instances)=>({owner,projectId:owner,row:{id,count:instances.length},instances});
test('exact identity is unique within one owner, not globally by visible number or ID',()=>{
 const r=opening('root','shared',1),c=opening('child','shared',1),other=opening('child','second',2);
 const a=entry('root','type',[r]),b=entry('child','type',[c,other]);
 const index=indexSketchOpenings([a,b]);
 assert.equal(exactSketchOpening(index,'root','shared').opening,r);
 assert.equal(exactSketchOpening(index,'child','shared').opening,c);
 assert.equal(exactSketchOpening(index,'child','second').picked,1);
 assert.equal(exactSketchOpening(index,'foreign','shared'),null);
});
test('duplicates in one group or in distinct types fail closed while another owner remains selectable',()=>{
 const r=opening('root','shared',1),c=opening('child','shared',1),other=opening('root','second',2);
 const a=entry('root','a',[r,other]),b=entry('child','a',[c]);
 for(const rows of [[entry('root','a',[r,r,other]),b],[a,b,entry('root','b',[r])]]){
  const idx=indexSketchOpenings(rows);
  assert.equal(exactSketchOpening(idx,'root','shared'),null);
  assert.equal(exactSketchOpening(idx,'root','second').opening,other);
  assert.equal(exactSketchOpening(idx,'child','shared').opening,c);
  assert.equal(resolveSketchScope(rows,[{id:'root'},{id:'child'}],{filter:'root',selection:{projectId:'root',instance:'shared'}}).instance,null);
 }
});
test('contradictory physical owner and empty IDs never enter the index',()=>{
 const wrong=opening('foreign','first',1),valid=opening('root','first',1),blank=opening('root','',2);
 const idx=indexSketchOpenings([entry('root','a',[wrong,valid,blank])]);
 assert.equal(exactSketchOpening(idx,'root','first'),null);
 assert.equal(exactSketchOpening(idx,'root',''),null);
 assert.equal(exactSketchOpening(idx,'foreign','first'),null);
});
const kit=(id,no,rowId,copy)=>({id,no,rowId,copy});
const slot=(map,rowId,copy)=>map.get(JSON.stringify([rowId,copy]));
test('kit slot index never applies a last-write-wins rule to repeated copy numbers',()=>{
 const a=kit('a',1,'type',1),b=kit('b',2,'type',1),c=kit('c',3,'type',2);
 const items=[a,b,c],snapshot=JSON.stringify(items),index=indexSketchKit(items);
 assert.equal(slot(index,'type',1),undefined);
 assert.equal(slot(index,'type',2),c);
 assert.equal(JSON.stringify(items),snapshot);
});
test('duplicate kit IDs or display numbers across types and standalone sills are rejected',()=>{
 const a=kit('same',1,'type',1),b=kit('same',2,'other',1),c=kit('c',3,'type',2);
 const standalone={id:'sill',no:3,sill:{}},safe=kit('new',4,'type',3);
 const index=indexSketchKit([a,b,c,standalone,safe]);
 assert.equal(slot(index,'type',1),undefined);
 assert.equal(slot(index,'other',1),undefined);
 assert.equal(slot(index,'type',2),undefined);
 assert.equal(slot(index,'type',3),safe);
 assert.equal(index.size,1);
});
test('ambiguous linked physical identity does not silently hide the separate sill measurement',()=>{
 const sill={label:'Проём №1',material:'Эконом',length:1800,depth:300,count:1};
 const k={id:'phys',no:1,rowId:'type',copy:1,sill};
 const x={id:k.id,number:k.no,rowId:k.rowId,copy:k.copy,orderId:'root'};
 const group={...entry('root','type',[x]),kitItems:[k]};
 const result=catalogue({gallery:{entries:[group,{...group}, {sill:true,owner:'root',projectId:'root',row:sill}]},kit:[]});
 assert.equal(result.filter(e=>e.sill).length,1);
});
