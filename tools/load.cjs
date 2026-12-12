/* Загружает калькуляторы приложения в Node (для тестов и генерации страниц): без браузера и без сборки. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const FILES = ['gost-data.js', 'fasteners-data.js', 'flanges-data.js', 'aluminum-data.js', 'stainless-data.js', 'diagrams.js', 'explain.js', 'calculators.js', 'words.js',
  'i18n.js', 'i18n-explain.js', 'i18n-math.js', 'i18n-agent.js', 'i18n-new.js', 'i18n-en.js', 'it-calcs.js', 'build-calcs.js', 'calc-icons.js', 'dev-tests.js', 'estimate.js', 'pc-catalog.js', 'pc-auto.js', 'qr.js', 'profile.js', 'docfile.js', 'journal.js', 'texttools.js', 'amount.js', 'phototools.js', 'devtools.js', 'timetools.js', 'moretools.js', 'filetools.js', 'search.js', 'ai-core.js', 'textai.js', 'aichat.js', 'work.js', 'aiagent.js', 'pdfcore.js', 'pdfops.js', 'pdfoffice.js', 'pdfui.js', 'pdfi18n.js', 'qrtools.js', 'extras.js', 'task.js', 'pc-offer.js', 'pc-docs.js', 'pcbuild.js'];

function load(hooks = {}) {
  const store = new Map();
  const window = { addEventListener() {}, dispatchEvent() {} };
  const ctx = {
    crypto: require('crypto').webcrypto, window, console, Intl, URL, btoa, atob, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, setTimeout, clearTimeout, navigator: { onLine: false, language: 'ru' },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {}, append() {}, setAttribute() {} }), body: { append() {} } },
  };
  /* hooks.now: постоянное «сегодня», чтобы примеры на страницах для поиска не менялись каждый день */
  if (hooks.now) ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(hooks.now); } static now() { return hooks.now; } };
  vm.createContext(ctx);
  /* в браузере window и есть глобальный объект: делаем свойства window видимыми как глобальные */
  const sync = () => Object.keys(window).forEach(k => { if (!(k in ctx)) ctx[k] = window[k]; });
  let lang = 'ru';
  const UZ_TOK = [[' кг/м', ' kg/m'], [' кг', ' kg'], [' мм', ' mm'], ['(легкая)', '(yengil)'], ['(обыкновенная)', '(oddiy)'], ['(усиленная)', '(kuchaytirilgan)']];
  const EN_TOK = [[' кг/м', ' kg/m'], [' кг', ' kg'], [' мм', ' mm'], ['(легкая)', '(light)'], ['(обыкновенная)', '(regular)'], ['(усиленная)', '(reinforced)'], ['ГОСТ', 'GOST'], ['Ду ', 'DN '], ['Ру ', 'PN '], ['МПа', 'MPa'], ['(не рекомендуется)', '(not recommended)'], ['с соединительным выступом', 'with raised face'], ['(отверстие ', '(bore '], ['dв', 'd_b'], ['Курс 1 ', 'Rate of 1 '], [' г. ', ' y '], [' мес. ', ' mo '], [' дн.', ' d'], [' МПа', ' MPa']];
  const tr = s => {
    if (lang === 'en') {
      if (window.EN && window.EN[s]) return window.EN[s];
      const dm = /^Делим на (\d+)$/.exec(String(s)); if (dm) return 'Divide by ' + dm[1];
      return /[А-Яа-я]/.test(String(s)) ? EN_TOK.reduce((a, [r, u]) => a.split(r).join(u), String(s)) : s;
    }
    if (lang !== 'uz') return s;
    if (window.UZ[s]) return window.UZ[s];
    const dm = /^Делим на (\d+)$/.exec(String(s)); if (dm) return dm[1] + " ga bo'lamiz";
    return /кг|мм|\(/.test(String(s)) ? UZ_TOK.reduce((a, [r, u]) => a.split(r).join(u), String(s)) : s;
  };
  const fmt = (x, d = 6) => (typeof x !== 'number' ? String(x) : !isFinite(x) ? '—' : new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: d }).format(+x.toFixed(d)));
  window.AppAPI = { tr, fmt, lang: () => lang };
  sync();
  for (const f of FILES) { if (hooks.before) hooks.before(f, window); vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); sync(); if (hooks.after) hooks.after(f, window); }

  const fieldsOf = (c, v) => (typeof c.fields === 'function' ? c.fields(v) : c.fields);
  const optsOf = (f, v) => (typeof f.options === 'function' ? f.options(v) : f.options);
  /* расчёт со значениями по умолчанию, поверх которых лежат переданные */
  function run(id, input = {}) {
    const c = window.CALCS.find(x => x.id === id); if (!c || !c.compute) throw new Error('нет калькулятора ' + id);
    const vals = Object.assign({}, input);
    for (let pass = 0; pass < 6; pass++) for (const f of fieldsOf(c, vals)) {
      if (f.type === 'select') { const o = optsOf(f, vals); if (!o.some(x => String(x[0]) === String(vals[f.id]))) { const d = o.find(x => String(x[0]) === String(f.def)); vals[f.id] = String((d || o[f.idx || 0] || [''])[0]); } }
      else if (vals[f.id] === undefined) vals[f.id] = f.def == null ? '' : f.def;
    }
    const pv = {}, missing = [], fields = fieldsOf(c, vals);
    for (const f of fields) {
      const raw = String(vals[f.id] ?? '');
      if (f.type === 'number') {
        const s = raw.replace(/\s/g, '').replace(',', '.');
        if (s === '') { if (f.emptyAs !== undefined) pv[f.id] = f.emptyAs; else if (f.blank) pv[f.id] = NaN; else if (f.opt) pv[f.id] = 0; else missing.push(f.id); }
        else { const n = Number(s); if (isNaN(n)) missing.push(f.id); else pv[f.id] = n; }
      } else { if (raw === '' && !f.opt) missing.push(f.id); pv[f.id] = raw; }
    }
    const res = missing.length ? { error: 'не заполнено: ' + missing.join(', ') } : c.compute(pv);
    return { c, vals, fields, res, optsOf: f => optsOf(f, vals) };
  }
  return { window, run, tr, fmt, setLang: l => { lang = l; }, ctx };
}

module.exports = { load, ROOT };
