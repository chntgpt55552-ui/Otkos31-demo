const {test,expect}=require('@playwright/test');
test('UX-01: mobile More retains existing navigation and order state',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('#ot-module-nav [data-ux-more]')).toHaveCount(1);
 const nav=page.locator('#ot-module-nav');
 await expect(nav.locator('[data-module=orders]')).toBeVisible();
 await expect(nav.locator('[data-module=stock]')).toBeVisible();
 await expect(nav.locator('[data-module=finance]')).toBeVisible();
 await expect(nav.locator('[data-module=home]')).toBeHidden();
 await expect(nav.locator('[data-module=directories]')).toBeHidden();
 await nav.locator('[data-ux-more]').click();
 await expect(page.locator('#ot-ux-more-menu')).toBeVisible();
 await expect(nav.locator('[data-ux-more]')).toHaveAttribute('aria-expanded','true');
 await page.locator('#ot-ux-more-menu [data-ux-target=directories]').click();
 await expect(page.locator('#ot-module-page')).toBeVisible();
 await expect(nav.locator('[data-ux-more]')).toHaveAttribute('aria-current','true');
 await nav.locator('[data-ux-more]').click();
 await page.locator('#ot-ux-more-menu [data-ux-target=home]').click();
 await expect(nav.locator('[data-module=home]')).toHaveAttribute('aria-current','true');
 await nav.locator('[data-module=orders]').click();
 await expect(page.locator('#ot-module-page')).toBeHidden();
 await expect(nav.locator('[data-module=orders]')).toHaveAttribute('aria-current','true');
 await expect(page.locator('#ot-ux-more-menu')).toBeHidden();
 await expect(nav.locator('[data-module=home]')).toBeHidden();
 expect(errors).toEqual([]);
});
test('UX-01: desktop remains unchanged',async({page})=>{
 await page.setViewportSize({width:1024,height:768});
 await page.goto('http://127.0.0.1:8080/');
 await expect(page.locator('#ot-module-nav [data-ux-more]')).toHaveCount(1);
 await expect(page.locator('#ot-module-nav [data-module=directories]')).toBeVisible();
 await expect(page.locator('#ot-module-nav [data-ux-more]')).toBeHidden();

});
