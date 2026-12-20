(function(root){
'use strict';
const defaults={
 formats:[{length:3000,width:1500,cost:1548,sale:1720,discount:0},{length:3000,width:2000,cost:2200,sale:3550,discount:0}],
 norms:{length:0,depth:0,foam:5,glue:5,tape:7,profile:3000,allowance:50},
 prices:{foam:500,glue:441,tape:166.5,bags:15.3,profile:102,labor:300,delivery:0},
 extras:0,fee:0,vat:0,days:0,
};
const consumables=[
 ['foam','Пена SOUDAL','шт.',540],['glue','Cosmofen Plus','шт.',550],
 ['tape','Малярная лента','шт.',185],['bags','Мешки','шт.',17],['profile','F-профиль','шт.',140],
];
const number=(n,label,positive=false,limit=1e9)=>{
 if(typeof n!=='number'||!Number.isFinite(n)||(positive?n<=0:n<0)||n>limit)throw Error('Проверьте поле: '+label);
 return n;
};
const sumCents=rows=>{
 const n=rows.reduce((sum,row)=>sum+row.amount,0);
 if(!Number.isSafeInteger(n))throw Error('Сумма превышает точность расчёта');
 return n;
};
const round=x=>Math.round(x*1e6)/1e6;
function terms(saved){
 const source=saved||{};
 return {...structuredClone(defaults),...source,
  norms:{...defaults.norms,...source.norms},prices:{...defaults.prices,...source.prices},
  formats:structuredClone(source.formats||defaults.formats)};
}
function windowCutPlanning(value){
 if(value==null)return null;
 const keys=['length','depth','allowance','useProfile'];
 if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!keys.includes(key)))
  throw Error('Некорректные настройки раскроя типа окна');
 const result={};
 for(const [key,label] of [['length','припуск панели по длине'],['depth','припуск панели по глубине'],['allowance','припуск F-профиля']]){
  if(Object.hasOwn(value,key))result[key]=number(value[key],label,false,3000);
 }
 if(Object.hasOwn(value,'useProfile')){
  if(typeof value.useProfile!=='boolean')throw Error('Укажите, нужен ли F-профиль');
  result.useProfile=value.useProfile;
 }
 return Object.keys(result).length?result:null;
}

function panelDimensions(part,defaults={}){
 return {
  length:round(part.length+(part.cutPlanningV1?.length??defaults.length??0)),
  depth:round(part.depth+(part.cutPlanningV1?.depth??defaults.depth??0)),
 };
}

function measurementVolume({rows,parts}){
 return {
  openings:rows.reduce((n,row)=>n+Number(row.count),0),
  metres:round(parts.reduce((n,part)=>n+part.length*part.count/1000,0)),
 };
}
function specification(rows,parts,norms){
 if(!parts.length)throw Error('Сначала добавьте оконные замеры');
 const items=[];
 let area=0;
 for(const [i,p] of parts.entries()){
  if(!Number.isSafeInteger(p.count)||p.count<1||items.length+p.count>10000)throw Error('Проверьте количество деталей');
  const w=number(p.length,'длина детали',true),h=number(p.depth,'глубина детали',true);const local=p.planningNorms||norms;
  for(const k of ['length','depth','allowance'])number(local[k],k);
  const individual=windowCutPlanning(p.cutPlanningV1);
  const panel=panelDimensions({...p,cutPlanningV1:individual},local);
  const profileLength=individual?.useProfile===false?null:round(w+(individual?.allowance??local.allowance));
  area+=w*h*p.count/1e6;
  for(let n=0;n<p.count;n++) items.push({
   id:(i+1)+'-'+(n+1),label:p.windowId+' · '+p.side+(p.segment?' · '+p.segment:''),
   finish:p.finish,rotate:!['arch','halfarch'].includes(p.geometry)&&p.fixed!==true,
   w:panel.length,h:panel.depth,profileLength,orderId:p.orderId,
   ...(p.openingNos?.[n]!=null?{opening:{openingNo:p.openingNos[n],copy:p.copyNos?.[n]??n+1,
    windowId:p.windowId,partId:p.partId,side:p.side,segment:p.segment,length:panel.length,depth:panel.depth}}:{}),
  });
 }
 const {metres,openings}=measurementVolume({rows,parts});
 return {items,meters:metres,area:round(area),count:openings};
}
function profileBars(parts,norms){
 const bars=[];
 for(const a of parts.filter(p=>p.profileLength!==null).sort((a,b)=>b.profileLength-a.profileLength)){
  if(a.profileLength>norms.profile)throw Error('Деталь '+a.label+' длиннее F-профиля. Уточните норматив или сегменты.');
  let bar=bars.find(x=>x.remaining>=a.profileLength);
  if(!bar){bar={remaining:norms.profile,parts:[]};bars.push(bar);}
  bar.parts.push({id:a.id,length:a.profileLength});bar.remaining=round(bar.remaining-a.profileLength);
 }
 return bars;
}
function compare(input,saved,shared=root.OtOrderShared){
 const config=terms(saved),{norms,prices}=config;
 for(const [key,value] of Object.entries(norms))number(value,key,['foam','glue','tape','profile'].includes(key));
 for(const [key,value] of Object.entries(prices))number(value,key);
 number(config.extras,'дополнительные затраты');number(config.fee,'комиссия',false,100);
 number(config.vat,'включённый НДС',false,100);number(config.days,'рабочие дни',false,10000);
 if(!Array.isArray(config.formats)||!config.formats.length||config.formats.length>8)throw Error('Укажите от 1 до 8 форматов листа');
 const spec=specification(input.rows,input.parts,norms);
 number(spec.count,'число окон',true,10000);
 const bars=profileBars(spec.items,norms);
 const demand=k=>Math.ceil(input.rows.reduce((n,r)=>n+Number(r.count)/number(r.planningNorms?.[k]??norms[k],k,true),0)-1e-10);
 const counts={foam:demand('foam'),glue:demand('glue'),tape:demand('tape'),bags:spec.count,profile:bars.length};
 const row=(costKey,name,unit,qty,price,category,sale=0)=>({costKey,name,unit,qty,price,category,sale,qtyLocked:false,amount:shared.lineCents(qty,price)});
 const common=consumables.filter(([key])=>key!=='profile'||counts.profile>0).map(([k,name,unit,sale])=>row('material:'+k,name,unit,counts[k],prices[k],'Материалы',sale));
 const laborGroups=new Map();
 for(const p of input.parts){
  const rate=number(p.planningLabor??prices.labor,'ставка монтажа'),key=JSON.stringify([p.orderId??null,rate]);
  const g=laborGroups.get(key)??{orderId:p.orderId,rate,meters:0,usesDefault:false,usesExplicit:false};
  if(p.planningLabor==null)g.usesDefault=true;else g.usesExplicit=true;
  g.meters+=p.length*p.count/1000;laborGroups.set(key,g);
 }
 for(const g of laborGroups.values()){
  const costKey='labor:'+JSON.stringify([g.orderId??null,g.usesDefault,g.usesExplicit?g.rate:null]);
  common.push({...row(costKey,'Монтаж','п/м',round(g.meters),g.rate,'Зарплата'),orderId:g.orderId,qtyLocked:true});
 }
 if(prices.delivery)common.push(row('expense:delivery','Доставка','услуга',1,prices.delivery,'Прочие расходы'));
 if(config.extras)common.push(row('expense:extras','Дополнительные расходы','услуга',1,config.extras,'Прочие расходы'));
 const variants=config.formats.map((f,index)=>{
  number(f.length,'длина листа',true,100000);number(f.width,'ширина листа',true,100000);
  number(f.cost,'закупочная цена');number(f.sale,'отпускная цена');number(f.discount,'скидка поставщика',false,100);
  const title=f.width+'×'+f.length;
  const format={...f,material:'Сэндвич '+title};
  const price=f.cost*(100-f.discount)/100;
  let result;
  try{result=shared.compareCuts(spec.items,f.length,f.width);}catch(e){return {index,format,title,error:e.message};}
  const cutting=root.OtCutting||(typeof require==='function'&&require('./cutting-engine.js'));
  if(cutting?.improvePlan)result=cutting.improvePlan(result,spec.items,f.length,f.width);
  const last=result.sheets.at(-1), largest=last.free.reduce((a,b)=>b.w*b.h>a.w*a.h?b:a,{w:0,h:0});
  const duplicate=config.formats.some((other,i)=>i!==index&&other.width===f.width&&other.length===f.length);
  const panelKey='panel:'+title+(duplicate?':'+JSON.stringify([index,f.cost,f.discount,f.sale]):'');
  const panel=row(panelKey,format.material,'лист',result.sheets.length,price,'Материалы',f.sale);
  const costs=[panel,...common];
  const source=new Map(spec.items.map(p=>[p.id,p]));
  const sheets=result.sheets.map(sheet=>({...sheet,width:f.length,height:f.width,parts:sheet.parts.map(p=>{const original=source.get(p.id);if(!original)throw Error('Не найдена исходная деталь');return {...p,orderId:original.orderId,label:original.label,finish:original.finish,...original.opening};})}));
  return {index,format,title,sheets,modes:result.modes,largest,panel:panel.amount,costs,total:sumCents(costs)};
 });
 return {...spec,config,variants,bars};
}

function isInternalMeterWork(row){
 const unit=String(row.unit??'').normalize('NFKC').trim().toLowerCase().replace(/[\s./-]/g,'');
 if(!['м','пм','мп','погм','мпог','погонныйметр','погонныхметров','метрпогонный','метр','метра','метры','метров'].includes(unit))return false;
 const group=costGroupId(row);
 return group==='labour'||group==='unassigned';
}

// Keep the journal's existing identity (including its serialized keys).
// This comparison is for plan rows only, not stock unit conversions.
const planKeys=(()=>{
 const key=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').trim().replace(/\s+/g,' ');
 const unit=v=>key(v).replace(/[./\s]/g,'').replace(/^(?:пм|мп|погм|метр|погонныйметр)$/,'м');
 const identity=(name,u)=>JSON.stringify([key(name),unit(u)]);
 return {key,unit,identity};
})();

// Match on the current draft. The base must retain every norm so removing
// or renaming an added row immediately restores the original price or gap.
function coveredMaterials(variant,added=[]){
 const keys=new Set(added.filter(a=>a?.category==='Материалы').map(a=>planKeys.identity(a.name,a.unit)));
 const covered=new Map();
 if(keys.size)for(const r of [...variant.costs,...(variant.missingMaterials??[])]){
  if(!/^(?:measured|catalog):/.test(r.costKey))continue;
  const id=planKeys.identity(r.name,r.unit);
  if(keys.has(id))covered.set(id,r);
 }
 return covered;
}

