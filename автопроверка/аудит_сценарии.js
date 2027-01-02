// Аудит 18.12: сценарии на всё, что добавлено 17–18.12, и на каждую поломку, найденную в аудите.
// Каждый сценарий сначала падал на старом коде (кроме проверок новых функций) — см. АУДИТ_РЕЕСТР.md.
// Запуск: NODE_PATH=<node_modules с playwright> node аудит_сценарии.js   (TAG=метка — только эти)
const {chromium}=require('playwright');
const URL=process.env.PROTO||'file://'+require('path').resolve(__dirname,'..','prototype.html');
const R=[];
async function fresh(b,w){const p=await b.newPage({viewport:{width:w||420,height:1000}});p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());await p.goto(URL);await p.waitForTimeout(300);return p}
async function sc(b,name,fn,w){const TAG=(process.env.TAG||'').split(',').filter(Boolean);if(TAG.length&&!TAG.some(t=>name.includes('#'+t)))return;
  const p=await fresh(b,w);let ok=true,msg='';try{await fn(p);if(p.errs.length){ok=false;msg='ошибка страницы: '+p.errs[0]}}catch(e){ok=false;msg=String(e.message).split('\n')[0].slice(0,200)}R.push([name,ok,msg]);await p.close()}
const ev=(p,f,a)=>p.evaluate(f,a);
const eq=(a,b,w)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(w+': ожидали '+JSON.stringify(b)+', получили '+JSON.stringify(a))};
const ok=(c,w)=>{if(!c)throw new Error(w)};
const noJunk=async(p,w)=>{const t=await ev(p,()=>document.getElementById('screen').innerText);const m=t.match(/\b(null|undefined|NaN)\b/);if(m)throw new Error((w||'экран')+': на экране «'+m[1]+'»: …'+t.slice(Math.max(0,m.index-60),m.index+20).replace(/\s+/g,' '))};
const lastSheetTitle=p=>ev(p,()=>{const h=[...document.querySelectorAll('.sheet h2')].pop();return h?h.textContent:null});
const clickText=(p,t,inSheet)=>ev(p,([t,s])=>{const root=s?[...document.querySelectorAll('.sheet')].pop():document;const b=[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===t);if(!b)throw new Error('нет кнопки «'+t+'»');b.click()},[t,!!inSheet]);

(async()=>{const b=await chromium.launch(process.env.CHROME&&require('fs').existsSync(process.env.CHROME)?{executablePath:process.env.CHROME}:{});

await sc(b,'#склад22 На телефоне склад у кладовщика, обжарщика и менеджера — разделами; рецептуры и сорта — только кладовщику; история давальческого открывается; отгрузка на месте',async p=>{
  for(const r of ['keeper','roaster','manager']){await ev(p,r=>{ST.role=r;ST.tab='store';ST.ssec=null;ST.smode=null;ST.sortOpen=null;render()},r);
    const t=await ev(p,()=>document.getElementById('screen').innerText);ok(/Клиентов/.test(t)&&/Коробки/.test(t),r+': нет разделов');ok(/Список сортов/.test(t)===(r==='keeper'),r+': «Список сортов» не у той роли');ok(!/Сорта сырья/.test(t),r+': лишняя «Сорта сырья»');
    await ev(p,()=>{ST.ssec='toll';render()});await ev(p,()=>document.querySelector('#screen .tl3 button').click());ok(await ev(p,()=>!!ST.sortOpen),r+': история давальческого не открылась');
    await ev(p,()=>{ST.sortOpen=null;render()});await clickText(p,'Отгрузка');ok(await ev(p,()=>/Зона отгрузки/.test(document.getElementById('screen').innerText)),r+': нет отгрузки')}});

await sc(b,'#воскресенье23 Воскресенья в графике нет, пока директор не нажал «+ Вс»; пустое убирается; со сменой колонка видна всем, кнопки нет; обжарщику кнопка не показывается',async p=>{
  for(const dev of ['desk','phone']){await ev(p,d=>{ST.device=d;ST.role='boss';ST.tab='rplan';ST.sunW=null;ST.rday=null;render()},dev);
    const has=()=>ev(p,()=>/Вс 08\.11|Вс\s*8/.test([...document.querySelectorAll('table.rp thead,.dsel')].map(x=>x.textContent).join(' ')));
    ok(!await has(),dev+': воскресенье видно сразу');await ev(p,()=>document.querySelector('.sunb').click());ok(await has(),dev+': не добавилось');
    await ev(p,()=>document.querySelector('.sunb').click());ok(!await has(),dev+': не убралось')}
  await ev(p,()=>{const d=addDays(mondayOf(TODAY),6),src=Object.values(ST.plan).find(c=>c.prod);ST.plan['Беска|'+d+'|p950']={...src,batches:9,shift:'day',fact:null};ST.device='desk';render()});
  ok(await ev(p,()=>!document.querySelector('.sunb')&&/Вс 08\.11/.test(document.querySelector('table.rp thead').textContent)),'со сменой воскресенье не видно или его можно спрятать');
  await ev(p,()=>{ST.role='roaster';ST.tab='rplan';render()});ok(await ev(p,()=>/Вс 08\.11/.test(document.querySelector('table.rp thead').textContent)),'обжарщик не видит воскресную смену');
  await ev(p,()=>{delete ST.plan['Беска|'+addDays(mondayOf(TODAY),6)+'|p950'];render()});ok(await ev(p,()=>!document.querySelector('.sunb')&&!/Вс 08/.test(document.querySelector('table.rp thead').textContent)),'у обжарщика кнопка или пустое воскресенье')},1400);

await sc(b,'#невышел23 Зарплата 5/2: «не вышел» в единственный рабочий день периода — окно не падает, человек остаётся в списке, отметку можно снять',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.device='desk';ST.tab='staff';ST.staffTab='pay';ST.payPer='week';const X={},P=PAYPER();ST.payPer=(P.find(q=>q[2]<=TODAY&&q[3]>=TODAY&&payDays52('s12',q[2],TODAY).length===1)||P[0])[0];render();
    const row=()=>[...document.querySelectorAll('#screen .payr')].find(e=>/Зуева/.test(e.textContent)),day=()=>document.querySelector('.sheet .pd');X.before=row().querySelector('.pays').textContent;row().click();X.n=document.querySelectorAll('.sheet .pd').length;day().click();X.off=/не вышел/.test(day().textContent);X.row=!!row();day().click();X.after=row().querySelector('.pays').textContent;return X});
  eq(r.n,1,'рабочих дней в периоде');ok(r.off&&r.row,'после «не вышел» окно или строка пропали');eq(r.after,r.before,'сумма после снятия отметки');},1400);

await sc(b,'#график23 Новый вид, «График» директора: отборы по этапам и «Просрочено» видны и работают, снять отбор можно',async p=>{
  const r=await ev(p,()=>{setLook('new');ST.role='boss';ST.tab='list';ST.detail=null;ST.filter='work';ST.lmode='gantt';ST.gF='';render();const C=()=>[...document.querySelectorAll('#screen .otm .chip')],n=()=>document.querySelectorAll('#screen .t6 .r6:not(.h6)').length,X={all:n(),chips:C().length};
    C().find(x=>/^Просрочено/.test(x.textContent)).click();X.late=n();X.lateAll=[...document.querySelectorAll('#screen .t6 .r6:not(.h6)')].every(x=>x.classList.contains('late'));C()[0].click();X.back=n();return X});
  eq(r.chips,5,'отборов');ok(r.late>0&&r.late<r.all&&r.lateAll,'отбор «Просрочено» не сработал: '+JSON.stringify(r));eq(r.back,r.all,'после снятия отбора')},1400);

await sc(b,'#недели23 Новый вид, кабинет опта: на виду три последние недели; старая несобранная не прячется; прошлые открываются ссылкой',async p=>{
  const r=await ev(p,()=>{setLook('new');ST.role='boss';ST.tab='clients';const c=WS()[0],W=()=>[...document.querySelectorAll('#screen .wswk b')].map(x=>+x.textContent.replace(/\D/g,'')),X={};ST.client='ws:'+c.id;ST.wsWk=null;ST.wsOld=null;render();X.all=c.weeks.map(w=>w.wk).sort((a,b)=>a-b);X.a=W();
    document.querySelector('.wsold').click();X.b=W();document.querySelector('.wsold').click();X.c=W();const o=X.all[0];c.log=c.log.filter(e=>e.wk!==o);render();X.d=W();X.o=o;return X});
  eq(r.a,r.all.slice(-3),'на виду');eq(r.b,r.all,'по ссылке — все');eq(r.c,r.a,'свернулось');ok(r.d.includes(r.o)&&r.d.length===4,'старая несобранная неделя спрятана: '+r.d)},1400);

await sc(b,'#перенос22 Проблемный заказ: кнопка переноса одна; без галочки проблема остаётся, с галочкой закрывается',async p=>{
  await ev(p,()=>{ST.role='manager';ST.tab='prob';render()});
  const n=await ev(p,()=>[...document.querySelectorAll('#screen .ocard')].map(c=>[...c.querySelectorAll('button')].filter(x=>/^Перен/.test(x.textContent)).length));ok(n.every(x=>x<=1),'две кнопки переноса в карточке: '+n);
  const move=async keep=>{const cnt=await ev(p,()=>ST.orders.filter(o=>o.problem).length);await ev(p,()=>[...document.querySelectorAll('#screen button')].find(x=>x.textContent==='Перенести…').click());
    if(keep)await ev(p,()=>{document.querySelector('.sheet input[type=checkbox]').click()});await ev(p,()=>[...document.querySelectorAll('.sheet button')].find(x=>/^\+1\sд/.test(x.textContent)).click());await clickText(p,'Перенести',true);
    return cnt-await ev(p,()=>ST.orders.filter(o=>o.problem).length)};
  eq(await move(true),0,'без галочки проблема должна остаться');eq(await move(false),1,'с галочкой проблема должна закрыться')});


await sc(b,'#состав Фасовщик: «Состав смены» открывает состав фасовщиков, а не смену обжарки',async p=>{
  await ev(p,()=>{ST.role='packer';ST.tab='list';render()});await clickText(p,'Состав смены');
  eq(await lastSheetTitle(p),'Состав смены','заголовок окна');await noJunk(p,'окно состава');});

await sc(b,'#состав Директор: смена обжарки открывается окном людей смены (Беска)',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='rplan';render()});
  await ev(p,()=>{const x=document.querySelector('button.shw:not([disabled])');if(!x)throw new Error('нет кнопки людей смены');x.click()});
  const t=await lastSheetTitle(p);ok(/Беска · (дневная|ночная|день|ночь)/i.test(t)||/смена/.test(t),'заголовок окна смены обжарки: '+t);ok(!/undefined/.test(t),'в заголовке undefined: '+t);});

await sc(b,'#данные Номера заказов не повторяются',async p=>{
  const d=await ev(p,()=>{const c={};ST.orders.forEach(o=>{c[o.doc]=(c[o.doc]||0)+1});return Object.keys(c).filter(k=>c[k]>1)});eq(d,[],'повторяющиеся номера');});

await sc(b,'#допуск Менеджер меняет допуск у заказа, который уже в работе (карточка заказа)',async p=>{
  await ev(p,()=>{ST.role='manager';ST.tab='list';ST.detail=ST.orders.find(o=>o.doc==='НФНЛ-003424').id;render()});
  const has=await ev(p,()=>!!document.querySelector('#screen select[aria-label=Допуск]'));ok(has,'в карточке заказа нет выбора допуска');
  await p.selectOption('#screen select[aria-label=Допуск]','go');eq(await ev(p,()=>ST.orders.find(o=>o.doc==='НФНЛ-003424').admit),'go','допуск после выбора');
  await ev(p,()=>{ST.role='packer';ST.tab='list';ST.detail=null;render()});ok(await ev(p,()=>document.getElementById('screen').innerText.includes('003424')),'после допуска заказ не появился у фасовщика');});

await sc(b,'#состав «Состав смены»: после «Добавить» окно одно, а не стопка окон; «Как по расписанию» — по сегодняшнему расписанию',async p=>{
  await ev(p,()=>{ST.role='packer';ST.tab='list';render()});await clickText(p,'Состав смены');
  await ev(p,()=>{const o=[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('.opt')].find(x=>x.textContent.includes('Олег'));o.querySelector('button').click()});
  eq(await ev(p,()=>document.querySelectorAll('.sheet').length),1,'окон «Состав смены» после «Добавить»');
  await clickText(p,'Как по расписанию',true);eq(await ev(p,()=>document.querySelectorAll('.sheet').length),1,'окон после «Как по расписанию»');
  eq(await ev(p,()=>ST.crews.packer.join(',')),await ev(p,()=>schedToday('packer').join(',')),'«Как по расписанию» должно ставить сегодняшнее расписание');});

await sc(b,'#состав Два старших смены: второго старшего в чужой смене можно убрать, «вы» — только у того, кто смотрит',async p=>{
  await ev(p,()=>{ST.role='packer';ST.tab='list';(ST.meId={}).packer='s2';render()});await clickText(p,'Состав смены');
  await ev(p,()=>{[...document.querySelector('.sheet').querySelectorAll('.opt')].find(x=>x.textContent.includes('Пётр')).querySelector('button').click()});
  const t=await ev(p,()=>[...document.querySelector('.sheet').querySelectorAll('.opt')].find(x=>x.textContent.includes('Пётр')).innerText);
  ok(/Убрать/.test(t)&&!/вы/.test(t),'у второго старшего: '+t.replace(/\s+/g,' '));});

// ---------- новое 17–18.12
const capCheck=p=>ev(p,()=>{const bad=[];for(let i=0;i<7;i++){const d=addDays(TODAY,i);['day','night'].forEach(sh=>{const n=shiftBatches('Беска',d,sh);if(n>BESKA_CAP[sh])bad.push(d+' '+sh+': '+n+' > '+BESKA_CAP[sh]);
  const auto=shiftKeys('Беска',d,sh).filter(k=>ST.plan[k].auto&&!ST.plan[k].fact);if(auto.length&&!shCrew('Беска',d,sh).roaster)bad.push(d+' '+sh+': автоплан поставил в смену без обжарщика')})}return bad});

await sc(b,'#опт «Опт равномерно»: розница и опт встают, смены не переполнены, в смены без людей не ставится',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='rplan';render();ST.apMode='ws';autoPlanSheet()});await noJunk(p,'окно плана');
  await clickText(p,'Поставить в график',true);const t=await ev(p,()=>document.getElementById('screen').innerText);
  eq(await capCheck(p),[],'переполненные смены');});

await sc(b,'#опт «Опт равномерно»: в день один сорт опта (второй — только когда первый кончился)',async p=>{
  const r=await ev(p,()=>{ST.role='boss';const E=wsEvenPlan();return E.R.map(d=>{const L=E.daySort[d]||[];return {d,n:L.length,first:L[0]?L[0].nbAll-L[0].placed:null,firstShort:L[0]?!!L[0].greenShort:false}})});
  r.forEach(x=>{if(x.n>1)ok(x.first===0||x.firstShort,x.d+': два сорта опта, хотя первый не кончился')});});

await sc(b,'#автоплан Большая нужда (900 и 300 кг): без ошибки, Беска, смены не переполнены',async p=>{
  const r=await ev(p,()=>{ST.role='boss';const orig=coverByDay,days=orig()[0].cells.map(c=>c.d);window.coverByDay=()=>[{name:'Бразилия Сантос',cells:days.map((d,i)=>({d,miss:i===2?900:i===4?300:0}))}];
    try{const P=autoRoastPlan('eve');ST.apMode='eve';autoPlanSheet();[...document.querySelectorAll('.sheet button')].find(b=>b.textContent.includes('Поставить')).click();return {beska:P.items.filter(x=>x.m==='Беска').reduce((a,x)=>a+x.n,0),late:P.items.filter(x=>x.d>x.for).length}}finally{window.coverByDay=orig}});
  ok(r.beska>=12,'на Беску встало мало батчей: '+r.beska);eq(r.late,0,'обжарок позже срока отгрузки');eq(await capCheck(p),[],'переполненные смены');});

await sc(b,'#клиенты Неделя по клиентам: итоги строк = батчи в графике, «Свободно» не отрицательное',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='rplan';render();ST.apMode='ws';autoPlanSheet();[...document.querySelectorAll('.sheet button')].find(b=>b.textContent.includes('Поставить')).click();document.querySelectorAll('.ov').forEach(x=>x.remove());ST.rgroup='client';render()});await noJunk(p,'неделя по клиентам');
  const r=await ev(p,()=>{const W=mondayOf(TODAY),D=[0,1,2,3,4,5,6].map(i=>addDays(W,i)),tot={};D.forEach(d=>['day','night'].forEach(sh=>shiftKeys('Беска',d,sh).forEach(k=>{const b=blockOf(ST.plan[k]);tot[b]=(tot[b]||0)+(ST.plan[k].batches||0)})));
    const g=document.querySelector('.cwg'),cells=[...g.children],names=[...g.querySelectorAll('.cwn')].map(e=>e.textContent),shown={};names.forEach(n=>{const i=cells.findIndex(c=>c.textContent===n&&c.classList.contains('cwn'));if(i>=0&&cells[i+8])shown[n]=+cells[i+8].textContent});
    const free=[...g.querySelectorAll('.cwf')].map(e=>e.textContent);return {tot,shown,free}});
  ok(Object.entries(r.shown).some(([n,v])=>n!=='Розница'&&n!=='Свободно'&&v>0),'опт не появился в неделе по клиентам: '+JSON.stringify(r.shown));
  Object.entries(r.shown).forEach(([n,v])=>{if(n==='Свободно')return;const key=Object.keys(r.tot).find(k=>k===n);eq(v,key?r.tot[key]:0,'итог «'+n+'»')});
  ok(r.free.every(x=>x==='—'||+x>=0),'отрицательное «Свободно»: '+r.free.join(','));});

await sc(b,'#доска Комментарий директора: добавить, видно одной строкой, правка, удалить',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='list';ST.lmode='board';ST.filter='work';render()});
  await ev(p,()=>document.querySelector('.bdc.add').click());await p.fill('.sheet textarea','Клиент просил к 10:00');await clickText(p,'Сохранить',true);
  const t=await ev(p,()=>[...document.querySelectorAll('.bdc')].map(e=>e.textContent).find(x=>x.includes('10:00')));ok(t,'комментарий не виден на доске');
  const o=await ev(p,()=>{const x=ST.orders.find(o=>o.bcmt);return x&&{doc:x.doc,t:x.bcmt.t}});eq(o&&o.t,'Клиент просил к 10:00','комментарий в заказе');
  await ev(p,()=>[...document.querySelectorAll('.bdc')].find(e=>e.textContent.includes('10:00')).click());await clickText(p,'Удалить',true);
  eq(await ev(p,()=>ST.orders.some(o=>o.bcmt)),false,'комментарий не удалился');
  await ev(p,()=>{ST.role='packer';ST.tab='list';render()});ok(!(await ev(p,()=>document.querySelector('.bdc'))),'фасовщик видит комментарии директора');});

await sc(b,'#расписание 4/3 и 3/4 закрывают неделю; «В свободные дни» встаёт туда, где никого',async p=>{
  const r=await ev(p,()=>{const W=mondayOf(TODAY),D=[0,1,2,3,4,5,6].map(i=>addDays(W,i));const S=SCH();S.pat.s2={t:'4/3',from:W};S.pat.s3={t:'3/4',from:W};S.pat.s4={t:'fill',from:W};
    const iv=D.map(d=>schedWorks('s2',d)),pt=D.map(d=>schedWorks('s3',d));schedSet('s2',D[1],false);const ol=schedWorks('s4',D[1]);return {iv,pt,ol}});
  eq(r.iv,[true,true,true,true,false,false,false],'Иван 4/3');eq(r.pt,[false,false,false,false,true,true,true],'Пётр 3/4');eq(r.ol,true,'«В свободные дни» не встал на день, где Иван выходной');});

