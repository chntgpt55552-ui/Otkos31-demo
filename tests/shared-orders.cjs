'use strict';
// Synthetic DOM and intercepted API. No request leaves this process.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
// Can be placed in tests/ or scripts/ beside the DEV root. No extra packages.
const root = [__dirname, path.resolve(__dirname,'..'), path.resolve(__dirname,'../..'), path.resolve(__dirname,'../dev')]
  .find(dir=>fs.existsSync(path.join(dir,'shared-orders.js')));
assert.ok(root,'shared-orders.js not found');
class Element {
  constructor(tag) { Object.assign(this,{tag,children:[],textContent:'',value:'',dataset:{},style:{}}); }
  append(child){this.children.push(child);child.owner=this;}
  replaceChildren(){this.children=[];}
  remove(){this.owner.children=this.owner.children.filter(x=>x!==this);}
  toggleAttribute(name,on){this[name]=on;}
  setAttribute(name,value){this[name]=value;}
  attachShadow(){const el=new Element('root');this.append(el);return el;}
  get lastChild(){return this.children.at(-1);}
  get childElementCount(){return this.children.length;}
  showModal(){this.open=true;}
  close(){this.open=false;this.onclose();}
  focus(){}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  querySelector(q){return this.all().find(x=>q==='[data-confirm]'?x.dataset.confirm==='':x.tag===q);}
}
const document={createElement:t=>new Element(t),documentElement:{dataset:{otTheme:'light'}},body:new Element('body')};
const calls=[], openTimers=new Set();
let role='owner',lost=false,pending=[],done,orders=[{id:'exists',name:'Объект А',scope:'Учебный',revision:1,status:'pending',events:[{kind:'note',time:new Date().toISOString(),text:'<img onerror=alert()>'}],windows:[]}];
const proposal=operation=>({id:'job-'+crypto.randomUUID(),source:'ИИ',operation,expiresAt:new Date(Date.now()+60000).toISOString()});
async function fetch(uri,opts){
 assert.ok(uri.startsWith('/api/otkos/v1/'));assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
 const p=uri.slice('/api/otkos/v1/'.length),data=opts.body&&JSON.parse(opts.body);
 calls.push({p,data});
 if(p==='orders')return Response.json({role,orders,pending});
 if(p.startsWith('operations/job-'))return Response.json(done);
 assert.equal(opts.method,'POST');
 if(p==='operations/preview'){const x=proposal(data);pending=[x,...pending];return Response.json(x);}
 const job=pending.find(x=>data.id===x.id);assert.ok(job);
 pending=pending.filter(x=>x!==job);
 if(p==='operations/confirm'){
   const {payload,kind,orderId,expectedRevision}=job.operation;assert.equal(data.confirm,true);
   if(kind==='create')orders.push({id:orderId,...payload,revision:0,events:[],status:'pending'});
   const o=orders.find(o=>o.id===orderId);assert.equal(o.revision,expectedRevision);
   if(kind==='status')o.status=payload.status;
   if(kind==='note')o.events.push({time:new Date().toISOString(),text:payload.text,kind});
   done={id:data.id,ok:true,orderId,revision:++o.revision};
   if(lost){lost=false;throw Error('response lost');}
   return Response.json(done);
 }
 if(p==='operations/reject')return Response.json({ok:true});
 throw Error('unexpected path '+p);
}
const context={window:null,document,fetch,AbortController,AbortSignal,crypto,structuredClone,location:new URL('https://otkos31org.github.io/'),
setInterval:fn=>{openTimers.add(fn);return fn;},clearInterval:fn=>openTimers.delete(fn)};
context.window=context;vm.createContext(context);
for(const name of ['measure-model.js','project-window-types.js','shared-orders.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context);
const row={id:'a',mode:'simple',geometry:'rectangle',width:1200,height:1550,depth:270,count:2,parts:context.OtMeasurementModel.simpleParts(1200,1550,270)};
const mixed=structuredClone(row);mixed.parts[1].depth=300;
const db={orders:[{id:'mixed',name:'Сложный заказ',windowTypes:[mixed]},{id:'available',name:'Макет',windowTypes:[row],phone:'no-export',finance:'no-export'}],journal:[{salary:'no-export'}]};
context.otDatabaseSnapshot=()=>structuredClone(db);
const el=(tag,name='')=>document.body.all().find(x=>x.tag===tag&&x.textContent.includes(name));
const visible=s=>document.body.all().some(x=>x.textContent.includes(s));
const check=s=>assert.ok(visible(s),s+' not found: '+document.body.all().map(x=>x.textContent).filter(Boolean).join(' / '));
const flush=()=>new Promise(r=>setImmediate(r));
const click=async text=>{const b=el('button',text);assert.ok(b,'missing '+text);assert.ok(!b.disabled);b.onclick();await flush();};
const field=text=>el('label',text).lastChild;
const poll=async()=>{for(const t of openTimers)await t();await flush();};
module.exports={document,context,flush,click,check,field,el,poll,visible};
if(require.main===module)(async()=>{
 assert.equal(calls.length,0);context.OtSharedOrders.open();await flush();check('не подключена');assert.equal(calls.length,0);await click('×');
 context.location=new URL('http://127.0.0.1/');context.OtSharedOrders.open();await flush();assert.equal(document.body.lastChild.light,true);check('Объект А');
 await click('Объект А');check('<img');assert.equal(el('img'),undefined);await click('Начать работу');check('Замер → В работе');assert.equal(orders[0].status,'pending');
 lost=true;await click('Подтвердить');check('Сохранено в общей базе');assert.ok(calls.some(({p})=>p.startsWith('operations/job-')));
 await click('Объект А');await click('Сообщить о готовности');await click('Подтвердить');check('Ждёт приёмки');
 await click('Объект А');await click('Принять весь объём');await click('Подтверждаю полную приёмку');check('Выполнено');assert.equal(orders[0].revision,4);
 await click('Новый заказ');await click('Выбрать заказ');const select=el('select');select.value='mixed';select.onchange();await click('Взять размеры');check('Ничего не перенесено');
 select.value='available';select.onchange();await click('Взять название');await click('Взять размеры');check('Проверьте размеры');
 field('Задание бригаде').value='Смонтировать откосы';const rows=field('Замеры по строкам');
 assert.equal(rows.value,'1550 × 1200 × 270 × 2');rows.value='1 × 30 × 40 × 0';await click('Предпросмотр задания');check('Проверьте строку');
 await click('Взять размеры');await click('Предпросмотр задания');check('1550 × 1200');
 assert.deepEqual(calls.at(-1).data.payload,{name:'Макет',scope:'Смонтировать откосы',windows:[{height:1550,width:1200,depth:270,qty:2}]});
 assert.equal(calls.at(-1).data.orderId,'available');assert.equal(JSON.stringify(calls).includes('no-export'),false);
 await click('Подтвердить');check('Сохранено в общей базе');await click('Макет');
 field('Сообщение бригаде').value='Только установка';await poll();assert.equal(field('Сообщение бригаде').value,'Только установка');
 await click('Предпросмотр сообщения');check('Только установка');await click('Подтвердить');check('Сохранено в общей базе');
 await click('Макет');check('Только установка');await click('Все заказы');
 pending=[proposal({kind:'note',orderId:'exists',payload:{text:'Запрос из чата'},expectedRevision:4})];
 await click('Обновить');await click('Сообщение бригаде');check('Запрос из чата');orders[0].revision++;
 await poll();check('Заказ изменился');assert.ok(el('button','Подтвердить').disabled);
 await click('Отклонить');check('отклонено');assert.equal(pending.length,0);
 role='installer';await click('Обновить');check('доступны руководителю');assert.ok(!visible('Объект А'));assert.equal(openTimers.size,0);
 role='owner';await click('Обновить');check('Объект А');assert.equal(openTimers.size,1);
 await click('×');assert.equal(openTimers.size,0);assert.equal(document.body.childElementCount,0);
 console.log('PASS client Node DOM: no GitHub request, safe synthetic create, three statuses, lost reply receipt, note, polling, stale proposal, rejection and role revocation. '+calls.length+' intercepted calls.');
})().catch(e=>{console.error(e);process.exitCode=1;});