// Transfer the selected plan, including valid quantity overrides. A sale
// already entered in this form keeps its own price, quantity and category.
// Match occurrences so two distinct plan rows with the same label survive.
function pendingQuoteMaterials(variant,lines){
 const counts=new Map();
 for(const [name,unit] of lines){
  const key=planKeys.identity(name,unit);
  counts.set(key,(counts.get(key)??0)+1);
 }
 const rows=[];
 for(const a of variant.costs){
  if(a.category!=='Материалы'||!(a.qty>0)||a.costKey?.startsWith('added:'))continue;
  const key=planKeys.identity(a.name,a.unit);
  const present=counts.get(key)??0;
  if(present){counts.set(key,present-1);continue;}
  rows.push([a.name,a.unit,a.qty,a.sale??null]);
 }
 return rows;
}

// A consumption rule (e.g. material:foam) can be reassigned to another
// product. Its key alone does not identify a unit of purchase.
function normOverrideState(overrides,row){
 const key=row.costKey;
 if(row.category!=='Материалы'||!overrides?.changes?.[key])return '';
 const basis=overrides.materialBasisV1?.[key];
 // Older orders did not record the product. Keep their saved values intact
 // until the user can check them, without guessing from a journal amount.
 if(basis===undefined)return 'legacy';
 if(!basis||planKeys.unit(basis.unit)!==planKeys.unit(row.unit))return 'stale';
 const same=basis.materialId!=null?basis.materialId===row.materialId:planKeys.key(basis.name)===planKeys.key(row.name);
 return same?'':'stale';
}
function setNormOverride(overrides,row,field,value){
 const key=row.costKey;
 const changes=overrides.changes??={};
 // Editing only one field must not restore the other from the old product.
 const next=normOverrideState(overrides,row)==='stale'?{}:{...changes[key]};
 if(value===undefined)delete next[field];else next[field]=value;
 if(!Object.keys(next).length){
  delete changes[key];
  if(overrides.materialBasisV1){
   delete overrides.materialBasisV1[key];
   if(!Object.keys(overrides.materialBasisV1).length)delete overrides.materialBasisV1;
  }
  return;
 }
 changes[key]=next;
 if(row.category==='Материалы'){
  const basis=overrides.materialBasisV1??={};
  basis[key]={materialId:row.materialId??null,name:row.name,unit:row.unit};
 }
}
function applyMeasuredCostOverrides(variant,overrides,shared=root.OtOrderShared){
 if(overrides==null)return variant;
 const record=v=>v!=null&&typeof v==='object'&&!Array.isArray(v);
 const changes=overrides.changes??{},added=overrides.added??[];
 if(!record(overrides)||!record(changes)||!Array.isArray(added)||added.length>300||
    (overrides.materialBasisV1!=null&&!record(overrides.materialBasisV1)))throw Error('Проверьте ручные поправки к нормативной смете');
 for(const [key,change] of Object.entries(changes)){
  if(!record(change)||Object.keys(change).some(k=>!['qty','price'].includes(k)))throw Error('Недопустимая поправка к строке затрат');
  if(Object.hasOwn(change,'qty')){
   if(key.startsWith('labor:'))throw Error('Метраж работы меняется только в замерах');
   number(change.qty,'количество в смете');
  }
  if(Object.hasOwn(change,'price'))number(change.price,'цена в смете');
 }
 // A missing material or group can reappear when a measurement or format is restored.
 // Ignore its stored override until its own stable key is present again.
 const covered=coveredMaterials(variant,added);
 const keep=row=>covered.get(planKeys.identity(row.name,row.unit))!==row;
 const costs=variant.costs.filter(keep).map(row=>{
  if(!Object.hasOwn(changes,row.costKey)||normOverrideState(overrides,row)==='stale')return row;
  const {qty=row.qty,price=row.price}=changes[row.costKey];
  return {...row,qty,price,amount:shared.lineCents(qty,price),
   ...(row.priceSource&&Object.hasOwn(changes[row.costKey],'price')?{priceSource:'manual'}:{})};
 });
 const pending=[],excluded=[];
 for(const row of variant.missingMaterials??[]){
  if(!keep(row))continue;
  const change=normOverrideState(overrides,row)==='stale'?{}:changes[row.costKey]??{};
  const {qty=row.qty,price=row.price}=change;
  // Keep the correction reachable in the editor without creating demand,
  // requiring a purchase price, or inventing a zero price for the journal.
  if(qty===0){excluded.push({...row,qty,price});continue;}
  if(price==null){pending.push({...row,qty});continue;}
  const item={...row,qty,price,amount:shared.lineCents(qty,price),priceSource:'manual'};
  if(row.costKey.startsWith('panel:'))costs.unshift(item);else costs.push(item);
 }
 const ids=new Set();
 for(const entry of added){
  if(!record(entry)||typeof entry.id!=='string'||!entry.id.trim()||entry.id.length>200||ids.has(entry.id))throw Error('Проверьте идентификатор ручной позиции');
  ids.add(entry.id);
  const {name,unit,category,qty,price}=entry;
  if([name,unit].some(s=>typeof s!=='string'||!s.trim()||s.length>200))throw Error('Укажите название и единицу ручной позиции');
  if(!['Материалы','Зарплата','Прочие расходы'].includes(category))throw Error('Выберите категорию ручной позиции');
  if(isInternalMeterWork(entry))throw Error('Метраж работы меняется только в замерах. Ставку укажите в строке монтажа по замерам.');
  number(qty,'количество ручной позиции');number(price,'цена ручной позиции');
  const match=category==='Материалы'&&covered.get(planKeys.identity(name,unit));
  // Preserve the draft as typed. Only a matched directory row supplies a
  // stock ID and its native unit. A manual price never becomes a receipt.
  const link=match?.materialId!=null?{materialId:match.materialId,name:match.name,unit:match.unit,
   usageRole:match.usageRole,...(match.direct?{direct:true}:{})}:{};
  costs.push({costKey:'added:'+entry.id,qtyLocked:false,name:name.trim(),unit:unit.trim(),category,qty,price,
   amount:shared.lineCents(qty,price),...(match?{priceSource:'manual',...link}:{})});
 }
 const next={...variant,costs,panel:costs.find(r=>r.costKey?.startsWith('panel:'))?.amount??null,total:sumCents(costs)};
 if(pending.length)next.missingMaterials=pending;else delete next.missingMaterials;
 if(excluded.length)next.excludedMaterials=excluded;else delete next.excludedMaterials;
 return next;
}

// Calculate against the current measurements, including after a saved measurement changes.
// Picking a format here is a preview and never writes a selected cutting layout.
function measuredCostPlan({order,spec,terms:effectiveTerms,cuttingSettings=order.cuttingSettings,sills},shared=root.OtOrderShared){
 const saved=order.calculationV1;
 const ctx=root.OtR05Norms?.context(order,sills);
 const config=effectiveTerms??saved?.terms??order.importedTermsV1;
 // A sill-only order has no sheet layout or slope consumables. Use the
 // same demand and override path, without fabricating a panel or wages.
 if(!spec.parts.length&&ctx?.sills.length){
  const base={index:0,sillsOnly:true,title:'Подоконники',sheets:[],costs:[],total:0};
  const plan={items:[],count:0,meters:0,area:0,bars:[],variants:[base]};
  root.OtR05Norms.apply(plan,ctx,shared);
  return {plan,variant:applyMeasuredCostOverrides(base,order.normCostOverridesV1,shared)};
 }
 const plan=compare(spec,ctx?root.OtR05Norms.terms(config,ctx):config,shared);
 if(ctx)root.OtR05Norms.apply(plan,ctx,shared);
 let selected;
 if(saved!=null)selected=plan.variants[saved.chosen];
 else if(order.importedTermsV1?.format!=null)selected=plan.variants.find(v=>v.format.width===order.importedTermsV1.format);
 else {
  const allowed=plan.variants.filter(v=>v.sheets);
  selected=allowed.find(v=>v.format.length===Number(cuttingSettings?.width)&&v.format.width===Number(cuttingSettings?.height))??allowed[0];
 }
 if(!selected?.sheets)throw Error(selected?.error??'Нет допустимого формата для текущих замеров. Проверьте раскрой.');
 return {plan,variant:applyMeasuredCostOverrides(selected,order.normCostOverridesV1,shared)};
}

// Read-only view: cut costs are not stock, and sill geometry is not a purchase quantity.
function materialsOverview({variant=null,sills=[]}={}){
 const calculated=(variant?.costs??[]).filter(row=>row.category==='Материалы')
  .map(({name,qty,unit,price,amount})=>({name,qty,unit,price,amount}));
 const bySill=new Map();
 for(const {material,depth,length,count} of sills){
  const key=JSON.stringify([material,depth]);
  const group=bySill.get(key)??{material,depth,count:0,area:0};
  group.count+=count;
  group.area+=length*depth*count/1e6;
  bySill.set(key,group);
 }
 const sillGeometry=[...bySill.values()].map(row=>({...row,area:round(row.area)}));
 const check=['Перлфикс','Грунтовка','Очиститель','Подкладки','Стартовый профиль'];
 if(sillGeometry.length)check.push('Заглушки','Соединители');
 return {calculated,sillGeometry,check};
}

