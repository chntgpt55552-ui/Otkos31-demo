import assert from "node:assert/strict";import {previewMeasurements,importMeasurements} from "./measurement-import.mjs";
const raw=JSON.stringify({schemaVersion:1,units:"mm",windows:[{height:1420,width:1000,depth:380,count:43}]});
const s={projects:[{id:1,parent:0,name:"Test"}],journal:[],catalog:[],windows:{},extended:{},modes:{},fees:{},taxes:{},days:{},formats:{},active:1};
assert.equal(previewMeasurements(raw).count,43);assert.ok(Math.abs(previewMeasurements(raw).meters-165.12)<1e-8);assert.throws(()=>importMeasurements(s,1,raw));assert.deepEqual(importMeasurements(s,1,raw,true).windows[1],[["1420","1000","380","43"]]);assert.deepEqual(s.windows,{});assert.throws(()=>previewMeasurements(raw.replace('"mm"','"cm"')));console.log("measurement import tests passed");

const individual=JSON.stringify({schemaVersion:1,units:"mm",windows:[
  {height:1400,width:1100,leftDepth:200,rightDepth:220,topDepth:300,count:2}
]});
const measurement=previewMeasurements(individual);
assert.deepEqual(measurement.rows,[["1400","1100","200","2","220","300"]]);
assert.equal(measurement.meters,7.8);
assert.equal(measurement.area,1.836);
assert.throws(()=>previewMeasurements(individual.replace(',"topDepth":300','')),/размеры/);
