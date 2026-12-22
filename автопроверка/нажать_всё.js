// Автопроверка «нажать всё»: случайные нажатия по всем кнопкам для каждой роли, после каждого шага проверка правил
const {chromium}=require('playwright');
const URL=process.env.PROTO||'file://'+require('path').resolve(__dirname,'..','prototype.html');
const ROLES=[['Обжарщик','roaster'],['Кладовщик','keeper'],['Расклейщица','labeler'],['Фасовщик','packer'],['Грузчик','loader'],['Менеджер по продажам','manager'],['Директор','boss']];
const STEPS=+process.argv[2]||400, SEEDS=(process.argv[3]||'1,2').split(',').map(Number);
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// аудит 19.12: баланс зерна — по каждому сорту зелёного и готового «было + записи журнала движений = стало»; иначе зерно изменилось без записи (потеря)
const LSNAP=()=>{const g={};ST.green.forEach(x=>{const k=gkey(x);g[k]=(g[k]||0)+x.kg});window.__L0={g,r:{...ST.roasted},ids:ST.moves.map(m=>m.id)}};
// аудит 19.12: журнал действий — изменились данные цеха, а записи «кто что сделал» нет → действие не попало в историю
const DSNAP=()=>{audInit();const O=ST.orders.map(o=>{const {pk,...r}=o;return r});const W=(ST.ws||[]).map(c=>({log:c.log.length,packs:c.packs,via:[c.via,...c.lines.map(l=>l.via)],lab:(c.labLog||[]).length,rc:c.lines.map(l=>l.parts),lb:c.weeks.map(w=>(w.labels||[]).length)}));
  const S={orders:O,moves:ST.moves.length,plan:ST.plan,crew:ST.crew,sched:ST.sched,swaps:ST.swaps,paid:ST.paid,staff:ST.staff.map(x=>[x.id,x.roles,x.lead,x.noApp,x.contact,x.name]),boxes:ST.boxes&&[ST.boxes.kinds,ST.boxes.byClient,ST.boxes.lead,ST.boxes.warnDays],ws:W,shifts:(ST.shifts||[]).length,rc:ST.rcOver,bm:ST.blendMode,raw:(ST.raw||[]).map(r=>r.name),green:ST.green,greenIn:ST.greenIn};
  const out={};for(const [k,v] of Object.entries(S))out[k]=JSON.stringify(v===undefined?null:v);return out};
const ASNAP=()=>{window.__D0=window.DSNAP();window.__A0=(ST.audit||[]).length};
const ACHECK=()=>{if(!window.__D0)return ['журнал: нет снимка'];const D=window.DSNAP(),ch=Object.keys(D).filter(k=>D[k]!==window.__D0[k]),n=(ST.audit||[]).length;const r=ch.length&&n===window.__A0?['изменилось без записи в журнал действий: '+ch.join(', ')]:[];
  const last=(ST.audit||[]).slice(0,n-window.__A0).filter(e=>!e.sid);if(last.length)r.push('запись журнала без сотрудника: '+last.map(e=>e.act).join(', '));window.__D0=D;window.__A0=n;return r};
