'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('index.html','utf8');
const start=source.indexOf('const otNavigation = (() => {');
const end=source.indexOf('const otLedgerAccounts',start);
assert.ok(start>=0&&end>start,'real inline navigation controller');
const key='otkos31RoutesV1261';
// A minimal synchronous History adapter exercises the production route
// controller, including restoration across separate page instances.
function browser(){
 const entries=[{state:null,url:'https://example.test/'}];
 let position=0,listener;
 const location={get href(){return entries[position].url;}};
 const history={
  get state(){return structuredClone(entries[position].state);},
  replaceState(state,_,url){entries[position]={state:structuredClone(state),url:String(url||location.href)};},
  pushState(state,_,url){entries.splice(position+1);entries.push({state:structuredClone(state),url:String(url||location.href)});position++;},
  back(){if(position>0){position--;listener({state:history.state});}},
  forward(){if(position+1<entries.length){position++;listener({state:history.state});}}
 };
 return {
  entries,history,location,
  load(show,hide=()=>{}){
   const context={history,location,URL,console,window:{addEventListener(name,fn){assert.equal(name,'popstate');listener=fn;}}};
   const nav=vm.runInNewContext(source.slice(start,end)+'\notNavigation',context);
   nav.register('card',{valid:({id})=>['root','child'].includes(id),hash:({id})=>'order-'+id,
    show:layer=>show(nav,layer),hide,canLeave:()=>true});
   nav.start();
   return nav;
  }
 };
}
test('child navigation records the live owner and preserves the previous root route',async()=>{
 const b=browser(),shown=[];
 const nav=b.load((n,layer)=>{
  shown.push(layer.id);
  if(layer.id==='child')n.rememberCardPane({id:'child',consoleView:'calculator',sitePage:'quote'});
 });
 nav.open('card',{id:'root'});
 nav.rememberCardPane({id:'root',consoleView:'calculation'});
 const root=b.history.state;
 nav.open('card',{id:'child',parentCard:'root',parentScroll:0});
 assert.equal(b.location.href,'https://example.test/#order-child');
 assert.deepEqual(b.entries[1].state,root); // rendering must not replace the parent entry
 assert.equal(b.history.state[key].at(-1).sitePage,'quote');
 await nav.back('card');
 assert.deepEqual(b.history.state,root);
 assert.equal(b.location.href,'https://example.test/#order-root');
 b.history.forward();
 assert.equal(b.history.state[key].at(-1).id,'child');
 assert.equal(b.location.href,'https://example.test/#order-child');
 assert.deepEqual(shown,['root','child','child']);
});
test('reloading a nested card does not store a parent pane under the child ID',()=>{
 const b=browser();
 const nav=b.load(()=>{});
 nav.open('card',{id:'root'});
 nav.rememberCardPane({id:'root',consoleView:'calculation'});
 nav.open('card',{id:'child',parentCard:'root'});
 nav.rememberCardPane({id:'child',consoleView:'calculator',sitePage:'quote'});
 const saved=b.history.state,seen=[];
 const restored=b.load((n,layer)=>{
  seen.push(layer.id);
  if(layer.id==='root')n.rememberCardPane({id:'root',consoleView:'progress'});
 });
 assert.deepEqual(seen,['root','child']);
 assert.deepEqual(b.history.state,saved);
 restored.rememberCardPane({id:'root',consoleView:'progress'});
 assert.deepEqual(b.history.state,saved);
 restored.rememberCardPane({id:'child',consoleView:'progress'});
 assert.equal(b.history.state[key].at(-1).consoleView,'progress');
 assert.equal(b.history.state[key].at(-1).sitePage,undefined);
 assert.equal(b.history.state[key].at(-1).id,'child');
});
test('each card retains only its own sketch scope across reload, Back and Forward',async()=>{
 const b=browser(),nav=b.load(()=>{});
 const root={filter:'child',selection:{projectId:'child',key:'type',instance:'phys-1'}};
 const child={filter:'',selection:{projectId:'child',key:'type',instance:'phys-2'}};
 nav.open('card',{id:'root'});nav.rememberSketch('root',root);
 const rootState=b.history.state;
 nav.open('card',{id:'child',parentCard:'root'});nav.rememberSketch('child',child);
 nav.rememberSketch('root',{filter:'root',selection:null});
 const saved=b.history.state;
 assert.deepEqual(saved[key].map(l=>l.sketch),[root,child]);
 assert.deepEqual(b.entries[1].state,rootState);
 const seen=[],restored=b.load((n,l)=>{seen.push(l.sketch);if(l.id==='root')n.rememberSketch('root',{filter:'',selection:null});});
 assert.deepEqual(seen,[root,child]);assert.deepEqual(b.history.state,saved);
 await restored.back('card');assert.deepEqual(b.history.state,rootState);
 b.history.forward();assert.deepEqual(b.history.state,saved);
});
