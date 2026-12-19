/* DEV-UX-001 / UX-02. Scoped presentation for the order list. */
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
  style.textContent=`
#orders-screen{background:#111314;color:#f0f0f0;min-width:0;max-width:100%}
#orders-screen .ot-view-group{min-width:0;max-width:100%;overflow-wrap:anywhere}
/* One set of order controls. The period is shared with the journal. */
#orders-screen .az-body{padding:5px 10px calc(88px + env(safe-area-inset-bottom,0px))}
#orders-screen .ot-original-header{background:transparent;padding:0}
#orders-screen .ot-list-heading{display:flex;align-items:center;gap:9px;min-height:48px;flex-wrap:wrap}
#orders-screen .ot-list-heading .ot-original-title{font:650 22px/1.2 system-ui;margin:0}
#orders-screen .ot-list-heading .ot-original-counter{font:600 13px/1.6 system-ui;color:#e5b970;background:#2c2821;border-radius:12px;padding:0 8px;margin:0}
#orders-screen .ot-sample-order{margin-left:auto;max-width:100%;text-align:right}
#orders-screen .ot-sample-order .az-btn{font:500 13px system-ui;min-height:48px;border:0;background:transparent;color:#e5b970!important;padding:0 5px}
#orders-screen .ot-sample-order [role=status]:not(:empty){text-align:left;color:#ffb6ac;margin:0 0 8px}
#orders-screen #ot-v62-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-radius:14px;background:#1d2122;gap:0;margin:3px 0 9px;overflow:hidden;font-variant-numeric:tabular-nums}
#orders-screen #ot-v62-summary .ot-v62-box{background:transparent;border:none;border-radius:0;padding:9px 12px}
#orders-screen #ot-v62-summary .ot-v62-box:first-child{border-right:1px solid #333a3a}
#orders-screen #ot-v62-summary .wide{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 6px;align-items:center;border-top:1px solid #333a3a}
#orders-screen #ot-v62-summary small{color:#c1cac8;font-size:13px;margin:0 0 2px}
#orders-screen #ot-v62-summary strong{font:650 clamp(16px,5vw,20px)/1.3 system-ui}
#orders-screen #ot-v62-summary .wide small{flex:1 1 95px;margin:0}
#orders-screen #ot-v62-summary .ot-v62-note{flex-basis:100%;color:#c3b38f;font-size:12px;margin:3px 0 0}
#orders-screen #ot-v62-summary summary{cursor:pointer;list-style:none;padding:5px 0}
#orders-screen #ot-v62-summary summary:after{content:"⌄";color:#e5b970;margin-left:7px}
#orders-screen #ot-v62-summary details[open] summary:after{content:"⌃"}
#orders-screen .ot-list-actions,#orders-screen .ot-list-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:start}
#orders-screen .ot-list-actions{margin-bottom:6px;grid-template-columns: minmax(0,1fr) minmax(0,1.18fr)}
#orders-screen .ot-list-actions>*,#orders-screen .ot-list-controls>*{min-width:0;background:#1d2122;border-radius:11px;padding:0!important;margin:0!important}
#orders-screen .ot-list-actions .ot-create-menu{background:#e5b970;color:#19170f}
#orders-screen .ot-list-actions .ot-create-menu[open]{background:#1d2122;color:#e5b970;grid-column:1/-1}
#orders-screen .ot-list-actions:has(details[open]) #ot-orders-import{grid-column:1/-1}
#orders-screen .ot-list-actions .ot-native-orders-actions{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));padding:0 6px 6px;margin:0;gap:5px}
#orders-screen .ot-list-actions .ot-native-orders-actions button{width:100%;min-height:48px!important;overflow-wrap:anywhere;font:500 13px/1.3 system-ui;color:#e9edeb;background:#262b2c;border:0}
#orders-screen .ot-list-actions #ot-create-measure{color:#e5b970}
#orders-screen .ot-list-actions>details>summary,#orders-screen .ot-list-controls>details>summary,#orders-screen #ot-orders-import{display:flex;align-items:center;justify-content:center;gap:7px;min-height:48px;cursor:pointer;font:550 14px/1.25 system-ui;padding:6px!important;overflow-wrap:anywhere}
#orders-screen #ot-orders-import{border:1px solid #675a40;color:#e5b970}
#orders-screen .ot-list-actions svg,#orders-screen .ot-orders-search svg{stroke:currentColor;stroke-width:1.75;fill:none;stroke-linecap:round;stroke-linejoin:round;width:18px;height:18px;flex-shrink:0}
#orders-screen .ot-list-actions>details>summary:before,#orders-screen .ot-list-controls>details>summary:before{display:none}
#orders-screen .ot-list-actions>details>summary:after,#orders-screen .ot-list-controls>details>summary:after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:-3px 1px 0 2px;flex-shrink:0}
#orders-screen .ot-list-actions>details[open]>summary:after,#orders-screen .ot-list-controls>details[open]>summary:after{transform:rotate(225deg);margin-top:4px}
#orders-screen .ot-list-controls{position:relative;margin:0 0 9px;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}
#orders-screen .ot-list-controls .ot-independent-date{position:static}
#orders-screen .ot-list-controls .ot-datebar{position:static;margin:0;background:transparent;border:0;min-height:48px}
#orders-screen .ot-list-controls .ot-datebar>button{min-height:48px;height:auto;padding:3px}
#orders-screen .ot-list-controls .ot-date-nav{flex:0 0 43px}
#orders-screen .ot-list-controls .ot-date-title{font:500 13px/1.25 system-ui;overflow-wrap:anywhere}
#orders-screen .ot-list-controls .ot-date-title:before{display:none}
#orders-screen .ot-list-controls .ot-date-pop{top:50px;left:0;width:min(330px,100%);border-radius:12px;max-height:55dvh;overflow-y:auto;overscroll-behavior:contain}
#orders-screen .ot-list-controls .ot-date-pop:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#orders-screen .ot-list-controls .ot-date-pop button{min-height:48px;font-size:14px}
#orders-screen .ot-date-pop [data-date-mode=custom],#orders-screen .ot-date-pop .ot-date-custom{grid-column:1/-1}
#orders-screen .ot-date-pop .ot-date-custom[hidden]{display:none}
#orders-screen .ot-list-controls>details[open],#orders-screen .ot-list-controls:has(.ot-unified-filters[open]) .ot-independent-date{grid-column:1/-1}
#orders-screen .ot-list-controls:has(.ot-unified-filters[open]) .ot-orders-search{grid-column:1/-1}
#orders-screen .ot-list-controls .ot-orders-search{background:#1d2122!important;margin:0!important;padding:0 0 0 10px!important;gap:5px}
#orders-screen .ot-list-controls .ot-orders-search input{font:400 14px/1.2 system-ui!important;color:#fff;min-height:48px;min-width:0;padding:0 3px!important;background:transparent!important;border:0!important}
#orders-screen #ot-orders-query::-webkit-search-cancel-button{display:none}
#orders-screen #ot-orders-query::placeholder{color:#b6c0bf}
#orders-screen #ot-clear-query{min-width:43px;min-height:48px;border:0;color:#ddd;background:transparent;font-size:21px}
#orders-screen #ot-filter-caption.has-selected,#orders-screen .ot-list-controls>details[open]>summary{color:#e5b970}
#orders-screen #ot-status-chips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#orders-screen #ot-status-chips button{min-height:48px;overflow-wrap:anywhere;font-size:13px}
#orders-screen .ot-status-strip .ot-status-filter{padding:0 8px 8px}
#orders-screen .ot-list-controls .ot-orders-filters{background:transparent;padding:0 3px 8px}
#orders-screen .ot-list-controls .ot-orders-filters label:has(#ot-archive-filter){grid-column:1/-1}
#orders-screen .ot-list-controls .ot-orders-filters label:not(:has(#ot-orders-month)){display:grid!important;min-width:0;gap:5px;color:#c1cac8!important;font-size:12px!important}
#orders-screen .ot-list-controls .ot-orders-filters select,#orders-screen .ot-list-controls .ot-orders-filters input{min-height:46px;min-width:0;width:100%;background:#272c2d!important;font-size:14px!important}
#orders-screen .ot-filter-footer{display:flex;gap:6px;padding:3px}
#orders-screen .ot-filter-footer button{font:550 13px/1.25 system-ui;min-height:48px;flex:1;background:#292e2f;color:#eee;border-radius:9px;border:none}
#orders-screen #ot-filters-done{background:#e5b970;color:#19170f}
#orders-screen #ot-clear-filters:disabled{color:#929897}
#orders-screen #ot-project-fab,#orders-screen #ot-project-fab img{height:56px!important;width:56px!important}
/* Keep the seasonal shortcut fixed at bottom right. Reserve its own hit area
   beside the four module links, outside the scrolling archive column. */
body:has(#orders-screen:not([hidden])) #ot-module-nav:has([data-module=orders][aria-current=true]){
 padding-right:68px;min-height:60px;background:#141718
}
body:has(#ot-module-nav [data-module=orders][aria-current=true]) #orders-screen #ot-project-fab{
 right:6px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:9001;opacity:1
}
body:has(#ot-module-nav [data-module=orders]:not([aria-current=true])) #orders-screen #ot-project-fab,
body:has(#ot-ux-more-menu:not([hidden])) #orders-screen #ot-project-fab{visibility:hidden}
body:has(#orders-screen:not([hidden])) #ot-module-nav [data-module=orders][aria-current=true]{color:#e5b970}
#orders-screen .ot-list-controls :focus-visible,#orders-screen .ot-list-actions :focus-visible,#orders-screen #orders-tree :focus-visible{outline:2px solid #e5b970;outline-offset:-2px}
#orders-screen #orders-tree .az-project{border-radius:11px;background:#1b1e1f;margin:6px 0}
#orders-screen #orders-tree .az-project-head{gap:0;padding-right:2px;border-color:#303637}
#orders-screen #orders-tree .az-project-title{min-height:48px;overflow-wrap:anywhere;padding-inline:3px}
#orders-screen #orders-tree .az-project-title small{font-size:12px;color:#acb6b5;margin-top:3px}
#orders-screen #orders-tree .az-project-title strong{font:600 15px/1.3 system-ui}
#orders-screen #orders-tree .ot-row-metrics{font:400 12px/1.3 system-ui;gap:2px 9px}
#orders-screen #orders-tree .ot-progress-line{display:flex;align-items:center;gap:9px;margin-top:5px}
#orders-screen #orders-tree .ot-progress-line>*{margin:0}
#orders-screen #orders-tree .ot-row-progress{flex:1}
#orders-screen #orders-tree .az-side{display:grid;place-items:center;min-height:48px;min-width:46px;padding:0;color:#c5cecd}
#orders-screen #orders-tree .az-side.az-active{color:#e5b970}
#orders-screen #orders-tree [data-archive-order]{font-size:19px;color:#a6afaf}
#orders-screen #orders-tree .ot-empty-tree-slot{display:none}
#orders-screen #orders-tree [data-orders-kids]{margin-left:-7px}
@media(min-width:560px){
 #orders-screen .ot-list-actions .ot-native-orders-actions{grid-template-columns:repeat(3,minmax(0,1fr))}
 #orders-screen .ot-list-controls:not(:has(details[open])){grid-template-columns:minmax(180px,1fr) 1.4fr .8fr}
}
/* Orders workspace. Keep date, search and the shared filter controls mounted. */
#orders-screen .az-body{max-width:880px;margin:auto;padding-inline:12px}
#orders-screen .ot-original-header{display:contents}
#orders-screen .az-body{display:grid;grid-template-columns:1fr auto;align-content:start;align-items:center}
#orders-screen .az-body>*{grid-column:1/-1;min-width:0}
#orders-screen .ot-list-heading{grid-column:1;grid-row:1;gap:7px;min-width:0}
#orders-screen .ot-list-heading .ot-original-title{font-size:23px;letter-spacing:-.7px}
#orders-screen .ot-list-actions{grid-column:2;grid-row:1;grid-template-columns:auto 46px;gap:7px;margin:6px 0}
#orders-screen .ot-list-actions .ot-create-menu{border-radius:24px;padding-inline:7px!important}
#orders-screen .ot-list-actions #ot-orders-import{border-radius:50%;border:1px solid #49504e}
#orders-screen #ot-orders-import span{display:none}
#orders-screen .ot-list-actions:has(details[open]){grid-column:1/-1;grid-row:2;grid-template-columns:1fr}
#orders-screen .ot-list-actions:has(details[open]) #ot-orders-import{border-radius:14px}
#orders-screen .ot-list-actions:has(details[open]) #ot-orders-import span{display:inline}
#orders-screen #ot-v62-summary{grid-column:1/-1;background:linear-gradient(115deg,#20322f,#1a2325);border:1px solid #30403e;border-radius:19px;margin:4px 0 10px}
#orders-screen #ot-v62-summary .ot-v62-box{padding:10px 12px}
#orders-screen #ot-v62-summary .ot-v62-box:not(.wide) strong{font-size:clamp(17px,5.45vw,23px);letter-spacing:-.6px}
#orders-screen #ot-v62-summary .wide{padding-block:8px;background:#ffffff05}
#orders-screen #ot-v62-summary .wide strong{font-size:16px}
#orders-screen #ot-v62-summary .ot-v62-note{font-size:11px;color:#b1bfbd}
#orders-screen .ot-list-controls{gap:4px 8px;margin-bottom:1px}
#orders-screen .ot-list-controls:not(:has(details[open])){grid-template-columns:minmax(180px,1fr) 1.4fr .8fr}
#orders-screen .ot-list-controls>.ot-independent-date{background:none}
#orders-screen .ot-list-controls>.ot-orders-search,#orders-screen .ot-list-controls>.ot-unified-filters{border-radius:15px}
/* A single status strip. The expanded list replaces the shortcuts and
   keeps the same select/filters even for refusal, closure and older orders. */
#orders-screen .ot-status-strip{display:flex;align-items:center;margin:3px 0 5px;border-bottom:1px solid #313735}
#orders-screen .orders-quick{display:flex;flex:1;justify-content:space-between}
#orders-screen .ot-status-strip .ot-independent-status{margin:0!important;padding:0!important;background:none;min-width:48px}
#orders-screen .ot-status-strip #ot-status-summary{display:flex;min-width:48px!important;cursor:pointer;align-items:center;justify-content:center;min-height:48px;gap:4px;padding:0 3px;color:#c0cac5;font:550 clamp(12px,3.55vw,15px) system-ui;list-style:none}
#orders-screen .ot-status-strip #ot-status-summary:before{display:none}
#orders-screen .ot-status-strip #ot-status-summary:after{content:"⌄";margin-top:-3px}
#orders-screen .ot-status-strip .ot-independent-status[open]{flex:1;background:#1d2122}
#orders-screen .ot-status-strip .ot-independent-status[open] #ot-status-summary:after{content:"⌃"}
#orders-screen .ot-status-strip:has(details[open]) .orders-quick,
#orders-screen .ot-other-status .orders-quick button:not([data-quick-status=all]){display:none}
#orders-screen .ot-other-status .ot-independent-status{flex:3;border-bottom:3px solid #e8bc78}
#orders-screen .ot-status-strip .orders-quick button{min-height:48px;min-width:48px;padding-inline:0}
@media(max-width:639px){
 #orders-screen .ot-list-controls:not(:has(details[open])){grid-template-columns:minmax(165px,1fr) minmax(0,1.1fr) 48px;gap:5px}
 #orders-screen .ot-list-controls .ot-unified-filters:not([open]) #ot-filter-caption{position:relative;font-size:0;gap:0}
 #orders-screen .ot-unified-filters:not([open]) #ot-filter-caption:before{display:block;content:"";width:20px;height:16px;background:linear-gradient(currentColor,currentColor) center top / 100% 2px no-repeat,linear-gradient(currentColor,currentColor) center / 70% 2px no-repeat,linear-gradient(currentColor,currentColor) center bottom / 35% 2px no-repeat}
 #orders-screen .ot-unified-filters:not([open]) #ot-filter-caption:after{display:none}
 #orders-screen .ot-unified-filters:not([open]) #ot-filter-caption.has-selected:after{display:block;content:attr(data-count);position:absolute;top:2px;right:2px;width:16px;height:16px;font:700 11px/16px system-ui;color:#19170f;background:#e5b970;border:0;border-radius:50%;transform:none;margin:0;text-align:center}
 #orders-screen .ot-list-controls:has(#ot-clear-query:not([hidden])) .ot-orders-search{grid-row:2;grid-column:1/-1}
 #orders-screen .ot-list-controls:has(#ot-clear-query:not([hidden])) .ot-independent-date{grid-column:1/3}
 #orders-screen .ot-list-controls .ot-orders-search:has(#ot-clear-query:not([hidden])) svg{display:none}
}
@media(max-width:479px){
 #orders-screen .ot-list-controls .ot-orders-search svg{display:none}
 #orders-screen .ot-list-controls .ot-orders-search input{padding:0!important}
}
#orders-screen .orders-quick button{background:none;min-height:46px;color:#afb9b7;font:550 clamp(12px,3.55vw,15px) system-ui;padding:0 2px;border:0;border-bottom:3px solid transparent;flex:auto;border-radius:0}
#orders-screen .orders-quick button[aria-pressed=true]{border-color:#e8bc78;color:#ffcf88}
#orders-screen #orders-tree>.az-project,#orders-screen .ot-view-group>.az-project{border:1px solid #353d3c;background:#1a1f20;border-radius:17px;margin:8px 0 12px}
#orders-screen #orders-tree .az-project-head{padding-block:4px;background:transparent}
#orders-screen #orders-tree .az-project-title strong{font:650 16px/1.26 system-ui;letter-spacing:-.25px}
#orders-screen #orders-tree .az-project-title small{margin-block:5px}
#orders-screen #orders-tree .ot-row-metrics{font-size:13px;font-variant-numeric:tabular-nums}
#orders-screen #orders-tree [data-orders-finance]{color:#e8bc78;font-size:23px}
#orders-screen .orders-links{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;margin:0 6px 3px;border-top:1px solid #343b3c}
#orders-screen .orders-links button{border:0;background:transparent;color:#e8c691;min-height:46px;font:550 13px system-ui;padding:0 2px}
#orders-screen .orders-links button:active,#orders-screen .orders-quick button:active{background:#ffffff10}
#orders-screen #orders-tree .az-project .az-project{margin:0 0 0 5px;border-left:1px solid #425451}
#orders-screen .ot-list-heading .ot-sample-order{flex-basis:100%;margin:0;text-align:left}
@media(min-width:480px){
 #orders-screen .ot-list-actions{grid-template-columns:auto auto}
 #orders-screen #ot-orders-import span{display:inline}
 #orders-screen .ot-list-actions #ot-orders-import{border-radius:25px;padding-inline:15px!important}
}
`;
  doc.head.append(style);
  return {installed:true,destroy:()=>style.remove()};
 }
 return {install};
});