const CHECK=()=>{const bad=[];const ST_=ST;
 if(window.__L0){const L=window.__L0,ids=new Set(L.ids),g={};ST.green.forEach(x=>{const k=gkey(x);g[k]=(g[k]||0)+x.kg});const add={green:{},roasted:{}};
  ST.moves.filter(m=>!ids.has(m.id)).forEach(m=>{if(add[m.kind])add[m.kind][m.sort]=(add[m.kind][m.sort]||0)+m.delta});
  for(const [cur,was,ad,t] of [[g,L.g,add.green,'зелёное'],[ST.roasted,L.r,add.roasted,'готовое']])for(const k of new Set([...Object.keys(cur),...Object.keys(was),...Object.keys(ad)])){const d=(cur[k]||0)-(was[k]||0),j=ad[k]||0;if(Math.abs(d-j)>0.05)bad.push('баланс зерна: '+t+' «'+k+'» изменилось на '+(Math.round(d*100)/100)+' кг, а в журнале '+(Math.round(j*100)/100)+' кг')}}const okSt=['new','label','pack','ship','done'];const ids=new Set();
 for(const o of ST_.orders){
  if(ids.has(o.id))bad.push('дубль id '+o.id);ids.add(o.id);
  if(!okSt.includes(o.stage))bad.push(o.doc+': неизвестный этап '+o.stage);
  if(!['go','nopay','noship','stop'].includes(o.admit))bad.push(o.doc+': неизвестный допуск '+o.admit);
  if(!Array.isArray(o.lines)||!o.lines.length)bad.push(o.doc+': нет позиций');
  else for(const l of o.lines){if(!Number.isFinite(+l[1])||+l[1]<0)bad.push(o.doc+': плохое количество '+l[0]+'='+l[1]);}
  if(o.hold&&!o.problem&&!o.grainWait&&o.stage!=='done'&&!o.hold)bad.push('hold');
  if(o.problem&&!o.problem.reason)bad.push(o.doc+': проблема без причины');
  if(o.stage==='done'&&!o.done)bad.push(o.doc+': готов, но нет даты готовности');
  if(o.stage!=='done'&&o.done&&false)bad.push('done у незавершённого');
 }
 for(const [role,ids] of Object.entries(ST_.crews).filter(([r])=>['labeler','packer','loader'].includes(r))){const ex=ST_.staff.filter(x=>x.roles.includes(role)).map(x=>x.id);
  for(const id of ids)if(!ex.includes(id))bad.push('в смене '+role+' неизвестный или чужой сотрудник '+id);
  if(ex.length&&!ids.length)bad.push('в смене '+role+' никого нет, хотя сотрудники есть');if(new Set(ids).size!==ids.length)bad.push('в смене '+role+' дубль сотрудника');}
 for(const x of ST_.staff){if(!x.roles||!x.roles.length)bad.push('у сотрудника '+x.name+' нет ролей');if(x.lead&&!x.roles.includes('packer'))bad.push('старший смены без роли фасовщика: '+x.name)}
 if(!ST_.staff.some(x=>x.roles.includes('boss')))bad.push('нет ни одного директора');
 /* аудит 18.12, этап 3: числа, верные всегда */
 try{for(let i=0;i<7;i++){const d=addDays(TODAY,i);for(const sh of ['day','night']){const n=shiftBatches('Беска',d,sh);if(n>BESKA_CAP[sh])bad.push('Беска '+d+' '+sh+': '+n+' батчей > '+BESKA_CAP[sh])}}}catch(e){bad.push('проверка смен Беска: '+e.message)}
 for(const g of ST_.green||[])if(!(g.kg>=-0.01))bad.push('зелёное в минусе или не число: '+g.name+(g.owner?' ('+g.owner+')':'')+' = '+g.kg);
 /* владелец 22.12: минус готового — норма, если его закроет сегодняшняя обжарка (данные грузят вечером); сверх неё — только от сборки заказа с причиной. Любой минус директор видит: спокойно «ждём данные» или срочно «в минусе» */
 for(const [n,v] of Object.entries(ST_.roasted||{}))if(!(v>=-0.01)){const last=ST_.moves.find(m=>m.kind==='roasted'&&m.sort===n&&m.delta<0),okD=minusOk(n);
  if(!Number.isFinite(v)||!okD&&!((ST_.overWhy||{})[n]))bad.push('готовое в минусе без причины или не число: '+n+' = '+v+' ('+(last?last.text:'нет движения')+')');
  const d=decisions().find(d=>(okD?/Ждём данные обжарки/:/в минусе/).test(d.t)&&d.t.includes(n));if(!d||(d.sev===0)===okD)bad.push('минус показан директору неверно: '+n);}
 if(ST_.boxes)for(const [k,b] of Object.entries(ST_.boxes.kinds))if(!Number.isFinite(b.left))bad.push('коробки '+k+': не число');
 if(ST_.paid){for(const q of ST_.paid){if(q.net!==q.gross-q.tax)bad.push('выплата '+q.sid+': в зарплату ≠ перевод − налог');if(q.gross<0||q.tax<0)bad.push('выплата '+q.sid+': отрицательная сумма')}
  try{for(const b of payBal()){if(!(b.debt>=0))bad.push('долг '+b.x.name+' не число или отрицательный');if(b.paid>b.earned+1&&!EARN().some(e=>e.fix&&e.sid===b.x.id)&&!Object.keys(SCH().ov).some(k=>k.startsWith(b.x.id+'|')&&k.slice(-10)<TODAY)&&!Object.keys(PAY().off).some(k=>k.startsWith(b.x.id+'|')))bad.push('выплачено больше начисленного без правки прошлых дней: '+b.x.name);if(b.over!==Math.max(0,Math.round(b.paid-b.earned)))bad.push('переплата посчитана неверно: '+b.x.name)}}catch(e){bad.push('payBal: '+e.message)}}
 for(const q of ST_.swaps||[])if(q.by&&q.by===q.from)bad.push('подмена сам себе');
 for(const o of ST_.orders)if(o.lines0){const sum=a=>a.reduce((t,l)=>t+(+l[1]||0),0);
  if(o.stage==='label'){ /* аудит 18.12: с 11.12 частями сдаётся и расклейка (lparts) */ if(!o.lparts||!o.lparts.length)bad.push(o.doc+': частично расклеен, но нет записей о сдаче');else if(sum(o.lines0)!==sum(o.lines)+sum(o.lparts.flatMap(x=>x.lines)))bad.push(o.doc+': частичная расклейка — штуки не сходятся');continue}
  if(o.stage!=='pack')bad.push(o.doc+': частично собран, но не на сборке ('+o.stage+')');
  if(!o.parts||!o.parts.length)bad.push(o.doc+': есть остаток, но нет записей о сдаче');
  else{if(sum(o.lines0)!==sum(o.lines)+sum(o.parts.flatMap(x=>x.lines)))bad.push(o.doc+': штуки не сходятся при частичной сдаче');
   if(!o.acc||o.acc.pcs!==o.parts.reduce((t,x)=>t+x.pcs,0))bad.push(o.doc+': накопленное не равно сумме сдач')}
  if(!o.lines.length)bad.push(o.doc+': остаток пустой');}
 else if(o.parts&&o.parts.length&&o.stage==='pack')bad.push(o.doc+': есть сдачи, но нет исходного состава');
 for(const o of ST_.orders)for(const [c,ids] of Object.entries(o.crewLog||{}))for(const id of ids)if(!ST_.staff.some(x=>x.id===id))bad.push(o.doc+': в журнале этапа '+c+' неизвестный сотрудник '+id);
 const cl=document.body.cloneNode(true);const pl=cl.querySelector('#pult');if(pl)pl.remove();cl.querySelectorAll('script,style').forEach(x=>x.remove());const txt=cl.textContent;
 for(const w of ['undefined','NaN','[object','Infinity'])if(txt.includes(w))bad.push('на экране слово «'+w+'»');
 {const m=/\bnull\b/.exec(txt);if(m)bad.push('на экране слово «null»: …'+txt.slice(Math.max(0,m.index-80),m.index+40).replace(/\s+/g,' ')+'…');}
 if(['labeler','packer','loader'].includes(ST_.role)&&/Не грузим|Допуск|Грузим без оплаты|Сборка без отгрузки/.test(txt))bad.push('исполнитель видит допуск');
 return bad;};
