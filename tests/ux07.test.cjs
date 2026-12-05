const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
test('UX-07 purchase and move fields have associated labels',()=>{for(const name of ['purchase','move']){assert.ok(html.includes('ot-'+name+'-field-'));assert.ok(html.includes('ot-ux07-'+name));}assert.ok(html.includes('caption.htmlFor=e.id'));});
test('UX-07 mobile controls and directory filters',()=>{assert.ok(html.includes('@media(max-width:430px)'));assert.ok(html.includes('min-height:48px'));assert.ok(html.includes("'aria-label','Фильтр материалов'"));assert.ok(html.includes("'aria-label','Фильтр поставщиков'"));});
