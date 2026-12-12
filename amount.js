/* Страница «Число / сумма прописью»: бланк с результатом, формулировки для документов, разбор по разрядам, список сумм.
   Сами слова составляет words.js; здесь только расчёт копеек, НДС и предоплаты и вывод на экран. */
(function () {
  const K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;
  const CURS = [['uzs', 'UZS', 'сум'], ['usd', 'USD', '$'], ['eur', 'EUR', '€'], ['rub', 'RUB', '₽'], ['kzt', 'KZT', '₸'], ['cny', 'CNY', '¥']];
  const LANGS = [['ru', 'Рус', 'ru-RU'], ['uz', 'Õzb', 'uz-UZ'], ['cyr', 'Ўзб', 'uz-UZ'], ['en', 'Eng', 'en-US']];
  const NAMES = { ru: 'Русский', uz: 'Õzbekça', cyr: 'Ўзбекча', en: 'English' };
  const PRESETS = ['100000', '1000000', '1250000.50', '5000000', '12500000', '100000000'];
  const HKEY = 'amount:hist';

  /* ───── деньги считаем в тийинах целыми числами, без дробной погрешности ───── */
  function toCents(text) {
    const m = /^(\d{1,15})(?:\.(\d*))?$/.exec(String(text).replace(/\s/g, '').replace(',', '.'));
    if (!m) return null;
    const f = (m[2] || '') + '000';
    return BigInt(m[1]) * 100n + BigInt(f.slice(0, 2)) + (f[2] >= '5' ? 1n : 0n);
  }
  const str = c => `${c / 100n}.${String(c % 100n).padStart(2, '0')}`;
  const digits = (c, lang) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU').format(c / 100n) + (lang === 'en' ? '.' : ',') + String(c % 100n).padStart(2, '0');
  /* НДС: 'incl' — уже сидит в сумме, 'add' — начисляется сверху */
  function vat(cents, mode, rate) {
    if (mode === 'none' || !(rate > 0)) return { total: cents, tax: 0n };
    const r = BigInt(Math.round(rate * 100));
    if (mode === 'incl') return { total: cents, tax: (cents * r + (10000n + r) / 2n) / (10000n + r) };
    const tax = (cents * r + 5000n) / 10000n;
    return { total: cents + tax, tax };
  }
  function split(cents, share) {
    const p = BigInt(Math.round(Math.min(Math.max(share || 0, 0), 100) * 100)), first = (cents * p + 5000n) / 10000n;
    return [first, cents - first];
  }

  const raw = (value, cur, lang) => {
    const r = window.numToWords(value, cur);
    if (r.error) return null;
    return lang === 'cyr' ? K.toCyrillic(r.uzOld) : r[lang];
  };
  const recase = (s, mode) => (mode === 'upper' ? s.toUpperCase() : mode === 'lower' ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  /* words — сумма словами; contract — «543,00 (Пятьсот сорок три) сума 00 тийинов» */
  function say(cents, o) {
    const value = str(cents), lang = o.lang;
    let full = raw(value, o.cur, lang);
    if (full === null) return null;
    const whole = raw(String(cents / 100n), 'none', lang);
    if (o.cur === 'none') return { words: recase(full, o.kase), contract: `${digits(cents, lang).replace(/[,.]00$/, '')} (${recase(full, o.kase)})`, digits: digits(cents, lang).replace(/[,.]00$/, '') };
    let tail = full.slice(whole.length);
    if (o.minorWords) {
      const n = Number(cents % 100n), mm = String(n).padStart(2, '0'), at = tail.lastIndexOf(` ${mm} `);
      let w = n ? raw(String(n), 'none', lang) : lang === 'ru' ? 'ноль' : lang === 'en' ? 'zero' : lang === 'cyr' ? 'нол' : 'nol';
      w = w.charAt(0).toLowerCase() + w.slice(1);
      if (lang === 'ru' && o.cur === 'rub') w = w.replace(/один$/, 'одна').replace(/два$/, 'две');
      if (at >= 0) tail = tail.slice(0, at) + ` ${w} ` + tail.slice(at + mm.length + 2);
    }
    const words = o.kase === 'upper' ? (whole + tail).toUpperCase() : recase(whole + tail, o.kase);
    return { words, contract: `${digits(cents, lang)} (${recase(whole, o.kase)})${o.kase === 'upper' ? tail.toUpperCase() : tail}`, digits: digits(cents, lang) };
  }
  const TAX = { ru: ['в том числе НДС', 'без НДС'], uz: ['şu jumladan QQS', 'QQSsiz'], cyr: ['шу жумладан ҚҚС', 'ҚҚСсиз'], en: ['including VAT', 'VAT not included'] };
  /* фразы для документов */
  function phrases(cents, o) {
    const v = vat(cents, o.vat, o.rate), total = say(v.total, o);
    if (!total) return null;
    const T = TAX[o.lang], tax = v.tax ? `, ${T[0]} ${o.rate}% — ${say(v.tax, o).contract}` : '';
    const lead = { ru: ['Всего к оплате: ', 'Получено: '], uz: ['Jami tõlovga: ', 'Olindi: '], cyr: ['Жами тўловга: ', 'Олинди: '], en: ['Total due: ', 'Received: '] }[o.lang];
    return { total, tax: v.tax, sum: v.total, list: [['Для договора', total.contract + tax], ['Для счёта и накладной', lead[0] + total.contract + tax + (v.tax ? '' : `, ${T[1]}`)], ['Для расписки', lead[1] + total.contract + '.']] };
  }
  /* разбор по разрядам: триллионы … тийины */
  const RANKS = ['единицы', 'тысячи', 'миллионы', 'миллиарды', 'триллионы'];
  function ranks(cents, o) {
    const out = [];
    let big = cents / 100n;
    for (let i = 0; i < 5 && (big > 0n || !i); i++, big /= 1000n) {
      const g = big % 1000n;
      if (g || !(cents / 100n)) out.unshift({ n: String(g), name: RANKS[i], words: raw(String(g * 1000n ** BigInt(i)), 'none', o.lang) || '' });
    }
    if (o.cur !== 'none') { const m = cents % 100n; out.push({ n: String(m).padStart(2, '0'), name: 'тийины', words: m ? raw(String(m), 'none', o.lang) : '—' }); }
    return out;
  }

  /* ───────────── экран ───────────── */
  const readHist = () => { try { const h = JSON.parse(localStorage.getItem(HKEY)); return Array.isArray(h) ? h.filter(x => typeof x === 'string').slice(0, 4) : []; } catch { return []; } };
  const remember = value => { try { localStorage.setItem(HKEY, JSON.stringify([value, ...readHist().filter(x => x !== value)].slice(0, 4))); } catch { /* переполнено */ } };
  const group = s => { const [a, ...b] = String(s).replace(/[^\d.,-]/g, '').replace(/,/g, '.').split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b.length ? '.' + b.join('').slice(0, 3) : ''); };

  function open(view, init) {
    const o = { cur: CURS.some(c => c[0] === init.cur) || init.cur === 'none' ? init.cur : 'uzs', lang: LANGS.some(l => l[0] === init.lang) ? init.lang : window.AppAPI.lang(), kase: 'first', vat: 'none', rate: 12, share: 0, minorWords: false };
    const root = el('div', 'am'), sheet = el('section', 'am-sheet'), side = el('div', 'am-side'), main = el('div', 'am-main'), cols = el('div', 'am-cols');
    const input = el('input', 'am-input'); input.type = 'text'; input.inputMode = 'decimal'; input.autocomplete = 'off'; input.maxLength = 24; input.value = group(init.n != null ? init.n : '1250000.50'); input.setAttribute('aria-label', tr('Сумма'));
    const copy = text => { remember(input.value.replace(/\s/g, '')); K.copy(text); drawQuick(); };
    const btn = (label, fn, cls) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), esc(tr(label))); b.type = 'button'; b.onclick = fn; return b; };
    const label = text => el('p', 'am-l', esc(tr(text)));
    /* ряд кнопок-переключателей: выбрана одна */
    function seg(cls, items, get, set) {
      const g = el('div', cls); g.setAttribute('role', 'group');
      const paint = () => [...g.children].forEach((b, i) => b.setAttribute('aria-pressed', items[i][0] === get()));
      items.forEach(([v, html]) => { const b = el('button', '', html); b.type = 'button'; b.onclick = () => { set(v); paint(); draw(); }; g.append(b); });
      g.paint = paint; paint(); return g;
    }

    const quick = el('div', 'am-quick');
    const set = v => { input.value = group(v); draw(); };
    function drawQuick() {
      quick.innerHTML = '';
      const chip = (text, fn, cls) => { const b = el('button', cls || '', esc(text)); b.type = 'button'; b.onclick = fn; quick.append(b); };
      chip('+000', () => { const [a, b] = input.value.split('.'); set((a || '1').replace(/\s/g, '') + '000' + (b != null ? '.' + b : '')); }, 'on');
      const hist = readHist();
      hist.forEach(v => chip('🕘 ' + group(v), () => set(v)));
      PRESETS.filter(v => !hist.includes(v)).forEach(v => chip(group(v), () => set(v)));
    }
    const curSeg = seg('am-chips', [...CURS.map(([v, code, sign]) => [v, `<b>${code}</b> ${sign}`]), ['none', esc(tr('Просто число'))]], () => o.cur, v => { o.cur = v; });
    const langSeg = seg('am-seg', LANGS.map(([v, n]) => [v, n]), () => o.lang, v => { o.lang = v; });
    const caseSeg = seg('am-seg', [['first', 'Аа'], ['lower', 'аа'], ['upper', 'АА']], () => o.kase, v => { o.kase = v; });
    const vatSeg = seg('am-seg', [['none', esc(tr('Без НДС'))], ['incl', esc(tr('В сумме'))], ['add', esc(tr('Сверху'))]], () => o.vat, v => { o.vat = v; });
    const num = (value, max, fn) => { const i = el('input'); i.type = 'number'; i.min = 0; i.max = max; i.step = 'any'; i.value = value || ''; i.placeholder = '0'; i.oninput = () => { fn(Math.min(Math.max(+i.value || 0, 0), max)); draw(); }; return i; };
    const rate = K.field('Ставка НДС, %', num(o.rate, 100, v => { o.rate = v; })), share = K.field('Предоплата, %', num(0, 100, v => { o.share = v; }));
    const minor = K.check('Тийины словами', false); minor.classList.add('am-switch'); minor.box.onchange = () => { o.minorWords = minor.box.checked; draw(); };

    const clear = el('button', 'am-x', '✕'); clear.type = 'button'; clear.title = tr('Очистить'); clear.setAttribute('aria-label', clear.title); clear.onclick = () => { set(''); input.focus(); };
    const amountBox = el('div', 'am-field'); amountBox.append(input, clear);
    input.oninput = () => { const end = input.value.length - input.selectionStart; input.value = group(input.value); const at = Math.max(input.value.length - end, 0); input.setSelectionRange(at, at); draw(); };

    const card = (title, ...nodes) => { const c = el('section', 'panel am-card'); if (title) c.append(el('h2', '', esc(tr(title)))); c.append(...nodes); return c; };
    const first = card('', label('Сумма'), amountBox, el('p', 'hint', esc(tr('Дробная часть — после запятой или точки'))), label('Быстрый ввод'), quick);
    const second = card('', label('Валюта'), curSeg, label('Язык'), langSeg, label('Буквы'), caseSeg, label('НДС'), vatSeg, K.grid(rate, share), minor);
    side.append(first, second);

    const out = el('div', 'am-out'), rankBox = el('div', 'am-ranks'), allBox = el('div', 'am-list');
    const line = (title, text) => { const r = el('div', 'am-row'), t = el('div'); t.append(el('small', '', esc(tr(title))), el('p', '', esc(text))); r.append(t, btn('📋 Копировать', () => copy(text))); return r; };

    /* список сумм: по одной в строке */
    const bulk = el('textarea', 'tlarea'); bulk.rows = 5; bulk.placeholder = '150000\n2 500 000,75'; bulk.setAttribute('aria-label', tr('Список сумм'));
    const bulkOut = el('div', 'am-list');
    const bulkRows = () => bulk.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 500).map(x => { const c = toCents(x.replace(/[^\d.,\s]/g, '')), p = c === null ? null : say(c, o); return { src: x, digits: p ? p.digits : x, words: p ? p.words : '' }; });
    function drawBulk() { bulkOut.innerHTML = ''; bulkRows().slice(0, 50).forEach(r => bulkOut.append(r.words ? line(r.digits, r.words) : el('p', 'hint', '⚠ ' + esc(r.src)))); }
    bulk.oninput = drawBulk;
    const csv = () => '﻿' + bulkRows().map(r => [r.digits, r.words].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const bulkBox = el('details', 'panel am-card'); bulkBox.append(el('summary', '', esc(tr('Сразу несколько сумм'))), el('p', 'hint', esc(tr('По одной сумме в строке: для ведомости, счетов или прайса'))), bulk, K.row(btn('📋 Копировать всё', () => copy(bulkRows().map(r => `${r.digits} — ${r.words}`).join('\n')), 'pr'), btn('💾 Скачать таблицу', () => K.download(new Blob([csv()], { type: 'text/csv;charset=utf-8' }), 'summy.csv'))), bulkOut);

    function draw() {
      sheet.innerHTML = ''; out.innerHTML = ''; rankBox.innerHTML = ''; allBox.innerHTML = '';
      rate.hidden = o.vat === 'none'; share.hidden = o.cur === 'none';
      drawBulk();
      const cents = toCents(input.value), p = cents === null || o.cur === 'none' ? null : phrases(cents, o);
      const n = o.cur === 'none' ? window.numToWords(input.value, 'none') : null;
      const total = o.cur === 'none' ? (n && !n.error ? { words: recase(o.lang === 'cyr' ? K.toCyrillic(n.uzOld) : n[o.lang], o.kase), digits: n.digits } : null) : p && p.total;
      rankCard.hidden = docCard.hidden = allCard.hidden = !total;
      if (!total) { sheet.append(el('p', 'am-empty', esc(tr('Введите сумму, например 1250000.50')))); return; }
      const code = o.cur === 'none' ? '' : ' ' + o.cur.toUpperCase();
      const words = el('p', 'am-words', esc(total.words)), locale = LANGS.find(l => l[0] === o.lang)[2];
      const acts = el('div', 'dtrow');
      acts.append(btn('📋 Копировать', () => copy(total.words), 'pr'), btn('🧾 Копировать с цифрами', () => copy(total.contract || `${total.digits} (${total.words})`)));
      if (window.speechSynthesis) acts.append(btn('🔊 Прочитать вслух', () => { window.speechSynthesis.cancel(); const u = new window.SpeechSynthesisUtterance(total.words); u.lang = locale; window.speechSynthesis.speak(u); }));
      acts.append(btn('🔗 Ссылка на расчёт', () => copy(location.origin + location.pathname + '#/num2words?' + new URLSearchParams({ n: input.value.replace(/\s/g, ''), cur: o.cur, lang: o.lang }))),
        btn('💾 Скачать', () => K.download(new Blob([(p ? p.list.map(([t, v]) => `${tr(t)}:\n${v}`).join('\n\n') : `${total.digits}\n${total.words}`) + '\n'], { type: 'text/plain;charset=utf-8' }), 'summa.txt')));
      sheet.append(el('div', 'am-top', `<span>${esc(tr('Сумма прописью'))}</span><b>${esc(total.digits + code)}</b>`), words, acts);
      if (!p) { docCard.hidden = allCard.hidden = true; }
      if (p) {
        p.list.forEach(([t, v]) => out.append(line(t, v)));
        if (o.share > 0) { const [a, b] = split(p.sum, o.share); out.append(line(`${tr('Предоплата')} ${o.share}%`, say(a, o).contract), line('Остаток', say(b, o).contract)); }
        LANGS.forEach(([id]) => { const s = say(p.sum, { ...o, lang: id }); allBox.append(line(NAMES[id], s.contract)); });
      }
      const c = p ? p.sum : toCents(String(input.value).replace('-', ''));
      if (c !== null) ranks(c, o).forEach(r => rankBox.append(el('div', '', `<b>${esc(r.n)}</b><small>${esc(tr(r.name))}</small><span>${esc(r.words)}</span>`)));
    }

    const docCard = card('Готовые формулировки', out), rankCard = card('Разбор по разрядам', el('p', 'hint', esc(tr('Проверьте, что цифры и слова совпадают'))), rankBox), allCard = card('Сразу на всех языках', allBox);
    main.append(docCard, rankCard, allCard, bulkBox);
    cols.append(side, main); root.append(sheet, cols); view.append(root);
    input.addEventListener('change', () => { if (toCents(input.value) !== null) { remember(input.value.replace(/\s/g, '')); drawQuick(); } });
    drawQuick(); draw();
  }

  K.words({
    'Сумма': 'Summa', 'Быстрый ввод': 'Tez kiritiş', 'Дробная часть — после запятой или точки': 'Kasr qismi — vergul yoki nuqtadan keyin', 'Валюта': 'Valyuta', 'Язык': 'Til', 'Буквы': 'Harflar', 'НДС': 'QQS', 'Без НДС': 'QQSsiz', 'В сумме': 'Summa içida', 'Сверху': 'Ustiga', 'Ставка НДС, %': 'QQS stavkasi, %', 'Предоплата, %': 'Oldindan tõlov, %', 'Тийины словами': 'Tiyinlar sõz bilan', 'Просто число': 'Oddiy son',
    'Очистить': 'Tozalaş', 'Сумма прописью': 'Summa sõz bilan', '📋 Копировать': '📋 Nusxalaş', '🧾 Копировать с цифрами': '🧾 Raqam bilan nusxalaş', '🔊 Прочитать вслух': '🔊 Ovoz çiqarib õqiş', '🔗 Ссылка на расчёт': '🔗 Hisob havolasi', '💾 Скачать': '💾 Yuklab oliş', 'Введите сумму, например 1250000.50': 'Summani kiriting, masalan 1250000.50',
    'Готовые формулировки': 'Tayyor iboralar', 'Для договора': 'Şartnoma uçun', 'Для счёта и накладной': 'Hisob-faktura va yuk xati uçun', 'Для расписки': 'Tilxat uçun', 'Предоплата': 'Oldindan tõlov', 'Остаток': 'Qoldiq', 'Разбор по разрядам': 'Xonalar bõyiça', 'Проверьте, что цифры и слова совпадают': 'Raqam va sõzlar mos kelişini tekşiring', 'Сразу на всех языках': 'Barça tillarda', 'единицы': 'birliklar', 'тысячи': 'minglar', 'миллионы': 'millionlar', 'миллиарды': 'milliardlar', 'триллионы': 'trillionlar', 'тийины': 'tiyinlar',
    'Сразу несколько сумм': 'Bir neça summa birdan', 'По одной сумме в строке: для ведомости, счетов или прайса': 'Har qatorga bitta summa: vedomost, hisob yoki prays uçun', 'Список сумм': 'Summalar rõyxati', '📋 Копировать всё': '📋 Hammasini nusxalaş', '💾 Скачать таблицу': '💾 Jadvalni yuklab oliş',
  });

  window.Amount = { open, toCents, vat, split, say, phrases, ranks };
})();