await sc(b,'#расписание Подмена: попросил → другой взял → расписание поменялось само, второй раз взять нельзя',async p=>{
  const r=await ev(p,()=>{const d=addDays(mondayOf(TODAY),4);ST.role='packer';SWAPS().push({id:1,role:'packer',from:'s3',d,note:'',by:null});const q=SWAPS()[0];
    const before=[schedWorks('s3',d),schedWorks('s4',d)];swapTake(q,'s4');const after=[schedWorks('s3',d),schedWorks('s4',d)];swapTake(q,'s2');return {before,after,by:q.by,iv:schedWorks('s2',d)}});
  eq(r.before,[true,false],'до подмены');eq(r.after,[false,true],'после подмены');eq(r.by,'s4','кто взял');eq(r.iv,false,'взятую подмену смог взять второй');});

await sc(b,'#расписание Директор правит касанием: ✓ → выходной, пусто → рабочий',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.staffTab='sched';render()});
  const d=await ev(p,()=>{const b=document.querySelector('.scwrap button.sdc.on');if(!b)throw new Error('у директора нет нажимаемых дней');const row=[...b.parentNode.children];return true});
  const r=await ev(p,()=>{const W=mondayOf(TODAY),before=schedWorks('s2',W);const btns=[...document.querySelectorAll('.scwrap')][0].querySelectorAll('button.sdc');btns[0].click();return {before,after:schedWorks('s2',W)}});
  eq(r.after,!r.before,'день Ивана после нажатия директора');await noJunk(p,'расписание у директора');});

await sc(b,'#выплаты Пропорционально с 6%: сумма = введённой, налог 6%, в зарплату = перевод − налог, долг уменьшился ровно на это',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.staffTab='pay';render()});
  const before=await ev(p,()=>Object.fromEntries(payBal().map(b=>[b.x.id,b.debt])));
  await ev(p,()=>payOutSheet());await p.fill('.sheet input[type=number]','100000');await clickText(p,'Никого',true);
  for(const n of ['Иван Смирнов','Пётр Кузнецов','Анна Петрова'])await ev(p,n=>[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('.pkr')].find(b=>b.textContent.includes(n)).click(),n);
  await ev(p,()=>[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('.pkr')].find(b=>b.textContent.includes('6%')).click());
  await clickText(p,'Записать выплату',true);
  const r=await ev(p,()=>{const L=PAID().filter(x=>x.d===TODAY);return {L:L.map(x=>({sid:x.sid,g:x.gross,t:x.tax,n:x.net})),after:Object.fromEntries(payBal().map(b=>[b.x.id,b.debt]))}});
  eq(r.L.length,3,'выплат записано');eq(r.L.reduce((a,x)=>a+x.t,0),6000,'налог итогом ровно 6% от 100 000');const G=r.L.reduce((a,x)=>a+x.g,0);ok(Math.abs(G-100000)<=2,'сумма переводов '+G);
  r.L.forEach(x=>{eq(x.n,x.g-x.t,'в зарплату = перевод − налог у '+x.sid);ok(Math.abs(x.t-x.g*0.06)<=1,'налог не 6% у '+x.sid);eq(before[x.sid]-r.after[x.sid],x.n,'долг уменьшился не на «в зарплату» у '+x.sid)});
  await noJunk(p,'зарплата после выплаты');});

await sc(b,'#выплаты Нельзя выплатить больше долга',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.staffTab='pay';render();payOutSheet()});await p.fill('.sheet input[type=number]','99999999');
  const n0=await ev(p,()=>PAID().length);await clickText(p,'Записать выплату',true);eq(await ev(p,()=>PAID().length),n0,'записана выплата больше долга');});

await sc(b,'#коробки Маленькая коробка: по умолчанию 6 кг, у клиента с настройкой — свой вес',async p=>{
  const r=await ev(p,()=>{const L=[['Тест, 250 гр',48,'шт']];window.wOf0=wOf;const B=BX();B.byClient['Кл8']={small:8};
    const k=boxKind('Бразилия Сантос, СТМ, 250 гр');return {k,cap:B.kinds.small.cap,def:boxCap('small','Нет такого'),c8:boxCap('small','Кл8')}});
  eq(r.cap,6,'маленькая по умолчанию');eq(r.def,6,'для клиента без настройки');eq(r.c8,8,'для клиента с настройкой');});

await sc(b,'#вход Приглашение: открыли — сгорело; второй раз и посторонний — одна пустая 404',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.empl='s4';render();inviteSheet(staffById('s4'))});
  ok(/ceh\.coffee\/i\/[a-z0-9]{12}/.test(await ev(p,()=>document.querySelector('.sheet').innerText)),'нет ссылки');
  await clickText(p,'Открыть как сотрудник',true);for(let k=0;k<2;k++)for(const c of '2580')await ev(p,c=>[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('.pad button')].find(b=>b.textContent===c).click(),c);
  const s4=await ev(p,()=>{const x=staffById('s4');return {used:!!x.inv.used,bound:x.bound}});eq(s4,{used:true,bound:true},'после первого входа');
  await ev(p,()=>inviteOpen(staffById('s4')));const t=await ev(p,()=>{const d=document.querySelector('.blk404');return d?d.innerText:null});eq(t&&t.replace(/\s+/g,' '),'404 Страница не найдена','повторное открытие ссылки');
  eq(await ev(p,()=>document.querySelectorAll('.sheet').length),0,'под 404 видно окно');
  await ev(p,()=>{document.querySelector('.blk404').remove();pinSheet(true)});eq(await ev(p,()=>document.querySelectorAll('.sheet').length),0,'посторонний видит окно');ok(await ev(p,()=>!!document.querySelector('.blk404')),'посторонний не видит 404');});

await sc(b,'#выплаты Смена графика не меняет прошлое: заработок за прошлые дни и прошлые выходы те же',async p=>{
  const r=await ev(p,()=>{const R0=(payRows(PAY_FROM(),addDays(TODAY,-1)).find(r=>r.x.id==='s5')||{total:0}).total,d0=[...Array(14)].map((_,i)=>schedWorks('s5',addDays(TODAY,-14+i)));
    ST.role='loader';ST.tab='me';render();const pick=v=>{const s=document.querySelector('#screen select.scp');s.value=v;s.dispatchEvent(new Event('change'))};pick('2/2');
    const R1=(payRows(PAY_FROM(),addDays(TODAY,-1)).find(r=>r.x.id==='s5')||{total:0}).total,d1=[...Array(14)].map((_,i)=>schedWorks('s5',addDays(TODAY,-14+i)));
    pick('free');const R2=(payRows(PAY_FROM(),addDays(TODAY,-1)).find(r=>r.x.id==='s5')||{total:0}).total;
    return {R0,R1,R2,d0,d1,pat:SCH().pat.s5.t}});
  eq(r.pat,'free','график не поменялся');eq(r.d1,r.d0,'прошлые выходы после смены графика');eq(r.R1,r.R0,'заработок за прошлое после «2/2»');eq(r.R2,r.R0,'заработок за прошлое после «Без графика»');});

// ---------- путь директора: каждый экран и режим, телефон и компьютер — без мусора на экране, без ошибок, без вылезания за край
const DIR_STATES=[['sum',{}],['list',{filter:'work',lmode:'board'}],['list',{filter:'work',lmode:'gantt'}],['list',{filter:'work',lmode:'table'}],['list',{filter:'new'}],['list',{filter:'prob'}],['list',{filter:'done'}],['list',{filter:'all'}],
  ['clients',{}],['rplan',{rgroup:''}],['rplan',{rgroup:'client'}],['rplan',{rmach:'Пробат'}],['rplan',{rmode:'log'}],['store',{}],['staff',{staffTab:'people'}],['staff',{staffTab:'sched'}],['staff',{staffTab:'pay'}],['staff',{staffTab:'shifts'}],['rep',{}]];
for(const [w,dev] of [[420,'телефон'],[1280,'компьютер']])await sc(b,'#директор Все экраны директора ('+dev+'): без null/NaN, без ошибок, ничего не вылезает',async p=>{
  const bad=[];for(const [tab,extra] of DIR_STATES){const r=await ev(p,([tab,extra,desk])=>{ST.role='boss';ST.device=desk?'desk':'phone';ST.detail=null;ST.open=null;ST.empl=null;Object.assign(ST,{rgroup:'',rmach:null,rmode:'plan'},extra);ST.tab=tab;
      document.querySelectorAll('.ov').forEach(x=>x.remove());render();const sc=document.getElementById('screen'),t=sc.innerText,m=t.match(/\b(null|undefined|NaN)\b/);
      const W=sc.getBoundingClientRect().right,over=[...sc.querySelectorAll('button,b,span,small,h2,td')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>W+2&&!e.closest('.twrap,.scwrap,.ocard[style*=overflow],.payseg,.chips,.seg2,.daynav,.v2,.gwrap,table,.clh,.tabbar,.side')}).slice(0,2).map(e=>e.tagName+':'+e.textContent.trim().slice(0,30));
      return {junk:m?t.slice(Math.max(0,m.index-50),m.index+10).replace(/\s+/g,' '):null,over}},[tab,extra,w>1000]);
    if(r.junk)bad.push(tab+JSON.stringify(extra)+': «'+r.junk+'»');if(r.over.length)bad.push(tab+JSON.stringify(extra)+': за краем '+r.over.join(', '))}
  eq(bad,[],'замечания по экранам директора');},w);

await sc(b,'#склад Ручная сверка: сборка заказа списывает с готового ровно его сырьё',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.doc==='НФНЛ-003355'),need=needOf(o).m||autoNeed(o).m,before={...ST.roasted};ST.role='packer';markDone(o,{pcs:o.lines.reduce((a,l)=>a+l[1],0),boxes:1});
    const diff={};Object.keys({...before,...ST.roasted}).forEach(k=>{const d=Math.round(((before[k]||0)-(ST.roasted[k]||0))*1000)/1000;if(d)diff[k]=d});
    const exp={};Object.entries(need||{}).forEach(([k,v])=>{if(v)exp[k]=Math.round(v*1000)/1000});return {diff,exp,stage:o.stage}});
  const srt=o=>Object.fromEntries(Object.entries(o).sort());eq(r.stage,'ship','этап после сборки');eq(srt(r.diff),srt(r.exp),'списано с готового');});

for(const [w,dev] of [[360,'узкий телефон'],[420,'телефон'],[1280,'компьютер']])await sc(b,'#роли Все вкладки всех ролей ('+dev+'): без null/NaN, без ошибок, ничего не вылезает',async p=>{
  const bad=await ev(p,desk=>{const bad=[];for(const role of ['roaster','keeper','labeler','packer','loader','manager','boss'])for(const [tab] of tabsFor(role)){
      ST.role=role;ST.device=desk?'desk':'phone';ST.detail=null;ST.open=null;ST.empl=null;ST.tab=tab;document.querySelectorAll('.ov').forEach(x=>x.remove());
      try{render()}catch(e){bad.push(role+'/'+tab+': ошибка '+e.message);continue}
      const sc=document.getElementById('screen'),t=sc.innerText,m=t.match(/\b(null|undefined|NaN)\b/);if(m)bad.push(role+'/'+tab+': «'+t.slice(Math.max(0,m.index-50),m.index+10).replace(/\s+/g,' ')+'»');
      if(sc.scrollWidth>sc.clientWidth+2)bad.push(role+'/'+tab+': горизонтальная прокрутка экрана');
      const R_=sc.getBoundingClientRect(),scrl=e=>{for(let x=e.parentElement;x&&x!==sc;x=x.parentElement){const o=getComputedStyle(x).overflowX;if(o==='auto'||o==='scroll')return true}return false};
      const out=[...sc.querySelectorAll('b,span,small,button,h2,h3,td,th,label,i,em,strong,p,a')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&e.childElementCount===0&&e.textContent.trim()&&r.right>R_.right+1&&!scrl(e)&&!e.closest('.tabbar,.toast')}).slice(0,3).map(e=>'«'+e.textContent.trim().slice(0,24)+'»');
      if(out.length)bad.push(role+'/'+tab+': за правым краем '+out.join(', '));}
    return bad},w>1000);
  eq(bad,[],'замечания');},w);

// ---------- находки независимого проверяющего (этап 5)
await sc(b,'#п5 Л1 Грузчик не видит и не может отгрузить заказ «Не грузим» / «Сборка без отгрузки»',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(o=>o.id==='o10');o.stage='ship';o.ship=TODAY;o.admit='stop';const o2=ST.orders.find(o=>o.doc==='НФНЛ-003048');o2.admit='noship';ST.role='loader';ST.tab='zone';render();const t=document.getElementById('screen').innerText;return [t.includes(o.doc),t.includes('003048')]});
  eq(r,[false,false],'в зоне отгрузки видны заказы без допуска к отгрузке');});
await sc(b,'#п5 Л2 «Смены фасовки»: выбор старшего другой смены не снимает прежнего',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.staffTab='sched';render();const s=document.querySelector('[aria-label="Старший — Смена 1 · Пн–Чт"]');s.value='s3';s.dispatchEvent(new Event('change'));return {lead:staffById('s2').lead,pat:SCH().pat.s2.t,p3:SCH().pat.s3.t}});
  eq(r,{lead:true,pat:'4/3',p3:'3/4'},'после отказа');});
await sc(b,'#п5 Л3 Исполнители не видят комментарий директора в карточке заказа',async p=>{
  const r=await ev(p,()=>{ST.orders.forEach(o=>o.bcmt={t:'СЕКРЕТ-КОММЕНТ',d:TODAY,who:'менеджер по продажам'});const out={};for(const role of ['packer','labeler','loader']){ST.role=role;ST.tab='list';ST.detail=ST.orders.find(o=>o.stage!=='done'&&o.stage!=='new').id;render();out[role]=document.getElementById('screen').innerText.includes('СЕКРЕТ')}
    ST.role='manager';render();out.mgr=document.getElementById('screen').innerText.includes('СЕКРЕТ');return out});
  eq(r,{packer:false,labeler:false,loader:false,mgr:true},'кто видит комментарий');});
await sc(b,'#п5 Л4 Страница 404 не пропадает через пару секунд (таймер уведомления)',async p=>{
  await ev(p,()=>{say('уведомление');inviteOpen(staffById('s4'))});await p.waitForTimeout(2800);
  ok(await ev(p,()=>!!document.querySelector('.blk404')),'404 пропала, видна платформа');});
await sc(b,'#п5 «Скопировать ссылку» без доступа к буферу — без ошибки страницы',async p=>{
  await ev(p,()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('Write permission denied'))},configurable:true});ST.role='boss';ST.tab='staff';render();inviteSheet(staffById('s4'))});
  await clickText(p,'Скопировать ссылку',true);await p.waitForTimeout(300);});
await sc(b,'#п5 Окно Cropster без обжарок «по плану» — без «null»',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='rplan';ST.rmode='log';render();Object.values(ST.plan).forEach(c=>{if(c.fact)c.fact.byPlan=false});odataSheet(mondayOf(TODAY))});await clickText(p,'Получить из Cropster (демо)',true);
  const t=await ev(p,()=>document.querySelector('.sheet').innerText);ok(!/\bnull\b/.test(t),'в окне «null»');});

await sc(b,'#п5ч Ч5 Опт равномерно не жарит позже последней отгрузки клиента',async p=>{
  const bad=await ev(p,()=>{setRoastShift('s8',addDays(mondayOf(TODAY),5),'day');ST.role='boss';const E=wsEvenPlan(),bad=[];E.rows.forEach(r=>{const last=wsOpen(r.W).filter(o=>o.mon<=mondayOf(TODAY)).flatMap(o=>o.picks.map(pk=>pk.d)).sort().pop();r.got.forEach(g=>{if(last&&g.d>=last&&!(last<=TODAY&&g.d===TODAY))bad.push(r.W.name+' '+r.n+': жарим '+g.d+', последняя отгрузка '+last)})});return bad});
  eq(bad,[],'обжарка опта позже отгрузки');});
await sc(b,'#п5ч Ч6 В воскресенье (его нет в графике Пн–Сб) автоплан ничего не ставит',async p=>{
  const r=await ev(p,()=>{const sun=addDays(mondayOf(TODAY),6);setRoastShift('s8',sun,'day');ST.role='boss';const E=wsEvenPlan(),P=autoRoastPlan('eve');return {ws:E.rows.reduce((a,r)=>a+r.got.filter(g=>wdOf(g.d)===6).reduce((b,g)=>b+g.n,0),0),ret:P.items.filter(x=>wdOf(x.d)===6).length}});
  eq(r,{ws:0,ret:0},'поставлено в воскресенье');});
await sc(b,'#п5ч Ч7 Выплата: сумма переводов ровно = введённой, налог ровно 6% от неё, после выплаты максимума долг 0 и без «переплаты 1 ₽»',async p=>{
  await ev(p,()=>{ST.role='boss';ST.tab='staff';ST.staffTab='pay';render();payOutSheet()});
  await ev(p,()=>[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('.pkr')].find(b=>b.textContent.includes('6%')).click());
  const mx=await ev(p,()=>payBal().filter(b=>b.debt>0).reduce((a,b)=>a+b.debt+Math.round(b.debt*0.06/0.94),0)),tx=await ev(p,()=>payBal().filter(b=>b.debt>0).reduce((a,b)=>a+Math.round(b.debt*0.06/0.94),0));
  await p.fill('.sheet input[type=number]',String(mx));await clickText(p,'Записать выплату',true);
  const r=await ev(p,()=>{const L=PAID().filter(x=>x.d===TODAY);return {G:L.reduce((a,x)=>a+x.gross,0),T:L.reduce((a,x)=>a+x.tax,0),over:payBal().filter(b=>b.over>0).map(b=>b.x.name+' '+b.over),debt:payBal().reduce((a,b)=>a+b.debt,0)}});
  eq(r.G,mx,'сумма переводов');eq(r.T,tx,'налог (6% сверх долга каждого)');eq(r.over,[],'переплата');eq(r.debt,0,'долг после «закрыть весь долг»');});
await sc(b,'#п5ч Ч9 Демо-начисления фасовщиков — по их графику (Иван Пн–Чт, Пётр Пт–Вс)',async p=>{
  const bad=await ev(p,()=>EARN().filter(e=>(e.sid==='s2'&&wdOf(e.d)>3)||(e.sid==='s3'&&wdOf(e.d)<4)).map(e=>e.sid+' '+e.d).slice(0,5));eq(bad,[],'начисления не в свой день');});
await sc(b,'#п5ч Ч10 Ассистенты в графике обжарки — только сотрудники с ролью ассистента',async p=>{
  const bad=await ev(p,()=>{const A=ST.staff.filter(x=>hasRole(x,'assistant')).map(x=>x.name);const set=new Set();Object.values(ST.plan).forEach(c=>{if(c.asst)set.add(c.asst)});Object.values(ST.crew||{}).forEach(c=>{if(c.asst)set.add(c.asst)});return [...set].filter(n=>!A.includes(n))});
  eq(bad,[],'неизвестные ассистенты');});
await sc(b,'#п5ч Ч11 Автоплан не ставит в Пробат больше, чем он успевает за день',async p=>{
  const r=await ev(p,()=>{ST.role='boss';const orig=coverByDay,days=orig()[0].cells.map(c=>c.d);window.coverByDay=()=>[{name:'Бразилия Сантос',cells:days.map((d,i)=>({d,miss:i===2?7000:0}))}];
    try{const P=autoRoastPlan('eve'),by={};P.items.filter(x=>x.m==='Пробат').forEach(x=>{by[x.d]=(by[x.d]||0)+x.n});return {by,cap:probatCap()}}finally{window.coverByDay=orig}});
  Object.entries(r.by).forEach(([d,n])=>ok(n<=r.cap,d+': Пробат '+n+' б. при мощности '+r.cap+' б./день'));});
await sc(b,'#п5ч Ч13 Частичная сборка списывает зерно и когда директор уточнил сырьё',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.stage==='pack'&&x.lines.length>=2&&Object.keys(autoNeed({lines:[x.lines[0]]}).m||{}).length);if(!o)throw new Error('нет заказа с рецептурой на сборке');o.need={...autoNeed(o).m};const before={...ST.roasted};ST.role='packer';partCommit(o,[{i:0,qty:o.lines[0][1]}],1);
    const d=Object.keys(before).reduce((a,k)=>a+Math.max(0,(before[k]||0)-(ST.roasted[k]||0)),0);return d});
  ok(r>0,'частичная сборка не списала зерно');});

