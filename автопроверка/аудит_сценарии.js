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

console.log(R.map(([n,o,m])=>(o?'✅ ':'❌ ')+n+(o?'':'\n     '+m)).join('\n'));
console.log('\nИтого: '+R.filter(r=>r[1]).length+' из '+R.length);await b.close();process.exit(R.every(r=>r[1])?0:1)})();
