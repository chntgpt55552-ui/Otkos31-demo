(function(root){'use strict';
const scaled=typeof module==='undefined'?root.otScaled:require('./decimal-money.js');
function prepare({journal,materials,reporter,plan,events,event,work,brigade,rate,usage=[]}){if(!brigade||brigade.id!==event.brigadeId||work.id!==event.workId||work.orderId==null||!Number.isFinite(rate)||rate<0)throw Error('Некорректная выработка или тариф');if(brigade.archived)throw Error('Бригада в архиве. Выберите действующую бригаду');
// Stage references are unique per order, even after reversal or across
// different works. Older wage rows may not use the generated transaction ID.
if(journal.some(t=>t.kind==='salaryPlan'&&t.stageId!=null&&t.stageId!==''&&
 String(t.orderId)===String(work.orderId)&&String(t.stageId)===String(event.id)))
 throw Error('Этап уже проведён. Сверьте историю работ.');
const nextEvents=root.OtBrigadeWork.confirm({plan,events,event});const wage={id:'stage:'+event.id+':wage',kind:'salaryPlan',group:'Начисление зарплаты',article:'Монтажники',name:work.name,qty:event.qty,unit:work.unit,price:rate,amount:scaled(2,event.qty,rate)/100,done:true,paid:false,person:'Бригада: '+brigade.name,brigadeId:brigade.id,brigadeMembers:[...brigade.members],orderId:work.orderId,workId:work.id,date:event.date,stageId:event.id};if(journal.some(t=>t.id===wage.id))throw Error('Этап уже проведён');if(!root.OtOrderFinanceBreakdown && typeof module!=='undefined')require('./order-finance-breakdown.js');
const finance=root.OtOrderFinanceBreakdown;
const original=journal.find(t=>t.kind==='accrual'&&String(t.orderId)===String(work.orderId)&&String(t.id)===String(work.id))||work;
const budget=finance.stageWageBudget(journal,original);
if(budget)wage.stageWageBudgetId=budget.id;
// A new crew did not agree to the planned crew's member split.
if(finance.stageSplitConflict(original,wage))wage.brigadeSplitMode='none';
const entries=[wage];for(const [i,u] of usage.entries()){const material=materials.find(m=>m.id===u.materialId);if(!material)throw Error('Материал не найден');if(u.prepared===true){if(u.damage)throw Error('Брак готовых деталей требует отдельного проведения');const current=[...journal,...entries];entries.push(root.OtPreparedStock.consume({id:event.id+':'+i,orderId:work.orderId,material,unit:u.unit,qty:u.qty,date:event.date,brigadeId:brigade.id,workId:work.id},reporter(current,materials),current));continue;}entries.push(root.OtObjectStock.validateMovement({id:'stage:'+event.id+':material:'+i,material,unit:u.unit,qty:u.qty,date:event.date,from:u.source==='main'?{type:'main'}:u.source==='object'?{type:'object',id:work.orderId}:{type:'brigade',id:brigade.id},orderId:work.orderId,brigadeId:brigade.id,action:u.damage?'damage':'consume',reason:u.reason},[...journal,...entries],materials,reporter));}return {events:nextEvents,entries:entries.map(t=>({...t,workId:work.id,stageId:event.id})),...(budget?{budgetId:budget.id}:{})};}root.OtBrigadeStage={prepare};})(globalThis);