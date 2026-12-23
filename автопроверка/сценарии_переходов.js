// Сценарные проверки: нажимаем кнопки как человек и сверяем, куда пошёл заказ
const {chromium}=require('playwright');
const URL=process.env.PROTO||'file://'+require('path').resolve(__dirname,'..','prototype.html');
const R=[];
const ord=(p,doc)=>p.evaluate(d=>{const o=ST.orders.find(x=>x.doc===d);return o?JSON.parse(JSON.stringify(o)):null},doc);
const setRole=(p,role,tab)=>p.evaluate(([r,t])=>{ST.role=r;ST.tab=t;ST.open=null;ST.detail=null;render()},[role,tab]);
const visibleDocs=p=>p.evaluate(()=>[...document.querySelectorAll('#screen .ocard .num')].map(e=>e.textContent.replace('№ ','').trim()));
const sheetPrimary=async p=>{await p.locator('.sheet button.g').last().click()};
const card=(p,doc)=>p.locator('#screen .ocard',{hasText:doc}).first();
async function fresh(b){const p=await b.newPage({viewport:{width:420,height:1400}});p.on('dialog',d=>d.accept());p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));await p.goto(URL);await p.waitForTimeout(400);return p}
async function sc(b,name,fn){const TAG=(process.env.TAG||process.env.ТЕГ||'').split(',').filter(Boolean);if(TAG.length&&!TAG.some(t=>name.includes('#'+t))&&!name.includes('#ядро'))return;const p=await fresh(b);let ok=true,msg='';try{await fn(p);if(p.errs.length){ok=false;msg='ошибка страницы: '+p.errs[0]}}catch(e){ok=false;msg=e.message.split('\n')[0].slice(0,160)}R.push([name,ok,msg]);await p.close()}
const eq=(a,b,w)=>{if(a!==b)throw new Error(w+': ожидали «'+b+'», получили «'+a+'»')};
const yes=(c,w)=>{if(!c)throw new Error(w)};
const zoneShip=async(p,doc)=>{await setRole(p,'loader','list');await p.evaluate(d=>{const b=[...document.querySelectorAll('#screen button.zr')].find(x=>x.textContent.includes(d));if(!b)throw new Error('нет заказа в зоне отгрузки: '+d);b.click()},doc)};
const bossProb=p=>p.evaluate(()=>{ST.role='boss';ST.tab='list';ST.filter='prob';ST.q='';ST.open=null;ST.detail=null;render();return document.getElementById('screen').innerText});
async function take(p,role,doc){await setRole(p,role,'list');await card(p,doc).getByRole('button',{name:'Взять в работу'}).click();await setRole(p,role,'orders')}
(async()=>{const b=await chromium.launch();
await sc(b,'Расклейка: заказ → Сборка #этапы #ядро',async p=>{await take(p,'labeler','НФНЛ-003431');await card(p,'НФНЛ-003431').getByRole('button',{name:/Собрать|Расклеить|заказ →/}).first().click();
  const all=p.getByRole('button',{name:/Отметить все/});if(await all.count())await all.first().click();
  await p.getByRole('button',{name:/Передать дальше/}).click();if(await p.locator('.sheet').count())await sheetPrimary(p);
  eq((await ord(p,'НФНЛ-003431')).stage,'pack','этап после расклейки')});
await sc(b,'Сборка: заказ → Отгрузка #этапы #ядро',async p=>{await take(p,'packer','НФНЛ-003355');await p.getByRole('button',{name:/Собрать заказ/}).first().click();
  await p.getByRole('button',{name:/Отметить все/}).first().click();
  const inputs=p.locator('#screen input[type=number]');const o0=await ord(p,'НФНЛ-003355');const pcs=o0.lines.reduce((a,l)=>a+l[1],0);
  const n=await inputs.count();if(n>=2){await inputs.nth(n-2).fill('3');await inputs.nth(n-1).fill(String(pcs))}
  await p.getByRole('button',{name:/Передать дальше/}).click();if(await p.locator('.sheet').count())await sheetPrimary(p);
  const o=await ord(p,'НФНЛ-003355');eq(o.stage,'ship','этап после сборки')});
await sc(b,'Отгрузка: «Уехал» → Готово #этапы #отгрузка #ядро',async p=>{await zoneShip(p,'НФНЛ-003048');await p.locator('.sheet .opt',{hasText:'Уехал'}).first().click();await sheetPrimary(p);
  const o=await ord(p,'НФНЛ-003048');eq(o.stage,'done','этап после отгрузки');yes(!!o.done,'дата готовности не проставлена')});
await sc(b,'Отгрузка: «Не уехал» → проблема менеджеру #проблема #отгрузка',async p=>{await zoneShip(p,'НФНЛ-003048');
  await p.locator('.sheet .opt',{hasText:'Не уехал'}).click();await sheetPrimary(p);
  const o=await ord(p,'НФНЛ-003048');eq(o.stage,'ship','этап не должен меняться');yes(o.hold&&o.problem&&o.problem.reason==='Не уехал','нет проблемы «Не уехал»');
  await setRole(p,'loader','list');yes(/Не уехал/.test(await p.locator('#screen').innerText()),'у грузчика в зоне нет пометки «Не уехал»');
  await setRole(p,'manager','prob');yes((await visibleDocs(p)).includes('НФНЛ-003048'),'менеджер не видит проблему')});
await sc(b,'Фасовщик: «Не хватило пакетов» → менеджеру #проблема',async p=>{await take(p,'packer','НФНЛ-003464');await card(p,'НФНЛ-003464').getByRole('button',{name:'Проблема'}).first().click();
  await p.locator('.sheet select').selectOption('Не хватило пакетов');await sheetPrimary(p);
  const o=await ord(p,'НФНЛ-003464');yes(o.hold&&o.problem&&o.problem.reason==='Не хватило пакетов','проблема не создана');eq(o.stage,'pack','этап');
  await setRole(p,'packer','list');yes(!(await visibleDocs(p)).includes('НФНЛ-003464'),'у фасовщика остался в списке');
  yes((await bossProb(p)).includes('НФНЛ-003464'),'директор не видит проблему')});
await sc(b,'Фасовщик: «Не хватило зерна» → пометка, не проблема #зерно',async p=>{await take(p,'packer','НФНЛ-003464');await card(p,'НФНЛ-003464').getByRole('button',{name:'Проблема'}).first().click();
  await p.locator('.sheet select').selectOption('Не хватило зерна');await sheetPrimary(p);
  const o=await ord(p,'НФНЛ-003464');yes(!!o.grainWait,'пометка зерна не поставлена');yes(!o.hold&&!o.problem,'зерно стало проблемой');
  await setRole(p,'packer','orders');yes(/003464/.test(await p.locator('#screen').innerText()),'заказ пропал у фасовщика (Мои заказы)');
  const txt=await bossProb(p);yes(/зерн/i.test(txt),'директор не видит пометку зерна')});
await sc(b,'Менеджер: «Вернуть в работу» → тот же этап #проблема #этапы',async p=>{await setRole(p,'manager','prob');const before=await ord(p,'НФНЛ-003420');
  await card(p,'НФНЛ-003420').getByRole('button',{name:/вернуть в работу/i}).first().click();
  const o=await ord(p,'НФНЛ-003420');yes(!o.hold&&!o.problem,'проблема не снята');eq(o.stage,before.stage,'этап должен остаться прежним');yes(!!o.resolution,'нет решения менеджера');
  await setRole(p,'labeler','list');yes((await visibleDocs(p)).includes('НФНЛ-003420'),'заказ не вернулся к расклейщице')});
await sc(b,'Допуск «Не грузим»: цех не видит, «Грузим» возвращает #допуск',async p=>{await setRole(p,'packer','list');yes(!(await visibleDocs(p)).includes('НФНЛ-003424'),'фасовщик видит заказ без допуска');
  await p.evaluate(()=>{ST.role='manager';ST.tab='list';ST.detail=ST.orders.find(o=>o.doc==='НФНЛ-003424').id;render()});await p.selectOption('#screen select[aria-label=Допуск]','go');
  const o=await ord(p,'НФНЛ-003424');eq(o.admit,'go','допуск не поменялся');await setRole(p,'packer','list');yes((await visibleDocs(p)).includes('НФНЛ-003424'),'после допуска заказ не появился у фасовщика')});
await sc(b,'Менеджер: перенос даты #перенос',async p=>{await setRole(p,'manager','new');await card(p,'НФНЛ-003438-Н').getByRole('button',{name:/Перенос/}).first().click();
  await p.locator('.sheet button',{hasText:/^\+2\sд/}).click();await sheetPrimary(p);const o=await ord(p,'НФНЛ-003438-Н');
  yes(o.mgr==='move'&&o.moved===1,'перенос не записан');yes(o.ship>'2026-11-02','дата не сдвинулась: '+o.ship)});
await sc(b,'Менеджер: «Передать в работу» новый → Расклейка #этапы #новые',async p=>{await setRole(p,'manager','new');await card(p,'00УФ-001618').getByRole('button',{name:'Передать в работу'}).click();
  eq((await ord(p,'00УФ-001618')).stage,'label','этап нового заказа')});
await sc(b,'Менеджер: загрузка из 1С добавляет 3 новых #загрузка #новые',async p=>{const n0=await p.evaluate(()=>ST.orders.length);await setRole(p,'manager','new');await p.getByRole('button',{name:/Загрузить из 1С/}).click();
  eq(await p.evaluate(()=>ST.orders.length),n0+3,'число заказов');eq(await p.evaluate(()=>ST.orders.filter(o=>o.stage==='new').length),6,'новых')});
await sc(b,'Исполнители не видят допуск и чужие этапы #допуск #роли #ядро',async p=>{for(const [r,st] of [['labeler','label'],['packer','pack'],['loader','ship']]){await setRole(p,r,'list');const t=await p.evaluate(()=>document.getElementById('screen').innerText);yes(!/Не грузим|Допуск/.test(t),r+' видит допуск');
  const docs=await visibleDocs(p);const bad=await p.evaluate(([d,s])=>d.filter(x=>{const o=ST.orders.find(o=>o.doc===x);return o&&o.stage!==s&&o.stage!=='done'}),[docs,st]);yes(bad.length===0,r+' видит заказы чужого этапа: '+bad.join(','))}});
await sc(b,'Недовоз: «Отгрузить что есть» создаёт заказ -Н #недовоз #проблема',async p=>{await p.evaluate(()=>{const o=ST.orders.find(o=>o.doc==='НФНЛ-003464');o.hold=true;o.problem={reason:'Не хватило пакетов',lines:[0],text:'тест',from:'pack',by:'Фасовщик',shortLines:[{i:0,name:o.lines[0][0],short:1,unit:'шт'}]};render()});
  await setRole(p,'manager','prob');await card(p,'НФНЛ-003464').getByRole('button',{name:/остаток → недовоз/}).click();
  const n=await ord(p,'НФНЛ-003464-Н');yes(!!n,'заказ -Н не создан');eq(n&&n.stage,'new','этап недовоза');const o=await ord(p,'НФНЛ-003464');yes(!o.hold&&!o.problem,'проблема не снята')});
await sc(b,'Допуск: у менеджера четыре значения #допуск',async p=>{await setRole(p,'manager','new');const v=await p.evaluate(()=>[...document.querySelector('select[aria-label=Допуск]').options].map(o=>o.value));eq(v.join(','),'go,nopay,noship,stop','значения допуска')});
await sc(b,'Допуск «Грузим без оплаты»: цех работает, менеджер видит пометку #допуск',async p=>{await p.evaluate(()=>{ST.orders.find(o=>o.doc==='НФНЛ-003464').admit='nopay';render()});
  await setRole(p,'packer','list');yes((await visibleDocs(p)).includes('НФНЛ-003464'),'фасовщик не видит заказ без оплаты');
  const t=await p.evaluate(()=>document.getElementById('screen').innerText);yes(!/оплат|Допуск/.test(t),'исполнитель видит пометку допуска');
  await p.evaluate(()=>{ST.bS='pack'});await setRole(p,'manager','list');const tm=await p.evaluate(()=>document.getElementById('screen').innerText);yes(/Грузим без оплаты/.test(tm),'менеджер не видит пометку «без оплаты» на доске этапов (вкладка «Сборка»)')});
await sc(b,'Допуск «Сборка без отгрузки»: фасовщик видит, грузчик нет #допуск',async p=>{await p.evaluate(()=>{ST.orders.find(o=>o.doc==='НФНЛ-003464').admit='noship';ST.orders.find(o=>o.doc==='НФНЛ-003048').admit='noship';render()});
  await setRole(p,'packer','list');yes((await visibleDocs(p)).includes('НФНЛ-003464'),'фасовщик не видит заказ на сборке');
  await setRole(p,'loader','list');yes(!(await visibleDocs(p)).includes('НФНЛ-003048'),'грузчик видит заказ «Сборка без отгрузки»')});
await sc(b,'Состав смены: по расписанию, добавить и убрать, старшего убрать нельзя #смена',async p=>{
  eq(await p.evaluate(()=>crewOf('packer').join(',')),'s2','по расписанию в понедельник — Иван (4/3), Пётр работает 3/4 (Пт–Вс), Олег без графика');
  await setRole(p,'packer','list');await p.getByRole('button',{name:'Состав смены'}).click();
  yes(!(await p.locator('.sheet .opt',{hasText:'Иван Смирнов'}).getByRole('button',{name:'Убрать'}).count()),'у старшего смены есть кнопка «Убрать»');
  await p.locator('.sheet .opt',{hasText:'Олег Дроздов'}).getByRole('button',{name:'Добавить'}).click();
  eq(await p.evaluate(()=>ST.crews.packer.join(',')),'s2,s4','после добавления');
  await p.locator('.sheet .opt',{hasText:'Пётр Кузнецов'}).getByRole('button',{name:'Добавить'}).click();
  eq(await p.evaluate(()=>ST.crews.packer.join(',')),'s2,s4,s3','после второго добавления');
  await p.locator('.sheet .opt',{hasText:'Пётр Кузнецов'}).getByRole('button',{name:'Убрать'}).click();
  eq(await p.evaluate(()=>ST.crews.packer.join(',')),'s2,s4','после замены');
  yes(/Олег Дроздов/.test(await p.locator('#screen .ocard').first().innerText()),'карточка смены не обновилась')});
await sc(b,'Состав смены: пока в роли один человек, блока нет; со вторым появляется сам #смена',async p=>{
  for(const r of ['labeler','loader']){await setRole(p,r,'list');yes(!/Смена сегодня/.test(await p.locator('#screen').innerText()),r+': блок смены показан при одном сотруднике')}
  await p.evaluate(()=>{ST.staff.push({id:'s9',name:'Вера Новикова',roles:['labeler'],contact:'@vera',bound:true,pin:true});SCH().pat.s9={t:'free',from:mondayOf(TODAY)};render()});   // как при «+ Добавить сотрудника»: второй в роли — без графика
  await setRole(p,'labeler','list');yes(/Смена сегодня/.test(await p.locator('#screen').innerText()),'блок смены не появился при втором сотруднике');
  eq(await p.evaluate(()=>crewOf('labeler').join(',')),'s1','новый сотрудник не должен попадать в смену сам');
  await p.getByRole('button',{name:'Состав смены'}).click();
  yes(/последний/.test(await p.locator('.sheet').innerText()),'единственного в смене можно убрать');
  await p.locator('.sheet .opt',{hasText:'Вера Новикова'}).getByRole('button',{name:'Добавить'}).click();
  eq(await p.evaluate(()=>ST.crews.labeler.join(',')),'s1,s9','после добавления')});
await sc(b,'Состав смены: «Как по расписанию» возвращает обычную пару #смена',async p=>{
  const sch=await p.evaluate(()=>schedToday('packer').join(','));await p.evaluate(()=>{ST.crews.packer=['s2','s4'];render()});await setRole(p,'packer','list');await p.getByRole('button',{name:'Состав смены'}).click();
  await p.locator('.sheet').getByRole('button',{name:'Как по расписанию'}).click();
  eq(await p.evaluate(()=>ST.crews.packer.join(',')),sch,'состав по расписанию')});
await sc(b,'Журнал: при передаче этапа записывается текущий состав смены #смена #этапы',async p=>{
  await p.evaluate(()=>{ST.crews.packer=['s2','s4'];ST.role='packer';markDone(ST.orders.find(o=>o.doc==='НФНЛ-003355'));render()});
  eq(await p.evaluate(()=>ST.orders.find(o=>o.doc==='НФНЛ-003355').crewLog.pack.join(',')),'s2,s4','журнал сборки');
  await setRole(p,'boss','staff');await p.getByText('Олег Дроздов').first().click();
  yes(/НФНЛ-003355/.test(await p.locator('#screen').innerText()),'в карточке сотрудника нет последнего задания');
  await p.getByText('Все сотрудники').click();await p.getByText('Пётр Кузнецов').first().click();
  yes(!/НФНЛ-003355/.test(await p.locator('#screen').innerText()),'убранный из смены сотрудник получил чужое задание')});
await sc(b,'Сотрудники: новый сотрудник, личная ссылка-приглашение, пустое имя не принимается #люди',async p=>{
  await setRole(p,'boss','staff');await p.getByRole('button',{name:'+ Добавить'}).click();
  await p.locator('.sheet').getByRole('button',{name:'Добавить'}).click();
  yes(await p.locator('.sheet .pill.bad').isVisible(),'нет сообщения о пустом имени');eq(await p.evaluate(()=>ST.staff.length),await p.evaluate(()=>STAFF0().length),'добавлен без имени');
  await p.locator('.sheet input').first().fill('Тест Тестов');await p.locator('.sheet .chip',{hasText:'Фасовщик'}).click();
  await p.locator('.sheet').getByRole('button',{name:'Добавить'}).click();
  yes(/ceh\.coffee\/i\/[a-z0-9]{12}/.test(await p.locator('.sheet').innerText()),'нет личной ссылки-приглашения');
  await p.locator('.sheet').getByRole('button',{name:'Готово'}).click();
  const t=await p.locator('#screen').innerText();yes(/Тест Тестов/.test(t)&&/ждёт входа/.test(t),'новый сотрудник не в списке');
  eq(await p.evaluate(()=>crewOf('packer').includes(ST.staff.at(-1).id)),false,'новый фасовщик сам попал в сегодняшнюю смену')});
await sc(b,'Сотрудники: раздел «Сотрудники» только у директора #люди #роли',async p=>{
  for(const r of ['labeler','packer','loader','manager']){await setRole(p,r,'list');yes(!/Сотрудники/.test(await p.locator('.tabbar, .side, nav').first().innerText().catch(()=>'')),r+' видит раздел «Сотрудники»')}
  await setRole(p,'boss','staff');yes(/Сотрудники/.test(await p.locator('#screen').innerText()),'директор не видит раздел «Сотрудники»')});
await sc(b,'Сотрудники: без роли добавить нельзя; директору доступна роль директора #люди #роли',async p=>{
  await setRole(p,'boss','staff');await p.getByRole('button',{name:'+ Добавить'}).click();
  yes(await p.locator('.sheet .chip',{hasText:'Директор'}).count()>0,'директору не предложена роль директора');
  await p.locator('.sheet input').first().fill('Без Роли');await p.locator('.sheet').getByRole('button',{name:'Добавить'}).click();
  yes(/хотя бы одну роль/.test(await p.locator('.sheet').innerText()),'нет сообщения о роли');eq(await p.evaluate(()=>ST.staff.length),await p.evaluate(()=>STAFF0().length),'добавлен без роли')});
await sc(b,'Роли: директор добавляет и убирает роли, смена и последняя роль защищены #роли #смена #люди',async p=>{
  await p.evaluate(()=>{crewOf('packer');ST.crews.packer=['s2','s3']});
  await setRole(p,'boss','staff');await p.getByText('Пётр Кузнецов').first().click();
  await p.locator('#screen .chip',{hasText:'Грузчик'}).click();
  eq(await p.evaluate(()=>ST.staff.find(x=>x.id==='s3').roles.join(',')),'packer,loader','роль не добавилась');
  eq(await p.evaluate(()=>multi('loader')),true,'в роли грузчика должно быть двое');
  await p.locator('#screen .chip',{hasText:'Фасовщик'}).click();
  eq(await p.evaluate(()=>ST.crews.packer.join(',')),'s2','убранный фасовщик остался в смене');
  await p.locator('#screen .chip',{hasText:'Грузчик'}).click();
  yes(/хотя бы одна роль/.test(await p.locator('.toast').innerText()),'убрана последняя роль');
  eq(await p.evaluate(()=>ST.staff.find(x=>x.id==='s3').roles.join(',')),'loader','последняя роль сохранена')});
const partial=async p=>{const doc=await p.evaluate(()=>{ST.orders.forEach(x=>{if(x.taker==='packer')x.taker=null});const o=ST.orders.find(x=>x.stage==='pack'&&!x.taker&&x.lines.length>=2&&!x.hold&&!x.problem&&x.admit==='go');return o&&o.doc});yes(!!doc,'нет заказа на сборке из двух позиций');
  await take(p,'packer',doc);await p.getByRole('button',{name:/Собрать заказ/}).first().click();
  await p.getByRole('button',{name:/Сделано частично/}).click();
  const q=await p.evaluate(d=>ST.orders.find(x=>x.doc===d).lines[0][1],doc);
  await p.locator('.sheet input[type=checkbox]').first().check();await p.locator('.sheet input[aria-label="Сколько шт"]').first().fill(String(q));
  const box=p.locator('.sheet input[type=number]:not([aria-label="Сколько шт"])');if(await box.count())await box.last().fill('2');
  p.crew0=await p.evaluate(()=>crewFor('pack').join(','));
  await p.locator('.sheet').getByRole('button',{name:'Сохранить часть'}).click();return doc};
await sc(b,'Частичная сдача: остаток ждёт следующую смену, потом заказ доделывается, итог складывается #частично #этапы #смена',async p=>{
  const doc=await partial(p);let o=await ord(p,doc);
  eq(o.stage,'pack','после частичной сдачи этап не должен меняться');eq(o.parts.length,1,'нет записи о сдаче');yes(!o.taker,'заказ остался за прошлой сменой');
  eq(o.lines0.length,o.lines.length+1,'остаток должен быть без сданной позиции');
  const sum=a=>a.reduce((t,l)=>t+l[1],0);eq(sum(o.lines0),sum(o.lines)+o.parts[0].pcs,'потеряны штуки при частичной сдаче');
  eq(o.parts[0].crew.join(','),p.crew0,'в записи не та смена');
  const kg0=await p.evaluate(d=>{const x=ST.orders.find(y=>y.doc===d);const l=x.parts[0].lines[0];return [x.parts[0].kg,wOf(l[0])*l[1]]},doc);yes(kg0[1]>0,'нет веса у позиции для проверки');eq(Math.round(kg0[0]*1000),Math.round(kg0[1]*1000),'вес сданного не записан или посчитан неверно');
  await p.evaluate(()=>{ST.crews.packer=['s2','s4'];ST.role='packer';ST.tab='list';ST.open=null;render()});
  yes(/собрано .* из/i.test(await card(p,doc).innerText()),'у карточки нет пометки «собрано … из …»');
  await take(p,'packer',doc);await p.getByRole('button',{name:/Собрать заказ/}).first().click();yes(/Уже собрано в прошлые смены/.test(await p.locator('#screen').innerText()),'нет блока о прошлых сменах');
  await p.getByRole('button',{name:/Отметить все/}).first().click();const rest=sum((await ord(p,doc)).lines);
  const inputs=p.locator('#screen input[type=number]');const n=await inputs.count();await inputs.nth(n-2).fill('1');await inputs.nth(n-1).fill(String(rest));
  await p.getByRole('button',{name:/Передать дальше/}).click();if(await p.locator('.sheet').count())await sheetPrimary(p);
  if(await p.locator('.sheet h2',{hasText:'Проверьте количество'}).count()){await p.locator('.sheet .chip').first().click();await sheetPrimary(p)}   // 22.12: по учёту зерна меньше — нужна причина
  o=await ord(p,doc);eq(o.stage,'ship','после доделки этап');eq(o.lines.length,o.parts[0]?o.lines.length:0,'');eq(sum(o.lines),sum(o.parts.flatMap(x=>x.lines))+rest,'итог по заказу не сошёлся');
  eq(String(o.f.pack.boxes),'3','коробки двух смен не сложились (2 + 1)');eq(String(o.f.pack.pcs),String(sum(o.lines)),'штуки двух смен не сложились');
  eq(o.crewLog.pack.join(','),'s2,s4','в журнале финала не та смена');
  yes(o.packLast&&o.packLast.kg>0,'нет веса последней смены');eq(o.packLast.pcs,rest,'штуки последней смены');
  await setRole(p,'boss','staff');await p.getByText('Иван Смирнов').first().click();yes(new RegExp(doc).test(await p.locator('#screen').innerText())&&/частично/.test(await p.locator('#screen').innerText()),'у Ивана нет частичной сдачи');
  await p.getByText('Все сотрудники').click();await p.getByText('Олег Дроздов').first().click();yes(new RegExp(doc).test(await p.locator('#screen').innerText()),'у Олега нет завершения заказа')});
await sc(b,'Частичная сдача: правка заказа и откат закрыты, пока сборка не завершена #частично #этапы',async p=>{
  const doc=await partial(p);await p.evaluate(d=>{const o=ST.orders.find(x=>x.doc===d);ST.role='manager';editSheet(o)},doc);
  yes(/правка недоступна/.test(await p.locator('.toast').innerText()),'правка не закрыта');eq(await p.locator('.sheet').count(),0,'окно правки открылось');
  await p.evaluate(d=>{rollbackSheet(ST.orders.find(x=>x.doc===d),'label')},doc);yes(/откат недоступен/.test(await p.locator('.toast').innerText()),'откат не закрыт');eq((await ord(p,doc)).stage,'pack','этап изменился')});
await sc(b,'Вход по ПИН: верный код пускает, неверный считает попытки, пять ошибок блокируют #вход',async p=>{
  await p.evaluate(()=>pinSheet());const tap=async d=>{for(const c of d)await p.locator('.sheet .pad button',{hasText:new RegExp('^'+c+'$')}).click()};
  await tap('1111');yes(/Осталось попыток: 4/.test(await p.locator('.sheet').innerText()),'нет счётчика попыток');
  await tap('2222');await tap('3333');await tap('4444');await tap('5555');
  yes(/заблокирован/.test(await p.locator('.sheet').innerText()),'нет блокировки после пяти ошибок');
  yes(await p.locator('.sheet .pad button').first().isDisabled(),'кнопки не заблокированы');
  await p.evaluate(()=>{ST.pinTries=0;document.querySelector('.ov').remove();pinSheet()});await tap('1234');
  eq(await p.locator('.sheet').count(),0,'окно входа не закрылось');yes(/Вход выполнен/.test(await p.locator('.toast').innerText()),'нет сообщения о входе')});
await sc(b,'Обжарка: ассистент — имя со счётом смен; люди ставятся на всю смену #обжарка',async p=>{
  await p.evaluate(()=>{ST.role='boss';ST.tab='rplan';ST.rmach='Беска';render()});
  const d=await p.evaluate(()=>addDays(mondayOf(TODAY),3));await p.evaluate(d=>roastCrewSheet('Беска',d,'day'),d);
  const opts=await p.locator('.sheet select[aria-label="Ассистент"] option').allInnerTexts();yes(opts.some(t=>/^Денис Ершов · \d+$/.test(t)),'у имени нет числа смен: '+opts.join('|'));
  const night0=await p.evaluate(d=>shCrew('Беска',d,'night').asst||'',d);
  await p.locator('.sheet select[aria-label="Ассистент"]').selectOption('+');await p.fill('.sheet input[aria-label="Имя нового ассистента"]','Тимур');await sheetPrimary(p);
  eq(await p.evaluate(d=>shCrew('Беска',d,'day').asst,d),'Тимур','ассистент не встал на дневную смену');
  eq(await p.evaluate(d=>shCrew('Беска',d,'night').asst||'',d),night0,'ночная смена не должна меняться');
  yes(await p.evaluate(d=>shiftKeys('Беска',d,'day').every(k=>ST.plan[k].fact||ST.plan[k].asst==='Тимур'),d),'обжарки дневной смены не получили ассистента');
  yes((await p.evaluate(()=>asstNames())).includes('Тимур'),'новое имя не попало в список')});
await sc(b,'Обжарка: Пробат по батчам — позиция, обжарки частями, закрытие #обжарка',async p=>{
  await p.evaluate(()=>{ST.role='boss';ST.tab='rplan';ST.rmach='Пробат';render();posSheet(null,'Пробат',addDays(TODAY,1))});
  await p.locator('.sheet select').selectOption('Бразилия Сантос');await p.fill('.sheet input[aria-label="Сколько обжарок"]','3');await p.fill('.sheet input[aria-label="Кг на вход"]','10');await sheetPrimary(p);
  const k=await p.evaluate(()=>ckey('Пробат',addDays(TODAY,1),Object.keys(ST.plan).filter(k=>k.startsWith('Пробат|'+addDays(TODAY,1)+'|p')).map(k=>kparts(k).s).sort().pop()));
  eq(await p.evaluate(k=>posGreen(ST.plan[k]),k),30,'всего на вход');
  const t=await p.evaluate(()=>ckey('Пробат',TODAY,'p1'));const g0=await p.evaluate(()=>ST.roasted['Малабар']||0);
  await p.evaluate(t=>{ST.role='roaster';render();factSheet(t)},t);await p.fill('.sheet input[aria-label="Получено готового, кг"]','19');await sheetPrimary(p);
  yes(await p.evaluate(t=>posClosed(ST.plan[t]),t),'позиция не закрылась после последней обжарки');eq(await p.evaluate(()=>ST.roasted['Малабар']),g0+19,'готовое не пришло на склад')});
await sc(b,'1С: изменённый заказ — на допроверку, отменённый — из цеха #обмен1с',async p=>{
  const {ch,cn}=await p.evaluate(()=>{const x=changes1C();return {ch:x.ch.doc,cn:x.cn.doc}});
  await p.evaluate(()=>previewChanges());await sheetPrimary(p);
  const o=await ord(p,ch);yes(o.hold&&o.problem&&o.problem.reason==='Изменён в 1С','изменённый заказ не ушёл на допроверку');
  eq(await ord(p,cn),null,'отменённый заказ остался в цехе')});
await b.close();
console.log('\nСценарии:');let bad=0;for(const [n,ok,m] of R){console.log((ok?'✅ ':'❌ ')+n+(m?'  — '+m:''));if(!ok)bad++}console.log('\nИтого: '+(R.length-bad)+' из '+R.length)})()
