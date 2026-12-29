// Проверка Б 22.12: «случайный цех» — в одном сеансе работают все роли по очереди, дни сменяются. «Нажать всё» гоняет одну роль за сеанс,
// поэтому цепочки «собрал → уехал → откат → недовоз → следующий день» оно не видит. После каждого нажатия — общие правила из «нажать_всё»
// плюс сверка денег, коробок и зерна по каждому заказу.
// Запуск: NODE_PATH=<node_modules с playwright> node случайный_цех.js [шагов] [зёрна через запятую]   (HIST=n — сколько последних нажатий показать)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const FILE=process.env.PROTO?process.env.PROTO.replace('file://',''):path.resolve(__dirname,'..','prototype.html');
const STEPS=+process.argv[2]||600,SEEDS=(process.argv[3]||'1,2,3').split(',').map(Number),ROLES=['manager','labeler','packer','packer','packer','loader','roaster','boss','keeper'];
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// правила «нажать всё» — те же, не копия
const src=fs.readFileSync(path.join(__dirname,'нажать_всё.js'),'utf8'),grab=(a,b)=>{const i=src.indexOf('const '+a+'='),j=src.indexOf(b,i);if(i<0||j<0)throw new Error('нажать_всё.js изменился: нет '+a);return src.slice(i+('const '+a+'=').length,j).trim().replace(/;$/,'')};
const LSNAP=grab('LSNAP','\n// аудит 19.12: журнал'),CHECK=grab('CHECK','\n(async()');
const MORE=()=>{const bad=[],eq=(a,b)=>Math.abs((a||0)-(b||0))<0.06,sum=o=>Object.values(o||{}).reduce((a,v)=>a+(+v||0),0);
  for(const o of ST.orders){const seed=!o.packLast;
    {const {S}=grainLedger(o);for(const n of Object.keys(S))if(!eq(S[n].out,(o.used||{})[n]))bad.push(o.doc+': ход зерна не сходится, '+n+': по записям '+S[n].out+', за заказом '+((o.used||{})[n]||0));if(!(o.stage==='pack'&&o.ch1c&&o.redo))for(const [n,v] of overUsed(o))bad.push(o.doc+': лишнее списание '+n+' '+v)}
    if(!seed&&!o.edFix&&o.used&&['ship','done'].includes(o.stage)){const n=needFull(o,true);for(const k of new Set([...Object.keys(n),...Object.keys(o.used)]))if(!eq(n[k],o.used[k]))bad.push(o.doc+': списано '+k+' '+(o.used[k]||0)+' кг, а сырьё заказа '+(n[k]||0))}
    if(o.stage==='pack'&&o.lines0&&sum(o.used)>sum(needFull(o))+0.06&&!o.need)bad.push(o.doc+': частями списано больше, чем нужно всему заказу');
    if(o.stage==='pack'&&!o.lines0&&!o.back&&!(o.hist||[]).filter(e=>e[1]==='pack')[1]&&sum(o.used)>0.05)bad.push(o.doc+': не собран, а зерно за ним числится: '+JSON.stringify(o.used));
    // коробки: списано по истории = числится за заказом
    const t='№ '+o.doc.slice(-4),same=ST.orders.filter(x=>x.doc.slice(-4)===o.doc.slice(-4)).length>1,log=-BX().log.filter(x=>new RegExp('^(Сборка|Откат).* '+t+'( |$)').test(x.t)).reduce((a,x)=>a+x.v,0),c=o.boxCalc?o.boxCalc.small+o.boxCalc.large:0;if(!same&&log!==c)bad.push(o.doc+': коробок по истории '+log+', за заказом '+c);
    if(o.stage==='done'&&(o.hold||o.problem))bad.push(o.doc+': уехал, а висит проблема');
  }
  // 29.12: заказ поставщику и «ожидаемая поставка» в плане обжарки — одно и то же число; коробок на складе столько, сколько по истории
  {const by={};buyOpen('green').forEach(o=>o.lines.forEach(l=>{by[o.id+l.k]=(by[o.id+l.k]||0)+l.v}));const gin={};GIN().filter(x=>x.buy).forEach(x=>{gin[x.buy+x.name]=(gin[x.buy+x.name]||0)+x.kg});for(const k of new Set([...Object.keys(by),...Object.keys(gin)]))if(!eq(by[k],gin[k]))bad.push('едет от поставщика: в заказе '+(by[k]||0)+' кг, в плане '+(gin[k]||0));
   const B=BX(),s=k=>B.log.filter(x=>x.kind===k).reduce((a,x)=>a+x.v,0);if(!window.__bx)window.__bx={small:B.kinds.small.left-s('small'),large:B.kinds.large.left-s('large')};['small','large'].forEach(k=>{if(!eq(B.kinds[k].left-s(k),window.__bx[k]))bad.push('коробки «'+k+'»: на складе '+B.kinds[k].left+', по истории '+(window.__bx[k]+s(k)))})}
  // деньги: за один заказ — не больше, чем он весит (с учётом того, что вес правили вручную — такие пропускаем)
  const by={};ST.shifts.filter(x=>x.role==='packer').forEach(x=>x.keys.forEach((k,i)=>{const r=x.rows[i];if(/^[op]:/.test(k)&&r){const id=k.split(':')[1];by[id]=(by[id]||0)+r[3]}}));
  for(const [id,kg] of Object.entries(by)){const o=ST.orders.find(x=>x.id===id);if(!o||o.edited||o.ch1c||AUD().some(e=>e.act==='order.back'&&/снято/.test(e.text)&&e.ref.includes(o.id))||window.__kgHand.has(id))continue;if(kg>(planKg({lines:o.lines0||o.lines})||1e9)+0.06)bad.push(o.doc+': в сменах оплачено '+kg+' кг, а заказ весит '+planKg({lines:o.lines0||o.lines}))}
  const mk={};ST.shifts.forEach(x=>x.keys.filter(k=>/^m:/.test(k)).forEach(k=>{mk[k]=(mk[k]||0)+1}));for(const [k,n] of Object.entries(mk))if(n>1)bad.push('смешивание '+k+' в сменах '+n+' раза');
  // обжарщик: начислено за обжарку = в факте
  for(const pos of new Set(EARN().filter(e=>e.pos).map(e=>e.pos))){const f=(ST.plan[pos]||{}).fact,q=r2(EARN().filter(e=>e.pos===pos).reduce((a,e)=>a+e.qty,0));if(f&&!f.cropster&&q>f.outKg+0.06||!f)bad.push('обжарка '+pos+': начислено за '+q+' кг, в факте '+(f?f.outKg:'пусто'))}
  ST.orders.forEach(o=>Object.values(o.pk||{}).forEach(P=>Object.values(P).forEach(p=>{if(p&&p.kg!=null)window.__kgHand.add(o.id)})));
  return bad};
