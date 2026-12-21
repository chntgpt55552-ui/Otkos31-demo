'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/site-card-55.json');
const read=page=>page.evaluate(()=>({db:window.otDatabaseSnapshot(),stored:localStorage.getItem('otkos31_orders_alzex_one_journal_v1')}));
test.use({hasTouch:true,isMobile:true,timezoneId:'Europe/Moscow'});
async function open(page,width){
 await page.setViewportSize({width,height:820});
 await page.addInitScript(db=>{if(!localStorage.getItem('otkos31_orders_alzex_one_journal_v1'))localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));},fixture);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="training-1024"]').tap();
 const card=page.locator('#ot-order-card');
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 return {card,calc:card.locator('.r30-calc'),before:await read(page)};
}
for(const width of [390,430])test('R30 disclosure: repeated real touch, keyboard and stable scroll '+width,async({page})=>{
 const {card,calc,before}=await open(page,width);
 const control=calc.locator('[data-r30-toggle="materials"]'),body=calc.locator('[data-r30-body="materials"]');
 await control.scrollIntoViewIfNeeded();
 for(let i=0;i<6;i++){
  await control.tap();await expect(control).toHaveAttribute('aria-expanded','true');await expect(body).toBeVisible();
  await control.tap();await expect(control).toHaveAttribute('aria-expanded','false');await expect(body).toBeHidden();
 }
 await control.press('Enter');await expect(control).toHaveAttribute('aria-expanded','true');
 await control.press('Space');await expect(control).toHaveAttribute('aria-expanded','false');
 await control.click();await expect(control).toHaveAttribute('aria-expanded','true');
 await card.getByRole('tab',{name:'КП',exact:true}).tap();
 await card.getByRole('tab',{name:'Расчёт',exact:true}).tap();
 await expect(control).toHaveAttribute('aria-expanded','true');
 expect(await read(page)).toEqual(before);
});
test('R30 touch completion does not depend on a compatibility click, and never toggles twice',async({page})=>{
 const {calc,before}=await open(page,390);
 const control=calc.locator('[data-r30-toggle="materials"]');
 await control.scrollIntoViewIfNeeded();
 const states=await control.evaluate(button=>{
  function gesture(kind,id){
   const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const event=(type,dx=0)=>button.dispatchEvent(new PointerEvent(type,{bubbles:true,composed:true,pointerType:'touch',pointerId:id,isPrimary:true,clientX:x+dx,clientY:y,detail:type==='click'?1:0}));
   event('pointerdown');
   if(kind==='cancel')event('pointercancel');
   if(kind==='drag')event('pointermove',30);
   event('pointerup',kind==='drag'?30:0);
   const up=button.getAttribute('aria-expanded');
   if(kind==='click')event('click');
   return [up,button.getAttribute('aria-expanded')];
  }
  return [gesture('no-click',101),gesture('click',102),gesture('cancel',103),gesture('drag',104),gesture('click',105)];
 });
 expect(states).toEqual([['true','true'],['false','false'],['false','false'],['false','false'],['true','true']]);
 await control.press('Space');await expect(control).toHaveAttribute('aria-expanded','false');
 expect(await read(page)).toEqual(before);
});
