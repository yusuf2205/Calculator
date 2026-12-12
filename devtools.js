/* Раздел «Разработчикам»: JSON, Base64, URL, UUID, хэши, пароли, регулярные выражения, цвета, время Unix.
   Всё считается на устройстве, ничего никуда не отправляется. Чистые функции — в window.DevKit (их проверяют тесты). */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, note, field, input, area, select, check, grid, copy, register, words } = K;
  const CAT = 'dev';

  /* ───── JSON ───── */
  function jsonFormat(text, mode, indent) {
    const t = String(text || '').trim();
    if (!t) return { out: '' };
    let v;
    try { v = JSON.parse(t); } catch (e) {
      const m = /position (\d+)/.exec(e.message || ''), pos = m ? +m[1] : -1;
      let at = '';
      if (pos >= 0) { const before = t.slice(0, pos).split('\n'); at = (before.length) + ':' + (before[before.length - 1].length + 1); }
      return { error: e.message || 'JSON', at };
    }
    const sortKeys = o => (Array.isArray(o) ? o.map(sortKeys) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])])) : o);
    if (mode === 'sort') v = sortKeys(v);
    return { out: mode === 'min' ? JSON.stringify(v) : JSON.stringify(v, null, indent === 'tab' ? '\t' : +indent || 2) };
  }

  /* ───── Base64 / URL ───── */
  const b64enc = (s, urlSafe) => {
    const bytes = new TextEncoder().encode(String(s)); let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
    const r = btoa(bin); return urlSafe ? r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : r;
  };
  function b64dec(s) {
    let t = String(s).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t) || t.length % 4 === 1) return { error: 1 };
    while (t.length % 4) t += '=';
    try { const bin = atob(t), bytes = Uint8Array.from(bin, c => c.charCodeAt(0)); return { out: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }; } catch { return { error: 1 }; }
  }
  function urlDec(s, whole) { try { return { out: (whole ? decodeURI : decodeURIComponent)(String(s)) }; } catch { return { error: 1 }; } }

  /* ───── хэши ───── */
  function md5(str) {
    const bytes = new TextEncoder().encode(String(str)), n = bytes.length;
    const K32 = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
    const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const len = (((n + 8) >> 6) + 1) << 6, buf = new Uint8Array(len); buf.set(bytes); buf[n] = 0x80;
    const dv = new DataView(buf.buffer); dv.setUint32(len - 8, (n * 8) >>> 0, true); dv.setUint32(len - 4, Math.floor(n / 536870912), true);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let o = 0; o < len; o += 64) {
      const M = Array.from({ length: 16 }, (_, i) => dv.getUint32(o + i * 4, true));
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; } else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K32[i] + M[g]) >>> 0; A = D; D = C; C = B;
        const s = S[(i >> 4) * 4 + (i % 4)]; B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const out = new DataView(new ArrayBuffer(16)); [a0, b0, c0, d0].forEach((v, i) => out.setUint32(i * 4, v, true));
    return [...new Uint8Array(out.buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function digest(algo, text) {
    if (algo === 'MD5') return md5(text);
    const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(String(text)));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /* ───── пароли: случайные числа без перекоса ───── */
  function randInt(max) {
    const lim = Math.floor(4294967296 / max) * max, a = new Uint32Array(1);
    do { crypto.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % max;
  }
  const SETS = { lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digits: '23456789', symbols: '!@#$%^&*-_=+?' };
  const SETS_ALL = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*-_=+?' };
  function genPassword(o, rnd) {
    rnd = rnd || randInt;
    const sets = (o.noAmbiguous ? SETS : SETS_ALL), kinds = ['lower', 'upper', 'digits', 'symbols'].filter(k => o[k]);
    const len = Math.max(4, Math.min(128, +o.length || 16));
    if (!kinds.length) return { error: 'Выберите хотя бы один вид знаков' };
    const pool = kinds.map(k => sets[k]).join('');
    const out = kinds.map(k => sets[k][rnd(sets[k].length)]);          /* по одному знаку каждого вида */
    while (out.length < len) out.push(pool[rnd(pool.length)]);
    for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return { out: out.join(''), bits: Math.round(len * Math.log2(pool.length)) };
  }

  /* ───── UUID ───── */
  function uuid4() {
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  /* UUID v7: время в миллисекундах + случайные биты, удобен для ключей в базе */
  function uuid7(now) {
    const b = crypto.getRandomValues(new Uint8Array(16)); let t = BigInt(now == null ? Date.now() : now);
    for (let i = 5; i >= 0; i--) { b[i] = Number(t & 255n); t >>= 8n; }
    b[6] = (b[6] & 15) | 112; b[8] = (b[8] & 63) | 128;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /* ───── цвета ───── */
  function colorParse(s) {
    const t = String(s || '').trim().toLowerCase();
    let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t);
    if (m) { let h = m[1]; if (h.length === 3) h = h.replace(/./g, '$&$&'); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) }; }
    m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+[\d.]+%?)?\s*\)$/.exec(t);
    if (m && [m[1], m[2], m[3]].every(x => +x <= 255)) return { r: +m[1], g: +m[2], b: +m[3] };
    m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+[\d.]+%?)?\s*\)$/.exec(t);
    if (m && +m[2] <= 100 && +m[3] <= 100) {
      const h = ((+m[1] % 360) + 360) % 360, s2 = +m[2] / 100, l = +m[3] / 100, a = s2 * Math.min(l, 1 - l);
      const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
      return { r: f(0), g: f(8), b: f(4) };
    }
    return null;
  }
  function colorOut(c) {
    const hex = '#' + [c.r, c.g, c.b].map(x => x.toString(16).padStart(2, '0')).join('');
    const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    return { hex, rgb: `rgb(${c.r}, ${c.g}, ${c.b})`, hsl: `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)` };
  }

  /* ───── время Unix ───── */
  function tsFromInput(s) {
    const t = String(s || '').trim();
    if (!t) return null;
    if (/^-?\d+(\.\d+)?$/.test(t)) { const n = +t; const ms = Math.abs(n) >= 1e11 ? n : n * 1000; const d = new Date(ms); return isNaN(d) ? null : d; }
    const d = new Date(t); return isNaN(d) ? null : d;
  }
  const tsOut = d => ({ sec: Math.floor(d.getTime() / 1000), ms: d.getTime(), iso: d.toISOString(), utc: d.toUTCString() });

  /* ───── регулярные выражения ───── */
  function regexRun(pattern, flags, text) {
    if (!pattern) return { matches: [] };
    let re; try { re = new RegExp(pattern, (flags || '').replace(/[^dgimsuy]/g, '').replace(/(.)(?=.*\1)/g, '') .replace('g', '') + 'g'); } catch (e) { return { error: e.message }; }
    const matches = []; let m, guard = 0;
    while ((m = re.exec(text)) && guard++ < 1000) {
      matches.push({ text: m[0], index: m.index, groups: m.slice(1), named: m.groups ? { ...m.groups } : null });
      if (m[0] === '') re.lastIndex++;
    }
    return { matches };
  }

  /* ───── регистры слов ───── */
  function caseWords(s) { return String(s).replace(/([a-zа-яё\d])([A-ZА-ЯЁ])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean); }
  const CASE_FORMS = {
    camel: w => w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join(''),
    pascal: w => w.map(x => x[0].toUpperCase() + x.slice(1).toLowerCase()).join(''),
    snake: w => w.map(x => x.toLowerCase()).join('_'),
    kebab: w => w.map(x => x.toLowerCase()).join('-'),
    constant: w => w.map(x => x.toUpperCase()).join('_'),
  };

  window.DevKit = { jsonFormat, b64enc, b64dec, urlDec, md5, digest, randInt, genPassword, uuid4, uuid7, colorParse, colorOut, tsFromInput, tsOut, regexRun, caseWords, CASE_FORMS };

  /* ───── интерфейс ───── */
  const out = (ph, rows) => { const a = area(rows || 8, ph); a.readOnly = true; return a; };
  const copyBar = get => row(btn('📋 Копировать', () => copy(get()), 'pr'));

  register('dev-json', 'JSON: форматирование и проверка', 'Красиво оформит, сожмёт или отсортирует JSON и укажет место ошибки', 'json форматировать проверить валидатор минимизировать сортировка ключей разработчик', box => {
    const src = area(10, 'Вставьте JSON'), res = out('', 10), st = el('p', 'hint');
    const mode = select([['pretty', 'Красиво'], ['min', 'Сжать в одну строку'], ['sort', 'Красиво и по алфавиту ключей']], 'pretty');
    const ind = select([['2', '2 пробела'], ['4', '4 пробела'], ['tab', 'Табуляция']], '2');
    const run = () => {
      const r = DevKit.jsonFormat(src.value, mode.value, ind.value);
      if (r.error) { res.value = ''; st.textContent = tr('Ошибка в JSON') + ': ' + r.error + (r.at ? ' (' + tr('строка:знак') + ' ' + r.at + ')' : ''); st.style.color = '#dc2626'; } else { res.value = r.out; st.style.color = ''; st.textContent = src.value.trim() ? tr('JSON корректный') + ' · ' + res.value.length + ' ' + tr('знаков') : ''; }
    };
    src.oninput = mode.onchange = ind.onchange = run;
    box.append(grid(field('Вид', mode), field('Отступ', ind)), field('JSON', src), st, field('Результат', res), copyBar(() => res.value));
  }, CAT);

  register('dev-base64', 'Base64: кодирование и декодирование', 'Текст в Base64 и обратно, с русскими буквами (UTF-8) и вариантом для URL', 'base64 кодировать декодировать баз64 utf-8 разработчик', box => {
    const src = area(6, 'Вставьте текст'), res = out('', 6), st = el('p', 'hint');
    const dir = select([['enc', 'Текст → Base64'], ['dec', 'Base64 → текст']], 'enc'), safe = check('Вариант для URL (- и _ вместо + и /)', false);
    const run = () => {
      st.textContent = ''; if (!src.value) { res.value = ''; return; }
      if (dir.value === 'enc') res.value = b64enc(src.value, safe.box.checked);
      else { const r = b64dec(src.value); if (r.error) { res.value = ''; st.textContent = tr('Это не похоже на корректный Base64'); } else res.value = r.out; }
    };
    src.oninput = dir.onchange = safe.box.onchange = run;
    box.append(field('Направление', dir), field('Текст', src), safe, field('Результат', res), copyBar(() => res.value), st);
  }, CAT);

  register('dev-url', 'URL: кодирование и декодирование', 'Превращает «привет мир» в %D0%BF… и обратно', 'url кодировать декодировать percent encoding ссылка параметры разработчик', box => {
    const src = area(5, 'Вставьте текст или ссылку'), res = out('', 5), st = el('p', 'hint');
    const dir = select([['enc', 'Кодировать'], ['dec', 'Декодировать']], 'enc'), whole = check('Это целая ссылка (не трогать : / ? & =)', false);
    const run = () => {
      st.textContent = ''; if (!src.value) { res.value = ''; return; }
      if (dir.value === 'enc') res.value = (whole.box.checked ? encodeURI : encodeURIComponent)(src.value);
      else { const r = DevKit.urlDec(src.value, whole.box.checked); if (r.error) { res.value = ''; st.textContent = tr('Некорректная последовательность %…'); } else res.value = r.out; }
    };
    src.oninput = dir.onchange = whole.box.onchange = run;
    box.append(field('Направление', dir), field('Текст', src), whole, field('Результат', res), copyBar(() => res.value), st);
  }, CAT);

  register('dev-uuid', 'Генератор UUID', 'Случайные UUID v4 и v7 — пачкой, в нижнем или верхнем регистре', 'uuid guid генератор идентификатор уникальный разработчик', box => {
    const ver = select([['4', 'v4 — случайный'], ['7', 'v7 — со временем (удобен для баз данных)']], '4');
    const cnt = input('5', '', 3); cnt.inputMode = 'numeric';
    const up = check('ЗАГЛАВНЫЕ буквы', false), nodash = check('Без дефисов', false), res = out('', 8);
    const run = () => {
      const n = Math.max(1, Math.min(500, parseInt(cnt.value, 10) || 1)), a = [];
      for (let i = 0; i < n; i++) { let u = ver.value === '7' ? uuid7() : uuid4(); if (nodash.box.checked) u = u.replace(/-/g, ''); a.push(up.box.checked ? u.toUpperCase() : u); }
      res.value = a.join('\n');
    };
    box.append(grid(field('Версия', ver), field('Сколько (до 500)', cnt)), up, nodash, row(btn('🎲 Сгенерировать', run, 'pr')), field('Результат', res), copyBar(() => res.value));
    run();
  }, CAT);

  register('dev-hash', 'Хэш: MD5, SHA-1, SHA-256, SHA-512', 'Контрольная сумма текста — сразу по всем алгоритмам', 'хэш хеш md5 sha1 sha256 sha512 контрольная сумма hash разработчик', box => {
    const src = area(5, 'Вставьте текст'), tbl = el('div', 'dthash');
    const ALGS = [['MD5', 'MD5'], ['SHA-1', 'SHA-1'], ['SHA-256', 'SHA-256'], ['SHA-384', 'SHA-384'], ['SHA-512', 'SHA-512']];
    let seq = 0;
    const run = async () => {
      const my = ++seq, t = src.value; tbl.innerHTML = '';
      for (const [a, label] of ALGS) {
        let h; try { h = await digest(a, t); } catch { h = '—'; }
        if (my !== seq) return;
        const r = el('div', 'dtrow2'); r.append(el('b', '', label), el('code', '', esc(h)), btn('📋', () => copy(h)));
        tbl.append(r);
      }
    };
    src.oninput = run; run();
    box.append(field('Текст', src), tbl, note('Хэш нельзя «расшифровать». MD5 и SHA-1 устарели для защиты паролей — подойдут для проверки файлов и сравнения.'));
  }, CAT);

  register('dev-password', 'Генератор паролей', 'Надёжные случайные пароли нужной длины — на вашем устройстве', 'пароль генератор надёжный случайный password parol разработчик', box => {
    const len = input('16', '', 3); len.inputMode = 'numeric';
    const opt = { lower: check('Строчные a–z', true), upper: check('Заглавные A–Z', true), digits: check('Цифры 0–9', true), symbols: check('Символы !@#$…', true), noAmbiguous: check('Без похожих знаков (0/O, 1/l/I)', true) };
    const res = el('input', 'tlpass'); res.type = 'text'; res.readOnly = true; const st = el('p', 'hint');
    const run = () => {
      const r = DevKit.genPassword({ length: len.value, lower: opt.lower.box.checked, upper: opt.upper.box.checked, digits: opt.digits.box.checked, symbols: opt.symbols.box.checked, noAmbiguous: opt.noAmbiguous.box.checked });
      if (r.error) { res.value = ''; st.textContent = tr(r.error); return; }
      res.value = r.out; st.textContent = tr('Стойкость') + ': ~' + r.bits + ' ' + tr('бит') + ' — ' + tr(r.bits >= 100 ? 'очень надёжный' : r.bits >= 70 ? 'надёжный' : r.bits >= 50 ? 'средний' : 'слабый');
    };
    Object.values(opt).forEach(o => { o.box.onchange = run; }); len.oninput = run;
    box.append(field('Длина (4–128)', len), el('div', 'tlchecks'), res, st, row(btn('🎲 Новый пароль', run, 'pr'), btn('📋 Копировать', () => copy(res.value))), note('Пароль создаётся браузером и нигде не сохраняется и не передаётся.'));
    box.querySelector('.tlchecks').append(...Object.values(opt));
    run();
  }, CAT);

  register('dev-regex', 'Проверка регулярных выражений', 'Введите шаблон и текст — увидите совпадения и группы', 'regex регулярное выражение шаблон проверка совпадения regexp разработчик', box => {
    const pat = input('', 'Шаблон, например \\d{3}-\\d{2}', 500), fl = input('i', 'Флаги', 8), src = area(6, 'Текст для проверки'), res = el('div', 'dtres'), st = el('p', 'hint');
    const run = () => {
      res.innerHTML = '';
      const r = DevKit.regexRun(pat.value, fl.value, src.value);
      if (r.error) { st.textContent = tr('Ошибка в выражении') + ': ' + r.error; st.style.color = '#dc2626'; return; }
      st.style.color = ''; st.textContent = pat.value ? tr('Совпадений') + ': ' + r.matches.length : '';
      r.matches.slice(0, 200).forEach((m, i) => {
        const g = m.groups.map((x, j) => '$' + (j + 1) + ' = ' + (x == null ? '—' : x)).join(' · ');
        res.append(el('div', 'dtrow2', '<b>' + (i + 1) + '</b><code>' + esc(m.text === '' ? '(пусто)' : m.text) + '</code><small>' + tr('позиция') + ' ' + m.index + (g ? ' · ' + esc(g) : '') + '</small>'));
      });
    };
    pat.oninput = fl.oninput = src.oninput = run;
    box.append(grid(field('Шаблон', pat), field('Флаги (i, m, s, u)', fl)), field('Текст', src), st, res, note('Работает как JavaScript RegExp. Поиск идёт по всему тексту (флаг g включён всегда).'));
  }, CAT);

  register('dev-color', 'Цвет: HEX, RGB, HSL', 'Переводит цвет между форматами и показывает образец', 'цвет hex rgb hsl конвертер color picker css разработчик', box => {
    const src = input('#0ea5e9', '#0ea5e9, rgb(14,165,233) или hsl(199,89%,48%)', 60), pick = el('input'); pick.type = 'color'; pick.value = '#0ea5e9';
    const sw = el('div', 'dtsw'), res = el('div', 'dtres');
    const run = () => {
      res.innerHTML = ''; const c = DevKit.colorParse(src.value);
      if (!c) { sw.style.background = 'transparent'; res.append(el('p', 'hint', esc(tr('Не удалось разобрать цвет')))); return; }
      const o = DevKit.colorOut(c); sw.style.background = o.hex;
      ['hex', 'rgb', 'hsl'].forEach(k => { const r = el('div', 'dtrow2'); r.append(el('b', '', k.toUpperCase()), el('code', '', esc(o[k])), btn('📋', () => copy(o[k]))); res.append(r); });
    };
    src.oninput = run; pick.oninput = () => { src.value = pick.value; run(); };
    box.append(row(pick, sw), field('Цвет', src), res); run();
  }, CAT);

  register('dev-timestamp', 'Время Unix (timestamp)', 'Секунды и миллисекунды в дату и обратно', 'unix timestamp время эпоха дата секунды миллисекунды разработчик', box => {
    const src = input('', 'Число (секунды или миллисекунды) или дата 2026-12-12 10:30', 40), res = el('div', 'dtres');
    const show = d => {
      res.innerHTML = '';
      if (!d) { if (src.value.trim()) res.append(el('p', 'hint', esc(tr('Не удалось разобрать'))));  return; }
      const o = DevKit.tsOut(d), tz = (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '';
      [['Секунды', o.sec], ['Миллисекунды', o.ms], ['ISO 8601 (UTC)', o.iso], ['UTC', o.utc], ['Ваше время' + (tz ? ' (' + tz + ')' : ''), d.toLocaleString()]].forEach(([k, v]) => { const r = el('div', 'dtrow2'); r.append(el('b', '', esc(tr(k.split(' (')[0]) + (k.includes(' (') ? ' (' + k.split(' (')[1] : ''))), el('code', '', esc(v)), btn('📋', () => copy(String(v)))); res.append(r); });
    };
    src.oninput = () => show(DevKit.tsFromInput(src.value));
    box.append(field('Значение', src), row(btn('⏱ Сейчас', () => { src.value = String(Math.floor(Date.now() / 1000)); show(DevKit.tsFromInput(src.value)); }, 'pr')), res, note('Числа меньше 100 миллиардов считаются секундами, больше — миллисекундами.'));
    src.value = String(Math.floor(Date.now() / 1000)); show(DevKit.tsFromInput(src.value));
  }, CAT);

  register('dev-case', 'camelCase, snake_case, kebab-case', 'Меняет стиль написания имён: переменные, файлы, константы', 'camelcase snake_case kebab pascal constant имена переменных регистр разработчик', box => {
    const src = input('hello world example', 'Например: user first name', 200), res = el('div', 'dtres');
    const run = () => {
      res.innerHTML = ''; const w = DevKit.caseWords(src.value); if (!w.length) return;
      [['camelCase', 'camel'], ['PascalCase', 'pascal'], ['snake_case', 'snake'], ['kebab-case', 'kebab'], ['CONSTANT_CASE', 'constant']].forEach(([label, k]) => { const v = DevKit.CASE_FORMS[k](w); const r = el('div', 'dtrow2'); r.append(el('b', '', label), el('code', '', esc(v)), btn('📋', () => copy(v))); res.append(r); });
    };
    src.oninput = run; box.append(field('Имя или фраза', src), res); run();
  }, CAT);

  words({
    'Разработчикам': 'Dasturchilarga', 'JSON, Base64, UUID, хэши, пароли, регулярные выражения': 'JSON, Base64, UUID, xeshlar, parollar, regulyar ifodalar',
    'JSON: форматирование и проверка': 'JSON: formatlash va tekshirish', 'Красиво оформит, сожмёт или отсортирует JSON и укажет место ошибки': 'JSONni chiroyli qiladi, siqadi yoki saralaydi va xato joyini ko‘rsatadi',
    'Вставьте JSON': 'JSONni qo‘ying', 'Вид': 'Ko‘rinish', 'Красиво': 'Chiroyli', 'Сжать в одну строку': 'Bir qatorga siqish', 'Красиво и по алфавиту ключей': 'Chiroyli, kalitlar alifbo bo‘yicha', 'Отступ': 'Bo‘sh joy', '2 пробела': '2 ta probel', '4 пробела': '4 ta probel', 'Табуляция': 'Tabulyatsiya',
    'Ошибка в JSON': 'JSONda xato', 'строка:знак': 'qator:belgi', 'JSON корректный': 'JSON to‘g‘ri', 'знаков': 'belgi', 'JSON': 'JSON',
    'Base64: кодирование и декодирование': 'Base64: kodlash va dekodlash', 'Текст в Base64 и обратно, с русскими буквами (UTF-8) и вариантом для URL': 'Matnni Base64 ga va qayta (UTF-8, kirill harflar bilan, URL varianti ham)',
    'Текст → Base64': 'Matn → Base64', 'Base64 → текст': 'Base64 → matn', 'Вариант для URL (- и _ вместо + и /)': 'URL varianti (+ va / o‘rniga - va _)', 'Это не похоже на корректный Base64': 'Bu to‘g‘ri Base64 ga o‘xshamaydi', 'Вставьте текст': 'Matnni qo‘ying',
    'URL: кодирование и декодирование': 'URL: kodlash va dekodlash', 'Превращает «привет мир» в %D0%BF… и обратно': '«salom dunyo» ni %-kodga va qayta aylantiradi', 'Вставьте текст или ссылку': 'Matn yoki havolani qo‘ying', 'Кодировать': 'Kodlash', 'Декодировать': 'Dekodlash', 'Это целая ссылка (не трогать : / ? & =)': 'Bu to‘liq havola (: / ? & = ga tegilmasin)', 'Некорректная последовательность %…': 'Noto‘g‘ri % ketma-ketlik',
    'Генератор UUID': 'UUID generatori', 'Случайные UUID v4 и v7 — пачкой, в нижнем или верхнем регистре': 'Tasodifiy UUID v4 va v7 — bir nechta, kichik yoki katta harfda', 'Версия': 'Versiya', 'v4 — случайный': 'v4 — tasodifiy', 'v7 — со временем (удобен для баз данных)': 'v7 — vaqt bilan (bazalar uchun qulay)', 'Сколько (до 500)': 'Nechta (500 gacha)', 'ЗАГЛАВНЫЕ буквы': 'KATTA harflar', 'Без дефисов': 'Defissiz', '🎲 Сгенерировать': '🎲 Yaratish',
    'Хэш: MD5, SHA-1, SHA-256, SHA-512': 'Xesh: MD5, SHA-1, SHA-256, SHA-512', 'Контрольная сумма текста — сразу по всем алгоритмам': 'Matnning nazorat yig‘indisi — barcha algoritmlar bo‘yicha', 'Хэш нельзя «расшифровать». MD5 и SHA-1 устарели для защиты паролей — подойдут для проверки файлов и сравнения.': 'Xeshni «shifrdan chiqarib» bo‘lmaydi. MD5 va SHA-1 parol himoyasi uchun eskirgan — fayl tekshirish va solishtirish uchun yaraydi.',
    'Генератор паролей': 'Parol generatori', 'Надёжные случайные пароли нужной длины — на вашем устройстве': 'Kerakli uzunlikdagi ishonchli tasodifiy parollar — qurilmangizda', 'Длина (4–128)': 'Uzunlik (4–128)', 'Строчные a–z': 'Kichik a–z', 'Заглавные A–Z': 'Katta A–Z', 'Цифры 0–9': 'Raqamlar 0–9', 'Символы !@#$…': 'Belgilar !@#$…', 'Без похожих знаков (0/O, 1/l/I)': 'O‘xshash belgilarsiz (0/O, 1/l/I)', 'Выберите хотя бы один вид знаков': 'Kamida bitta belgi turini tanlang', 'Стойкость': 'Chidamlilik', 'бит': 'bit', 'очень надёжный': 'juda ishonchli', 'надёжный': 'ishonchli', 'средний': 'o‘rtacha', 'слабый': 'kuchsiz', '🎲 Новый пароль': '🎲 Yangi parol', 'Пароль создаётся браузером и нигде не сохраняется и не передаётся.': 'Parolni brauzer yaratadi, u hech qayerda saqlanmaydi va yuborilmaydi.',
    'Проверка регулярных выражений': 'Regulyar ifodalarni tekshirish', 'Введите шаблон и текст — увидите совпадения и группы': 'Shablon va matnni kiriting — moslik va guruhlarni ko‘rasiz', 'Шаблон, например \\d{3}-\\d{2}': 'Shablon, masalan \\d{3}-\\d{2}', 'Флаги': 'Bayroqlar', 'Текст для проверки': 'Tekshiriladigan matn', 'Шаблон': 'Shablon', 'Флаги (i, m, s, u)': 'Bayroqlar (i, m, s, u)', 'Ошибка в выражении': 'Ifodada xato', 'Совпадений': 'Moslik', 'позиция': 'o‘rin', 'Работает как JavaScript RegExp. Поиск идёт по всему тексту (флаг g включён всегда).': 'JavaScript RegExp kabi ishlaydi. Qidiruv butun matn bo‘yicha (g bayrog‘i doim yoqilgan).',
    'Цвет: HEX, RGB, HSL': 'Rang: HEX, RGB, HSL', 'Переводит цвет между форматами и показывает образец': 'Rangni formatlar o‘rtasida o‘giradi va namunani ko‘rsatadi', '#0ea5e9, rgb(14,165,233) или hsl(199,89%,48%)': '#0ea5e9, rgb(14,165,233) yoki hsl(199,89%,48%)', 'Цвет': 'Rang', 'Не удалось разобрать цвет': 'Rangni aniqlab bo‘lmadi',
    'Время Unix (timestamp)': 'Unix vaqti (timestamp)', 'Секунды и миллисекунды в дату и обратно': 'Soniya va millisekundlarni sanaga va qayta aylantirish', 'Число (секунды или миллисекунды) или дата 2026-12-12 10:30': 'Son (soniya yoki millisekund) yoki sana 2026-12-12 10:30', 'Значение': 'Qiymat', '⏱ Сейчас': '⏱ Hozir', 'Не удалось разобрать': 'Aniqlab bo‘lmadi', 'Секунды': 'Soniyalar', 'Миллисекунды': 'Millisekundlar', 'ISO 8601 (UTC)': 'ISO 8601 (UTC)', 'Ваше время': 'Sizning vaqtingiz', 'Числа меньше 100 миллиардов считаются секундами, больше — миллисекундами.': '100 milliarddan kichik sonlar soniya, kattalari millisekund hisoblanadi.',
    'camelCase, snake_case, kebab-case': 'camelCase, snake_case, kebab-case', 'Меняет стиль написания имён: переменные, файлы, константы': 'Nomlar yozilish uslubini o‘zgartiradi: o‘zgaruvchilar, fayllar, konstantalar', 'Имя или фраза': 'Nom yoki ibora', 'Например: user first name': 'Masalan: user first name',
  });
})();
