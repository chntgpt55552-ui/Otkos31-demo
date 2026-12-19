const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
test.use({viewport:{width:320,height:780},isMobile:true,hasTouch:true});

const day='2026-03-08';
const read=p=>p.evaluate(()=>window.otDatabaseSnapshot());
async function open(page){
 const type=(id,count,width)=>({id,name:'Окно '+id,mode:'simple',geometry:'rectangle',
  width,height:1500,depth:300,count,
  parts:['Левая','Правая','Верхняя'].map((side,i)=>({id:String(i+1),side,enabled:true,
   geometry:'straight',length:i===2?width:1500,depth:300}))});
 const order={id:'p',parent:null,name:'Учебный объект',status:'В работе',date:day,windowTypes:[type('А',2,2500),type('Б',3,1500)]};
 const sale=(id,name,qty)=>({id,orderId:'p',kind:'accrual',name,amount:qty*1000,qty,price:1000,unit:'п/м',done:false,date:day,wageRateOverride:300});
 const stages=[sale('white','Белые откосы',24.5),sale('other','Подготовка',3)];
 await page.addInitScript(db=>{
  localStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
  localStorage.setItem('otkos31_tx_directories_v1',JSON.stringify({
   brigadesV1:[{id:'crew',name:'А',members:['Учебный монтажник']}]}));
 },{schemaVersion:10,devProjectsV1:true,journal:stages,orders:[order]});
 await page.goto('http://127.0.0.1:8080/');
 await page.locator('[data-orders-open=p]').tap();
 await page.locator('#oc-console [data-view=progress]').tap();
 const panel=page.locator('#oc-progress');
 const white=panel.locator('[data-work-id=white]');
 const other=panel.locator('[data-work-id=other]');
 const form=page.getByRole('dialog',{name:'Подтверждение исполнения'});
 return {panel,white,other,form};
}
const fact=row=>row.locator('[data-progress-fact]');
const stage=row=>row.getByRole('button',{name:'Отметить этап'}).tap();

test('Progress previews only unfinished openings of the requested type and preserves another work entry',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const {panel,white,other,form}=await open(page);
 const before=await read(page);
 await expect(fact(white)).toHaveCount(2);
 await expect(fact(other)).toHaveCount(1);
 expect(await panel.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await fact(other).fill('1.25');
 await fact(white).nth(1).fill('2');
 await expect(white.locator('output')).toContainText('№ 3–4');
 await expect(white.locator('output')).toContainText('9 п/м');
 await stage(white);
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('2');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('9');
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveCount(2);
 expect(await form.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 await page.context().grantPermissions(['clipboard-write','clipboard-read']);
 await form.getByText('Копировать исполнение',{exact:true}).tap();
 await expect(form).toContainText('Этап не проведён');
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('Проёмы № 3–4');
 expect(await read(page)).toEqual(before);
 await form.locator('.stage-grid [aria-label^="Проём 4 ·"]').tap();
 await form.locator('.stage-grid [aria-label^="Проём 5 ·"]').tap();
 const post=form.getByRole('button',{name:'Подтвердить и начислить'});
 page.once('dialog',d=>d.dismiss());await post.tap();
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await post.tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.journal).toHaveLength(3);
 expect(after.journal[2]).toMatchObject({workId:'white',qty:9,amount:2700,openingNumbersV1:[3,5]});
 await expect(fact(white).nth(1)).toHaveAttribute('max','1');
 await expect(fact(other)).toHaveValue('1.25');
 await fact(white).nth(1).fill('1');
 await stage(white);
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveAttribute('aria-label',/^Проём 4 ·/);
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(after);
 expect(errors).toEqual([]);
});

test('Progress rejects excess and fractional counts, passes the separate volume and never posts on close',async({page})=>{
 const {white,other,form}=await open(page);
 const before=await read(page);
 for(const value of ['3','-1','1.5','0']){
  await fact(white).first().fill(value);
  await stage(white);
  await expect(form).toHaveCount(0);
  await expect(fact(white).first()).toHaveAttribute('aria-invalid','true');
 }
 await fact(other).fill('3.01');
 await stage(other);
 await expect(form).toHaveCount(0);
 await fact(other).fill('1.25');
 await stage(other);
 await expect(form.getByLabel('Количество проёмов')).toHaveCount(0);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1.25');
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(before);
});

