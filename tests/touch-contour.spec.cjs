const {test,expect}=require('@playwright/test');
const {contour}=require('../measure-custom-contour.js');
test.use({isMobile:true,hasTouch:true,deviceScaleFactor:1,viewport:{width:360,height:694}});

async function start(page){
 await page.addInitScript(()=>{
  const key='otkos31_orders_alzex_one_journal_v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({schemaVersion:10,devProjectsV1:true,
   orders:[{id:'touch',name:'Учебный замер',parent:null,status:'Просчёт'}],journal:[]}));
 });
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('#ot-status-summary').click();
 await page.locator('#ot-status-chips [data-value="Просчёт"]').click();
 await page.locator('[data-orders-open="touch"]').click();
 await page.locator('#oc-add-window').tap();
 const d=page.locator('dialog[open]').last();
 const button=name=>d.getByRole('button',{name,exact:true});
 for(const [label,value] of [['Высота, мм','1500'],['Ширина, мм','900'],['Глубина откоса, мм','300']])
  await d.getByLabel(label,{exact:true}).fill(value);
 await button('Вид детали').tap();
 await button('Контур пальцем').tap();
 const svg=d.locator('svg.wm-contour');
 await expect(svg).toBeInViewport({ratio:1});
 const node=(i,label)=>d.getByRole('region',{name:'Узел '+i,exact:true}).getByLabel(label,{exact:true});
 const rise=node(1,'Подъём дуги'),arc=svg.locator('[data-arc="1"]');
 const cdp=await page.context().newCDPSession(page);
 const center=async handle=>{
  await expect(handle).toBeInViewport();
  return handle.evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};});
 };
 async function drag(handle,dx,dy,cancel=false){
  const pt=await center(handle);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pt.x+dx,y:pt.y+dy}]});
  await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
 }
 const read=()=>page.evaluate(()=>window.otDatabaseSnapshot());
 return {d,button,svg,arc,rise,node,read,drag,center};
}

test('finger bends a straight side, updates the shared draft and saves only the three measured slopes',async({page})=>{
 const {d,button,svg,arc,rise,node,read,drag}=await start(page);
 const before=await read();
 const undo=button('Отменить сдвиг');
 await expect(svg.locator('[data-arc]')).toHaveCount(3);
 await drag(arc,0,-20,true);
 await expect(rise).toHaveValue('0');await expect(undo).toBeDisabled();
 await drag(arc,0,-20);
 const h=Number(await rise.inputValue());
 expect(h).toBeGreaterThan(0);
 await expect(node(1,'X')).toHaveValue('0');
 await expect(node(2,'X')).toHaveValue('900');
 const length=4*Math.atan2(2*h,900)*(900*900/(8*h)+h/2);
 await expect(d.getByRole('status')).toContainText(((3000+length)/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' п.м.');
 await drag(arc,0,15,true);await expect(rise).toHaveValue(String(h));
 await undo.tap();await expect(rise).toHaveValue('0');await expect(undo).toBeDisabled();
 await expect(d.getByRole('status')).toContainText('3,9 п.м.');
 await drag(arc,0,18);expect(Number(await rise.inputValue())).toBeLessThan(0);
 expect(await read()).toEqual(before);
 await arc.tap();await expect(rise).toBeFocused();
 await rise.fill('180');await rise.blur();
 await expect(undo).toBeDisabled();
 await svg.evaluate(el=>el.scrollIntoView({block:'center'}));
 await drag(arc,0,-12);
 const finalRise=Number(await rise.inputValue());expect(finalRise).toBeGreaterThan(180);
 await button('Сохранить замеры').tap();await expect(d).toHaveCount(0);
 const saved=await read(),w=saved.orders[0].windowTypes[0].geometry;
 expect(w.nodes[0]).toMatchObject({x:0,y:0,rise:finalRise});
 expect(w.parts[0]).toMatchObject({geometry:'arch',rise:finalRise,depth:300});
 expect(w.parts[0].length).toBeCloseTo(contour(w.nodes)[0].length,6);
 expect(w.parts.filter(p=>p.enabled)).toHaveLength(3);
 expect(saved.journal).toEqual(before.journal);
 await page.reload();expect(await read()).toEqual(saved);
});

test('out-of-bounds and self-intersecting gestures preserve the previous measurement and undo',async({page})=>{
 const {d,svg,arc,rise,drag,button,node,center}=await start(page);
 const right=svg.locator('[data-node="2"]'),bottom=svg.locator('[data-node="3"]');
 await drag(right,18,0);const x=await node(2,'X').inputValue();expect(x).not.toBe('900');
 const edge=await center(right),border=await svg.boundingBox();
 await drag(right,border.x+border.width-edge.x+4,0);
 await expect(d.locator('.wm-issue')).toContainText('за сетку');
 await expect(node(2,'X')).toHaveValue(x);
 const span=(await center(bottom)).y-(await center(arc)).y;
 await drag(arc,0,span+4);
 await expect(d.locator('.wm-issue')).toContainText('пересекается');
 await expect(rise).toHaveValue('0');
 await button('Отменить сдвиг').tap();await expect(node(2,'X')).toHaveValue('900');
 await expect(d.locator('.wm-issue')).toBeEmpty();
});

test('a tilted chord uses signed perpendicular displacement, not the vertical screen delta',async({page})=>{
 const {svg,arc,rise,node,drag}=await start(page);
 await node(2,'Y').fill('300');
 await svg.evaluate(el=>el.scrollIntoView({block:'center'}));
 await drag(arc,24,8);
 await expect(rise).toHaveValue('0');
 await drag(arc,18,0);
 expect(Number(await rise.inputValue())).toBeGreaterThan(0);
 await expect(node(2,'Y')).toHaveValue('300');
});

test('initial layout callbacks keep the same node and do not interrupt a first touch',async({page})=>{
 const {svg,node,center}=await start(page);
 const handle=svg.locator('[data-node="2"]'),pt=await center(handle);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
 const stable=await handle.evaluate(async el=>{
  const drawing=el.ownerSVGElement;
  el.closest('details').dispatchEvent(new Event('toggle'));
  await new Promise(resolve=>requestAnimationFrame(()=>{drawing.ensureLayout();resolve();}));
  return el.isConnected;
 });
 expect(stable).toBe(true);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pt,x:pt.x+25}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await expect(node(2,'X')).not.toHaveValue('900');
});
