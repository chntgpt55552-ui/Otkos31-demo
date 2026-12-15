const test = require('node:test');
const assert = require('node:assert/strict');
const {pack} = require('../cutting-engine.js');
const {classify} = require('../cutting-remnants.js');
const {largestRectangle, fits} = require('../cutting-remnant-shape.js');
const {prepare} = require('../cutting-confirmation.js');
const {collectParts,openingLabel,openingList} = require('../cutting-map.js');

test('cut map groups identical parts across sheets and labels physical openings independently of copy numbers', () => {
 const part = {windowId:'Тип 1',partId:'left',side:'Левая',length:1420,depth:210};
 const copies = [13,2,4,14,15].map((openingNo,i)=>({...part,copy:i+1,openingNo}));
 const result = {sheets:[{parts:copies.slice(0,2)},{parts:copies.slice(2,4)}],unplaced:copies.slice(4)};
 const before = structuredClone(result);
 const {ordered} = collectParts(result);
 assert.equal(ordered.length,1);
 assert.equal(ordered[0].total,5);
 assert.equal(ordered[0].unplaced,1);
 assert.equal(openingList(ordered[0].openings),'Проёмы №2, 4, 13–15');
 assert.equal(openingLabel(copies[0]),'Проём №13');
 assert.equal(openingList([13]),openingLabel(copies[0]));
 assert.deepEqual(result,before);
});

test('a local copy number never supplies a missing or invalid physical number on archived maps', () => {
 const parts = [undefined,null,0,-1,'13',1.5].map((openingNo,i)=>({copy:i+1,openingNo}));
 const {ordered} = collectParts({sheets:[{parts}],unplaced:[]});
 assert.equal(ordered.length,1);
 assert.equal(openingList(ordered[0].openings),'');
 for (const part of parts) assert.equal(openingLabel(part),'');
});

function checkLayout(result, parts, ledger = {items:[]}) {
 assert.deepEqual(result.unplaced, []);
 const placed = result.sheets.flatMap(sheet => sheet.parts);
 assert.equal(placed.length, parts.reduce((total, part) => total + part.count, 0));
 for (const part of parts) {
  const copies = placed.filter(p => p.length === part.length && p.depth === part.depth);
  assert.equal(copies.length, part.count);
  for (const p of copies) {
   assert.deepEqual([p.w,p.h], p.rotated ? [part.depth,part.length] : [part.length,part.depth]);
  }
 }
 // The posting validator checks the boundaries, overlaps and area of every sheet.
 prepare({result,ledger,orderId:'test-order',cutId:'test-cut',costs:{white:100}});
}

test('a usable rectangle can span several cells without filling their bounding box', () => {
 const cells = [{x:0,y:0,w:240,h:60},{x:240,y:0,w:200,h:60},{x:100,y:60,w:340,h:60}];
 const best = largestRectangle(cells);
 assert.deepEqual(best, {x:100,y:0,w:340,h:120,area:40800});
 assert.ok(fits(cells, best));
 assert.equal(classify({sheets:[{material:'white',free:cells}]}).sheets[0].free[0].usable, true);
 assert.equal(largestRectangle([{x:0,y:0,w:220,h:150},{x:221,y:0,w:220,h:150}]), null);
});

test('a 43-window order fills 12 large sheets and leaves the largest useful rectangle last', () => {
 const parts = [{length:1600,depth:370,count:86},{length:1000,depth:370,count:43}];
 const result = pack(parts, {width:3000,height:2000});
 assert.equal(result.sheets.length, 12);
 checkLayout(result, parts);
 const areas = result.sheets.map(sheet => largestRectangle(sheet.free)?.area ?? 0);
 assert.equal(areas.at(-1), 1890000);
 assert.equal(areas.at(-1), Math.max(...areas));
});

test('370 and 380 mm depths meet the side-piece lower bound on 1500 mm sheets', () => {
 for (const [depth, expected] of [[370,22],[380,29]]) {
  const parts = [{length:1600,depth,count:86},{length:1000,depth,count:43}];
  const result = pack(parts, {width:3000,height:1500});
  assert.equal(result.sheets.length, expected);
  checkLayout(result, parts);
 }
});

test('an arch keeps its direction and uses an existing remnant', () => {
 const parts = [{length:1200,depth:350,count:1,geometry:'arch'},{length:1100,depth:350,count:1}];
 const remnant = {key:'stored-piece',status:'available',material:'white',width:1250,height:400};
 const result = pack(parts, {width:1000,height:1500,remnants:[remnant]});
 checkLayout(result, parts, {items:[remnant]});
 assert.equal(result.sheets.length, 2);
 assert.equal(result.sheets[0].remnantKey, remnant.key);
 assert.equal(result.sheets[0].parts[0].rotated, false);
 assert.equal(result.sheets[1].parts[0].rotated, true);
});

test('fractional dimensions do not turn adjacent cells into overlapping material', () => {
 const parts = [{length:1150.3,depth:464.5,count:7},{length:1305.3,depth:163.8,count:2},
  {length:1928,depth:186,count:1},{length:2363.1,depth:157.2,count:4}];
 checkLayout(pack(parts), parts);
});