test('Cumulative readings only select new openings and cannot post the same total twice',async({page})=>{
 const {panel,white,other,form}=await open(page);
 const count=fact(white).nth(1),volume=fact(other);
 const total=panel.getByRole('button',{name:'Накопительно'});
 const post=async()=>{
  await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
  page.once('dialog',d=>d.accept());
  await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
  await expect(form).toHaveCount(0);
 };
 await volume.fill('0.1');await stage(other);await post();
 await count.fill('2');await stage(white);
 await form.locator('.stage-grid [aria-label^="Проём 4 ·"]').tap();
 await form.locator('.stage-grid [aria-label^="Проём 5 ·"]').tap();
 await post();
 const before=await read(page);
 expect(before.journal.at(-1).openingNumbersV1).toEqual([3,5]);
 await total.tap();
 for(const value of ['','1','2','2.1','4']){
  await count.fill(value);await stage(white);await expect(form).toHaveCount(0);
 }
 await volume.fill('0.3');await count.fill('3');await stage(white);
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveAttribute('aria-label',/^Проём 4 ·/);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('4.5');
 expect(await read(page)).toEqual(before);
 await post();
 await expect(total).toHaveAttribute('aria-pressed','true');
 await stage(other);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('0.2');
 await post();
 const after=await read(page);
 expect(after.journal.slice(-2).map(t=>t.amount)).toEqual([1350,60]);
 for(const value of ['0.3','0.30000000000000004']){
  await volume.fill(value);await stage(other);await expect(form).toHaveCount(0);
 }
 expect(await read(page)).toEqual(after);
});

test('Overview sends only the entered metres to confirmation, never the entire remainder',async({page})=>{
 const {panel,other,form}=await open(page);
 const before=await read(page);
 await fact(other).fill('1');
 await page.locator('#oc-tab-overview').tap();
 await stage(other);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1');
 await expect(form.getByRole('button',{name:'Копировать исполнение'})).toBeVisible();
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(before);
 await expect(fact(other)).toBeVisible();
 await fact(other).fill('4');
 await stage(other);
 await expect(form).toHaveCount(0);
 await expect(fact(other)).toHaveAttribute('aria-invalid','true');
 await fact(other).fill('1');
 await stage(other);
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.journal).toHaveLength(before.journal.length+1);
 expect(after.journal.at(-1)).toMatchObject({workId:'other',qty:1,amount:300,paid:false});
 await expect(panel).toContainText('Осталось 2 п/м');
});

test('Both entry points share cumulative opening choices and reject a repeated total',async({page})=>{
 const {white,form,panel}=await open(page);
 const total=panel.getByRole('button',{name:'Накопительно'});
 await page.locator('#oc-tab-overview').tap();
 await expect(total).toBeVisible();
 await total.tap();
 const qty=fact(white).first();
 await qty.fill('1');
 await page.locator('#oc-console-progress').tap();
 await expect(total).toHaveAttribute('aria-pressed','true');
 await expect(qty).toHaveValue('1');
 await stage(white);
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('1');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 await qty.fill('1');
 await page.locator('#oc-tab-overview').tap();
 await stage(white);
 await expect(form).toHaveCount(0);
 await expect(qty).toHaveAttribute('aria-invalid','true');
 await qty.fill('2');
 await stage(white);
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('1');
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveAttribute('aria-label',/^Проём 2 ·/);
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(after);
});