await sc(b,'#склад О1 Директор увеличивает сырьё собранного заказа сверх склада — склад не уходит в минус, понятное сообщение',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.stage==='ship'&&x.used&&Object.keys(x.used).length),n=Object.keys(o.used)[0],have=ST.roasted[n],lim=availR(n),need0=JSON.stringify(o.need||null);ST.role='boss';needSheet(o);
    const sh=[...document.querySelectorAll('.sheet')].pop(),inp=sh.querySelector('input[aria-label="'+n+'"]');inp.value=String((o.used[n]||0)+lim+50)/* 22.12: сверх склада и сегодняшней обжарки */;inp.dispatchEvent(new Event('change'));[...sh.querySelectorAll('button')].find(b=>b.textContent==='Сохранить').click();
    return {left:ST.roasted[n],have,same:JSON.stringify(o.need||null)===need0,msg:(document.querySelector('.toast')||{}).textContent||''}});
  eq(r.left,r.have,'склад изменился');ok(r.same,'сырьё сохранилось, хотя на складе не хватает');ok(/не хватает/.test(r.msg),'нет объяснения: '+r.msg);});

// ---------- аудит ввода зерна (19.12): плохой ввод не меняет склад, зерно не исчезает без записи
const gsum=p=>ev(p,()=>{const g={};ST.green.forEach(x=>{const k=gkey(x);g[k]=(g[k]||0)+x.kg});return JSON.stringify([g,ST.roasted])});
const recv=async(p,rows,party,doc)=>{await ev(p,()=>{ST.role='keeper';ST.tab='recv';render();receiveSheet()});
  await ev(p,([party,doc])=>{const sh=[...document.querySelectorAll('.sheet')].pop();const sel=sh.querySelector('select[aria-label="От кого"]');sel.value=sel.options[1].value;sel.dispatchEvent(new Event('change'));sh.querySelector('input[aria-label="Документ контрагента"]').value=doc||''},[party,doc]);
  for(let i=0;i<rows.length;i++){if(i)await ev(p,()=>[...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('button')].find(b=>b.textContent==='+ Ещё позиция').click());
    await ev(p,([i,r])=>{const sh=[...document.querySelectorAll('.sheet')].pop();sh.querySelectorAll('input[aria-label="Сорт"]')[i].value=r[0];sh.querySelectorAll('input[aria-label="По факту, кг"]')[i].value=r[1]},[i,rows[i]])}
  await clickText(p,'Принять',true);const t=await ev(p,()=>{const m=document.querySelector('.sheet .sheetmsg');return m?m.textContent:(document.querySelector('.toast')||{}).textContent||''});await ev(p,()=>document.querySelectorAll('.ov').forEach(x=>x.remove()));return t};
await sc(b,'#зерно Приёмка: опечатка в сорте не создаёт сорт-двойник; регистр не важен',async p=>{
  const g0=await gsum(p),m=await recv(p,[['Бразилия Сантс','500']],0,'УПД 1');eq(await gsum(p),g0,'склад после опечатки');ok(/нет в списке|Такого сорта/.test(m),'нет объяснения: '+m);
  const n0=await ev(p,()=>ST.green.length);await recv(p,[['бразилия сантос','10']],0,'УПД 2');eq(await ev(p,()=>ST.green.length),n0,'регистр создал новый сорт');});
await sc(b,'#зерно Приёмка: лишний ноль (сверх 30 т в строке) не принимается',async p=>{
  const g0=await gsum(p),m=await recv(p,[['Бразилия Сантос','250000']],0,'УПД 3');eq(await gsum(p),g0,'склад');ok(/Проверьте/.test(m),'нет объяснения: '+m);});
await sc(b,'#зерно Приёмка: тот же документ второй раз не принимается (зерно не задваивается)',async p=>{
  await recv(p,[['Бразилия Сантос','100']],0,'УПД № 512 от 02.11');const g1=await gsum(p);const m=await recv(p,[['Бразилия Сантос','100']],0,'упд №512 от 02.11');eq(await gsum(p),g1,'склад после повтора');ok(/уже принят/.test(m),'нет объяснения: '+m);});
await sc(b,'#зерно Приёмка: минус, ноль, текст — не принимаются',async p=>{
  const g0=await gsum(p);for(const v of ['-5','0','abc','']){await recv(p,[['Бразилия Сантос',v]],0,'УПД x'+v);await ev(p,()=>document.querySelectorAll('.ov').forEach(x=>x.remove()))}eq(await gsum(p),g0,'склад');});
await sc(b,'#зерно Факт обжарки: загрузка сверх плановых батчей (опечатка) не списывает тонны зелёного; низкий выход — только с причиной',async p=>{
  const k=await ev(p,()=>{const W=mondayOf(TODAY);ST.role='boss';ST.tab='rplan';render();return Object.keys(ST.plan).find(k=>{const q=kparts(k);return q.m==='Беска'&&isPos(q.s)&&ST.plan[k].prod&&!ST.plan[k].ws&&!blendGreen(ST.plan[k].prod)&&!posClosed(ST.plan[k])&&gr(ST.plan[k].prod)})});ok(k,'нет позиции для записи');
  const g0=await gsum(p);await ev(p,k=>{factSheet(k);const sh=[...document.querySelectorAll('.sheet')].pop(),[n,inn,out]=sh.querySelectorAll('input[type=number]');n.value='1';inn.value='1000';out.value='840'},k);await clickText(p,'Записать',true);
  eq(await gsum(p),g0,'склад после загрузки 1 000 кг на одну обжарку (батч 100 кг)');await ev(p,()=>document.querySelectorAll('.ov').forEach(x=>x.remove()));
  await ev(p,k=>{factSheet(k);const sh=[...document.querySelectorAll('.sheet')].pop(),[n,inn,out]=sh.querySelectorAll('input[type=number]');n.value='1';inn.value='100';out.value='20'},k);await clickText(p,'Записать',true);
  eq(await gsum(p),g0,'склад после выхода 20% без причины');});
await sc(b,'#зерно Минус на складе виден директору в «Сводке»',async p=>{
  const t=await ev(p,()=>{ST.roasted['Кения АА']=-12;ST.role='boss';ST.tab='sum';render();return document.getElementById('screen').innerText});ok(/Склад в минусе/.test(t)&&/Кения АА/.test(t),'директор не видит минус');});
await sc(b,'#зерно Баланс: сквозная неделя (приёмка, обжарка, смесь, сборка, опт, отмены) — «было + журнал = стало»',async p=>{
  const r=await ev(p,()=>{const snap=()=>{const g={};ST.green.forEach(x=>{const k=gkey(x);g[k]=(g[k]||0)+x.kg});return {g,r:{...ST.roasted}}};const L0=snap(),ids=new Set(ST.moves.map(m=>m.id));
    const o=ST.orders.find(x=>x.doc==='НФНЛ-003355');ST.role='packer';markDone(o,{pcs:o.lines.reduce((a,l)=>a+l[1],0),boxes:1});ST.role='boss';rollbackSheet(o,'pack');[...document.querySelectorAll('.sheet button')].find(b=>/вернуть зерно|Откатить/.test(b.textContent))?.click();
    const k=Object.keys(ST.plan).find(k=>ST.plan[k].fact&&!ST.plan[k].ws);if(k){cancelFactSheet(k);[...document.querySelectorAll('.sheet button')].find(b=>b.textContent==='Да, отменить')?.click()}
    const L=snap(),add={green:{},roasted:{}};ST.moves.filter(m=>!ids.has(m.id)).forEach(m=>{if(add[m.kind])add[m.kind][m.sort]=(add[m.kind][m.sort]||0)+m.delta});const bad=[];
    for(const [cur,was,ad] of [[L.g,L0.g,add.green],[L.r,L0.r,add.roasted]])for(const k2 of new Set([...Object.keys(cur),...Object.keys(was),...Object.keys(ad)])){const d=(cur[k2]||0)-(was[k2]||0);if(Math.abs(d-(ad[k2]||0))>0.05)bad.push(k2+': '+d+' vs '+(ad[k2]||0))}return bad});
  eq(r,[],'баланс зерна');});

await sc(b,'#коробки О2: «+ клиент» и «убрать» в настройках — только по «Сохранить»; «Отмена» их не применяет',async p=>{
  const r=await ev(p,()=>{const B=BX(),was=JSON.stringify(B.byClient);ST.role='boss';render();boxSetSheet();const sh=()=>[...document.querySelectorAll('.sheet')].pop();
    const add=()=>[...sh().querySelectorAll('button')].find(x=>x.textContent==='+ клиент').click(),cancel=()=>[...sh().querySelectorAll('button')].find(x=>x.textContent==='Отмена').click(),save=()=>[...sh().querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click();
    add();[...sh().querySelectorAll('button')].filter(x=>x.textContent==='убрать')[0].click();cancel();const afterCancel=JSON.stringify(B.byClient);
    boxSetSheet();add();save();const afterSave=Object.keys(BX().byClient).length;return {was,afterCancel,afterSave,n0:Object.keys(JSON.parse(was)).length}});
  eq(r.afterCancel,r.was,'после «Отмена» настройки клиентов');eq(r.afterSave,r.n0+1,'после «Сохранить» клиентов');});

await sc(b,'#смеси Смесь «в зелёном» (№4): нехватку жарят смесью, а не сортами; нет «смешать»; нехватка видна',async p=>{
  const r=await ev(p,()=>{ST.planHour=12;render();ST.roasted['Смесь №4']=0;ST.role='boss';const P=autoRoastPlan();const prods=[...new Set(P.items.map(x=>x.prod))];
    ST.tab='rplan';render();const mixCells=[...document.querySelectorAll('.cvqc.mix, td.mixcell')].length,txt=document.getElementById('screen').innerText;
    const rows=coverByDay(),r4=rows.find(x=>x.name==='Смесь №4');return {prods,mixCells,hasRow:!!r4,short:!!(r4&&r4.firstShort),smesh:/смешать \d/.test(txt),rc:recipeOf('Смесь №4, СТМ, 1000 гр').mix}});
  ok(r.hasRow&&r.short,'нехватка Смеси №4 не видна в покрытии');ok(r.prods.includes('Смесь №4'),'автоплан не жарит Смесь №4 смесью: '+r.prods.join(', '));
  eq(r.mixCells,0,'клеток «смешать» для смеси в зелёном');ok(!r.smesh,'на экране «смешать N» для смеси в зелёном');eq(r.rc,'в зелёном','способ в рецептуре');});

await sc(b,'#коробки Неполная последняя коробка списывается целой; число от фасовщика сверяется',async p=>{
  const r=await ev(p,()=>{const B=BX(),cap=boxCap('large','Нет такого'),n=boxNeedLines([['Бразилия Сантос, СТМ, 1000 гр',Math.round(cap*10+2),'шт']],'Нет такого');
    const o=ST.orders.find(x=>x.stage==='pack'&&!x.lines0)||ST.orders.find(x=>x.stage==='pack');const need=boxNeedLines(o.lines,o.customer),c=need.small+need.large;
    ST.role='packer';markDone(o,{pcs:o.lines.reduce((a,l)=>a+l[1],0),boxes:c+2});ST.role='boss';ST.detail=o.id;render();
    return {large:n.large,log:B.log[0].t,txt:document.getElementById('screen').innerText,c}});
  eq(r.large,11,'10 полных + 2 кг → коробок');ok(/фасовщик указал/.test(r.log),'в истории коробок нет сверки: '+r.log);ok(/фасовщик указал/.test(r.txt),'в карточке заказа нет сверки');});

await sc(b,'#смена Помощник фасовки: старший выбирает на день и на все смены недели; без выбора смену не закрыть; оплата 50/50',async p=>{
  const r=await ev(p,()=>{ST.role='boss';const d=TODAY,L=leadOn(d);setHelper(d,'');const before=helperChosen(d);delete ST.helperSet[d];helpersAll().forEach(y=>{delete SCH().ov[y.id+'|'+d]});
    const asked=!helperChosen(d);ST.role='packer';render();shiftSheet();const sh=[...document.querySelectorAll('.sheet')].pop();const q=/С кем вы работали/.test(sh.innerText);
    const n0=ST.shifts.length;[...sh.querySelectorAll('button')].find(b=>/закрыть смену/.test(b.textContent)).click();const blocked=ST.shifts.length===n0;
    [...[...document.querySelectorAll('.sheet')].pop().querySelectorAll('button')].find(b=>b.textContent==='Максим').click();const crew=crewOf('packer').slice();
    ST.role='boss';const W=schedDays(42).filter(x=>mondayOf(x)===mondayOf(d)&&x>=TODAY&&schedWorks(L.id,x));helperSheet(d);const s2=[...document.querySelectorAll('.sheet')].pop();
    [...s2.querySelectorAll('button')].find(b=>b.textContent==='Олег').click();[...s2.querySelectorAll('button')].find(b=>/На все смены недели/.test(b.textContent)).click();
    return {L:L&&L.id,asked,q,blocked,crew,week:W.map(x=>(helperOf(x)||{}).id),pos:posName(staffById('s2')),noApp:staffById('s13').noApp}});
  ok(r.asked&&r.q,'в конце смены нет вопроса «С кем вы работали»');ok(r.blocked,'смена закрылась без ответа');eq(r.crew.sort(),[r.L,'s15'].sort(),'смена после ответа');
  ok(r.week.length>1&&r.week.every(x=>x==='s4'),'на все смены недели: '+r.week);eq(r.pos,'Фасовщик','должность');eq(r.noApp,true,'ассистент без приложения');});

await sc(b,'#заказы У директора в «Заказах» один ряд отборов; «Новые/Готовые/Все» — строками, без плиток; в карточке есть «Перенос»',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.tab='list';ST.filter='work';ST.q='';render();const rows=document.querySelectorAll('#screen .chips').length,seg=!!document.querySelector('#screen .obar .seg2');
    const out={};for(const f of ['new','done','all']){ST.filter=f;render();out[f]={tiles:document.querySelectorAll('#screen .ocard.click, #screen .ord').length,rows:document.querySelectorAll('#screen .bdr').length}}
    ST.filter='work';ST.detail=ST.orders.find(o=>o.stage==='new').id;render();const mv=[...document.querySelectorAll('#screen button')].some(b=>/Перенос/.test(b.textContent));ST.detail=null;return {rows,seg,out,mv}});
  eq(r.seg,false,'сегмент справа от поиска');ok(r.rows<=3,'рядов кнопок: '+r.rows);for(const f of ['new','done','all']){ok(r.out[f].rows>0,f+': нет строк');eq(r.out[f].tiles,0,f+': плитки')}ok(r.mv,'в карточке нет «Перенос»');});

await sc(b,'#смена Профиль фасовщика: одна сетка, подмена — из окна своего дня, другой берёт «Возьму»',async p=>{
  const r=await ev(p,()=>{ST.role='packer';(ST.meId=ST.meId||{}).packer='s2';ST.tab='me';render();const grids=document.querySelectorAll('#screen .scg').length,cards=document.querySelectorAll('#screen .sdp').length;
    const d=schedDays(14).find(x=>x>TODAY&&schedWorks('s2',x));schedDaySheet('packer',staffById('s2'),d,render);const sh=[...document.querySelectorAll('.sheet')].pop();[...sh.querySelectorAll('button')].find(b=>/Попросить подмену/.test(b.textContent)).click();
    document.querySelectorAll('.ov').forEach(x=>x.remove());render();const mark=[...document.querySelectorAll('#screen .sdc.swp')].length;
    ST.meId.packer='s4';render();const take=[...document.querySelectorAll('#screen button')].find(b=>b.textContent==='Возьму');take&&take.click();
    return {grids,cards,mark,took:!!take,s4:schedWorks('s4',d),s2:schedWorks('s2',d),title:roleName('packer')}});
  eq(r.grids,1,'сеток в профиле');eq(r.cards,0,'старых карточек расписания');ok(r.mark>0,'просьба о подмене не видна в сетке');ok(r.took,'нет «Возьму» у другого');eq([r.s4,r.s2],[true,false],'после подмены');eq(r.title,'Фасовщик','шапка');});

await sc(b,'#опт Дозатор/конвейер: наклейки и пакеты только на дозаторе; часть можно перевести на дозатор',async p=>{
  const r=await ev(p,()=>{const c=WS()[0],lc=c.lines.find(l=>wsVia(c,l)==='conveyor'),ld=c.lines.find(l=>wsVia(c,l)==='doser');const o=wsWorking(c);
    const need=wsLabelNeed(c,o),exp=Math.round(o.plan[ld.id]/(unitKg(ld.item)||1));
    ST.role='packer';const bc0=wsPacks(c)[lc.id],bd0=wsPacks(c)[ld.id];wsRecordSheet(c);let sh=[...document.querySelectorAll('.sheet')].pop();
    const rowC=[...sh.querySelectorAll('label.wsr')].find(x=>x.textContent.includes(lc.item.slice(0,10)));[...rowC.querySelectorAll('.wsvia button')].find(b=>b.textContent==='Дозатор').click();
    sh=[...document.querySelectorAll('.sheet')].pop();const rowC2=[...sh.querySelectorAll('label.wsr')].find(x=>x.textContent.includes(lc.item.slice(0,10))),rowD=[...sh.querySelectorAll('label.wsr')].find(x=>x.textContent.includes(ld.item.slice(0,10)));
    const kg=(row,v)=>{const i=[...row.querySelectorAll('input')].pop();i.value=String(v)};kg(rowC2,10);kg(rowD,10);[...sh.querySelectorAll('button')].find(b=>b.textContent==='Записать').click();
    const L=c.log.slice(-2);ST.role='labeler';wsPacksSheet(c);const ls=[...document.querySelectorAll('.sheet')].pop(),ins=ls.querySelectorAll('input[type=number]').length;
    return {need,exp,via:L.map(e=>e.via),bc:bc0-wsPacks(c)[lc.id],bd:bd0-wsPacks(c)[ld.id],ins,doser:c.lines.filter(l=>wsVia(c,l)==='doser').length}});
  eq(r.need,r.exp,'наклеек нужно — только дозатор');eq(r.via,['doser','doser'],'на чём фасовали');ok(r.bd>0,'пакеты дозатора не списались');eq(r.ins,r.doser,'полей у расклейщицы (только дозатор)');});

await sc(b,'#журнал Каждое действие — в журнале с сотрудником и временем; правка заказа — в истории заказа',async p=>{
  const r=await ev(p,()=>{ST.role='manager';const o=ST.orders.find(x=>x.stage==='label');ST.detail=null;render();editSheet(o);const sh=[...document.querySelectorAll('.sheet')].pop();
    const q=sh.querySelector('input[type=number]');q.value=String(+q.value+2);q.dispatchEvent(new Event('change',{bubbles:true}));[...sh.querySelectorAll('button')].find(b=>b.textContent==='Сохранить').click();
    const e=AUD()[0];ST.role='packer';render();const o2=ST.orders.find(x=>x.stage==='pack'&&!x.taker);[...document.querySelectorAll('#screen button')];takeOrder(o2);render();
    ST.role='boss';ST.tab='staff';ST.staffTab='audit';render();const txt=document.getElementById('screen').innerText;ST.detail=o.id;ST.tab='list';render();const hist=document.getElementById('screen').textContent;
    return {act:e.act,sid:e.sid,text:e.text,ts:!!e.ts,hasAudTab:/Каждое действие в приложении/.test(txt),inHist:/История действий/.test(hist)&&/Правка заказа/.test(hist),last:AUD()[0].sid}});
  eq(r.act,'order.edit','запись правки');eq(r.sid,'s6','кто правил');ok(/→/.test(r.text),'в записи нет «было → стало»: '+r.text);ok(r.ts,'нет времени');ok(r.hasAudTab,'нет журнала у директора');ok(r.inHist,'нет истории в заказе');ok(r.last,'последняя запись без сотрудника');});

await sc(b,'#сводка Решения: заказ «ждёт зерно, а оно есть» возвращается одной кнопкой; срочные выше; кнопки ведут куда надо',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.tab='sum';render();const D=decisions(),o=ST.orders.find(x=>x.grainWait);const row=[...document.querySelectorAll('.dc')].find(e=>e.textContent.includes(o.doc.slice(-4))&&/ждёт зерно/i.test(e.textContent));row.querySelector('button.b').click();
    const after=decisions().some(x=>/ждёт зерно, а оно/.test(x.t));ST.tab='sum';ST.dAll=true;render();const box=[...document.querySelectorAll('.dc')].find(e=>/коробки/.test(e.textContent));box.querySelector('button.b').click();
    const sh=document.querySelector('#screen .sheet h2');return {sorted:D.every((x,i)=>!i||D[i-1].sev<=x.sev),gw:!!o.grainWait,after,sh:sh&&sh.textContent,aud:AUD().some(e=>(e.ref||[]).includes(o.id)&&e.sid)}});
  ok(r.sorted,'порядок по срочности');eq(r.gw,false,'ожидание не снято');eq(r.after,false,'решение осталось в списке');eq(r.sh,'Заказать коробки','куда ведут коробки')   /* владелец 24.12: из сводки сразу заказ, а не склад */;ok(r.aud,'снятие ожидания не в журнале');});

