/* DEV-UX-001 / UX-02: opt-in, presentation-only order list adjustments.
 * Keeps all filters, data attributes, finance calculations and handlers untouched.
 * Enable together with UX-01 after atomic PWA update and mobile acceptance.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.OtMobileUXOrders=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 function install(doc){
  if(!doc||!doc.head||!doc.getElementById('orders-screen'))throw Error('Orders screen unavailable');
  if(doc.getElementById('ot-ux-orders-style'))return {installed:false,destroy:()=>{}};
  const style=doc.createElement('style');style.id='ot-ux-orders-style';
  style.textContent=`@media(max-width:430px){
#orders-screen{background:#111314;color:#f0f0f0;min-width:0;max-width:100%;overflow-x:clip}
#orders-screen .ot-orders-dashboard{background:#202425;border:1px solid #383b3c;border-radius:12px;padding:12px}
#orders-screen .ot-orders-heading{color:#f0f0f0}
#orders-screen .ot-orders-counter{color:#dcb477}
#orders-screen .ot-orders-stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#orders-screen .ot-orders-stats>*{min-width:0;overflow-wrap:anywhere}
#orders-screen .ot-orders-filters{grid-template-columns:repeat(2,minmax(0,1fr));min-width:0}
#orders-screen .ot-orders-filters>*{min-width:0}
#orders-screen .ot-orders-filters select,#orders-screen .ot-orders-filters input{max-width:100%;min-width:0}
#orders-screen [data-orders-open]{min-height:48px;overflow-wrap:anywhere}
#orders-screen .ot-independent-status summary,#orders-screen .ot-status-filter select{min-height:48px}
#orders-screen .ot-view-group{min-width:0;max-width:100%}
}`;
  doc.head.append(style);
  return {installed:true,destroy:()=>style.remove()};
 }
 return {install};
});