async function viaJournal(page,id,standalone=false){
 if(standalone)await page.locator('[data-orders-finance="p"]').tap();
 else await chooseCardView(page,'transactions','tap');
 await page.locator('#az-app [data-mode=list]').tap();
 await page.locator('#az-content .az-grow[data-edit="'+id+'"]').tap();
 await page.locator('#az-status-toggle').tap();
 await page.locator('#az-status-menu [data-status=confirmed]').tap();
}
async function leaveEditor(page){
 await page.locator('#az-modal-close').tap();
 await expect(page.locator('#az-modal')).toBeHidden();
 await page.locator('#oc-console [data-view=progress]').tap();
}
test('Journal confirms the same numbered draft, preserves unrelated input and blocks a repeated total',async({page})=>{
 const {white,other,panel,form}=await open(page);
 const before=await read(page);
 await panel.getByRole('button',{name:'Накопительно'}).tap();
 await fact(other).fill('1.25');
 await fact(white).first().fill('1');
 await stage(white);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 await viaJournal(page,'white');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('1');
 await expect(form.locator('[data-stage-money]')).toHaveText(/1\s?650 ₽/);
 await expect(form.getByRole('button',{name:'Копировать исполнение'})).toBeVisible();
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 const post=form.getByRole('button',{name:'Подтвердить и начислить'});
 page.once('dialog',d=>d.dismiss());await post.tap();
 expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await post.tap();
 await expect(form).toHaveCount(0);await expect(page.locator('#az-modal')).toBeHidden();
 const after=await read(page);
 expect(after.journal).toHaveLength(before.journal.length+1);
 expect(after.journal.at(-1)).toMatchObject({workId:'white',qty:5.5,amount:1650,openingNumbersV1:[1],paid:false});
 await page.locator('#oc-console [data-view=progress]').tap();
 await expect(fact(other)).toHaveValue('1.25');
 await expect(fact(white).first()).toHaveValue('');
 await expect(panel.getByRole('button',{name:'Накопительно'})).toHaveAttribute('aria-pressed','true');
 await fact(white).first().fill('1');
 await viaJournal(page,'white');
 await expect(form).toHaveCount(0);await expect(page.locator('#az-error')).toContainText('Ход работ');
 expect(await read(page)).toEqual(after);
});
test('Journal uses only the requested volume and never substitutes the remainder for invalid input',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const {white,other,form}=await open(page);
 const before=await read(page);
 await fact(white).nth(1).fill('2');
 await fact(other).fill('1.25');
 await viaJournal(page,'other');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1.25');
 await expect(form.getByLabel('Количество проёмов')).toHaveCount(0);
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 await leaveEditor(page);
 await expect(fact(other)).toHaveValue('1.25');
 await fact(other).fill('4');
 await viaJournal(page,'other');
 await expect(form).toHaveCount(0);await expect(page.locator('#az-error')).toContainText('Ход работ');
 await leaveEditor(page);
 await viaJournal(page,'white');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('9');
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveCount(2);
 expect(await read(page)).toEqual(before);
});
test('First linked stage opened directly in the journal requires choosing the openings',async({page})=>{
 const {form}=await open(page);
 await viaJournal(page,'white');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('');
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('');
 await form.getByLabel('Количество проёмов').fill('1');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
});

test('Standalone journal ignores a draft left on a closed card and asks for the first numbered stage',async({page})=>{
 const {white,form}=await open(page);
 const before=await read(page);
 await fact(white).nth(1).fill('2');
 const leave=page.waitForEvent('dialog');
 const back=page.locator('#oc-back').tap();
 const prompt=await leave;
 expect(prompt.type()).toBe('confirm');
 expect(prompt.message()).toContain('Объём работ ещё не проведён');
 await prompt.accept();
 await back;
 await viaJournal(page,'white',true);
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('');
 await form.getByLabel('Количество проёмов').fill('1');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(before);
});