await sc(b,'#сборка Фасовщик отмечает несколько заказов и берёт разом; чужие и уже взятые не выбираются',async p=>{
  const r=await ev(p,()=>{ST.role='packer';ST.tab='plan';render();const free=()=>[...document.querySelectorAll('#screen input.pck')];const n=free().length;free()[0].click();free()[1].click();const sel=ST.sel.slice(),bar=document.querySelector('.selbar').innerText;
    [...document.querySelectorAll('.selbar button')][0].click();return {n,sel,bar,t:sel.map(id=>ST.orders.find(o=>o.id===id).taker),tab:ST.tab,left:ST.sel.length,aud:AUD()[0]&&AUD()[0].sid}});
  ok(r.n>=2,'нет галочек');eq(r.sel.length,2,'выбрано');ok(/2 заказа/.test(r.bar),'полоса: '+r.bar);eq(r.t,['packer','packer'],'взяты');eq([r.tab,r.left],['orders',0],'после взятия');ok(r.aud,'нет записи в журнале');});

await sc(b,'#клиенты Ритм: замолчавший клиент найден, прогноз = заказано + ожидаем, прогноз не меняет план и заказы',async p=>{
  const r=await ev(p,()=>{const pl=JSON.stringify(ST.plan),on=ST.orders.length;ST.role='boss';ST.tab='rep';ST.repTab='fc';render();const t=document.getElementById('screen').innerText;const s=cStat(clientsAll()['Кафе «Рассвет»']);
    const rows=[...document.querySelectorAll('.fcr')].map(e=>{const n=x=>+x.replace(/[^\d]/g,'');return [n(e.querySelector('.row b:last-child').textContent),...e.querySelector('small').textContent.split('·').map(n)]});return {t:/Рассвет/.test(t),silent:s.silent,rows,same:pl===JSON.stringify(ST.plan)&&on===ST.orders.length}});
  ok(r.t&&r.silent,'замолчавший не показан');eq(r.rows.length,3,'недель');r.rows.forEach(x=>eq(x[0],x[1]+x[2],'сумма недели'));ok(r.same,'прогноз изменил данные');});

await sc(b,'#склад Нехватка на заказы и на план — раздельно; все сорта и всё зерно клиентов на месте',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.device='desk';ST.tab='store';ST.smode='stock';render();const t=document.getElementById('screen').innerText;const col=[...document.querySelectorAll('.sr2,.nrw')].find(e=>/Колумбия/.test(e.textContent)).textContent;
    return {col,own:ST.green.filter(g=>!g.owner&&!t.includes(g.name)).map(g=>g.name),toll:ST.green.filter(g=>g.owner&&!t.includes(g.owner)).map(g=>g.owner),box:/Коробки/.test(t)}});
  ok(/на заказы хватает; на план обжарки не хватит|на план не хватит/.test(r.col),'Колумбия: '+r.col);eq(r.own,[],'пропали сорта');eq(r.toll,[],'пропали клиенты');ok(r.box,'нет коробок');});

await sc(b,'#обжарка Директор: «По клиентам» и «жарить вперёд» есть и на телефоне, и на компьютере; кнопка плана сверху',async p=>{
  const r=await ev(p,()=>['phone','desk'].map(d=>{ST.device=d;ST.role='boss';ST.tab='rplan';ST.rsec='shifts';ST.rgroup='client';render();const S=document.getElementById('screen'),b=[...S.querySelectorAll('button')].find(x=>/Составить план по заказам/.test(x.textContent));const y=b.getBoundingClientRect().top-S.querySelector('.body').getBoundingClientRect().top;
    const c=[...S.querySelectorAll('.ropt input[type=checkbox]')][0],was=!!ST.reserveOff;c.click();return [!!S.querySelector('.cwg'),y<400,!!ST.reserveOff!==was]}));
  r.forEach((x,i)=>eq(x,[true,true,true],i?'компьютер':'телефон'));});

await sc(b,'#сводка Собрали больше, чем есть по учёту: минус виден директору первым в «Решить сегодня»; список сортов сырья открывается со склада',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.stage==='pack'),n=Object.keys(autoNeed(o).m)[0];ST.roasted[n]=0;takeRoasted(o,{[n]:5},'На фасовку');const v=ST.roasted[n];ST.role='boss';ST.tab='sum';render();const d=decisions()[0],scr=document.getElementById('screen').innerText;
    ST.tab='store';ST.smode='stock';render();const lk=[...document.querySelectorAll('#screen button')].find(x=>/Сорта сырья/.test(x.textContent));if(lk)lk.click();return {n,v,t:d.t,sev:d.sev,vis:/Склад в минусе/.test(scr),sh:!!lk&&/Сорта сырья/.test((document.querySelector('.sheet')||{}).innerText||'')}});
  eq(r.v,-5,'остаток');ok(/в минусе/.test(r.t)&&r.t.includes(r.n),'первым стоит: '+r.t);eq(r.sev,0,'срочность');ok(r.vis,'не видно на экране');ok(r.sh,'список сортов сырья не открыть');});

await sc(b,'#склад Минус днём: в пределах сегодняшней обжарки — без вопросов и без тревоги; сверх — причина, заказ сдаётся; обжарку внесли, а минус остался — срочно; ночь, что ещё не началась, не считается',async p=>{
  const r=await ev(p,()=>{const X={};ST.role='packer';ST.tab='orders';ST.planHour=7;render();const n='Кения АА',o=ST.orders.find(x=>x.stage==='pack'&&!x.hold);o.lines0=null;o.parts=null;o.acc=null;o.used=null;o.taker='packer';
    Object.keys(ST.plan).forEach(k=>{if(roastEnd(k).slice(0,10)===TODAY||kparts(k).d===TODAY)delete ST.plan[k]});
    const kd='Беска|'+TODAY+'|p1',kn='Беска|'+TODAY+'|p2';ST.plan[kd]={prod:n,batches:5,batchKg:20,shift:'day'};ST.plan[kn]={prod:n,batches:5,batchKg:20,shift:'night'};
    ST.roasted[n]=20;X.due=roastDue(n);X.plan=leftKg(kd);const lim=20+X.due;
    const title=()=>{const s=document.querySelector('.sheet h2');return s?s.textContent:null},give=q=>{o.stage='pack';o.used=null;o.need={[n]:q};ST.roasted[n]=20;ST.role='packer';render();doneSheet(o);[...document.querySelectorAll('.sheet button')].find(b=>/Подтвердить/.test(b.textContent)).click()};
    const dec=()=>{const d=decisions().find(d=>d.t.includes(n)&&/минус|данные обжарки/.test(d.t));return d?[d.sev,d.t,d.s]:null};
    give(lim-1);X.a=[title(),o.stage,ST.roasted[n]<0,dec()];
    give(lim+10);X.b1=[title(),o.stage];const S=()=>[...document.querySelectorAll('.sheet button')];S().find(b=>/Всё верно/.test(b.textContent)).click();X.b2=o.stage;S().find(b=>/сверх графика/.test(b.textContent)).click();S().find(b=>/Всё верно/.test(b.textContent)).click();X.b3=[o.stage,dec(),AUD().some(e=>e.act==='stock.over'&&/сверх графика/.test(e.text)&&e.sid)];
    ST.overWhy={};give(lim-1);ST.plan[kd].done=null;delete ST.plan[kd];X.c=dec();return X});
  ok(r.due>0,'сегодняшняя обжарка не посчитана');eq(r.due,r.plan,'считается только дневная смена');
  eq(r.a.slice(0,3),[null,'ship',true],'в пределах обжарки сдаётся без вопросов');eq(r.a[3][0],2,'срочность спокойной пометки');ok(/Ждём данные/.test(r.a[3][1]),r.a[3][1]);
  eq(r.b1,['Проверьте количество','pack'],'сверх — вопрос');eq(r.b2,'pack','без причины не сдаётся');eq(r.b3[0],'ship','с причиной сдаётся');eq(r.b3[1][0],0,'срочность');ok(/сверх графика/.test(r.b3[1][2]),'директор не видит причину');ok(r.b3[2],'нет в журнале');
  eq(r.c&&r.c[0],0,'обжарка больше не ждётся, минус остался — срочно');});

await sc(b,'#склад Близнецы: частичная сдача спрашивает причину; смешивание и опт берут сегодняшнюю обжарку, сверх неё — отказ',async p=>{
  const r=await ev(p,()=>{const X={};ST.planHour=7;ST.role='packer';render();const o=ST.orders.find(x=>x.stage==='pack'&&!x.hold&&!x.lines0&&x.lines.length>1&&x.lines.some(l=>l[1]>3&&Object.keys(autoNeed({lines:[l]}).m).length));const i=o.lines.findIndex(l=>l[1]>3&&Object.keys(autoNeed({lines:[l]}).m).length),n=Object.keys(autoNeed({lines:[o.lines[i]]}).m)[0];
    Object.keys(ST.plan).forEach(k=>{if(roastEnd(k).slice(0,10)===TODAY)delete ST.plan[k]});Object.keys(ST.roasted).forEach(k=>ST.roasted[k]=0);const S=t=>[...document.querySelectorAll('.sheet button')].find(b=>t.test(b.textContent));
    partialSheet(o,[{i,qty:1}]);S(/Сохранить часть/).click();X.p=[document.querySelector('.sheet h2').textContent,!!(o.parts&&o.parts.length)];S(/не внесли/).click();S(/Всё верно/).click();X.p2=o.parts.length;document.querySelectorAll('.ov').forEach(x=>x.remove());
    const B=Object.keys(DEMO_BLEND).find(isMixB),C=Object.keys(DEMO_BLEND[B]);const set=()=>C.forEach((c,j)=>ST.plan['Беска|'+TODAY+'|p'+(j+1)]={prod:c,batches:3,batchKg:20,shift:'day'});ST.roasted[B]=0;C.forEach(c=>ST.roasted[c]=0);
    mixSheet(B,10,[]);S(/мешал/).click();X.m0=ST.roasted[B];document.querySelectorAll('.ov').forEach(x=>x.remove());set();mixSheet(B,10,[]);S(/мешал/).click();X.m1=ST.roasted[B];X.min=C.every(c=>ST.roasted[c]<0&&minusOk(c));return X});
  eq(r.p,['Проверьте количество',false],'часть сверх учёта');eq(r.p2,1,'часть с причиной');eq(r.m0,0,'смешали из ничего');ok(Math.abs(r.m1-10)<0.2,'не смешать из сегодняшней обжарки: '+r.m1);ok(r.min,'минус сортов не спокойный');});

// ---------- проверка Б 22.12: жизненные случаи цеха
const packUI=(p,doc)=>ev(p,doc=>{const o=ST.orders.find(x=>x.doc.endsWith(doc)),S=t=>{const b=[...document.querySelectorAll('.sheet')].pop();return [...(b||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent))};document.querySelectorAll('.ov').forEach(x=>x.remove());
  o.taker='packer';ST.role='packer';ST.tab='orders';ST.open=o.id;render();const all=S(/Отметить все позиции/);if(all)all.click();S(/Передать дальше/).click();S(/Подтвердить/).click();return o.stage},doc);

await sc(b,'#б-смена Заказ собран и в тот же день отгружен: сборка остаётся в смене и в зарплате фасовщика; расклейщице чужие части не показываются',async p=>{
  eq(await packUI(p,'3355'),'ship','сдача сборки');
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.doc.endsWith('3355'));ST.role='loader';ST.tab='zone';render();const S=(t,s)=>[...(s||document).querySelectorAll('button')].find(x=>t.test(x.textContent)),sh=()=>[...document.querySelectorAll('.sheet')].pop();
    S(/№ НФНЛ-003355/,document.getElementById('screen')).click();S(/Подтвердить/,sh()).click();const st=o.stage;ST.role='packer';ST.tab='plan';render();S(/Завершить смену/).click();const h=S(/Был один/,sh());if(h)h.click();S(/Подтверждаю/,sh()).click();
    const e=EARN().filter(x=>x.d===TODAY&&x.kind==='pack');const q=ST.orders.find(x=>x.stage==='pack'&&!x.lines0);q.parts=[{date:TODAY,crew:['s2'],lines:[['x',1,'шт']],pcs:1,kg:1,boxes:0}];return {st,kg:planKg(o),e:e.reduce((t,x)=>t+x.qty,0),lab:shiftDone('labeler').parts.length}});
  eq(r.st,'done','отгрузка');eq(r.e,r.kg,'кг в зарплате фасовщика');eq(r.lab,0,'в смене расклейщицы — части фасовщика');});

await sc(b,'#б-откат «Сборки не было» и ошибочная расклейка: в смену и зарплату не идут; «собран, доработать» — остаётся; закрытую смену откатить нельзя',async p=>{
  await packUI(p,'3355');
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());
    const o=ST.orders.find(x=>x.doc.endsWith('3355')),pack=()=>{o.taker='packer';ST.open=o.id;render();S(/Передать дальше/).click();S(/Подтвердить/,sh()).click()},und=t=>{ST.role='packer';ST.tab='orders';ST.open=null;render();S(/Откатить назад/).click();S(t,sh()).click()};
    X.a=shiftDone('packer').full.length;und(/доработать/);X.keep=shiftDone('packer').full.length;pack();und(/Сборки не было/);X.no=shiftDone('packer').full.length;
    const l=ST.orders.find(x=>x.doc.endsWith('3431')),lab=()=>{l.taker='labeler';ST.role='labeler';ST.tab='orders';ST.open=l.id;render();const a=S(/Отметить все/);if(a)a.click();S(/Передать дальше/).click();S(/Подтвердить/,sh()).click()};
    lab();X.l1=shiftDone('labeler').labels.length;ST.open=null;render();S(/Откатить назад/).click();S(/^Откатить$/,sh()).click();X.l2=shiftDone('labeler').labels.length;
    lab();ST.tab='list';render();S(/Завершить смену/).click();S(/Подтверждаю/,sh()).click();clr();ST.tab='orders';ST.open=null;render();X.closed=!!S(/Откатить назад/);
    return X});
  eq([r.a,r.keep,r.no],[1,1,0],'фасовка в смене: сдал / доработать / сборки не было');eq([r.l1,r.l2],[1,0],'расклейка в смене: сдала / откатила');eq(r.closed,false,'расклейщица откатывает после закрытия смены');});

await sc(b,'#б-коробки Откат «Сборки не было» возвращает коробки; собрали снова — списаны один раз; «доработать» — коробки за заказом',async p=>{
  const L=()=>ev(p,()=>[BX().kinds.small.left,BX().kinds.large.left]),und=t=>ev(p,t=>{ST.role='packer';ST.tab='orders';ST.open=null;render();const B=[...document.querySelectorAll('#screen button')].find(x=>/Откатить назад/.test(x.textContent));B.click();[...document.querySelector('.sheet').querySelectorAll('button')].find(x=>x.textContent.includes(t)).click()},t);
  const a=await L();await packUI(p,'3355');const c=await L();ok(c[1]<a[1],'коробки не списались');await und('Сборки не было');eq(await L(),a,'коробки после отката');
  await packUI(p,'3355');eq(await L(),c,'коробки после новой сборки');ok(!/undefined/.test(await ev(p,()=>boxLine(ST.orders.find(x=>x.doc.endsWith('3355'))).text)),'строка коробок');
  await und('доработать');eq(await L(),c,'«доработать» вернул коробки');});

await sc(b,'#б-недовоз Собрали часть, остального не хватило: заказ едет без недостающего, недовоз — новый чистый заказ, зерно и наклейки — один раз',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),pcs=L=>L.reduce((a,l)=>a+l[1],0);
    const o=ST.orders.find(x=>x.doc.endsWith('3381'));Object.assign(ST.roasted,{'Бразилия Сантос':2000,'Робуста':2000});const s0={...ST.roasted},need0=needFull(o);o.labelLast={day:TODAY,pcs:510};X.lab0=shiftDone('labeler').labels.length;
    ST.role='packer';ST.tab='orders';o.taker='packer';ST.open=o.id;render();partialSheet(o,[{i:0,qty:300}]);S(/Сохранить часть/,sh()).click();
    o.taker='packer';ST.open=o.id;render();S(/Отметить все/).click();pk(o,0).qty=0;pk(o,0).why='Не хватило зерна';render();S(/недовозом/).click();S(/Отправить менеджеру/,sh()).click();
    ST.role='manager';ST.tab='prob';render();S(/остаток → недовоз/).click();const N=ST.orders[ST.orders.length-1];X.N=[N.doc.slice(-6),N.stage,pcs(N.lines),!!(N.used||N.lines0||N.parts||N.lparts||N.boxCalc||N.packLast||N.need)];X.full=pcs(o.lines0);X.lab=shiftDone('labeler').labels.length-X.lab0;
    o.taker='packer';ST.role='packer';ST.tab='orders';ST.open=o.id;render();const a=S(/Отметить все/);if(a)a.click();S(/Передать дальше/).click();S(/Подтвердить/,sh()).click();X.end=[o.stage,pcs(o.lines),o.f.pack.pcs];
    X.tot=['Бразилия Сантос','Робуста'].map(n=>[r2(s0[n]-ST.roasted[n]+(needLeft(N)[n]||0)),need0[n]]);
    const q=ST.orders.find(x=>x.doc.endsWith('3430'));q.taker='packer';ST.open=q.id;render();S(/Отметить все/).click();pk(q,0).qty=0;render();S(/недовозом/).click();S(/Отправить менеджеру/,sh()).click();ST.role='manager';ST.tab='prob';render();
    const c=[...document.querySelectorAll('.ocard')].find(x=>x.textContent.includes('3430'));S(/остаток → недовоз/,c).click();X.empty=q.lines.length;return X});
  eq(r.N,['3381-Н','new',100,false],'недовоз');eq(r.full,410,'полный состав основного');eq(r.lab,0,'наклейки второй раз');eq(r.end,['ship',410,'410'],'основной после сборки');r.tot.forEach(x=>eq(x[0],x[1],'зерно: списано + нужно недовозу = сырьё заказа'));eq(r.empty,1,'отгрузили пустой заказ');});

await sc(b,'#б-факт1 Факт обжарки: исправить вверх при минусе можно; отменили проведённое по плану — оно не возвращается само',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());ST.planHour=12;ST.role='boss';ST.tab='rlog';render();
    const T=Object.keys(ST.plan).filter(k=>kparts(k).d===TODAY&&ST.plan[k].fact),k=T.find(k=>!ST.plan[k].fact.byPlan&&ST.plan[k].prod==='Бразилия Сантос'),f=ST.plan[k].fact;
    const fix=v=>{clr();fixSheet(k);sh().querySelector('input').value=String(v);S(/Сохранить/).click();return ST.roasted['Бразилия Сантос']};ST.roasted['Бразилия Сантос']=-50;X.up=fix(f.outKg+20);X.down=fix(f.outKg-20);clr();
    const q=T.find(k=>ST.plan[k].fact.byPlan),n=ST.plan[q].prod;ST.roasted[n]=2000;const g=gr(n).kg,out=ST.plan[q].fact.outKg,inn=ST.plan[q].fact.inKg;cancelFactSheet(q);S(/Да, отменить/).click();render();render();X.c=[!!ST.plan[q].fact,r2(2000-ST.roasted[n])===out,r2(gr(n).kg-g)===inn];
    factSheet(q);X.man=!!S(/Записать/);return X});
  eq(r.up,-30,'исправление вверх');eq(r.down,-30,'вниз ниже нуля — как раньше, отказ');eq(r.c,[false,true,true],'факт отменён, готовое и зелёное вернулись');ok(r.man,'настоящий факт не записать');});

