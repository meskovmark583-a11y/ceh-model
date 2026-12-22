// Крайние случаи: очень длинные названия и заказ на 40 позиций, на узком телефоне. Проверяем, что ничего не вылезает за экран и не обрезается.
const {chromium}=require('playwright');
const URL=process.env.PROTO||'file://'+require('path').resolve(__dirname,'..','prototype.html');
const ROLES=[['Расклейщица','labeler',['list','orders']],['Фасовщик','packer',['list','orders']],['Грузчик','loader',['list','orders']],['Менеджер по продажам','manager',['new','list','prob','staff']],['Директор','boss',['sum','list','orders','prob','staff']]];
(async()=>{const b=await chromium.launch();const bad=[];let checked=0;
for(const width of [360,420]){for(const [label,role,tabs] of ROLES){const p=await b.newPage({viewport:{width,height:800}});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto(URL);await p.waitForTimeout(300);
 await p.evaluate(()=>{const long='ООО «Научно-производственное объединение кофейных и чайных изделий имени Очень Длинного Названия» (э) / ек';
  const lines=[];for(let i=0;i<40;i++)lines.push(['Очень длинное название товара номер '+(i+1)+', СТМ, в крафт мешке, 20 кг',i+1,'шт']);
  for(const [id,st] of [['x1','label'],['x2','pack'],['x3','ship'],['x4','new']]){ST.orders.push({id,doc:'НФНЛ-999'+id,customer:long,base:'Луна',ship:TODAY,cz:true,admit:'go',lines:JSON.parse(JSON.stringify(lines)),reqs:['Очень длинное требование клиента, которое занимает несколько строк и не должно вылезать за границы карточки на узком экране телефона'],stage:st,f:{label:{packs:'999'},pack:{boxes:'99',pcs:'999'}},hold:false,done:null,moved:0,hist:[],created:TODAY,taker:null,from1c:true,deliv:'ТК СДЭК',addr:'Московская область, городской округ Красногорск, посёлок Очень Длинного Названия, улица Очень Длинная, дом 123, корпус 4, строение 5'})}
  ST.orders.filter(o=>o.id.startsWith('x')).forEach(o=>{});});
 await p.getByRole('button',{name:label,exact:true}).first().click();
 for(const tab of tabs){await p.evaluate(([r,t])=>{ST.role=r;ST.tab=t;render()},[role,tab]);await p.waitForTimeout(80);
  // берём в работу, чтобы открыть рабочие экраны
  const r=await p.evaluate(()=>{const W=window.innerWidth;const bad=[];if(document.documentElement.scrollWidth>W+1)bad.push('горизонтальная прокрутка страницы '+document.documentElement.scrollWidth+'>'+W);
   document.querySelectorAll('#screen *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width>0&&(r.right>W+1||r.left<-1)&&!e.closest('.chips.one')){const t=(e.textContent||'').trim().slice(0,40);bad.push('за краем экрана: <'+e.tagName.toLowerCase()+'> «'+t+'»')}});return bad.slice(0,4)});
  checked++;if(r.length)bad.push(width+'px, '+role+', вкладка '+tab+': '+r.join('; '))}
 if(errs.length)bad.push(width+'px, '+role+': ошибка страницы '+errs[0]);await p.close()}}

// Окно «Проблема» у заказа на 40 позиций: кнопки «Отмена» и «Отправить» должны быть видны без прокрутки окна
{const b2=await chromium.launch();const p=await b2.newPage({viewport:{width:360,height:700}});await p.goto(URL);await p.waitForTimeout(300);
 await p.evaluate(()=>{const lines=[];for(let i=0;i<40;i++)lines.push(['Товар номер '+(i+1)+', СТМ, в крафт мешке, 20 кг',i+1,'шт']);
  ST.orders.push({id:'x9',doc:'НФНЛ-999x9',customer:'Тест',base:'Луна',ship:TODAY,cz:true,admit:'go',lines,reqs:null,stage:'pack',f:{label:{packs:'1'}},hold:false,done:null,moved:0,hist:[],created:TODAY,taker:'packer',from1c:true,deliv:'ТК СДЭК',addr:'—'});ST.role='packer';ST.tab='orders';render()});
 await p.locator('#screen .ocard',{hasText:'НФНЛ-999x9'}).getByRole('button',{name:'Проблема'}).first().click();
 const r=await p.evaluate(()=>{const bt=[...document.querySelectorAll('.sheet button')].find(x=>/Отправить/.test(x.textContent));const q=bt.getBoundingClientRect();return q.bottom<=innerHeight&&q.top>=0});
 checked++;if(!r)bad.push('окно «Проблема» на 40 позиций: кнопка «Отправить» уходит за экран');await b2.close()}
// Новые окна и карточка сотрудника на узком телефоне: ничего не вылезает за экран
{const b3=await chromium.launch();for(const width of [360,420]){const p=await b3.newPage({viewport:{width,height:800}});await p.goto(URL);await p.waitForTimeout(300);
 const ck=async name=>{const r=await p.evaluate(()=>{const W=innerWidth,bad=[];if(document.documentElement.scrollWidth>W+1)bad.push('горизонтальная прокрутка');document.querySelectorAll('#screen *').forEach(e=>{const q=e.getBoundingClientRect();if(q.width>0&&(q.right>W+1||q.left<-1))bad.push('за краем: <'+e.tagName.toLowerCase()+'> '+(e.textContent||'').trim().slice(0,30))});return bad.slice(0,3)});checked++;if(r.length)bad.push(width+'px, '+name+': '+r.join('; '))};
 await p.evaluate(()=>{ST.role='packer';ST.tab='list';ST.device='phone';render();crewSheet('packer')});await ck('окно «Состав смены»');await p.evaluate(()=>document.querySelector('.ov').remove());
 await p.evaluate(()=>{ST.role='manager';ST.tab='staff';render();addStaffSheet()});await ck('окно «Новый сотрудник»');await p.evaluate(()=>document.querySelector('.ov').remove());
 await p.evaluate(()=>{ST.empl='s3';render();inviteSheet(staffById('s3'))});await ck('окно приглашения');await p.evaluate(()=>{document.querySelector('.ov').remove();render()});await ck('карточка сотрудника');
 await p.evaluate(()=>{pinSheet()});await ck('окно входа по ПИН');await p.close()}await b3.close()}
await b.close();console.log('экранов проверено:',checked,' проблем:',bad.length);bad.forEach(x=>console.log(' -',x))})()
