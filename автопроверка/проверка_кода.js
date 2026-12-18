// Аудит 18.12: проверка прототипа без запуска.
// 1) код: необъявленные имена (так пропустили строку автоплана, попавшую в комментарий), повторные объявления функций
//    (второе молча затирает первое — так «Состав смены» фасовщика открывал окно обжарки), повторные ключи;
// 2) стили: базовый класс «.имя{…}», объявленный несколько раз (так .sc, .ov, .dots ломали вёрстку),
//    если имени нет в списке проверенных ниже.
// Запуск: NODE_PATH=<node_modules с eslint@8> node проверка_кода.js
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.resolve(__dirname,'..','prototype.html'),'utf8');
let bad=0;const out=m=>{console.log(m);bad++};
// --- код
const {Linter}=require('eslint');const L=new Linter();
const off=html.slice(0,html.indexOf('<script>')).split('\n').length-1;
const js=[...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
const msgs=L.verify(js,{parserOptions:{ecmaVersion:2022,sourceType:'script'},env:{browser:true,es2022:true},globals:{XLSX:'readonly'},
  rules:{'no-undef':'error','no-redeclare':'error','no-dupe-keys':'error','no-unreachable':'error','no-self-assign':'error','no-dupe-else-if':'error','no-duplicate-case':'error','no-func-assign':'error','no-const-assign':'error'}});
msgs.forEach(m=>out('код, строка '+(m.line+off)+': '+m.message));
// --- стили
const css=[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g,'');
const OK=new Set((process.env.CSS_OK||'').split(',').filter(Boolean).concat(require('./проверка_кода_стили_ок.json')));
const seen={};css.replace(/@media[^{]*\{/g,'').split('}').forEach(r=>{const i=r.indexOf('{');if(i<0)return;r.slice(0,i).split(',').map(x=>x.trim()).forEach(sel=>{const m=sel.match(/^\.([\w-]+)$/);if(m)(seen[m[1]]=seen[m[1]]||[]).push(r.slice(i+1).trim().slice(0,60))})});
Object.entries(seen).filter(([k,v])=>v.length>1&&!OK.has(k)).forEach(([k,v])=>out('стили: класс .'+k+' объявлен '+v.length+' раза: '+v.map(x=>'{'+x+'}').join(' | ')));
// классы, которые служат каркасом окон и экрана, не должны использоваться для чего-то ещё
['ov','sheet','acts','screen'].forEach(k=>{const n=(js.match(new RegExp('class: *"[^"]*\\b'+k+'\\b','g'))||[]).length,u=(js.match(new RegExp('" '+k+'"','g'))||[]).length;if(u)out('стили: каркасный класс «'+k+'» добавляется к чему-то ещё ('+u+' раз)')});
console.log(bad?'\nНайдено: '+bad:'Код и стили — без замечаний');process.exit(bad?1:0);