await sc(b,'#б-факт2 Обжарщик записал, отменил, записал снова, исправил: начислено ровно за то, что в журнале',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());ST.planHour=7;ST.role='roaster';ST.tab='rplan';render();
    const k='Пробат|'+TODAY+'|p2',e=()=>EARN().filter(x=>x.d===TODAY&&x.kind==='roaster').reduce((a,x)=>[r2(a[0]+x.qty),r2(a[1]+x.sum)],[0,0]);gr('Декаф').kg=500;
    const go=(n,i,o)=>{clr();factSheet(k);const L=sh().querySelectorAll('input');L[0].value=n;L[1].value=i;L[2].value=o;S(/Записать/).click()};
    go(2,40,33);X.a=e();cancelFactSheet(k);S(/Да, отменить/).click();X.b=e();go(1,20,16.5);go(1,20,16);X.c=e();clr();fixSheet(k);sh().querySelector('input').value='30';S(/Сохранить/).click();X.d=e();X.f=ST.plan[k].fact.outKg;return X});
  eq(r.a,[33,165],'записал');eq(r.b,[0,0],'после отмены');eq(r.c,[32.5,162.5],'записал двумя частями');eq(r.d,[30,150],'после исправления');eq(r.f,30,'факт');});

await sc(b,'#б-взять «Не грузим» нельзя взять ни из плана, ни по сортам; отметили заказ, а он ушёл на допроверку — «Взять и собрать» его не берёт',async p=>{
  const r=await ev(p,()=>{const X={},t=()=>document.getElementById('screen').innerText,B=d=>[...document.querySelectorAll('#screen input.pck')].find(e=>e.getAttribute('aria-label').includes(d));ST.planHour=12;Object.assign(ST.roasted,{'Бразилия Сантос':2000,'Колумбия Супремо':2000,'Смесь №2':500,'Смесь №4':500});ST.role='packer';ST.tab='plan';render();X.stop=t().includes('3424');X.srt=Object.values(sortLines()).flat().some(x=>x.o&&x.o.admit==='stop');
    B('3355').click();B('3430').click();X.n=ST.sel.length;const o=ST.orders.find(x=>x.doc.endsWith('3430'));o.hold=true;o.problem={reason:'Изменён в 1С',from:'label',by:'1С',text:''};render();[...document.querySelectorAll('.selbar button')][0].click();X.tk=[o.taker,ST.orders.find(x=>x.doc.endsWith('3355')).taker];
    const q=ST.orders.find(x=>x.doc.endsWith('3424'));q.admit='go';ST.open=null;ST.tab='plan';render();X.go=!!B('3424');return X});
  eq([r.stop,r.srt],[false,false],'«Не грузим» виден фасовщику в плане / по сортам');eq(r.n,2,'отмечено');eq(r.tk,[null,'packer'],'взяты');ok(r.go,'разрешили — заказ должен появиться');});

await sc(b,'#б-смесь Смесь, оплаченная вчера, сегодня второй раз в смену не идёт; незакрытая — идёт; откат коробок не завышает средний расход',async p=>{
  const r=await ev(p,()=>{const X={},y=addDays(TODAY,-1);const ts=new Date(y+'T12:00:00').getTime();ST.moves.unshift({id:777.5,ts,kind:'roasted',sort:'Смесь №4',delta:100,text:'Смешали из сортов: тест'});X.open=(shiftOpen('packer')[0]||{R:{mixes:[]}}).R.mixes.length;
    ST.shifts.unshift({id:1,day:y,role:'packer',crew:[],ts,kg:0,orders:0,parts:0,mixes:[],rows:[],keys:['m:777.5']});X.closed=shiftDone('packer').mixes.length+shiftOpen('packer').length;
    let d=y;while(wdOf(d)>4)d=addDays(d,-1);const a=boxRate('small');BX().log.unshift({d,kind:'small',v:-50,t:'Сборка'},{d,kind:'small',v:50,t:'Откат сборки · № 1'});X.rate=boxRate('small')===a;return X});
  eq([r.open,r.closed],[1,0],'смесь в смене: не закрыта / закрыта вчера');ok(r.rate,'средний расход коробок вырос от отката');});

await sc(b,'#б-1с Заказ изменили в 1С, когда он частично собран: собранное + остаток = новый состав; отметка изменённой позиции снята',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent)),pcs=L=>L.reduce((a,l)=>a+l[1],0);const o=changes1C().ch,li=0;ST.role='packer';ST.tab='orders';o.taker='packer';ST.open=o.id;render();
    ST.roasted['Мексика Чьяпас']=100;partialSheet(o,[{i:li,qty:1}]);S(/Сохранить часть/).click();const j=o.lines.findIndex(l=>l[1]>2),full=pcs(o.lines0);o.taker='packer';o.lines.forEach((l,i)=>okLine(o,i,true));
    ST.role='manager';ST.tab='x1c';ST.open=null;render();previewChanges();S(/Принять/).click();X.full=pcs(o.lines0)-full;X.sum=pcs(o.lines0)-pcs(o.lines)-pcs(o.parts.flatMap(x=>x.lines));X.pk=[pkGet(o,j).ok,pkGet(o,j===0?1:0).ok];X.pcs=+o.f.pack.pcs===pcs(o.lines)-o.lines[j][1];return X});
  eq([r.full,r.sum],[-2,0],'состав: изменение / собранное + остаток');eq(r.pk,[false,true],'отметки');ok(r.pcs,'штуки в «Итого»');});

await sc(b,'#б-двое Двое открыли «Подтвердить» на одном заказе: он передан один раз; остановленный менеджером не уезжает; «Не уехал», потом уехал — пометки нет',async p=>{
  const r=await ev(p,()=>{const X={},W=()=>[...document.querySelectorAll('.sheet')],S=(t,s)=>[...s.querySelectorAll('button,.opt')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());const o=ST.orders.find(x=>x.doc.endsWith('3355'));ST.role='packer';ST.tab='orders';o.taker='packer';render();
    doneSheet(o);doneSheet(o);const [a,b2]=W();S(/Подтвердить/,b2).click();S(/Подтвердить/,a).click();X.st=o.stage;clr();
    const q=ST.orders.find(x=>x.doc.endsWith('3430'));q.taker='packer';partialSheet(q,[{i:0,qty:5}]);partialSheet(q,[{i:0,qty:50}]);const [c,d]=W();S(/Сохранить часть/,d).click();S(/Подтвердить/,W().pop()).click();S(/Сохранить часть/,c).click();X.q=[q.stage,(q.parts||[]).length];clr();
    ST.role='loader';ST.tab='zone';render();const g=ST.orders.find(x=>x.doc.endsWith('3048'));shipSheet(g,true);g.admit='stop';S(/Подтвердить/,W()[0]).click();X.g=g.stage;g.admit='go';clr();
    shipSheet(g,true);S(/^Не уехал$/,W()[0]).click();S(/Подтвердить/,W()[0]).click();X.no=[g.stage,g.problem.reason];clr();shipSheet(g,true);S(/Подтвердить/,W()[0]).click();X.yes=[g.stage,g.hold,!!g.problem];return X});
  eq(r.st,'ship','после двух «Подтвердить»');eq(r.q,['ship',0],'часть после полной сдачи');eq(r.g,'ship','остановленный заказ');eq(r.no,['ship','Не уехал'],'не уехал');eq(r.yes,['done',false,false],'уехал');});

await sc(b,'#б-правка Директор поправил сырьё, потом менеджер — состав: сырьё меняется на разницу, запас директора остаётся; грузчик видит новое число пачек',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop();ST.role='manager';ST.tab='list';render();ST.roasted['Бразилия Сантос']=2000;ST.roasted['Колумбия Супремо']=2000;
    const edit=(o,i,v)=>{editSheet(o);const q=sh().querySelectorAll('.erow input[type=number]')[i];q.value=v;q.dispatchEvent(new Event('change',{bubbles:true}));[...sh().querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click()};
    const o=ST.orders.find(x=>x.doc.endsWith('3381'));edit(o,0,'100');X.a={...o.need};edit(o,0,'400');X.b={...o.need};return X});eq(r.a,{'Бразилия Сантос':108,'Робуста':112},'сырьё после 400 → 100');eq(r.b,{'Бразилия Сантос':408,'Робуста':112},'вернули 400');
  await packUI(p,'3355');const z=await ev(p,()=>{const sh=()=>[...document.querySelectorAll('.sheet')].pop();const o=ST.orders.find(x=>x.doc.endsWith('3355'));ST.role='manager';render();editSheet(o);const q=sh().querySelector('.erow input[type=number]');q.value='46';q.dispatchEvent(new Event('change',{bubbles:true}));[...sh().querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click();return [zPcs(o),planPcs(o)]});eq(z,[56,56],'пачек у грузчика / по заказу');});

await sc(b,'#б-части Часть собрала прошлая смена и закрылась, остаток сдали по ошибке: откат возвращает только остаток, часть остаётся собранной и оплачивается один раз',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),pcs=L=>L.reduce((a,l)=>a+l[1],0),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());
    const o=ST.orders.find(x=>x.doc.endsWith('3381'));Object.assign(ST.roasted,{'Бразилия Сантос':2000,'Робуста':2000});const snap=()=>[ST.roasted['Бразилия Сантос'],ST.roasted['Робуста'],BX().kinds.large.left];
    const close=()=>{clr();ST.role='packer';ST.tab='plan';ST.open=null;render();S(/Завершить смену|Закрыть смену/).click();const h=S(/Был один/,sh());if(h)h.click();S(/Подтверждаю/,sh()).click()};
    const full=()=>{o.taker='packer';ST.role='packer';ST.tab='orders';ST.open=o.id;render();const a=S(/Отметить все/);if(a)a.click();S(/Передать дальше/).click();S(/Подтвердить/,sh()).click()};
    ST.role='packer';o.taker='packer';partialSheet(o,[{i:1,qty:50}]);S(/Сохранить часть/,sh()).click();close();const s1=snap();full();const s2=snap();ST.open=null;render();S(/Откатить назад/).click();X.txt=/только последняя сдача/.test(sh().innerText);S(/Сборки не было/,sh()).click();
    X.back=JSON.stringify(snap())===JSON.stringify(s1);X.o=[o.stage,pcs(o.lines),pcs(o.lines0),o.parts.length,o.used['Робуста'],o.acc.pcs];full();X.again=JSON.stringify(snap())===JSON.stringify(s2);X.end=[o.stage,pcs(o.lines),o.f.pack.pcs];close();
    X.paid=EARN().filter(e=>e.d===TODAY&&e.kind==='pack').reduce((a,e)=>a+e.qty,0);return X});
  ok(r.txt,'в окне не сказано, что вернётся');ok(r.back,'после отката склад не как после части');eq(r.o,['pack',460,510,1,50,50],'заказ после отката');ok(r.again,'после новой сдачи склад другой');eq(r.end,['ship',510,'510'],'сдан снова');eq(r.paid,510,'кг в зарплате');});

await sc(b,'#б-допуск Менеджер менял допуск — фасовщик в истории заказа этого не видит, менеджер видит',async p=>{
  await ev(p,()=>{ST.role='manager';ST.tab='list';ST.detail=ST.orders.find(o=>o.doc.endsWith('3355')).id;render()});await p.selectOption('#screen select[aria-label=Допуск]','noship');await p.selectOption('#screen select[aria-label=Допуск]','go');await ev(p,()=>{audTick();ST.toast=null;render()});
  const t=()=>ev(p,()=>document.getElementById('screen').textContent);ok(/«Допуск: Сборка без отгрузки»/.test(await t()),'менеджер не видит историю допуска');
  await ev(p,()=>{ST.role='packer';ST.detail=ST.orders.find(o=>o.doc.endsWith('3355')).id;render()});ok(!/Допуск|Сборка без отгрузки/.test(await t()),'фасовщик видит допуск');});

await sc(b,'#б-воскресенье Все экраны всех ролей открываются в любой день недели, на Новый год и в конце месяца',async p=>{
  const html=require('fs').readFileSync(decodeURI(URL).replace('file://',''),'utf8');ok(html.includes('const TODAY = "2026-11-02"'),'дата демо изменилась');await p.route('http://ceh.local/',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:p.html}));const bad=[];
  for(const d of ['2026-11-07','2026-11-08','2026-11-30','2026-12-31','2027-01-01','2027-01-03']){p.html=html.replace('const TODAY = "2026-11-02"','const TODAY = "'+d+'"');await p.goto('http://ceh.local/');await p.waitForTimeout(200);
    bad.push(...await ev(p,d=>{const out=[],S={store:['green','roasted','box'],rplan:['shifts','cover','week'],rep:['main','fc','xls'],staff:['today','pay','sched','audit','people']};
      for(const dev of ['phone','desk'])for(const r of ['roaster','keeper','labeler','packer','loader','manager','boss']){ST.device=dev;ST.role=r;for(const x of tabsFor(r)){const t=Array.isArray(x)?x[0]:x;for(const s of S[t]||['']){Object.assign(ST,{tab:t,detail:null,open:null,ssec:s,rsec:s,repTab:s,staffTab:s});
        try{render();const m=document.getElementById('screen').innerText.match(/\b(undefined|NaN|null)\b/);if(m)out.push(d+' '+dev+' '+r+'/'+t+'/'+s+': '+m[0])}catch(e){out.push(d+' '+dev+' '+r+'/'+t+'/'+s+': '+e.message)}}}}return out},d))}
  eq(bad.slice(0,3),[],'экраны с ошибкой ('+bad.length+')');});

// ---------- решения владельца 22.12 («да» на вопросы проверки Б)
await sc(b,'#д-кропстер Обжарка по плану подогнана по Cropster: обжарщику — за выход, ассистенту — смена один раз; повторная подгонка не платит дважды',async p=>{
  const r=await ev(p,()=>{const X={};ST.planHour=12;ST.role='boss';ST.tab='rlog';render();const K=Object.keys(ST.plan).filter(k=>ST.plan[k].fact&&ST.plan[k].fact.byPlan&&kparts(k).d===TODAY),rows=K.map(k=>({k,cin:ST.plan[k].fact.inKg,cout:ST.plan[k].fact.outKg-10}));const s=k=>EARN().filter(e=>e.d===TODAY&&e.kind===k);X.b=s('roaster').length;
    cropsterApply(rows);cropsterApply(rows);X.n=K.length;X.kg=s('roaster').reduce((a,e)=>a+e.qty,0);X.out=rows.reduce((a,x)=>a+x.cout,0);X.who=[...new Set(s('roaster').map(e=>e.sid))];X.need=[...new Set(K.map(k=>ST.plan[k].roaster))];X.as=s('assistant').length;X.sh=new Set(K.map(k=>posShift(ST.plan[k]))).size;return X});
  ok(r.n>0,'нет обжарок по плану');eq(r.b,0,'до подгонки');eq(r.kg,r.out,'кг в зарплате');eq(r.who,r.need,'кому');eq(r.as,r.sh,'смен ассистента');});

const nextDayHtml=async p=>{const html=require('fs').readFileSync(decodeURI(URL).replace('file://',''),'utf8').replace('const TODAY = "2026-11-02"','let TODAY = "2026-11-02"');await p.route('http://ceh.local/',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));await p.goto('http://ceh.local/');await p.waitForTimeout(200);await ev(p,()=>{window.nextDay=()=>{TODAY=addDays(TODAY,1);ST.day=TODAY;ST.crews={};ST.detail=ST.open=null;render()}})};
await sc(b,'#д-вчера Забыли закрыть смену: утром её закрывают — оплата за вчерашний день и один раз; директор видит строку; сегодняшняя смена отдельно',async p=>{
  await nextDayHtml(p);await packUI(p,'3355');
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),y=TODAY;
    const l=ST.orders.find(x=>x.doc.endsWith('3431'));l.taker='labeler';ST.role='labeler';ST.tab='orders';ST.open=l.id;render();S(/Отметить все/).click();S(/Передать дальше/).click();S(/Подтвердить/,sh()).click();mixSheet('Смесь №4',50,[]);S(/мешал/,sh()).click();
    nextDay();X.today=shiftDone('packer').full.length+shiftDone('packer').mixes.length;X.dec=decisions().filter(d=>/Не закрыта смена/.test(d.t)).length;ST.role='packer';ST.tab='plan';render();S(/Закрыть смену за/).click();const h=S(/Олег/,sh());if(h)h.click();X.two=/каждому из 2/.test(sh().innerText);S(/Подтверждаю/,sh()).click();render();X.gone=!S(/Закрыть смену за/);
    ST.role='boss';ST.tab='sum';ST.dAll=true;render();decisions().find(d=>/расклейки/.test(d.t)).act();S(/Подтверждаю/,sh()).click();X.dec2=decisions().filter(d=>/Не закрыта смена/.test(d.t)).length;
    const E=EARN().filter(e=>e.ts===null&&e.d===y&&!/на двоих|один$|за смену$|Беска/.test(e.note)),q=k=>E.filter(e=>e.kind===k).reduce((a,e)=>a+e.qty,0);X.p=[q('pack'),q('mix'),q('label')];X.t=EARN().filter(e=>e.d===TODAY).length;X.day=ST.shifts.map(x=>x.day===y);return X});
  eq(r.today,0,'вчерашнее в сегодняшней смене');eq(r.dec,2,'строк у директора');ok(r.two&&r.gone,'смена на двоих / плашка ушла');eq(r.dec2,0,'строки после закрытия');eq(r.p,[16,50,31],'оплачено: фасовка, смешивание, наклейки');eq(r.t,0,'записано на сегодня');eq(r.day,[true,true],'день смен');});

await sc(b,'#д-вернуть Ошибочный «Уехал» и «сборки не было» после закрытой смены: менеджер возвращает в зону отгрузки, зарплату решает директор',async p=>{
  await packUI(p,'3355');
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button,.opt')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());const o=ST.orders.find(x=>x.doc.endsWith('3355')),snap=()=>JSON.stringify([ST.roasted['Бразилия Сантос'],ST.roasted['Колумбия Супремо'],BX().kinds.large.left]),pay=()=>r2(EARN().filter(e=>e.d===TODAY&&e.kind==='pack').reduce((a,e)=>a+e.sum,0));
    ST.role='packer';shiftSheet();const h=S(/Был один/,sh());if(h)h.click();S(/Подтверждаю/,sh()).click();X.p0=pay();const s1=snap();shipSheet(o,true);S(/Подтвердить/,sh()).click();
    const open=role=>{clr();ST.role=role;ST.tab='list';ST.detail=o.id;render();S(/Вернуть на этап/).click()};
    open('manager');S(/^Вернуть$/,sh()).click();X.noWhy=o.stage;S(/по ошибке$/,sh()).click();S(/^Вернуть$/,sh()).click();X.a=[o.stage,o.done,snap()===s1,pay()===X.p0,/по ошибке/.test(o.resolution)];ST.role='loader';ST.tab='zone';ST.detail=null;render();X.zone=/003355/.test(document.getElementById('screen').innerText);
    open('manager');S(/^Сборка$/,sh()).click();S(/по ошибке$/,sh()).click();S(/^Нет, отметили/,sh()).click();S(/^Вернуть$/,sh()).click();X.mgr=o.stage;
    open('boss');S(/^Сборка$/,sh()).click();S(/по ошибке$/,sh()).click();S(/^Нет, отметили/,sh()).click();S(/^Вернуть$/,sh()).click();X.ask=o.stage;S(/Снять начисленное/,sh()).click();S(/^Вернуть$/,sh()).click();X.b=[o.stage,pay(),snap()!==s1,o.used];X.sh=shiftDone('packer').full.length;X.aud=AUD().some(e=>e.act==='order.back'&&/снято/.test(e.text));return X});
  eq(r.p0,80,'начислено');eq(r.noWhy,'done','без причины вернули');eq(r.a,['ship',null,true,true,true],'в зону отгрузки');ok(r.zone,'грузчик не видит');eq(r.mgr,'ship','менеджер снял зарплату');eq(r.ask,'ship','директор не решил');eq(r.b,['pack',0,true,null],'после решения директора');eq(r.sh,0,'осталось в смене');ok(r.aud,'нет в журнале');
  await packUI(p,'3355');eq(await ev(p,()=>shiftDone('packer').full.map(x=>x.kg)),[16],'собрали снова — в смену');});

