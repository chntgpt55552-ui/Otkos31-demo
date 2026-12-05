/* DEV-UX-001 / UX-01. Progressive mobile navigation adapter.
 * Deliberately opt-in: activate only after atomic PWA integration and browser acceptance.
 * No storage, order, finance or routing mutations.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.OtMobileUXNav=api;
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const MOBILE_MAX=430;
 const NAV=['orders','stock','finance'];
 function install(doc,win){
  if(!doc||!win||!win.matchMedia)throw Error('DOM and matchMedia required');
  const nav=doc.getElementById('ot-module-nav');
  if(!nav)throw Error('Module navigation unavailable');
  if(nav.querySelector('[data-ux-more]'))return {destroy:()=>{},installed:false};
  const media=win.matchMedia('(max-width: '+MOBILE_MAX+'px)');
  const more=doc.createElement('button');
  more.type='button';more.dataset.uxMore='true';more.setAttribute('aria-expanded','false');
  more.setAttribute('aria-controls','ot-ux-more-menu');more.textContent='Ещё';
  const menu=doc.createElement('div');menu.id='ot-ux-more-menu';menu.hidden=true;
  menu.setAttribute('role','group');menu.setAttribute('aria-label','Дополнительные разделы');
  const entries=[['home','Главная'],['directories','Справочники'],['ai','ОТКОС31 AI']];
  const links=entries.map(([id,label])=>{
   const button=doc.createElement('button');button.type='button';
   button.dataset.uxTarget=id;button.textContent=label;menu.append(button);
   return button;
  });
  const css=doc.createElement('style');css.dataset.uxNavStyle='true';
  css.textContent=`@media(max-width:${MOBILE_MAX}px){
#ot-module-nav{background:#111314;border-top:1px solid #383b3c;min-height:60px}
#ot-module-nav>button{min-height:48px;color:#969b9e}
#ot-module-nav>button[data-module="orders"]{order:1}
#ot-module-nav>button[data-module="stock"]{order:2}
#ot-module-nav>button[data-module="finance"]{order:3}
#ot-module-nav>button[data-ux-more]{order:4}
#ot-module-nav>button[aria-current="true"]{color:#dcb477}
#ot-module-nav>button[data-module="home"],#ot-module-nav>button[data-module="directories"]{display:none}
#ot-module-nav>button[data-ux-more]{display:block}
#ot-ux-more-menu:not([hidden]){position:fixed;bottom:calc(65px + env(safe-area-inset-bottom));right:8px;z-index:9003;background:#202425;border:1px solid #444;border-radius:12px;padding:8px;min-width:190px;box-shadow:0 6px 22px #000b}
#ot-ux-more-menu button{display:block;width:100%;min-height:48px;padding:12px;text-align:left;background:transparent;color:#f0f0f0;border:0;border-radius:8px}
#ot-ux-more-menu button:focus-visible,#ot-module-nav button:focus-visible{outline:2px solid #dcb477;outline-offset:2px}
}
@media(min-width:${MOBILE_MAX+1}px){#ot-module-nav>button[data-ux-more],#ot-ux-more-menu{display:none!important}}`;
  nav.append(more);nav.insertAdjacentElement('afterend',menu);doc.head.append(css);
  function close(){menu.hidden=true;more.setAttribute('aria-expanded','false');}
  function sync(){
   if(!media.matches){close();return;}
   const selected=entries.some(([id])=>nav.querySelector('[data-module="'+id+'"]')?.getAttribute('aria-current')==='true');
   more.setAttribute('aria-current',String(selected));
  }
  function toggle(e){e.stopPropagation();if(!media.matches)return;menu.hidden=!menu.hidden;more.setAttribute('aria-expanded',String(!menu.hidden));sync();}
  function choose(e){
   const id=e.currentTarget.dataset.uxTarget;
   close();
   const original=id==='ai'?doc.getElementById('ot-open-ai-handoff'):nav.querySelector('[data-module="'+id+'"]');
   if(id==='ai')more.focus();
   if(original)original.click(); // existing navigation owns history and state
   sync();
  }
  function outside(e){if(!menu.contains(e.target)&&e.target!==more)close();}
  function key(e){if(e.key==='Escape')close();}
  more.addEventListener('click',toggle);
  links.forEach(x=>x.addEventListener('click',choose));
  doc.addEventListener('click',outside);doc.addEventListener('keydown',key);
  nav.addEventListener('click',sync);
  if(media.addEventListener)media.addEventListener('change',sync);
  else if(media.addListener)media.addListener(sync);
  sync();
  return {installed:true,destroy(){
   more.removeEventListener('click',toggle);links.forEach(x=>x.removeEventListener('click',choose));
   doc.removeEventListener('click',outside);doc.removeEventListener('keydown',key);
   nav.removeEventListener('click',sync);
   if(media.removeEventListener)media.removeEventListener('change',sync);
   else if(media.removeListener)media.removeListener(sync);
   close();more.remove();menu.remove();css.remove();
  }};
 }
 return {install,MOBILE_MAX,NAV};
});
