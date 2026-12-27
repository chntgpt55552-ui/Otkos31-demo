// Node 24, no dependencies. Run node gateway-check.mjs /path/to/checkout
// Only the Worker source and schema are loaded. All data stays in memory.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const uuid = () => crypto.randomUUID();
const choice = [{height:1470,width:1200,depth:220,qty:2}];
const create = (orderId='N1') => ({
  kind:'create', orderId, clientId:uuid(), expectedRevision:0,
  payload:{name:'Учебный '+orderId,scope:'Подготовить проёмы',windows:structuredClone(choice)}
});
const notice = (orderId='A',expectedRevision=0) => ({
  kind:'note', orderId, clientId:uuid(), expectedRevision, payload:{text:'Сверить замеры'}
});
const status = (status,expectedRevision=0,orderId='A') => ({
  kind:'status', orderId, clientId:uuid(), expectedRevision, payload:{status}
});
const accept = (rev,orderId) => ({...status('accepted',rev,orderId),payload:{status:'accepted',confirm:true}});
const rpc = (name,args={}) => ({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}});

async function loadWorker(root) {
  const name = 'otkos-fixture:'+uuid()+'/';
  const orders = ['A','B','C'].map((id,i)=>({
    id,name:'Учебный '+id,sub:'Изолированное испытание',scope:'Монтаж откосов',group:'Тест',
    initialStatus:i===2?'waiting':'pending',steps:['Подготовить'],risk:'',source:'',planNote:'',
    work:[{id:'m',name:'Откос',unit:'м',plan:10,verified:true,rate:123,internal:{cost:'OWNER_ONLY'}}],
    materialPlan:[],baselineMaterials:[],internal:{margin:'OWNER_ONLY'},finance:'OWNER_ONLY'
  }));
  const imports = new Map([
    ['../lib/orders.json',orders],['../lib/doc-index.json',[{id:'dB',orderId:'B',category:'test'}]],
    ['../lib/doc-assets.json',{dB:'AA=='}]
  ]);
  // Reject unexpected imports. Never resolve a real order, document or asset on disk.
  const hooks = registerHooks({
    resolve(spec,ctx,next) {
      if (spec===name+'./otkos') return {url:spec,shortCircuit:true};
      if (!ctx.parentURL?.startsWith(name)) return next(spec,ctx);
      return {url:name+spec,shortCircuit:true};
    },
    load(url,ctx,next) {
      if (!url.startsWith(name)) return next(url,ctx);
      const key=url.slice(name.length);
      let source;
      if (imports.has(key)) source='export default '+JSON.stringify(imports.get(key));
      else {
        const mod=key.replace(/\.ts$/,'');
        assert.ok(['./otkos','./crew-auth','./gateway'].includes(mod),'Unexpected module '+key);
        source=stripTypeScriptTypes(readFileSync(resolve(root,'worker',mod+'.ts'),'utf8'));
      }
      return {format:'module',source,shortCircuit:true};
    }
  });
  try { return await import(name+'./otkos'); }
  finally { hooks.deregister(); }
}

// Minimal D1 adapter. One SQLite statement is atomic. D1 batch is one transaction.
function adapter(db) {
  return {
    prepare(sql) {
      const stmt=db.prepare(sql);
      function bind(...args) {
        const execute=()=>{
          let results=[], meta;
          if (stmt.columns().length) {
            results=stmt.all(...args);
            meta=db.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get();
            if (/^\s*SELECT/i.test(sql)) meta.changes=0;
          } else {
            const info=stmt.run(...args);
            meta={changes:info.changes,last_row_id:info.lastInsertRowid};
          }
          return {success:true,results,meta};
        };
        return {
          bind,execute,
          async first(col) { const row=stmt.get(...args); return col?row?.[col]??null:row??null; },
          async all() { return execute(); },
          async run() { return execute(); }
        };
      }
      return bind();
    },
    async exec(sql) { db.exec(sql); },
    async batch(statements) {
      db.exec('BEGIN IMMEDIATE');
      try { const result=statements.map(s=>s.execute()); db.exec('COMMIT'); return result; }
      catch (err) { db.exec('ROLLBACK'); throw err; }
    }
  };
}