await sc(b,'#д-выполнен Менеджер убрал пачки из уехавшего заказа: склад и зарплата не меняются, пока директор не решит; каждый выбор делает своё',async p=>{
  await packUI(p,'3355');
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button,.opt')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());const o=ST.orders.find(x=>x.doc.endsWith('3355')),n='Колумбия Супремо',st=()=>ST.roasted[n],pay=()=>r2(EARN().filter(e=>e.d===TODAY&&e.kind==='pack').reduce((a,e)=>a+e.sum,0));
    ST.role='packer';shiftSheet();const h=S(/Был один/,sh());if(h)h.click();S(/Подтверждаю/,sh()).click();shipSheet(o,true);S(/Подтвердить/,sh()).click();clr();
    const edit=(role,v)=>{clr();ST.role=role;ST.tab='list';ST.detail=o.id;render();S(/Изменить заказ/).click();X.mark=/Заказ уже выполнен/.test(sh().innerText);const q=sh().querySelector('.erow input[type=number]');q.value=v;q.dispatchEvent(new Event('change',{bubbles:true}));S(/^Сохранить$/,sh()).click()},D=()=>decisions().find(d=>/изменили, когда он уже выполнен/.test(d.t));
    const a=st();edit('manager','2');X.a=[st()===a,pay(),!!D(),!!sh()];ST.role='boss';D().act();S(/^Записать$/,sh()).click();X.need=!!o.edFix;S(/Вернуть на склад/,sh()).click();S(/Снять за убранное/,sh()).click();S(/^Записать$/,sh()).click();X.b=[r2(st()-a),pay(),!!D(),o.used[n]];
    edit('boss','1');X.boss=!!sh();S(/Не возвращать/,sh()).click();S(/не менять/,sh()).click();S(/^Записать$/,sh()).click();X.c=[r2(st()-a),pay(),o.used[n],!!o.edFix];
    edit('boss','5');S(/Списать со склада/,sh()).click();S(/Начислить/,sh()).click();S(/^Записать$/,sh()).click();X.d=[r2(st()-a),pay(),o.used[n]];X.aud=AUD().filter(e=>e.act==='order.fix').length;return X});
  ok(r.mark,'нет пометки в окне правки');eq(r.a,[true,80,true,false],'после менеджера: склад, зарплата, строка у директора');ok(r.need,'записалось без решения');eq(r.b,[4,60,false,2],'вернуть и снять');ok(r.boss,'директору не показали выбор');eq(r.c,[4,60,1,false],'не возвращать и не менять');eq(r.d,[0,80,5],'списать и начислить');eq(r.aud,3,'записей решений');});

await sc(b,'#д-отмена Пакеты 30 000 вместо 3 000 и лишнее смешивание: отмена возвращает зерно, пакеты и начисление; расфасованное и закрытое не отменить',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());const c=WS()[1],l=c.lines[0],q=()=>r2(EARN().filter(e=>e.d===TODAY&&e.kind==='label').reduce((a,e)=>a+e.sum,0)),p0=wsPacks(c)[l.id];
    const add=v=>{wsPacksSheet(c);const i=sh().querySelector('input');i.value=v;S(/^Записать$/,sh()).click()};ST.role='labeler';ST.tab='opt';ST.wsSel=c.id;add('30000');render();X.a=[wsPacks(c)[l.id]-p0,q()];S(/^отменить$/).click();S(/Отменить запись/,sh()).click();X.b=[wsPacks(c)[l.id]-p0,q()];
    add('100');wsPacks(c)[l.id]=50;render();S(/^отменить$/).click();S(/Отменить запись/,sh()).click();X.used=q();clr();
    ST.role='packer';ST.tab='plan';const s0=JSON.stringify(Object.entries(ST.roasted).filter(([,v])=>v));const mix=()=>{mixSheet('Смесь №4',60,[]);S(/мешал/,sh()).click();render()};mix();X.m1=shiftDone('packer').mixes.length;S(/^отменить$/).click();S(/^Отменить$/,sh()).click();X.m=[JSON.stringify(Object.entries(ST.roasted).filter(([,v])=>v))===s0,shiftDone('packer').mixes.length];
    mix();const k=ST.roasted['Смесь №4'];ST.roasted['Смесь №4']=5;S(/^отменить$/).click();S(/^Отменить$/,sh()).click();X.m3=shiftDone('packer').mixes.length;clr();ST.roasted['Смесь №4']=k;shiftSheet();const h=S(/Был один/,sh());if(h)h.click();S(/Подтверждаю/,sh()).click();render();X.closed=!!S(/^отменить$/);return X});
  eq(r.a,[30000,105000],'записали');eq(r.b,[0,0],'пакеты и начисление после отмены');eq(r.used,350,'израсходованные отменили');eq(r.m1,1,'смесь в смене');eq(r.m,[true,0],'зерно и смена после отмены');eq(r.m3,1,'отменили расфасованную смесь');eq(r.closed,false,'отмена после закрытия смены');});

await sc(b,'#д-поломка Пожарили 3 из 9: днём спрашиваем про остаток, после 20:00 учитываем как есть; ночная — до 06:00; остаток не ждём ни в минусе, ни в «Хватит ли»',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=(t,s)=>[...(s||sh()).querySelectorAll('button,.opt')].find(x=>t.test(x.textContent)),clr=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());ST.role='boss';ST.tab='rplan';const n='Колумбия Супремо',D='Беска|'+TODAY+'|p2',N='Беска|'+TODAY+'|p5';
    const set=H=>{clr();ST.planHour=7;Object.assign(ST,ROASTSEED());ST.planPostOff=true;ST.planHour=H;render()},go=(k,b2)=>{factSheet(k);const L=sh().querySelectorAll('input');L[0].value=b2;L[1].value=b2*100;L[2].value=b2*82;S(/^Записать$/).click();const h=sh()&&sh().querySelector('h2').textContent;return h||null};
    set(15);X.t=go(D,3);X.w=roastDue(n);S(/^Нет/).click();S(/^Записать$/).click();X.no=[roastDue(n),posClosed(ST.plan[D]),AUD()[0].act];X.neg=(ST.roasted[n]=-100,decisions().find(d=>d.t.includes(n)&&/минус/.test(d.t))||{}).sev;clr();
    set(15);go(D,3);S(/^Да/).click();S(/^Записать$/).click();X.yes=roastDue(n);ST.planHour=20;X.after=roastDue(n);X.more=(clr(),go(D,6),posDone(ST.plan[D]));
    set(20);X.late=[go(D,3),roastDue(n)];set(22);X.night=go(N,5);
    set(15);const rows=[{k:D,cin:300,cout:246}];ST.plan[D].fact={n:9,inKg:900,outKg:738,green:n,takes:[[n,900]],byPlan:true,ts:nowTs()};cropsterApply(rows);askRest([D]);X.cr=!!sh();return X});
  eq(r.t,'Остальное дожарим?','днём');eq(r.w,492,'пока не ответили');eq(r.no,[0,true,'roast.rest'],'«нет»');eq(r.neg,0,'минус должен стать срочным');eq([r.yes,r.after],[492,0],'«да»: до и после 20:00');eq(r.more,9,'дописать остальное после 20:00');eq(r.late,[null,0],'в 20:00 не спрашиваем');eq(r.night,'Остальное дожарим?','ночная в 22:00');ok(r.cr,'после Cropster днём не спросили');});


await sc(b,'#б-ставка Подняли ставку грузчику, расклейщице дали роль кладовщика, грузчику — фасовщика: начисленное за прошлые дни не меняется',async p=>{
  const r=await ev(p,()=>{const X={},y=addDays(TODAY,-1),e=id=>{const z=payRows(PAY_FROM(),y).find(z=>z.x.id===id);return z?z.total:0},sh=()=>[...document.querySelectorAll('.sheet')].pop();ST.role='boss';ST.tab='staff';render();PAID();X.a=[e('s5'),e('s1')];
    payRatesSheet();const L=[...sh().querySelectorAll('.payrl')].find(x=>/Грузчик/.test(x.textContent)).querySelector('input');L.value='6000';[...sh().querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click();X.b=e('s5');X.today=payRows(TODAY,TODAY).find(z=>z.x.id==='s5').total;
    toggleRole(staffById('s1'),'keeper');toggleRole(staffById('s5'),'packer');X.c=[e('s5'),e('s1')];toggleRole(staffById('s1'),'keeper');X.d=e('s1');PAY().rates.pack=8;X.t=payRows(PAY_FROM(),y).find(z=>z.x.id==='s2').lines[0].t;return X});
  ok(r.a[0]>100000,'у грузчика нет начислений');eq(r.b,r.a[0],'после новой ставки');eq(r.today,6000,'сегодня — по новой');eq(r.c,r.a,'после смены ролей');eq(r.d,r.a[1],'роль сняли');ok(/× 5 ₽/.test(r.t),'в строке не та ставка: '+r.t);});

await sc(b,'#б-рецепт Рецептуру сменили после части и после сборки: списанное остаётся, остаток — по новой; правка одной пачки не меняет сорт у остальных; «сборки не было» — по новой',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=t=>[...(sh()||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),B='Бразилия Сантос',K='Кения АА';Object.assign(ST.roasted,{[B]:2000,'Робуста':2000,[K]:2000,'Колумбия Супремо':2000});const d=()=>[2000-ST.roasted[B],2000-ST.roasted[K]];
    const o=ST.orders.find(x=>x.doc.endsWith('3381'));o.need=null;ST.role='packer';ST.tab='orders';o.taker='packer';partialSheet(o,[{i:0,qty:300}]);S(/Сохранить часть/).click();const it=o.lines0[0][0];ST.rcOver={[it]:{parts:[[K,1]]}};X.left=needLeft(o);
    o.taker='packer';ST.open=o.id;render();S(/Отметить все/).click();S(/Передать дальше/).click();S(/Подтвердить/).click();X.end=d();const w=clone(o.lines);o.lines[0][1]=399;edFixAdd(o,w);X.ed=edGrain(o);o.edFix=null;o.lines=w;
    const q=ST.orders.find(x=>x.doc.endsWith('3355')),i2=q.lines.findIndex(l=>/Колумбия/.test(l[0]));q.taker='packer';ST.open=q.id;render();S(/Отметить все/).click();S(/Передать дальше/).click();S(/Подтвердить/).click();ST.rcOver[q.lines[i2][0]]={parts:[['Робуста',1]]};X.q=edGrain(q);const w2=clone(q.lines);q.lines[i2][1]=5;X.q1=edGrain(q);q.lines=w2;doRollback(q,'pack',false);X.no=needLeft(q)['Робуста'];return X});
  eq(r.left,{'Кения АА':100,'Робуста':110},'осталось взять');eq(r.end,[300,100],'списано после сдачи: старый и новый сорт');eq(r.ed,[['Кения АА',-1]],'правка на 1 пачку');eq(r.q,[],'разница на ровном месте');eq(r.q1,[['Колумбия Супремо',-1]],'правка собранного');eq(r.no,6,'после «сборки не было» — новая рецептура');});

await sc(b,'#б-полночь Записали в 01:30 ночи: в отчёте и в журнале склада — сегодняшняя дата',async p=>{
  const c=await b.newContext({timezoneId:'Europe/Moscow'}),q=await c.newPage();await q.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());await q.goto(URL);await q.waitForTimeout(300);
  const r=await q.evaluate(()=>{ST.moves.unshift({id:9.5,ts:new Date(TODAY+'T01:30:00').getTime(),kind:'roasted',sort:'Робуста',delta:1,text:'ночь'});const x=RSRC.moves.rows()[0];return [x['Дата']===TODAY,x['Время'],dmy(ST.moves[0].ts).slice(0,2)===TODAY.slice(8)]});await c.close();eq(r,[true,'01:30',true],'дата ночной записи');});

await sc(b,'#б-дата Правка заказа: отгрузка в прошлом не сохраняется, просроченный с прежней датой правится',async p=>{
  const r=await ev(p,()=>{const go=(o,v,q)=>{editSheet(o);const s=[...document.querySelectorAll('.sheet')].pop(),d=s.querySelector('input[type=date]');if(v)d.value=v;if(q){const i=s.querySelector('.erow input[type=number]');i.value=q;i.dispatchEvent(new Event('change',{bubbles:true}))}[...s.querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click();const op=!!document.querySelector('.sheet');document.querySelectorAll('.ov').forEach(x=>x.remove());ST.locks={};return [o.ship,op]};ST.role='manager';render();
    const o=ST.orders.find(x=>x.doc.endsWith('3355')),z=ST.orders.find(x=>x.doc.endsWith('3398')),s=z.ship;return {a:go(o,'2020-01-01'),c:go(o,addDays(TODAY,2)),z:go(z,null,'60'),s,q:z.lines[0][1],t:TODAY,n:addDays(TODAY,2)}});
  eq(r.a,[r.t,true],'прошлая дата');eq(r.c,[r.n,false],'будущая');eq([r.z,r.q],[[r.s,false],60],'просроченный');});

await sc(b,'#б-крафт Расклейка заказа с крафт-мешками без вписанного числа: наклейки только за пачки; один крафт — 0',async p=>{
  const r=await ev(p,()=>{const o=ST.orders.find(x=>x.doc.endsWith('3431')),B='Бразилия Сантос, СТМ, 1000 гр',M='Миндаль, СТМ, в крафт мешке, 10 кг',go=L=>{o.stage='label';o.f={};o.pk={};o.labelLast=null;o.lines=L;o.taker='labeler';ST.role='labeler';ST.tab='orders';ST.open=null;render();doneSheet(o);[...document.querySelectorAll('.sheet button')].find(x=>/Подтвердить/.test(x.textContent)).click();return [o.stage,shiftDone('labeler').labels.reduce((a,x)=>a+x.pcs,0)]};return [go([[B,5,'шт'],[M,2,'шт']]),go([[M,2,'шт']])]});
  eq(r,[['pack',5],['pack',0]],'наклеек');});

await sc(b,'#б-сорт Список сортов сырья: переименовать или убрать нужный сорт нельзя, ненужный — можно; заказы сырьё не теряют',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),go=f=>{document.querySelectorAll('.ov').forEach(x=>x.remove());rawListSheet();f([...sh().querySelectorAll('.erow')]);[...sh().querySelectorAll('button')].find(x=>x.textContent==='Сохранить').click();return !!document.querySelector('.sheet')},row=(L,n)=>L.find(e=>e.querySelector('input').value===n),o=ST.orders.find(x=>x.doc.endsWith('3355'));ST.role='boss';render();const n0=JSON.stringify(needLeft(o));
    X.ren=go(L=>{const i=row(L,'Колумбия Супремо').querySelector('input');i.value='Колумбия';i.dispatchEvent(new Event('change',{bubbles:true}))});X.del=go(L=>row(L,'Колумбия Супремо').querySelector('button').click());X.same=JSON.stringify(needLeft(o))===n0;
    X.add=go(()=>{[...sh().querySelectorAll('button')].find(x=>/Добавить сорт/.test(x.textContent)).click();const i=[...sh().querySelectorAll('.erow input')].pop();i.value='Новый сорт';i.dispatchEvent(new Event('change',{bubbles:true}))});X.n=ST.raw.some(r=>r.name==='Новый сорт');X.free=go(L=>row(L,'Новый сорт').querySelector('button').click());X.n2=ST.raw.some(r=>r.name==='Новый сорт');return X});
  eq([r.ren,r.del],[true,true],'нужный сорт: окно должно остаться с объяснением');ok(r.same,'заказ потерял сырьё');eq([r.add,r.n,r.free,r.n2],[false,true,false,false],'добавить и убрать ненужный');});

await sc(b,'#б-вмест Вместимость коробки поменяли между частью и откатом: возвращаются коробки только последней сдачи',async p=>{
  const r=await ev(p,()=>{const sh=()=>[...document.querySelectorAll('.sheet')].pop(),S=t=>[...(sh()||document.getElementById('screen')).querySelectorAll('button')].find(x=>t.test(x.textContent)),L=()=>BX().kinds.large.left,o=ST.orders.find(x=>x.doc.endsWith('3381'));Object.assign(ST.roasted,{'Бразилия Сантос':2000,'Робуста':2000});ST.role='packer';ST.tab='orders';o.taker='packer';BX().kinds.large.cap=2;partialSheet(o,[{i:0,qty:100}]);S(/Сохранить часть/).click();const a=L();BX().kinds.large.cap=10;o.taker='packer';ST.open=o.id;render();S(/Отметить все/).click();S(/Передать дальше/).click();S(/Подтвердить/).click();doRollback(o,'pack',false);return [L()-a,o.boxCalc.large]});eq(r,[0,50],'лишние вернувшиеся / за заказом');});
// --- проверка А 22.12: одно число в нескольких местах
const ORD=(id,item,kg,days)=>{const b=ST.orders.find(o=>!o.lines0&&o.lines.length);const it=item+', СТМ, 1000 гр';
  ST.orders.push({...JSON.parse(JSON.stringify(b)),id,doc:'Т-'+id,ship:addDays(TODAY,days),lines:[[it,Math.ceil(kg/wOf(it)),'шт']],used:null,need:null,pk:{},stage:'pack',problem:null,grainWait:null,hold:false})};
await sc(b,'#зелёное Смесь «в зелёном» берёт зелёное с сортов рецептуры: склад, замечания недели и занятое графиком считают одинаково',async p=>{
  const r=await ev(p,ORD=>{const add=eval(ORD),X={};ST.role='boss';ST.device='desk';const g=n=>ST.green.find(x=>!x.owner&&x.name===n);
    ST.orders=ST.orders.filter(o=>['pack'].includes(o.stage)&&!o.lines0).slice(0,1);ST.plan={};ST.roasted={};ST.orders[0].stage='done';
    ST.plan['Беска|'+addDays(TODAY,1)+'|p1']={prod:'Смесь №2',batches:10,batchKg:100,shift:'day'};
    X.wk=[greenForWeek('Колумбия Супремо'),greenForWeek('Бразилия Сантос')];
    g('Колумбия Супремо').kg=100;X.ww=weekWarnings(mondayOf(TODAY)).some(([,t])=>/^Колумбия Супремо: зелёного/.test(t));
    ST.plan={};add('g1','Смесь №2',8200,3);g('Колумбия Супремо').kg=1000;g('Бразилия Сантос').kg=1000;const el=document.createElement('div');storeBoss(el);
    X.store=[...el.querySelectorAll('.sr2,.nrw')].map(x=>x.textContent).filter(t=>/^(Колумбия|Бразилия)/.test(t)&&/на заказы не хватит/.test(t)).length;return X},'('+ORD.toString()+')');
  eq(r.wk,[600,400],'на неделю нужно зелёного под 10 батчей смеси');ok(r.ww,'в замечаниях недели нет нехватки сорта смеси');eq(r.store,2,'склад директора: нехватка сортов смеси на заказы');});

await sc(b,'#автоплан Автоплан говорит докупить зелёное, если оно уже занято графиком, и не считает своим снимаемый запас «вперёд»',async p=>{
  const r=await ev(p,ORD=>{const add=eval(ORD),X={};ST.role='boss';const C='Колумбия Супремо',g=ST.green.find(x=>!x.owner&&x.name===C);add('a1',C,820,3);ST.orders=ST.orders.slice(-1);ST.roasted={};
    ST.plan={};ST.plan['Беска|'+addDays(TODAY,5)+'|p1']={prod:C,batches:9,batchKg:100,shift:'day'};g.kg=1000;
    const P=autoRoastPlan('eve'),n=P.items.filter(x=>x.prod===C).reduce((a,x)=>a+x.n*x.kg,0);X.kg=n;X.buy=(P.buy.find(x=>x[0]===C)||[0,0])[1];
    g.kg=9000;ST.plan={};ST.plan['Беска|'+addDays(TODAY,1)+'|p1']={prod:C,batches:12,batchKg:100,shift:'day',ahead:11};const before=JSON.stringify(ST.plan);
    X.soft=autoRoastPlan('eve').items.filter(x=>x.prod===C).reduce((a,x)=>a+x.n*x.kg,0);X.same=before===JSON.stringify(ST.plan);return X},'('+ORD.toString()+')');
  ok(r.kg>=1000&&r.buy>=900,'зелёного 1000 кг, в графике уже 900, автоплан ставит ещё '+r.kg+', а докупить говорит '+r.buy);ok(r.soft>=800,'запас «вперёд» снимется, а план на него рассчитывает: ставит '+r.soft);eq(r.same,true,'расчёт меняет график');});

