const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../calculation-packet.js'),'utf8');
test('PDF montage sketch uses measured custom contour instead of rectangle',()=>{
 assert.match(src,/w\.mode==='custom'&&Array\.isArray\(w\.nodes\)/);
 assert.match(src,/outline\.forEach\(\(n,i\)=>/);
});
test('PDF montage sketch preserves circular arcs from rise and per-side depths',()=>{
 assert.match(src,/const radius=chord\*chord\/\(8\*h\)\+h\/2/);
 assert.match(src,/c\.stroke\(new Path2D\(path\)\)/);
 assert.match(src,/depths\.map\(p=>p\.side\+': '\+p\.depth\)/);
});