export async function fixture(root) {
  const {handleOtkos}=await loadWorker(root);
  const db=new DatabaseSync(':memory:');
  for(const name of readdirSync(resolve(root,'drizzle')).filter(n=>/^\d+.*\.sql$/.test(n)).sort())
    db.exec(readFileSync(resolve(root,'drizzle',name),'utf8'));
  db.exec("INSERT INTO owners VALUES(1,'owner-id','owner@example.invalid','Owner','test')");
  const bucket=new Map();
  const env={DB:adapter(db),BUCKET:{
    async put(key,body) { bucket.set(key,{body}); },
    async get(key) { return bucket.get(key); },
    async delete(key) { bucket.delete(key); }
  }};
  const headers={
    owner:{'oai-authenticated-user-id':'owner-id','oai-authenticated-user-email':'owner@example.invalid'},
    member:{'oai-authenticated-user-id':'member-id','oai-authenticated-user-email':'member@example.invalid'},
    guest:{}
  };
  async function request(who,path,body,extraHeaders={}) {
    assert.ok(Object.hasOwn(headers,who));
    const base='https://unit.invalid';
    const url=base+(path.startsWith('/')?path:'/api/otkos/'+path);
    const json=body!==undefined && !(body instanceof FormData);
    return handleOtkos(new Request(url,{
      method:body===undefined?'GET':'POST',
      headers:{...headers[who],origin:base,...(json?{'content-type':'application/json'}:{}),...extraHeaders},
      body:json?JSON.stringify(body):body
    }),env);
  }
  async function call(who,path,body,expected=200,extraHeaders) {
    const response=await request(who,path,body,extraHeaders);
    const result=await response.json();
    assert.ok([expected].flat().includes(response.status),who+' '+path+' '+response.status+' '+(result.error||''));
    return result;
  }
  const crew=await call('owner','crew',{mode:'create',name:'Учебная',orders:['A']});
  for (const phone of ['p1','p2']) {
    const response=await request('guest','crew-login',{name:phone,code:crew.code});
    assert.equal(response.status,200);
    const cookie=response.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly/i);
    assert.match(cookie,/SameSite=Strict/i);
    headers[phone]={cookie:cookie.split(';')[0]};
  }
  assert.notEqual(headers.p1.cookie,headers.p2.cookie);
  const count=(orderId='A')=>db.prepare('SELECT count(*) n FROM events WHERE order_id=?').get(orderId).n;
  const state=(who='owner')=>call(who,'state');
  const orders=()=>call('owner','v1/orders');
  const send=(who,body,expected)=>call(who,'event',body,expected);
  const action=(path,body,expected)=>call('owner','v1/operations/'+path,body,expected);
  const assign=orders=>call('owner','crew',{mode:'update',id:crew.id,active:true,name:'Тест',orders});
  return {env,db,request,call,headers,count,state,orders,send,action,assign};
}

