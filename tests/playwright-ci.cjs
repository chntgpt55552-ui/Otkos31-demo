// The default combines the classic workspace with the new order card.
// Keep testing both former layouts through explicit saved preferences.
const classic={name:'ot_order_layout_v1',value:'classic'};
const saved=(...preferences)=>({storageState:{cookies:[],origins:[
 {origin:'http://127.0.0.1:8080',localStorage:[classic,...preferences]}
]}});
const standard=['compact-orders.spec.cjs','ua-task-dialog.spec.cjs','ua-handoff.spec.cjs','ua-response.spec.cjs','ua04-roundtrip.spec.cjs','pwa-candidate.spec.cjs','mobile-ux.spec.cjs','mobile-ux07.spec.cjs'];
const detailed=['r04-*.spec.cjs','r05-*.spec.cjs','touch-contour.spec.cjs','work-progress-card.spec.cjs','opening-progress.spec.cjs','unified-measurements.spec.cjs','opening-kit.spec.cjs','window-sketch-browser.spec.cjs','ux-navigation.spec.cjs','ux-documents.spec.cjs','ux-summary.spec.cjs','smoke.spec.cjs','compact-import.spec.cjs','compact-constructor.spec.cjs','window-totals.spec.cjs','measure-import-compact.spec.cjs','compact-finance.spec.cjs','multi-ai-ui.spec.cjs','mobile-ux-orders.spec.cjs','calc-ui-r04.spec.cjs','order-photos.spec.cjs'];
module.exports={
 testDir:'.',
 projects:[
  {name:'Site',use:{storageState:{cookies:[],origins:[{origin:'http://127.0.0.1:8080',localStorage:[{name:'ot_shell_layout_v1',value:'site'}]}]}},testMatch:['site-*.spec.cjs']},
  {name:'Hybrid',testMatch:['classic-shell70.spec.cjs']},
  {name:'R06',use:saved(),testMatch:[...standard,'r06-*.spec.cjs','r04-order-cycle.spec.cjs','r04-quick-start.spec.cjs','r05-linked.spec.cjs','r05-quote.spec.cjs','r05-directory.spec.cjs']},
  {name:'Detailed',testMatch:detailed,use:saved({name:'ot_order_card_view',value:'full'})}
 ],
 use:{launchOptions:{executablePath:process.env.CHROMIUM_PATH}},
};
