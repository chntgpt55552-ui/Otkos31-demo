const test=require('node:test'),assert=require('node:assert/strict');
require('../order-planning.js');
const preview=globalThis.OtOrderPlanning.adjustmentPreview;
const lines=[{id:'w',domain:'commercial',category:'work',qty:118.2,unit:'m',amount:10668000},{id:'m',domain:'commercial',category:'material',qty:1,amount:9253400},{id:'t',domain:'commercial',category:'transport',qty:1,amount:600000},{id:'p',domain:'purchase',qty:1,amount:2147250},{id:'s',domain:'wage',qty:118.2,unit:'m',amount:3546000}];
const rule=(id,domain,kind,mode,value,scope={},base='original')=>({id,domain,kind,mode,value,scope,base,reason:'Приёмка'});
test('Prometey commercial discounts by scope',()=>{for(const [scope,total] of [[{},17237976],[{category:['work']},18814520],[{category:['material']},19040856],[{id:['t']},20425400]])assert.equal(preview(lines,[rule('a','commercial','discount','percent',16,scope)]).totals.commercial.after,total);});
test('independent supplier discount, commercial surcharge and wage bonus',()=>{const before=JSON.stringify(lines);const p=preview(lines,[rule('a','purchase','discount','percent',10),rule('b','commercial','increase','unit',100,{id:['w']}),rule('c','wage','increase','unit',50),rule('d','wage','increase','fixed',1000)]);assert.equal(p.totals.purchase.after,1932525);assert.equal(p.totals.commercial.after,21703400);assert.equal(p.totals.wage.after,4237000);assert.equal(JSON.stringify(lines),before);assert.equal(preview(lines,[]).totals.wage.after,3546000);});
test('explicit base, duplicate protection and exact fixed amount',()=>{const a=rule('a','commercial','discount','percent',10,{id:['w']});const b=rule('b','commercial','discount','percent',10,{id:['w']},'current');assert.equal(preview(lines,[a,b]).rows[0].amount,8641080);assert.throws(()=>preview(lines,[a,a]));assert.throws(()=>preview(lines,[rule('c','commercial','discount','fixed',999999)]));assert.equal(preview(lines,[rule('d','commercial','increase','fixed',.01)]).totals.commercial.after,20521401);});

test('unified wage adjustment respects work type and brigade without changing base rates',()=>{
 const source=[{id:'a',domain:'wage',workType:'slopes',brigadeId:'1',qty:102,unit:'m',amount:3060000},{id:'b',domain:'wage',workType:'sills',brigadeId:'2',qty:16.2,unit:'m',amount:486000}];
 const before=JSON.stringify(source);
 const p=preview(source,[rule('premium','wage','increase','percent',10,{workType:['slopes']}),rule('complexity','wage','increase','unit',50,{brigadeId:['2']}),rule('urgency','wage','increase','fixed',1000,{workType:['sills']})]);
 assert.equal(p.rows[0].amount,3366000);
 assert.equal(p.rows[1].amount,667000);
 assert.equal(p.totals.wage.after,4033000);
 assert.equal(JSON.stringify(source),before);
 assert.throws(()=>preview(source,[rule('premium','wage','increase','fixed',1000),rule('premium','wage','increase','fixed',1000)]));
});
