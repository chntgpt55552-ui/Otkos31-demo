'use strict';
// Pure namespace adapter: never enumerate or clear the underlying storage.
function createModeStorage(storage, mode) {
 if (!['work','test'].includes(mode)) throw new Error('Unknown mode');
 const prefix=mode==='test'?'otkos31-test-v1:':'';
 const key=k=>prefix+String(k);
 return Object.freeze({
  getItem(k){return storage.getItem(key(k));},
  setItem(k,v){storage.setItem(key(k),v);},
  removeItem(k){storage.removeItem(key(k));}
 });
}
if(typeof module!=='undefined'&&module.exports)module.exports={createModeStorage};
