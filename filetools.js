/* Файлы: OGG → MP3 и Excel → CSV. Всё считается на устройстве, файлы никуда не отправляются.
   Библиотеки (lamejs, SheetJS) скачиваются из интернета при первом использовании. Чистые функции — в window.FileKit. */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, note, field, select, check, grid, toast, download, register, words } = K;
  const J = 'https://cdn.jsdelivr.net/npm/';
  const LIBS = { lame: [J + 'lamejs@1.2.1/lame.min.js', 'lamejs'], xlsx: [J + 'xlsx@0.18.5/dist/xlsx.full.min.js', 'XLSX'] };
  const loading = {};
  function lib(name) {
    const [src, g] = LIBS[name]; if (window[g]) return Promise.resolve(window[g]);
    return loading[name] || (loading[name] = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = src; s.onload = () => ok(window[g]);
      s.onerror = () => { s.remove(); delete loading[name]; no(new Error('lib')); }; document.head.append(s);
    }));
  }
  const kb = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const stem = name => String(name || 'file').replace(/\.[^.]+$/, '').replace(/[^\wа-яё-]+/gi, '-').slice(0, 50) || 'file';

  /* ───── звук ───── */
  const toInt16 = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 32768 : s * 32767; } return o; };
  /* каналы Float32 → MP3 (Uint8Array). lame — библиотека lamejs; onProgress(0..1) */
  async function encodeMp3(lame, chans, rate, kbps, onProgress) {
    const ch = Math.min(2, chans.length), enc = new lame.Mp3Encoder(ch, rate, kbps), L = toInt16(chans[0]), R = ch === 2 ? toInt16(chans[1]) : null, parts = [], BLOCK = 1152 * 20;
    for (let i = 0; i < L.length; i += BLOCK) {
      const b = R ? enc.encodeBuffer(L.subarray(i, i + BLOCK), R.subarray(i, i + BLOCK)) : enc.encodeBuffer(L.subarray(i, i + BLOCK)); if (b.length) parts.push(new Uint8Array(b));
      if (onProgress && (i / BLOCK) % 25 === 0) { onProgress(i / L.length); await new Promise(r => setTimeout(r)); }
    }
    const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out;
  }
  /* таблица листа → CSV; кавычки по правилам RFC 4180; BOM нужен, чтобы Excel не ломал кириллицу */
  function rowsToCsv(rows, delim = ',') {
    const cell = v => { const s = v == null ? '' : String(v); return /["\n\r]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return rows.map(r => r.map(cell).join(delim)).join('\r\n');
  }
  window.FileKit = { toInt16, encodeMp3, rowsToCsv };

  const dropZone = (label, accept, onFile) => {
    const l = el('label', 'tldrop'), i = el('input'); i.type = 'file'; i.accept = accept; i.hidden = true;
    l.append(el('b', '', '📂 ' + esc(tr(label))), el('small', '', esc(tr('Нажмите или перетащите сюда'))), i);
    i.onchange = () => { if (i.files[0]) onFile(i.files[0]); i.value = ''; };
    l.ondragover = e => { e.preventDefault(); l.classList.add('over'); }; l.ondragleave = () => l.classList.remove('over');
    l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); }; return l;
  };
  const resultRow = (blob, name, info) => {
    const d = el('div', 'tlfile'), i = el('div', 'tlinfo', `<b>${esc(name)}</b><small>${esc(info || kb(blob.size))}</small>`), a = el('div', 'dtrow');
    a.append(btn('⬇ Скачать', () => download(blob, name), 'pr')); i.append(a); d.append(i); return d;
  };

  /* ───── OGG → MP3 ───── */
  register('fl-ogg2mp3', 'OGG в MP3', 'Голосовые из Telegram и WhatsApp (OGG, Opus) в MP3 для любого плеера', 'ogg opus oga mp3 конвертер аудио голосовое сообщение телеграм ватсап звук audio konvertor', box => {
    const rate = select([['128', '128 кбит/с'], ['192', '192 кбит/с'], ['256', '256 кбит/с'], ['320', '320 кбит/с']], '128'), out = el('div', 'tllist'), st = el('p', 'hint');
    let busy = false;
    const run = async file => {
      if (busy) return; busy = true; out.innerHTML = ''; st.textContent = tr('Читаю файл…');
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('ac');
        const [lame, buf] = await Promise.all([lib('lame'), file.arrayBuffer()]).catch(e => { throw e.message === 'lib' ? e : new Error('read'); });
        const ac = new AC(); let audio; try { audio = await ac.decodeAudioData(buf); } catch { throw new Error('decode'); } finally { ac.close && ac.close(); }
        st.textContent = tr('Кодирую в MP3…');
        const chans = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
        const mp3 = await encodeMp3(lame, chans, audio.sampleRate, Number(rate.value), p => { st.textContent = tr('Кодирую в MP3…') + ' ' + Math.round(p * 100) + '%'; });
        const blob = new Blob([mp3], { type: 'audio/mpeg' }), line = resultRow(blob, stem(file.name) + '.mp3', `${kb(file.size)} → ${kb(blob.size)} · ${Math.round(audio.duration)} ${tr('с')}`);
        const pl = el('audio'); pl.controls = true; pl.src = URL.createObjectURL(blob); pl.style.width = '100%'; out.append(line, pl); st.textContent = '';
      } catch (e) {
        st.textContent = ''; toast(e.message === 'lib' ? 'Не удалось загрузить библиотеку (нужен интернет)' : e.message === 'decode' ? 'Браузер не смог прочитать этот звук. Подойдут OGG, Opus, WAV, M4A.' : 'Не удалось обработать файл.');
      }
      busy = false;
    };
    box.append(dropZone('Выбрать файл OGG', 'audio/*,.ogg,.oga,.opus', run), grid(field('Качество MP3', rate)), st, out, note('Файл остаётся на вашем устройстве. Для первого запуска нужен интернет: скачивается кодировщик MP3.'));
  });

  /* ───── Excel → CSV ───── */
  register('fl-xlsx2csv', 'Excel в CSV', 'Лист из .xlsx или .xls в CSV: любой разделитель, кириллица без кракозябр', 'excel xlsx xls csv конвертер таблица лист разделитель экспорт jadval', box => {
    const sheet = select([], null), delim = select([[',', 'Запятая ,'], [';', 'Точка с запятой ;'], ['\t', 'Табуляция'], ['|', 'Черта |']], ';'), bom = check('Для Excel (добавить BOM, кириллица откроется правильно)', true);
    const out = el('div', 'tllist'), st = el('p', 'hint'), prev = el('pre', 'tlpre'); let wb = null, fname = 'table', X = null;
    const rows = () => X.utils.sheet_to_json(wb.Sheets[sheet.value], { header: 1, raw: false, defval: '', blankrows: false });
    const draw = () => {
      out.innerHTML = ''; prev.textContent = ''; if (!wb) return;
      const r = rows(), csv = rowsToCsv(r, delim.value), blob = new Blob([bom.box.checked ? '﻿' + csv : csv], { type: 'text/csv;charset=utf-8' });
      prev.textContent = csv.split('\n').slice(0, 8).join('\n'); st.textContent = `${tr('Строк')}: ${r.length}`;
      out.append(resultRow(blob, stem(fname) + (wb.SheetNames.length > 1 ? '-' + stem(sheet.value) : '') + '.csv', `${kb(blob.size)}`));
    };
    const run = async file => {
      st.textContent = tr('Читаю файл…'); out.innerHTML = '';
      try {
        X = await lib('xlsx'); wb = X.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true }); fname = file.name;
        sheet.innerHTML = ''; wb.SheetNames.forEach(n => { const o = el('option', '', esc(n)); o.value = n; sheet.append(o); }); draw();
      } catch (e) { wb = null; st.textContent = ''; toast(e.message === 'lib' ? 'Не удалось загрузить библиотеку (нужен интернет)' : 'Не удалось прочитать файл. Подойдут .xlsx, .xls и .ods.'); }
    };
    sheet.onchange = delim.onchange = bom.box.onchange = draw;
    box.append(dropZone('Выбрать файл Excel', '.xlsx,.xls,.xlsm,.ods,.csv', run), grid(field('Лист', sheet), field('Разделитель', delim)), bom, st, prev, out, note('Файл остаётся на вашем устройстве. Для первого запуска нужен интернет: скачивается библиотека для чтения Excel.'));
  });

  words({
    'OGG в MP3': 'OGG → MP3', 'Голосовые из Telegram и WhatsApp (OGG, Opus) в MP3 для любого плеера': 'Telegram va WhatsApp ovozli xabarlari (OGG, Opus) istalgan pleyer uchun MP3 ga',
    'Выбрать файл OGG': 'OGG fayl tanlash', 'Нажмите или перетащите сюда': 'Bosing yoki shu yerga tashlang', 'Качество MP3': 'MP3 sifati', '128 кбит/с': '128 kbit/s', '192 кбит/с': '192 kbit/s', '256 кбит/с': '256 kbit/s', '320 кбит/с': '320 kbit/s',
    'Читаю файл…': 'Faylni o‘qiyapman…', 'Кодирую в MP3…': 'MP3 ga kodlayapman…', 'с': 's',
    'Браузер не смог прочитать этот звук. Подойдут OGG, Opus, WAV, M4A.': 'Brauzer bu tovushni o‘qiy olmadi. OGG, Opus, WAV, M4A mos.', 'Не удалось обработать файл.': 'Faylni qayta ishlab bo‘lmadi.',
    'Не удалось загрузить библиотеку (нужен интернет)': 'Kutubxonani yuklab bo‘lmadi (internet kerak)',
    'Файл остаётся на вашем устройстве. Для первого запуска нужен интернет: скачивается кодировщик MP3.': 'Fayl qurilmangizda qoladi. Birinchi ishga tushirish uchun internet kerak: MP3 kodlovchi yuklanadi.',
    'Excel в CSV': 'Excel → CSV', 'Лист из .xlsx или .xls в CSV: любой разделитель, кириллица без кракозябр': 'Excel varag‘i .xlsx yoki .xls dan CSV ga: istalgan ajratuvchi, kirill harflari buzilmaydi',
    'Выбрать файл Excel': 'Excel fayl tanlash', 'Лист': 'Varaq', 'Для Excel (добавить BOM, кириллица откроется правильно)': 'Excel uchun (BOM qo‘shish, kirill to‘g‘ri ochiladi)',
    'Не удалось прочитать файл. Подойдут .xlsx, .xls и .ods.': 'Faylni o‘qib bo‘lmadi. .xlsx, .xls va .ods mos.',
    'Файл остаётся на вашем устройстве. Для первого запуска нужен интернет: скачивается библиотека для чтения Excel.': 'Fayl qurilmangizda qoladi. Birinchi ishga tushirish uchun internet kerak: Excel o‘qish kutubxonasi yuklanadi.',
  });
})();
