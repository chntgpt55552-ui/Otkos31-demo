import test from "node:test";
import assert from "node:assert/strict";
import {previewMeasurements,importMeasurements} from "./measurement-import.mjs";
import {previewOrder} from "./order-cut.mjs";
import {calculateCosts} from "./order-costs.mjs";
import {cuttingCurrent} from "./order-options.mjs";
import {validateCut} from "./cut.mjs";
import {finalize} from "./document-set.mjs";
import {agreeQuote} from "./quote-versions.mjs";
import {recordCompletion,customerReport} from "./customer-report.mjs";
import {addCash,cashSummary} from "./cash-panel.mjs";
import {recognize,actualProfit} from "./recognition.mjs";
import {archiveProject,copyProject,updateProject} from "./project-records.mjs";
import {createBackupStore} from "./backup-store.mjs";
import {postStock,stockReport} from "./stock.mjs";
import {createRequest,applyReceipt} from "./requests.mjs";
import {draftPrices} from "./pricing.mjs";
import {lineCents} from "./money.mjs";

const date="2026-12-01";
const fixtures=()=>({projects:[{id:1,parent:0,name:"Контроль 43",status:"Новый замер"}],
  active:1,windows:{1:[["","","","1"]]},journal:[],extended:{1:[["Монтаж откосов","п.м.","165.12","1000"]]},
  modes:{1:"Расширенное"},fees:{1:"16"},taxes:{},days:{1:"4"},formats:{},
  catalog:[["Сэндвич 1500×3000","лист","1548","1720","Материал"],["Сэндвич 2000×3000","лист","2200","3550","Материал"],
    ["Пена SOUDAL","шт.","500","540","Материал"],["Cosmofen Plus","шт.","441","550","Материал"],
    ["Малярная лента","шт.","166.5","185","Материал"],["Мешки","шт.","15.3","17","Материал"],
    ["F-профиль","шт.","102","140","Материал"],["Монтаж откосов","п.м.","300","800","Работа"]]});

test("43-window order runs through quotation, payment, recognition and backup restores",()=>{
 let s=importMeasurements(fixtures(),1,"1420×1000×380×43",true);
 const small=previewOrder(s,1,"1500"), large=calculateCosts(s,1,"2000");
 assert.equal(small.sheets.length,17);
 assert.equal(small.modes.mixed.sheets,17);
 assert.ok(small.modes.horizontal.sheets>=17);
 assert.equal(small.modes.vertical.sheets,19);
 assert.equal(large.sheets.length,12);
 assert.equal(large.parts.length,129);
 assert.equal(large.meters,165.12);
 assert.equal(large.area,62.7456);
 for(const a of [small,large])assert.equal(validateCut(a.parts,a.sheets,a.length,a.width),true);
 assert.equal(large.bars.length,65);
 assert.equal(large.state.journal.find(a=>a[2]==="Монтаж откосов")[4],"165.12");
 s=large.state;
 const draft=finalize(s,1);
 assert.equal(draft.snapshot.quote.total,165120);
 assert.equal(draft.snapshot.finance.fee,26419.20);
 assert.equal(draft.snapshot.finance.cost,92858.40);
 assert.equal(draft.snapshot.finance.profit,45842.40);
 s=agreeQuote(draft.state,1,1);
 s=recordCompletion(s,1,[100]);
 addCash(s,1,{kind:"receipt",cents:2000000,date,note:"Аванс #01"});
 assert.throws(()=>addCash(s,1,{kind:"receipt",cents:2000000,date,note:"Аванс #01"}),/уже записана/);
 const progress=customerReport(s,1,date);
 assert.equal(progress.performedDue,8000000);
 assert.equal(progress.receivable,14512000);
 assert.equal(progress.lines[0].remaining,65.12);
 s.extended[1][0][3]="2000";
 assert.equal(cashSummary(s,1).receivable,145120);
 recognize(s,1,{revenue:16512000,cost:9285840,fee:2641920,date});
 assert.equal(actualProfit(s,1).profit,45842.4);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const store=createBackupStore(storage),raw=store.save(s);
 store.save(fixtures());
 store.restore(raw,true);
 assert.deepEqual(store.load(),s);
});

