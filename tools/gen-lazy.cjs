/* Ускорение первого открытия: тяжёлые разделы не загружаются сразу, а подключаются при первом заходе в них.
   Этот скрипт пишет lazy.js: список их инструментов (чтобы они были на главной и в поиске) и загрузчик.
   Запуск после изменения этих разделов:  node tools/gen-lazy.cjs */
const fs = require('fs'), path = require('path');
const { load, ROOT } = require('./load.cjs');

const FILES = { core: ['pdfcore.js'], photo: ['phototools.js'], dev: ['devtools.js'], time: ['timetools.js'], more: ['moretools.js'], file: ['filetools.js'], test: ['dev-tests.js'], qr: ['qrtools.js'], pdf: ['pdfops.js', 'pdfoffice.js', 'pdfui.js', 'pdfi18n.js'] };
const NEEDS = { qr: ['core'], pdf: ['core'] };

function build() {
  const owner = {}; Object.entries(FILES).forEach(([g, list]) => list.forEach(f => { owner[f] = g; }));
  const calcs = [], words = {};
  let before = null;
  load({
    before: (file, w) => { before = { n: w.CALCS ? w.CALCS.length : 0, keys: new Set(Object.keys(w.UZ || {})) }; },
    after: (file, w) => {
      const g = owner[file]; if (!g) return;
      w.CALCS.slice(before.n).forEach(c => calcs.push({ id: c.id, cat: c.cat, title: c.title, desc: c.desc, keys: c.keys || '', custom: c.custom, lazy: g }));
      Object.keys(w.UZ).filter(k => !before.keys.has(k)).forEach(k => { words[k] = w.UZ[k]; });
    },
  });
  /* сразу нужны переводы названий и всех строк, которые встречаются в остальном приложении */
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const eager = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => f !== 'lazy.js' && !owner[f]).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const need = new Set(calcs.flatMap(c => [c.title, c.desc]));
  Object.keys(words).forEach(k => { if (eager.includes("'" + k + "'")) need.add(k); });
  const keep = Object.fromEntries(Object.keys(words).filter(k => need.has(k)).sort().map(k => [k, words[k]]));
  return `/* Файл создан tools/gen-lazy.cjs — вручную не править. */
(function () {
  const FILES = ${JSON.stringify(FILES)};
  const NEEDS = ${JSON.stringify(NEEDS)};
  const CALCS = ${JSON.stringify(calcs)};
  const WORDS = ${JSON.stringify(keep)};
  const U = window.UZ || (window.UZ = {});
  Object.keys(WORDS).forEach(k => { if (!(k in U)) U[k] = WORDS[k]; });
  CALCS.forEach(c => window.CALCS.push(Object.assign({}, c)));

  /* настоящий инструмент, зарегистрированный загруженным файлом, встаёт на место заглушки */
  function settle() {
    const list = window.CALCS;
    for (let i = 0; i < list.length; i++) {
      if (!list[i].lazy) continue;
      const j = list.findIndex(x => !x.lazy && x.id === list[i].id);
      if (j >= 0) { const real = list.splice(j, 1)[0]; list[j < i ? i - 1 : i] = real; }
    }
  }
  const files = {};
  const file = src => files[src] || (files[src] = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.async = false;
    s.onload = () => { settle(); ok(); }; s.onerror = () => { s.remove(); delete files[src]; no(new Error(src)); };
    document.body.append(s);
  }));
  async function load(group) {
    for (const g of [...(NEEDS[group] || []), group]) for (const f of FILES[g]) await file(f);
  }
  window.LAZY = { FILES, NEEDS, load };
})();
`;
}

if (require.main === module) { fs.writeFileSync(path.join(ROOT, 'lazy.js'), build()); console.log('lazy.js обновлён'); }
module.exports = { build, FILES };
