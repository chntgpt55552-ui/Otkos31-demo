const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
async function open(page,custom=()=>{}){
 const db=structuredClone(fixture);
 custom(db.orders[0],db);
 await page.addInitScript(db=>localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db)),db);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return page.locator('#ot-order-card');
}
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
test('Measurement selector uses actual sides, navigates to the selected type and includes sills',async({page})=>{
 const card=await open(page,o=>o.windowTypes[0].width=1900),before=await read(page);
 await chooseCardView(page,'measure','tap');
 const gallery=card.locator('.oc-measure-gallery');
 const select=gallery.locator('select');
 await expect(gallery.locator('svg')).toContainText('2500 мм');
 await expect(gallery.locator('.mg-metrics')).toContainText('12 п.м.');
 await expect(gallery.locator('.mg-metrics')).toContainText('2,5 п.м.');
 await expect(select.locator('option')).toHaveCount(3);
 await gallery.getByRole('button',{name:'Следующий замер'}).tap();
 await expect(gallery.locator('svg')).toContainText('1500 мм');
 await gallery.getByText('Редактировать замер').tap();
 await expect(page.locator('dialog[open] .wm-type[open]')).toHaveCount(1);
 await expect(page.locator('dialog[open] .wm-type[open]')).toHaveAttribute('data-measure-id','r04-laminated');
 await page.goBack();
 await select.selectOption('2');
 await expect(gallery.locator('svg')).toContainText('Глубина 300 мм');
 await expect(gallery.getByRole('button',{name:'Следующий замер'})).toBeDisabled();
 await gallery.locator('.mg-list button').first().tap();
 await expect(select).toHaveValue('0');
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:780});
  expect(await gallery.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 }
 expect(await read(page)).toEqual(before);
});
test('Cut index switches between actual sheets and stays in sync with the map arrows',async({page})=>{
 await open(page,o=>{
  o.windowTypes[0].count=5;
  o.windowTypes[1].cuttingMaterial='laminated';
 });
 const before=await read(page);
 await chooseCardView(page,'cut','tap');
 const d=page.locator('dialog[data-order-cut][open]');
 const thumbs=d.locator('[data-sheet-index]');
 expect(await thumbs.count()).toBeGreaterThan(1);
 await thumbs.nth(1).tap();
 await expect(d.locator('[data-sheet-index][aria-current=true]')).toHaveAttribute('data-sheet-index','1');
 await expect(d.locator('[data-cut-map] section:visible h3')).toContainText('Лист 2');
 await d.getByRole('button',{name:'Предыдущий лист'}).tap();
 await expect(thumbs.first()).toHaveAttribute('aria-current','true');
 expect(await d.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await page.goBack();
 expect(await read(page)).toEqual(before);
});

test('Full calculation keeps the sketch editor on screen when measurements expand on a short phone',async({page})=>{
 await page.setViewportSize({width:320,height:640});
 const card=await open(page,order=>{
  order.importedSillsV1=Array.from({length:6},(_,i)=>({...order.importedSillsV1[0],label:'П0'+(i+1)}));
 }),before=await read(page);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 const section=card.locator('[data-calc-section=measure]');
 await section.locator(':scope > summary').tap();
 const edit=section.locator('#oc-window-constructor');
 await expect(edit).toBeInViewport({ratio:1,timeout:2500});
 expect((await edit.boundingBox()).y).toBeGreaterThanOrEqual(await card.locator('.oc-top').evaluate(el=>el.getBoundingClientRect().bottom));
 await edit.tap();
 await expect(page.getByRole('dialog',{name:'Окна и размеры'})).toBeVisible();
 await page.goBack();
 await expect(edit).toBeFocused();
 await expect(edit).toBeInViewport({ratio:1});
 expect(await read(page)).toEqual(before);
});
