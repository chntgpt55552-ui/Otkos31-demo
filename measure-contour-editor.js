/* A gesture previews one change. The measurement itself changes only on a valid release. */
(function(root){
'use strict';
function mount(host,nodes,onCommit,{onError,onEdit,onPreview}={}){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 320 240');
 svg.setAttribute('aria-label','Контур проёма, размеры в миллиметрах');
 svg.classList.add('wm-contour');
 host.append(svg);
 let active=null,scale=1,tx=0,ty=0,laidOut=false;
 function el(tag,attrs){
  const e=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  svg.append(e);return e;
 }
 function text(x,y,value,color){
  el('text',{x,y,fill:color,'font-size':15,'font-weight':600,'text-anchor':'middle',
   'dominant-baseline':'central','paint-order':'stroke',stroke:'#152022','stroke-width':4,'pointer-events':'none'}).textContent=value;
 }
 function draw(points=nodes){
  svg.replaceChildren();
  if(!points.length){text(160,120,'Добавьте узлы контура','#ccd8d9');return;}
  const edges=points.map((a,i)=>{
   const b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,c=Math.hypot(dx,dy),h=Math.abs(a.rise||0);
   const r=h&&c?c*c/(8*h)+h/2:0;
   const d='M'+a.x+' '+a.y+(r?' A'+r+' '+r+' 0 '+(h>c/2?1:0)+' '+(a.rise>0?1:0)+' ':' L')+b.x+' '+b.y;
   const edge=el('path',{d,fill:'none','vector-effect':'non-scaling-stroke',
    stroke:a.enabled===false?'#8b9b9e':'#edc586','stroke-width':a.enabled===false?1.5:3});
   if(a.enabled===false)edge.setAttribute('stroke-dasharray','5 5');
   // The signed rise runs along the chord normal, including for sloping sides and major arcs.
   return {i,edge,a,b,nx:dy/c,ny:-dx/c,length:r?r*4*Math.atan2(2*h,c):c};
  });
  // Fit actual arcs, not just their end points. Keep the transform steady during a drag.
  if(!active){
   const b=svg.getBBox();
   laidOut=svg.getClientRects().length>0;
   scale=Math.min(226/Math.max(1,b.width),166/Math.max(1,b.height));
   tx=160-(b.x+b.width/2)*scale;ty=120-(b.y+b.height/2)*scale;
  }
  const X=x=>x*scale+tx,Y=y=>y*scale+ty,grips=[];
  for(const {i,edge,a,b,nx,ny,length} of edges){
   edge.setAttribute('transform','translate('+tx+' '+ty+') scale('+scale+')');
   if(a.enabled===false||!length)continue;
   const h=a.rise||0,x=X((a.x+b.x)/2+nx*h),y=Y((a.y+b.y)/2+ny*h);
   const side=Math.abs(b.y-a.y)>Math.abs(b.x-a.x);
   text(x+(side?(x<160?-30:30):0),y+(side?0:y<120?-20:20),Math.round(length),'#f9dfae');
   // Keep path elements exclusive to measured edges, including when comparing the drawing with the PDF.
   el('polygon',{points:[x,y-10,x+10,y,x,y+10,x-10,y].join(' '),'aria-hidden':'true',fill:active?.i===i&&active.arc?'#fff':'#edc586',stroke:'#152022','stroke-width':2});
   grips.push({i,x,y,arc:true,nx,ny});
  }
  points.forEach((n,i)=>{
   const x=X(n.x),y=Y(n.y);
   el('circle',{cx:x,cy:y,r:10,fill:active?.i===i&&!active.arc?'#edc586':'#315d61',stroke:'#daf0e9','stroke-width':2});
   text(x+(x<160?-21:21),y+(y<120?-12:12),'Т'+(i+1),'#ddf0ec');
   grips.push({i,x,y,arc:false});
  });
  for(const grip of grips){
   const {i,x,y,arc}=grip;
   const target=el('circle',{cx:x,cy:y,r:29,fill:'transparent',[arc?'data-arc':'data-node']:i+1,
    tabindex:0,role:'button','aria-label':(arc?'Подъём дуги от Т':'Координаты Т')+(i+1)});
   target.style.cssText='touch-action:none;cursor:grab';
   target.onkeydown=e=>{
    if(!active&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onEdit?.(i,arc?'rise':'x');}
   };
   target.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
   target.onpointerdown=e=>{
    if(active||e.button!==0||!e.isPrimary)return;
    const ctm=svg.getScreenCTM();
    if(!ctm||!(ctm.a>0))return;
    e.preventDefault();
    // Where two finger targets overlap, use the closest visible marker.
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(ctm.inverse());
    const dist=g=>Math.hypot(p.x-g.x,p.y-g.y);
    const nearest=grips.reduce((a,b)=>dist(b)<dist(a)?b:a,grip);
    active={...nearest,cx:e.clientX,cy:e.clientY,id:e.pointerId,ratio:scale*ctm.a};
    svg.setPointerCapture(e.pointerId);
   };
  }
 }
 function update(e){
  const {i,cx,cy,ratio,nx,ny,arc}=active,dx=e.clientX-cx,dy=e.clientY-cy;
  if(!active.moved&&Math.hypot(dx,dy)<5)return;
  active.moved=true;
  const n=nodes[i];
  if(arc){
   const rise=(n.rise||0)+(dx*nx+dy*ny)/ratio;
   // Allow a curved side to be straightened without hitting a single pixel.
   active.change={rise:Math.abs(rise*ratio)<3?0:Math.round(rise)};
  }else{
   active.change={x:n.x+Math.round(dx/ratio),y:n.y+Math.round(dy/ratio)};
  }
 }
 function preview(){
  const points=nodes.slice();
  points[active.i]={...points[active.i],...active.change};
  return points;
 }
 svg.onpointermove=e=>{
  if(!active||active.id!==e.pointerId)return;
  update(e);
  if(!active.moved)return;
  draw(preview());
  const {i,arc,change}=active;
  onPreview?.((arc?'Дуга от Т'+(i+1)+' · подъём '+change.rise:'Т'+(i+1)+' · X '+change.x+' · Y '+change.y)+' мм');
 };
 function finish(e,cancel){
  if(!active||e.pointerId!==active.id)return;
  if(!cancel)update(e);
  const {i,arc,moved,change}=active;
  const points=preview();
  active=null;
  onPreview?.('');
  if(cancel){draw();return;}
  if(!moved){onEdit?.(i,arc?'rise':'x');return;}
  const n=nodes[i],before=arc?{i,rise:n.rise}:{i,x:n.x,y:n.y};
  if(Object.keys(change).every(k=>(n[k]??0)===change[k])){draw();return;}
  const r=svg.getBoundingClientRect();
  try{
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)throw Error('Палец вышел за сетку');
   if(points.length>=3)root.OtCustomContour.contour(points);
  }catch(err){
   draw();onError?.(err.message+'. Сдвиг отменён.');return;
  }
  Object.assign(n,change);
  draw();onCommit?.(before);
 }
 svg.onpointerup=e=>finish(e,false);
 svg.onpointercancel=svg.onlostpointercapture=e=>finish(e,true);
 // Opening a details element and the first animation frame can both run
 // after pointerdown. Only a drawing mounted while hidden needs a new fit.
 svg.ensureLayout=()=>{
  if(!laidOut&&!active&&svg.isConnected&&svg.getClientRects().length)draw();
 };
 svg.refresh=()=>{
  if(active){active=null;onPreview?.('');}
  draw();
 };
 draw();
 return svg;
}
root.OtContourEditor={mount};
})(globalThis);
