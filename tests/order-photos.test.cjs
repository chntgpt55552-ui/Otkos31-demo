const test=require('node:test');
const assert=require('node:assert/strict');
const photos=require('../order-photos.js');

const link={orderId:'project-root',typeId:'type-1'};
const valid={target:link,stage:'measurement',caption:'Замер учебного проёма',takenOn:'2026-12-12'};
const row={...valid,id:'photo-1',createdAt:'2026-12-12T10:00:00.000Z',modifiedAt:'2026-12-12T10:00:00.000Z',mime:'image/jpeg',bytes:100,width:20,height:30,sha256:'a'.repeat(64)};

test('photo link identifies catalog owner and stable type, not display name or array position',()=>{
 assert.equal(photos.targetKey(link),photos.targetKey({...link,label:'Переименованный тип'}));
 assert.notEqual(photos.targetKey(link),photos.targetKey({...link,orderId:'other-root'}));
 assert.notEqual(photos.targetKey(link),photos.targetKey({...link,typeId:null}));
 assert.notEqual(photos.targetKey({orderId:'a,b',typeId:'c'}),photos.targetKey({orderId:'a',typeId:'b,c'}));
 for(const target of [{},{orderId:''},{orderId:'order',typeId:2},{orderId:2,typeId:'type'}])assert.throws(()=>photos.targetKey(target));
});

test('photo metadata preserves all three independent stages and rejects invalid real dates',()=>{
 for(const stage of ['measurement','before','after'])assert.equal(photos.fields({...valid,stage}).stage,stage);
 assert.equal(photos.fields({...valid,takenOn:'2024-02-29'}).takenOn,'2024-02-29');
 for(const takenOn of ['2026-02-29','2026-04-31','2026-00-01','2026-13-01','2026-12-12T00:00:00Z',''])assert.throws(()=>photos.fields({...valid,takenOn}));
 for(const stage of ['installed','__proto__',null])assert.throws(()=>photos.fields({...valid,stage}));
 assert.throws(()=>photos.fields({...valid,caption:'x'.repeat(1001)}));
 assert.equal(photos.fields({...valid,caption:'  описание  '}).caption,'описание');
});

test('photo record refuses unsafe image sizes, unsupported content and broken integrity fields',()=>{
 assert.deepEqual(photos.metadata(row),row);
 for(const patch of [{bytes:0},{bytes:photos.LIMITS.imageBytes+1},{bytes:1.5},{mime:'image/svg+xml'},{width:0},{height:photos.LIMITS.edge+1},{sha256:'not-a-hash'},{createdAt:'bad'},{id:''}])assert.throws(()=>photos.metadata({...row,...patch}));
});

test('photo archives reject unsupported versions and verify every file before any store is needed',async()=>{
 for(const payload of [{},{format:'otkos31-backup',version:2,items:[]},{format:'otkos31-order-photos',version:2,items:[]}])await assert.rejects(photos.prepareArchive(payload));
 const archive={format:'otkos31-order-photos',version:1,items:[{...row,data:'not base64'}]};
 await assert.rejects(photos.prepareArchive(archive),/фотоархиве/);
 const bytes=new Uint8Array([255,216,255,217]);
 await assert.rejects(photos.prepareArchive({...archive,items:[{...row,bytes:4,data:btoa(String.fromCharCode(...bytes))}]}),/Контрольная сумма/);
 assert.deepEqual(await photos.prepareArchive({...archive,items:[]}),[]);
});

test('quota and unavailable-storage messages do not imply successful persistence',async()=>{
 const storage=new photos.PhotoStore({indexedDB:{open(){throw new DOMException('Denied','SecurityError');}}});
 await assert.rejects(storage.list(),e=>photos.publicError(e).includes('Браузер запретил'));
 assert.match(photos.publicError(new DOMException('Full','QuotaExceededError')),/не изменены/);
 assert.match(photos.publicError(Object.assign(new Error('limit'),{code:'QUOTA'})),/Недостаточно места/);
});
