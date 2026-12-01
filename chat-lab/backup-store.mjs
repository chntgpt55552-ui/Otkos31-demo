import {encode,decode} from "./backup.mjs";
// Storage is injected, so this module works in browser and tests.
export function createBackupStore(storage,key="otkos31.chatlab.v1"){
 const read=()=>{const raw=storage.getItem(key);if(raw===null)return {current:null,history:[]};const x=JSON.parse(raw);if(!Array.isArray(x.history)||x.history.length>10||!(x.current===null||typeof x.current==="string"))throw Error("Invalid storage");if(x.current!==null)decode(x.current);for(const h of x.history)decode(h);return x;};
 const commit=(next)=>storage.setItem(key,JSON.stringify(next));
 return {
 load(){const x=read();return x.current===null?null:decode(x.current);},
 save(state){const next=encode(state),old=read();commit({current:next,history:old.current===null||old.current===next?old.history:[old.current,...old.history].slice(0,10)});return next;},
 preview(raw){const s=decode(raw);return {projects:s.projects.length,transactions:s.journal.length,catalog:s.catalog.length};},
 restore(raw,confirmed=false){const s=decode(raw);if(confirmed!==true)throw Error("Confirmation required");return this.save(s);},
 history(){return read().history.map((raw,index)=>({index,raw}));},
 rollback(index,confirmed=false){const h=read().history[index];if(typeof h!=="string")throw Error("Unknown backup");return this.restore(h,confirmed);}
 };
}
