(function(root){
'use strict';
const model=root.OtOrderPlanning;
const fmt=(n,d=3)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';
const money=n=>Number.isFinite(n)?n.toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽':'—';
const cents=n=>Math.round(n*100);
const metre=u=>/^(м|пм|мп|погм|мпог|погонныйметр)$/iu.test(u.replace(/[.\s/-]/g,''));
const rate=(a,b)=>a!=null&&b>0?money(a/b):'—';
const titles=['КП заказчику','Задание бухгалтеру','Закупка расходников','Задание на ламинацию','Монтаж и раскрой','Аналитика руководителю','План для переноса в Alzex'];
const sum=(list,fn)=>list.reduce((s,r)=>s+fn(r),0);
const amount=r=>root.OtOrderShared.lineCents(r[2],r[3]);
function commercialLine([name,unit,qty,price]){
 const [whole,fraction='']=model.quoteDecimal(price,true).split(',');
 return [name,unit,model.quoteDecimal(qty,true),whole+','+fraction.padEnd(2,'0')+' ₽',
  money(root.OtOrderShared.lineCents(qty,price)/100)];
}
function reviewInfo(order){
 const saved=order.fullReviewV1;
 if(!saved)return null;
 const state=root.OtFullReviewImport?.freshness(order);
 return {sourceId:saved.sourceId,date:saved.summary?.date,fresh:state?.fresh===true,
  incompleteCost:saved.summary?.stockCostCents===null,
  commissions:structuredClone(saved.typed?.finance?.commissions||[]),
  maps:state?.fresh===true?structuredClone(saved.typed?.geometry?.maps||{}):{},
  colorNames:structuredClone(saved.source?.['геометрия']?.['коды_цветов']||{}),
  angles:state?.fresh===true?structuredClone(saved.typed?.geometry?.angles||null):null,
  selectedFormat:order.cuttingSettings?order.cuttingSettings.height+'x'+order.cuttingSettings.width:null};
}
function sourceLayout(review){
 const selected=review.maps?.[review.selectedFormat];
 if(!selected)return null;
 const numeric=value=>Number(String(value).replace(',','.'));
 const items=[],sheets=[];
 for(const sheet of selected.placements){
  const parts=[];
  for(const p of sheet['детали']){
   const part={id:'review-'+p['марка'],label:p['марка'],sourceMark:p['марка'],
    w:numeric(p['проекция_x_мм']),h:numeric(p['проекция_y_мм']),x:numeric(p['x_мм']),y:numeric(p['y_мм']),
    finish:p['цветовой_код']==='W'?'white':'laminated',sourceColor:p['цветовой_код'],sourceColorName:review.colorNames?.[p['цветовой_код']],
    sourceLength:numeric(p['длина_мм']),sourceDepth:numeric(p['глубина_мм'])};
   items.push(part);parts.push(part);
  }
  sheets.push({width:selected.width,height:selected.height,parts});
 }
 return {origin:'review-source',format:review.selectedFormat,items,sheets,bars:[]};
}
function measurementLabel(w){
 if(Number.isFinite(w.width)&&Number.isFinite(w.height))return w.width+' × '+w.height;
 if(w.parts?.length)return w.parts.filter(p=>p.enabled!==false).map(p=>p.side+': '+p.length+' × '+p.depth).join('; ');
 return Object.entries(w.sides||{}).filter(([,s])=>s.enabled).map(([name,s])=>
  ({left:'Л',top:'В',right:'П'}[name]||name)+': '+(s.segments||[]).map(p=>p.length+' × '+p.depth).join(' + ')).join('; ')||'См. замеры';
}
function report({q,source,spec,sills,facts,example,prior,planOrder,sourceReview}){
 const review=sourceReview||reviewInfo(planOrder||{});
 const result=q?model.savedQuoteFinance(planOrder||{},q,source?.total??null):null;
 const groups=model.calculationCostGroups(source).groups;
 const rows=id=>groups.find(g=>g.id===id).rows;
 const total=id=>source?sum(rows(id),r=>r.amount)/100:null;
 const fees=[];
 let demoBreakdown;
 if(result){
  const custom=q.commissionRowsV1;
  const commissions=Array.isArray(custom)&&custom.length&&custom.every(x=>typeof x?.name==='string'&&Number.isFinite(x.rate)&&x.rate>=0&&x.rate<=100)&&Math.abs(sum(custom,x=>x.rate)-q.fee)<1e-8?custom:review?.commissions||[];
  if(commissions.length&&Math.abs(sum(commissions,c=>c.rate)-q.fee)<1e-8){
   let allocated=0;
   commissions.forEach((c,i)=>{const value=i===commissions.length-1?cents(result.fee)-allocated:model.commissionCents(cents(q.total),c.rate);allocated+=value;fees.push([c.name+' '+fmt(c.rate)+' %',value/100]);});
  }else if(example&&q.fee===10){
   const first=Math.round(cents(q.total)*3/100);
   // The R04 fixture only stores a single rate. Its illustrative split
   // belongs in the report and legend, never in the editable costs.
   fees.push(['Комиссия 10 %',result.fee]);
   demoBreakdown=[['Пример разбивки комиссии · 3 %',first/100],['Пример разбивки комиссии · 7 %',(cents(result.fee)-first)/100]];
  }else fees.push(['Комиссия'+(q.fee==null?'':' '+fmt(q.fee)+' %'),result.fee]);
 }
 const slopes=spec?model.measurementVolume(spec).metres:null;
 const sill=sills?sum(sills,r=>r.length*r.count)/1000:null;
 const measured=slopes==null||sill==null?null:slopes+sill;
 // Use explicit bundles for volume analytics only, never for individual amounts in the original quote.
 let sales=q?.rows||[];
 const mapping=q?.customerFormV1??(q?.version==='черновик'?planOrder?.quoteDraftsV1?.customerFormV1:null);
 if(q?.mode==='extended'&&mapping){
  try{sales=model.customerQuoteForms(q,mapping).simple.rows;}
  catch{/* Older or incomplete mapping: keep using the source rows. */}
 }
 const paid=q?.pricingVolumeV1?.metres;
 const explicit=Number.isFinite(paid)&&paid>0;
 const linear=explicit?paid:sum(sales,r=>metre(r[1])?r[2]:0);
 const full=result?.cost==null?null:(cents(result.cost)+cents(result.fee))/100;
 const financial=[['Выручка',q?.total],['Материалы',total('materials')],['Зарплата',total('labour')]];
 for(const r of rows('extras'))financial.push([r.name,r.amount/100]);
 if(rows('unassigned').length)financial.push(['Без категории',total('unassigned')]);
 financial.push(['Затраты без комиссий',source?source.total/100:null],...(demoBreakdown||fees),[review?.incompleteCost?'Известные затраты с комиссиями':'Себестоимость с комиссиями',full],['НДС в цене',result?.vat],[review?.incompleteCost?'Прибыль по известным затратам':'Прибыль до налога на прибыль',result?.profit]);
 const section=(title,headers,rows)=>({title,headers,rows});
 const tables=[section('План · на метр замера',['Показатель','Всего','За п.м.'],financial.map(([label,value])=>[label,money(value),rate(value,measured)]))];
 const buckets=new Map([['Откосы',slopes],['Подоконники',sill],['Прочее',null]]);
 const kind=name=>/подоконник/i.test(name)?'Подоконники':/откос|сэндвич/i.test(name)?'Откосы':'Прочее';
 const volume=[],direct=[];
 for(const [name,base] of buckets){
  const subset=sales.filter(r=>kind(r[0])===name);
  const metres=sum(subset,r=>metre(r[1])?r[2]:0),value=sum(subset,amount)/100;
  const groupSum=id=>source?sum(rows(id).filter(r=>kind(r.name)===name),r=>r.amount)/100:null;
  if(subset.length||base)volume.push([name,metres||'—',base,value,subset.every(r=>metre(r[1]))?rate(value,metres):'—',rate(value,base)]);
  direct.push([name,money(groupSum('labour')),money(groupSum('materials'))]);
 }
 if(q?.discount)volume.push(['Скидка',null,null,-q.discount,'—','—']);
 volume.push(['Всего',linear||'—',measured,q?.total,explicit||sales.every(r=>metre(r[1]))?rate(q?.total,linear):'—',rate(q?.total,measured)]);
 tables.push(section('Откосы и подоконники',['Группа','КП / замер, п.м.','Выручка'],volume.map(([name,m,b,v])=>[name,fmt(m)+' / '+fmt(b),q?money(v):'—'])),
 section('Выручка на погонный метр',['Группа','По КП','По замеру'],volume.map(([name,,,,a,b])=>[name,a,b])),
 section('Без распределения общих расходов',['Группа','Зарплата','Материалы'],direct),
 section('Объёмы',['Основание','Значение'],[['Подоконники, м²',sills?fmt(sum(sills,r=>r.length*r.depth*r.count)/1e6,4):'—'],['Ламинированные откосы по замеру, м²',spec?fmt(sum(spec.parts.filter(p=>p.finish==='laminated'),p=>p.length*p.depth*p.count)/1e6,4):'—'],['Маржа',result?.margin==null?'—':fmt(result.margin,2)+' %']]));
 if(prior){
  const diff=(a,b,f=money)=>a==null||b==null?'—':f(a-b);
  const old=prior.finance;
  tables.push(section('Сравнение с КП №'+prior.version,['Показатель','Было','Изменение'],[
   ['Выручка',money(prior.total),diff(q?.total,prior.total)],['Затраты без комиссий',money(old?.cost),diff(result?.cost,old?.cost)],
   ['Прибыль',money(old?.profit),diff(result?.profit,old?.profit)],['Маржа',old?.margin==null?'—':fmt(old.margin,2)+' %',diff(result?.margin,old?.margin,v=>fmt(v,2)+' п.п.')]]));
 }
 if(facts)tables.push(section('Факт по журналу · с подпроектами',['Операции','Сумма'],[
  ['Выполнено',facts.performed],['Себестоимость по факту',facts.actualCost],['Фактическая прибыль',facts.actualProfit],['Получено от заказчика',facts.received],['Возвраты заказчику',facts.customerRefunds],['Оплаченные расходы',facts.expensesPaid],['Начислено монтажникам',facts.salaryAccrued],['Выплачено монтажникам',facts.salaryPaid]
 ].map(([label,v])=>[label,money(v)])));
 return {tables,full,result,rows,measured,linear,fees,demoBreakdown,incompleteCost:review?.incompleteCost===true};
}
function snapshot(order,q,ctx){
 const stamp=new Date().toISOString();
 let spec=null,sills=null,source=null,layout=null;
 const warnings=[];
 const sourceReview=reviewInfo(order);
 if(sourceReview?.incompleteCost)warnings.push('Себестоимость существующей складской детали неизвестна; прибыль и маржа рассчитаны по известным затратам.');
 if(sourceReview&&!sourceReview.fresh)warnings.push('Исходный полный расчёт сохранён как история. Текущий план изменён; исходные карты не являются картами нового плана.');
 try{spec=ctx.measure();}catch(e){warnings.push('Замеры требуют проверки');}
 try{sills=ctx.sills();}catch(e){warnings.push('Подоконники требуют проверки');}
 try{source=ctx.cost();}catch(e){warnings.push('Смета требует проверки');}
 if(!source)warnings.push('Нет подтверждённых данных о затратах');
 if(sourceReview){
  layout=sourceLayout(sourceReview);
  if(!layout)warnings.push('Нужна новая проверенная карта после изменений. Автоматический раскрой не подменяет исходный снимок.');
 }else if(spec?.parts.length){
  try{
   const {plan,variant}=ctx.layout(spec);
   layout={items:plan.items,sheets:variant.sheets.map(({width,height,parts})=>({width,height,parts})),bars:plan.bars};
  }catch(e){warnings.push('Проверьте размеры и формат раскроя');}
 }else warnings.push('Нет деталей для раскроя');
 const reference={version:q.version,total:q.total,rows:q.rows,vat:q.vat,fee:q.fee};
 return structuredClone({stamp,reference,spec,sills,source,layout,warnings,sourceReview,
  example:order.id==='calc-ui-r04'&&order.testFixtureR04V1===true,
  reviewOrderNote:order.reviewOrderNoteV1||null,
  project:q.project||order.name,address:order.address,customer:order.counterparty||order.customer,phone:order.phone,responsible:order.responsible,
  finance:model.savedQuoteFinance(order,q,source?.total??null)});
}
function frozen(order,q){
 const s=order.calcPacketsV1?.find(p=>p.reference?.version===q?.version);
 if(!s)return null;
 const r=s.reference;
 if(r.total!==q.total||r.vat!==q.vat||r.fee!==q.fee||JSON.stringify(r.rows)!==JSON.stringify(q.rows))throw Error('Снимок не соответствует выбранному КП');
 return s;
}
// Client geometry is independent of cutting, costs, stock and order history.
function customerGeometry(order,q,{draft=false,measure,sills,ownOnly=false}={}){
 const src=draft?{spec:measure?.(),sills:sills?.()}:frozen(order,q);
 const positive=n=>Number.isFinite(n)&&n>0;
 const rectangle=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
 const result=[];
 for(const [i,w] of (src?.spec?.rows??[]).entries()){
  if(!Number.isSafeInteger(w.count)||w.count<1)continue;
  const width=w.geometry==='rectangle'&&positive(w.width)&&positive(w.height)?w.width:null;
  const height=width===null?null:w.height;
  let outline=width===null?null:rectangle(width,height);
  if(w.mode==='custom'&&w.nodes?.length>=3&&w.nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)))
   outline=w.nodes.map(({x,y})=>[x,y]);
  const sides=(w.parts??[]).filter(p=>p.enabled!==false&&positive(p.length)&&positive(p.depth))
   .map(p=>p.side+': '+p.length+' × '+p.depth+' мм');
  const dimensions=width===null?sides:[width+' × '+height+' мм (ширина × высота)',...sides];
  if(dimensions.length||outline)result.push({label:w.name||'Окно '+(i+1),count:w.count,dimensions,outline});
 }
 for(const row of src?.sills??[]){
  if(ownOnly&&row.orderId!=null&&String(row.orderId)!==String(order.id))continue;
  const {length,depth,count}=row;
  if(!positive(length)||!positive(depth)||!Number.isSafeInteger(count)||count<1)continue;
  result.push({label:row.label||'Подоконник',count,dimensions:[length+' × '+depth+' мм (длина × глубина)'],outline:rectangle(length,depth)});
 }
 return result;
}
function jointCustomerGeometry(projects,sources){
 const orders=new Map(projects.map(o=>[String(o.id),o]));
 return sources.map(({id,name,version,quote})=>{
  const order=orders.get(String(id));
  let rows=[];
  if(order&&quote?.version===version){
   // A missing or mismatched packet must not replace the saved quote with live geometry.
   try{rows=customerGeometry(order,quote,{ownOnly:true});}catch{/* The commercial quote is still usable. */}
  }
  return {id,name,version,rows};
 });
}
function previous(order,q){
 if(!q)return null;
 let finance;
 try{finance=frozen(order,q)?.finance;}catch{}
 return {version:q.version,total:q.total,finance};
}
function live(node,data){
 node.replaceChildren();
 const r=report(data);
 for(const t of r.tables){
  const table=document.createElement('table');
  table.createCaption().textContent=t.title;
  for(const [i,row] of [t.headers,...t.rows].entries()){
   const tr=table.insertRow();
   for(const v of row){
    const c=document.createElement(i?'td':'th');c.textContent=v;tr.append(c);
   }
  }
  node.append(table);
 }
 return r;
}
function validateCommercialDocument(q){
 // Validate the editable fields as well as the original net total.
 // Recalculating the lines alone loses a historical order-level discount.
 const fields=model.quote(q.rows,q);
 model.verifyQuoteTotal(q);
 model.quotePayment.validate(q);
 return fields;
}
function netRows(q,result){
 // Without a saved allocation, show the order-level deductions separately.
 if(q.discount)return [...q.rows.map(a=>[a[0],money(amount(a)/100)]),
  ['Скидка',money(-q.discount)],['Комиссии',money(-result.fee)]];
 let cumulative=0,allocated=0;
 const income=q.rows.map(a=>{
  cumulative+=amount(a);
  const share=q.total?Math.round(cents(result.fee)*cumulative/cents(q.total)):0;
  const net=amount(a)-(share-allocated);allocated=share;
  return [a[0],money(net/100)];
 });
 return income;
}
function dossier(order,q,ctx){
 const saved=frozen(order,q);
 const s=saved||snapshot(order,q,ctx);
 const validated=validateCommercialDocument(q);
 const list=order.quoteVersionsV1||[],prior=previous(order,list[list.indexOf(q)-1]);
 const r=report({...s,q,prior,facts:ctx.facts,planOrder:order});
 const tag=(q.version==='черновик'?'Черновик КП':'КП №'+q.version)+' · '+new Date(s.stamp).toLocaleDateString('ru-RU');
 const docs=titles.map((title,i)=>({title,project:s.project,tag:i<2?'КП №'+q.version+(q.approvedAt?' · '+new Date(q.approvedAt).toLocaleDateString('ru-RU'):''):tag,blocks:[]}));
 const note=(i,t)=>docs[i].blocks.push({text:t});
 const table=(i,title,headers,rows)=>docs[i].blocks.push({title,headers,rows});
 for(let i=2;i<7;i++){
  if(!saved)note(i,q.version==='черновик'?'Черновик КП и текущий сохранённый план.':'КП №'+q.version+' и текущий план. Исторический снимок затрат и замеров отсутствует.');
  if(i===2||i===5||i===6)for(const w of s.warnings.filter(v=>/затрат|Смета|Себестоимость/.test(v)))note(i,w);
 }
 if(s.sourceReview){
  for(const i of [3,4])note(i,s.layout?.origin==='review-source'?'Карта исходного полного расчёта '+s.sourceReview.sourceId+' · '+s.layout.format+'. Только новые детали; готовая складская деталь в раскрой не включена.':'Исходный расчёт изменён. Карта нового плана не подтверждена; исходная карта хранится в истории источника.');
  for(const i of [3,4])for(const w of s.warnings.filter(v=>/карт|раскрой/i.test(v)))note(i,w);
 }
 for(const i of [0,1]){
  if(i===1)note(i,'Основание — сохранённое КП №'+q.version+'. Проверить реквизиты, договор и аванс перед выставлением счёта. Это задание, счёт не выставлен.');
  if(i===1)note(i,'Заказчик — '+(s.customer||'не указан'));
  if(i===1&&s.reviewOrderNote)note(i,s.reviewOrderNote);
  table(i,'Состав предложения',['Наименование','Ед.','Кол-во','Цена','Сумма'],q.rows.map(commercialLine));
  if(q.discount)note(i,'Скидка   '+money(q.discount));
  note(i,'Итого   '+money(q.total)+'     ·     '+(q.vat?'В том числе НДС '+fmt(q.vat)+' %   '+money(r.result.vat):'НДС 0 %'));
  if(i===0){
   const conditions=model.customerConditionLines(validated);
   if(conditions.length)note(i,conditions.join('\n'));
  }
 }
 const material=r.rows('materials'),labour=r.rows('labour');
 const req=new Map();
 for(const a of material){
  if(!a.qty||a.unit==='сумма')continue;
  const k=JSON.stringify([a.name,a.unit]);
  req.set(k,{name:a.name,unit:a.unit,qty:(req.get(k)?.qty||0)+a.qty});
 }
 // The same material can occur in pieces and millilitres. Convert to
 // the first line's unit before counting available stock or deliveries.
 const stock=ctx.stockSnapshot?.()??ctx.stock;
 const linked=new Map(),lines=[];
 for(const a of req.values()){
  const st=stock(a);
  const same=st?.materialId&&linked.get(st.materialId);
  if(same){
   same.qty+=a.qty/st.unitFactor*same.st.unitFactor;
   continue;
  }
  const line={...a,st};
  lines.push(line);
  if(st?.materialId)linked.set(st.materialId,line);
 }
 const purchase=lines.map(({name,unit,qty,st})=>{
  const needed=st?Math.max(0,qty-(st.consumed??0)):qty;
  return [name+' · '+unit,fmt(needed),fmt(st?.available),fmt(st?.incoming),st?fmt(Math.max(0,needed-st.available-st.incoming)):'—'];
 });
 note(2,'Потребность на '+new Date().toLocaleDateString('ru-RU')+' за вычетом списаний с учётом возвратов. Остатки и поставки показаны для заказа без создания резервов. Прочерк означает, что наличие нужно сверить.');
 table(2,'Материалы без внутренних цен',['Материал','Нужно','Остаток','В пути','Нехватка'],purchase);
 if(material.some(a=>a.unit==='сумма'))note(2,'Количество не задано в стоимостных позициях: '+material.filter(a=>a.unit==='сумма').map(a=>a.name).join(', ')+'. Сумма не преобразуется в количество закупки.');
 if(r.rows('unassigned').length)note(2,'Сверьте позиции без категории — '+r.rows('unassigned').map(a=>a.name).join(', '));
 const parts=s.layout?.items||[],sheets=s.layout?.sheets||[],map=new Map();
 const types=(s.spec?.rows||[]).map((w,i)=>({mark:'Т'+(i+1),name:w.name||'Окно '+(i+1),w}));
 const marked=parts.map((p,i)=>{
  const raw=s.layout?.origin==='review-source'?{side:p.sourceMark,finish:p.finish,fromStock:false}:s.spec.parts[Number(p.id.split('-')[0])-1];
  const type=types[raw?.packetTypeIndex];
  const mark=p.sourceMark||(type?.mark||'Д')+'-'+(i+1);
  const row={...p,mark,type,raw};map.set(p.id,row);return row;
 });
 const laminate=marked.filter(p=>p.finish==='laminated'&&!p.raw?.fromStock&&!p.type?.w.fromStock);
 const lamRows=laminate.map(p=>[p.mark,p.sourceColorName||p.type?.name||p.label,(p.sourceLength??p.w)+' × '+(p.sourceDepth??p.h),'1',fmt(p.w*p.h/1e6,4)]);
 for(const a of s.sills||[])if(a.finish==='laminated'&&!a.fromStock)lamRows.push([a.label,a.material,a.length+' × '+a.depth,fmt(a.count),fmt(a.length*a.depth*a.count/1e6,4)]);
 note(3,'Проверить цвет и исключить готовые складские детали до выдачи. Площадь — по заготовкам с припусками.');
 table(3,'Ламинируемые заготовки',['Марка','Тип / цвет','Размер, мм','Шт.','м²'],lamRows);
 if(lamRows.length)note(3,'Итого   '+fmt(sum(laminate,p=>p.w*p.h)/1e6+sum((s.sills||[]).filter(a=>a.finish==='laminated'&&!a.fromStock),a=>a.length*a.depth*a.count)/1e6,4)+' м²');
 if(s.sills?.some(a=>!a.finish))note(3,'У подоконников без явной отметки проверить ламинацию отдельно.');
 note(4,'Объект — '+(s.address||'адрес не указан')+'   ·   '+(s.responsible||'ответственный не указан')+'   ·   '+(s.phone||'телефон не указан'));
 note(4,'Проверить по месту перед резом. Эскизы условные. Начисление и оплата отдельно по факту.');
 table(4,'План оплаты монтажа',['Работы','Объём','Ставка','Сумма'],labour.map(a=>[a.name,fmt(a.qty)+' '+a.unit,money(a.price),money(a.amount/100)]));
 if(labour.length)note(4,'Итого монтаж   '+money(sum(labour,a=>a.amount)/100));
 table(4,'Проёмы и группы деталей',['Тип','Название','Размер, мм','Количество'],types.map(({mark,name,w})=>[mark,name,measurementLabel(w),fmt(w.count)+(w.measurementKind==='parts'?' групп деталей':' проёмов')]));
 if(s.sills?.length)table(4,'Подоконники',['Марка','Материал','Размер, мм','Шт.'],s.sills.map(a=>[a.label,a.material,a.length+' × '+a.depth,fmt(a.count)]));
 if(s.sourceReview?.angles?.['карта'])table(4,'Монтажный угол · исходная карта',['Хлыст','Подоконник / сегменты, мм','Остаток, мм'],s.sourceReview.angles['карта'].map(bar=>[
  String(bar['хлыст']),bar['фрагменты'].map(p=>p['подоконник']+' · '+p['длина_мм']).join(', '),fmt(Number(s.sourceReview.angles['хлыст_мм'])-sum(bar['фрагменты'],p=>Number(p['длина_мм'])))]));
 for(const t of types)if(Number.isFinite(t.w.width)&&Number.isFinite(t.w.height))docs[4].blocks.push({sketch:t,labels:marked.filter(p=>p.type===t).map(p=>p.mark)});
 const index=new Map();
 for(const [i,sheet] of sheets.entries())for(const p of sheet.parts){
  if(!map.has(p.id)||index.has(p.id))throw Error('Проверьте маркировку раскроя');
  index.set(p.id,i+1);
 }
 if(index.size!==map.size)throw Error('Неполная карта раскроя');
 table(4,'Ведомость деталей',['Марка','Сторона','Размер, мм','Отделка','Лист'],marked.map(p=>[p.mark,p.raw.side,(p.sourceLength??p.w)+' × '+(p.sourceDepth??p.h),p.finish==='laminated'?'Лам.'+(p.sourceColor?' · '+p.sourceColor:''):'Белая',String(index.get(p.id))]));
 for(const [i,sheet] of sheets.entries())docs[4].blocks.push({sheet,i,map});
 if(s.layout?.bars?.length)table(4,'F-профиль',['Хлыст','Детали и длина, мм','Остаток'],s.layout.bars.map((bar,i)=>[String(i+1),bar.parts.map(p=>map.get(p.id).mark+' · '+p.length).join(', '),fmt(bar.remaining)]));
 if(!parts.length)for(const i of [3,4])note(i,'Нет проверенной карты. Сверьте геометрию и формат листа.');
 note(5,(r.incompleteCost?'Прибыль по известным затратам   ':'Прибыль до налога на прибыль   ')+money(r.result.profit)+'     ·     Маржа   '+(r.result.margin==null?'—':fmt(r.result.margin,2)+' %'));
 docs[5].blocks.push(...r.tables);
 table(5,'Детализация затрат',['Позиция','Количество','Цена','Сумма'],(s.source?.rows||[]).map(a=>[a.name,fmt(a.qty)+' '+a.unit,money(a.price),money(a.amount/100)]));
 note(6,'Только ручной перенос плана. Комиссии вычтены из дохода. Повторно их не списывать. Факт по документам.');
 const income=netRows(q,r.result),allocated=cents(r.result.fee);
 table(6,'Доходы после комиссий',['Позиция','План'],income);
 note(6,'Доход за вычетом комиссий   '+money((cents(q.total)-allocated)/100));
 table(6,'Плановые расходы без комиссий',['Позиция','План'],(s.source?.rows||[]).map(a=>[a.name,money(a.amount/100)]));
 note(6,'Расходы   '+money(r.result.cost)+'   ·   НДС в цене   '+money(r.result.vat)+(r.incompleteCost?'   ·   Прибыль по известным затратам   ':'   ·   Прибыль   ')+money(r.result.profit));
 return docs;
}
function pdf(doc){
 const pages=[];
 const canvas=document.createElement('canvas');
 canvas.width=1190;canvas.height=1684;
 const c=canvas.getContext('2d');
 let y=0;
 const ink='#14353a',green='#12645d';
 const fill=(x,t,w,h,color)=>{c.fillStyle=color;c.fillRect(x,t,w,h);};
 const text=(s,x,t,w,size=23,bold=false,color=ink)=>{
  c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px Arial';c.fillText(String(s),x,t,w);
 };
 function flush(){
  if(!y)return;
  fill(60,1589,1070,2,'#cedfdc');
  text(doc.tag,60,1630,850,20);text(String(pages.length+1),1080,1630,50,21,true);
  pages.push({width:1190,height:1684,bytes:Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.91).split(',')[1]),s=>s.charCodeAt(0))});
 }
 function page(){
  flush();fill(0,0,1190,1684,'white');fill(60,54,10,89,green);
  text('ОТКОС31     /     '+doc.project,88,82,1020,23,true,green);
  text(doc.title,88,136,1040,39,true);y=185;
 }
 const room=h=>{if(y+h>1560)page();};
 function wrap(str,w){
  const lines=[];let line='';c.font='23px Arial';
  for(const a of String(str)){
   if(line&&c.measureText(line+a).width>w){lines.push(line);line='';}
   line+=a;
  }
  return [...lines,line];
 }
 function paragraph(s){
  for(const line of wrap(s,1050)){room(35);text(line,65,y+24,1050);y+=34;}y+=14;
 }
 function table({title,headers,rows}){
  const widths={2:[690,380],3:[460,310,300],4:[405,225,220,220],5:[335,148,177,200,210]}[headers.length];
  function head(){
   room(138);text(title,60,y+30,1060,28,true,green);y+=47;
   fill(60,y,1070,46,ink);let x=60;
   headers.forEach((v,i)=>{text(v,x+12,y+31,widths[i]-24,22,true,'white');x+=widths[i];});y+=46;
  }
  head();
  if(!rows.length)paragraph('Нет данных для этого раздела.');
  rows.forEach((row,i)=>{
   const cells=row.map((v,k)=>wrap(v,widths[k]-26));
   const lines=Math.max(...cells.map(a=>a.length));
   for(let start=0;start<lines;){
    if(y+48>1560){page();head();}
    const n=Math.min(lines-start,Math.floor((1560-y-16)/30));
    const h=n*30+16;
    fill(60,y,1070,h,i%2?'#ffffff':'#edf5f3');let x=60;
    cells.forEach((cell,j)=>{
     cell.slice(start,start+n).forEach((v,k)=>text(v,x+12,y+31+k*30,widths[j]-24,23,j===row.length-1));
     x+=widths[j];
    });
    y+=h;start+=n;
   }
  });y+=24;
 }
 page();
 for(const b of doc.blocks){
  if(b.text)paragraph(b.text);
  else if(b.headers)table(b);
  else if(b.sketch){
   const {w,mark,name}=b.sketch;
   room(345);fill(60,y,1070,310,'#f1f5f4');
   text(mark+'   '+name,85,y+44,1000,26,true);
   const nodes=w.mode==='custom'&&Array.isArray(w.nodes)&&w.nodes.length>=3?w.nodes:null;
   const valid=!!nodes&&nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&Number.isFinite(n.rise??0));
   const outline=valid?nodes:[{x:0,y:0},{x:w.width,y:0},{x:w.width,y:w.height},{x:0,y:w.height}];
   // Use the same SVG circular arc (sagitta/rise) as the contour editor.
   // Path2D preserves curved edges in the PDF canvas instead of replacing them with chords.
   if(outline.length>=3&&outline.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y))){
    let path='M'+outline[0].x+' '+outline[0].y;
    outline.forEach((n,i)=>{
     const next=outline[(i+1)%outline.length],chord=Math.hypot(next.x-n.x,next.y-n.y);
     const h=Math.abs(n.rise||0);
     if(h&&chord>0){
      const radius=chord*chord/(8*h)+h/2;
      path+=' A'+radius+' '+radius+' 0 '+(h>chord/2?1:0)+' '+(n.rise>0?1:0)+' '+next.x+' '+next.y;
     }else path+=' L'+next.x+' '+next.y;
    });
    path+=' Z';
    const ns='http://www.w3.org/2000/svg';
    const measure=document.createElementNS(ns,'svg'),edge=document.createElementNS(ns,'path');
    measure.setAttribute('xmlns',ns);measure.setAttribute('width','1');measure.setAttribute('height','1');
    measure.style.cssText='position:absolute;left:-10000px;top:-10000px;overflow:visible;pointer-events:none';
    edge.setAttribute('d',path);measure.append(edge);document.body.append(measure);
    let bounds;
    try{bounds=edge.getBBox();}finally{measure.remove();}
    if(bounds.width>0&&bounds.height>0&&Number.isFinite(bounds.width+bounds.height)){
     const ratio=Math.min(410/bounds.width,175/bounds.height);
     const left=330-bounds.width*ratio/2,top=y+175-bounds.height*ratio/2;
     c.save();c.translate(left-bounds.x*ratio,top-bounds.y*ratio);c.scale(ratio,ratio);
     c.strokeStyle=green;c.lineWidth=7/ratio;c.stroke(new Path2D(path));c.restore();
     text(fmt(bounds.width)+' мм',270,y+293,200,21,true);
     text(fmt(bounds.height)+' мм',565,y+175,160,21,true);
    }
   }
   text('Габаритный эскиз',764,y+96,340,23,true);
   text('Количество   '+fmt(w.count),764,y+140,340);
   const depths=(w.parts||[]).filter(p=>p.enabled!==false&&Number.isFinite(p.depth)&&p.depth>0);
   const unique=[...new Set(depths.map(p=>p.depth))];
   text('Глубина   '+(unique.length===1?fmt(unique[0]):unique.length?'по сторонам':'—')+' мм',764,y+180,340);
   if(unique.length>1)text(depths.map(p=>p.side+': '+p.depth).join(' / '),85,y+303,1010,18);
   y+=329;paragraph('Детали   '+(b.labels.join(', ')||'—'));
  }else if(b.sheet){
   const {sheet,i,map}=b;page();
   text('Лист '+(i+1)+'   /   '+sheet.height+' × '+sheet.width+' мм',65,y+25,1060,29,true);
   const scale=Math.min(1030/sheet.height,1190/sheet.width);
   fill(72,260,sheet.height*scale,sheet.width*scale,'#eef2f1');
   for(const p of sheet.parts){
    const row=map.get(p.id),x=72+p.y*scale,t=260+p.x*scale,w=p.h*scale,h=p.w*scale;
    fill(x,t,w,h,row.finish==='laminated'?'#ffdbab':'#b8e3dc');
    c.strokeStyle=ink;c.lineWidth=1.5;c.strokeRect(x,t,w,h);
    c.save();c.translate(x+w/2,t+h/2);if(h>w)c.rotate(-Math.PI/2);
    c.textAlign='center';
    text(row.mark+'   '+row.w+' × '+row.h,0,5,Math.max(1,Math.max(w,h)-6),Math.max(7,Math.min(22,Math.min(w,h)-3)),true);
    c.restore();
   }
   y=293+sheet.width*scale;
   paragraph('Бирюзовый — белые детали. Охра — ламинация. Размеры в миллиметрах.');
  }
 }
 flush();return root.OtOrderShared.pdfBytes(pages);
}
// ZIP store: PDF pages are already JPEG compressed. UTF-8 filenames, no external service.
async function archive(files){
 const enc=new TextEncoder(),chunks=[],directory=[];
 const header=n=>{const a=new Uint8Array(n),v=new DataView(a.buffer);return [a,(i,x)=>v.setUint16(i,x,true),(i,x)=>v.setUint32(i,x,true)];};
 let offset=0,size=0;
 const lookup=Array.from({length:256},(_,c)=>{for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);return c;});
 for(const [name,blob] of files){
  const bytes=new Uint8Array(await blob.arrayBuffer()),filename=enc.encode(name);
  let crc=-1;for(const b of bytes)crc=(crc>>>8)^lookup[(crc^b)&255];crc^=-1;
  const [a,u,v]=header(30);v(0,0x04034b50);u(4,20);u(6,2048);u(12,33);v(14,crc);v(18,bytes.length);v(22,bytes.length);u(26,filename.length);
  const [d,s,t]=header(46);t(0,0x02014b50);s(4,20);d.set(a.slice(4),6);t(42,offset);
  chunks.push(a,filename,blob);directory.push(d,filename);
  size+=d.length+filename.length;offset+=a.length+filename.length+bytes.length;
 }
 const [end,u,v]=header(22);v(0,0x06054b50);u(8,files.length);u(10,files.length);v(12,size);v(16,offset);
 return new Blob([...chunks,...directory,end],{type:'application/zip'});
}
// Version selection belongs to the document dialog. Never infer a different
// version for a packet, even when the quote editor is open in another tab.
function mount(parent,order,ctx,q){
 if(!q||!order.quoteVersionsV1?.includes(q))throw Error('Выберите зафиксированную версию КП.');
 const add=(tag,label)=>{const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;};
 const message=add('p','');message.className='cc-packet-note';
 message.textContent=order.calcPacketsV1?.some(s=>s.reference.version===q.version)?
  'Смета и замеры на дату фиксации. Факт и остатки — на сегодня.':
  'Для этой редакции сохранено только КП. Внутренние документы используют текущий сохранённый план.';
 add('p','ZIP содержит внутренние данные. Заказчику отправляйте только КП.').className='ot-packet-warning';
 const status=add('p','');status.setAttribute('role','status');
 function download(blob,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'_');
  parent.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 function action(label,i){
  const b=add('button',label);b.type='button';b.className='cc-link';b.dataset.packet=i;
  b.onclick=async()=>{
   b.disabled=true;
   try{
    if(!ctx.fresh())throw Error('Карточка изменилась. Откройте заказ заново.');
    const docs=dossier(order,q,ctx),prefix='КП-'+q.version+' — ';
    if(i===-1){
     const files=docs.map((d,k)=>[(k+1)+' '+prefix+d.title+'.pdf',pdf(d)]);
     if(order.fullReviewV1?.source)files.push(['Исходный полный расчёт.json',new Blob([JSON.stringify(order.fullReviewV1.source,null,2)],{type:'application/json'})]);
     if(order.fullReviewV1?.supplementalGeometryV1||order.fullReviewV1?.supplementalOrderV1){
      const {source,supplementalGeometryV1,supplementalOrderV1}=order.fullReviewV1;
      files.push(['Полный расчёт для импорта.json',new Blob([JSON.stringify({...source,...(supplementalGeometryV1?{supplementalGeometryV1}:{}),...(supplementalOrderV1?{supplementalOrderV1}:{})},null,2)],{type:'application/json'})]);
     }
     const zip=await archive(files);
     if(!ctx.fresh()||!parent.isConnected)throw Error('Выбор документов изменился. Повторите выгрузку.');
     download(zip,prefix+docs[0].project+'.zip');
    }else download(pdf(docs[i]),prefix+docs[i].title+' — '+docs[i].project+'.pdf');
    status.textContent='Подготовлено · КП №'+q.version+' · '+(i===-1?'7 PDF':titles[i]);
   }catch(e){status.textContent=e.message;}finally{b.disabled=false;}
  };
 }
 action('Скачать 7 PDF одним ZIP',-1);
 titles.forEach((t,i)=>action((i+1)+'   '+t+' · PDF',i));
 const copy=add('button','Копировать план для Alzex');copy.type='button';copy.className='cc-link';copy.dataset.packet='copy';
 copy.onclick=async()=>{
  try{
   if(!ctx.fresh())throw Error('Карточка изменилась. Откройте заказ заново.');
   const doc=dossier(order,q,ctx)[6];
   await navigator.clipboard.writeText(planText(doc));
   status.textContent='План скопирован. Транзакции не созданы.';
  }catch(e){status.textContent=e.message;}
 };
}
// The order card and the full PDF package use the same validated quote, packet and ledger plan.
function planText(doc){
 return [doc.project,doc.tag,...doc.blocks.flatMap(b=>b.text?[b.text]:[b.title,...b.rows.map(row=>row.join(' · '))])].join('\n');
}
function excel(order,q,title,edition){
   // Keep untrusted labels in a single text cell, including leading spreadsheet operators.
   const cell=value=>String(value).replace(/[\r\n\t]/g,' ').replace(/^(?=\s*[=+@-])/,"'");
   const numeric=value=>model.quoteDecimal(value);
   validateCommercialDocument(q);
   const data=[[cell(title),edition],['Наименование','Ед.','Кол-во','Цена, ₽','Сумма, ₽'],
    ...q.rows.map(a=>[cell(a[0]),cell(a[1]),numeric(a[2]),numeric(a[3]),numeric(amount(a)/100)]),
    ...(q.discount?[['Скидка','','','',numeric(-q.discount)]]:[]),
    ['Итого','','','',numeric(q.total)]];
   if(q.vat)data.push(['В том числе НДС '+fmt(q.vat)+' %','','','',numeric(model.savedQuoteFinance(order,q,null).vat)]);
   return data.map(row=>row.join('\t')).join('\n');
}
function consolePanel(host,view,order,ctx){
 const add=(parent,tag,text)=>{
  const e=document.createElement(tag);if(text!=null)e.textContent=text;parent.append(e);return e;
 };
 const saved=order.quoteVersionsV1?.at(-1);
 const check=()=>{
  if(!host.isConnected||!ctx.fresh())throw Error('Карточка изменилась. Откройте заказ заново.');
 };
 const warning=(parent,text)=>{add(parent,'small',text).className='r04-attention';};
 if(view==='analysis'){
  const source=ctx.cost(),draft=model.draftQuote(order),q=draft||saved;
  const r=report({q,source,spec:ctx.measure(),sills:ctx.sills(),planOrder:order});
  const imported=order.fullReviewV1;
  const snap=imported?.typed?.finance;
  const prior=draft?saved:order.quoteVersionsV1?.at(-2)??saved;
  const packet=!snap&&prior?frozen(order,prior):null;
  const costOf=(a,key)=>model.calculationCostGroups(a).groups.find(g=>g.id===key)?.total;
  const values=(quote,src,result)=>({
   revenue:quote?cents(quote.total):null,
   materials:costOf(src,'materials'),wages:costOf(src,'labour'),
   commission:result?cents(result.fee):null,
   cost:result?.cost!=null?cents(result.cost)+cents(result.fee):null,
   profit:result?.profit!=null?cents(result.profit):null
  });
  const old=snap||values(prior,packet?.source,packet?.finance);
  const now=values(q,source,r.result);
  const label=snap?imported.sourceId:prior?'КП №'+prior.version:'База';
  const table=add(host,'table');table.setAttribute('aria-label','Сравнение расчётов, ₽');
  const head=table.createTHead().insertRow();
  for(const name of ['Показатель, ₽',label,'Сейчас'])add(head,'th',name).scope='col';
  const body=table.createTBody();
  const cell=v=>Number.isSafeInteger(v)?money(v/100).replace(/ ₽$/,''):'—';
  for(const [key,name] of [['revenue','Выручка'],['materials','Материалы'],['wages','Зарплата'],['commission','Комиссии'],['cost','Себестоимость'],['profit','Прибыль']]){
   const tr=body.insertRow();tr.dataset.metric=key;add(tr,'td',name);add(tr,'td',cell(old[key]));add(tr,'td',cell(now[key]));
  }
  if(!snap&&!packet)add(host,'small',prior?'По КП сохранена цена. Снимка затрат нет.':'Исходный снимок пока не сохранён.');
  if(r.incompleteCost||packet?.sourceReview?.incompleteCost)warning(host,'Себестоимость неполная. Прибыль и маржа предварительные.');
  const delta=Number.isSafeInteger(old.profit)&&Number.isSafeInteger(now.profit)?(now.profit-old.profit)/100:null;
  add(host,'small','Изменение прибыли');
  const output=add(host,'output',money(delta));output.dataset.negative=String(delta<0);
  const grid=add(host,'div');grid.className='r04-prices';
  const paid=q?model.quotePricingVolume(q,q.pricingVolumeV1,q.customerFormV1):{};
  const linear=paid.metres||(q?.rows.every(a=>metre(a[1]))?r.linear:null);
  for(const [caption,value] of [
   ['Цена за п.м. КП',rate(q?.total,linear)],
   ['Себестоимость за п.м. работ',rate(r.full,r.measured)],
   ['Прибыль за п.м. работ',rate(r.result?.profit,r.measured)],
   ['Маржа',r.result?.margin==null?'—':fmt(r.result.margin,2)+' %']
  ]){
   const item=add(grid,'div');add(item,'small',caption);add(item,'strong',value);
  }
  return;
 }
 // Only a fixed version can produce a final installer sheet. Drafts are always labelled.
 const q=saved||model.draftQuote(order);
 const edition=saved?'КП №'+saved.version:'Черновик КП';
 const status=document.createElement('small');status.setAttribute('role','status');
 const button=(parent,name,key,fn)=>{
  const b=add(parent,'button',name);b.type='button';b.dataset.action=key;
  b.onclick=async()=>{
   b.disabled=true;status.replaceChildren();
   try{check();await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}
  };
 };
 const copy=async(text,success)=>{
  try{await navigator.clipboard.writeText(text);status.textContent=success;}
  catch{
   status.textContent='Выделите текст и скопируйте вручную.';
   const field=add(status,'textarea');field.setAttribute('aria-label','Текст для копирования');field.readOnly=true;
   field.value=text;field.focus();field.select();
  }
 };
 const copyPlan=(parent,key)=>button(parent,'Копировать план для Alzex',key,()=>
  copy(planText(dossier(order,q,ctx)[6]),'План скопирован. Транзакции не созданы.'));
 if(view==='transactions'){
  if(!q){host.remove();return;}
  add(host,'summary','План для Alzex');
  const panel=add(host,'section');
  host.ontoggle=()=>{
   if(!host.open||panel.hasChildNodes())return;
   try{
    check();
    const doc=dossier(order,q,ctx)[6];
    add(panel,'small',edition+' · План за вычетом комиссий. Повторно их не списывайте.');
    for(const block of doc.blocks){
     if(block.text){if(!block.text.startsWith('Только ручной перенос'))add(panel,'small',block.text);continue;}
     add(panel,'h4',block.title);
     for(const [title,value] of block.rows){
      const p=add(panel,'p');add(p,'span',title);add(p,'strong',value);
     }
    }
    copyPlan(panel,'copy-plan');
    panel.append(status);
   }catch(error){warning(panel,error.message);}
  };
  return;
 }
 const source=order.fullReviewV1?.source;
 const download=(blob,name)=>{
  const a=add(host,'a');a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'_');
  a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 };
 if(q){
  const label=add(host,'label','Название коммерческого документа');
  const input=add(label,'input');input.value=q.project||order.name;input.maxLength=180;
  const title=()=>input.value.trim()||order.name;
  add(host,'small',edition+' · Название меняется только в выгрузке.');
  button(host,'Копировать счёт в Excel','excel',()=>{
   return copy(excel(order,q,title(),edition),'Строки КП скопированы. Счёт не выставлен.');
  });
  if(saved)button(host,'Монтажное задание и раскрой','installation',()=>{
   const doc=dossier(order,q,ctx)[4];doc.project=title();
   download(pdf(doc),edition+' — '+doc.title+'.pdf');status.textContent='Подготовлен PDF для монтажников.';
  });
  else add(host,'small','Зафиксируйте КП для выпуска задания монтажникам.');
 }else add(host,'small','Добавьте позиции КП для формирования счёта.');
 const packet=!source&&saved?frozen(order,saved):null;
 if(source||packet)button(host,'Исходный снимок '+(source?order.fullReviewV1.sourceId:edition),'snapshot',()=>{
  download(new Blob([JSON.stringify(source||packet,null,2)],{type:'application/json'}),'Снимок — '+(source?order.fullReviewV1.sourceId:edition)+'.json');
  status.textContent='Исходный снимок выгружен без изменений.';
 });
 if(q)copyPlan(host,'copy-alzex');
 host.append(status);
}
root.OtCalcPacket={excel,consolePanel,mount,snapshot,report,previous,live,dossier,pdf,archive,customerGeometry,jointCustomerGeometry};
})(globalThis);
