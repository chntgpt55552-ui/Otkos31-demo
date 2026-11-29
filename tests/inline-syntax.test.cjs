const test=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
test('all classic inline scripts parse',()=>{const html=fs.readFileSync('index.html','utf8');let count=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if(/\bsrc\s*=|\btype\s*=/i.test(m[1]))continue;new vm.Script(m[2],{filename:'index-inline-'+(++count)+'.js'});}if(!count)throw Error('No inline scripts checked');});
