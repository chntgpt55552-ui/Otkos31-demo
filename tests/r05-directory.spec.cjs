const {test,expect}=require('@playwright/test');
const {chooseCardView}=require('./order-console.cjs');
const fixture=require('./fixtures/calc-ui-r04.json');
const url='http://127.0.0.1:8080/';
const snapshot=page=>page.evaluate(()=>window.otDatabaseSnapshot());

test('На телефоне норма справочника управляет количеством, ручная поправка обратима, КП и журнал неизменны',async({page})=>{
 const seed=structuredClone(fixture);
 delete seed.orders[0].importedCostsV1;
 delete seed.orders[0].importedTermsV1;
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.setViewportSize({width:320,height:780});
 await page.goto(url);
 await page.evaluate(db=>{
  const d=window.otDirectoryAPI.read(),account=window.otAccountRegistry.options()[0].id;
  d.materialsV1=[
   {id:'foam',name:'Пена',unit:'баллон',alt:'мл',factor:500},
   {id:'film',name:'Ламинация',unit:'м²',usageNormV1:{role:'lamination'}},
   {id:'sill',name:'Подоконник Учебная основа',unit:'п.м.',usageNormV1:{role:'sill'}}
  ];
  window.otStorage.setItem('otkos31_tx_directories_v1',JSON.stringify(d));
  db.journal=[20,40].map((p,i)=>{
   const t={id:'seed-'+i,kind:'purchase',qty:i+1,unit:'баллон',price:p,amount:p*(i+1),paid:true,
    done:true,account,date:new Date().toLocaleDateString('sv-SE'),location:'Основной склад',counterparty:'Тест'};
   return {...t,...window.otMaterialCore.bind(t,'foam',null)};
  });
  window.otStorage.setItem('otkos31_orders_alzex_one_journal_v1',JSON.stringify(db));
 },seed);
 await page.reload();
 const before=await snapshot(page);
 await page.evaluate(()=>window.otOpenMaterials('foam'));
 const editor=page.locator('#ot-material-dialog');
 await editor.getByRole('button',{name:'Редактировать',exact:true}).click();
 await editor.getByLabel('Норма расхода',{exact:true}).selectOption('foam');
 await editor.getByLabel('окон на единицу',{exact:true}).fill('1');
 expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await editor.getByRole('button',{name:'✓ Сохранить',exact:true}).click();
 expect(await page.evaluate(()=>window.otMaterialCore.read().items[0].usageNormV1)).toEqual({role:'foam',value:1});
 expect(await snapshot(page)).toEqual(before);
 await page.goto(url);
 await page.locator('[data-orders-open="calc-ui-r04"]').click();
 await chooseCardView(page,'calculator');
 const sheet=page.locator('#oc-sheet');
 const materials=async()=>{const head=sheet.getByRole('group',{name:'Разделы калькулятора'}).getByRole('button',{name:'Материалы',exact:true});if(await head.getAttribute('aria-expanded')!=='true')await head.click();const row=foam.locator(':scope > summary');if(await foam.getAttribute('open')===null)await row.click();};
 const entry=name=>sheet.locator('.r05-entry').filter({has:page.locator('.r05-heading span',{hasText:name})});
 const fields=name=>entry(name).locator('[data-r05-field^="materials-"]');
 const foam=entry('Пена'),qty=fields('Пена').first(),price=fields('Пена').last();
 const save=sheet.getByRole('button',{name:await page.locator('#ot-order-card.r06').count()?'Сохранить черновик':'Сохранить изменения',exact:true});
 await materials();
 await expect(qty).toHaveValue('2');
 await expect(foam).toContainText('Средневзвешенная цена склада');
 await expect(foam).toContainText('66,67');
 expect(Number((await price.inputValue()).replace(',','.'))).toBeCloseTo(100/3,8);
 await expect(fields('Ламинация').first()).toHaveValue('1,21');
 await expect(fields('Ламинация').last()).toHaveValue('');
 await expect(fields('Подоконник Учебная основа').first()).toHaveValue('2,5');
 await expect(fields('Подоконник Учебная основа').last()).toHaveValue('');
 await qty.fill('5');
 await expect(foam.locator('.r05-stock')).not.toContainText(/дефицит/i);
 await expect(foam.locator('.r06-deficit')).toHaveText('Дефицит 2 баллон');
 await expect(foam.locator('.r06-deficit')).toHaveCSS('color','rgb(255, 133, 133)');
 await foam.locator(':scope > summary').click();
 await expect(qty).toBeHidden();
 await expect(foam.locator('.r06-deficit')).toBeVisible();
 await save.click();
 const changed=await snapshot(page);
 expect(changed.orders[0].normCostOverridesV1.changes).toEqual({'material:foam':{qty:5}});
 await page.reload();
 await materials();
 await expect(qty).toHaveValue('5');
 await expect(foam).toContainText('Количество вручную');
 await foam.getByRole('button',{name:'Вернуть количество по норме'}).click();
 await expect(qty).toHaveValue('2');
 await expect(foam).toContainText('хватает');
 await save.click();
 await page.reload();
 await materials();
 await expect(qty).toHaveValue('2');
 await expect(foam).toContainText('По норме');
 const final=await snapshot(page);
 expect(final.orders[0].normCostOverridesV1?.changes??{}).toEqual({});
 delete final.orders[0].normCostOverridesV1;
 expect(final).toEqual(before);
 expect(errors).toEqual([]);
});
