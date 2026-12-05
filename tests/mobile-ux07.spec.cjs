const {test,expect}=require('@playwright/test');
for(const width of [320,360,375,390,412,430]){
 test('UX-07 warehouse and directories '+width+' CSS px',async({page})=>{
  await page.setViewportSize({width,height:844});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const nav=page.locator('#ot-module-nav'),panel=page.locator('#ot-module-page');
  const fit=async()=>{expect(await panel.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);};
  const targets=async(locator)=>{expect(await locator.count()).toBeGreaterThan(0);for(const el of await locator.all()){if(await el.isVisible()){const b=await el.boundingBox();expect(b.height).toBeGreaterThanOrEqual(48);expect(b.x).toBeGreaterThanOrEqual(-1);expect(b.x+b.width).toBeLessThanOrEqual(width+1);}}};
  await nav.locator('[data-module=stock]').click();
  await expect(panel.getByRole('heading',{name:'Склад',exact:true})).toBeVisible();
  await fit();
  for(const [section,action,cls] of [['Закупки','+ Закупка материалов','purchase'],['Перемещения','+ Перемещение','move']]){
   await panel.locator('summary').filter({hasText:new RegExp('^'+section+'$')}).click();
   await panel.getByRole('button',{name:action,exact:true}).click();
   const form=panel.locator('.ot-ux07-'+cls);
   await expect(form).toBeVisible();
   await expect(form.getByLabel('Количество',{exact:true})).toBeVisible();
   await form.getByLabel('Количество',{exact:true}).fill('2');
   const fields=await form.locator('input,select').evaluateAll(es=>es.map(e=>({id:e.id,labels:e.labels?.length||0})));
   expect(fields.length).toBeGreaterThan(0);expect(new Set(fields.map(e=>e.id)).size).toBe(fields.length);
   expect(fields.every(e=>e.id&&e.labels===1)).toBeTruthy();
   await targets(form.locator('input,select,button'));await fit();
   await form.getByRole('button',{name:'× Отмена',exact:true}).click();
   await expect(panel.getByRole('heading',{name:'Склад',exact:true})).toBeVisible();
  }
  await nav.locator('[data-ux-more]').click();
  await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
  await expect(panel.getByRole('heading',{name:'Справочники',exact:true})).toBeVisible();
  await panel.locator('summary').filter({hasText:/^Закупки и расходы$/}).click();
  await panel.getByRole('button',{name:'Закупочные цены ›',exact:true}).click();
  await expect(panel.getByLabel('Фильтр материалов',{exact:true})).toBeVisible();
  await expect(panel.getByLabel('Фильтр поставщиков',{exact:true})).toBeVisible();
  await targets(panel.locator('select,button'));await fit();
  expect(errors).toEqual([]);
 });
}
