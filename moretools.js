/* Ещё инструменты: штрихкоды, сравнение текстов, Markdown, CSV ↔ JSON, картинка из Base64, SVG → PNG, Lorem ipsum.
   Всё считается на устройстве. Чистые функции — в window.MoreKit (их проверяют тесты). */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, note, field, input, area, select, check, grid, toast, download, copy, filePick, register, words } = K;

  /* ───── штрихкоды ───── */
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  /* Code 128 (набор B: цифры, латиница, знаки) → список ширин полос, начиная с чёрной */
  function code128(text) {
    const s = String(text); if (!s) return { error: 'Введите данные' };
    const codes = [104]; for (const ch of s) { const c = ch.charCodeAt(0) - 32; if (c < 0 || c > 94) return { error: 'Только латиница, цифры и знаки' }; codes.push(c); }
    let sum = codes[0]; for (let i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103, 106);
    return { widths: codes.map(c => C128[c]).join('').split('').map(Number), codes, text: s };
  }
  const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const EAN_R = EAN_L.map(p => p.split('').map(b => 1 - b).join(''));
  const EAN_G = EAN_R.map(p => p.split('').reverse().join('')); // G — это R, прочитанный задом наперёд
  const EAN_PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const eanCheck = d => { let s = 0; for (let i = 0; i < d.length; i++) s += Number(d[i]) * (i % 2 ? 3 : 1); return (10 - s % 10) % 10; };
  /* EAN-13: 12 или 13 цифр; возвращает строку модулей из 0 и 1 */
  function ean13(text) {
    const t = String(text).replace(/\s/g, ''); if (!/^\d{12,13}$/.test(t)) return { error: 'EAN-13: введите 12 цифр (контрольная считается сама) или 13' };
    const body = t.slice(0, 12), chk = eanCheck(body); if (t.length === 13 && Number(t[12]) !== chk) return { error: 'Контрольная цифра неверна, должна быть ' + chk };
    const d = body + chk, par = EAN_PAR[d[0]]; let m = '101';
    for (let i = 0; i < 6; i++) m += (par[i] === 'L' ? EAN_L : EAN_G)[d[i + 1]];
    m += '01010'; for (let i = 0; i < 6; i++) m += EAN_R[d[i + 7]];
    return { modules: m + '101', digits: d };
  }
  function drawBarcode(kind, text, scale, height) {
    let bars = [], label = text, quiet;
    if (kind === 'ean13') { const r = ean13(text); if (r.error) return r; bars = r.modules.split('').map(Number); label = r.digits; quiet = 11; }
    else { const r = code128(text); if (r.error) return r; r.widths.forEach((w, i) => { for (let k = 0; k < w; k++) bars.push(i % 2 ? 0 : 1); }); quiet = 10; }
    const w = (bars.length + quiet * 2) * scale, h = height + 28, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000';
    bars.forEach((b, i) => { if (b) g.fillRect((quiet + i) * scale, 4, scale, height); });
    g.font = '600 ' + Math.max(12, scale * 6) + 'px monospace'; g.textAlign = 'center'; g.fillText(label, w / 2, height + 22);
    return { canvas: c };
  }

  /* ───── сравнение текстов ───── */
  function diffWords(a, b) {
    const x = String(a).match(/\s+|\S+/g) || [], y = String(b).match(/\s+|\S+/g) || [];
    if (x.length * y.length > 9e6) return { error: 'Тексты слишком большие' };
    const n = x.length, m = y.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0; const push = (t, s) => { const last = out[out.length - 1]; if (last && last.t === t) last.s += s; else out.push({ t, s }); };
    while (i < n && j < m) { if (x[i] === y[j]) { push('=', x[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) push('-', x[i++]); else push('+', y[j++]); }
    while (i < n) push('-', x[i++]); while (j < m) push('+', y[j++]);
    return { parts: out, added: out.filter(p => p.t === '+').reduce((s, p) => s + (p.s.match(/\S+/g) || []).length, 0), removed: out.filter(p => p.t === '-').reduce((s, p) => s + (p.s.match(/\S+/g) || []).length, 0) };
  }

  /* ───── Markdown → HTML ───── */
  const escH = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function inline(s) {
    const codes = []; s = escH(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, '<img src="$2" alt="$1">').replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
      .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => '<strong>' + (a || b) + '</strong>').replace(/(^|[\s(])\*([^*\n]+)\*|(^|[\s(])_([^_\n]+)_/g, (_, p1, a, p2, b) => (p1 || p2) + '<em>' + (a || b) + '</em>').replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + codes[i] + '</code>');
  }
  function markdown(src) {
    const lines = String(src).replace(/\r\n?/g, '\n').split('\n'), out = []; let i = 0;
    const blockStart = l => /^(#{1,6}\s|>|\s*[-*+]\s|\s*\d+\.\s|```|---+\s*$)/.test(l);
    while (i < lines.length) {
      const l = lines[i]; let m;
      if (!l.trim()) { i++; continue; }
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push('<pre><code>' + escH(buf.join('\n')) + '</code></pre>'); continue; }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
      if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) { const buf = []; while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + markdown(buf.join('\n')) + '</blockquote>'); continue; }
      if (/^\s*([-*+]|\d+\.)\s/.test(l)) {
        const ord = /^\s*\d+\./.test(l), items = []; while (i < lines.length && /^\s*([-*+]|\d+\.)\s/.test(lines[i])) items.push('<li>' + inline(lines[i++].replace(/^\s*([-*+]|\d+\.)\s+/, '')) + '</li>');
        out.push((ord ? '<ol>' : '<ul>') + items.join('') + (ord ? '</ol>' : '</ul>')); continue;
      }
      const buf = []; while (i < lines.length && lines[i].trim() && !blockStart(lines[i])) buf.push(lines[i++]); if (!buf.length) buf.push(lines[i++]);
      out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  /* ───── CSV ↔ JSON ───── */
  function parseCsv(text, delim) {
    const rows = []; let row = [], cur = '', q = false; const s = String(text).replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && !cur) q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.length > 1 || r[0] !== '');
  }
  const guessDelim = t => { const l = String(t).split('\n')[0] || ''; return [',', ';', '\t', '|'].map(d => [d, l.split(d).length]).sort((a, b) => b[1] - a[1])[0][0]; };
  const typed = v => (v === '' ? '' : /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v);
  function csvToJson(text, delim, header = true, types = true) {
    const d = delim || guessDelim(text), rows = parseCsv(text, d); if (!rows.length) return { error: 'Пусто' };
    const conv = v => (types ? typed(v) : v);
    if (!header) return { json: JSON.stringify(rows.map(r => r.map(conv)), null, 2), rows: rows.length };
    const head = rows[0].map((h, i) => h || 'col' + (i + 1)); return { json: JSON.stringify(rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, conv(r[i] ?? '')]))), null, 2), rows: rows.length - 1 };
  }
  function jsonToCsv(text, delim = ',', header = true) {
    let data; try { data = JSON.parse(text); } catch { return { error: 'Это не корректный JSON' }; }
    if (!Array.isArray(data)) data = [data]; if (!data.length) return { error: 'Пусто' };
    const cell = v => { if (v == null) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return /["\n\r]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    if (data.every(r => Array.isArray(r))) return { csv: data.map(r => r.map(cell).join(delim)).join('\n'), rows: data.length };
    const keys = []; data.forEach(r => Object.keys(r && typeof r === 'object' ? r : { value: r }).forEach(k => { if (!keys.includes(k)) keys.push(k); }));
    const lines = data.map(r => { const o = r && typeof r === 'object' ? r : { value: r }; return keys.map(k => cell(o[k])).join(delim); });
    return { csv: (header ? [keys.map(cell).join(delim)] : []).concat(lines).join('\n'), rows: data.length };
  }

  /* ───── Lorem ipsum ───── */
  const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
  function lorem(kind, n) {
    n = Math.max(1, Math.min(200, Math.floor(n) || 1)); let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const cap = s => s[0].toUpperCase() + s.slice(1);
    const sentence = first => { const len = 6 + Math.floor(rnd() * 9), w = []; for (let i = 0; i < len; i++) w.push(LOREM[Math.floor(rnd() * LOREM.length)]); if (first) { w[0] = 'lorem'; w[1] = 'ipsum'; } return cap(w.join(' ')) + '.'; };
    if (kind === 'words') { const w = []; for (let i = 0; i < n; i++) w.push(i < 2 ? LOREM[i] : LOREM[Math.floor(rnd() * LOREM.length)]); return cap(w.join(' ')) + '.'; }
    if (kind === 'sentences') return Array.from({ length: n }, (_, i) => sentence(!i)).join(' ');
    return Array.from({ length: n }, (_, p) => Array.from({ length: 4 + Math.floor(rnd() * 3) }, (_, i) => sentence(!p && !i)).join(' ')).join('\n\n');
  }
  window.MoreKit = { code128, ean13, eanCheck, diffWords, markdown, parseCsv, csvToJson, jsonToCsv, lorem, C128 };

  /* ───── страницы ───── */
  const saveCanvas = (c, name) => c.toBlob(b => b && download(b, name), 'image/png');

  register('gen-barcode', 'Генератор штрихкодов', 'Code 128 и EAN-13: штрихкод картинкой для печати или маркетплейса', 'штрихкод баркод code128 ean13 ean генератор товар маркировка barcode shtrix kod', box => {
    const kind = select([['code128', 'Code 128 (любой текст)'], ['ean13', 'EAN-13 (товары)']], 'code128'), text = input('ABC-12345', 'Данные', 60);
    const size = select([['2', 'Мелкий'], ['3', 'Средний'], ['4', 'Крупный']], '3'), out = el('div', 'bcout'), bar = row(), msg = el('p', 'hint');
    let cv = null; const run = () => {
      out.innerHTML = ''; msg.textContent = ''; bar.hidden = true; cv = null; const r = drawBarcode(kind.value, text.value, Number(size.value), 90);
      if (r.error) { if (text.value) msg.textContent = tr(r.error); return; } cv = r.canvas; cv.className = 'bcimg'; out.append(cv); bar.hidden = false;
    };
    kind.onchange = () => { text.value = kind.value === 'ean13' ? '460123456789' : 'ABC-12345'; run(); }; text.oninput = size.onchange = run;
    bar.append(btn('⬇ Скачать PNG', () => cv && saveCanvas(cv, 'barcode.png'), 'pr'));
    box.append(grid(field('Тип', kind), field('Данные', text), field('Размер', size)), msg, out, bar, note('Для EAN-13 хватит 12 цифр, последнюю (контрольную) мы допишем сами.')); run();
  });

  register('tx-diff', 'Сравнение текстов', 'Покажет, что добавлено и что убрано между двумя версиями текста', 'сравнить текст разница различия diff версии сравнение документов matn solishtirish', box => {
    const a = area(8, 'Было'), b = area(8, 'Стало'), out = el('div', 'tldiff'), st = el('p', 'hint');
    const run = () => {
      out.innerHTML = ''; st.textContent = ''; if (!a.value && !b.value) return; const r = diffWords(a.value, b.value); if (r.error) { st.textContent = tr(r.error); return; }
      r.parts.forEach(p => { const n = p.t === '=' ? document.createTextNode(p.s) : el(p.t === '+' ? 'ins' : 'del', '', ''); if (p.t !== '=') n.textContent = p.s; out.append(n); });
      st.textContent = `${tr('Добавлено слов')}: ${r.added} · ${tr('Убрано слов')}: ${r.removed}`;
    };
    a.oninput = b.oninput = run; box.append(grid(field('Было', a), field('Стало', b)), st, out);
  });

  register('dev-markdown', 'Markdown в HTML', 'Пишете Markdown — справа готовый HTML и предпросмотр', 'markdown md html разметка предпросмотр редактор viewer', box => {
    const src = area(12, '# Заголовок\n\nТекст с **жирным** и [ссылкой](https://example.com).\n\n- пункт\n- ещё пункт'), view = el('div', 'mdview'), code = area(8); code.readOnly = true;
    src.value = '# Заголовок\n\nТекст с **жирным**, *курсивом* и [ссылкой](https://example.com).\n\n- первый пункт\n- второй пункт\n\n> Цитата\n\n`код` в строке';
    const run = () => { const h = markdown(src.value); code.value = h; view.innerHTML = h; };
    src.oninput = run; box.append(grid(field('Markdown', src), field('HTML', code)), row(btn('📋 Копировать HTML', () => copy(code.value), 'pr')), field('Предпросмотр', view)); run();
  }, 'dev');

  register('dev-csv-json', 'CSV ↔ JSON', 'Таблица CSV в JSON и обратно: с заголовками, разделителем и типами', 'csv json конвертер таблица excel разделитель точка с запятой tablitsa', box => {
    const mode = select([['c2j', 'CSV → JSON'], ['j2c', 'JSON → CSV']], 'c2j'), delim = select([['auto', 'Определить'], [',', 'Запятая ,'], [';', 'Точка с запятой ;'], ['\t', 'Табуляция'], ['|', 'Черта |']], 'auto');
    const hdr = check('Первая строка — заголовки', true), src = area(9), out = area(9), msg = el('p', 'hint'); out.readOnly = true;
    src.value = 'name,qty,price\nБолт М8,100,450\nГайка М8,250,120';
    const run = () => {
      msg.textContent = ''; const j2c = mode.value === 'j2c', d = delim.value === 'auto' ? (j2c ? ',' : null) : delim.value;
      const r = j2c ? jsonToCsv(src.value, d, hdr.box.checked) : csvToJson(src.value, d, hdr.box.checked, true);
      if (r.error) { out.value = ''; msg.textContent = src.value ? tr(r.error) : ''; return; } out.value = r.json || r.csv; msg.textContent = `${tr('Строк')}: ${r.rows}`;
    };
    mode.onchange = () => { src.value = mode.value === 'j2c' ? '[{"name":"Болт М8","qty":100},{"name":"Гайка М8","qty":250}]' : 'name,qty,price\nБолт М8,100,450\nГайка М8,250,120'; run(); };
    delim.onchange = hdr.box.onchange = src.oninput = run;
    box.append(grid(field('Режим', mode), field('Разделитель', delim)), hdr, grid(field('Исходные данные', src), field('Результат', out)), msg, row(btn('📋 Копировать', () => copy(out.value), 'pr'), btn('⬇ Скачать', () => download(new Blob([out.value], { type: 'text/plain' }), mode.value === 'j2c' ? 'data.csv' : 'data.json')))); run();
  }, 'dev');

  register('dev-base64-img', 'Base64 и картинка', 'Показать картинку из Base64 или превратить файл в Base64 / data URI', 'base64 картинка изображение data uri просмотр кодировать rasm', box => {
    const src = area(7, 'Вставьте Base64 или data:image/png;base64,…'), view = el('div', 'mdview'), msg = el('p', 'hint'), out = area(6); out.readOnly = true;
    const show = () => {
      view.innerHTML = ''; msg.textContent = ''; let t = src.value.trim(); if (!t) return; if (!/^data:/i.test(t)) { const clean = t.replace(/\s/g, ''); const mime = clean.startsWith('iVBOR') ? 'image/png' : clean.startsWith('/9j/') ? 'image/jpeg' : clean.startsWith('R0lGOD') ? 'image/gif' : clean.startsWith('UklGR') ? 'image/webp' : clean.startsWith('PHN2Zy') || clean.startsWith('PD94') ? 'image/svg+xml' : 'image/png'; t = 'data:' + mime + ';base64,' + clean; }
      if (!/^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml|x-icon|avif);/i.test(t)) { msg.textContent = tr('Это не картинка'); return; }
      const i = new Image(); i.alt = ''; i.style.maxWidth = '100%'; i.onload = () => { msg.textContent = `${i.naturalWidth}×${i.naturalHeight}`; }; i.onerror = () => { view.innerHTML = ''; msg.textContent = tr('Не удалось показать картинку: проверьте Base64'); }; i.src = t; view.append(i);
    };
    src.oninput = show;
    box.append(field('Base64 → картинка', src), msg, view, el('hr'), filePick('Выбрать картинку', false, async f => {
      const r = new FileReader(); r.onload = () => { out.value = r.result; src.value = r.result; show(); }; r.readAsDataURL(f[0]);
    }), field('Картинка → Base64 (data URI)', out), row(btn('📋 Копировать', () => copy(out.value), 'pr')));
  }, 'dev');

  register('ph-svg2png', 'SVG в PNG', 'Растровая картинка из SVG нужного размера, с прозрачным или белым фоном', 'svg png конвертер растр векторная картинка логотип svg to png', box => {
    const src = area(8, 'Вставьте код SVG'), w = input('1024', 'px', 5), bg = select([['t', 'Прозрачный'], ['w', 'Белый']], 't'), out = el('div', 'mdview'), msg = el('p', 'hint'); let cv = null;
    const run = () => {
      out.innerHTML = ''; msg.textContent = ''; cv = null; const t = src.value.trim(); if (!t) return;
      if (!/<svg[\s>]/i.test(t)) { msg.textContent = tr('Это не SVG'); return; }
      const url = URL.createObjectURL(new Blob([/xmlns=/.test(t) ? t : t.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')], { type: 'image/svg+xml' })), i = new Image();
      i.onload = () => {
        const W = Math.max(16, Math.min(4096, Number(w.value) || 1024)), ratio = (i.naturalHeight || 1) / (i.naturalWidth || 1), c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * ratio) || W;
        const g = c.getContext('2d'); if (bg.value === 'w') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url); cv = c; c.style.maxWidth = '100%'; out.append(c); msg.textContent = `${c.width}×${c.height}`;
      };
      i.onerror = () => { URL.revokeObjectURL(url); msg.textContent = tr('Не удалось прочитать SVG'); }; i.src = url;
    };
    src.oninput = w.oninput = bg.onchange = run;
    box.append(field('Код SVG', src), filePick('Или выберите файл SVG', false, async f => { src.value = await f[0].text(); run(); }), grid(field('Ширина, px', w), field('Фон', bg)), msg, out, row(btn('⬇ Скачать PNG', () => cv && saveCanvas(cv, 'image.png'), 'pr')));
  });

  register('dev-lorem', 'Генератор Lorem ipsum', 'Текст-«рыба» для макетов: абзацы, предложения или слова', 'lorem ipsum рыба текст заглушка генератор макет', box => {
    const kind = select([['paragraphs', 'Абзацы'], ['sentences', 'Предложения'], ['words', 'Слова']], 'paragraphs'), n = input('3', '', 3), out = area(10); out.readOnly = true;
    const run = () => { out.value = lorem(kind.value, Number(n.value)); }; kind.onchange = n.oninput = run;
    box.append(grid(field('Что создать', kind), field('Сколько', n)), out, row(btn('📋 Копировать', () => copy(out.value), 'pr'))); run();
  }, 'dev');

  words({
    'Генератор штрихкодов': 'Shtrix-kod generatori', 'Code 128 и EAN-13: штрихкод картинкой для печати или маркетплейса': 'Code 128 va EAN-13: bosib chiqarish yoki marketplace uchun shtrix-kod rasmi',
    'Code 128 (любой текст)': 'Code 128 (istalgan matn)', 'EAN-13 (товары)': 'EAN-13 (tovarlar)', 'Данные': 'Ma’lumot', 'Тип': 'Turi', 'Размер': 'Hajm', 'Мелкий': 'Kichik', 'Средний': 'O‘rtacha', 'Крупный': 'Katta',
    '⬇ Скачать PNG': '⬇ PNG yuklab olish', 'Для EAN-13 хватит 12 цифр, последнюю (контрольную) мы допишем сами.': 'EAN-13 uchun 12 raqam yetadi, oxirgisini (nazorat) o‘zimiz qo‘shamiz.',
    'Введите данные': 'Ma’lumotni kiriting', 'Только латиница, цифры и знаки': 'Faqat lotin harflari, raqamlar va belgilar', 'EAN-13: введите 12 цифр (контрольная считается сама) или 13': 'EAN-13: 12 raqam kiriting (nazorat raqami o‘zi hisoblanadi) yoki 13',
    'Контрольная цифра неверна, должна быть ': 'Nazorat raqami noto‘g‘ri, bo‘lishi kerak: ',
    'Сравнение текстов': 'Matnlarni solishtirish', 'Покажет, что добавлено и что убрано между двумя версиями текста': 'Matnning ikki versiyasi orasida nima qo‘shilgani va nima olib tashlanganini ko‘rsatadi',
    'Было': 'Edi', 'Стало': 'Bo‘ldi', 'Добавлено слов': 'Qo‘shilgan so‘zlar', 'Убрано слов': 'Olib tashlangan so‘zlar', 'Тексты слишком большие': 'Matnlar juda katta',
    'Markdown в HTML': 'Markdown → HTML', 'Пишете Markdown — справа готовый HTML и предпросмотр': 'Markdown yozing — tayyor HTML va ko‘rinish chiqadi', 'Markdown': 'Markdown', 'HTML': 'HTML', '📋 Копировать HTML': '📋 HTML nusxalash', 'Предпросмотр': 'Ko‘rib chiqish',
    'CSV ↔ JSON': 'CSV ↔ JSON', 'Таблица CSV в JSON и обратно: с заголовками, разделителем и типами': 'CSV jadvalini JSONga va qaytarish: sarlavhalar, ajratuvchi va turlar bilan',
    'CSV → JSON': 'CSV → JSON', 'JSON → CSV': 'JSON → CSV', 'Определить': 'Aniqlash', 'Запятая ,': 'Vergul ,', 'Точка с запятой ;': 'Nuqta-vergul ;', 'Табуляция': 'Tabulyatsiya', 'Черта |': 'Chiziq |', 'Первая строка — заголовки': 'Birinchi qator — sarlavhalar',
    'Режим': 'Rejim', 'Разделитель': 'Ajratuvchi', 'Исходные данные': 'Manba ma’lumot', 'Результат': 'Natija', 'Строк': 'Qatorlar', 'Пусто': 'Bo‘sh', 'Это не корректный JSON': 'Bu to‘g‘ri JSON emas', '📋 Копировать': '📋 Nusxalash', '⬇ Скачать': '⬇ Yuklab olish',
    'Base64 и картинка': 'Base64 va rasm', 'Показать картинку из Base64 или превратить файл в Base64 / data URI': 'Base64dan rasmni ko‘rsatish yoki faylni Base64 / data URIga aylantirish', 'Вставьте Base64 или data:image/png;base64,…': 'Base64 yoki data:image/png;base64,… qo‘ying',
    'Base64 → картинка': 'Base64 → rasm', 'Картинка → Base64 (data URI)': 'Rasm → Base64 (data URI)', 'Выбрать картинку': 'Rasm tanlash', 'Это не картинка': 'Bu rasm emas', 'Не удалось показать картинку: проверьте Base64': 'Rasmni ko‘rsatib bo‘lmadi: Base64ni tekshiring',
    'SVG в PNG': 'SVG → PNG', 'Растровая картинка из SVG нужного размера, с прозрачным или белым фоном': 'SVGdan kerakli o‘lchamdagi rastr rasm, shaffof yoki oq fon bilan', 'Вставьте код SVG': 'SVG kodini qo‘ying', 'Код SVG': 'SVG kodi', 'Или выберите файл SVG': 'Yoki SVG faylini tanlang',
    'Ширина, px': 'Kenglik, px', 'Фон': 'Fon', 'Прозрачный': 'Shaffof', 'Белый': 'Oq', 'Это не SVG': 'Bu SVG emas', 'Не удалось прочитать SVG': 'SVGni o‘qib bo‘lmadi',
    'Генератор Lorem ipsum': 'Lorem ipsum generatori', 'Текст-«рыба» для макетов: абзацы, предложения или слова': 'Maketlar uchun namunaviy matn: abzatslar, gaplar yoki so‘zlar', 'Абзацы': 'Abzatslar', 'Предложения': 'Gaplar', 'Слова': 'So‘zlar', 'Что создать': 'Nimani yaratish', 'Сколько': 'Nechta',
  });
})();
