const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync(require.resolve('../calculation-packet.js'),'utf8');
test('PDF montage sketch uses measured custom contour instead of rectangle',()=>{
 assert.match(src,/w\.mode==='custom'&&Array\.isArray\(w\.nodes\)/);
 assert.match(src,/outline\.forEach\(\(\[px,py\],i\)/);
});
test('PDF montage sketch preserves per-side depths and warns about arcs',()=>{
 assert.match(src,/depths\.map\(p=>p\.side\+': '\+p\.depth\)/);
 assert.match(src,/проверьте дуги по исходным замерам/);
});
