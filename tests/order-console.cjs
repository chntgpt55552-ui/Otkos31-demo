const {expect}=require('@playwright/test');

// Follow the same four-tab navigation as the user, including already restored routes.
async function chooseCardView(page,view,action='click'){
 const nav=page.locator('#oc-console');
 const button=key=>nav.locator('[data-view="'+key+'"]');
 const parent=['analysis','transactions'].includes(view)?'finance':
  ['measure','cut','materials','supply','costs','quote','pricing','calculator','docs'].includes(view)?'calculation':null;
 if(parent){
  const tab=button(parent);
  if(await tab.getAttribute('aria-selected')!=='true')await tab[action]();
  await expect(tab).toHaveAttribute('aria-selected','true');
  if(view==='calculator'&&await page.locator('#ot-order-card[data-console-view=calculator]').count())return;
  if(parent==='calculation'){
   if(await nav.locator('[data-oc-tools=calculation]').isHidden())await tab[action]();
   if(await button(view).isHidden())await nav.locator('#oc-calc-more')[action]();
  }
 }
 await button(view)[action]();
}

module.exports={chooseCardView};
