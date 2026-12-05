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
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  expect(await filter.inputValue()).toBe(previous);
  expect(await screen.locator('[data-orders-open]').count()).toBe(orderCount);
  if(width<=430){
   const scroll=await screen.evaluate(el=>el.scrollWidth-el.clientWidth);
   expect(scroll).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('#ot-ux-orders-style')).toHaveCount(1);
  expect(errors).toEqual([]);
 });
}

for(const width of [320,375,390,430,1024]){
 test('UX-03 order card tabs and journal at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:800});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8080/');
  await page.locator('[data-orders-open]').first().click();
  const card=page.locator('#ot-order-card');
  const tabs=card.getByRole('tab');
  await expect(tabs).toHaveCount(3);
  await expect(tabs.first()).toHaveAttribute('aria-selected','true');
  await expect(card.locator('#oc-info')).toBeVisible();
  for(const [tab,section] of [['Расчёт','#oc-calculation'],['Финансы','#oc-full'],['Обзор','#oc-info']]){
   const button=card.getByRole('tab',{name:tab,exact:true});
   await button.click();
   await expect(card.locator(section)).toBeVisible();
   expect(await button.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(48);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
   expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await tabs.first().press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await tabs.nth(1).press('End');
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected','true');
  await card.locator('[data-oc-route="finance"]:visible').first().click();
  await expect(page.locator('#az-app')).toBeVisible();
  await page.goBack();
  await expect(card).toBeVisible();
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected','true');
  await tabs.first().click();
  await card.locator('[data-oc-route="constructor"]').click();
  const constructor=card.locator('#ot-project-constructor');
  await expect(constructor).toBeVisible();
  const next=constructor.getByRole('button',{name:'Следующий этап'});
  const stages=constructor.getByRole('navigation',{name:'Этапы конструктора'});
  for(const name of ['Замеры','Виды работ','Раскрой','Себестоимость','КП','Подтверждение']){
   await next.click();
   const step=stages.getByRole('button',{name,exact:true});
   await expect(step).toHaveAttribute('aria-current','step');
   const bounds=await step.boundingBox();
   expect(bounds.height).toBeGreaterThanOrEqual(48);
   expect(bounds.width).toBeGreaterThanOrEqual(48);
   expect(await constructor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }
  await constructor.getByRole('button',{name:'Назад к карточке заказа'}).click();
  await expect(tabs.first()).toHaveAttribute('aria-selected','true');
  expect(errors).toEqual([]);
 });
}
