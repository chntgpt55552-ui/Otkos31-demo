'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={addEventListener(){}},document={querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},documentElement:{toggleAttribute(){},dataset:{}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','order-site.js'),'utf8'),{window,document});
const {resolveSketchScope}=window.OtOrderSite;
const projects=[{id:'root'},{id:'child'},{id:'empty'}];
const group=(owner,id,copyNos,ids)=>({owner,projectId:owner,row:{id,copyNos},
 instances:ids.map(id=>({id,orderId:owner}))});
const key=(owner,id,copyNos)=>JSON.stringify([owner,'opening',id,null,null,null,copyNos]);
const root=group('root','type',[1,2],['phys-1','phys-2']),child=group('child','type',[1,2],['phys-1','phys-2']);
const saved={filter:'child',selection:{projectId:'child',key:key('child','type',[1,2]),instance:'phys-2'}};
const resolve=(entries,view=saved)=>JSON.parse(JSON.stringify(resolveSketchScope(entries,projects,view)));
test('restore filter, owner and physical identity, independently of list positions',()=>{
 assert.deepEqual(resolve([root,child]),{project:'child',picked:1,instance:'phys-2'});
 assert.deepEqual(resolve([child,root]),{project:'child',picked:0,instance:'phys-2'});
 assert.deepEqual(resolve([root,child],{...saved,filter:''}),{project:'',picked:1,instance:'phys-2'});
});
test('a split measurement type keeps the unique physical identity in its exact owner',()=>{
 const first=group('child','type',[1],['phys-1']),second=group('child','type',[2],['phys-2']);
 assert.deepEqual(resolve([first,root,second]),{project:'child',picked:2,instance:'phys-2'});
});
test('deleted or ambiguous physical identities fall back to a type, never to another owner',()=>{
 const other=group('child','other',[1],['other']);
 const removed=group('child','type',[1,2],['phys-1']);
 assert.deepEqual(resolve([root,other,removed]),{project:'child',picked:2,instance:null});
 const duplicate=group('child','type',[1,2],['phys-2','phys-2']);
 assert.deepEqual(resolve([root,other,duplicate]),{project:'child',picked:2,instance:null});
 assert.deepEqual(resolve([root,child,child]),{project:'child',picked:1,instance:null});
});
test('invalid filter, conflicting owner, empty owner and legacy history fail closed',()=>{
 assert.deepEqual(resolve([root,child],{...saved,filter:'deleted'}),{project:'',picked:0,instance:null});
 assert.deepEqual(resolve([root,child],{...saved,filter:'root'}),{project:'root',picked:0,instance:null});
 assert.deepEqual(resolve([root,child],{...saved,filter:'empty'}),{project:'empty',picked:0,instance:null});
 assert.deepEqual(resolve([root,child],null),{project:'',picked:0,instance:null});
});
test('only view state is restored, not selections for posting',()=>{
 const input={...saved,multi:true,marked:['phys-1','phys-2']};
 const before=JSON.stringify(input),entries=JSON.stringify([root,child]);
 assert.deepEqual(resolve([root,child],input),{project:'child',picked:1,instance:'phys-2'});
 assert.equal(JSON.stringify(input),before);assert.equal(JSON.stringify([root,child]),entries);
});