await sc(b,'#решения «Сорвутся №…» называет и заказы со смесью, для которой не хватает сорта',async p=>{
  const r=await ev(p,ORD=>{const add=eval(ORD);ST.role='boss';ST.plan={};ST.roasted={};add('r1','Натурал',500,2);ST.orders=ST.orders.slice(-1);const n4=ST.orders[0].doc.slice(-4);
    return decisions().filter(d=>/не хватит/.test(d.t)).map(d=>d.s.includes(n4))},'('+ORD.toString()+')');
  eq(r,[true,true],'в строках о двух сортах смеси есть номер заказа');});

await sc(b,'#смены «Хватит ли смен» и подсказка сорта считают обжарку под смеси, которые мешают после обжарки',async p=>{
  const r=await ev(p,ORD=>{const add=eval(ORD),X={};ST.role='boss';ST.plan={};ST.roasted={};add('s1','Натурал',8200,3);ST.orders=ST.orders.slice(-1);X.b=shiftsNeed(mondayOf(TODAY)).retB;
    shiftsDetail(mondayOf(TODAY));X.d=/Розница · Бразилия Сантос/.test([...document.querySelectorAll('.sheet')].pop().textContent);return X},'('+ORD.toString()+')');
  eq(r.b,100,'батчей на 8200 кг смеси при выходе 82 %');ok(r.d,'в «Чего не хватает» нет сортов смеси');});

await sc(b,'#склад Один килограмм сорта не обещается дважды: смеси, которую ещё не смешали, и заказу на сам сорт',async p=>{
  const r=await ev(p,()=>{const X={},Z=()=>{ST.plan={};Object.keys(ST.roasted).forEach(k=>ST.roasted[k]=0);ST.roasted['Бразилия Сантос']=12;ST.roasted['Робуста']=100};ST.role='packer';
    const ask=(m,why)=>{let went=false;overStock({doc:'Т-1',id:'x'},m,()=>{went=true});const a=!went;if(why&&a){const S=t=>[...document.querySelectorAll('.sheet button')].find(b=>t.test(b.textContent));S(/не внесли/).click();S(/Всё верно/).click()}document.querySelectorAll('.ov').forEach(x=>x.remove());return a};
    Z();X.one=ask({'Натурал':10,'Бразилия Сантос':10});Z();X.fits=ask({'Натурал':10,'Бразилия Сантос':5});
    Z();X.first=ask({'Натурал':15});ST.roasted['Натурал']=-15;X.ok1=minusOk('Натурал');X.second=ask({'Бразилия Сантос':12},true);ST.roasted['Бразилия Сантос']=0;X.why=!!((ST.overWhy||{})['Натурал']);
    Z();ST.roasted['Натурал']=-15;const sh=mixSheet('Натурал',15,[]);[...document.querySelectorAll('.sheet button')].find(b=>/мешал/.test(b.textContent)).click();X.mixed=ST.roasted['Натурал'];return X});
  eq(r.one,true,'в одном заказе смесь и сорт: 7 + 10 кг при 12 на складе — без вопроса');eq(r.fits,false,'7 + 5 кг при 12 — спрашивать не о чем');eq([r.first,r.ok1],[false,true],'первая сборка из смеси');
  eq([r.second,r.why],[true,true],'сорт уже обещан смеси — нужна причина, и она видна у минуса смеси');ok(Math.abs(r.mixed)<0.2,'долг смеси можно закрыть: смешать те же сорта, осталось '+r.mixed);});

await sc(b,'#г-смена Расклейщица на телефоне: «Смена за … не закрыта» видна сразу, а не внутри свёрнутого отбора (сведение проверок Б и В)',async p=>{
  const r=await ev(p,()=>['old','new'].map(k=>{setLook(k);ST.device='phone';ST.role='labeler';ST.tab='list';ST.orders.find(x=>x.stage==='pack').labelLast={day:addDays(TODAY,-1),pcs:120};render();
    const e=[...document.querySelectorAll('#screen .reqbox')].find(x=>/не закрыта/.test(x.textContent));return !!e&&!e.closest('details')&&e.getBoundingClientRect().height>0}));eq(r,[true,true],'строка видна (старый и новый вид)');});

await sc(b,'#дни23 Прошедшие дни графика сотрудник не меняет, директор — меняет; от них зависит оплата',async p=>{
  await nextDayHtml(p);const r=await ev(p,()=>{nextDay();nextDay();const X={},past=(role,view)=>{const g=schedGrid(view,{edit:true});return [...g.querySelectorAll('button.sdc:not(.hlp)')].length};
    const days=schedDays(35).filter(d=>d<TODAY).length,all=schedDays(35).length;
    ST.role='loader';X.loader=past('loader','loader');ST.role='keeper';X.keeper=past('keeper','keeper');ST.role='boss';X.boss=past('boss','loader');X.n=ST.staff.filter(x=>hasRole(x,'loader')).length;return {...X,days,all}});
  eq([r.days,r.loader,r.keeper],[2,r.all-2,r.all-2],'сотрудник: кнопки только с сегодняшнего дня');eq(r.boss,r.n*r.all,'директор: любые дни')});

await sc(b,'#приёмка23 Исправить приёмку до отправки в 1С: склад меняется на разницу, есть причина и запись; лишняя машина снимается; обжаренное и отправленное не тронуть',async p=>{
  const r=await ev(p,()=>{const X={},sh=()=>[...document.querySelectorAll('.sheet')].pop(),B=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent)),kg=n=>ST.green.filter(g=>g.name===n&&!g.owner).reduce((a,g)=>a+g.kg,0),card=r=>{const e=recvCard(r);return /Исправить/.test(e.textContent)};
    ST.role='keeper';ST.tab='recv';render();const mk=(id,f)=>{const r={id,n:'ПР-'+id,ts:nowTs(),type:'buy',party:'Т',pdoc:'д'+id,lines:[{name:'Бразилия Сантос',doc:600,fact:f}],by:'Кладовщик'};gr('Бразилия Сантос').kg+=f;ST.recv.push(r);return r};
    const n='Бразилия Сантос',k0=kg(n),a=mk('A',6000);X.btn=card(a);fixRecvSheet(a);const I=()=>sh().querySelectorAll('input[type=number]');I()[1].value='600';B(/Сохранить/).click();X.needWhy=a.lines[0].fact;B(/Ошиблись/).click();B(/Сохранить/).click();
    X.a=[a.lines[0].fact,Math.round(kg(n)-k0),a.fixes.length,rStatus(a),AUD().some(e=>e.act==='recv.fix'&&e.sid)];X.mv=ST.moves.find(m=>/Исправление приёмки/.test(m.text)).delta;
    const c=mk('B',600);fixRecvSheet(c);B(/дважды/).click();B(/Сохранить/).click();X.b=[rStatus(c),Math.round(kg(n)-k0),card(c)];
    const d=mk('C',500);gr(n).kg=100;fixRecvSheet(d);I()[1].value='0';B(/Другое/).click();B(/Сохранить/).click();X.c=[d.lines[0].fact,gr(n).kg];document.querySelectorAll('.ov').forEach(x=>x.remove());
    d.sent={doc:'x',at:'y'};X.sent=card(d);return X});
  eq(r.btn,true,'кнопка');eq(r.needWhy,6000,'без причины не сохраняется');eq(r.a,[600,600,1,'ready',true],'исправление');eq(r.mv,-5400,'движение');eq(r.b,['void',600,false],'лишняя машина');eq(r.c,[500,100],'обжаренное не снять');eq(r.sent,false,'после 1С кнопки нет')});

await sc(b,'#число23 «Пачек расклеено» и «Вес вручную» не сходятся с заказом — переспрашиваем; сходятся — нет',async p=>{
  const r=await ev(p,()=>{const X={},T=()=>([...document.querySelectorAll('.sheet h2')].pop()||{}).textContent,sh=()=>[...document.querySelectorAll('.sheet')].pop(),B=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent));
    ST.role='labeler';const L=ST.orders.filter(o=>o.stage==='label'&&!o.problem&&!o.hold&&!o.lines0),o=L[0],plan=o.lines.filter(l=>l[2]==='шт'&&!isKraft(l[0])).reduce((a,l)=>a+l[1],0);o.taker='labeler';
    const go=v=>{doneSheet(o);sh().querySelector('input[type=number]').value=v;B(/Подтвердить/).click()};go('9999');X.ask=T();X.st=o.stage;B(/Исправить/).click();X.back=!!B(/Подтвердить/);sh().querySelector('input[type=number]').value=String(plan);B(/Подтвердить/).click();X.ok=[o.stage,o.labelLast.pcs===plan];
    const q=L[1];if(q){q.taker='labeler';doneSheet(q);sh().querySelector('input[type=number]').value='9999';B(/Подтвердить/).click();B(/Всё верно/).click();X.sure=[q.stage,q.labelLast.pcs]}
    ST.role='packer';const w=ST.orders.find(x=>x.stage==='pack'&&wOf(x.lines[0][0])&&!x.problem),kg=w.lines[0][1]*wOf(w.lines[0][0]);const wt=v=>{lineSheet(w,0);sh().querySelector('input[type=number]').value=v;B(/Сохранить/).click()};
    wt(String(kg*100));X.w1=[T(),!!pkGet(w,0).ok];B(/Всё верно/).click();X.w2=pkGet(w,0).kg===kg*100;wt(String(kg*1.05));X.w3=[document.querySelectorAll('.sheet').length,Math.abs(pkGet(w,0).kg-kg*1.05)<0.001];return X});
  eq([r.ask,r.st,r.back],['Проверьте число','label',true],'наклейки');eq(r.ok,['pack',true],'верное число — без вопроса');if(r.sure)eq(r.sure,['pack',9999],'подтвердили');eq(r.w1,['Проверьте число',false],'вес');eq(r.w2,true,'вес подтвердили');eq(r.w3,[0,true],'5 % — без вопроса')});

await sc(b,'#дважды23 Вернули «доработать» и сдают частями: зерно, коробки и оплата — один раз (смена закрыта и нет, сразу и частями)',async p=>{
  for(const closed of [0,1])for(const parts of [0,1]){await p.reload();await p.waitForTimeout(250);
    const r=await ev(p,([closed,parts])=>{const sum=x=>Object.values(x||{}).reduce((a,v)=>a+v,0),o=ST.orders.find(x=>x.doc.endsWith('3355')),B=BX().kinds,sh=()=>[...document.querySelectorAll('.sheet')].pop(),btn=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent));
      const g0=sum(ST.roasted),b0=B.small.left+B.large.left,e=()=>EARN().filter(x=>x.kind==='pack').reduce((a,x)=>a+x.qty,0),e0=e(),kg=planKg(o),bx=sum(boxNeedLines(o.lines,o.customer));
      const all=()=>{ST.role='packer';o.taker='packer';o.lines.forEach((l,i)=>{const q=pk(o,i);q.ok=true;q.qty=l[1]});markDone(o,{pcs:'1'})},shift=()=>{ST.role='packer';shiftSheet('packer');const h=btn(/Был один/);if(h)h.click();btn(/Подтверждаю/).click()};
      all();if(closed)shift();doRollback(o,'pack',true);const mid=[];
      if(parts){ST.role='packer';o.taker='packer';partialSheet(o,[{i:0,qty:Math.max(1,Math.floor(o.lines[0][1]/2))}]);btn(/Сохранить часть/).click();mid.push(Math.round((g0-sum(ST.roasted)-kg)*100)/100)}
      all();shift();return {mid,g:Math.round((g0-sum(ST.roasted)-kg)*100)/100,b:b0-B.small.left-B.large.left-bx,e:Math.round((e()-e0-kg)*100)/100,st:o.stage,dec:decisions().some(d=>/списано больше/.test(d.t))}},[closed,parts]);
    eq(r,{mid:parts?[0]:[],g:0,b:0,e:0,st:'ship',dec:false},'смена '+(closed?'закрыта':'открыта')+(parts?', частями':', целиком'))}});

await sc(b,'#дважды23 Лишнее списание видно директору: сколько, кто записал; «Вернуть на склад» возвращает ровно лишнее; на обычных данных тревоги нет',async p=>{
  const r=await ev(p,()=>{const X={},D=()=>decisions().find(d=>/списано больше/.test(d.t));X.none=!D();const o=ST.orders.find(x=>x.stage==='ship'&&!x.need&&Object.keys(x.used||{}).length),n=Object.keys(o.used)[0],k=ST.roasted[n];
    ST.role='packer';takeRoasted(o,{[n]:7},'На фасовку (часть)');const d=D();X.t=/7 кг/.test(d.t);X.who=d.s.includes(sname(who()));ST.role='boss';render();d.act();const sh=[...document.querySelectorAll('.sheet')].pop();X.txt=/лишние 7\sкг/.test(sh.innerText);[...sh.querySelectorAll('button')].find(x=>/Вернуть на склад/.test(x.textContent)).click();
    X.back=ST.roasted[n]===k;X.gone=!D();X.aud=AUD().some(e=>e.act==='stock.double'&&e.sid);return X});
  eq(r,{none:true,t:true,who:true,txt:true,back:true,gone:true,aud:true},'контроль')});

await sc(b,'#сверка24 «Вовремя» у клиента одинаково в списке и в его карточке (одни и те же 12 недель)',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.tab='clients';ST.clPer='12w';const C=clientsAll();return Object.values(C).filter(c=>{const t=[...clientHistory(c).querySelectorAll('.clk div')].find(d=>/^Вовремя/.test(d.textContent)).querySelector('b').textContent.replace(/\D/g,''),z=cStat(c).ot;return z!=null&&String(z)!==t}).map(c=>c.name)});
  eq(r,[],'расходятся')});

await sc(b,'#привет24 Приветствие утром, днём, вечером и ночью помещается на узком телефоне',async p=>{
  await p.setViewportSize({width:320,height:700});const r=await ev(p,()=>{ST.role='boss';ST.device='phone';ST.look='new';const g=Date.prototype.getHours,bad=[];[8,14,20,2].forEach(h=>{Date.prototype.getHours=()=>h;['sum','list','rplan','store'].forEach(t=>{ST.tab=t;render();const s=document.getElementById('screen');if(s.scrollWidth>s.clientWidth+1)bad.push(h+' '+t)})});Date.prototype.getHours=g;return bad});
  eq(r,[],'не помещается')});

await sc(b,'#догнать24 Опт «как догнать»: долг и отгрузки по срокам, дни Пн–Вс вместе с днём отгрузки; собрали всё — подсказки нет',async p=>{
  const r=await ev(p,()=>{const c=WS()[0],K=wsCatch(c),miss=wsPicks(c).filter(x=>!x.ok).reduce((a,x)=>a+x.need-x.ready,0),X={late:K.late,sum:Math.abs(K.R[K.R.length-1].sum-miss)<3,n:K.R.slice(0,2).map(x=>x.n),day:K.R.slice(0,2).map(x=>x.day),top:K.top.day===Math.max(...K.R.map(x=>x.day))};
    c.weeks.forEach(o=>c.lines.forEach(l=>{const v=o.plan[l.id]-wsDoneW(c,o,l);if(v>0)c.log.push({d:TODAY,wk:o.wk,line:l.id,kg:v,id:'t'})}));X.end=wsPicks(c).every(x=>x.ok)&&wsCatch(c).top===null&&wsCatch(c).late===0;return X});
  eq(r,{late:4800,sum:true,n:[3,5],day:[3600,3360],top:true,end:true},'расчёт')});

await sc(b,'#заявка24 Заявка поставщику: текст из «Пора заказать», количество и галочка меняют текст; склад и коробки не меняются',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.look='new';ST.tab='store';ST.smode='stock';render();const st=()=>JSON.stringify([ST.green,ST.boxes]),s0=st(),X={};[...document.querySelectorAll('#screen button')].find(x=>x.textContent==='Заявка поставщику').click();
    const sh=document.querySelector('.sheet'),T=()=>sh.querySelector('textarea').value.replace(/\s/g,' '),i=sh.querySelector('.supr input[type=number]'),n=sh.querySelector('.supr b').textContent;X.has=T().includes(n);X.r100=[...sh.querySelectorAll('.supr input[type=number]')].every(x=>+x.value%100===0);i.value='1200';i.dispatchEvent(new Event('input'));X.q=T().includes(n+': 1 200 кг');const c=sh.querySelector('.supr input[type=checkbox]');c.click();X.off=!T().includes(n);
    sh.querySelectorAll('.seg2 button')[1].click();X.box=/Коробка .* шт/.test(T())&&!T().includes(n);X.same=st()===s0;return X});
  eq(r,{has:true,r100:true,q:true,off:true,box:true,same:true},'заявка')});

await sc(b,'#заказ24 Заказ поставщику: склад растёт один раз, на приходе; прогноз и план видят, что едет; частичный приход ждёт остаток; отмена и чужая роль',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.look='new';render();const X={},B=()=>[BX().kinds.small.left,BX().kinds.large.left],shut=()=>document.querySelectorAll('.ov').forEach(x=>x.remove()),go=()=>[...document.querySelectorAll('.sheet .acts button')].pop().click(),set=(i,v)=>{const e=document.querySelectorAll('.buyr input[type=number]')[i];e.value=String(v);e.dispatchEvent(new Event('input'))};
    const b0=B();buySheet('box');set(0,2000);set(1,9000);go();X.same=JSON.stringify(B())===JSON.stringify(b0);X.fore=boxPlan('large').D.reduce((a,x)=>a+x.come,0);buyView(buyOpen('box')[0]);document.querySelectorAll('.sheet input[type=number]')[1].value='8900';go();const b1=B();X.come=[b1[0]-b0[0],b1[1]-b0[1]];X.closed=buyOpen('box').length;
    const n=greenToBuy()[0].g.name,g=()=>ST.green.find(x=>!x.owner&&x.name===n).kg,g0=g();buySheet('green',n);set(0,1000);go();X.gsame=g()===g0;X.plan=greenComing(null,n,addDays(TODAY,40));buyGot(n,600);X.part=[buyOpen('green').length,greenComing(null,n,addDays(TODAY,40))];buyGot(n,400);X.gdone=[buyOpen('green').length,ST.greenIn.filter(x=>x.buy).length];
    buySheet('green',n);set(0,500);go();buyView(buyOpen()[0]);document.querySelector('.sheet .acts button').click();X.cancel=[buyOpen().length,ST.greenIn.filter(x=>x.buy).length];shut();ST.role='packer';render();buySheet('box');X.alien=document.querySelectorAll('.ov').length;return X});
  eq(r,{same:true,fore:9000,come:[2000,8900],closed:0,gsame:true,plan:1000,part:[1,400],gdone:[0,0],cancel:[0,0],alien:0},'путь заказа')});

await sc(b,'#факт24 «Итог недели»: факт и план вместе равны графику, факт равен журналу; остаток, который не дожарим, из плана уходит',async p=>{
  const r=await ev(p,()=>{ST.role='boss';render();const X=[];for(const w of [-1,0,1]){ST.rweek=w;const W=weekStart(),D=Object.values(weekFP(W).day),C=weekCells(W);X.push(Math.abs(D.reduce((a,x)=>a+x.f+x.p,0)-C.reduce((a,k)=>a+cellKg(k),0))<1&&Math.abs(D.reduce((a,x)=>a+x.f,0)-C.reduce((a,k)=>a+(ST.plan[k].fact?ST.plan[k].fact.outKg:0),0))<.1)}ST.rweek=0;
    const k=Object.keys(ST.plan).find(k=>{const c=ST.plan[k];return kparts(k).d===TODAY&&c.fact&&posDone(c)<c.batches&&c.batchKg===100});ST.plan[k].fact.off=true;const y=cellFP(k)[0];X.push(y.p===0&&y.pg===0&&y.f===ST.plan[k].fact.outKg);return X});
  eq(r,[true,true,true,true],'сверка')});