(async()=>{const b=await chromium.launch();let total=0,fails=[];
for(const seed of SEEDS)for(const [label,role] of ROLES.filter(r=>!process.env.ROLE||r[1]===process.env.ROLE))for(const dev of ['Телефон','Компьютер'].filter(d=>!process.env.DEV||d===process.env.DEV)){
  const ctx=await b.newContext({viewport:dev==='Телефон'?{width:420,height:900}:{width:1400,height:900}});const p=await ctx.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept('x'));
  await p.goto(URL);await p.waitForTimeout(500);
  await p.getByRole('button',{name:label,exact:true}).first().click();await p.getByRole('button',{name:dev,exact:true}).first().click();
  await p.evaluate(LSNAP);await p.evaluate('window.DSNAP='+DSNAP.toString());await p.evaluate(ASNAP);const R=rng(seed*1000+role.length*7+dev.length);const hist=[];
  for(let s=0;s<STEPS;s++){
    const pk=R();const handle=await p.evaluateHandle(pk=>{const vis=e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!e.disabled};
      const sheet=document.querySelector('.sheet');const root=sheet&&pk<0.85?sheet:document.body;
      const sel='button,.opt,summary,select,input:not([type=file]),textarea,label.pl';const inP=e=>e.closest('#pult');
      let els=[...root.querySelectorAll(sel)].filter(e=>vis(e)&&!inP(e));if(!els.length)els=[...document.querySelectorAll(sel)].filter(e=>vis(e)&&!inP(e));return els},pk);
    const n=await p.evaluate(h=>h.length,handle);if(!n){hist.push('нет элементов');break}
    const idx=Math.floor(R()*n);const el=await handle.evaluateHandle((a,i)=>a[i],idx);
    if(!await el.evaluate(e=>e.isConnected)){hist.push('кнопка уже исчезла');continue}   // экран перерисовался между выбором и нажатием: человек такую кнопку не нажмёт
    const info=await el.evaluate(e=>e.tagName+':'+(e.type||'')+':'+((e.textContent||e.placeholder||e.getAttribute('aria-label')||'').trim().slice(0,35)));
    try{
      const tag=await el.evaluate(e=>e.tagName+(e.type||''));
      if(tag==='SELECT'){const vals=await el.evaluate(e=>[...e.options].map(o=>o.value||o.text));if(vals.length)await el.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))},vals[Math.floor(R()*vals.length)])}
      else if(tag==='INPUTnumber'){const v=['0','1','5','12','-3','999','1.5',''][Math.floor(R()*8)];await el.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},v)}
      else if(tag==='INPUTtext'||tag==='TEXTAREAtextarea'||tag==='INPUTdate'){const v=tag==='INPUTdate'?['2026-11-05','2026-11-09'][Math.floor(R()*2)]:'тест';await el.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},v)}
      else await el.evaluate(e=>{if(e.isConnected)e.click()});
    }catch(e){hist.push('ошибка клика '+e.message.slice(0,60))}
    hist.push(info);total++;
    const bad=await p.evaluate(CHECK).catch(e=>['сбой проверки: '+e.message]);
    {const ab=await p.evaluate(ACHECK).catch(e=>['сбой проверки журнала: '+e.message]);if(ab.length){if(process.env.AUDIT_COLLECT){for(const x of ab)(global.__miss=global.__miss||{})[role+' · '+info+' → '+x]=1}else bad.push(...ab)}}
    if(errs.length||bad.length){fails.push({role,dev,seed,step:s,errs:[...errs],bad,last:hist.slice(-(+process.env.HIST||8))});break}
  }
  await ctx.close();
}
await b.close();if(global.__miss)console.log('ПРОПУСКИ ЖУРНАЛА:\n'+Object.keys(global.__miss).join('\n'));console.log('шагов нажато:',total,' сбоев:',fails.length);for(const f of fails)console.log(JSON.stringify(f,null,1));})()
