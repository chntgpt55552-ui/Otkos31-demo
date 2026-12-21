'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
require('../order-planning.js');require('../order-finance-breakdown.js');require('../constructor-journal.js');
const {stageMaterials}=globalThis.OtOpeningProgress;
const work={id:'w',orderId:'a',kind:'accrual',name:'Откосы',qty:3,unit:'п/м'};
const stage={id:'wage',stageId:'s',orderId:'a',workId:'w',kind:'salaryPlan',name:work.name,date:'2026-01-03',qty:2,unit:work.unit,done:true,openingScopeV1:'slopes',openingIdsV1:['a1','a2'],openingNumbersV1:[1,2],openingVolumesV1:[1,1],brigadeId:'crew'};
const issue={id:'issue',stageId:'s',orderId:'a',workId:'w',kind:'stockOut',done:true,materialId:'foam',name:'Пена',unit:'бал.',qty:4,stockCost:400,brigadeId:'crew'};
const returned={id:'return',orderId:'a',kind:'stockReturn',done:true,returnOf:'issue',materialId:'foam',unit:'бал.',qty:1,amount:-100};
const reversal={id:'reverse',orderId:'a',kind:'executionReversal',done:true,executionId:'wage',workId:'w'};
function fixture(){return {journal:[work,stage,issue,returned,{...issue,id:'pending',done:false},{...issue,id:'unlinked',stageId:undefined},{...work,orderId:'b'},{...stage,orderId:'b'},{...issue,orderId:'b',qty:100,stockCost:10000},{...returned,orderId:'b',qty:100}]};}
test('exact stage fact uses gross, explicit return and frozen net cost; shared stage not a per-window allocation',()=>{
 const db=fixture(),before=structuredClone(db);const actual=stageMaterials(db,'a',['a1']);
 assert.equal(actual.stages.length,1);assert.equal(actual.unlinked,true);
 assert.equal(actual.stages[0].shared,true);assert.equal(actual.stages[0].reversed,false);
 assert.deepEqual(actual.stages[0].lines,[{name:'Пена',unit:'бал.',issued:4,returned:1,net:3,cost:300,damage:false}]);
 assert.equal(stageMaterials(db,'a',['a1','a2']).stages[0].shared,false);
 assert.deepEqual(stageMaterials(db,'a',['a3']).stages,[]);
 assert.deepEqual(db,before);
});
test('reversal of work does not erase stock history; explicit full return yields zero material fact',()=>{
 const db=fixture();db.journal.push(reversal,{...returned,id:'return2',qty:3,amount:-300});
 const result=stageMaterials(db,'a',['a1','a2']).stages[0];assert.equal(result.reversed,true);assert.equal(result.lines[0].net,0);assert.equal(result.lines[0].cost,0);
});
test('ambiguous stage identity, inconsistent return or absent frozen cost is never invented',()=>{
 const db=fixture();db.journal.push({...stage,id:'duplicate'});
 assert.equal(stageMaterials(db,'a',['a1']).stages.length,0);assert.ok(stageMaterials(db,'a',['a1']).warnings.length);
 const other=fixture();other.journal.push({...returned,id:'wrong',stageId:'foreign'});
 assert.equal(stageMaterials(other,'a',['a1']).stages[0].lines[0].net,null);
 const unknown=fixture();unknown.journal[2]={...issue,stockCost:undefined};
 assert.equal(stageMaterials(unknown,'a',['a1']).stages[0].lines[0].net,3);assert.equal(stageMaterials(unknown,'a',['a1']).stages[0].lines[0].cost,null);
});
