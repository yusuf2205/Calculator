/* Страницы для поисковиков: у каждого калькулятора свой адрес на русском (/k/<id>) и узбекском (/uz/k/<id>).
   Запуск после изменения калькуляторов:  node tools/gen-seo.cjs */
const fs = require('fs'), path = require('path');
const { load, ROOT } = require('./load.cjs');
const SITE = 'https://toppro.uz';
const EXAMPLE_NOW = Date.UTC(2026, 0, 15, 12); // «сегодня» в примерах; полдень, чтобы дата не зависела от часового пояса
const DYNAMIC = new Set(['dates', 'currency', 'date-words', 'tx-myip']); // пример зависел бы от даты и курса

const L = {
  ru: { app: 'Калькулятор', open: 'Открыть калькулятор', fields: 'Что нужно ввести', example: 'Пример расчёта', given: 'Исходные данные', result: 'Результат', how: 'Как считается', also: 'Другие калькуляторы раздела', all: 'Все калькуляторы', allTitle: 'Все калькуляторы онлайн', allDesc: 'Проценты, суммы прописью, налоги, металл и метизы по ГОСТ, строительство, компьютеры, проверка устройств. Бесплатно и без интернета.', free: 'Бесплатно, в сумах, работает без интернета после первого открытия.', other: 'Õzbekça', suffix: 'онлайн' },
  uz: { app: 'Kalkulyator', open: 'Kalkulyatorni oçiş', fields: 'Nimalar kiritiladi', example: 'Hisoblaş namunasi', given: 'Boşlanğiç ma’lumotlar', result: 'Natija', how: 'Qanday hisoblanadi', also: 'Bõlimdagi boşqa kalkulyatorlar', all: 'Barça kalkulyatorlar', allTitle: 'Barça onlayn kalkulyatorlar', allDesc: 'Foizlar, summa sõz bilan, soliqlar, GOST bõyiça metall va metizlar, quriliş, kompyuterlar, qurilmalarni tekşiriş. Bepul va internetsiz.', free: 'Bepul, sõmda, birinçi oçilgandan keyin internetsiz işlaydi.', other: 'Русский', suffix: 'onlayn' },
};
const NAMES = { ru: 'Русский', uz: 'Õzbekça', en: 'English' }, LANGS = ['ru', 'uz', 'en'], DIRS = { ru: 'k/', uz: 'uz/k/', en: 'en/k/' };
L.en = { app: 'Calculator', open: 'Open the calculator', fields: 'What you need to enter', example: 'Example calculation', given: 'Input data', result: 'Result', how: 'How it is calculated', also: 'Other tools in this section', all: 'All tools', allTitle: 'All online calculators and tools', allDesc: 'Percentages, amounts in words, taxes, GOST metals and fasteners, construction, computers, device tests, PDF, QR and developer tools. Free and works offline.', free: 'Free, in UZS, works offline after the first visit.', suffix: 'online' };
const CSS = `:root{--bg:#f5f6fb;--card:#fff;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--pr:#4f46e5}
@media(prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#131c2e;--tx:#e5e7eb;--mut:#94a3b8;--bd:#24304a;--pr:#a5b4fc}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.w{max-width:760px;margin:0 auto;padding:0 16px 40px}header{display:flex;justify-content:space-between;gap:12px;padding:16px 0}a{color:var(--pr)}header a{font-weight:700;text-decoration:none}
h1{font-size:clamp(24px,5vw,34px);line-height:1.2;margin:10px 0}h2{font-size:19px;margin:0 0 10px}.card{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:16px;margin:14px 0}
.go{display:inline-block;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font-weight:700;text-decoration:none;padding:13px 22px;border-radius:14px}
table{width:100%;border-collapse:collapse}td{padding:7px 4px;border-bottom:1px solid var(--bd);vertical-align:top}td+td{text-align:right;font-weight:700}ul{margin:0;padding-left:20px}li{margin:3px 0}
.i{display:inline-block;min-width:1.5em;margin-right:8px;text-align:center;color:var(--pr);font-weight:800}.il{list-style:none;padding:0}.il li{margin:6px 0}
.mut{color:var(--mut)}.fx{font-family:ui-monospace,Consolas,monospace;background:var(--bg);border-radius:8px;padding:8px 10px;overflow:auto}`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const urlOf = (lang, id) => '/' + DIRS[lang] + (id || '');
const appOf = (lang, id) => '/' + (lang === 'ru' ? '' : '?lang=' + lang) + '#/' + id;

