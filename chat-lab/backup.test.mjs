import assert from "node:assert/strict";
import {encode,decode} from "./backup.mjs";
const state={"projects":[{"id":1,"parent":0,"name":"Test"}],"journal":[[1,1,"Work","Доход","1","m","100"]],"catalog":[],"windows":{"1":[["","","","1"]]},"extended":{},"modes":{},"fees":{},"taxes":{},"days":{},"formats":{},"active":1};
assert.deepEqual(decode(encode(state)),state);
for(const mutate of [s=>s.projects[0].parent=1,s=>s.journal.push(s.journal[0]),s=>s.journal[0][1]=99,s=>s.journal[0][6]="NaN",s=>s.windows[1][0][3]="1.5",s=>s.fees[1]="101",s=>s.active=99]){const copy=structuredClone(state);mutate(copy);assert.throws(()=>encode(copy));}
assert.throws(()=>decode("{"));
assert.throws(()=>decode('{"schemaVersion":2}'));
console.log("backup tests passed");