test("arbitrary sheet size, individual depths, allowance and discounted material",()=>{
 const raw=JSON.stringify({schemaVersion:1,units:"mm",windows:[
   {height:1401.5,width:937.25,leftDepth:211.4,rightDepth:239.7,topDepth:217.25,count:4},
   {height:1573,width:813,depth:345.7,count:1}
 ]});
 const s=importMeasurements(fixtures(),1,raw,true);
 s.norms={1:{length:50,depth:20}};
 s.supplierDiscounts=[["Сэндвич 1500×3000","10"]];
 const format={width:1175,length:2625,material:"Сэндвич 1500×3000"};
 const calc=calculateCosts(s,1,format);
 assert.equal(calc.parts.length,15);
 assert.equal(calc.parts[0].w,1451.5);
 assert.equal(calc.parts[0].h,231.4);
 assert.equal(calc.area,previewMeasurements(raw).area);
 assert.equal(validateCut(calc.parts,calc.sheets,format.length,format.width),true);
 assert.equal(lineCents(1,calc.state.journal[0][6]),139320);
 assert.ok(cuttingCurrent(calc.state,1));
 calc.state.norms[1].depth++;
 assert.throws(()=>finalize(calc.state,1),/пересчитайте/);
});

test("stock settlement preserves the average and stops duplicate or oversized transactions",()=>{
 let s=calculateCosts(importMeasurements(fixtures(),1,"1420×1000×380×43",true),1,"2000").state;
 s=createRequest(s,1,"Контрольный поставщик",date);
 assert.throws(()=>createRequest(s,1,"Контрольный поставщик",date),/Дефицита/);
 const panel=s.requests[0].items.find(a=>a.name==="Сэндвич 2000×3000");
 const buy={kind:"purchase",name:panel.name,unit:panel.unit,quantity:12,cents:2640000,date,ref:"Счёт 1",project:null,supplier:"Контрольный поставщик",request:1};
 s=applyReceipt(postStock(s,buy),buy);
 assert.throws(()=>postStock(s,buy),/повторная/);
 const second={...buy,quantity:8,cents:1600000,request:0,ref:"Счёт 2"};
 s=postStock(s,second);
 assert.equal(stockReport(s)[0].average,2120);
 const issue={...buy,kind:"issue",quantity:12,cents:0,project:1,request:0,ref:"Требование 1"};
 s=postStock(s,issue);
 assert.equal(s.stock.at(-1).cents,2544000);
 assert.equal(stockReport(s)[0].quantity,8);
 assert.throws(()=>postStock(s,{...issue,ref:"Требование 2"}),/Недостаточно/);
 recognize(s,1,{revenue:10000000,cost:2544000,stockCost:2544000,date});
 assert.throws(()=>recognize(s,1,{revenue:10000000,cost:2544000,stockCost:2544000,date}),/складских/);
});

test("pricing, project lifecycle and historical data protection",()=>{
 let s=fixtures();
 s=updateProject(s,1,{counterparty:"Контрагент",status:"В работу"});
 s=copyProject(s,1);
 assert.equal(s.projects[1].status,"Новый замер");
 assert.equal(s.projects[1].counterparty,"Контрагент");
 assert.ok(!s.agreedQuotes);
 s=archiveProject(s,1,true);
 assert.ok(s.projects[0].archived);
 assert.ok(!archiveProject(s,1,false).projects[0].archived);
 const rows=s.extended[1];
 assert.deepEqual(draftPrices(rows,s.catalog,"list"),["800"]);
 assert.equal(lineCents(rows[0][2],draftPrices(rows,s.catalog,"manual",{amount:140000})[0]),14000000);
 const price=lineCents(rows[0][2],draftPrices(rows,s.catalog,"margin",{amount:30,cost:70000,fee:16,vat:22})[0]);
 assert.ok((price-7000000-Math.round(price*0.16)-Math.round(price*22/122))/price>=0.3);
});
