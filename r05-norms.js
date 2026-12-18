// R05 — reference consumption rules for new measurements. No journal or order writes.
(function(root){
'use strict';
const labels={
 foam:'Пена · окон на единицу',glue:'Клей · окон на единицу',tape:'Лента · окон на единицу',
 bags:'Мешки · окон на единицу',profile:'F-профиль · длина в мм',panel:'Лист 3000 мм · ширина в мм',
 windows:'Доп. материал · на окно',metres:'Доп. материал · на п.м. откосов',area:'Доп. материал · на м² откосов',
 lamination:'Ламинация откосов · м² заготовок',sill:'Подоконник · по размерам из замера'
};
const standard=['foam','glue','tape','bags','profile','panel'];
const byName=x=>String(x??'').trim().normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const unit=x=>byName(x).replace(/[\s.\/-]/g,'');
const round=n=>Math.round(n*1e9)/1e9;
const normKey=n=>n.role==='panel'?'panel:'+n.value:n.role;
const direct=r=>r==='sill'||r==='lamination';
function check(n,m){
 if(!n||!Object.hasOwn(labels,n.role)||(!direct(n.role)&&(!Number.isFinite(n.value)||n.value<=0||n.value>1e6)))throw Error('Проверьте норму расхода материала «'+m.name+'»');
 const u=unit(m.unit);
 if(n.role==='lamination'&&u!=='м2')throw Error('Ламинация откосов рассчитывается в м²');
 if(n.role==='sill'&&!['м2','пм','м','шт'].includes(u))throw Error('Для подоконника выберите м², п.м., м или шт.');
 if(n.role==='panel'&& !['лист','шт'].includes(u))throw Error('Для листа выберите «лист» или «шт.»');
}
function rules(items){
 const keys=new Map(),extra=[];
 const api=root.otDirectoryAPI,d=api?.read?.();
 for(const m of items){
  if(d&&api.archived(d,'material',m.id))continue;
  const n=m.usageNormV1;if(!n)continue;
  check(n,m);
  if(['sill','windows','metres','area'].includes(n.role)){extra.push(m);continue;}
  const k=normKey(n);
  if(keys.has(k))throw Error('Одна норма назначена дважды: '+keys.get(k).name+' и '+m.name);
  keys.set(k,m);
  if(n.role==='lamination')extra.push(m);
 }
 return {keys,extra};
}
function editor(panel,old){
 const field=document.createElement('label'),select=document.createElement('select'),help=document.createElement('small');
 field.textContent='Норма расхода';
 select.setAttribute('aria-label','Норма расхода');
 select.add(new Option('Без автоматической нормы',''));
 for(const [role,title] of Object.entries(labels))select.add(new Option(title,role));
 select.value=old?.usageNormV1?.role??'';
 field.append(select);
 const label=document.createElement('label'),input=document.createElement('input');
 input.inputMode='decimal';input.value=old?.usageNormV1?.value??'';
 for(const item of [select,input])item.style.cssText='display:block;width:100%;box-sizing:border-box;font:inherit;min-height:44px;background:#191919;color:inherit;border:1px solid #555;border-radius:10px;padding:8px;margin:6px 0';
 const update=()=>{
  const role=select.value;
  label.hidden=!role||direct(role);
  const title=standard.includes(role)?labels[role].split(' · ')[1]:'Количество в основной единице';
  label.textContent=title;input.setAttribute('aria-label',title);label.append(input);
  help.textContent=role==='sill'?'Укажите в замере то же название материала. Прямая цена заказа.':
   role==='lamination'?'Площадь ламинированных деталей с припусками. Прямая цена заказа.':
   role?'Приоритет у индивидуальных норм заказа и ручных поправок.':'';
 };
 select.onchange=()=>{input.value=select.value===old?.usageNormV1?.role?old.usageNormV1.value??'':'';update();};
 panel.append(field,label,help);update();
 return (m,all)=>{
  const role=select.value;
  if(!role){delete m.usageNormV1;return;}
  const n={role};
  if(!direct(role)){
   const raw=input.value.trim().replace(',','.');
   n.value=/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)?Number(raw):NaN;
  }
  check(n,m);m.usageNormV1=n;
  rules(all.filter(x=>!old||x.id!==old.id).concat(m));
 };
}
function context(order,sills){
 const snapshot=root.OtR05Materials?.snapshot(order);
 if(!snapshot)return;
 const items=snapshot.items??[];
 const {keys,extra}=rules(items);
 return {order,keys,extra,snapshot,sills:sills??order.importedSillsV1??[]};
}
function terms(saved,ctx){
 if(!ctx)return saved;
 const norms={...saved?.norms};
 for(const k of ['foam','glue','tape','profile']){
  const n=ctx.keys.get(k)?.usageNormV1;
  if(n&&norms[k]==null)norms[k]=n.value;
 }
 return {...saved,norms};
}
// Start with the measurement. Walking only active rules silently loses a
// finish or decor when the directory is incomplete. An unmatched row has
// no material ID or stock price and stays editable in the normal estimate.
function directDemand(plan,ctx,added){
 const {keys,extra,sills}=ctx;
 const matches=new Map(),demand=new Map();
 for(const m of extra)if(m.usageNormV1.role==='sill'){
  const name=byName(m.name);
  if(matches.has(name))matches.set(name,null);else matches.set(name,m);
 }
 function collect(role,m,name,u,qty){
  const key=m?'catalog:'+JSON.stringify(m.id):'measured:'+role+':'+JSON.stringify(byName(name));
  const line=demand.get(key)??{costKey:key,usageRole:role,m,name,unit:u,qty:0};
  line.qty+=qty;demand.set(key,line);
 }
 for(const s of sills){
  const name=byName(s.material);
  const m=matches.has(name)?matches.get(name):matches.get('подоконник '+name);
  const label=m?.name??(name==='не выбрано'?'Подоконник · марка не указана':
   /^подоконник(?: |$)/u.test(name)?s.material:'Подоконник '+s.material);
  const u=m?.unit??'п.м.';
  const qty=s.count*(unit(u)==='шт'?1:unit(u)==='м2'?s.length*s.depth/1e6:s.length/1000);
  collect('sill',m,label,u,qty);
 }
 const area=plan.items.reduce((v,p)=>v+(p.finish==='laminated'?p.w*p.h/1e6:0),0);
 if(area>0){
  const m=keys.get('lamination');
  collect('lamination',m,m?.name??'Ламинация откосов',m?.unit??'м²',area);
 }
 const rows=[];
 for(const d of demand.values()){
  d.qty=round(d.qty);
  if(!Number.isFinite(d.qty)||d.qty<=0)throw Error('Проверьте количество материала «'+d.name+'»');
  // A separately entered material is already a manual estimate line.
  if(added.some(e=>e.category==='Материалы'&&byName(e.name)===byName(d.name)&&unit(e.unit)===unit(d.unit)))continue;
  rows.push(d);
 }
 return rows;
}
function apply(plan,ctx,shared){
 if(!ctx)return plan;
 const {keys,extra,snapshot,order}=ctx;
 const overrides=order.normCostOverridesV1?.added??[];
 const manual=m=>overrides.some(e=>byName(e.name)===byName(m.name)&&unit(e.unit)===unit(m.unit));
 const measure={windows:plan.count,area:plan.area,metres:plan.meters};
 const extras=directDemand(plan,ctx,overrides);
 const optional=extra.filter(m=>!direct(m.usageNormV1.role)&&!manual(m)).map(m=>({
  m,costKey:'catalog:'+JSON.stringify(m.id),qty:round(m.usageNormV1.value*measure[m.usageNormV1.role])
 })).filter(row=>row.qty>0);
 extras.push(...optional);
 for(const variant of plan.variants){
  if(!variant.sheets)continue;
  const costs=[],missing=[];
  function append(row,m){
   const role=m?.usageNormV1?.role;
   const a=m?{...row,name:m.name,unit:m.unit,materialId:m.id,usageRole:role}:row;
   if(role==='bags')a.qty=Math.ceil(plan.count/m.usageNormV1.value-1e-10);
   const stock=snapshot.lookup(a);
   let price=stock.price,source=stock.source;
   const special=stock.direct||direct(role);
   if(special&&source!=='order')price=null;
   if(role==='lamination'&&price==null){
    const expenses=(snapshot.journal??[]).filter(t=>t.kind==='expense'&&t.serviceId==='lamination'&&
     order.id!=null&&String(t.orderId)===String(order.id)&&!t.cancelled&&!t.reversed&&t.qty>0&&unit(t.unit)==='м2'&&
     (t.manualRate===true||t.done||t.paid||t.liabilityConfirmed||t.confirmedDebt||t.serviceExecuted));
    if(expenses.length===1&&Number.isFinite(expenses[0].price)&&expenses[0].price>=0){
     price=expenses[0].price;source='order';
    }
   }
   if(price==null&&!m&&!special&&!stock.materialId){
    costs.push({...a,priceSource:'catalog'});return;
   }
   const identity={...(stock.materialId?{materialId:stock.materialId}:{}),...(special?{direct:true}:{})};
   if(!Number.isFinite(price)||price<0){
    missing.push({...a,...identity,price:null,amount:null,priceSource:'missing'});return;
   }
   costs.push({...a,...identity,price,priceSource:source,amount:shared.lineCents(a.qty,price)});
  }
  for(const row of variant.costs){
   if(row.category!=='Материалы'){costs.push(row);continue;}
   const key=row.costKey.startsWith('panel:')?(variant.format.length===3000?'panel:'+variant.format.width:''):row.costKey.slice('material:'.length);
   append(row,keys.get(key));
  }
  for(const {m,costKey,qty,name,unit,usageRole} of extras){
   const row={costKey,qty,qtyLocked:false,category:'Материалы',sale:null};
   if(!m){
    missing.push({...row,name,unit,usageRole,direct:true,price:null,amount:null,priceSource:'missing'});
    continue;
   }
   if(costs.concat(missing).some(r=>r.materialId===m.id||byName(r.name)===byName(m.name)))continue;
   append(row,m);
  }
  variant.costs=costs;
  if(missing.length)variant.missingMaterials=missing;
  variant.panel=costs.find(r=>r.costKey.startsWith('panel:'))?.amount??null;
  variant.total=costs.reduce((sum,r)=>sum+r.amount,0);
  if(!Number.isSafeInteger(variant.total))throw Error('Сумма превышает точность расчёта');
 }
 return plan;
}
root.OtR05Norms={editor,context,terms,apply,rules};
})(globalThis);
