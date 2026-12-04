const {test,expect}=require('@playwright/test');
for(const width of [320,375,390,430,1024]){
 test('UX-02: opt-in order list preserves filters and controls at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  const screen=page.locator('#orders-screen');
  const filter=screen.locator('#ot-orders-status');
  const previous=await filter.inputValue();
  const orderCount=await screen.locator('[data-orders-open]').count();
  await page.addScriptTag({url:'./mobile-ux-orders.js'});
  await page.evaluate(()=>window.__ordersUx=window.OtMobileUXOrders.install(document));
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  expect(await filter.inputValue()).toBe(previous);
  expect(await screen.locator('[data-orders-open]').count()).toBe(orderCount);
  if(width<=430){
   const scroll=await screen.evaluate(el=>el.scrollWidth-el.clientWidth);
   expect(scroll).toBeLessThanOrEqual(1);
  }
  await page.evaluate(()=>window.__ordersUx.destroy());
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(0);
  expect(errors).toEqual([]);
 });
}
