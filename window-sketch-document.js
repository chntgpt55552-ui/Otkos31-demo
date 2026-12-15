/* OTKOS31 UX-04: read-only SVG measurement document. No order writes. */
(function(root){
'use strict';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function group(windows){
 if(!Array.isArray(windows))throw Error('Ожидается список окон');
 const out=new Map();
 let total=0;
 for(const w of windows){
  const width=Number(w.width),height=Number(w.height),depth=Number(w.depth),quantity=Number(w.quantity??1);
  if(![width,height,depth,quantity].every(Number.isFinite)||![width,height,depth].every(n=>n>0)||!Number.isSafeInteger(quantity)||quantity<1)throw Error('Некорректный размер или количество');
  total+=quantity;
  if(!Number.isSafeInteger(total))throw Error('Слишком много окон');
  const key=JSON.stringify([height,width,depth]),prev=out.get(key);
  if(prev)prev.quantity+=quantity;else out.set(key,{height,width,depth,quantity});
 }
 return [...out.values()];
}
const unit=n=>n%100>=11&&n%100<=14?'окон':n%10===1?'окно':[2,3,4].includes(n%10)?'окна':'окон';
const fmt=n=>String(n).replace('.',',');
const u=n=>Math.round(n*1000)/1000;
const ink='#141b20';
const line=(d,weight=1.5,color=ink)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${weight}"/>`;
const label=(x,y,s,size=24,bold=false,max=Infinity,anchor='middle')=>{
 const font=Math.min(size,max/(String(s).length*.78));
 return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${u(font)}"${bold?' font-weight="bold"':''}>${esc(s)}</text>`;
};
const defs=`<defs>
 <linearGradient id="glass" x2="0.7" y2="1"><stop stop-color="#dfedf8"/><stop offset="1" stop-color="#abd4ef"/></linearGradient>
 <linearGradient id="lintel" x2="0" y2="1"><stop stop-color="#f8f8f8"/><stop offset="1" stop-color="#c5c8cb"/></linearGradient>
 <linearGradient id="jamb"><stop stop-color="#fdfdfd"/><stop offset="1" stop-color="#dfe1e3"/></linearGradient>
 <linearGradient id="base" x2="0" y2="1"><stop stop-color="#e4e6e8"/><stop offset="1" stop-color="#fff"/></linearGradient>
 <pattern id="wall" patternUnits="userSpaceOnUse" width="12" height="12"><path d="M0 12L12 0" fill="none" stroke="#828b92" stroke-width="1.25"/></pattern>
</defs>`;
// Draw explicit arrowheads for consistent output in viewers without SVG markers.
function dim(a,b,c,datum,s,{vertical=false,above=false,size=22,max=116}={}){
 const run=b-a,dir=datum<c?1:-1,head=Math.min(run/3,size*.49),half=head*.31;
 const axis=vertical?` transform="translate(0 ${a+b}) rotate(-90)"`:'';
 const ends=`M${a} ${c}l${head} ${half}v${-2*half}Z M${b} ${c}l${-head} ${half}v${-2*half}Z`;
 return `<g${axis}>`+line(`M${a} ${datum}V${c+dir*7}M${b} ${datum}V${c+dir*7}`,1.1)+
  line(`M${a} ${c}H${b}`,1.65)+`<path d="${ends}"/>`+
  label((a+b)/2,c+(above?-10:size+6),s,size,false,max)+'</g>';
}
// Height and width describe the opening. The reveal, frame and sashes are illustrative.
function front(x,y,w,h,large=false){
 const z=Math.min(w,h),reveal=u(z*.11),frame=u(z*.052);
 const a=reveal,b=u(w-a),c=u(h-a),middle=u(w/2),top=u(a+frame);
 const outer=large?2.45:1.75,stroke=large?1.5:1.1;
 let s=`<g transform="translate(${x} ${y})" stroke="${ink}" stroke-width="${stroke}" stroke-linejoin="round">
 <rect data-part="opening" width="${w}" height="${h}" fill="url(#jamb)"/>
 <path d="M0 0H${w}L${b} ${a}H${a}Z" fill="url(#lintel)"/>
 <path d="M0 ${h}H${w}L${b} ${c}H${a}Z" fill="url(#base)"/>
 <path d="M${a} ${a}H${b}V${c}H${a}Z" fill="#fafbfc"/>
 <path d="M${middle} ${a}V${c}M${a} ${a}L${top} ${top}M${b} ${a}l${-frame} ${frame}M${a} ${c}l${frame} ${-frame}M${b} ${c}l${-frame} ${-frame}" fill="none" stroke="#90969b" stroke-width=".85"/>`;
 const paneW=u(middle-a-frame*2),paneH=u(h-top*2);
 for(const left of [top,u(middle+frame)]){
  s+=`<g transform="translate(${left} ${top})"><rect width="${paneW}" height="${paneH}" fill="url(#glass)"/>`+
   `<path fill="#fff" opacity=".34" stroke="none" d="M0 ${u(.48*paneH)}L${u(.76*paneW)} 0H${u(.97*paneW)}L0 ${u(.61*paneH)}Z M${u(.35*paneW)} ${u(.45*paneH)}L${paneW} ${u(.04*paneH)}V${u(.09*paneH)}L${u(.35*paneW)} ${u(.5*paneH)}Z"/></g>`;
 }
 if(z>=55){
  s+=`<g transform="translate(${u(middle+frame*.46)} ${u(h/2)}) scale(${u(z/300)})" fill="white" stroke-width="1.5"><rect x="-3.6" y="-15" width="7.2" height="30" rx="3"/><rect x="-1.9" y="-11" width="3.8" height="34" rx="2" fill="#e1e2e4"/></g>`;
 }
 return s+`<rect width="${w}" height="${h}" fill="none" stroke-width="${outer}"/></g>`;
}
function section(x,y,width,height){
 const frame=width-24,glass=frame+10,bottom=height-45;
 return `<g data-view="section" transform="translate(${x} ${y})" stroke="${ink}" stroke-width="1.6">
 <path d="M0 0H${width}V79H${glass}V65L0 27Z M0 ${height}H${width}V${height-79}H${glass}V${height-65}L0 ${bottom+18}Z" fill="url(#wall)" stroke="none"/>
 <path d="M0 45L${frame} 79V${height-79}L0 ${bottom}V${bottom+18}L${glass} ${height-65}V65L0 27Z" fill="#e9ebed"/>
 <rect x="${frame}" y="79" width="24" height="${height-158}" fill="#f3f5f6"/>
 <path d="M${glass} 104h6v${height-208}h-6Z" fill="#cfe6f5"/>
 <path d="M0 0V${height}M${width} 0V${height}M${frame} 104h24M${frame} ${height-104}h24" stroke-width="2.1" fill="none"/>
 </g>`+dim(x,x+width,y+height+15,y+height+3,'Глубина (Г)',{size:25,max:205});
}
function mainView(t){
 const scale=Math.min(424/t.width,372/t.height,Number.MAX_VALUE);
 const w=u(t.width*scale),h=u(t.height*scale),x=u(296-w/2),y=u(363-h/2);
 return '<g data-view="front">'+front(x,y,w,h,true)+
  dim(x,x+w,y-26,y-3,'Ширина (Ш)',{above:true,size:28,max:395})+
  dim(y,y+h,x-28,x-3,'Высота (В)',{vertical:true,above:true,size:28,max:385})+'</g>'+
  section(574,158,98,377);
}
const tableW=776;
function table(types,total,x,y,rowHeight){
 const cols=[0,72,253,434,615,tableW],headings=['№','Высота, мм','Ширина, мм','Глубина, мм','Кол-во'];
 const height=(types.length+2)*rowHeight,foot=height-rowHeight;
 const cell=(i,r,v,bold)=>label((cols[i]+cols[i+1])/2,rowHeight*(r+.5)+8,v,bold?24:25,bold,cols[i+1]-cols[i]-12);
 let s=`<g data-view="table" transform="translate(${x} ${y})">`+
  `<rect width="${tableW}" height="${rowHeight}" fill="#e9ebed"/><rect y="${foot}" width="${tableW}" height="${rowHeight}" fill="#edf3f7"/>`+
  `<rect width="${tableW}" height="${height}" fill="none" stroke="#60686c" stroke-width="1.4"/>`;
 for(const v of cols.slice(1,-1))s+=line('M'+v+' 0V'+(v===615?height:foot),1.2,'#81888c');
 for(let i=1;i<types.length+2;i++)s+=line('M0 '+i*rowHeight+'H'+tableW,1.2,'#81888c');
 s+=headings.map((v,i)=>cell(i,0,v,true)).join('');
 types.forEach((t,i)=>{s+=[i+1,fmt(t.height),fmt(t.width),fmt(t.depth),t.quantity].map((v,j)=>cell(j,i+1,v,false)).join('');});
 return s+label(22,foot+rowHeight/2+8,'Итого',25,true,200,'start')+cell(4,types.length+1,total,true)+'</g>';
}
function tile(t,i,top,scale){
 const col=24+(i%4)*372,row=top+Math.floor(i/4)*340;
 const w=u(t.width*scale),h=u(t.height*scale),x=u(202-w/2),y=u(153-h/2);
 return `<g data-type="${i+1}" transform="translate(${col} ${row})">
 <rect x="57" y="0" width="258" height="41" rx="9" fill="#d9eafa"/>`+
 label(186,28,'Тип '+(i+1)+' — '+t.quantity+' шт.',24,true,246)+
 front(x,y,w,h)+dim(y,y+h,x-20,x-3,fmt(t.height)+' мм',{above:true,vertical:true,size:20,max:164})+
 dim(x,x+w,y+h+16,y+h+3,fmt(t.width)+' мм',{size:20,max:205})+
 label(186,320,'Г = '+fmt(t.depth)+' мм',22,false,325)+'</g>';
}
function render(windows,title='Эскиз замера'){
 const types=group(windows),total=types.reduce((n,w)=>n+w.quantity,0);
 const caption=String(title).replace(/[\u0000-\u001f\ufffe\uffff]/g,' ').trim();
 const quantity=total+' '+unit(total);
 const heading=caption===quantity?quantity:caption+' — '+quantity;
 const step=types.length<=4?60:types.length<=6?51:44;
 const top=Math.max(684,165+step*(types.length+2)+111),height=top+Math.ceil(types.length/4)*340+62;
 const scale=types.reduce((k,t)=>Math.min(k,278/t.width,184/t.height),Number.MAX_VALUE);
 let s='<rect width="100%" height="100%" fill="white"/>'+defs+
  `<g font-family="Arial, Liberation Sans, sans-serif" fill="${ink}">`+
  label(40,65,heading,52,true,1456,'start')+
  label(724,131,'Типоразмеры окон',36,true,tableW,'start');
 if(types.length)s+=mainView(types[0]);
 s+=table(types,total,724,165,step);
 s+=label(40,top-29,'Схемы по типам',35,true,810,'start');
 types.forEach((t,i)=>{s+=tile(t,i,top,scale);});
 s+=line('M40 '+(height-55)+'H1496',1.2,'#b7c3ca')+
  label(40,height-21,'Размеры в мм. Створки показаны условно.',20,false,840,'start')+
  label(1496,height-21,'ОТКОС31',20,true,240,'end')+'</g>';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="${height}" viewBox="0 0 1536 ${height}" role="img" aria-label="${esc(heading)}">${s}</svg>`;
}
const api={groupWindowTypes:group,renderWindowSketchSvg:render};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.OtWindowSketchDocument=api;
})(globalThis);
