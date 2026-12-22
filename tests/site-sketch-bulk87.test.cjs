'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','order-site.js'),'utf8'),{window,document});
const {reconcileSketchMarks}=window.OtOrderSite;
const key=(owner,id)=>JSON.stringify([owner,id]);
const root={orderId:'root',id:'phys-1',status:'open'},child={orderId:'child',id:'phys-1',status:'open'};
test('switching the displayed owner drops pending marks without transferring equal physical IDs',()=>{
 const marked=new Map([[key('root',root.id),root]]);
 const live=new Map([[key('root',root.id),root],[key('child',child.id),child]]);
 assert.equal(reconcileSketchMarks(marked,live,'child').size,0);
 assert.equal(live.size,2);
});
test('same-owner refresh keeps only eligible exact marks and updates object references',()=>{
 const other={orderId:'root',id:'phys-2',status:'partial'};
 const fresh={...root,number:4};
 const marked=new Map([[key('root',root.id),root],[key('root',other.id),other],[key('child',child.id),child]]);
 const eligible=new Map([[key('root',root.id),fresh],[key('child',child.id),child]]);
 const before=JSON.stringify([...eligible]);
 reconcileSketchMarks(marked,eligible,'root');
 assert.equal(marked.size,1);
 assert.equal(marked.get(key('root',root.id)),fresh);
 assert.equal(JSON.stringify([...eligible]),before);
});
