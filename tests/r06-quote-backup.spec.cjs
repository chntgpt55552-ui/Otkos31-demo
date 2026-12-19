'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
test('Saved and joint quote totals are reconciled before restore confirmation',async({page})=>{
 await page.goto('http://127.0.0.1:8080/');
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 const before=await read();
 let prompts=0;page.on('dialog',d=>{prompts++;return d.dismiss()});
 if(!await page.locator('#ot-backup-panel').isVisible())await page.locator('#ot-backup-button').tap();
 const upload=async change=>{
  const msg=page.locator('#ot-backup-message');
  await msg.evaluate(el=>el.textContent='');
  const db=structuredClone(fixture),o=db.orders[0],q=o.quoteVersionsV1[0];
  const joint={...structuredClone(q),sources:[{id:o.id,name:o.name,quote:structuredClone(q)}]};
  o.jointQuoteVersionsV1=[joint];
  change(q,joint);
  const copy={format:'otkos31-backup',version:1,database:db};
  await page.locator('#ot-import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});
  await expect(msg).not.toBeEmpty();
  expect(await read()).toEqual(before);
  return msg.innerText();
 };
 expect(await upload(()=>{})).toMatch(/отменено/);
 for(const change of [
  q=>q.total*=10,
  q=>q.rows[0][3]*=10,
  (q,j)=>j.total++,
  (q,j)=>j.sources[0].quote.total++,
  (q,j)=>{j.rows[0][3]+=100;j.total+=1025}
 ])expect.soft(await upload(change)).toContain('Импорт остановлен');
 expect(prompts).toBe(1);
});
