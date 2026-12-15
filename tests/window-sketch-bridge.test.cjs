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
