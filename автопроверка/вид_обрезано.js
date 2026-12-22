// Проверка В 22.12: ничего не обрезано, не налезает и не выходит за свою карточку (телефон 360/420 и компьютер 1100).
// Запуск: NODE_PATH=<node_modules с playwright> node вид_обрезано.js   (TAG=метка — только эти)
const {chromium}=require('playwright');
const URL=process.env.PROTO||'file://'+require('path').resolve(__dirname,'..','prototype.html');
// метка, роли, вкладка, ширины, что проверяем: fit — текст целиком; inside [что, в чём]; noscroll — страница не ездит вбок
const CASES=[
 ['приёмка',['keeper'],'recv',[360,420],{fit:'.rln>span'}],
 ['склад',['keeper','roaster','manager'],'store',[360,420,1100],{fit:'.srw .sn>span, .srw .sn small',inside:['.boxp button','.boxp']}],
 ['отбор',['labeler','packer'],'list',[360,420],{fit:'.shipf .seg2 button',inside:['.seg2 button','.seg2']}],
 ['график',['roaster','boss'],'rplan',[1100,1280],{fit:'.rc.pb b',inside:['.rc.pb .bn','.rc']}],
 ['расписание',['roaster'],'me',[360,420],{inside:['.scasst button','.scasst']}],
 ['этапы',['boss'],'list',[360,420,768,1024],{noscroll:true}],
 ['этапы-имена',['boss','manager'],'list',[360,420,1100,1280],{fit:'.bd1 b'}],
 ['отгрузка',['loader','keeper'],['zone','store'],[360,420],{fit:'.zr .zd small',zone:true}],
];
(async()=>{const b=await chromium.launch();const bad=[];let n=0;const TAG=(process.env.TAG||'').split(',').filter(Boolean);
 for(const [tag,roles,tab,widths,q] of CASES){if(TAG.length&&!TAG.includes(tag))continue;
  for(const [ri,role] of roles.entries())for(const w of widths){const p=await b.newPage({viewport:{width:w,height:800}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
   await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());await p.goto(URL);await p.waitForTimeout(250);
   const t=Array.isArray(tab)?tab[ri]:tab;
   const r=await p.evaluate(([role,t,q])=>{ST.role=role;ST.tab=t;ST.detail=null;if(t==='store'&&q.zone)ST.smode='zone';render();const s=document.getElementById('screen'),out=[];let seen=0;
    const name=e=>'«'+e.textContent.trim().replace(/\s+/g,' ').slice(0,34)+'»';
    if(q.fit)s.querySelectorAll(q.fit).forEach(e=>{if(!e.offsetParent||!e.clientWidth&&!e.textContent.trim())return;seen++;if(e.scrollWidth>e.clientWidth+1)out.push('не помещается '+name(e))});
    if(q.inside)s.querySelectorAll(q.inside[0]).forEach(e=>{if(!e.offsetParent)return;const a=e.closest(q.inside[1]);if(!a)return;seen++;const x=e.getBoundingClientRect(),y=a.getBoundingClientRect();if(x.right>y.right+1||x.left<y.left-1)out.push('вышло за рамку '+name(e))});
    if(q.noscroll){const bd=s.querySelector('.body');seen++;if(bd.scrollWidth>bd.clientWidth+1)out.push('страница ездит вбок на '+(bd.scrollWidth-bd.clientWidth)+' px')}
    return {seen,out}},[role,t,q]);
   n++;if(!r.seen&&q.fit&&!q.inside)bad.push(tag+' '+role+' '+w+': проверять нечего (поменялась разметка?)');
   if(r.out.length)bad.push(tag+' · '+role+' · '+w+'px: '+r.out.length+' — '+r.out.slice(0,3).join('; '));
   if(errs.length)bad.push(tag+' '+role+': ошибка страницы '+errs[0]);await p.close()}}
 await b.close();console.log('экранов проверено:',n,' проблем:',bad.length);bad.forEach(x=>console.log(' -',x));process.exitCode=bad.length?1:0})();
