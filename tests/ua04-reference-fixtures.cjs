// Canon: context/specs/SIMPLE-001.md and case-prometey/CALCULATION.md (e670870).
// Anonymous labels and historical reference amounts below are test-only, not ledger data.
const names=['Пена','Cosmofen','Малярная лента','Мешки','Очиститель','Грунт','F-профиль',
 'Соединитель','Заглушки','Подоконник 150','Подоконник 450','Подоконник 500','Подкладка 2','Подкладка 3','Подкладка 5',
 'Перлфикс','Сэндвич 2000×3000','Монтаж откосов','Монтаж подоконников','Доставка'];
const purchase=[[12,468],[5,409.5],[3,139.5],[10,10.8],[1,477],[2,432],[15,76.5],[3,63],[9,22.5],
 [3.3,135],[7.45,405],[7.05,450],[500,1.08],[500,1.08],[500,1.08],[5,680],[10,2200],[102,300],[16.2,300],[1,6000]];
const sales=[
 ['Сэндвич 2000×3000','лист',10,3600],['Пена','шт.',30,540],['Cosmofen','шт.',16,515],['Малярная лента','шт.',7,185],
 ['Мешки','шт.',40,17],['Очиститель','шт.',5,535],['Грунт','шт.',12,530],['Перлфикс','мешок',10,690],
 ['F-профиль','шт.',15,117],['Соединитель','шт.',4,80],['Заглушки','шт.',18,50],['Подкладка 2','шт.',700,1.4],
 ['Подкладка 3','шт.',500,1.4],['Подкладка 5','шт.',500,1.4],['Подоконники','м²',7.3575,1200],
 ['Откосы','п.м.',41.4,800],['Откосы','п.м.',60.6,1000],['Монтаж подоконников','п.м.',16.2,800],['Доставка','услуга',1,6000]
];
const windows=[[3500,2250,450,3],[2350,1400,430,1],[2100,950,650,1],
 [1800,1600,400,2],[2700,5250,350,1],[850,2450,400,1],[2700,2400,430,1],
 [2700,5300,400,1],[2700,2400,550,1],[2100,1600,450,1],[2100,1500,400,1],
 [2300,950,400,2],[1400,1400,420,1]];
const room=i=>i<3?'A':i<11?'B':'C';
const prometey={
 key:'prometey',label:'Прометей', dollars:[205214,86185.25,32834.24,86194.51],
 windowCount:17,metres:117.3,sillsMetres:17.7,area:51.0235,pieces:60,sheets:10,profile:15,
 w:windows, labels:windows.map((_,i)=>room(i)),
 piecesByWindow:{0:{0:[[1750,450],[1750,450]],1:[[1750,450],[1750,450]]},
  4:{2:[[1750,350],[1750,350],[1750,350]]},7:{2:[[2650,400],[2650,400]]}},
 planning:i=>({length:0,depth:0,useProfile:i===0,...(i===0?{allowance:100}:{})}),
 sills:[[2350,500,3,'A'],[1700,450,2,'A'],[2550,450,1,'B'],[1600,150,2,'B'],[1500,450,1,'C']],
 mode:'extended',fee:16,vat:0,
 cost:purchase.map(([q,p],i)=>[names[i],i===16?'лист':i>=17&&i<=18||i>=9&&i<=11?'п.м.':'шт.',q,p]),sales,
 historical:[{id:'UA04_PRIVATE_HISTORY',name:'UA04_PRIVATE_REFERENCE',quantity:15.3,unit:'п.м.',amount:1.01}]
};
const ternovka={
 key:'ternovka',label:'Терновка',dollars:[32496.03,20472.50,0,12023.53],windowCount:7,metres:36.95,sillsMetres:0,
 area:10.346,pieces:21,sheets:3,profile:0,w:[[1550,1800,280,6],[2300,2950,280,1]],labels:['A','A'],piecesByWindow:{},
 planning:()=>({length:0,depth:0,useProfile:false}),sills:[],mode:'simple',fee:0,vat:0,
 cost:[['Сэндвич 2000×3000','лист',3,2200],['Пена','шт.',3,500],['Cosmofen','шт.',1,441],
  ['Малярная лента','шт.',1,166.5],['Перлфикс','мешок',1,680],['Монтаж','п.м.',36.95,300]],
 sales:[['Откосы','п.м.',36.95,32496.03/36.95]],historical:[]
};
function source(f){
 const id='UA04_PRIVATE_'+f.key;
 const save={version:2,mode:f.mode,rows:f.sales,total:f.dollars[0],fee:f.fee,vat:f.vat};
 return {id,name:id,customer:id,address:id,phone:id,parent:null,status:'Просчёт',
  windowTypes:f.w.map(([height,width,depth,count],i)=>{
   const wid=id+'-window-'+i;
   return {id:wid,name:f.labels[i],mode:f.piecesByWindow[i]?'advanced':'simple',geometry:'rectangle',width,height,depth,count,
    cutPlanningV1:f.planning(i),parts:['Левая','Правая','Верхняя'].map((side,j)=>({
     id:wid+':'+j,side,length:j===2?width:height,depth,geometry:'straight',enabled:true,
     ...(f.piecesByWindow[i]?.[j]?{pieces:f.piecesByWindow[i][j].map(([length,depth])=>({length,depth}))}:{})
    }))};
  }),
  importedSillsV1:f.sills.map(([length,depth,count,label])=>({label,material:'Danke',length,depth,count})),
  importedPaidWorksV1:f.historical,importedCostsV1:f.cost,importedTermsV1:{fee:f.fee,vat:f.vat,format:2000},
  quoteDraftsV1:{mode:f.mode,[f.mode]:[['Монтаж','п.м.',1,1]],vat:f.vat,fee:f.fee},
  quoteVersionsV1:[save]};
}
module.exports={fixtures:[ternovka,prometey],source};