function suite(root) {
  const run=(title,fn)=>test(title,async(t)=>{
    const f=await fixture(root);
    try { await fn(f,t); } finally { f.db.close(); }
  });

  run('Доступ только по назначению, закрытые поля, документы и отзыв сеанса',async({call,assign,state,send,count,request})=>{
    const a=await state('p1');
    assert.deepEqual(a.orders.map(o=>o.id),['A']);
    assert.equal(a.user.role,'installer');
    assert.ok(!JSON.stringify(a).includes('OWNER_ONLY'));
    assert.equal(a.docs.length,0);
    assert.equal((await request('p2','doc?id=dB')).status,404);
    assert.match((await request('p2','state')).headers.get('cache-control'),/no-store/);
    await send('p1',status('working',0,'B'),403);
    await send('p1',{...notice(),payload:{text:'x',visibility:'owner'}},403);
    await send('p2',{...notice(),kind:'review',payload:{target:'x',decision:'approved'}},403);
    await call('p2','crew',{mode:'create',name:'Недоступно',orders:['B']},403);
    await call('owner','event',notice(),403,{origin:'https://other.invalid'});
    assert.equal(count(),0); assert.equal(count('B'),0);
    await send('owner',{...notice(),payload:{text:'PRIVATE_NOTE',visibility:'owner'}});
    assert.ok(!JSON.stringify(await state('p2')).includes('PRIVATE_NOTE'));
    await call('p1','crew-logout',{});
    await send('p1',notice(),401);
    assert.equal((await state('p2')).orders.length,1);
    await assign([]);
    assert.deepEqual((await state('p2')).orders,[]);
    await send('p2',notice(),403);
    assert.equal(count(),1);
  });

  run('Частное вложение и файл чужой карточки закрыты для монтажника',async({request,state})=>{
    for(const [id,visibility] of [['A','owner'],['B','crew']]) {
      const form=new FormData();
      form.set('orderId',id); form.set('visibility',visibility); form.set('clientId',uuid());
      form.set('file',new File([new Uint8Array([255,216,255,1,2,3,4,5,6,7,8,255,217])],'fixture.jpg'));
      const upload=await request('owner','upload',form);
      assert.equal(upload.status,200);
      const file=(await upload.json()).id;
      assert.ok(file);
      assert.equal((await request('owner','file?id='+file)).status,200);
      assert.equal((await request('p1','file?id='+file)).status,404);
      assert.ok(!(await state('p2')).events.some(e=>e.id===file));
    }
  });

  run('Два устройства, тот же запрос, другой запрос с тем же ID, запоздалая запись',async({send,state,count})=>{
    assert.equal((await state('p2')).revisions.A,0);
    const cmd=status('working');
    const first=await send('p1',cmd);
    assert.equal((await send('p1',cmd)).id,first.id);
    await send('p1',{...cmd,payload:{status:'ready'}},409);
    assert.equal(count(),1);
    const revision=(await state('p2')).revisions.A;
    assert.ok(revision>0);
    await send('p2',status('ready',revision));
    await send('p1',status('working',revision),409);
    await send('p1',status('working',0),409);
    const s=await state();
    assert.equal(s.events.at(-1).payload.status,'ready');
    await send('p2',accept(s.revisions.A),403);
    await send('owner',accept(s.revisions.A),[400,409]);
    await send('owner',accept(0,'B'),[400,409]);
    assert.equal(count(),2);
    assert.equal(count('B'),0);
  });

  run('Две конкурентные смены статуса сохраняют только одно событие',async({request,count})=>{
    const rs=await Promise.all(['p1','p2'].map(w=>request(w,'event',status('working'))));
    assert.deepEqual(rs.map(r=>r.status).sort(),[200,409]);
    assert.equal(count(),1);
  });

  run('Повтор полной приёмки не создаёт второе событие или начисление',async({send,state,count,orders})=>{
    const revision=async()=> (await state()).revisions.A;
    const work=async qty=>send('p1',{...notice(),kind:'work',payload:{workId:'m',qty,detail:'Проём'}});
    const approve=async target=>send('owner',{...notice(),kind:'review',payload:{target,decision:'approved'}});
    await send('p1',status('working'));
    const w=await work(4);
    await approve(w.id);
    await send('p2',status('ready',await revision()));
    await send('owner',accept(await revision()),[400,409]);
    await send('owner',status('working',await revision()));
    const w2=await work(6);
    await send('p2',status('ready',await revision()));
    await send('owner',accept(await revision()),[400,409]);
    await approve(w2.id);
    await send('owner',status('accepted',await revision()),[400,409]);
    const cmd=accept(await revision());
    const before=count(),done=await send('owner',cmd);
    assert.equal((await send('owner',cmd)).id,done.id);
    await send('owner',accept(await revision()),[400,409]);
    assert.equal(count(),before+1);
    assert.equal((await orders()).orders.find(o=>o.id==='A').status,'accepted');
    const reviews=(await state()).events.filter(e=>e.kind==='review');
    assert.deepEqual(reviews.map(e=>e.payload.amount),[492,738]);
  });

  run('Программа и сайт читают один заказ после подтверждения, бригада после назначения',async({call,action,orders,state,assign,send,count})=>{
    const op=create();
    await call('guest','v1/orders',undefined,401);
    await call('p1','v1/orders',undefined,403);
    await call('p1','v1/operations/preview',op,403);
    const draft=await action('preview',op);
    assert.ok(draft.id);
    assert.deepEqual(draft.operation,op);
    assert.ok(Date.parse(draft.expiresAt)>Date.now());
    assert.equal((await orders()).role,'owner');
    assert.ok((await orders()).pending.some(p=>p.id===draft.id));
    assert.ok(!(await state()).orders.some(o=>o.id===op.orderId));
    const yes={id:draft.id,confirm:true};
    await call('p1','v1/operations/confirm',yes,403);
    await action('confirm',{id:draft.id},[400,409]);
    await call('owner','v1/operations/confirm',yes,403,{origin:'https://other.invalid'});
    assert.ok(!(await state()).orders.some(o=>o.id===op.orderId));
    const receipt=await action('confirm',yes);
    assert.equal(receipt.ok,true);
    assert.equal(receipt.orderId,op.orderId);
    assert.ok(receipt.revision>0);
    const n=count(op.orderId);
    const retry=await action('confirm',yes);
    assert.equal(retry.id,receipt.id);
    assert.equal(retry.revision,receipt.revision);
    assert.equal(count(op.orderId),n);
    await action(draft.id);
    await call('p1','v1/operations/'+draft.id,undefined,403);
    const snapshot=await orders();
    assert.ok(!snapshot.pending.some(p=>p.id===draft.id));
    const created=snapshot.orders.filter(o=>o.id===op.orderId);
    assert.equal(created.length,1);
    assert.equal(created[0].name,op.payload.name);
    assert.equal(created[0].status,'pending');
    assert.deepEqual(created[0].windows,choice);
    assert.equal(created[0].revision,receipt.revision);
    assert.ok((await state()).orders.some(o=>o.id===op.orderId));
    assert.ok(!(await state('p1')).orders.some(o=>o.id===op.orderId));
    await assign(['A',op.orderId]);
    assert.ok((await state('p2')).orders.some(o=>o.id===op.orderId));
    await send('p1',status('working',receipt.revision,op.orderId));
    const changed=(await orders()).orders.find(o=>o.id===op.orderId);
    assert.equal(changed.status,'working');
    assert.ok(changed.revision>receipt.revision);
    await action('preview',create(),409);
  });

  run('Запросы с недопустимыми полями и размерами не попадают в журнал',async({action,orders})=>{
    const op=create();
    const wrong=[
      {...op,kind:'payment'},
      {...op,orderId:'X/Y'},
      {...op,payload:{...op.payload,windows:[{...choice[0],height:0}]}},
      {...op,payload:{...op.payload,windows:[{...choice[0],qty:1.9}]}},
      {...op,payload:{...op.payload,windows:[{...choice[0],depth:30001}]}},
      {...op,payload:{...op.payload,windows:Array(101).fill(choice[0])}},
      {...op,payload:{...op.payload,scope:''}},
      {...notice(),payload:{text:' '.repeat(3)}},
      {...notice(),payload:{text:'x'.repeat(1201)}}
    ];
    for (const bad of wrong) await action('preview',bad,[400,413,422]);
    assert.equal((await orders()).pending.length,0);
    assert.equal((await orders()).orders.length,3);
  });

  run('Повтор предложения, конфликт тела, отклонение и конкурирующее действие',async({action,count,state,send})=>{
    const cmd=notice();
    const a=await action('preview',cmd);
    assert.equal((await action('preview',cmd)).id,a.id);
    await action('preview',{...cmd,payload:{text:'Иное действие'}},409);
    assert.equal((await action('reject',{id:a.id})).ok,true);
    await action('confirm',{id:a.id,confirm:true},[404,409,410]);
    assert.equal(count(),0);
    const b=await action('preview',notice());
    await send('p1',status('working'));
    await action('confirm',{id:b.id,confirm:true},409);
    assert.equal(count(),1);
    assert.equal((await state()).events.at(-1).payload.status,'working');
  });

  run('Одинаковые и конкурирующие подтверждения не создают двойную запись',async({action,count,request,orders})=>{
    const a=await action('preview',notice());
    const b=await action('preview',{...notice(),payload:{text:'Второй вариант'}});
    const post=p=>request('owner','v1/operations/confirm',{id:p.id,confirm:true});
    const [x,y,z]=await Promise.all([post(a),post(a),post(b)]);
    assert.equal(count(),1);
    if(z.status===200) assert.deepEqual([x.status,y.status],[409,409]);
    else {
      assert.equal(z.status,409);
      assert.deepEqual([x.status,y.status],[200,200]);
      assert.equal((await x.json()).id,(await y.json()).id);
    }
    const row=(await orders()).orders.find(o=>o.id==='A');
    assert.equal(row.events.filter(e=>e.kind==='note').length,1);
  });

  run('Статус через предпросмотр виден на обоих устройствах',async({action,state,orders})=>{
    const draft=await action('preview',status('working'));
    assert.equal((await state('p1')).events.length,0);
    const receipt=await action('confirm',{id:draft.id,confirm:true});
    for(const who of ['p1','p2']) {
      const s=await state(who);
      assert.equal(s.events.at(-1).payload.status,'working');
      assert.equal(s.revisions.A,receipt.revision);
    }
    assert.equal((await orders()).orders.find(o=>o.id==='A').status,'working');
  });

  run('Запрос просрочен к моменту подтверждения',async({action,count,orders},t)=>{
    const preview=await action('preview',notice());
    const expired=Date.parse(preview.expiresAt)+5000;
    assert.ok(expired>Date.now());
    t.mock.timers.enable({apis:['Date'],now:expired});
    await action('confirm',{id:preview.id,confirm:true},[404,409,410]);
    assert.ok(!(await orders()).pending.some(p=>p.id===preview.id));
    assert.equal(count(),0);
  });

  run('Переназначение скрывает чужие ставки и суммы. Мобильное назначение можно отозвать',async({state,send,call})=>{
    const report=await send('p1',{...notice(),kind:'work',payload:{workId:'m',qty:5,detail:'Проём'}});
    await send('owner',{...notice(),kind:'review',payload:{target:report.id,decision:'approved',note:'PRIVATE_REVIEW'}});
    const assign=orders=>call('owner','member',{name:'Учебный',email:'member@example.invalid',active:true,orders});
    await assign(['A']);
    const mine=await state('p1');
    assert.equal(mine.events.find(e=>e.kind==='review').payload.amount,615);
    const other=await state('member');
    assert.ok(!JSON.stringify(other).includes('PRIVATE_REVIEW'));
    assert.ok(other.events.filter(e=>e.kind==='work'||e.kind==='review').every(e=>e.payload.rate==null&&e.payload.amount==null));
    await assign([]);
    assert.deepEqual((await state('member')).orders,[]);
    await send('member',notice(),403);
  });

  run('Внешний ключ видит только свои подтверждённые задания и не даёт прав руководителя',async({call,env,orders,state,action,send})=>{
    const token=uuid()+uuid();
    const auth={authorization:'Bearer '+token};
    const denied=[401,403];
    const get=(expected=200,headers=auth)=>call('guest','v1/ai/orders',undefined,expected,headers);
    const post=(body,expected=200)=>call('guest','v1/ai/preview',body,expected,auth);
    await get(denied);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
    env.AI_ACCESS_SHA256=Buffer.from(hash).toString('hex');
    env.AI_ACCESS_UNTIL=new Date(Date.now()+3600000).toISOString();
    await get(denied,{});
    await get(denied,{authorization:'Bearer '+uuid()+uuid()});
    await call('guest','v1/orders',undefined,denied,auth);
    await post(notice(),[400,403,422]);
    await post(status('working'),[400,403,422]);
    const manual=await action('preview',create('OWNER_ORDER'));
    await action('confirm',{id:manual.id,confirm:true});
    const fromChat=await call('owner','/mcp',rpc('otkos_preview',create('MCP_ORDER')));
    assert.ok(!fromChat.result.isError);
    const pending=(await orders()).pending;
    assert.equal(pending.length,1);
    await action('confirm',{id:pending[0].id,confirm:true});
    assert.deepEqual(await get(),{orders:[]});
    const op=create('EXT_01');
    const draft=await post(op);
    assert.deepEqual(Object.keys(draft).sort(),['expiresAt','id']);
    assert.ok(draft.id && Date.parse(draft.expiresAt)>Date.now());
    assert.equal((await post(op)).id,draft.id);
    assert.deepEqual(await get(),{orders:[]});
    const decision={id:draft.id,confirm:true};
    await call('guest','v1/operations/confirm',decision,denied,auth);
    await call('guest','v1/operations/'+draft.id,undefined,denied,auth);
    assert.ok(!(await state()).orders.some(o=>o.id===op.orderId));
    const receipt=await action('confirm',decision);
    assert.deepEqual(await get(),{orders:[{ref:op.orderId,status:'pending',revision:receipt.revision}]});
    await send('owner',status('working',receipt.revision,op.orderId));
    const latest=(await state()).revisions[op.orderId];
    assert.ok(latest>receipt.revision);
    assert.deepEqual(await get(),{orders:[{ref:op.orderId,status:'working',revision:latest}]});
    env.AI_ACCESS_UNTIL=new Date(Date.now()-1000).toISOString();
    await get(denied);
    await post(create('EXT_02'),denied);
    assert.equal((await orders()).pending.length,0);
  });

  run('MCP предлагает создание и читает обезличенные статусы. Решение принимает владелец',async({request,call,orders,state,action})=>{
    const list=await call('owner','/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'});
    const tools=list.result.tools.map(t=>t.name);
    assert.ok(tools.includes('otkos_orders')&&tools.includes('otkos_preview'));
    assert.ok(!tools.some(name=>/confirm|approve|accept|commit/.test(name)));
    const deny=async(who,payload)=>{
      const r=await request(who,'/mcp',payload);
      if(r.status===200) {
        const json=await r.json();
        assert.ok(json.error||json.result?.isError);
      } else assert.ok([400,401,403,404].includes(r.status));
    };
    const cmd=create('AI_Synthetic_01');
    const read=async()=>{
      const reply=await call('owner','/mcp',rpc('otkos_orders'));
      assert.ok(reply.result.content.length>0);
      assert.ok(!reply.result.isError);
      const text=JSON.stringify(reply.result);
      for(const field of ['OWNER_ONLY','Учебный','Монтаж откосов',cmd.orderId,cmd.payload.scope])
        assert.ok(!text.includes(field),'MCP leaked field '+field);
      return text;
    };
    await read();
    await deny('owner',rpc('otkos_preview',notice()));
    await deny('owner',rpc('otkos_preview',status('working')));
    await deny('p1',rpc('otkos_orders'));
    await deny('guest',rpc('otkos_preview',create('AI_Synthetic_02')));
    const proposal=await call('owner','/mcp',rpc('otkos_preview',cmd));
    assert.ok(!proposal.result.isError);
    const pending=(await orders()).pending;
    assert.equal(pending.length,1);
    const yes={id:pending[0].id,confirm:true};
    await deny('owner',rpc('otkos_confirm',yes));
    assert.ok(!(await state()).orders.some(o=>o.id===cmd.orderId));
    await action('confirm',yes);
    assert.equal((await state()).orders.filter(o=>o.id===cmd.orderId).length,1);
    assert.ok(!(await state('p1')).orders.some(o=>o.id===cmd.orderId));
    await read();
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  if (!process.argv[2]) throw Error('node gateway-check.mjs /path/to/checkout');
  suite(resolve(process.argv[2]));
}
