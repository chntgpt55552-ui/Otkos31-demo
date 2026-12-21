'use strict';
const {test,expect}=require('@playwright/test');
const storage='otkos31_orders_alzex_one_journal_v1',date='2026-01-03';
const geometry={mode:'simple',geometry:'rectangle',width:2500,height:1500,depth:200,parts:[{side:'Левая',length:1500,depth:200},{side:'Правая',length:1500,depth:200},{side:'Верхняя',length:2500,depth:200}]};
function fixture(reversed=false){
 const order={id:'root',date,name:'Учебный объект',parent:null,status:'В работе',windowTypes:[{id:'type',name:'Окно А',number:1,revision:1,planned:3,geometry}],windowAllocations:[{projectId:'root',typeId:'type',quantity:3}],openingKitV1:{items:[1,2,3].map(n=>({id:'phys-'+n,no:n,rowId:'type',copy:n,choice:{wall:'white'}}))}};
 const work={id:'work',orderId:'root',kind:'accrual',name:'Белые откосы',financeCentre:'slopes',qty:16.5,unit:'п/м',price:1000,amount:16500,done:false,date,group:'Работы',article:'Стоимость работ',origin:'Просчёт'};
 const wage={id:'wage',orderId:'root',workId:'work',stageId:'stage',kind:'salaryPlan',name:work.name,qty:11,unit:work.unit,price:300,amount:3300,done:true,paid:false,date,person:'Монтажник',openingIdsV1:['phys-1','phys-2'],openingScopeV1:'white',openingNumbersV1:[1,2],openingVolumesV1:[5.5,5.5]};
 const material={id:'foam',name:'Пена',unit:'бал.'};
 const buy={id:'buy',kind:'purchase',orderId:null,materialId:'foam',name:'Пена',qty:10,unit:'бал.',price:100,amount:1000,done:false,paid:false,stockReceived:true,stockReceivedOn:date,location:'Основной склад',date};
 const issue={id:'issue',kind:'stockOut',orderId:'root',workId:'work',stageId:'stage',materialId:'foam',name:'Пена',qty:4,unit:'бал.',price:100,amount:400,stockCost:400,done:true,location:'Основной склад',date};
 const ret={...issue,id:'return',kind:'stockReturn',returnOf:'issue',qty:1,amount:-100,stockCost:undefined};
 const db={schemaVersion:11,devProjectsV1:true,orders:[order],journal:[work,wage,buy,issue,ret]};
 if(reversed)db.journal.push({id:'reverse',kind:'executionReversal',orderId:'root',workId:'work',executionId:'wage',qty:11,unit:work.unit,manualQty:0,amount:0,done:true,paid:false,date,comment:'Учебная корректировка',name:'Сторнирование исполнения'});
 return {db,material};
}
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());
async function open(page,reversed,width){
 await page.setViewportSize({width,height:844});
 const {db,material}=fixture(reversed);
 await page.addInitScript(({storage,db,material})=>{if(!localStorage.getItem(storage))localStorage.setItem(storage,JSON.stringify(db));localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({materialsV1:[material]}));},{storage,db,material});
 await page.goto('http://127.0.0.1:8080/');
 await page.evaluate(()=>{const s=document.querySelector('#ot-orders-status');s.value='В работе';s.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.locator('[data-orders-open="root"]').click();
 return page.locator('#ot-order-card');
}
const win=(card,n)=>card.getByRole('button',{name:new RegExp('(?:^| · )Окно '+n+' ·')});
async function actual(card){await card.getByRole('button',{name:'Фактические материалы по этапам',exact:true}).click();return card.locator('.sketch-material-fact');}
test('selected scope shows exact actual stage materials, not invented window share, same on both tabs',async({page})=>{
 const card=await open(page,false,320),before=await snapshot(page);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();
 let fact=await actual(card);await expect(fact).toContainText('Весь этап в выбранной области');await expect(fact).toContainText('Списано 4 бал. · возвращено 1 бал.');await expect(fact).toContainText('Факт 3 бал. · 300 ₽');
 await card.getByRole('button',{name:'Все окна типа',exact:true}).click();await win(card,1).click();
 fact=await actual(card);await expect(fact).toContainText('Общий расход этапа, не доля выбранного окна');await expect(fact).toContainText('Факт 3 бал. · 300 ₽');
 await card.getByRole('tab',{name:'Материалы',exact:true}).click();
 // The shared sketch is retained when changing tabs; do not toggle a visible region closed.
 if(!await card.locator('.sketch-material-fact').isVisible())await actual(card);
 await expect(card.locator('.sketch-material-fact')).toContainText('Общий расход этапа, не доля выбранного окна');
 await win(card,3).click();fact=await actual(card);await expect(fact).toContainText('Нет подтверждённых этапов');await expect(fact).not.toContainText('Пена');
 expect(await snapshot(page)).toEqual(before);expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
test('reversed work keeps journal material history and does not change opening status',async({page})=>{
 const card=await open(page,true,390),before=await snapshot(page);
 await card.getByRole('tab',{name:'Расчёт',exact:true}).click();await card.getByRole('button',{name:'Все окна типа',exact:true}).click();await win(card,1).click();
 await expect(win(card,1)).toHaveClass(/open/);const fact=await actual(card);await expect(fact).toContainText('Исполнение сторнировано');await expect(fact).toContainText('Факт 3 бал. · 300 ₽');
 expect(await snapshot(page)).toEqual(before);
});
