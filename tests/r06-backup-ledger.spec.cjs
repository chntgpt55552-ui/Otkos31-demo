'use strict';
const {test,expect}=require('@playwright/test');
const fixture=require('./fixtures/calc-ui-r04.json');
const orderId='calc-ui-r04',date='2026-01-03';
const material={name:'Пена',id:'foam',unit:'бал.'};
const props={name:material.name,materialId:material.id,unit:material.unit,materialBaseUnit:material.unit,materialFactor:1,location:'Основной склад'};
function sample(){
 const database=structuredClone(fixture);
 database.schemaVersion=11;
 database.journal=[
  {...props,id:'receipt',kind:'purchase',orderId:null,procurementOrderIdV1:orderId,qty:2,price:100,amount:200,done:false,paid:false,
   stockReceived:true,stockReceivedOn:date,account:'Наличные',counterparty:'Учебный поставщик',date},
  {id:'work',orderId,kind:'accrual',name:'Монтаж',qty:10,price:1000,unit:'п/м',amount:10000,date,done:false},
  {id:'stage',kind:'salaryPlan',orderId,person:'Монтажник',workId:'work',stageId:'a',brigadeId:'crew',qty:5,price:300,amount:1500,date,done:true},
  {...props,id:'used',kind:'stockOut',orderId,workId:'work',stageId:'a',brigadeId:'crew',done:true,paid:false,qty:1,price:100,amount:100,stockCost:100,date},
  {id:'salary',kind:'salaryPlan',orderId,person:'Другой монтажник',qty:1,price:1500,amount:1500,date,done:true,paid:false}
 ];
 return {format:'otkos31-backup',version:3,wageTariffs:[],database,directories:{materialsV1:[material]},cuttingLedger:{items:[]}};
}
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function start(p){
 await p.goto('http://127.0.0.1:8080/');
 if(!await p.locator('#ot-backup-panel').isVisible())await p.locator('#ot-backup-button').click();
}
const upload=(p,copy)=>p.locator('#ot-import-file').setInputFiles({name:'training.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(copy))});

test('Restore checks ordinary wages and explicit procurement and crew links before replacement',async({page:p})=>{
 await start(p);const before=await read(p);
 let prompts=0;p.on('dialog',d=>{prompts++;return d.dismiss()});
 const check=async copy=>{
  const msg=p.locator('#ot-backup-message');await msg.evaluate(n=>n.textContent='');
  await upload(p,copy);await expect(msg).not.toBeEmpty();
  return msg.innerText();
 };
 const legacy=sample(),rows=legacy.database.journal;
 delete rows[0].procurementOrderIdV1;delete rows[3].brigadeId;delete rows[4].price;
 expect(await check(legacy)).toContain('отменено');
 expect(await check(sample())).toContain('отменено');
 const archived=sample();archived.database.projectTrash=[{order:{id:'old',name:'Архив'}}];
 archived.database.journal[0].procurementOrderIdV1='old';
 expect(await check(archived)).toContain('отменено');
 for(const patch of [
  j=>j[4].amount=-1500,j=>j[4].amount=100,j=>j[0].procurementOrderIdV1='missing',
  j=>j[3].brigadeId='other',j=>j.push({...props,id:'m',kind:'stockMove',orderId:null,
   orderMoveV1:'missing',qty:1,amount:0,toLocation:'Другой склад',done:false,paid:false,date})
 ]){
  const copy=sample();patch(copy.database.journal);
  expect.soft(await check(copy)).toContain('Импорт остановлен');
  expect(await read(p)).toEqual(before);
 }
 expect(prompts).toBe(3);
});

test('Restoring an old issue preserves its recorded amount until explicit migration',async({page:p})=>{
 await start(p);const copy=sample(),issue=copy.database.journal[3];
 delete issue.stockCost;Object.assign(issue,{amount:80,price:80});
 p.once('dialog',d=>d.accept());
 await Promise.all([p.waitForEvent('load',{timeout:6000}),upload(p,copy)]);
 expect((await read(p)).journal[3]).toEqual(issue);
 expect((await p.evaluate(()=>window.otMigrateHistoricalCosts())).recovered).toEqual(['used']);
 expect((await read(p)).journal[3]).toMatchObject({amount:100,stockCost:100});
});
