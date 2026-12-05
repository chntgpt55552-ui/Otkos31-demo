const test = require('node:test');
const assert = require('node:assert/strict');
const providers = require('../ai-providers.js');

function memory() {
 const values = new Map([['orders','existing synthetic order']]);
 return {values, getItem:key => values.get(key) ?? null, setItem:(key,val) => values.set(key,val)};
}

test('opening the directory reads its own key and never initializes or changes the order database', () => {
 const storage = memory();
 assert.deepEqual(providers.read(storage), {
  providers:[{id:'chatgpt',name:'ChatGPT',url:'https://chatgpt.com/'}], selectedId:'chatgpt'
 });
 assert.equal(storage.values.size,1);
 const external = providers.add(storage,'Другой ИИ','https://ASSISTANT.example:443/chat');
 const manual = providers.add(storage,'Локальная модель');
 assert.equal(external.providers[1].url,'https://assistant.example/chat');
 assert.equal(manual.providers[2].url,'');
 assert.deepEqual(providers.read(storage),manual);
 assert.deepEqual(providers.select(storage,external.selectedId).providers,manual.providers);
 assert.equal(providers.read(storage).selectedId,external.selectedId);
 assert.equal(storage.values.get('orders'),'existing synthetic order');
 assert.deepEqual([...storage.values.keys()],['orders',providers.STORAGE_KEY]);
});

test('local HTTP interfaces and HTTPS providers accept their normal chat paths', () => {
 const addresses = [
  'http://localhost:3000/','http://[::1]:8080/','http://127.0.0.1:8080/chat',
  'http://10.1.2.3/','http://172.31.255.255/','http://192.168.10.1/',
  'http://[fd00::1234]/','http://[fe80::2]/','http://server.local/',
  'https://example.org:8443/chat'
 ];
 for (const address of addresses) {
  assert.equal(providers.add(memory(),'ИИ',address).providers[1].url,address);
 }
});

test('ambiguous and credential-bearing addresses are rejected before anything is written', () => {
 const storage = memory();
 for (const value of ['javascript:alert(1)','file:///tmp/chat','//example.org/chat','http://example.org/',
  'http://localhost.example.com/','http://172.32.0.1/','http://[2001:db8::1]/',
  'https://u:pw@example.org/','https://example.org/?key=private','https://example.org/#token',
  'https://local\\@other.example/','https://example.org/\nchat']) {
  assert.throws(() => providers.add(storage,'ИИ',value), Error, value);
 }
 assert.throws(() => providers.add(storage,'  ',''),/название/);
 assert.throws(() => providers.select(storage,'missing'),/Выберите/);
 assert.equal(storage.values.size,1);
});

test('model, locale and static chat routes are retained, auth and prompt parameters are rejected', () => {
 const base = 'https://models.example/';
 for (const suffix of ['?model=llama3','?temporary-chat=true','?locale=ru-RU&model=org/model:8b',
  '#/chat','#/chat/new','#/chat?lang=zh-Hans','#/chat?model=llama3']) {
  const storage = memory();
  providers.add(storage,'ИИ',base+suffix);
  assert.equal(providers.read(storage).providers[1].url,base+suffix);
 }
 for (const suffix of ['?model=a&access_token=secret','?model=first&model=second','?prompt=message',
  '?temporary-chat=maybe','?model=already%20prepared%20text','#/auth?token=abc',
  '#/chat?prompt=message','#/chat?lang=ru&code=123','#access_token=abc','#/chat/user-content']) {
  const storage = memory();
  assert.throws(() => providers.add(storage,'ИИ',base+suffix));
  assert.equal(storage.values.size,1);
 }
});

test('two dialogs retain previous additions, and retries select an existing name or URL', () => {
 const storage = memory();
 const a = providers.add(storage,'На сервере','https://server.example/');
 const b = providers.add(storage,'Без адреса');
 assert.equal(providers.add(storage,'без адреса').selectedId,b.selectedId);
 assert.equal(providers.add(storage,'Другой ярлык','https://server.example').selectedId,a.selectedId);
 assert.equal(providers.add(storage,'Ещё одна локальная').providers.length,4);
 assert.throws(() => providers.add(storage,'на сервере','https://different.example/'),/занято/);
 assert.equal(providers.select(storage,b.selectedId).providers.length,4);
});

test('damaged, unsafe and future settings are never navigable or silently overwritten', () => {
 for (const raw of ['{','null',JSON.stringify({version:2,custom:[],selectedId:'chatgpt'}),
  JSON.stringify({version:1,custom:[{name:'Испорчен',url:'javascript:alert(1)'}],selectedId:'custom-1'})]) {
  const storage = memory();
  storage.setItem(providers.STORAGE_KEY,raw);
  assert.equal(providers.read(storage).providers.length,1);
  assert.throws(() => providers.add(storage,'Новый'),/прочитать/);
  assert.equal(storage.getItem(providers.STORAGE_KEY),raw);
 }
 const storage = memory();
 storage.setItem = () => { throw Error('quota exceeded'); };
 assert.throws(() => providers.add(storage,'Новый'),/сохранить/);
 assert.equal(providers.read(storage).selectedId,'chatgpt');
});
