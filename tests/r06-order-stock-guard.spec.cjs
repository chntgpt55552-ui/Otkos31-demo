'use strict';
const {test,expect}=require('@playwright/test');
const date='2026-01-03',location='Основной склад';
const material={id:'sill',name:'Подоконник ПВХ',unit:'п.м.'};
const props={materialId:material.id,materialFactor:1,materialBaseUnit:material.unit,name:material.name,
 unit:material.unit,location,date,orderId:null,qty:2,paid:false};
const receipt={...props,id:'receipt',kind:'purchase',price:100,amount:200,done:false,
 stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик'};
const move={...props,id:'move',kind:'stockMove',price:0,amount:0,toLocation:'Объект',done:false,orderMoveV1:'42'};
const dbKey='otkos31_orders_alzex_one_journal_v1';
const read=p=>p.evaluate(key=>JSON.parse(window.otStorage.getItem(key)),dbKey);
for(const [kind,journal] of [
 ['purchase',[{...receipt,procurementOrderIdV1:'42'}]],
 ['pending transfer',[move]],
 ['unrelated inventory',[receipt,{...move,orderMoveV1:null}]]
])test('Project deletion respects order-bound stock · '+kind,async({page})=>{
 await page.setViewportSize({width:360,height:800});
 await page.addInitScript(({dbKey,journal,material,date})=>{
  if(localStorage.getItem(dbKey))return;
  const orders=[42,43].map(id=>({id,name:'Заказ '+id,status:'В работе',date,parent:null}));
  localStorage.setItem(dbKey,JSON.stringify({schemaVersion:12,devProjectsV1:true,orders,journal}));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[material]}));
 },{dbKey,journal,material,date});
 await page.goto('http://127.0.0.1:8080/');
 const before=await read(page),dialogs=[];
 page.on('dialog',async d=>{dialogs.push(d.type());await d.accept()});
 await page.locator('[data-orders-open="42"]').click({button:'right'});
 await page.getByRole('dialog',{name:'Действия проекта'}).getByRole('button',{name:'Удалить',exact:true}).click();
 await page.reload();
 const saved=await read(page);
 if(kind==='unrelated inventory'){
  expect(dialogs).toEqual(['confirm']);
  expect(saved.orders.map(o=>o.id)).toEqual([43]);
  expect(saved.journal).toEqual(before.journal);
 }else{
  expect(saved).toEqual(before);
  expect(dialogs).toEqual(['alert']);
 }
});