test('Progress steppers edit type counts, exact opening choices and fractional metres without posting a draft',async({page})=>{
 const {panel,white,other,form}=await open(page);
 const before=await read(page);
 const step=(input,delta)=>input.locator('..').locator('[data-progress-step="'+delta+'"]');
 const a=fact(white).first(),b=fact(white).nth(1),metres=fact(other);
 await expect(step(a,-1)).toBeDisabled();
 for(const field of [a,b,metres]){await expect(field).toHaveAttribute('placeholder','0');await expect(field).toHaveValue('');}
 await step(a,1).tap();await expect(a).toHaveValue('1');
 await step(b,1).tap();await step(b,1).tap();await expect(b).toHaveValue('2');
 await b.fill('3');await expect(step(b,1)).toBeDisabled();
 await step(b,-1).tap();await expect(b).toHaveValue('2');
 await expect(white.locator('output')).toContainText('№ 1, 3–4');
 await expect(white.locator('output')).toContainText('14,5 п/м');
 await metres.fill('1.25');await step(metres,1).tap();await expect(metres).toHaveValue('2.25');
 await step(metres,1).tap();await expect(metres).toHaveValue('3');await expect(step(metres,1)).toBeDisabled();
 await step(metres,-1).tap();await expect(metres).toHaveValue('2');
 await metres.fill('0.25');await step(metres,-1).tap();await expect(metres).toHaveValue('');
 await expect(step(metres,-1)).toBeDisabled();await expect(metres).toHaveAttribute('placeholder','0');await metres.fill('1.25');
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:780});
  expect(await panel.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 }
 await stage(white);
 const count=form.getByLabel('Количество проёмов'),quantity=form.getByLabel('Объём работ за этап');
 await expect(count).toHaveValue('3');await expect(quantity).toHaveValue('14.5');
 await step(count,-1).tap();await expect(count).toHaveValue('2');await expect(quantity).toHaveValue('10');
 await step(count,1).tap();await expect(quantity).toHaveValue('14.5');
 await expect(form.locator('.stage-grid button[aria-pressed=true]')).toHaveCount(3);
 await expect(form.locator('.stage-grid [aria-label^="Проём 4 ·"]')).toHaveAttribute('aria-pressed','true');
 await count.fill('5');await expect(step(count,1)).toBeDisabled();
 await step(count,-1).tap();await expect(count).toHaveValue('4');
 await count.fill('3');await expect(quantity).toHaveValue('14.5');
 await page.setViewportSize({width:320,height:780});
 expect(await form.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(1);
 expect(await read(page)).toEqual(before);
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 const post=form.getByRole('button',{name:'Подтвердить и начислить'});
 page.once('dialog',d=>d.dismiss());await post.tap();expect(await read(page)).toEqual(before);
 page.once('dialog',d=>d.accept());await post.tap();await expect(form).toHaveCount(0);
 const after=await read(page);expect(after.journal).toHaveLength(before.journal.length+1);
 expect(after.journal.at(-1)).toMatchObject({workId:'white',qty:14.5,openingNumbersV1:[1,3,4],amount:4350});
 await expect(metres).toHaveValue('1.25');
 await stage(other);await expect(quantity).toHaveValue('1.25');
 await step(quantity,1).tap();await expect(quantity).toHaveValue('2.25');
 await quantity.fill('0.25');await step(quantity,-1).tap();await expect(quantity).toHaveValue('');
 await expect(step(quantity,-1)).toBeDisabled();await step(quantity,1).tap();await expect(quantity).toHaveValue('1');
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();expect(await read(page)).toEqual(after);
 page.once('dialog',d=>d.accept());await panel.getByRole('button',{name:'Накопительно'}).tap();
 await step(a,1).tap();await expect(a).toHaveValue('2');
 await step(a,-1).tap();await expect(a).toHaveValue('');await expect(a).toHaveAttribute('placeholder','1');await expect(step(a,-1)).toBeDisabled();
 expect(await read(page)).toEqual(after);
});

test('Numeric progress baselines show zero for the period and already completed quantities for cumulative entry',async({page})=>{
 const {panel,white,other,form}=await open(page);
 const count=fact(white).first(),metres=fact(other);
 const total=panel.getByRole('button',{name:'Накопительно'}),period=panel.getByRole('button',{name:'За период',exact:true});
 const step=(input,delta)=>input.locator('..').locator('[data-progress-step="'+delta+'"]');
 const before=await read(page);
 // A visible zero is not a recorded fact or a dirty draft.
 for(const field of [count,metres]){
  await expect(field).toHaveAttribute('placeholder','0');
  await expect(field).toHaveValue('');
  await expect(step(field,-1)).toBeDisabled();
 }
 await total.tap();await expect(total).toHaveAttribute('aria-pressed','true');
 await period.tap();await expect(period).toHaveAttribute('aria-pressed','true');
 await metres.fill('0');await stage(other);await expect(form).toHaveCount(0);
 await expect(metres).toHaveAttribute('aria-invalid','true');
 await metres.fill('0.25');await step(metres,-1).tap();
 await expect(metres).toHaveValue('');await expect(metres).toHaveAttribute('placeholder','0');
 expect(await read(page)).toEqual(before);
 await metres.fill('1.25');await stage(other);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('1.25');
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.journal).toHaveLength(before.journal.length+1);
 expect(after.journal.at(-1)).toMatchObject({workId:'other',qty:1.25,amount:375});
 await expect(metres).toHaveAttribute('placeholder','0');
 await total.tap();await expect(metres).toHaveAttribute('placeholder','1.25');
 await expect(metres).toHaveValue('');await expect(step(metres,-1)).toBeDisabled();
 await step(metres,1).tap();await expect(metres).toHaveValue('2.25');
 await step(metres,-1).tap();await expect(metres).toHaveValue('');
 await expect(metres).toHaveAttribute('placeholder','1.25');
 await stage(other);await expect(form).toHaveCount(0);
 await metres.fill('1.5');await stage(other);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('0.25');
 await form.getByRole('button',{name:'Закрыть',exact:true}).tap();
 expect(await read(page)).toEqual(after);
});

