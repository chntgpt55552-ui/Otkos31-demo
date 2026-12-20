'use strict';
const {test,expect}=require('@playwright/test');
const url='http://127.0.0.1:8080/',key='otkos31_orders_alzex_one_journal_v1';
const date='2026-03-08',supplier='Учебный поставщик',item={id:'s',name:'Подоконник ПВХ',unit:'п.м.'};
const orders=['A','B'].map(id=>({id,name:'Учебный заказ '+id,date,status:'В работе',parent:null}));
test.use({hasTouch:true,isMobile:true,viewport:{width:360,height:800}});
async function open(page,journal,full=false){
 await page.addInitScript(({key,orders,journal,item,supplier,full})=>{
  if(localStorage.getItem(key)!==null)return;
  if(full)localStorage.setItem('ot_order_card_view','full');
  localStorage.setItem(key,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[item],counterparty:[supplier]}));
 },{key,orders,journal,item,supplier,full});
 await page.goto(url);
}
test('Закупка подоконника из карточки остаётся только на своём заказе',async({page})=>{
 const need={kind:'materialPlan',date,materialId:item.id,materialFactor:1,materialBaseUnit:item.unit,
  name:item.name,unit:item.unit,qty:2,price:500,amount:1000,done:false};
 await open(page,orders.map(o=>({...need,orderId:o.id,id:'need'+o.id})),true);
 async function supply(id){
  await page.locator('[data-orders-open="'+id+'"]').tap();
  const nav=page.locator('#oc-console');
  await nav.locator('[data-view=calculation]').tap();
  const target=nav.locator('[data-view=supply]');
  if(await nav.locator('[data-oc-tools=calculation]').isHidden())await nav.locator('[data-view=calculation]').tap();
  if(await target.isHidden())await nav.locator('#oc-calc-more').tap();
  await target.tap();
  return page.locator('#oc-supply');
 }
 const card=await supply('A');
 await card.getByText('Закупить ›',{exact:true}).first().tap();
 const form=page.locator('#oc-order-purchase .ot-ux07-purchase');
 await expect(form).toContainText('Закупка под заказ · Учебный заказ A');
 await form.getByLabel('Поставщик',{exact:true}).selectOption(supplier);
 await form.getByLabel('Количество',{exact:true}).fill('2');
 await form.getByLabel('Цена за единицу до скидки, ₽',{exact:true}).fill('500');
 await form.getByLabel('Оплата',{exact:true}).selectOption('paid');
 await form.getByLabel('Получение',{exact:true}).selectOption('received');
 await form.getByRole('button',{name:'✓ Сохранить',exact:true}).tap();
 await expect(form).toBeHidden();
 await expect(card).toContainText('Закупки этого заказа');
 await expect(card.locator('tbody tr').first().locator('td').last()).toContainText('2 п.м.');
 await page.reload();
 const state=await page.evaluate(()=>{
  const rows=otStockJournal().filter(t=>t.kind==='purchase');
  return {rows,stock:['A','B'].map(id=>OtR05Materials.snapshot({id}).lookup(rows[0]).available)};
 });
 expect(state.rows).toHaveLength(1);
 expect(state.rows[0]).toMatchObject({direct:true,procurementOrderIdV1:'A',amount:1000,qty:2,stockReceived:true,paid:true});
 expect(state.stock).toEqual([2,0]);
 if(await page.locator('[data-orders-open="B"]').isHidden())await page.getByRole('button',{name:'К заказам',exact:true}).tap();
 const other=await supply('B');
 await expect(other.locator('tbody tr').first().locator('td').last()).not.toContainText('2 п.м.');
});
for(const width of [320,390,430])test('На узком экране видимые кнопки заказа доступны пальцем · '+width,async({page})=>{
 await page.setViewportSize({width,height:800});
 await open(page,[{id:'work',orderId:'A',date,kind:'accrual',group:'Работы',article:'Откосы',name:'Белые откосы',
  qty:10,unit:'п/м',price:1200,amount:12000,done:false,origin:'Просчёт'}]);
 const check=async view=>{
  const result=await page.evaluate(()=>{
   const small=[];
   for(const e of document.querySelectorAll('button,summary,input,select,[role="button"],[role="tab"]')){
    const {x,y,width,height}=e.getBoundingClientRect();
    const center=document.elementFromPoint(x+width/2,y+height/2);
    if(!width||!height||!center||!e.contains(center))continue;
    if(Math.round(width)<48||Math.round(height)<48)small.push(e.id||e.className||e.textContent);
   }
   return {scroll:document.documentElement.scrollWidth,small};
  });
  expect(result,view).toEqual({scroll:width,small:[]});
 };
 await expect(page.locator('[data-orders-open="A"]')).toBeVisible();
 await check('orders');
 await page.locator('[data-orders-open="A"]').tap();
 await check('overview');
 for(const view of ['calculation','progress','finance']){
  await page.locator('#oc-console [data-view='+view+']').tap();
  await check(view);
 }
});
