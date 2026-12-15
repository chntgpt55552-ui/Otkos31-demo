const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const bridge=fs.readFileSync(require.resolve('../window-sketch-bridge.js'),'utf8');
test('UX-04 export control survives gallery main replacement',()=>{
 assert.match(bridge,/dialog\.querySelector\('header'\)\?\.append\(button\)/);
 assert.doesNotMatch(bridge,/dialog\.querySelector\('main'\)\?\.prepend\(button\)/);
});