(async()=>{const b=await chromium.launch();let total=0,fails=[];
for(const seed of SEEDS){const ctx=await b.newContext({viewport:seed%2?{width:420,height:900}:{width:1400,height:900}}),p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept('x'));
  const html=fs.readFileSync(FILE,'utf8').replace(/const TODAY = "/,'let TODAY = "');
  await p.route('**/*',r=>r.request().url()==='http://ceh.local/'?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort());await p.goto('http://ceh.local/');await p.waitForTimeout(300);
  await p.evaluate(()=>{window.__kgHand=new Set()});await p.evaluate(`window.__L=${LSNAP};window.__C=${CHECK};window.__M=${MORE.toString()};__L()`);
  const R=rng(seed*7919),hist=[];let role='';
  for(let s=0;s<STEPS;s++){
    if(s%25===0){role=ROLES[Math.floor(R()*ROLES.length)];const day=s&&s%150===0;await p.evaluate(([role,day])=>{document.querySelectorAll('.ov').forEach(x=>x.remove());if(day){window.__days=(window.__days||0)+1;TODAY=addDays(TODAY,1);ST.day=TODAY;ST.crews={}}audTick();ST._audL=null;ST.toast=null;ST.role=role;ST.detail=null;ST.open=null;const T=tabsFor(role).map(x=>Array.isArray(x)?x[0]:x);ST.tab=T[0];render();
      if(role==='packer'||role==='labeler')ST.orders.filter(o=>o.stage===(role==='packer'?'pack':'label')&&!o.taker&&!o.hold&&!lockedFor(o,o.stage)).slice(0,2).forEach(o=>{o.taker=role});ST.tab=['packer','labeler'].includes(role)?'orders':ST.tab;render()},[role,day]);hist.push((day?'— новый день — ':'')+'роль '+role)}
    const r=[R(),R(),R()];const info=await p.evaluate(r=>{const vis=e=>{const q=e.getBoundingClientRect(),c=getComputedStyle(e);return q.width>0&&q.height>0&&c.visibility!=='hidden'&&!e.disabled&&!e.closest('#pult')},sh=[...document.querySelectorAll('.sheet')].pop(),sel='button,.opt,summary,select,input:not([type=file]),textarea';
      let els=[...(sh&&r[0]<0.9?sh:document.getElementById('screen')).querySelectorAll(sel)].filter(vis);if(!els.length)return 'пусто';
      const go=els.filter(e=>e.tagName==='BUTTON'&&/Подтверд|Сохран|Передать|Собрать|Расклеить|Отметить все|Записать|Взять|Откатить|Сборки не было|доработать|Завершить смену|Отправить|недовоз|Уехал|Вернуть|Решить|Закрыть смену|отменить|Снять|по ошибке|Нет, отметили|Да, сделана|Не возвращать|не менять|Начислить|Списать|^№/.test(e.textContent)),e=go.length&&r[1]<0.45?go[Math.floor(r[2]*go.length)]:els[Math.floor(r[2]*els.length)];
      const t=e.tagName+':'+(e.textContent||e.placeholder||e.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,50),ch=v=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
      if(e.tagName==='SELECT'){const o=[...e.options];if(o.length)ch(o[Math.floor(r[1]*o.length)].value)}else if(e.type==='number')ch(['0','1','2','5','12','40'][Math.floor(r[1]*6)]);else if(e.type==='date')ch(addDays(TODAY,2));else if(e.tagName==='TEXTAREA'||e.tagName==='INPUT'&&e.type!=='checkbox')ch('тест');else e.click();
      return (sh?'['+(sh.querySelector('h2')||{textContent:''}).textContent.slice(0,40)+'] ':'')+t+(e.type==='number'?' = '+e.value:'')},r);
    hist.push(info);total++;// день прошёл, а обжарку так и не внесли — минус законный, но должен стоять у директора срочно (правило 22.12); человеку с ролью менеджера допуск видеть можно
    const bad=await p.evaluate(()=>{const me=staffById(who());return [...__M(),...__C()].filter(x=>!(/^готовое в минусе без причины/.test(x)&&window.__days&&decisions().some(d=>d.sev===0&&/в минусе/.test(d.t)&&d.t.includes(x.split(': ')[1].split(' = ')[0])))).filter(x=>!(x==='исполнитель видит допуск'&&me&&me.roles.some(r=>['manager','boss'].includes(r))))}).catch(e=>['сбой проверки: '+e.message]);
    if(errs.length||bad.length){if(process.env.TXT)console.log((await p.evaluate(()=>document.getElementById('screen').innerText)).slice(0,+process.env.TXT));fails.push({seed,step:s,errs:[...errs],bad,last:hist.slice(-(+process.env.HIST||14))});break}}
  await ctx.close()}
await b.close();console.log('шагов: '+total+'  сбоев: '+fails.length);fails.forEach(f=>console.log(JSON.stringify(f,null,1)));process.exit(fails.length?1:0)})();
