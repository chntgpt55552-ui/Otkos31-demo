/* One pointer edits one point. Scrolling the drawing and cancelled drags are read-only. */
(function(root){
'use strict';
function mount(host,nodes,onCommit){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 320 240');
 svg.setAttribute('aria-label','Контур проёма, размеры в миллиметрах');
 svg.classList.add('wm-contour');
 host.append(svg);
 let active=null,scale=1,tx=0,ty=0;
 function el(tag,attrs){
  const e=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  svg.append(e);return e;
 }
 function text(x,y,value,color){
  el('text',{x,y,fill:color,'font-size':15,'font-weight':600,'text-anchor':'middle',
   'dominant-baseline':'central','paint-order':'stroke',stroke:'#152022','stroke-width':4,'pointer-events':'none'}).textContent=value;
 }
 function draw(){
  svg.replaceChildren();
  if(!nodes.length){text(160,120,'Добавьте узлы контура','#ccd8d9');return;}
  const edges=nodes.map((a,i)=>{
   const b=nodes[(i+1)%nodes.length],c=Math.hypot(b.x-a.x,b.y-a.y),h=Math.abs(a.rise||0);
   const r=h&&c?c*c/(8*h)+h/2:0;
   const d='M'+a.x+' '+a.y+(r?' A'+r+' '+r+' 0 '+(h>c/2?1:0)+' '+(a.rise>0?1:0)+' ':' L')+b.x+' '+b.y;
   const edge=el('path',{d,fill:'none','vector-effect':'non-scaling-stroke',
    stroke:a.enabled===false?'#8b9b9e':'#edc586','stroke-width':a.enabled===false?1.5:3});
   if(a.enabled===false)edge.setAttribute('stroke-dasharray','5 5');
   return {edge,a,b,length:r?r*4*Math.atan2(2*h,c):c};
  });
  // Fit actual arcs, not just their end points. Keep the transform steady during a drag.
  if(!active){
   const b=svg.getBBox();
   scale=Math.min(226/Math.max(1,b.width),166/Math.max(1,b.height));
   tx=160-(b.x+b.width/2)*scale;ty=120-(b.y+b.height/2)*scale;
  }
  const X=x=>x*scale+tx,Y=y=>y*scale+ty;
  for(const {edge,a,b,length} of edges){
   edge.setAttribute('transform','translate('+tx+' '+ty+') scale('+scale+')');
   if(a.enabled===false||!length)continue;
   const p=edge.getPointAtLength(edge.getTotalLength()/2);
   const side=Math.abs(b.y-a.y)>Math.abs(b.x-a.x);
   const x=X(p.x),y=Y(p.y);
   text(x+(side?(x<160?-28:28):0),y+(side?0:y<120?-15:15),Math.round(length),'#f9dfae');
  }
  nodes.forEach((n,i)=>{
   const x=X(n.x),y=Y(n.y);
   el('circle',{cx:x,cy:y,r:10,fill:active?.i===i?'#edc586':'#315d61',stroke:'#daf0e9','stroke-width':2});
   text(x+(x<160?-21:21),y+(y<120?-12:12),'Т'+(i+1),'#ddf0ec');
   const target=el('circle',{cx:x,cy:y,r:29,fill:'transparent','data-node':i+1});
   target.style.cssText='touch-action:none;cursor:grab';
   // Prevent the browser treating a completed node drag as a fling and swallowing the next tap.
   target.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
   target.onpointerdown=e=>{
    if(active||e.button!==0)return;
    e.preventDefault();
    active={i,x:n.x,y:n.y,cx:e.clientX,cy:e.clientY,id:e.pointerId,ratio:scale*svg.getScreenCTM().a};
    svg.setPointerCapture(e.pointerId);
   };
  });
 }
 svg.onpointermove=e=>{
  if(!active||active.id!==e.pointerId)return;
  const {i,x,y,cx,cy,ratio}=active,dx=e.clientX-cx,dy=e.clientY-cy;
  if(!active.moved&&Math.hypot(dx,dy)<5)return;
  active.moved=true;
  nodes[i].x=Math.round(x+dx/ratio);nodes[i].y=Math.round(y+dy/ratio);draw();
 };
 function finish(e,cancel){
  if(!active||e.pointerId!==active.id)return;
  const {i,x,y}=active;active=null;
  if(cancel)Object.assign(nodes[i],{x,y});
  draw();
  if(x!==nodes[i].x||y!==nodes[i].y)onCommit?.({i,x,y});
 }
 svg.onpointerup=e=>finish(e,false);
 svg.onpointercancel=svg.onlostpointercapture=e=>finish(e,true);
 svg.refresh=draw;draw();
 return svg;
}
root.OtContourEditor={mount};
})(globalThis);
