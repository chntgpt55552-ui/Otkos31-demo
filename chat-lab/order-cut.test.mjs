import assert from "node:assert/strict";import {calculateOrder} from "./order-cut.mjs";
const s={projects:[{id:1,parent:0,name:"Test"}],journal:[[1,1,"Manual","Материалы","1","шт.","100"],[2,1,"Work","Доход","1","м","1000"]],catalog:[["Сэндвич 1500×3000","лист","1548","1720","Материал"],["Сэндвич 2000×3000","лист","2200","3550","Материал"]],windows:{1:[["1420","1000","380","43"]]},extended:{1:[["Work","м","1","1000"]]},modes:{},fees:{},taxes:{},days:{},formats:{},active:1};
const a=calculateOrder(s,1,"2000");assert.equal(a.parts.length,129);assert.equal(a.window,43);assert.ok(Math.abs(a.meters-165.12)<1e-8);assert.deepEqual(a.state.journal.slice(0,2),s.journal);assert.deepEqual(a.state.extended,s.extended);assert.equal(s.journal.length,2);
const b=calculateOrder(a.state,1,"1500");assert.equal(b.state.journal.length,3);assert.equal(b.state.journal[2][4],String(b.sheets.length));assert.deepEqual(b.state.extended,s.extended);
console.log("order integration tests passed");

const paid=structuredClone(a.state);paid.cashEntries=[{id:1,project:1,kind:"payment",cents:100,date:"2026-12-01",note:"Panel",obligation:paid.automaticPanels[1]}];assert.throws(()=>calculateOrder(paid,1,"1500"),/оплаченной/);assert.equal(calculateOrder(paid,1,"2000").state.cashEntries[0].cents,100);