await sc(b,'#люди24 «Люди как на прошлой неделе»: только пустые смены; ночь и день подряд одному человеку не ставим; занятую смену не трогаем; прошедшие дни не меняются',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.look='new';ST.tab='rplan';ST.rweek=1;const W=addDays(mondayOf(TODAY),7),R=roasters(),X={},k=(d,s)=>ckey('Беска',addDays(W,d),s);ST.crew[k(0,'day')]={roaster:R[1].id,asst:'Свой'};
    render();const P=crewPrev(W);X.night=!P.put.some(x=>x.d===W&&x.sh==='night'&&x.roaster===R[1].id);crewPrevSheet(W);[...document.querySelectorAll('.sheet button')].pop().click();X.keep=ST.crew[k(0,'day')].asst==='Свой';X.put=P.put.length>0&&P.put.every(x=>shCrew('Беска',x.d,x.sh).roaster===x.roaster);
    X.row=[0,1,2,3,4,5].every(i=>{const g=(d,s)=>shCrew('Беска',addDays(W,d),s);return ['roaster','asst'].every(f=>!g(i,'day')[f]||(g(i,'day')[f]!==g(i,'night')[f]&&g(i,'day')[f]!==g(i-1,'night')[f]))});X.again=crewPrev(W).put.length;
    X.past=crewPrev(mondayOf(TODAY)).put.every(x=>x.d>=TODAY);return X});
  eq({...r,again:0},{night:true,keep:true,put:true,row:true,again:0,past:true},'люди');ok(r.again===0,'после постановки остались пустые: '+r.again)});

await sc(b,'#едет29 «Едет от поставщика»: заказ зерна двумя сортами подписан зерном, а не «Коробки»',async p=>{
  const r=await ev(p,()=>{ST.role='boss';ST.look='new';ST.device='desk';ST.tab='store';ST.smode='stock';render();const n=ST.green.filter(g=>!g.owner).slice(0,2).map(g=>g.name),t=(kind,L)=>{ST.buys=[{id:'b1',kind,sup:'x',way:'copy',to:'',eta:addDays(TODAY,3),d:TODAY,lines:L.map(k=>({k,n:k,v:100})),text:''}];render();return [...document.querySelectorAll('.ords .ord')].pop().querySelector('span').textContent};return [t('green',n),t('box',['small','large']),t('green',[n[0]])===n[0]]});
  eq(r,['Зерно, 2 сорта','Коробки',true],'подпись')},1400);

await sc(b,'#приход29 Приёмку, закрывшую заказ поставщику, исправили или отменили — заказ снова едет ровно на недостающее; отменённый заказ не воскресает',async p=>{
  const r=await ev(p,()=>{const X={},n=ST.green.find(g=>!g.owner).name,other=ST.green.filter(g=>!g.owner)[1].name,B=t=>{const s=[...document.querySelectorAll('.sheet,#screen')].pop();const b=[...s.querySelectorAll('button')].find(x=>x.textContent.trim()===t);if(!b)throw new Error('нет кнопки '+t);b.click()};
    const ride=()=>r2(buyOpen('green').reduce((a,o)=>a+o.lines.reduce((q,l)=>q+(l.k===n?l.v:0),0),0)),gin=()=>greenComing(null,n,addDays(TODAY,60)),both=()=>[ride(),gin(),buyOpen().length];
    const order=L=>{ST.role='boss';render();buySheet('green',L.map(x=>x[0]));document.querySelectorAll('.buyr input[type=number]').forEach((e,i)=>{e.value=String(L[i][1]);e.dispatchEvent(new Event('input'))});B('Заказать')};
    const recv=f=>{ST.role='keeper';ST.tab='recv';render();receiveSheet();const s=document.querySelector('.sheet'),q=s.querySelectorAll('select');q[1].value=(buyOpen('green')[0]||{}).sup||'Бразил Кофе';q[1].onchange();const i=s.querySelectorAll('.rrow:not(.mut) input');i[0].value=n;i[1].value=f;i[2].value=f;B('Принять')};
    const fix=(f,nm)=>{fixRecvSheet(ST.recv[ST.recv.length-1]);const s=document.querySelector('.sheet'),i=s.querySelectorAll('.rrow:not(.mut) input');i[0].value=f;i[1].value=f;if(nm)s.querySelector('.rrow:not(.mut) select').value=nm;B('Ошиблись в числе');B('Сохранить')};
    ST.buys=[];ST.greenIn=[];order([[n,1000]]);recv(1000);X.got=both();fix(0);X.void=both();
    recv(100);X.typo=both();fix(1000);X.typoFix=both();fix(600);X.less=both();fix(600,other);X.sort=both();buyOpen()[0]&&(buyView(buyOpen()[0]),B('Отменить заказ'));X.cancel=both();fix(0);X.dead=both();
    ST.buys=[];ST.greenIn=[];order([[n,1000],[other,500]]);recv(1000);X.two=[...both(),buyOpen()[0].lines.length];fix(0);X.two0=[...both(),buyOpen()[0].lines.length];ST.buys=[];ST.greenIn=[];recv(100);order([[n,1000]]);fix(300);X.later=both();return X});
  eq(r,{got:[0,0,0],void:[1000,1000,1],typo:[900,900,1],typoFix:[0,0,0],less:[400,400,1],sort:[1000,1000,1],cancel:[0,0,0],dead:[0,0,0],two:[0,0,1,1],two0:[1000,1000,1,2],later:[1000,1000,1]},'что едет')});

await sc(b,'#вдвоём29 Двое открыли один заказ поставщику: второе «Приехало» не удваивает коробки, «Отменить» не отменяет уже приехавшее; сорт, который едет, из списков не убрать',async p=>{
  const r=await ev(p,()=>{const X={},n=ST.green.find(g=>!g.owner).name,S=()=>[...document.querySelectorAll('.sheet')],B=(s,t)=>[...s.querySelectorAll('button')].find(x=>x.textContent.trim()===t).click();ST.role='boss';render();
    const mk=(kind,k,v)=>{const o={id:'b'+k,kind,sup:'x',way:'copy',to:'',eta:addDays(TODAY,3),d:TODAY,lines:[{k,n:k,v}],text:''};ST.buys=[o];return o};
    const b0=BX().kinds.small.left,o=mk('box','small',500);buyView(o);buyView(o);const [a,c]=S();B(a,'Приехало');X.one=BX().kinds.small.left-b0;B(c,'Приехало');X.two=BX().kinds.small.left-b0;
    document.querySelectorAll('.ov').forEach(x=>x.remove());const q=mk('box','small',500);buyView(q);buyView(q);const [d,e]=S();B(d,'Приехало');B(e,'Отменить заказ');X.done=q.done;
    ST.raw.push({name:'Руанда',unit:'кг'});ST.green.push({name:'Руанда',kg:0,owner:null});X.free=sortUse('Руанда').length;mk('green','Руанда',300);X.ride=sortUse('Руанда');return X});
  eq(r,{one:500,two:500,done:'приехал',free:0,ride:['едет от поставщика']},'двое')});

await sc(b,'#вписал29 «Записать за сегодня» (опт): вписали килограммы, потом нажали «Конвейер» или помощника — числа на месте, запись — ровно они',async p=>{
  const r=await ev(p,()=>{ST.role='packer';ST.tab='orders';render();const X={},c=WS()[0],n0=c.log.length,S=()=>[...document.querySelectorAll('.sheet')].pop(),K=()=>[...S().querySelectorAll('.wsrk')].map(x=>[...x.querySelectorAll('input')].map(i=>i.value)),put=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'))};
    wsRecordSheet(c);const I=()=>[...S().querySelectorAll('.wsrk')].map(x=>x.querySelectorAll('input'));put(I()[0][1],'30');const was=K();S().querySelectorAll('.wsvia button:not(.on)')[0].click();X.via=JSON.stringify(K())===JSON.stringify(was);
    [...S().querySelectorAll('.crch .chip')].find(x=>x.getAttribute('aria-pressed')==='false').click();X.help=JSON.stringify(K())===JSON.stringify(was);X.pal=was[0][0]!=='';X.viaKept=S().querySelectorAll('.wsvia')[0].querySelector('.on').textContent;
    [...S().querySelectorAll('.acts button')].pop().click();const e=c.log[c.log.length-1];X.rec=[c.log.length-n0,e.kg,WSVIA[e.via]===X.viaKept];delete X.viaKept;document.querySelectorAll('.ov').forEach(x=>x.remove());
    shiftSheet('packer');const G=()=>[...S().querySelectorAll('details input[type=number]')];G()[0].value='4';[...S().querySelectorAll('.crch .chip')].find(x=>x.getAttribute('aria-pressed')==='false').click();return new Promise(q=>setTimeout(()=>{X.eve=G()[0].value;q(X)},60))});
  eq(r,{via:true,help:true,pal:true,rec:[1,30,true],eve:'4'},'запись')});

await sc(b,'#правка29 «Изменить заказ» и «Сырьё»: стёрли количество — позиция не пропадает молча, лишние нули не принимаются (больше 100 000, как на платформе)',async p=>{
  const r=await ev(p,()=>{ST.role='boss';render();const X={},o=ST.orders.find(x=>x.stage==='pack'&&!x.lines0&&x.lines.length>1),S=()=>[...document.querySelectorAll('.sheet')].pop(),n0=o.lines.length,q0=o.lines[0][1],save=()=>[...S().querySelectorAll('.acts button')].pop().click(),shut=()=>{document.querySelectorAll('.ov').forEach(x=>x.remove());ST.locks={}},put=(e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))};
    const go=v=>{editSheet(o);put(S().querySelector('.erow input[type=number]'),v);save();const open=!!S();shut();return [open,o.lines.length===n0&&o.lines[0][1]===q0]};X.empty=go('');X.big=go('1000000000');
    editSheet(o);put(S().querySelector('.erow input[type=number]'),String(q0+1));save();X.ok=[!S(),o.lines[0][1]===q0+1];shut();needSheet(o);put(S().querySelector('.erow input[type=number]'),'1000000000');save();X.need=[!!S(),o.need||null];return X});
  eq(r,{empty:[true,true],big:[true,true],ok:[true,true],need:[true,null]},'правка')});

await sc(b,'#ждали29 Решения владельца 29.12: зерно закрывает заказ только того же поставщика; приход коробок спрашивает «это заказ у …?» — «да» закрывает, «нет» оставляет',async p=>{
  const r=await ev(p,()=>{const X={},n=ST.green.find(g=>!g.owner).name,S=()=>[...document.querySelectorAll('.sheet')].pop(),B=t=>{const b=[...S().querySelectorAll('button')].find(x=>t.test(x.textContent));if(!b)throw new Error('нет кнопки '+t+' в '+S().innerText.slice(0,80));b.click()},shut=()=>document.querySelectorAll('.ov').forEach(x=>x.remove());
    const mk=(kind,sup,L)=>{const o={id:'b'+sup+kind,kind,sup,way:'copy',to:'',eta:addDays(TODAY,3),d:TODAY,lines:L.map(([k,v])=>({k,n:k,v})),text:''};BUYS().push(o);if(kind==='green')L.forEach(([k,v])=>GIN().push({id:o.id,buy:o.id,d:o.eta,name:k,owner:null,kg:v}));return o};
    ST.buys=[];ST.greenIn=[];ST.role='keeper';render();const o=mk('green','Бразил Кофе',[[n,1000]]);
    const recv=who=>{receiveSheet();const q=S().querySelectorAll('select');q[1].value=who;q[1].onchange();const i=S().querySelectorAll('.rrow:not(.mut) input');i[0].value=n;i[1].value=1000;i[2].value=1000;[...S().querySelectorAll('.acts button')].pop().click()};
    recv('Центр Зерна');X.other=[!!o.done,o.lines[0]&&o.lines[0].v];recv('Бразил Кофе');X.same=o.done;
    const L=()=>BX().kinds.large.left,put=v=>{boxInSheet();S().querySelector('select').value='large';S().querySelector('input').value=v;[...S().querySelectorAll('.acts button')].pop().click()};
    let l0=L();put(300);X.plain=[L()-l0,!!S()];const x=mk('box','Гофротара',[['small',200],['large',500]]);l0=L();put(500);X.asked=[L()-l0,/Гофротара/.test(S().textContent)];B(/^Нет/);X.no=[L()-l0,x.lines.length];
    l0=L();put(480);B(/^Да/);X.yes=[L()-l0,x.lines.map(l=>l.k),!!x.done,/заказывали 500/.test(BX().log[0].t.replace(/\s/g,' '))];shut();return X});
  eq(r,{other:[false,1000],same:'приехал',plain:[300,false],asked:[0,true],no:[500,2],yes:[480,['small'],false,true]},'что ждали')});

await sc(b,'#финансы02 «Финансы» у директора: «Люди» и начисления в движениях равны «Начислено за период» из «Зарплаты»; без цены рублей не показываем; у других ролей раздела нет; каждая статья объясняет, откуда число',async p=>{
  const r=await ev(p,()=>{const X={};ST.role='boss';ST.tab='fin';X.sum=[];for(const P of PAYPER()){ST.finPer=P[0];render();const a=P[2],b=P[3]>TODAY?TODAY:P[3],pay=Math.round(payRows(a,b).reduce((s,x)=>s+x.total,0)),mv=Math.round(finMoves(P[2],P[3]).filter(m=>m.k==='earn').reduce((s,m)=>s+m.rub,0)),sc=+document.querySelectorAll('.fin-st')[2].querySelector('b').textContent.replace(/\D/g,'');X.sum.push(Math.abs(pay-mv)<=1&&Math.abs(pay-sc)<=2)}
    ST.finPer='prev';X.rub=[...document.querySelectorAll('.fin-st')].filter((e,i)=>i!==2&&/₽/.test(e.textContent)).length;X.art=0;FING.forEach(([g])=>{ST.finG=g;render();const n=document.querySelectorAll('.fin-a').length;for(let i=0;i<n;i++){const e=document.querySelectorAll('.fin-a')[i],t=e.querySelector('b').textContent;e.click();const s=document.querySelector('.sheet');if(s.querySelector('h2').textContent===t&&/Откуда возьмём/.test(s.textContent))X.art++;document.querySelectorAll('.ov').forEach(x=>x.remove())}});document.querySelectorAll('.fin-b').forEach(e=>{const t=e.querySelector('span').textContent;e.click();const s=document.querySelector('.sheet');if(s.querySelector('h2').textContent===t&&/Откуда возьмём/.test(s.textContent))X.art++;document.querySelectorAll('.ov').forEach(x=>x.remove())});X.debt=document.querySelectorAll('.fin-b')[2].querySelector('b').textContent.replace(/\D/g,'')===String(Math.round(payBal().reduce((s,q)=>s+q.debt,0)));X.all=X.art===FINA.length;
    X.kinds=['earn','paid','out','come'].map(k=>{ST.finPer='pm';ST.finK=k;render();return document.querySelectorAll('.fin-m').length>0});const o=ST.orders.find(x=>ST.moves.some(m=>m.oid===x.id));X.other=ROLES.filter(q=>q[0]!=='boss'&&tabsFor(q[0]).some(t=>t[0]==='fin')).length;delete X.art;return X});
  eq(r,{sum:[true,true,true,true],rub:0,debt:true,all:true,kinds:[true,true,true,true],other:0},'финансы')},1400);

await sc(b,'#ход23 «Ход зерна» в заказе: нужно, списания и возвраты с именем, итог сходится у всех заказов; вместо 100 списали 140 — ошибка в самом заказе; исполнитель не видит',async p=>{
  const r=await ev(p,()=>{const X={},bad=o=>{const {S}=grainLedger(o);return Object.keys(S).filter(n=>Math.abs(S[n].out-((o.used||{})[n]||0))>0.05)};X.all=ST.orders.filter(o=>bad(o).length).map(o=>o.doc);
    const o=ST.orders.find(x=>x.doc.endsWith('3355')),T=()=>document.getElementById('screen').innerText,see=role=>{ST.role=role;ST.detail=o.id;render();const d=document.querySelector('.gway');return d?{open:d.open,t:d.textContent}:null};
    ST.role='packer';o.taker='packer';o.lines.forEach((l,i)=>{const q=pk(o,i);q.ok=true;q.qty=l[1]});markDone(o,{pcs:'1'});doRollback(o,'pack',false);o.taker='packer';o.lines.forEach((l,i)=>{const q=pk(o,i);q.ok=true;q.qty=l[1]});markDone(o,{pcs:'1'});
    const a=see('boss');X.a=[a.open,/вернули/.test(a.t),/Ошибка/.test(a.t),bad(o).length,/✓/.test(a.t)];const n=Object.keys(o.used)[0];ST.role='packer';takeRoasted(o,{[n]:40},'На фасовку (часть)');const nm=sname(who()),e=see('boss');X.b=[e.open,/Ошибка: списано больше/.test(e.t),/лишние 40\sкг/.test(e.t),e.t.includes(nm)];X.m=!!see('manager');X.p=see('packer');return X});
  eq(r,{all:[],a:[false,true,false,0,true],b:[true,true,true,true],m:true,p:null},'ход зерна')});

await sc(b,'#дважды23 Собрали частью и остаток, вернули «доработать», пересобрали: зерно и оплата — ровно за один заказ',async p=>{
  for(const closed of [0,1]){await p.reload();await p.waitForTimeout(250);const r=await ev(p,closed=>{const sum=x=>Object.values(x||{}).reduce((a,v)=>a+v,0),o=ST.orders.find(x=>x.doc.endsWith('3355')),sh=()=>[...document.querySelectorAll('.sheet')].pop(),btn=t=>[...sh().querySelectorAll('button')].find(x=>t.test(x.textContent));
      const g0=sum(ST.roasted),e=()=>EARN().filter(x=>x.kind==='pack').reduce((a,x)=>a+x.qty,0),e0=e(),kg=planKg(o),shift=()=>{ST.role='packer';shiftSheet('packer');const h=btn(/Был один/);if(h)h.click();btn(/Подтверждаю/).click()};
      const all=()=>{ST.role='packer';o.taker='packer';o.lines.forEach((l,i)=>{const q=pk(o,i);q.ok=true;q.qty=l[1]});markDone(o,{pcs:'1'})},part=()=>{ST.role='packer';o.taker='packer';partialSheet(o,[{i:0,qty:Math.max(1,Math.floor(o.lines[0][1]/2))}]);btn(/Сохранить часть/).click()};
      part();if(closed)shift();all();doRollback(o,'pack',true);part();all();shift();return [Math.round((g0-sum(ST.roasted)-kg)*100)/100,Math.round((e()-e0-kg)*100)/100,o.stage]},closed);
    eq(r,[0,0,'ship'],closed?'смена между':'одна смена')}});

await sc(b,'#заказ24 Уже заказанное второй раз не просим: план обжарки показывает, что зелёное едет; у коробок «не хватает» — за вычетом едущих',async p=>{
  const r=await ev(p,()=>{ST.role='boss';render();const X={};ST.green.filter(x=>!x.owner).forEach(x=>x.kg=50);const T=()=>{document.querySelectorAll('.ov').forEach(x=>x.remove());autoPlanSheet();return document.querySelector('.sheet').textContent.replace(/\s/g,' ')};
    const buy=(kind,k,v)=>BUYS().push({id:'t'+k+v,kind,sup:kind==='box'?Object.keys(SUP()).find(n=>SUP()[n].box):'Центр Зерна',way:'copy',to:'',eta:addDays(TODAY,1),d:TODAY,lines:[{k,n:k,v}],all:[{k,n:k,v}],text:'т'});
    const [n,v]=autoRoastPlan().buy[0];X.before=T().includes('заказать у поставщика'+n+' ≈ '+v+' кг');buy('green',n,v-10);X.part=T().includes('заказать у поставщика'+n+' ≈ 10 кг')&&/едет, ждём/.test(T());buy('green',n,20);X.all=!/заказать у поставщика/.test(T())&&/едет, ждём/.test(T());
    document.querySelectorAll('.ov').forEach(x=>x.remove());const b=BX().kinds.large;b.left=0;const need=boxNeedOpen().large;b.left=need+3000;const kd=BX().kinds.small;kd.left=9000;b.left=100;BX().warnDays=-1;buy('box','large',need-100-40);
    ST.tab='store';render();X.box=([...document.querySelectorAll('.ord')].map(e=>e.textContent).find(t=>/большая.*заказанного/.test(t))||'').match(/−(\d+)/)?.[1];return X});
  eq(r,{before:true,part:true,all:true,box:'40'},'заявка и план')});

console.log(R.map(([n,o,m])=>(o?'✅ ':'❌ ')+n+(o?'':'\n     '+m)).join('\n'));
console.log('\nИтого: '+R.filter(r=>r[1]).length+' из '+R.length);await b.close();process.exit(R.every(r=>r[1])?0:1)})();