test('R06 chooses work units without a second stage or inferred construction count',async({page})=>{
 const {panel,white,other,form}=await open(page);
 const before=await read(page);
 const a=fact(white).first(),unit=panel.locator('.r06-progress-units');
 await expect(unit.getByRole('button',{name:'Конструкции'})).toHaveAttribute('aria-pressed','true');
 await expect(panel.locator('.r06-progress-label')).toContainText('0 / 5 шт.');
 await expect(panel.locator('.r06-progress-label')).toContainText('0 / 27,5 п.м.');
 await unit.getByRole('button',{name:'Погонные метры'}).tap();
 await expect(panel.locator('.r06-progress-label')).toContainText('0 / 27,5 п.м.');
 await expect(a).toHaveAttribute('max','11');
 await a.fill('5');
 await stage(white);
 await expect(form).toHaveCount(0);
 await expect(a).toHaveAttribute('aria-invalid','true');
 await a.fill('5.5');
 await expect(white.locator('output')).toContainText('5,5 п/м');
 await stage(white);
 await expect(form.getByLabel('Количество проёмов')).toHaveValue('1');
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('5.5');
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 const after=await read(page);
 expect(after.journal).toHaveLength(before.journal.length+1);
 expect(after.journal.at(-1)).toMatchObject({workId:'white',qty:5.5,openingNumbersV1:[1]});
 await expect(panel.locator('.r06-progress-label')).toContainText('5,5 / 27,5 п.м.');
 await unit.getByRole('button',{name:'Конструкции'}).tap();
 await expect(panel.locator('.r06-progress-label')).toContainText('1 / 5 шт.');
 await expect(panel.locator('.r06-progress-label')).toContainText('5,5 / 27,5 п.м.');
 await expect(a).toHaveAttribute('max','1');
 await expect(fact(other)).toHaveAttribute('max','3');
 expect(await read(page)).toEqual(after);
});

test('Saving a comment keeps collapsed cumulative entries for separate jobs after partial performance',async({page})=>{
 const {panel,white,other,form}=await open(page);
 await fact(white).nth(1).fill('1');
 await stage(white);
 await form.getByLabel('Бригада',{exact:true}).selectOption('crew');
 page.once('dialog',d=>d.accept());
 await form.getByRole('button',{name:'Подтвердить и начислить'}).tap();
 await expect(form).toHaveCount(0);
 const before=await read(page);
 await panel.locator('[data-progress-unit=metres]').tap();
 await panel.getByRole('button',{name:'Накопительно'}).tap();
 await fact(white).nth(1).fill('9');
 await fact(other).fill('1,25');
 await panel.locator(':scope > summary').tap();
 await expect(panel).not.toHaveAttribute('open','');
 await page.locator('#oc-tab-overview').tap();
 await page.locator('#oc-order-note').fill('Сверить проёмы');
 await page.locator('#oc-note-save').tap();
 await expect(page.locator('#oc-note-message')).toContainText('сохранено');
 await page.locator('#oc-console [data-view=progress]').tap();
 await expect(fact(white).nth(1)).toHaveValue('9');
 await expect(fact(other)).toHaveValue('1,25');
 await expect(panel.locator('[data-progress-unit=metres]')).toHaveAttribute('aria-pressed','true');
 await expect(panel.getByRole('button',{name:'Накопительно'})).toHaveAttribute('aria-pressed','true');
 await stage(white);
 await expect(form.getByLabel('Объём работ за этап')).toHaveValue('4.5');
 expect((await read(page)).journal).toEqual(before.journal);
});