function materialsDraft(rows=[],shared=root.OtOrderShared){
 if(!Array.isArray(rows)||rows.length>300)throw Error('Допустимо не больше 300 ручных позиций.');
 const seen=new Set(),normalized=[],lines=[];
 const text=(value,label)=>{
  if(typeof value!=='string'||!value.trim()||value.trim().length>200)throw Error('Укажите '+label+'.');
  return value.trim().replace(/\s+/gu,' ');
 };
 const key=value=>value.toLocaleLowerCase('ru').replace(/ё/g,'е');
 let missingPrices=0;
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Некорректная позиция материала.');
  const name=text(row.name,'название материала'),unit=text(row.unit,'единицу измерения');
  const identity=JSON.stringify([key(name),key(unit).replace(/\.+$/u,'')]);
  if(seen.has(identity))throw Error('Материал с такой единицей уже есть в черновике. Измените существующую строку.');
  seen.add(identity);
  const qty=number(row.qty,'количество материала',true);
  const price=row.price===null?null:number(row.price,'закупочная цена материала');
  const amount=price===null?null:shared.lineCents(qty,price);
  if(amount===null)missingPrices++;
  const item={name,unit,qty,price};
  normalized.push(item);
  lines.push({...item,amount});
 }
 return {rows:normalized,lines,knownTotal:sumCents(lines.filter(line=>line.amount!==null)),missingPrices};
}
const customerPaymentTerms=value=>typeof value==='string'?value.replace(/\r\n?/g,'\n').trim():'';
const customerConditionFields=Object.freeze([
 ['customerPaymentTermsV1','Условия оплаты'],
 ['customerWorkTimelineV1','Сроки выполнения'],
 ['customerWarrantyTermsV1','Гарантийные условия'],
].map(Object.freeze));
function customerConditions(source){
 return Object.fromEntries(customerConditionFields.map(([key])=>[key,customerPaymentTerms(source?.[key])]).filter(([,text])=>text));
}
function customerConditionLines(q){
 const result=[], conditions=customerConditions(q);
 for(const [key,label] of customerConditionFields){
  if(conditions[key])result.push(label+':',conditions[key]);
  const rows=(q.customerConditionsByProjectV1??[]).filter(s=>s.conditions[key]);
  if(rows.length)result.push(label+' по подпроектам:',...rows.map(s=>s.name+' — '+s.conditions[key]));
 }
 return result;
}
// A saved quote is a snapshot. Reconcile only its own sales lines, never
// a newer draft, today's prices or the current versions of its children.
function verifyQuoteTotal(offer,shared=root.OtOrderShared){
 const fail=()=>{throw Error('Сумма КП не совпадает с позициями');};
 const money=value=>{
  if(!Number.isFinite(value)||value<0)fail();
  const cents=shared.lineCents(1,value);
  if(cents/100!==value)fail();
  return cents;
 };
 const check=q=>{
  const net=money(q?.total);
  if(q.rows===undefined)return net; // Summary-only historical snapshot.
  if(!Array.isArray(q.rows)||!q.rows.length)fail();
  const gross=sumCents(q.rows.map(row=>{
   if(!Array.isArray(row)||!Number.isFinite(row[2])||row[2]<=0||!Number.isFinite(row[3])||row[3]<0)fail();
   return {amount:shared.lineCents(row[2],row[3])};
  }));
  if(gross-money(q.discount??0)!==net)fail();
  return net;
 };
 const total=check(offer);
 if(offer.sources?.length){
  if(!Array.isArray(offer.sources)||sumCents(offer.sources.map(s=>({amount:check(s?.quote)})))!==total)fail();
 }
}
function validateBackupQuotes(orders,shared=root.OtOrderShared){
 for(const order of orders)for(const key of ['quoteVersionsV1','jointQuoteVersionsV1']){
  const versions=order[key]??[];
  if(!Array.isArray(versions))throw Error('Проверьте версии КП');
  for(const offer of versions)verifyQuoteTotal(offer,shared);
 }
}
// A structured advance lives in the final, generated line of the terms.
// Never parse free-form instructions as money or rewrite an older version.
const quotePayment=(()=>{
 const suffix=/(?:^|\r?\n)Предоплата по КП — (\d{1,14}(?:,\d{1,12})?) (%|₽)\.$/u;
 const decimal=(n,places)=>{
  const digits=String(n).padStart(places+1,'0');
  return (digits.slice(0,-places)+','+digits.slice(-places)).replace(/0+$/,'').replace(/,$/,'');
 };
 function amount(text,unit){
  const raw=text.trim().replace('.',',');
  if(!raw)return null;
  const [whole,fraction='']=raw.split(',');
  const places=unit==='%'?12:2;
  if(!/^\d{1,14}(?:,\d*)?$/.test(raw)||fraction.length>places)
   throw Error(unit==='%'?'Введите предоплату от 0 до 100%.':'Укажите предоплату в рублях с точностью до копейки.');
  const value=BigInt(whole+fraction.padEnd(places,'0'));
  if(unit==='%'&&value>100000000000000n)throw Error('Предоплата не может превышать 100%.');
  if(value>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Проверьте размер предоплаты.');
  return {value,label:decimal(value,places)};
 }
 function paid(part,unit,cents){
  if(!part)return null;
  // Half a kopeck always rounds up, e.g. 4.1% of 10 005 ₽ = 410.21 ₽.
  return unit==='₽'?Number(part.value):Number((BigInt(cents)*part.value+50000000000000n)/100000000000000n);
 }
 function validate(offer){
  const match=customerPaymentTerms(offer?.customerPaymentTermsV1).match(suffix);
  if(!match)return;
  const part=amount(match[1],match[2]);
  if(match[2]==='₽'&&part.value>BigInt(Math.round(offer.total*100)))
   throw Error('Предоплата больше суммы КП.');
 }
 return {suffix,decimal,amount,paid,validate};
})();
function quote(rows,options,shared=root.OtOrderShared){
 const {project,version,mode,vat}=options;
 number(vat,'НДС в КП',false,100);
 if(!['simple','extended'].includes(mode)||!Array.isArray(rows)||!rows.length||rows.length>300)throw Error('Добавьте позиции КП');
 const copy=rows.map(([name,unit,qty,price])=>{
  if(typeof name!=='string'||!name.trim()||typeof unit!=='string'||!unit.trim())throw Error('Заполните название и единицу КП');
  number(qty,'количество КП',true);number(price,'цена КП');
  return [name.trim(),unit.trim(),qty,price];
 });
 const total=sumCents(copy.map(a=>({amount:shared.lineCents(a[2],a[3])})))/100;
 const offer={rows:copy,project,version,mode,vat,total,...customerConditions(options)};
 quotePayment.validate(offer);
 return offer;
}
// Decimal inputs and commercial factors must round-trip without exponent notation.
// Only line amounts are rounded to kopecks by the existing calculation engine.
const inputDecimal=new Intl.NumberFormat('ru-RU',{useGrouping:false,maximumSignificantDigits:17});
const displayDecimal=new Intl.NumberFormat('ru-RU',{maximumSignificantDigits:17});
function quoteDecimal(n,grouped=false){
 return Number.isFinite(n)?(grouped?displayDecimal:inputDecimal).format(n):'—';
}
function customerQuoteText(q,shared=root.OtOrderShared){
 verifyQuoteTotal(q,shared);
 quotePayment.validate(q);
 const decimal=quoteDecimal;
 const amount=n=>n.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
 const lines=['Коммерческое предложение',q.project+' · версия '+q.version,
  ...q.rows.map(([name,unit,qty,price])=>name+' · '+decimal(qty)+' '+unit+' × '+decimal(price)+' ₽ = '+amount(shared.lineCents(qty,price)/100)+' ₽')];
 if(q.discount)lines.push('Скидка: '+amount(q.discount)+' ₽');
 lines.push('Итого: '+amount(q.total)+' ₽');
 if(q.vat)lines.push('Включая НДС '+q.vat+'%');
 const paid=q.pricingVolumeV1;
 const {openings,metres}=paid??q.measurementVolume??{};
 const hasOpenings=Number.isSafeInteger(openings)&&openings>0;
 const hasMetres=Number.isFinite(metres)&&metres>0;
 if(paid){
  if(hasOpenings)lines.push('Окон в КП: '+openings);
  if(hasMetres)lines.push('Оплачиваемый объём: '+amount(metres)+' п.м.');
 }else if(hasOpenings&&hasMetres)lines.push('Окон: '+openings+' · Объём: '+amount(metres)+' п.м.');
 if(hasMetres&&(paid||hasOpenings))lines.push('Цена за п.м.: '+amount(q.total/metres)+' ₽');
 if(hasOpenings&&(paid||hasMetres))lines.push('Средняя цена за окно: '+amount(q.total/openings)+' ₽');
 lines.push(...customerConditionLines(q));
 return lines.join('\n');
}
// Use the decimal rate before multiplying. 1 000 500 cents at 4.1% is
// exactly 41 020.5 cents, even though floating point puts it just below.
function commissionCents(cents,rate){
 number(rate,'комиссия',false,100);
 const [digits,power='0']=String(rate).split('e');
 const scale=2+(digits.split('.')[1]?.length||0)-Number(power);
 const divisor=10n**BigInt(scale);
 return Number((BigInt(cents)*BigInt(digits.replace('.',''))+divisor/2n)/divisor);
}
function finance(revenue,cost,config,shared=root.OtOrderShared){
 const net=shared.lineCents(1,revenue),fee=commissionCents(net,config.fee),vat=Math.round(net*config.vat/(100+config.vat));
 if(cost===null)return {revenue,cost:null,fee:fee/100,vat:vat/100,profit:null,margin:null,perDay:null};
 const profit=(net-cost-fee-vat)/100;
 return {revenue,cost:cost/100,fee:fee/100,vat:vat/100,profit,margin:net?profit/net*10000:null,perDay:config.days?profit/config.days:null};
}
// A simple customer view aggregates only the explicitly assigned sales rows.
function customerQuoteForms(offer,assignments,shared=root.OtOrderShared){
 if(offer.mode!=='extended')throw Error('Для двух форм нужен расширенный коммерческий черновик');
 const extended=quote(offer.rows,offer,shared);
 if(offer.discount!=null){
  verifyQuoteTotal(offer,shared);
  quotePayment.validate(offer);
 }else if(extended.total!==offer.total)throw Error('Итог коммерческих строк расходится с ценой КП');
 if(!Array.isArray(assignments)||assignments.length!==extended.rows.length)throw Error('Укажите представление каждой продажной строки');
 const bundles={slopes:{name:'Откосы под ключ',amount:0,metres:null},sills:{name:'Подоконники под ключ',amount:0,metres:null}};
 const parts=[],meters={slopes:null,sills:null},packageAmounts={slopes:0,sills:0};
 let separateCents=0;
 for(const [i,row] of extended.rows.entries()){
  const [name,unit,qty,price]=row, tag=assignments[i];
  if(!tag||tag.name!==name||tag.unit!==unit)throw Error('Выберите представление строки «'+name+'»');
  const amount=shared.lineCents(qty,price);
  if(tag.role==='separate'){
   parts.push(row);separateCents+=amount;continue;
  }
  const [type,basis]=String(tag.role).split(':');
  if(!Object.hasOwn(bundles,type)||![type,type+':metres'].includes(tag.role))throw Error('Проверьте вид работ строки «'+name+'»');
  const bundle=bundles[type];
  // Keep the order of the first occurrence of each complex in the source.
  if(!bundle.used){bundle.used=true;parts.push(bundle);}
  bundle.amount+=amount;
  if(basis==='metres'){
   if(bundle.metres!==null)throw Error('Выберите одну строку оплачиваемого метража для «'+bundle.name+'»');
   if(!['м','пм','мп','погм','погонныйметр'].includes(unit.toLowerCase().replace(/[\s\/.]/g,'')))throw Error('Для оплачиваемого метража нужна единица п.м.: '+name);
   bundle.metres=qty;
  }
 }
 for(const [type,bundle] of Object.entries(bundles)){
  if(bundle.used&&bundle.metres===null)throw Error('Укажите строку оплачиваемого метража для «'+bundle.name+'»');
  meters[type]=bundle.metres;packageAmounts[type]=bundle.amount/100;
 }
 const rows=parts.map(part=>{
  if(Array.isArray(part))return part;
  const exact=part.amount/100/part.metres;
  let price=exact;
  for(let digits=2;digits<=12;digits++){
   const rounded=Number(exact.toFixed(digits));
   if(shared.lineCents(part.metres,rounded)===part.amount){price=rounded;break;}
  }
  if(shared.lineCents(part.metres,price)!==part.amount)throw Error('Не удалось сохранить сумму комплекса до копейки');
  return [part.name,'п.м.',part.metres,price];
 });
 const simple=quote(rows,{...offer,mode:'simple'},shared);
 if(simple.total!==extended.total)throw Error('Округление изменяет итог простого КП');
 // Grouping must conserve gross cents before carrying over the one
 // fixed discount on the saved offer. It is not a per-line discount.
 if(offer.discount){
  for(const form of [simple,extended]){
   form.discount=offer.discount;
   form.total=offer.total;
  }
 }
 if(offer.pricingVolumeV1){
  simple.pricingVolumeV1=structuredClone(offer.pricingVolumeV1);
  extended.pricingVolumeV1=structuredClone(offer.pricingVolumeV1);
 }
 return {simple,extended,meters,packageAmounts,separateTotal:separateCents/100};
}

// Retain the commercial scope when the only editable starting point is a frozen quote.
function commissionRates(rows,total){
 if(!Array.isArray(rows)||rows.length!==2||!rows.every(r=>typeof r?.name==='string'&&
    r.name.trim()&&Number.isFinite(r.rate)&&r.rate>=0&&r.rate<=100))return null;
 return Math.abs(rows[0].rate+rows[1].rate-total)<1e-8?rows.map(({name,rate})=>({name,rate})):null;
}
function quoteDraftFromVersion(offer,{copyBeforeDiscount=false}={}){
 // Legacy discounts belong to the entire saved version. An ordinary
 // editable draft has only line prices and cannot represent that discount.
 if(!offer?.rows?.length||!['simple','extended'].includes(offer.mode))return null;
 if(offer.discount&&!copyBeforeDiscount)return null;
 if(offer.total!==undefined){
  try{verifyQuoteTotal(offer);}catch{return null;}
 }
 const draft={simple:[],extended:[],mode:offer.mode,[offer.mode]:structuredClone(offer.rows),
  fee:offer.fee,vat:offer.vat,...customerConditions(offer)};
 if(commissionRates(offer.commissionRowsV1,offer.fee))draft.commissionRowsV1=structuredClone(offer.commissionRowsV1);
 if(offer.customerFormV1)draft.customerFormV1=structuredClone(offer.customerFormV1);
 if(offer.categoriesV1)draft.categories={[offer.mode]:structuredClone(offer.categoriesV1)};
 if(offer.pricingVolumeV1)draft.pricingVolumeV1={[offer.mode]:structuredClone(offer.pricingVolumeV1)};
 return draft;
}

function draftQuote(order,shared=root.OtOrderShared){
 const draft=order.quoteDraftsV1;
 if(!draft?.[draft.mode]?.length)return null;
 const offer=quote(draft[draft.mode],{
  project:order.name,version:'черновик',mode:draft.mode,vat:draft.vat,...customerConditions(draft),
 },shared);
 offer.fee=draft.fee??terms(order.calculationV1?.terms??order.importedTermsV1).fee;
 const rates=commissionRates(draft.commissionRowsV1,offer.fee);
 if(rates)offer.commissionRowsV1=rates;
 offer.pricingVolumeV1=quotePricingVolume(offer,draft.pricingVolumeV1?.[draft.mode],draft.customerFormV1,shared);
 return offer;
}

function orderQuote(order,shared=root.OtOrderShared){
 const offer=order.quoteVersionsV1?.at(-1)??draftQuote(order,shared);
 if(!offer)return null;
 const fee=offer.fee??order.importedTermsV1?.fee??order.calculationV1?.terms?.fee;
 return {...offer,fee};
}

function savedQuoteFinance(order,offer,cost,shared=root.OtOrderShared){
 verifyQuoteTotal(offer,shared);
 const config=terms(order.importedTermsV1??order.calculationV1?.terms);
 config.fee=offer.fee??config.fee;
 config.vat=offer.vat;
 number(config.fee,'комиссия',false,100);
 number(config.vat,'НДС',false,100);
 return finance(offer.total,cost,config,shared);
}

function importedOrderFinance(order,shared=root.OtOrderShared,spec,sills){
 if(!Array.isArray(order.importedCostsV1)||!order.importedCostsV1.length)return null;
 const offer=orderQuote(order,shared);
 if(!offer)return null;
 const {total:cost}=productionCostSource({order,spec,sills},shared);
 return savedQuoteFinance(order,offer,cost,shared);
}

function quotePricingVolume(offer,basis,assignments,shared=root.OtOrderShared){
 const openings=Number.isSafeInteger(basis?.openings)&&basis.openings>0?basis.openings:null;
 let metres=Number.isFinite(basis?.metres)&&basis.metres>0?basis.metres:null;
 if(metres===null){
  const row=offer.rows.length===1?offer.rows[0]:null;
  if(row&&['м','пм','мп','погм','погонныйметр'].includes(row[1].toLowerCase().replace(/[\s\/.]/g,'')))metres=row[2];
 }
 if(metres===null&&offer.mode==='extended'&&assignments){
  try{
   const forms=customerQuoteForms(offer,assignments,shared);
   const amounts=Object.values(forms.meters).filter(n=>n>0);
   if(forms.separateTotal===0&&amounts.length===1)metres=amounts[0];
  }catch{/* An incomplete grouping cannot establish a paid volume. */}
 }
 return {metres,openings};
}

function proposedQuotePrice(cost,config,{mode,value},shared=root.OtOrderShared){
 if(cost!==null&&(!Number.isSafeInteger(cost)||cost<0))throw Error('Проверьте плановую себестоимость');
 const fee=number(config.fee,'комиссия',false,100);
 const vat=number(config.vat,'НДС',false,100);
 if(mode==='manual')return shared.lineCents(1,number(value,'договорная цена'))/100;
 if(mode!=='margin')throw Error('Выберите способ расчёта цены');
 const margin=number(value,'целевая маржинальность',false,100);
 if(cost===null)throw Error('Для подбора по маржинальности укажите плановую себестоимость.');
 if(cost===0)throw Error('При нулевой себестоимости целевая маржинальность не определяет цену. Введите договорную цену.');
 const fraction=1-(margin+fee)/100-vat/(100+vat);
 if(fraction<=0)throw Error('Маржинальность и удержания должны в сумме быть меньше 100%');
 const price=Math.round(cost/fraction)/100;
 return number(price,'цена по целевой маржинальности');
}

function quotePricePreview(cost,config,scenario,shared=root.OtOrderShared){
 const revenue=proposedQuotePrice(cost,config,scenario,shared);
 return finance(revenue,cost,config,shared);
}

// A saved goal follows cost. A fixed price stays fixed. Neither rewrites sales rows.
function savedPriceResult(order,cost,shared=root.OtOrderShared){
 const book=order.pricingScenarioV1,mode=book?.activeMode;
 if(!['simple','extended'].includes(mode)||!book[mode])return null;
 const {method,value,fee,vat}=book[mode];
 const config={...terms(order.calculationV1?.terms??order.importedTermsV1),fee,vat};
 const after=quotePricePreview(cost,config,{mode:method,value},shared);
 return {after,mode,method,value};
}

function savedPricingPreview(order,cost,shared=root.OtOrderShared){
 const result=savedPriceResult(order,cost,shared);
 if(!result)return null;
 const {after,mode}=result;
 // Match the pricing editor. An explicitly empty draft must stay empty.
 const last=order.quoteVersionsV1?.at(-1);
 const draft=order.quoteDraftsV1??(last?.mode===mode?quoteDraftFromVersion(last):null);
 const frozen=!order.quoteDraftsV1&&last?.mode===mode&&last.discount&&last.rows?.length?last:null;
 const basis=draft?.pricingVolumeV1?.[mode]??frozen?.pricingVolumeV1;
 const {vat,metres=basis?.metres,openings=basis?.openings}=order.pricingScenarioV1[mode];
 let offer=frozen??{mode,rows:[]};
 if(draft?.[mode]?.length){
  try{offer=quote(draft[mode],{mode,vat},shared);}catch{/* Incomplete sales rows cannot supply a paid volume. */}
 }
 return {after,volume:quotePricingVolume(offer,{metres,openings},draft?.customerFormV1??frozen?.customerFormV1,shared),mode};
}

// The constructor supplies the same single internal cost source as the order card.
// A generic catalogue name can flag a possible overlap, but never proves equivalence.
function previewMaterialIdentity(row){
 const text=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru').replace(/ё/g,'е');
 const name=text(row.name).replace(/(\d)\s*[xх×]\s*(?=\d)/gu,'$1×'),unit=text(row.unit).replace(/\.+$/u,'');
 const families=[/^(?:монтажная пена|пена монтажная|пена)(?= |$)/u,/^(?:cosmofen|космофен)(?= |$)/u,/^сэндвич(?:[- ]панель)?(?= |$)/u];
 const family=families.findIndex(pattern=>pattern.test(name));
 const generic=family>=0&&name.match(families[family])[0]===name;
 return {name,unit,family,generic};
}

function materialOverlap(item,other){
 if(item.name===other.name)return item.unit===other.unit?'duplicate':'review';
 return item.family>=0&&item.family===other.family&&(item.generic||other.generic)?'review':null;
}

function fixedMaterialPricing(order,baseCost,nextCost,shared){
 let priceSource=null,price=null,before=null,after=null,priceError=null;
 try{
  const book=order.pricingScenarioV1;
  if(book?.activeMode!=null){
   priceSource='saved';
   const saved=savedPricingPreview(order,baseCost,shared);
   if(!saved)throw Error('Проверьте сохранённый расчёт цены.');
   before=saved.after;
   price=before.revenue;
   const {fee,vat}=book[saved.mode];
   after=finance(price,nextCost,{...terms(order.calculationV1?.terms??order.importedTermsV1),fee,vat},shared);
  }else if(!order.quoteVersionsV1?.length&&order.commercialOffer){
   // A historical offer retains its discounted customer total, but has no fee/VAT basis.
   priceSource='legacy';
   price=root.OtEstimatePricing.verifyOffer(order.commercialOffer).total/100;
  }else{
   priceSource=order.quoteVersionsV1?.length?'approved':order.quoteDraftsV1?'draft':null;
   const offer=orderQuote(order,shared);
   if(offer){
    const checked=quote(offer.rows,offer,shared);
    if(checked.total!==offer.total)throw Error('Итог КП расходится с продажными строками.');
    price=offer.total;
    before=savedQuoteFinance(order,offer,baseCost,shared);
    after=savedQuoteFinance(order,offer,nextCost,shared);
   }else priceSource=null;
  }
 }catch(error){priceError=error.message;}
 return {priceSource,price,before,after,priceError};
}

function manualMaterialsPreview({order,source,selected=[]},shared=root.OtOrderShared){
 if(source?.incomplete)throw Error('Укажите недостающие цены материалов');
 const draft=materialsDraft(order.materialsDraftV1,shared);
 const {groups,total:baseCost}=calculationCostGroups(source);
 const planned=[];
 for(const group of groups){
  if(group.id!=='materials'&&group.id!=='unassigned')continue;
  for(const row of group.rows){
   if(row.qty>0)planned.push({...previewMaterialIdentity(row),uncategorized:group.id==='unassigned'});
  }
 }
 const requested=new Set(selected);
 const identities=draft.lines.map(previewMaterialIdentity);
 const lines=draft.lines.map((line,index)=>{
  let status=line.price===null?'unpriced':'available';
  for(const row of planned){
   const match=materialOverlap(identities[index],row);
   if(!match)continue;
   if(match==='duplicate'&&!row.uncategorized){status='duplicate';break;}
   status='review';
  }
  return {...line,index,status,selected:requested.has(index)&&(status==='available'||status==='unpriced')};
 });
 // A selected manual line also prevents counting a second ambiguous spelling or unit.
 const candidates=lines.filter(line=>line.selected);
 for(const line of lines){
  if(line.status==='duplicate'||line.status==='review')continue;
  if(candidates.some(other=>other.index!==line.index&&materialOverlap(identities[line.index],identities[other.index]))){
   line.status='review';line.selected=false;
  }
 }
 const included=lines.filter(line=>line.selected),missingPrices=included.filter(line=>line.price===null).length;
 const knownAdded=sumCents(included.filter(line=>line.amount!==null));
 const added=missingPrices?null:knownAdded;
 const nextCost=baseCost===null||added===null?null:sumCents([{amount:baseCost},{amount:added}]);
 const costSource=baseCost===null?null:Array.isArray(order.importedCostsV1)?'imported':'measured';
 return {lines,selectedCount:included.length,missingPrices,knownAdded,added,baseCost,nextCost,costSource,
  ...fixedMaterialPricing(order,baseCost,nextCost,shared)};
}

function quoteAtPrice(rows,offer,price,shared=root.OtOrderShared){
 const checked=quote(rows,offer,shared);
 const total=shared.lineCents(1,price);
 const source=rows.map(([name,unit,quantity,rate])=>({name,unit,quantity,weight:shared.lineCents(quantity,rate)}));
 if(checked.total===0&&source.length===1)source[0].weight=1;
 const allocation=root.OtEstimatePricing.commercialOffer(total,0,source);
 const result=quote(allocation.lines.map(({name,unit,quantity,amount})=>[name,unit,quantity,amount/100/quantity]),offer,shared);
 if(shared.lineCents(1,result.total)!==total)throw Error('Цена единицы не сохраняет итог до копейки');
 return result;
}

const productionCentres=['slopes','sills'];
const productionCosts=['materials','labour','transport','extras'];
const productionKeys=[...productionCosts,'revenue','fee','vat'];

// A legacy imported quantity is a historical value until its owner chooses the measured work it represents.
function importedCanSetMaterial(row){
 if(!Array.isArray(row))return false;
 const item={name:row[0],unit:row[1]};
 return costGroupId(item)==='unassigned';
}
function taggedImportedMaterial(row,materialRows){
 return Array.isArray(materialRows)&&materialRows.some(t=>t?.name===row[0]&&t?.unit===row[1]);
}
function importedMetreWork(row,materialRows){
 return Array.isArray(row)&&isInternalMeterWork({name:row[0],unit:row[1]})&&
  !(taggedImportedMaterial(row,materialRows)&&importedCanSetMaterial(row));
}
function checkImportedMaterialRows(rows,tags){
 if(tags===undefined)return;
 if(!Array.isArray(rows)||!Array.isArray(tags)||tags.length>rows.length)throw Error('Проверьте назначение материалов импортной сметы');
 const assigned=new Set();
 for(const tag of tags){
  const matches=rows.filter(r=>r[0]===tag?.name&&r[1]===tag?.unit);
  if(matches.length!==1||!importedCanSetMaterial(matches[0])||assigned.has(matches[0]))throw Error('Уточните назначение материала «'+(tag?.name??'')+'»');
  assigned.add(matches[0]);
 }
}
function costMeasurementGroups(order,spec,sills=order.importedSillsV1??[]){
 const groups=new Map(), typesByPart=new Map();
 for(const row of spec?.rows??[]){
  if(row.id==null)continue;
  for(const [i,part] of (row.parts??[]).entries()){
   const id=String(part.id??row.id+':'+i);
   typesByPart.set(id,typesByPart.has(id)?null:row);
  }
 }
 function add(key,label,qty,member){
  const id=JSON.stringify(key),group=groups.get(id)??{id,label,qty:0,members:[]};
  group.qty+=qty;group.members.push(member);groups.set(id,group);
 }
 for(const [i,p] of (spec?.parts??[]).entries()){
  const qty=number(p.length,'длина откоса',true)*number(p.count,'количество деталей',true)/1000;
  const owner=String(p.orderId??order.id??''),rate=p.planningLabor??null;
  const scope=p.orderName||((p.orderId!=null&&owner!==String(order.id))?owner:'');
  const caption='Откосы'+(scope?' · '+scope:'');
  const member='slope-'+i;
  add(['slopes',owner,rate],caption+(rate===null?' · основная ставка':' · ставка '+rate+' ₽/п.м.'),qty,member);
  const row=typesByPart.get(String(p.partId));
  if(row)add(['type',owner,String(row.id)],caption+' · '+(row.name||'Тип '+row.id),qty,member);
 }
 for(const [i,s] of (sills??[]).entries()){
  const owner=String(s.orderId??order.id??'');
  const scope=s.orderName||((s.orderId!=null&&owner!==String(order.id))?owner:'');
  const qty=number(s.length,'длина подоконника',true)*number(s.count,'количество подоконников',true)/1000;
  add(['sills',owner],'Подоконники'+(scope?' · '+scope:''),qty,'sill-'+i);
 }
 return [...groups.values()].map(g=>({...g,qty:round(g.qty)}));
}
function linkedImportedCosts(order,spec,sills){
 const rows=order.importedCostsV1,links=order.importedCostLinksV1;
 checkImportedMaterialRows(rows,order.importedMaterialRowsV1);
 if(links===undefined||Array.isArray(links)&&!links.length)return rows;
 if(!Array.isArray(rows)||!Array.isArray(links)||links.length>rows.length)throw Error('Проверьте привязки импортной сметы к замерам');
 const groups=new Map(costMeasurementGroups(order,spec,sills).map(g=>[g.id,g]));
 const projected=rows.slice(),assignedRows=new Set(),usedParts=new Set();
 for(const link of links){
  const indices=rows.flatMap((r,i)=>r[0]===link?.name&&r[1]===link?.unit?[i]:[]);
  if(indices.length!==1||!importedMetreWork(rows[indices[0]],order.importedMaterialRowsV1))throw Error('Уточните привязку строки к замерам: '+(link?.name??''));
  const i=indices[0],g=groups.get(link.source);
  if(!g)throw Error('Группа замеров недоступна для строки «'+link.name+'». Выберите актуальные замеры.');
  if(assignedRows.has(i)||g.members.some(member=>usedParts.has(member)))throw Error('Один и тот же метраж назначен несколько раз');
  assignedRows.add(i);for(const member of g.members)usedParts.add(member);
  projected[i]=[...rows[i]];projected[i][2]=g.qty;
 }
 return projected;
}

function productionCostSource({order,plan,spec,sills},shared=root.OtOrderShared){
 if(plan){
  const rows=plan.costs.map((row,i)=>{
   const {name,unit,qty,price,amount,orderId}=row;
   const category=row.category==='Материалы'?'materials':row.category==='Зарплата'?'labour':
    row.category==='Прочие расходы'?(name==='Доставка'?'transport':'extras'):undefined;
   if(shared.lineCents(qty,price)!==amount)throw Error('Смета не совпадает с позициями затрат: '+name);
   const details={};
   if(row.priceSource)for(const k of ['priceSource','costKey','materialId','direct','usageRole'])if(row[k]!=null)details[k]=row[k];
   return {id:i,name,unit,qty,price,amount,category,orderId,centre:category==='transport'||category==='extras'?'common':undefined,...details};
  });
  for(const row of plan.individual||[])rows.push({...row,id:rows.length,category:'extras'});
  return {rows,total:plan.total,...(plan.missingMaterials?.length?
   {incomplete:true,missingMaterials:plan.missingMaterials.map(r=>({...r}))}:{})};
 }
 if(!Array.isArray(order?.importedCostsV1))throw Error('Сохраните смету или импортируйте себестоимость');
 const rows=linkedImportedCosts(order,spec,sills).map(([name,unit,qty,price],id)=>{
  number(qty,'закупочное количество');number(price,'закупочная цена');
  return {id,name,unit,qty,price,amount:shared.lineCents(qty,price),orderId:order.id,
   ...(taggedImportedMaterial([name,unit],order.importedMaterialRowsV1)?{category:'materials'}:{})};
 });
 return {rows,total:sumCents(rows)};
}

function costGroupId(row){
 if(row.category==='labour'||row.category==='Зарплата')return 'labour';
 if(row.category==='materials'||row.category==='Материалы')return 'materials';
 if(row.category==='transport'||row.category==='extras'||row.category==='Прочие расходы')return 'extras';
 if(row.category!=null&&row.category!=='')return 'unassigned';
 const name=String(row.name??'').normalize('NFKC').trim().toLowerCase().replace(/ё/g,'е');
 const end='(?=$|[\\s,.:;(/\\-])';
 const matches=[
  ['labour','зарплата|оплата труда|монтаж|демонтаж|монтажные работы|зарплата монтажников'],
  ['materials','материалы|расходники|сэндвич(?:[- ]панель|[- ]панели)?|пен[аы]|монтажная пена|cosmofen|космофен|малярная лента|лента|f[-– ]?профиль|ф[-– ]?профиль|перлфикс|грунт|грунтовка|очиститель|мешки|подкладк[аи]|подоконник(?:и)?|соединител[ьи]|заглушк[аи]|стартовый профиль|жидкий пластик|герметик|саморезы|плинтус'],
  ['extras','транспорт|доставка|аренда|логистика|вывоз|парковка|прочие расходы|дополнительные расходы|доп\\. расходы'],
 ];
 return matches.find(([,p])=>new RegExp('^(?:'+p+')'+end,'u').test(name))?.[0]??'unassigned';
}

// An imported row with an unclear name remains visible and ungrouped.
function calculationCostGroups(source){
 const groups=[
  {id:'labour',label:'Зарплата',rows:[],total:null},
  {id:'materials',label:'Материалы и сэндвич',rows:[],total:null},
  {id:'extras',label:'Прочие расходы',rows:[],total:null},
  {id:'unassigned',label:'Без категории',rows:[],total:null},
 ];
 const by=Object.fromEntries(groups.map(g=>[g.id,g]));

 if(!source?.rows?.length)return {total:null,groups};
 for(const row of source.rows)by[costGroupId(row)].rows.push({...row});
 for(const g of groups)g.total=g.rows.length?sumCents(g.rows):null;
 if(sumCents(groups.map(g=>({amount:g.total??0})))!==source.total)throw Error('Итог групп не совпадает со сметой');
 return {total:source.total,groups};
}

// Each offer and cost line enters the plan once. Amounts and allocations are in kopecks.
function productionFinance({offers,costs,expectedRevenue,expectedCost,metres={},allocation='none',weights={}},shared=root.OtOrderShared){
 const buckets=Object.fromEntries([...productionCentres,'unassigned'].map(
  centre=>[centre,Object.fromEntries(productionKeys.map(key=>[key,0]))],
 ));
 const add=(centre,key,amount)=>{buckets[centre][key]=sumCents([{amount:buckets[centre][key]},{amount}]);};
 const commercialRows={slopes:[],sills:[],unassigned:[]};
 const centreFor=centre=>{
  if(centre==null||centre==='')return 'unassigned';
  if(!productionCentres.includes(centre))throw Error('Неизвестный вид работ');
  return centre;
 };
 const ids=new Set();
 const unique=(id)=>{
  if((typeof id!=='string'&&typeof id!=='number')||!String(id).trim()||ids.has(String(id)))throw Error('Повтор или отсутствие идентификатора позиции');
  ids.add(String(id));
 };
 if(!offers.length)throw Error('Добавьте коммерческое предложение');
 for(const {id,offer,centres} of offers){
  unique(id);
  const q=quote(offer.rows,offer,shared);
  if(q.total!==offer.total)throw Error('Итог КП отличается от суммы его позиций');
  number(offer.fee,'комиссия',false,100);
  if(centres.length!==q.rows.length)throw Error('Укажите виды работ для строк КП');
  const revenue=Object.fromEntries(Object.keys(buckets).map(key=>[key,0]));
  for(const [i,row] of q.rows.entries()){
   const centre=centreFor(centres[i]),amount=shared.lineCents(row[2],row[3]);
   revenue[centre]+=amount;
   add(centre,'revenue',amount);
   commercialRows[centre].push(row);
  }
  const f=finance(q.total,0,{fee:offer.fee,vat:q.vat},shared);
  const bases=Object.entries(revenue).map(([id,revenue])=>({id,revenue}));
  for(const key of ['fee','vat']){
   for(const share of allocateOverhead(shared.lineCents(1,f[key]),bases,'revenue'))add(share.id,key,share.amount);
  }
 }

 const common=[];
 let unclassified=0;
 ids.clear();
 for(const {id,name,amount,category,centre} of costs){
  unique(id);
  if(!Number.isSafeInteger(amount)||amount<0)throw Error('Некорректная сумма затрат: '+name);
  if(!category){unclassified=sumCents([{amount:unclassified},{amount}]);continue;}
  if(!productionCosts.includes(category))throw Error('Неизвестный вид затрат: '+name);
  if(centre==='common'){common.push({name,amount,key:category,category:'Прочие расходы'});continue;}
  add(centreFor(centre),category,amount);
 }
 for(const id of productionCentres)if(metres[id]!=null)number(metres[id],'погонные метры');
 if(!['none','meters','revenue','equal','manual'].includes(allocation))throw Error('Неизвестный метод распределения');
 if(allocation==='none'){
  for(const {key,amount} of common)add('unassigned',key,amount);
 }else if(common.some(c=>c.amount)){
  const bases=productionCentres.map(id=>({id,meters:metres[id],revenue:buckets[id].revenue,weight:weights[id]}));
  // Keep the existing largest-remainder policy for every common line separately.
  for(const row of common){
   for(const share of allocateOverheads([row],bases,allocation))add(share.id,row.key,share.total);
  }
 }
 const combined=Object.fromEntries(productionKeys.map(key=>[key,sumCents(
  Object.values(buckets).map(row=>({amount:row[key]})),
 )]));
 const metrics=({materials,labour,transport,extras,revenue,fee,vat},other=0)=>{
  const cost=sumCents([materials,labour,transport,extras,other].map(amount=>({amount})));
  const fullCost=sumCents([{amount:cost},{amount:fee}]);
  const profitBeforeTax=revenue-fullCost,profit=profitBeforeTax-vat;
  return {materials,labour,transport,extras,unclassifiedCost:other,revenue,fee,vat,cost,fullCost,
   profitBeforeTax,profit,margin:revenue?profit/revenue*100:null};
 };
 const total=metrics(combined,unclassified);
 if(total.revenue!==expectedRevenue||total.cost!==expectedCost)throw Error('Итоги не совпадают с КП или сметой');
 const unassigned=metrics(buckets.unassigned,unclassified);
 const splitComplete=unassigned.revenue===0&&unassigned.cost===0;
 const result={total,unassigned,splitComplete,commercialRows};
 for(const key of productionCentres)result[key]=metrics(buckets[key]);
 const projection={complete:true,classified:{},detail:{}};
 for(const key of [...productionCentres,'total']){
  const row=result[key];
  projection.classified[key]={revenue:row.revenue,cost:row.fullCost,profit:row.profit};
  projection.detail[key]={commission:row.fee};
 }
 const perMetre=root.OtOrderFinanceBreakdown.perMetre(projection,metres);
 result.perMetre=splitComplete?perMetre:{total:perMetre.total,slopes:null,sills:null};
 return result;
}
// Reject unsupported geometry or accounting fields rather than silently losing real-order data.
function validateSills(rawSills){
 if(!Array.isArray(rawSills)||rawSills.length>300)throw Error('Проверьте подоконники');
 const positive=(v,label)=>{if((typeof v!=='number'&&typeof v!=='string')||!String(v).trim())throw Error('Проверьте '+label);return number(Number(v),label,true);};
 return rawSills.map(a=>{
  if(!Array.isArray(a)||a.length!==5||typeof a[0]!=='string'||!a[0].trim()||typeof a[1]!=='string'||!a[1].trim()||a[0].length>200||a[1].length>200)throw Error('Некорректный подоконник');
  const length=positive(a[2],'длина подоконника'),depth=positive(a[3],'глубина подоконника'),count=positive(a[4],'количество подоконников');
  if(!Number.isInteger(count)||count>1000)throw Error('Некорректное количество подоконников');
  return {label:a[0].trim(),material:a[1].trim(),length,depth,count};
 });
}
function validateNormalizedSills(rows){
 if(!Array.isArray(rows)||rows.length>300)throw Error('Проверьте подоконники');
 const keys=['label','material','length','depth','count'];
 return validateSills(rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k))||keys.slice(2).some(k=>typeof row[k]!=='number'))throw Error('Некорректный нормализованный подоконник');
  return keys.map(k=>row[k]);
 }));
}
function validatePaidWorks(raw = []) {
  if (!Array.isArray(raw) || raw.length > 300) throw Error('Проверьте оплаченные работы');
  const seen = new Set();
  return raw.map(w => {
    const keys = ['id','name','quantity','unit','amount'];
    if (!w || typeof w !== 'object' || Array.isArray(w) || Object.keys(w).length !== keys.length || keys.some(k => !Object.hasOwn(w,k))) throw Error('Некорректная оплаченная работа');
    const str = k => { if(typeof w[k] !== 'string' || !w[k].trim() || w[k].length > 200) throw Error('Проверьте '+k); return w[k].trim(); };
    const id = str('id'), name = str('name'), unit = str('unit');
    if(seen.has(id)) throw Error('Повтор оплаченной работы');
    const {quantity,amount} = w;
    if(typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1e9) throw Error('Некорректный объём');
    if(typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1e9 || Math.abs(amount*100-Math.round(amount*100)) > 1e-5) throw Error('Некорректная сумма');
    seen.add(id);
    return {id,name,quantity,unit,amount};
  });
}
function previewChatOrders(raw){
 const source=typeof raw==='string'?JSON.parse(raw):raw;
 const allowed=(obj,keys,label)=>{
  if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Некорректный '+label);
  const extra=Object.keys(obj).filter(k=>!keys.includes(k));
  if(extra.length)throw Error('Неподдерживаемые поля '+label+': '+extra.join(', ')+'. Импорт остановлен без изменений.');
 };
 allowed(source,['version','data','cat'],'пакета');
 if(Array.isArray(source.data))for(const o of source.data){
  allowed(o,['name','w','cost','simple','extended','mode','fee','vat','paid','format','windowLabels','windowSegments','windowPlanning','sills','paidWorks'],'заказа');
  if(Number(o.paid)!==0)throw Error('Оплаченный заказ требует отдельной сверки платежей');
 }
 raw=source;
 const data=typeof raw==='string'?JSON.parse(raw):raw;
 if(!data||data.version!==1||!Array.isArray(data.data)||!data.data.length||data.data.length>300)throw Error('Ожидается база заказов версии 1');
 const numeric=(v,label,positive=false)=>{if((typeof v!=='number'&&typeof v!=='string')||String(v).trim()==='')throw Error('Проверьте '+label);return number(Number(v),label,positive);};
 const rows=(list,label,allowBlank=false)=>{
  if(!Array.isArray(list)||list.length>300)throw Error('Проверьте '+label);
  return list.map(a=>{
   if(!Array.isArray(a)||a.length!==4||typeof a[0]!=='string'||!a[0].trim()||typeof a[1]!=='string'||!a[1].trim())throw Error('Некорректная строка '+label);
   return [a[0],a[1],numeric(a[2],label,true),allowBlank&&a[3]===''?null:numeric(a[3],label)];
  });
 };
 const orders=data.data.map(o=>{
  if(typeof o.name!=='string'||!o.name.trim()||!['Простое','Расширенное'].includes(o.mode))throw Error('Проверьте заказ');
  if(!Array.isArray(o.w)||!o.w.length||o.w.length>300)throw Error('Нет замеров');
  const windows=o.w.map(a=>{if(!Array.isArray(a)||![4,6].includes(a.length))throw Error('Некорректный замер: ожидается 4 или 6 значений');const v=a.map(n=>numeric(n,'замер',true));if(!Number.isInteger(v[3])||v[3]>1000)throw Error('Недопустимый размер или количество');return v;});
  const mode=o.mode==='Простое'?'simple':'extended',simple=rows(o.simple,'простое КП',true),extended=rows(o.extended,'расширенное КП',true),cost=rows(o.cost,'себестоимость');
  if(!(mode==='simple'?simple:extended).length||(mode==='simple'?simple:extended).some(a=>a[3]===null))throw Error('Заполните активное КП');
  const fee=numeric(o.fee,'комиссия'),vat=numeric(o.vat,'НДС'),paid=numeric(o.paid,'оплата'),format=numeric(o.format,'формат',true);
  if(fee>100||vat>100)throw Error('Недопустимая ставка');
  const windowLabels=o.windowLabels===undefined?windows.map((_,i)=>'Тип '+(i+1)):o.windowLabels;
  if(!Array.isArray(windowLabels)||windowLabels.length!==windows.length||windowLabels.some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error('Проверьте названия типов и помещений');
  const windowSegments=o.windowSegments===undefined?windows.map(()=>null):o.windowSegments;
  if(!Array.isArray(windowSegments)||windowSegments.length!==windows.length)throw Error('Проверьте составные откосы');
  const segments=windowSegments.map((group,i)=>{
   if(group===null)return null;
   if(!Array.isArray(group)||group.length!==3)throw Error('Укажите три стороны составного откоса');
   const [h,w,left,,right=left,top=left]=windows[i];
   return group.map((pieces,j)=>{
    if(pieces===null)return null;
    if(!Array.isArray(pieces)||!pieces.length||pieces.length>100)throw Error('Некорректные составляющие');
    const result=pieces.map(p=>{
     if(!Array.isArray(p)||p.length!==2)throw Error('Укажите длину и глубину составляющей');
     const length=numeric(p[0],'длина составляющей',true),depth=numeric(p[1],'глубина составляющей',true);
     if(length>3000||depth>3000)throw Error('Недопустимый размер составляющей');
     return {length,depth};
    });
    if(Math.abs(result.reduce((n,p)=>n+p.length,0)-[h,h,w][j])>1e-6)throw Error('Сумма составляющих не равна длине стороны');
    return result;
   });
  });
  for(const [i,[height,width]] of windows.entries()){
   if([height,height,width].some((length,side)=>length>3000&&!segments[i]?.[side]))
    throw Error('Для стороны длиннее 3000 мм укажите составные детали');
  }
  const settings=o.windowPlanning===undefined?windows.map(()=>null):o.windowPlanning;
  if(!Array.isArray(settings)||settings.length!==windows.length)throw Error('Укажите настройки раскроя для каждого типа окна');
  const windowPlanning=settings.map(windowCutPlanning);
  const sills=validateSills(o.sills===undefined?[]:o.sills);
  const paidWorks=validatePaidWorks(o.paidWorks);
  return {name:o.name.trim(),windows,sills,paidWorks,windowSegments:segments,windowPlanning,windowLabels:windowLabels.map(x=>x.trim()),cost,simple,extended,mode,fee,vat,paid,format};
 });
 if(new Set(orders.map(o=>o.name)).size!==orders.length)throw Error('Повторяющиеся названия заказов');
 const catalog=(data.cat||[]).map(a=>{if(!Array.isArray(a)||a.length!==4||typeof a[0]!=='string'||typeof a[1]!=='string'||!a[0].trim()||!a[1].trim())throw Error('Некорректный справочник');return [a[0],a[1],numeric(a[2],'закупка'),numeric(a[3],'продажа')];});
 return {orders,catalog};
}
function consolidateProjects(orders,ids,parentId){
 if(!Array.isArray(orders)||!Array.isArray(ids)||!ids.length)throw Error('Выберите заказы');
 const key=v=>String(v),byId=new Map(orders.map(o=>[key(o.id),o])),target=key(parentId),selected=new Set(ids.map(key));
 if(byId.size!==orders.length||!byId.has(target)||selected.has(target)||byId.get(target).archived)throw Error('Недопустимый родительский проект');
 for(const id of selected){if(!byId.has(id)||byId.get(id).archived)throw Error('Заказ отсутствует или архивирован');}
 const next=orders.map(o=>selected.has(key(o.id))?{...o,parent:byId.get(target).id}:o);
 const graph=new Map(next.map(o=>[key(o.id),o]));
 for(const o of next){const seen=new Set();let cur=o;while(cur){const id=key(cur.id);if(seen.has(id))throw Error('Циклическая структура проектов');seen.add(id);if(cur.parent==null||cur.parent==='')break;cur=graph.get(key(cur.parent));}}
 const cutCandidates=next.filter(o=>selected.has(key(o.id))&&['Просчёт','Новый замер','Согласование','Замеры'].includes(o.status)).map(o=>o.id);
 return {orders:next,cutCandidates};
}
function allocateCommonCosts(costs,projects){
 if(!Array.isArray(projects)||!projects.length||new Set(projects.map(p=>String(p.id))).size!==projects.length)throw Error('Некорректный состав проектов');
 for(const p of projects){number(p.windows,'окна');number(p.meters,'погонные метры');}
 const result=projects.map(p=>({id:p.id,rows:[],total:0}));
 for(const c of costs){
 if(c.category!=='Зарплата'&&c.category!=='Материалы')continue;
 if(c.unit==='лист')continue;
 if(!Number.isSafeInteger(c.amount)||c.amount<0)throw Error('Некорректная сумма');
 if(c.category==='Зарплата'&&c.orderId!=null){const x=result.find(p=>String(p.id)===String(c.orderId));if(!x)throw Error('Неизвестный заказ зарплаты');x.rows.push({name:c.name,amount:c.amount});x.total+=c.amount;continue;}
 const normKey={'Пена SOUDAL':'foam','Cosmofen Plus':'glue','Малярная лента':'tape'}[c.name];
 const key=c.category==='Зарплата'||c.name==='F-профиль'?'meters':'windows';
 const weight=p=>normKey&&p.demand?.[normKey]!=null?number(p.demand[normKey],'потребность'):p[key];
 const total=projects.reduce((n,p)=>n+weight(p),0);if(!total){if(c.amount)throw Error('Нет базы распределения');continue;}
 const shares=projects.map((p,i)=>({i,raw:c.amount*weight(p)/total}));let rest=c.amount-shares.reduce((n,x)=>n+Math.floor(x.raw),0);
 shares.sort((a,b)=>(b.raw%1)-(a.raw%1)||a.i-b.i);
 for(const x of shares){const amount=Math.floor(x.raw)+(rest-->0?1:0);result[x.i].rows.push({name:c.name,amount,...(c.category==='Материалы'?{demandWeight:weight(projects[x.i])}:{})});result[x.i].total+=amount;}
 }
 return result;
}
function allocateOverhead(amount,projects,mode='meters',manual={}){
 if(!Number.isSafeInteger(amount)||amount<0||!Array.isArray(projects)||!projects.length||new Set(projects.map(p=>String(p.id))).size!==projects.length)throw Error('Некорректные расходы или проекты');
 if(!['meters','revenue','cost','equal','manual'].includes(mode))throw Error('Неизвестный метод распределения');
 const rows=projects.map(p=>({id:p.id,weight:mode==='equal'?1:mode==='manual'?manual[String(p.id)]:p[mode]}));
 for(const r of rows)number(r.weight,'база распределения',false,1e12);
 if(mode==='manual'){if(rows.some(r=>!Number.isSafeInteger(r.weight))||rows.reduce((n,r)=>n+r.weight,0)!==amount)throw Error('Ручные суммы должны совпадать с общими расходами');return rows.map(r=>({id:r.id,amount:r.weight}));}
 const total=rows.reduce((n,r)=>n+r.weight,0);if(!total&&amount)throw Error('Нет базы распределения');
 const shares=rows.map((r,i)=>({id:r.id,i,raw:total?amount*(r.weight/total):0}));
 let rest=amount-shares.reduce((n,r)=>n+Math.floor(r.raw),0);
 shares.sort((a,b)=>(b.raw%1)-(a.raw%1)||a.i-b.i);
 return shares.map(r=>({id:r.id,amount:Math.floor(r.raw)+(rest-->0?1:0)}));
}
function allocateOverheads(costs,projects,mode='meters',individual=[]){
 if(!Array.isArray(projects)||!projects.length||new Set(projects.map(p=>String(p.id))).size!==projects.length)throw Error('Некорректный состав проектов');
 if(!['meters','windows','equal','revenue','cost','manual'].includes(mode))throw Error('Неизвестный метод распределения');
 const result=projects.map(p=>({id:p.id,rows:[],total:0}));
 const weights=projects.map(p=>number(mode==='equal'?1:mode==='manual'?p.weight:p[mode],'база распределения'));
 const total=weights.reduce((a,b)=>a+b,0);
 const add=(i,name,amount)=>{if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(result[i].total+amount))throw Error('Некорректная сумма расходов');result[i].rows.push({name,amount});result[i].total+=amount;};
 for(const c of costs.filter(c=>c.category==='Прочие расходы')){
 if(!Number.isSafeInteger(c.amount)||c.amount<0)throw Error('Некорректная сумма расходов');
 if(!c.amount)continue;
 if(!total||!Number.isFinite(total))throw Error('Нет базы распределения расходов');
 const shares=weights.map((w,i)=>({i,raw:c.amount*(w/total)}));let rest=c.amount-shares.reduce((n,x)=>n+Math.floor(x.raw),0);
 if(rest<0||rest>shares.length)throw Error('Ошибка точности распределения');
 shares.sort((a,b)=>(b.raw%1)-(a.raw%1)||a.i-b.i);
 for(const x of shares)add(x.i,c.name,Math.floor(x.raw)+(rest-->0?1:0));
 }
 for(const c of individual){const i=projects.findIndex(p=>String(p.id)===String(c.orderId));if(i<0)throw Error('Расход относится к другому проекту');add(i,c.name,c.amount);}
 return result;
}
function jointQuote(projects,{project,version,grouped=false,format='source'},shared=root.OtOrderShared){
 if(!Array.isArray(projects)||!projects.length||new Set(projects.map(p=>String(p.id))).size!==projects.length)throw Error('Некорректный состав КП');
 if(!['source','simple','extended'].includes(format))throw Error('Неизвестная форма сводного КП');
 const sources=[],rows=[],groups=new Map();let vat=null,expected=0;
 for(const p of projects){
  if(!p.quoteVersionsV1?.length)throw Error('Нет сохранённого КП: '+p.name);
  const offer=orderQuote(p,shared);
  let q=quote(offer.rows,{...offer,project:p.name},shared);
  if(vat!==null&&vat!==q.vat)throw Error('Разные ставки НДС: '+p.name);
  vat=q.vat;
  const cents=shared.lineCents(1,q.total);
  if(cents!==shared.lineCents(1,offer.total))throw Error('Итог КП изменился: '+p.name);
  if(format==='extended'&&q.mode!=='extended')throw Error('Нет сохранённого расширенного КП: '+p.name);
  if(format==='simple'&&q.mode!=='simple'){
   if(!offer.customerFormV1)throw Error('В сохранённом КП не настроена простая форма: '+p.name);
   try{q=customerQuoteForms(offer,offer.customerFormV1,shared).simple;}
   catch(e){throw Error(p.name+': '+e.message);}
  }
  expected+=cents;
  sources.push({id:p.id,name:p.name,version:offer.version,quote:structuredClone(offer)});
  for(const row of q.rows){
   if(!grouped){rows.push([p.name+' / '+row[0],...row.slice(1)]);continue;}
   const key=JSON.stringify([row[0],row[1],row[3]]);
   const g=groups.get(key)||{row:[...row],cents:0,qty:0};
   g.qty+=row[2];g.cents+=shared.lineCents(row[2],row[3]);groups.set(key,g);
  }
 }
 if(grouped)for(const g of groups.values()){g.row[2]=round(g.qty);if(shared.lineCents(g.row[2],g.row[3])!==g.cents)throw Error('Объединение меняет округление. Используйте разбивку по заказам.');rows.push(g.row);}
 const result=quote(rows,{project,version,mode:format==='simple'?'simple':'extended',vat},shared);
 if(shared.lineCents(1,result.total)!==expected)throw Error('Итог объединённого КП не совпадает');
 return {...result,sources,grouped,...(format==='source'?{}:{format})};
}
function commercialScenario(rows,{cost,meters,fee,vat,newFee=fee,discount=0,scope='none',categories=[],selected=[],overrides={}},shared=root.OtOrderShared){
 number(fee,'комиссия',false,100);number(newFee,'новая комиссия',false,100);number(vat,'НДС',false,100);number(discount,'снижение цены',false,100);number(meters,'метраж');
 if(!Number.isSafeInteger(cost)||cost<0||!['none','all','work','material','selected'].includes(scope)||!Array.isArray(rows)||categories.length!==rows.length)throw Error('Проверьте параметры сравнения');
 if(categories.some(c=>!['work','material','transport','extra','other'].includes(c)))throw Error('Укажите категории КП');
 const total=a=>sumCents(a.map(r=>({amount:shared.lineCents(r[2],r[3])})))/100;
 quote(rows,{mode:'extended',vat},shared);
 const next=rows.map((r,i)=>{const c=categories[i],apply=scope==='all'||scope===c||scope==='selected'&&selected.includes(i);const price=Object.hasOwn(overrides,i)?number(overrides[i],'новая цена'):r[3]*(apply?1-discount/100:1);return [...r.slice(0,3),Math.round(price*1e6)/1e6];});
 quote(next,{mode:'extended',vat},shared);
 const metrics=(a,f)=>{const x=finance(total(a),cost,{fee:f,vat,days:0},shared);return {...x,fullCost:x.cost+x.fee,perMeter:meters?x.revenue/meters:null};};
 return {rows:next,before:metrics(rows,fee),after:metrics(next,newFee)};
}
// Pure preview: each domain is independent; all amounts are integer kopecks.
function adjustmentPreview(lines,rules){
 const scale=root.otScaled||(typeof require==='function'&&require('./decimal-money.js'));
 const domains=['commercial','purchase','wage'];
 if(!Array.isArray(lines)||!Array.isArray(rules)||new Set(lines.map(x=>x.id)).size!==lines.length||new Set(rules.map(x=>x.id)).size!==rules.length)throw Error('Повтор идентификатора');
 const rows=lines.map(x=>{if(typeof x.id!=='string'||!x.id||!domains.includes(x.domain)||!Number.isSafeInteger(x.amount)||x.amount<0)throw Error('Некорректная позиция');number(x.qty,'количество',true);return {...x,original:x.amount};});
 const history=[];
 for(const rule of rules){
  if(typeof rule.id!=='string'||!rule.id||!domains.includes(rule.domain)||!['discount','increase'].includes(rule.kind)||!['percent','fixed','unit'].includes(rule.mode)||!['original','current'].includes(rule.base)||!String(rule.reason||'').trim())throw Error('Некорректная корректировка');
  if(rule.domain==='purchase'&&rule.kind!=='discount'||rule.domain==='wage'&&rule.kind!=='increase')throw Error('Недопустимый вид корректировки');
  number(rule.value,'величина',false,rule.mode==='percent'&&rule.kind==='discount'?100:1e9);
  const scope=rule.scope||{};const keys=['id','category','workType','roomId','projectId','workerId','brigadeId','invoiceId'];
  if(Object.keys(scope).some(k=>!keys.includes(k)||!Array.isArray(scope[k])||!scope[k].length))throw Error('Некорректная область');
  const targets=rows.filter(x=>x.domain===rule.domain&&Object.entries(scope).every(([k,v])=>v.includes(x[k])));
  if(!targets.length)throw Error('Нет подходящих позиций');
  if(rule.mode==='unit'&&new Set(targets.map(x=>x.unit)).size!==1)throw Error('Разные единицы работы');
  const bases=targets.map(x=>rule.base==='original'?x.original:x.amount),base=bases.reduce((a,b)=>a+b,0);
  let amounts;
  if(rule.mode==='fixed'){
   const cents=scale(2,rule.value);if(!base&&cents)throw Error('Нет базы распределения');
   // Compare exact remainders so mathematically tied rows keep their order.
   const divisor=bases.reduce((n,b)=>n+BigInt(b),0n)||1n;
   const shares=bases.map((b,i)=>{
    const part=BigInt(cents)*BigInt(b);
    return {i,whole:Number(part/divisor),remainder:part%divisor};
   });
   let rest=cents-shares.reduce((n,x)=>n+x.whole,0);
   shares.sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1);
   amounts=[];
   for(const x of shares)amounts[x.i]=x.whole+(rest-->0?1:0);
  }else amounts=targets.map((x,i)=>rule.mode==='percent'?scale(-2,bases[i],rule.value):scale(2,x.qty,rule.value));
  const changes=targets.map((x,i)=>{const before=x.amount,delta=amounts[i]*(rule.kind==='discount'?-1:1),after=before+delta;if(!Number.isSafeInteger(after)||after<0)throw Error('Корректировка превышает сумму позиции');x.amount=after;return {id:x.id,base:bases[i],before,delta,after};});
  history.push({rule:JSON.parse(JSON.stringify(rule)),changes});
 }
 return {rows,history,totals:Object.fromEntries(domains.map(d=>[d,{before:sumCents(rows.filter(x=>x.domain===d).map(x=>({amount:x.original}))),after:sumCents(rows.filter(x=>x.domain===d))}]))};
}
root.OtOrderPlanning={verifyQuoteTotal,validateBackupQuotes,quotePayment,commissionCents,planKeys,coveredMaterials,pendingQuoteMaterials,validatePaidWorks,validateSills,validateNormalizedSills,adjustmentPreview,commercialScenario,jointQuote,allocateOverheads,allocateOverhead,allocateCommonCosts,consolidateProjects,terms,windowCutPlanning,panelDimensions,measurementVolume,specification,compare,measuredCostPlan,applyMeasuredCostOverrides,isInternalMeterWork,materialsOverview,materialsDraft,quote,commissionRates,quoteDraftFromVersion,customerQuoteForms,finance,previewChatOrders,importedOrderFinance,draftQuote,orderQuote,savedQuoteFinance,quotePricingVolume,proposedQuotePrice,quoteAtPrice,productionFinance,productionCostSource,calculationCostGroups};
Object.assign(root.OtOrderPlanning,{normOverrideState,setNormOverride,importedCanSetMaterial,importedMetreWork,costMeasurementGroups,linkedImportedCosts,quotePricePreview,savedPriceResult,savedPricingPreview,manualMaterialsPreview,quoteDecimal,customerQuoteText,customerPaymentTerms,customerConditionFields,customerConditions,customerConditionLines});
})(globalThis);
