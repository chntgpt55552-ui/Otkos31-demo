const {test,expect}=require('@playwright/test');

// Tap the centre as a user would. Locator.tap() can scroll an obscured target away from the obstruction.
async function tapCentre(page,button){
 const rect=await button.boundingBox();
 await page.touchscreen.tap(Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2));
}
async function checkShortcut(page,action){
 const nav=page.locator('#ot-module-nav'),fab=page.locator('#ot-module-season-fab');
 await expect(fab).toHaveCount(1);
 await expect(fab).toBeInViewport({ratio:1});
 const button=await fab.boundingBox(),panel=await page.locator('#ot-module-page').boundingBox();
 expect(button.y).toBeGreaterThanOrEqual(panel.y+panel.height);
 expect(button.y).toBeGreaterThanOrEqual((await nav.boundingBox()).y);
 for(const link of await nav.locator('button:visible').all()){
  const b=await link.boundingBox();
  expect(b.x+b.width).toBeLessThanOrEqual(button.x);
 }
 await fab.tap();
 const picker=page.locator('dialog[open].oc-picker');
 await expect(picker.getByRole('heading')).toHaveText('Быстрое создание');
 if(action)await expect(picker.getByRole('button',{name:action,exact:true})).toBeVisible();
 await picker.getByRole('button',{name:'Отмена'}).tap();
}
for(const [width,height] of [[320,568],[390,844]]){
 test.describe('Module shortcut '+width,()=>{
  test.use({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU'});
  test.beforeEach(async({page})=>{
   await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));
   await page.goto('http://127.0.0.1:8080/');
  });
  test('stock menu and quick purchase stay independently reachable',async({page})=>{
   const before=await page.evaluate(()=>window.otDatabaseSnapshot());
   await page.locator('#ot-module-nav [data-module=stock]').tap();
   const panel=page.locator('#ot-module-page'),menu=panel.getByRole('button',{name:'Меню Пена',exact:true});
   await expect(menu).toBeVisible();
   // Place the row where the old floating button intercepted taps.
   await menu.evaluate(el=>{
    const row=el.getBoundingClientRect();
    document.getElementById('ot-module-page').scrollTop+=row.y+row.height/2-(innerHeight-126);
   });
   await tapCentre(page,menu);
   await expect(panel.locator('.ot-material-menu:visible')).toContainText('Карточка материала');
   await checkShortcut(page,'Закупка материалов');
   await page.locator('#ot-module-season-fab').tap();
   await page.locator('dialog[open]').getByRole('button',{name:'Закупка материалов',exact:true}).tap();
   await expect(panel.locator('.ot-ux07-purchase')).toBeVisible();
   await expect(page.locator('#ot-module-season-fab')).toBeHidden();
   await panel.getByRole('button',{name:'× Отмена'}).tap();
   await checkShortcut(page,'Перемещение');
   expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
  });
  test('calendar days remain selectable and quick actions follow the active module',async({page})=>{
   const before=await page.evaluate(()=>window.otDatabaseSnapshot());
   const nav=page.locator('#ot-module-nav'),more=nav.locator('[data-ux-more]');
   await more.tap();
   await page.locator('[data-ux-target=home]').tap();
   for(const date of ['26','27']){
    const day=page.locator('.home-cal-grid').getByRole('button',{name:date,exact:true});
    await tapCentre(page,day);
    await expect(day).toHaveClass('selected');
   }
   await checkShortcut(page,'Новый проект');
   await nav.locator('[data-module=finance]').tap();
   await checkShortcut(page,'Перевод');
   await more.tap();
   await expect(page.locator('#ot-module-season-fab')).toBeHidden();
   await page.locator('[data-ux-target=directories]').tap();
   await checkShortcut(page);
   await nav.locator('[data-module=orders]').tap();
   await expect(page.locator('#ot-module-season-fab')).toHaveCount(0);
   await expect(page.locator('#ot-project-fab')).toBeVisible();
   expect(await page.evaluate(()=>window.otDatabaseSnapshot())).toEqual(before);
  });
 });
}
