import assert from "node:assert/strict";import {cut,validateCut} from "./cut.mjs";
const parts=Array.from({length:43},(_,i)=>[{id:i+"L",w:1420,h:380},{id:i+"R",w:1420,h:380},{id:i+"T",w:1000,h:380}]).flat();
for(const H of [1500,2000]){const s=cut(parts,3000,H);assert.equal(validateCut(parts,s,3000,H),true);console.log(H,s.length);}
assert.equal(cut([],3000,2000).length,0);
assert.throws(()=>cut([{id:"a",w:4000,h:20}],3000,2000));
assert.throws(()=>cut([{id:"a",w:2000,h:1000,rotate:false}],1500,3000));
assert.equal(cut([{id:"a",w:2000,h:1000}],1500,3000).length,1);

const fractional = [
  {id:"a",w:0.1,h:1,rotate:false},
  {id:"b",w:0.2,h:1,rotate:false}
];
assert.equal(cut(fractional,0.3,1).length,1);
assert.throws(()=>cut([{id:"arch",w:3,h:1,rotate:false}],2,4),/не помещается/);
