const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
test.use({isMobile:true,hasTouch:true,serviceWorkers:'block'});
const read=page=>page.evaluate(()=>window.otDatabaseSnapshot());
const choose=(page,view)=>chooseCardView(page,view,'tap');

async function open(page,width){
 const data=structuredClone(fixture);
 data.orders[0].testFixtureR04V1=true;
 await page.setViewportSize({width,height:width===320?568:844});
 await page.addInitScript(db=>localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db)),data);
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open="calc-ui-r04"]').tap();
 return page.locator('#ot-order-card');
}
async function checkDialog(dialog,buttons){
 await expect(dialog).toBeVisible();
 expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.offsetWidth<=innerWidth)).toBe(true);
 const issues=await buttons.evaluateAll(list=>list.filter(b=>
  b.offsetHeight<48||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||
  getComputedStyle(b).overflowWrap==='anywhere'&&b.closest('.ot-planning-nav')
 ).map(b=>b.textContent));
 expect(issues).toEqual([]);
}

for(const width of [320,390])test('R04 inner editors preserve input, readable navigation and cancel at '+width,async({page})=>{
 const card=await open(page,width),before=await read(page);
 await choose(page,'quote');
 await card.locator('details[data-calc-section=quote] .cc-options >summary').first().tap();
 await card.locator('[data-edit-list=quote]').first().tap();
 const dialog=page.locator('dialog[open][data-order-planning]');
 const nav=dialog.locator('.ot-planning-nav button:visible');
 await expect(nav).toHaveCount(4);
 await checkDialog(dialog,nav);
 await expect(dialog.locator('.ot-planning-nav [aria-pressed=true]')).toHaveCSS('background-color','rgb(241, 241, 241)');
 await nav.filter({hasText:'Предпросмотр PDF'}).tap();
 await expect(nav).toHaveCount(4);
 await checkDialog(dialog,nav);
 const document=dialog.getByLabel('Документ PDF');
 await document.selectOption('packet');
 await expect(document).toHaveValue('packet');
 await nav.filter({hasText:'Закрыть'}).tap();
 await choose(page,'materials');
 await card.locator('[data-edit-list=materials]').tap();
 const editor=page.locator('#cc-editor');
 await checkDialog(editor,editor.locator('button:visible'));
 const name=editor.getByLabel('Наименование').first();
 await name.fill('Пробный материал');
 await expect(name).toHaveValue('Пробный материал');
 await editor.getByRole('button',{name:'Закрыть'}).tap();
 await expect(editor).not.toBeVisible();
 expect(await read(page)).toEqual(before);
});

test('R04 demo cost shows the stored rate, with illustrative amounts confined to analytics',async({page})=>{
 const card=await open(page,320),before=await read(page);
 await choose(page,'costs');
 const fees=card.locator('.cc-deductions');
 await expect(fees).toContainText('Комиссия 10 %');
 await expect(fees).toContainText('252,50 ₽');
 await expect(fees).not.toContainText(/Комиссия [37] %/);
 const combined=card.locator('#oc-tab-calculation');
 await expect(combined).toHaveAccessibleName('Расчёт');
 await expect(combined).toHaveAttribute('aria-selected','true');
 await expect(card.locator('#oc-console [aria-current=true]')).toHaveText('Себестоимость');
 await combined.tap();
 await expect(card).toHaveAttribute('data-console-view','calculation');
 await choose(page,'analysis');
 await expect(card.locator('.vc-legend')).toContainText('Пример разбивки комиссии · 3 %');
 await expect(card.locator('.cc-report')).toContainText('Пример разбивки комиссии · 3 %');
 await expect(card.locator('.cc-report')).toContainText('Пример разбивки комиссии · 7 %');
 expect(await read(page)).toEqual(before);
});
