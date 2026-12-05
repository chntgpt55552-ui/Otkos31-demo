const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assembleTask}=require('../universal-ai-task.js');
test('UA-01 exports selected sections only and marks missing data',()=>{
 const source={measurements:[{width:1000}],finance:{total:500},phone:'private'};
 const task=assembleTask(source,['measurements','norms']);
 assert.deepEqual(task.sections,{measurements:[{width:1000}]});
 assert.deepEqual(task.missing,['norms']);
 assert.equal(task.requiresReview,true);
 task.sections.measurements[0].width=1;
 assert.equal(source.measurements[0].width,1000);
});
test('UA-01 rejects unknown sections',()=>assert.throws(()=>assembleTask({},['journal']),/Unknown/));

test('UA-01 strips nested personal data and unknown numeric fields',()=>{
 const task=assembleTask({measurements:[{width:1000,phone:123,rooms:[{height:2000,name:'private',address:'private',secret:123}]}],documents:{text:'private'},importSchema:{text:'private'}},['measurements','documents','importSchema']);
 assert.deepEqual(task.sections,{measurements:[{width:1000,rooms:[{height:2000}]}]});
 assert.deepEqual(task.missing,['documents','importSchema']);
});