function shell(lang, id, title, desc, body) {
  const others = LANGS.filter(x => x !== lang);
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${urlOf(lang, id)}">
${LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${SITE}${urlOf(x, id)}">`).join('')}<link rel="alternate" hreflang="x-default" href="${SITE}${urlOf('ru', id)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${urlOf(lang, id)}"><meta property="og:image" content="${SITE}/icons/icon-512.png">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/k/page.css"></head>
<body><div class="w"><header><a href="/">🧮 ${esc(L[lang].app)}</a><span><a href="${urlOf(lang)}">${esc(L[lang].all)}</a> · ${others.map(o => `<a href="${urlOf(o, id)}" hreflang="${o}">${NAMES[o]}</a>`).join(' · ')}</span></header>
${body}
</div></body></html>
`;
}

function build() {
  const app = load({ now: EXAMPLE_NOW }), { window, tr, fmt } = app, out = new Map();
  const cats = window.CATS, calcs = window.CALCS, listed = calcs.filter(c => !window.DUPS[c.id]);   // повторы не попадают в списки, но их страницы остаются
  const ic = icon => `<span class="i" aria-hidden="true">${icon || ''}</span>`;
  for (const lang of LANGS) {
    app.setLang(lang);
    const T = L[lang], dir = DIRS[lang];
    for (const c of calcs) {
      const cat = cats.find(x => x.id === c.cat), title = tr(c.title), desc = tr(c.desc);
      let fields = '', example = '', how = '', key = c.id;
      if (c.compute) {
        const r = app.run(c.id);
        fields = `<div class="card"><h2>${esc(T.fields)}</h2><ul>${r.fields.map(f => `<li>${esc(tr(f.label))}</li>`).join('')}</ul></div>`;
        if (!DYNAMIC.has(c.id) && Array.isArray(r.res)) {
          const given = r.fields.map(f => { const v = r.vals[f.id]; if (v === '' || v == null) return null; let text = String(v); if (f.type === 'select') { const o = r.optsOf(f).find(x => String(x[0]) === String(v)); text = o ? tr(o[1]) : text; } else if (f.type === 'number' && isFinite(+v)) text = fmt(+v); return `<tr><td>${esc(tr(f.label))}</td><td>${esc(text)}</td></tr>`; }).filter(Boolean).join('');
          const res = r.res.filter(x => !x.steps && !(typeof x.v === 'number' && !isFinite(x.v))).map(x => `<tr><td>${esc(tr(x.l))}</td><td>${esc(typeof x.v === 'number' ? fmt(x.v, x.d ?? 6) : tr(String(x.v)))}${x.u ? ' ' + esc(tr(x.u)) : ''}</td></tr>`).join('');
          if (res) example = `<div class="card"><h2>${esc(T.example)}</h2><p class="mut">${esc(T.given)}</p><table>${given}</table><p class="mut">${esc(T.result)}</p><table>${res}</table></div>`;
        }
        try { if (c.visual) key = c.visual(r.vals); } catch { /* без схемы */ }
      }
      const ex = window.EXPLAIN && window.EXPLAIN[key];
      if (ex && ex.sections) how = `<div class="card"><h2>${esc(T.how)}</h2>${ex.sections.map(s => `<h3>${esc(tr(s.h))}</h3>${s.p ? `<p>${esc(tr(s.p))}</p>` : ''}${s.f ? `<div class="fx">${esc(tr(s.f))}</div>` : ''}`).join('')}${(ex.notes || []).map(n => `<p class="mut">${esc(tr(n))}</p>`).join('')}</div>`;
      const also = listed.filter(x => x.cat === c.cat && x.id !== c.id).slice(0, 12).map(x => `<li>${ic(window.CALC_ICONS[x.id])}<a href="${urlOf(lang, x.id)}">${esc(tr(x.title))}</a></li>`).join('');
      const body = `<p class="mut">${esc(cat ? tr(cat.name) : '')}</p><h1>${ic(window.CALC_ICONS[c.id])}${esc(title)}</h1><p>${esc(desc)}</p><p><a class="go" href="${appOf(lang, c.id)}">${esc(T.open)} →</a></p><p class="mut">${esc(T.free)}</p>${fields}${example}${how}${also ? `<div class="card"><h2>${esc(T.also)}</h2><ul class="il">${also}</ul></div>` : ''}`;
      out.set(dir + c.id + '.html', shell(lang, c.id, `${title} — ${T.suffix} | ${T.app}`, `${desc}. ${T.free}`.slice(0, 300), body));
    }
    const list = cats.map(cat => { const items = listed.filter(c => c.cat === cat.id); return items.length ? `<div class="card"><h2>${ic(cat.icon)}${esc(tr(cat.name))}</h2><ul class="il">${items.map(c => `<li>${ic(window.CALC_ICONS[c.id])}<a href="${urlOf(lang, c.id)}">${esc(tr(c.title))}</a></li>`).join('')}</ul></div>` : ''; }).join('');
    out.set(dir + 'index.html', shell(lang, '', `${T.allTitle} | ${T.app}`, T.allDesc, `<h1>${esc(T.allTitle)}</h1><p>${esc(T.allDesc)}</p>${list}`));
  }
  /* главная: каталог ссылок прямо в HTML (приложение заменяет его при запуске), чтобы поисковики видели все инструменты без JavaScript */
  {
    app.setLang('ru');
    const sections = cats.map(cat => { const items = listed.filter(c => c.cat === cat.id); return items.length ? `<section><h3>${esc(tr(cat.name))}</h3><ul>${items.map(c => `<li><a href="${urlOf('ru', c.id)}">${esc(tr(c.title))}</a> — ${esc(tr(c.desc))}</li>`).join('')}</ul></section>` : ''; }).join('');
    const block = `<!--catalog:start--><div class="sc"><h1>Быстрые онлайн-инструменты и расчёты</h1><p>${esc(L.ru.allDesc)} Главная страница — каталог из ${listed.length} инструментов; на других языках: <a href="${urlOf('uz')}" hreflang="uz">Õzbekça</a> · <a href="${urlOf('en')}" hreflang="en">English</a>.</p><noscript><p>Для работы приложения нужен JavaScript, но страницы инструментов ниже открываются и без него.</p></noscript>${sections}<p><a href="/about">О проекте</a> · <a href="/contact">Контакты</a> · <a href="/terms">Условия</a> · <a href="/privacy">Конфиденциальность</a> · <a href="/data-deletion">Удаление данных</a></p></div><!--catalog:end-->`;
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Калькулятор', url: SITE + '/', inLanguage: ['ru', 'uz', 'en'], description: L.ru.allDesc });
    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const crlf = html.includes('\r\n'); html = html.replace(/\r\n/g, '\n');
    html = html.replace(/<!--catalog:start-->[\s\S]*?<!--catalog:end-->/, () => block);
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/, '');
    html = html.replace('</head>', () => '<script type="application/ld+json">' + ld + '</script>\n</head>');
    out.set('index.html', html);
  }
  out.set('k/page.css', CSS + '\n');
  const urls = ['/', '/privacy', '/about', '/contact', '/terms', '/data-deletion', ...LANGS.flatMap(l => [urlOf(l), ...calcs.map(c => urlOf(l, c.id))])];
  out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${SITE}${u}</loc><changefreq>monthly</changefreq><priority>${u === '/' ? '1.0' : '0.7'}</priority></url>`).join('\n')}\n</urlset>\n`);
  return out;
}

if (require.main === module) {
  const out = build();
  ['k', 'uz/k', 'en/k'].forEach(d => fs.rmSync(path.join(ROOT, d), { recursive: true, force: true }));
  for (const [f, text] of out) { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
  console.log('Страниц создано: ' + (out.size - 3));
}
module.exports = { build };
