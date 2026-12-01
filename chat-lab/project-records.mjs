export const statuses = ["Новый замер","Замеры","В работу","Выполнено","Закрыто","Отказ"];

export function descendants(projects,id) {
 const result=new Set([id]);
 for(let size=0;size!==result.size;){
   size=result.size;
   for(const p of projects)if(result.has(p.parent))result.add(p.id);
 }
 return result;
}

export function updateProject(state,id,changes) {
 const old=state.projects.find(p=>p.id===id);
 if(!old)throw Error("Проект не найден");
 const next={...old,...changes,id};
 if(!next.name.trim()||!statuses.includes(next.status)||typeof (next.counterparty??"")!=="string")throw Error("Проверьте карточку заказа");
 const parent=state.projects.find(p=>p.id===next.parent);
 if(next.parent!==0&&(!parent||parent.archived||descendants(state.projects,id).has(parent.id)))throw Error("Проверьте родительский проект");
 return {...state,projects:state.projects.map(p=>p.id===id?next:p)};
}

export function archiveProject(state,id,archived) {
 const root=state.projects.find(p=>p.id===id);
 if(!root)throw Error("Проект не найден");
 if(!archived&&state.projects.find(p=>p.id===root.parent)?.archived)throw Error("Сначала восстановите родительский проект");
 const ids=descendants(state.projects,id);
 const projects=state.projects.map(p=>{
   if(!ids.has(p.id))return p;
   if(archived)return p.archived?p:{...p,archived:true,archivedWith:id};
   return p.id===id||p.archivedWith===id?{...p,archived:false,archivedWith:undefined}:p;
 });
 return {...state,projects,active:archived&&ids.has(state.active)?null:state.active};
}

export function copyProject(state,id) {
 const old=state.projects.find(p=>p.id===id);
 if(!old||old.archived)throw Error("Проект недоступен");
 const copyId=Math.max(0,...state.projects.map(p=>p.id))+1;
 const next={...state,active:copyId,
   projects:[...state.projects,{id:copyId,parent:old.parent,name:old.name+" — копия",counterparty:old.counterparty,status:"Новый замер"}],
   windows:{...state.windows,[copyId]:structuredClone(state.windows[id]??[["","","","1"]])}};
 for(const field of ["norms","extended","modes","fees","taxes","days","quoteVat"]){
   if(state[field]?.[id]!==undefined)next[field]={...state[field],[copyId]:structuredClone(state[field][id])};
 }
 let nextRow=Math.max(0,...state.journal.map(a=>a[0]));
 next.journal=[...state.journal,...state.journal.filter(a=>a[1]===id&&a[3]==="Доход").map(a=>[++nextRow,copyId,...a.slice(2)])];
 return next;
}
