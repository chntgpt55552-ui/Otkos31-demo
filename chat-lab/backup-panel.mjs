import {createBackupStore} from "./backup-store.mjs";
export function mountBackupPanel(root,{getState,replaceState,storage=localStorage}){
 const store=createBackupStore(storage);
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
 const status=el("p");status.setAttribute("role","status");
 const file=el("input");file.type="file";file.accept=".json,application/json";
 const history=el("select");let pending=null;
 const run=fn=>()=>{try{fn();}catch(e){status.textContent="Ошибка: "+e.message;}};
 const button=(label,fn)=>{const n=el("button",label);n.type="button";n.onclick=run(fn);return n;};
 const refresh=()=>{history.replaceChildren();for(const h of store.history()){const o=el("option","Копия "+(h.index+1));o.value=String(h.index);history.append(o);}};
 const save=()=>{const raw=store.save(getState());refresh();status.textContent="База сохранена";return raw;};
 const download=()=>{const raw=save();const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));const a=el("a");a.href=url;a.download="otkos31-backup-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const apply=button("Подтвердить восстановление",()=>{if(pending===null)throw Error("Выберите файл");if(!confirm("Заменить текущую базу?"))return;store.save(getState());store.restore(pending,true);replaceState(store.load());pending=null;apply.disabled=true;refresh();status.textContent="База восстановлена";});
 apply.disabled=true;
 file.onchange=async()=>{pending=null;apply.disabled=true;try{const f=file.files[0];if(!f)return;if(f.size>20000000)throw Error("Файл слишком большой");const raw=await f.text();const p=store.preview(raw);pending=raw;apply.disabled=false;status.textContent="Проектов: "+p.projects+"; операций: "+p.transactions+"; справочник: "+p.catalog;}catch(e){status.textContent="Ошибка: "+e.message;}};
 root.replaceChildren(el("h2","Резервные копии"),button("Сохранить базу",save),button("Скачать JSON",download),file,apply,history,button("Откатить",()=>{if(history.value==="")throw Error("Нет копий");const raw=store.history()[Number(history.value)]?.raw;if(!raw)throw Error("Нет копии");if(!confirm("Восстановить выбранную копию?"))return;store.save(getState());store.restore(raw,true);replaceState(store.load());refresh();status.textContent="Копия восстановлена";}),status);
 refresh();
 return {load:()=>store.load(),save};
}
