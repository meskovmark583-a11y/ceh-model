// Карта влияния прототипа. Без аргументов: пересобирает автоматическую часть КАРТЫ_ВЛИЯНИЯ.md.
//   node карта_влияния.js            — обновить карту
//   node карта_влияния.js --check    — проверить, что карта не устарела (код, метки сценариев)
//   node карта_влияния.js имя ...    — показать, что заденет изменение этих функций, и какие метки проверок запускать
const fs = require('fs'), path = require('path');
const DIR = path.resolve(__dirname, '..');
const HTML = path.join(DIR, 'prototype.html');
const MAP = path.join(DIR, 'КАРТА_ВЛИЯНИЯ.md');
const SCEN = path.join(__dirname, 'сценарии_переходов.js');
const START = '<!-- AUTO:START -->', END = '<!-- AUTO:END -->';

function parse() {
  const lines = fs.readFileSync(HTML, 'utf8').split('\n');
  const starts = []; let inViews = false;
  lines.forEach((l, i) => {
    let m;
    if (/^const VIEWS = \{/.test(l)) { inViews = true; return; }
    if (inViews && /^\};/.test(l)) inViews = false;
    if (inViews && (m = /^  (\w+)\(body\) \{/.exec(l))) return starts.push([i, 'экран:' + m[1], true]);
    if ((m = /^function (\w+)\(/.exec(l))) return starts.push([i, m[1], false]);
    if ((m = /^const (VIEWS_\w+) = function/.exec(l))) return starts.push([i, m[1], true]);
    if ((m = /^VIEWS\.(\w+) = function/.exec(l))) return starts.push([i, 'экран:' + m[1], true]);
    if ((m = /^const (\w+) = .*=>/.exec(l))) return starts.push([i, m[1], false]);
  });
  const blocks = {}, screens = new Set();
  starts.forEach(([i, name, scr], k) => { const j = k + 1 < starts.length ? starts[k + 1][0] : lines.length; blocks[name] = lines.slice(i, j).join('\n'); if (scr) screens.add(name); });
  const names = Object.keys(blocks).filter(n => !n.startsWith('экран:'));
  const calls = {}; // кто кого вызывает
  Object.entries(blocks).forEach(([n, body]) => { calls[n] = new Set(); names.forEach(m => { if (m !== n && new RegExp('\\b' + m + '\\s*\\(').test(body)) calls[n].add(m); }); });
  const callers = {}; Object.keys(blocks).forEach(n => callers[n] = new Set());
  Object.entries(calls).forEach(([a, set]) => set.forEach(b => callers[b].add(a)));
  return { blocks, screens, names, calls, callers };
}
function reach(callers, screens, name) { // кого заденет изменение: все вызывающие до экранов
  const seen = new Set([name]), q = [name];
  while (q.length) { const x = q.pop(); (callers[x] || []).forEach(y => { if (!seen.has(y)) { seen.add(y); q.push(y); } }); }
  seen.delete(name); return { funcs: [...seen].filter(x => !screens.has(x)).sort(), screens: [...seen].filter(x => screens.has(x)).sort() };
}
const short = a => a.length > 8 ? a.slice(0, 8).join(', ') + ' и ещё ' + (a.length - 8) : a.join(', ');
function auto(P) {
  const rows = P.names.filter(n => !P.screens.has(n)).sort().map(n => {
    const r = reach(P.callers, P.screens, n);
    return '| `' + n + '` | ' + (short([...P.callers[n]].sort()) || '—') + ' | ' + (short(r.screens.map(s => s.replace('экран:', ''))) || '—') + ' |';
  });
  return START + '\n| Функция | Её вызывают напрямую | Экраны, которых коснётся |\n|---|---|---|\n' + rows.join('\n') + '\n' + END;
}
function manual(md) { // строки «Ключевые действия»: функции в обратных кавычках и метки #тег
  const sec = md.split(START)[0]; const rows = [];
  sec.split('\n').forEach(l => { if (/^\|/.test(l) && /#[а-яa-z]/.test(l) && !/---/.test(l)) rows.push({ line: l, funcs: [...l.matchAll(/`(\w+)`/g)].map(m => m[1]), tags: [...l.matchAll(/#([а-яёa-z0-9_]+)/g)].map(m => m[1]) }); });
  return rows;
}
function scenarioTags() {
  const s = fs.readFileSync(SCEN, 'utf8'); const out = [];
  for (const m of s.matchAll(/await sc\(b,'([^']+)'/g)) out.push({ name: m[1], tags: [...m[1].matchAll(/#([а-яёa-z0-9_]+)/g)].map(x => x[1]) });
  return out;
}
// метки сценариев аудита: на них карта может ссылаться, но описывать каждую не обязана
function auditTags() { const f = path.join(__dirname, 'аудит_сценарии.js'); if (!fs.existsSync(f)) return []; return [...fs.readFileSync(f, 'utf8').matchAll(/await sc\(b,'([^']+)'/g)].flatMap(m => [...m[1].matchAll(/#([а-яёa-z0-9_]+)/g)].map(x => x[1])); }
const P = parse();
const arg = process.argv.slice(2);
if (arg[0] === '--check') {
  const md = fs.readFileSync(MAP, 'utf8'), bad = [];
  const cur = md.slice(md.indexOf(START), md.indexOf(END) + END.length);
  if (cur !== auto(P)) bad.push('автоматическая часть карты устарела: запустите node карта_влияния.js');
  const rows = manual(md), sc = scenarioTags(), used = new Set(sc.flatMap(x => x.tags)), known = new Set([...used, ...auditTags()]);
  rows.forEach(r => { r.funcs.forEach(f => { if (!P.blocks[f] && !P.blocks['экран:' + f]) bad.push('в карте функция, которой нет в коде: ' + f); }); r.tags.forEach(t => { if (!known.has(t)) bad.push('в карте метка без сценариев: #' + t); }); });
  sc.forEach(x => { if (!x.tags.length) bad.push('у сценария нет метки: ' + x.name); });
  const mapped = new Set(rows.flatMap(r => r.tags)); used.forEach(t => { if (!mapped.has(t) && t !== 'ядро') bad.push('метка сценариев #' + t + ' не описана в карте'); });
  console.log(bad.length ? 'Карта влияния: проблем ' + bad.length + '\n - ' + bad.join('\n - ') : 'Карта влияния актуальна: функций ' + P.names.length + ', ключевых действий ' + rows.length + ', сценариев ' + sc.length);
  process.exit(bad.length ? 1 : 0);
} else if (arg.length) {
  const md = fs.readFileSync(MAP, 'utf8'), rows = manual(md), tags = new Set(), aff = new Set(), scr = new Set();
  for (const a of arg) { if (!P.blocks[a]) { console.log('нет такой функции: ' + a); process.exit(2); } const r = reach(P.callers, P.screens, a); aff.add(a); r.funcs.forEach(f => aff.add(f)); r.screens.forEach(s => scr.add(s.replace('экран:', ''))); }
  rows.forEach(r => { if (r.funcs.some(f => aff.has(f))) r.tags.forEach(t => tags.add(t)); });
  console.log('Затронуты функции: ' + [...aff].join(', ')); console.log('Затронуты экраны: ' + ([...scr].join(', ') || '—')); console.log('Метки проверок: ' + ([...tags].join(',') || '— (в карте нет строки: добавьте её)'));
  console.log('Запуск: TAG=' + [...tags].join(',') + ' node сценарии_переходов.js; тот же TAG — node аудит_сценарии.js');
} else {
  const md = fs.existsSync(MAP) ? fs.readFileSync(MAP, 'utf8') : null;
  if (!md || !md.includes(START)) { console.log('нет файла карты или маркеров ' + START); process.exit(2); }
  fs.writeFileSync(MAP, md.slice(0, md.indexOf(START)) + auto(P) + md.slice(md.indexOf(END) + END.length));
  console.log('Автоматическая часть карты обновлена: функций ' + P.names.length);
}
