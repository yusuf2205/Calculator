/* PDF: экраны инструментов. */
(function () {
  const P = window.PDF, K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;
  const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const size = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const MIME = { pdf: 'application/pdf', zip: 'application/zip', jpg: 'image/jpeg', png: 'image/png', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', md: 'text/markdown;charset=utf-8', txt: 'text/plain;charset=utf-8' };
  const blobOf = (data, name) => new Blob([data], { type: MIME[name.split('.').pop()] || 'application/octet-stream' });
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const PRIVACY = 'Файлы обрабатываются прямо на вашем устройстве и никуда не загружаются. Нужные библиотеки скачиваются из интернета при первом использовании.';
  let handoff = null; // результат, переданный в другой инструмент

  const h3 = s => el('h3', '', esc(tr(s)));
  function range(label, min, max, stepv, value, fmt) {
    const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = stepv; i.value = value;
    const f = K.field(label, i), v = el('small', 'pdfval'), show = () => { v.textContent = fmt ? fmt(+i.value) : i.value; };
    i.addEventListener('input', show); show(); f.append(v); f.input = i; return f;
  }
  const colorInput = v => { const i = el('input'); i.type = 'color'; i.value = v; return i; };
  const numInput = (v, min, max) => { const i = el('input'); i.type = 'number'; i.value = v; i.min = min; i.max = max; i.inputMode = 'numeric'; return i; };

  /* ───── выбор файлов ───── */
  function picker(label, accept, multiple, onFiles) {
    const l = el('label', 'tldrop'), i = el('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.hidden = true;
    l.append(el('b', '', '📁 ' + esc(tr(label))), el('small', '', esc(tr('Нажмите или перетащите сюда'))), i);
    i.onchange = () => { const f = [...i.files]; i.value = ''; if (f.length) onFiles(f); };
    l.ondragover = e => { e.preventDefault(); l.classList.add('over'); }; l.ondragleave = () => l.classList.remove('over');
    l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) onFiles(multiple ? f : [f[0]]); };
    return l;
  }
  /* проверяем PDF при добавлении: страницы, пароль, ограничения */
  async function inspect(item, password) {
    let bytes = item.original;
    try { await P.load(bytes); }
    catch (e) {
      if (e.code !== 'password') {
        try { item.pages = await P.withJs(bytes, d => d.numPages); } catch { item.error = tr('Не удалось открыть PDF: файл повреждён. Попробуйте «Восстановить PDF»'); return; }
        item.bytes = bytes; return;
      }
      try { bytes = await P.decrypt(bytes, password); item.locked = false; }
      catch (x) { if (x.code === 'password') { item.locked = true; item.error = password ? tr('Неверный пароль') : ''; return; } item.error = x.message; return; }
    }
    item.error = ''; item.bytes = bytes; item.pages = await P.count(bytes);
  }
  /* список выбранных файлов; kind: 'pdf' — читаем и проверяем, 'raw' — только байты, 'file' — как есть */
  function source(o) {
    const root = el('div', 'pdfsrc'), list = el('div', 'wklist'), state = { items: [], el: root };
    const changed = () => { draw(); if (o.onChange) o.onChange(state); };
    function draw() {
      list.innerHTML = '';
      state.items.forEach((it, i) => {
        const row = el('div', 'wkrow'), x = el('button', 'wkdel', '✕'); x.type = 'button'; x.title = tr('Удалить'); x.onclick = () => { state.items.splice(i, 1); changed(); };
        const body = el('div', 'wkbody', `<b>${esc(it.name)}</b><small>${esc(size(it.size))}${it.pages ? ' · ' + esc(tr('страниц')) + ': ' + it.pages : ''}${it.busy ? ' · ' + esc(tr('читаю…')) : ''}</small>`);
        if (it.error) body.append(el('small', 'pdferr', '⚠ ' + esc(it.error)));
        if (it.locked) {
          const pw = el('input'); pw.type = 'password'; pw.placeholder = tr('Пароль от файла'); pw.autocomplete = 'off';
          const go = async () => { it.busy = true; draw(); await inspect(it, pw.value); it.busy = false; changed(); };
          pw.onkeydown = e => { if (e.key === 'Enter') go(); };
          body.append(K.row(pw, K.btn('🔓 Открыть', go)));
        }
        if (o.multiple) {
          const up = el('button', 'wkok', '↑'); up.type = 'button'; up.disabled = !i; up.onclick = () => { state.items.splice(i - 1, 0, state.items.splice(i, 1)[0]); changed(); };
          row.append(up);
        }
        row.append(body, x); list.append(row);
      });
      drop.hidden = !o.multiple && state.items.length > 0;
    }
    async function add(files) {
      if (!o.multiple) state.items = [];
      for (const f of files.slice(0, (o.max || 50) - state.items.length)) {
        if (o.test && !o.test(f)) { K.toast('Этот формат здесь не подходит'); continue; }
        if (f.size > 150e6) { K.toast('Файл больше 150 МБ'); continue; }
        const it = { name: f.name || 'file', size: f.size, file: f, busy: o.kind !== 'file' };
        state.items.push(it); draw();
        if (o.kind !== 'file') {
          it.original = new Uint8Array(await f.arrayBuffer());
          if (o.kind === 'raw') it.bytes = it.original;
          else try { await inspect(it); } catch (e) { it.error = e.message; }
          it.busy = false;
        }
        changed();
      }
    }
    const drop = picker(o.label || (o.multiple ? 'Выбрать PDF-файлы' : 'Выбрать PDF-файл'), o.accept || '.pdf,application/pdf', !!o.multiple, add);
    root.append(drop, list);
    state.add = add;
    state.ready = () => {
      if (!state.items.length) throw new Error(tr('Сначала добавьте файлы'));
      if (state.items.some(i => i.busy)) throw new Error(tr('Подождите, файл ещё читается'));
      const bad = state.items.find(i => i.locked || (o.kind !== 'file' && !i.bytes));
      if (bad) throw new Error(bad.name + ': ' + (bad.locked ? tr('Введите пароль от файла') : bad.error));
      return state.items;
    };
    state.one = () => state.ready()[0];
    if (handoff && (o.kind || 'pdf') !== 'file' && !o.noHandoff) { const f = handoff; handoff = null; add([f]); }
    draw(); return state;
  }
  const pdfSource = (o = {}) => source({ kind: 'pdf', test: isPdf, ...o });

  /* ───── запуск и результат ───── */
  function runner(box) {
    const status = el('p', 'hint pdfstatus'), out = el('div', 'pdfout'); status.setAttribute('aria-live', 'polite');
    let busy = false;
    const progress = (i, n) => { status.textContent = `${tr('Обрабатываю…')} ${i}/${n}`; };
    async function run(fn, label) {
      if (busy) return;
      busy = true; out.innerHTML = ''; status.textContent = tr(label || 'Обрабатываю…'); box.classList.add('pdfbusy');
      try { await fn(progress); if (status.textContent.startsWith(tr('Обрабатываю…')) || status.textContent === tr(label || '')) status.textContent = ''; }
      catch (e) { status.textContent = e.name === 'AbortError' ? tr('Остановлено') : '⚠ ' + (e.message || e); }
      finally { busy = false; box.classList.remove('pdfbusy'); }
    }
    /* files: [{name, data}] */
    async function result(files, note) {
      status.textContent = '✓ ' + tr('Готово') + (note ? '. ' + note : '');
      if (window.AppAPI && window.AppAPI.hit) window.AppAPI.hit('pdf');
      out.innerHTML = '';
      const all = files.length > 1 ? { name: (files.zipName || 'files') + '.zip', data: await P.zip(files) } : files[0];
      K.download(blobOf(all.data, all.name), all.name);
      out.append(K.row(K.btn('💾 ' + tr('Скачать') + ' ' + all.name + ' (' + size(all.data.length || all.data.byteLength) + ')', () => K.download(blobOf(all.data, all.name), all.name), 'pr')));
      if (files.length > 1) { const l = el('div', 'pdffiles'); files.slice(0, 200).forEach(f => l.append(K.btn('⬇ ' + f.name, () => K.download(blobOf(f.data, f.name), f.name)))); out.append(el('details', '', `<summary>${esc(tr('Файлы по одному'))} (${files.length})</summary>`)); out.lastChild.append(l); }
      if (files.length === 1) {
        const name = files[0].name, data = files[0].data;
        const share = new File([data], name, { type: MIME[name.split('.').pop()] || '' });
        if (K.canShareFiles([share])) out.firstChild.append(K.btn('✈️ Отправить', () => navigator.share({ files: [share] }).catch(() => {})));
        if (name.endsWith('.pdf')) {
          out.firstChild.append(K.btn('👁 Открыть', () => { const u = URL.createObjectURL(blobOf(data, name)); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); }));
          const next = K.select([['', 'Продолжить с этим файлом…'], ...CHAIN.map(id => [id, (window.CALCS.find(c => c.id === id) || {}).title || id])], '');
          next.onchange = () => { if (!next.value) return; handoff = new File([data], name, { type: MIME.pdf }); location.hash = '#/' + next.value; };
          out.append(next);
        }
      }
    }
    return { status, out, run, result, progress, el: [status, out] };
  }
  const CHAIN = ['pdf-compress', 'pdf-organize', 'pdf-numbers', 'pdf-watermark', 'pdf-sign', 'pdf-edit', 'pdf-protect', 'pdf-ocr', 'pdf-pdf2word', 'pdf-pdf2jpg'];
  const tool = (id, title, desc, keys, render) => K.register(id, title, desc, keys, box => { const r = runner(box); render(box, r); box.append(K.note(PRIVACY)); }, 'pdf');
  const named = (it, suffix, ext) => P.baseName(it.name) + (suffix ? '-' + suffix : '') + '.' + (ext || 'pdf');

  /* ───── миниатюры страниц ───── */
  function thumbs(onClick) {
    const root = el('div', 'pdfthumbs'); let doc = null, token = 0;
    return {
      el: root,
      async show(bytes, cards) {
        const my = ++token; root.innerHTML = '';
        if (doc) { doc.destroy(); doc = null; }
        if (!bytes) return;
        const d = await P.openJs(bytes); if (my !== token) { d.destroy(); return; } doc = d;
        const n = Math.min(d.numPages, 300), queue = [];
        for (let i = 0; i < n; i++) {
          const c = el('button', 'pdfthumb', `<span></span><small>${i + 1}</small>`); c.type = 'button'; c.onclick = () => onClick && onClick(i, c); root.append(c); queue.push([c, i]);
          if (cards) cards.push(c);
        }
        if (d.numPages > n) root.append(K.note('Показаны первые 300 страниц, остальные указывайте номерами'));
        for (const [c, i] of queue) { if (my !== token || !root.isConnected) break; const r = await P.render(d, i, 0.22).catch(() => null); if (r) c.firstChild.append(r.canvas); }
      },
    };
  }
  /* выбор страниц щелчками, связанный с полем номеров */
  const toSpec = idx => { const s = [...idx].sort((a, b) => a - b), out = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; out.push(j > i ? `${s[i] + 1}-${s[j] + 1}` : String(s[i] + 1)); i = j; } return out.join(', '); };
  function chooser(label) {
    const field = K.input('', 'Например: 1-3, 5', 400), cards = [], t = thumbs(i => { let set; try { set = new Set(field.value.trim() ? P.pages(field.value, cards.length) : []); } catch { set = new Set(); } if (set.has(i)) set.delete(i); else set.add(i); field.value = toSpec(set); mark(); });
    const mark = () => { let set; try { set = new Set(field.value.trim() ? P.pages(field.value, cards.length) : []); } catch { set = new Set(); } cards.forEach((c, i) => c.classList.toggle('on', set.has(i))); };
    field.oninput = mark;
    const root = el('div'); root.append(K.field(label || 'Номера страниц (или нажимайте на страницы)', field), t.el);
    return { el: root, field, show: it => { cards.length = 0; field.value = ''; t.show(it && it.bytes, cards).catch(() => {}); } };
  }
  const onFirst = fn => { let last; return s => { const it = s.items[0], key = it && it.bytes ? it.bytes : null; if (key !== last) { last = key; fn(key ? it : null); } }; };

  /* ═════════ упорядочить ═════════ */
  tool('pdf-merge', 'Объединить PDF', 'Склеить несколько PDF в один в нужном порядке', 'pdf объединить склеить соединить merge birlashtirish', (box, r) => {
    const s = pdfSource({ multiple: true });
    box.append(s.el, K.row(K.btn('🔗 Объединить', () => r.run(async () => { const l = s.ready(); if (l.length < 2) throw new Error(tr('Добавьте хотя бы два PDF')); await r.result([{ name: 'merged.pdf', data: await P.merge(l.map(i => i.bytes)) }]); }), 'pr')), ...r.el, K.note('Порядок файлов меняется стрелкой ↑.'));
  });

  tool('pdf-split', 'Разделить PDF', 'Каждую страницу, по несколько страниц или по своим диапазонам', 'pdf разделить разрезать split bo‘lish', (box, r) => {
    const mode = K.select([['ranges', 'По диапазонам: каждый — отдельный файл'], ['every', 'По N страниц'], ['each', 'Каждую страницу отдельно']], 'ranges');
    const v = K.input('', 'Например: 1-3; 4-8; 9', 400), vf = K.field('Диапазоны (через ; или ,)', v);
    const s = pdfSource({ onChange: () => {} });
    mode.onchange = () => { vf.hidden = mode.value === 'each'; vf.firstChild.textContent = tr(mode.value === 'every' ? 'Сколько страниц в каждом файле' : 'Диапазоны (через ; или ,)'); v.placeholder = mode.value === 'every' ? '2' : tr('Например: 1-3; 4-8; 9'); };
    box.append(s.el, K.field('Как делить', mode), vf, K.row(K.btn('✂️ Разделить', () => r.run(async progress => {
      const it = s.one(), groups = P.splitPlan(it.pages, mode.value, v.value);
      if (groups.length > 500) throw new Error(tr('Получится больше 500 файлов: увеличьте число страниц в файле'));
      const parts = await P.split(it.bytes, groups, progress), files = parts.map((data, i) => ({ name: named(it, P.label(groups[i]) + (groups.length > 1 && mode.value === 'ranges' ? '_' + (i + 1) : '')), data }));
      files.zipName = P.baseName(it.name) + '-parts'; await r.result(files);
    }), 'pr')), ...r.el);
  });

  function pageTool(id, title, desc, keys, button, fn) {
    tool(id, title, desc, keys, (box, r) => {
      const c = chooser(), s = pdfSource({ onChange: onFirst(c.show) });
      box.append(s.el, c.el, K.row(K.btn(button, () => r.run(async () => { const it = s.one(); await fn(r, it, P.pages(c.field.value, it.pages)); }), 'pr')), ...r.el);
    });
  }
  pageTool('pdf-extract', 'Извлечь страницы', 'Сохранить только выбранные страницы в новый PDF', 'pdf извлечь вытащить страницы extract ajratish', '📤 Извлечь', async (r, it, idx) => r.result([{ name: named(it, 'pages'), data: await P.take(it.bytes, idx) }]));
  pageTool('pdf-remove', 'Удалить страницы', 'Убрать лишние страницы из PDF', 'pdf удалить убрать страницы remove o‘chirish', '🗑 Удалить выбранные', async (r, it, idx) => {
    const drop = new Set(idx), keep = Array.from({ length: it.pages }, (_, i) => i).filter(i => !drop.has(i));
    if (!keep.length) throw new Error(tr('Нельзя удалить все страницы'));
    await r.result([{ name: named(it, 'removed'), data: await P.take(it.bytes, keep) }], tr('Осталось страниц') + ': ' + keep.length);
  });

  tool('pdf-organize', 'Упорядочить страницы', 'Переставить, повернуть, удалить, добавить пустые и страницы из других файлов', 'pdf порядок переставить организовать organize tartib', (box, r) => {
    const grid = el('div', 'pdfthumbs organize'); let plan = [], sources = [], names = [], drag = null;
    const done = new Set();
    function draw() {
      grid.innerHTML = '';
      plan.forEach((p, i) => {
        const c = el('div', 'pdfthumb'), pic = el('span'); c.draggable = true;
        if (p.thumb) { const copy = P.canvas(p.thumb.width, p.thumb.height); copy.getContext('2d').drawImage(p.thumb, 0, 0); copy.style.transform = `rotate(${p.rotate || 0}deg)`; pic.append(copy); } else pic.append(el('i', '', esc(tr(p.blank ? 'пустая' : '…'))));
        const b = (t, title, fn) => { const x = el('button', '', t); x.type = 'button'; x.title = tr(title); x.onclick = fn; return x; };
        const bar = el('div', 'pdfbar');
        bar.append(b('←', 'Раньше', () => { if (i) { [plan[i - 1], plan[i]] = [plan[i], plan[i - 1]]; draw(); } }), b('↻', 'Повернуть', () => { p.rotate = ((p.rotate || 0) + 90) % 360; draw(); }),
          b('⧉', 'Копия', () => { plan.splice(i + 1, 0, { ...p }); draw(); }), b('✕', 'Удалить', () => { plan.splice(i, 1); draw(); }), b('→', 'Позже', () => { if (i < plan.length - 1) { [plan[i + 1], plan[i]] = [plan[i], plan[i + 1]]; draw(); } }));
        c.append(pic, el('small', '', p.blank ? esc(tr('Пустая')) : `${names.length > 1 ? esc(names[p.src]) + ' · ' : ''}${p.page + 1}`), bar);
        c.ondragstart = e => { drag = i; e.dataTransfer.setData('text/plain', i); };
        c.ondragover = e => e.preventDefault();
        c.ondrop = e => { e.preventDefault(); if (drag !== null && drag !== i) { plan.splice(i, 0, plan.splice(drag, 1)[0]); drag = null; draw(); } };
        grid.append(c);
      });
    }
    async function load(it) {
      const src = sources.push(it.bytes) - 1; names.push(it.name.slice(0, 14));
      const added = Array.from({ length: it.pages }, (_, page) => ({ src, page, rotate: 0 }));
      plan.push(...added); draw();
      await P.withJs(it.bytes, async d => { for (let i = 0; i < added.length && grid.isConnected; i++) { const t = (await P.render(d, i, 0.22)).canvas; plan.forEach(p => { if (p.src === src && p.page === i && !p.blank) p.thumb = t; }); if (i % 6 === 5 || i === added.length - 1) draw(); } });
    }
    const s = pdfSource({ multiple: true, onChange: st => {
      if (!st.items.length) { plan = []; sources = []; names = []; done.clear(); draw(); return; }
      if ([...done].some(i => !st.items.includes(i))) { plan = []; sources = []; names = []; done.clear(); }
      st.items.filter(i => i.bytes && !done.has(i)).forEach(i => { done.add(i); load(i).catch(() => {}); });
      draw();
    } });
    box.append(s.el, grid, K.row(K.btn('＋ Пустая страница', () => { plan.push({ blank: [595.28, 841.89] }); draw(); }), K.btn('↻ Повернуть все', () => { plan.forEach(p => { p.rotate = ((p.rotate || 0) + 90) % 360; }); draw(); }), K.btn('⇅ В обратном порядке', () => { plan.reverse(); draw(); })),
      K.row(K.btn('💾 Сохранить PDF', () => r.run(async () => { s.ready(); if (!plan.length) throw new Error(tr('Нельзя удалить все страницы')); await r.result([{ name: named(s.items[0], 'organized'), data: await P.compose(sources, plan) }]); }), 'pr')), ...r.el, K.note('Страницы можно перетаскивать мышью. Можно добавить несколько файлов и смешать их страницы.'));
  });

  tool('pdf-rotate', 'Повернуть PDF', 'Повернуть все или выбранные страницы, можно сразу несколько файлов', 'pdf повернуть перевернуть rotate burish', (box, r) => {
    const angle = K.select([['90', 'Вправо на 90°'], ['270', 'Влево на 90°'], ['180', 'На 180°']], '90'), c = chooser('Какие страницы (пусто — все)');
    const s = pdfSource({ multiple: true, onChange: st => { if (st.items.length === 1) c.show(st.items[0].bytes ? st.items[0] : null); c.el.hidden = st.items.length !== 1; } });
    c.el.hidden = true;
    box.append(s.el, K.field('Поворот', angle), c.el, K.row(K.btn('🔄 Повернуть', () => r.run(async progress => {
      const l = s.ready(), files = [];
      for (let i = 0; i < l.length; i++) { progress(i + 1, l.length); files.push({ name: named(l[i], 'rotated'), data: await P.rotate(l[i].bytes, P.pages(l.length === 1 ? c.field.value : '', l[i].pages, true), +angle.value) }); }
      files.zipName = 'rotated'; await r.result(files);
    }), 'pr')), ...r.el);
  });

  /* ═════════ оптимизация ═════════ */
  tool('pdf-compress', 'Сжать PDF', 'Уменьшить размер файла, сохранив читаемость', 'pdf сжать уменьшить размер compress siqish', (box, r) => {
    const level = K.select([['mid', 'Рекомендуемое: картинки среднего качества'], ['low', 'Слабое: картинки почти без потерь'], ['lossless', 'Без потерь: только переупаковка'], ['high', 'Сильное: страницы станут картинками']], 'mid');
    const s = pdfSource({ multiple: true });
    box.append(s.el, K.field('Степень сжатия', level), K.row(K.btn('🗜 Сжать', () => r.run(async progress => {
      const l = s.ready(), files = []; let before = 0, after = 0;
      for (const it of l) { const x = await P.compress(it.bytes, level.value, progress); before += it.bytes.length; after += x.bytes.length; files.push({ name: named(it, 'compressed'), data: x.bytes }); }
      files.zipName = 'compressed';
      await r.result(files, after < before * 0.995 ? `${size(before)} → ${size(after)} (−${Math.round((1 - after / before) * 100)}%)` : tr('Файл уже сжат: меньше сделать не получилось, сохранён как был'));
    }), 'pr')), ...r.el, K.note('При сильном сжатии текст остаётся доступным для поиска, но графика превращается в картинки.'));
  });
  tool('pdf-repair', 'Восстановить PDF', 'Починить повреждённый файл и вытащить из него страницы', 'pdf восстановить починить повреждён repair tiklash', (box, r) => {
    const s = source({ kind: 'raw', test: isPdf });
    box.append(s.el, K.row(K.btn('🛠 Восстановить', () => r.run(async progress => {
      const it = s.one(), x = await P.repair(it.bytes, progress);
      await r.result([{ name: named(it, 'repaired'), data: x.bytes }], tr('Страниц') + ': ' + x.pages + '. ' + (x.lost && x.lost.length ? tr('Потеряны страницы') + ': ' + x.lost.join(', ') + '. ' : '') + tr(x.how === 'raster' ? 'Страницы восстановлены картинками' : x.how === 'fixed' ? 'Структура файла исправлена' : 'Серьёзных повреждений не найдено, файл пересобран'));
    }), 'pr')), ...r.el, K.note('Если часть файла физически потеряна, вернуть её не получится.'));
  });
  const OCR_LANGS = [['rus+eng', 'Русский + английский'], ['uzb+rus', 'Узбекский (лотин) + русский'], ['uzb_cyrl+rus', 'Узбекский (кирилл) + русский'], ['uzb', 'Только узбекский (лотин)'], ['eng', 'Только английский'], ['rus', 'Только русский']];
  tool('pdf-ocr', 'Распознать текст (OCR)', 'Сделать скан PDF доступным для поиска и копирования', 'pdf ocr распознать скан текст поиск matnni tanish', (box, r) => {
    const lang = K.select(OCR_LANGS, window.AppAPI.lang() === 'uz' ? 'uzb+rus' : 'rus+eng'), skip = K.check('Пропускать страницы, где текст уже есть', true), s = pdfSource();
    box.append(s.el, K.field('Язык документа', lang), skip, K.row(K.btn('🔎 Распознать', () => r.run(async progress => {
      const it = s.one(), x = await P.ocr(it.bytes, lang.value, { skipText: skip.box.checked, progress });
      await r.result([{ name: named(it, 'ocr'), data: x.bytes }], tr('Распознано страниц') + ': ' + x.done);
      r.out.append(K.row(K.btn('📄 Скачать текст (.txt)', () => K.download(blobOf(x.text, 'a.txt'), named(it, '', 'txt'))), K.btn('📋 Копировать текст', () => K.copy(x.text))));
    }, 'Загружаю распознавание…'), 'pr')), ...r.el, K.note('Вид страниц не меняется: поверх добавляется невидимый текст. Точность зависит от качества скана, проверяйте цифры.'));
  });

  /* ═════════ в PDF ═════════ */
  const pageOptions = () => {
    const sz = K.select([['a4', 'A4'], ['letter', 'Letter'], ['fit', 'По размеру картинки']], 'a4'), orient = K.select([['auto', 'Ориентация: сама'], ['portrait', 'Книжная'], ['landscape', 'Альбомная']], 'auto'), margin = K.select([['0', 'Без полей'], ['20', 'Узкие поля'], ['45', 'Широкие поля']], '0');
    return { el: K.grid(K.field('Размер листа', sz), K.field('Ориентация', orient), K.field('Поля', margin)), get: () => ({ size: sz.value, orient: orient.value, margin: +margin.value }) };
  };
  const isImage = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name);
  tool('pdf-jpg2pdf', 'JPG в PDF', 'Фото и картинки (JPG, PNG, WebP) в один PDF', 'jpg png фото картинки в pdf rasm', (box, r) => {
    const s = source({ kind: 'file', multiple: true, max: 100, test: isImage, accept: 'image/*', label: 'Выбрать картинки' }), o = pageOptions(), each = K.check('Каждую картинку — отдельным файлом', false);
    box.append(s.el, o.el, each, K.row(K.btn('📄 Сделать PDF', () => r.run(async progress => {
      const l = s.ready(), imgs = []; for (let i = 0; i < l.length; i++) { progress(i + 1, l.length); imgs.push(await P.image(l[i].file)); }
      const files = [];
      if (each.box.checked) for (let i = 0; i < l.length; i++) files.push({ name: named(l[i]), data: await P.fromImages([imgs[i]], o.get()) });
      else files.push({ name: l.length === 1 ? named(l[0]) : 'images.pdf', data: await P.fromImages(imgs, o.get()) });
      files.zipName = 'images-pdf'; await r.result(files);
    }), 'pr')), ...r.el);
  });

  function officeTool(id, title, desc, keys, accept, re, label, extra, convert, note) {
    tool(id, title, desc, keys, (box, r) => {
      const s = source({ kind: 'file', multiple: true, max: 20, accept, test: f => re.test(f.name), label }), x = extra ? extra() : null;
      box.append(s.el, x ? x.el : '', K.row(K.btn('📄 Преобразовать в PDF', () => r.run(async progress => {
        const files = [];
        for (const it of s.ready()) files.push({ name: named(it), data: await convert(new Uint8Array(await it.file.arrayBuffer()), x ? x.get() : {}, progress) });
        files.zipName = 'converted'; await r.result(files);
      }), 'pr')), ...r.el, K.note(note));
    });
  }
  const sheetOptions = () => { const sz = K.select([['a4', 'A4'], ['letter', 'Letter']], 'a4'), orient = K.select([['auto', 'Ориентация: сама'], ['portrait', 'Книжная'], ['landscape', 'Альбомная']], 'auto'); return { el: K.grid(K.field('Размер листа', sz), K.field('Ориентация', orient)), get: () => ({ size: sz.value, orient: orient.value }) }; };
  officeTool('pdf-word2pdf', 'Word в PDF', 'Документы .docx в PDF', 'word docx в pdf ворд', '.docx', /\.(docx|doc)$/i, 'Выбрать документы Word', null, (b, o, p) => P.wordToPdf(b, p),
    'Поддерживается .docx. Шрифты, которых нет на устройстве, заменяются похожими, поэтому переносы строк могут отличаться от Word. Текст в PDF можно искать и копировать.');
  officeTool('pdf-excel2pdf', 'Excel в PDF', 'Таблицы .xlsx, .xls, .ods и .csv в PDF', 'excel xlsx xls в pdf эксель таблица jadval', '.xlsx,.xls,.ods,.csv', /\.(xlsx|xls|ods|csv)$/i, 'Выбрать таблицы', sheetOptions, (b, o, p) => P.excelToPdf(b, o, p),
    'Переносятся значения и объединённые ячейки, каждый лист начинается с новой страницы. Цвета, шрифты и диаграммы Excel не сохраняются.');
  officeTool('pdf-ppt2pdf', 'PowerPoint в PDF', 'Презентации .pptx в PDF', 'powerpoint pptx презентация в pdf taqdimot', '.pptx', /\.(pptx|ppt)$/i, 'Выбрать презентации', null, (b, o, p) => P.powerpointToPdf(b, p),
    'Поддерживается .pptx: надписи, картинки, таблицы и заливки. Диаграммы, SmartArt и эффекты переносятся не полностью, проверьте результат.');

  tool('pdf-html2pdf', 'HTML в PDF', 'HTML-файл или код страницы в PDF', 'html веб страница сайт в pdf', (box, r) => {
    const code = K.area(10, 'Вставьте HTML-код сюда или выберите файл'), width = K.select([['600', 'Узкая (телефон)'], ['800', 'Обычная'], ['1200', 'Широкая (компьютер)']], '800'), o = sheetOptions(), margin = K.select([['0', 'Без полей'], ['28', 'Узкие поля'], ['56', 'Широкие поля']], '28'); let name = 'page';
    const pick = picker('Выбрать HTML-файл', '.html,.htm,.xhtml', false, async f => { code.value = await f[0].text(); name = P.baseName(f[0].name); });
    box.append(pick, code, K.field('Ширина страницы', width), o.el, K.field('Поля', margin), K.row(K.btn('📄 Преобразовать в PDF', () => r.run(async progress => { if (!code.value.trim()) throw new Error(tr('Вставьте HTML или выберите файл')); await r.result([{ name: name + '.pdf', data: await P.htmlToPdf(code.value, { ...o.get(), width: +width.value, margin: +margin.value }, progress) }]); }), 'pr')), ...r.el,
      K.note('Скрипты не выполняются. Страницу по адресу сайта приложение скачать не может (это запрещает браузер): откройте сайт и выберите «Печать» → «Сохранить как PDF».'));
  });

  /* ───── сканер: четыре угла, выравнивание, очистка ───── */
  function flatten(img, corners, filter) {
    const d = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
    let w = Math.max(d(0, 1), d(3, 2)), h = Math.max(d(0, 3), d(1, 2));
    if (w < 20 || h < 20) throw new Error(tr('Углы листа расставлены неверно'));
    const k = Math.min(1, 2000 / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
    const m = P.homography([[0, 0], [w, 0], [w, h], [0, h]], corners), src = img.getContext('2d').getImageData(0, 0, img.width, img.height), out = P.canvas(w, h), g = out.getContext('2d'), to = g.createImageData(w, h), s = src.data, t = to.data, W = img.width, H = img.height;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [u, v] = P.apply(m, x + 0.5, y + 0.5), x0 = Math.max(0, Math.min(W - 2, Math.floor(u - 0.5))), y0 = Math.max(0, Math.min(H - 2, Math.floor(v - 0.5))), fx = Math.max(0, Math.min(1, u - 0.5 - x0)), fy = Math.max(0, Math.min(1, v - 0.5 - y0)), i = (y0 * W + x0) * 4, j = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) t[j + c] = (s[i + c] * (1 - fx) + s[i + 4 + c] * fx) * (1 - fy) + (s[i + W * 4 + c] * (1 - fx) + s[i + W * 4 + 4 + c] * fx) * fy;
      t[j + 3] = 255;
    }
    g.putImageData(to, 0, 0);
    if (filter !== 'color') clean(out, filter);
    return out;
  }
  /* выравниваем освещение: делим на размытый фон */
  function clean(c, filter) {
    const g = c.getContext('2d'), small = P.canvas(c.width / 24, c.height / 24); small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
    const s = small.getContext('2d').getImageData(0, 0, small.width, small.height), max = new Uint8ClampedArray(s.data.length);
    for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) { let best = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.max(0, Math.min(small.width - 1, x + dx)), yy = Math.max(0, Math.min(small.height - 1, y + dy)), i = (yy * small.width + xx) * 4; best = Math.max(best, s.data[i] * 0.3 + s.data[i + 1] * 0.59 + s.data[i + 2] * 0.11); } const i = (y * small.width + x) * 4; max[i] = max[i + 1] = max[i + 2] = best; max[i + 3] = 255; }
    small.getContext('2d').putImageData(new ImageData(max, small.width, small.height), 0, 0);
    const bg = P.canvas(c.width, c.height), bgx = bg.getContext('2d'); bgx.imageSmoothingQuality = 'high'; bgx.drawImage(small, 0, 0, c.width, c.height);
    const a = g.getImageData(0, 0, c.width, c.height), b = bgx.getImageData(0, 0, c.width, c.height).data, p = a.data;
    for (let i = 0; i < p.length; i += 4) {
      const k = 255 / Math.max(40, b[i]);
      let v = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) * k;
      if (filter === 'bw') v = v > 190 ? 255 : 0; else v = (v - 128) * 1.35 + 140;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(a, 0, 0);
  }
  tool('pdf-scan', 'Сканер в PDF', 'Снимите документ камерой: выравнивание листа, очистка фона, PDF', 'скан сканер камера фото документа в pdf skaner', (box, r) => {
    const filter = K.select([['doc', 'Документ: ровный белый фон'], ['bw', 'Чёрно-белый'], ['color', 'Цветной, без обработки']], 'doc'), work = el('div'), list = el('div', 'pdfthumbs'), ocr = K.check('Сразу распознать текст (OCR)', false), queue = [];
    let pages = [], editing = null;
    function drawList() {
      list.innerHTML = '';
      pages.forEach((p, i) => { const c = el('button', 'pdfthumb', `<span></span><small>${i + 1} ✕</small>`); c.type = 'button'; c.title = tr('Удалить'); c.firstChild.append(p.view); c.onclick = () => { pages.splice(i, 1); drawList(); }; list.append(c); });
    }
    async function next() {
      if (editing || !queue.length) return;
      const file = queue.shift(); editing = file; work.innerHTML = '';
      let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { K.toast('Не удалось открыть изображение'); editing = null; return next(); }
      const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), img = P.canvas(bmp.width * k, bmp.height * k); img.getContext('2d').drawImage(bmp, 0, 0, img.width, img.height); bmp.close();
      const pts = [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]].map(([x, y]) => [x * img.width, y * img.height]);
      const view = P.canvas(img.width, img.height); view.className = 'pdfcorners'; let grab = -1;
      const paint = () => { const g = view.getContext('2d'); g.drawImage(img, 0, 0); g.lineWidth = img.width / 220; g.strokeStyle = '#7c3aed'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.stroke(); g.fillStyle = 'rgba(124,58,237,.75)'; pts.forEach(p => { g.beginPath(); g.arc(p[0], p[1], img.width / 40, 0, 7); g.fill(); }); };
      const at = e => { const b = view.getBoundingClientRect(); return [Math.max(0, Math.min(img.width, (e.clientX - b.left) / b.width * img.width)), Math.max(0, Math.min(img.height, (e.clientY - b.top) / b.height * img.height))]; };
      view.onpointerdown = e => { const q = at(e); grab = pts.map((p, i) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i]).sort((a, b) => a[0] - b[0])[0][1]; view.setPointerCapture(e.pointerId); pts[grab] = q; paint(); };
      view.onpointermove = e => { if (grab >= 0) { pts[grab] = at(e); paint(); } };
      view.onpointerup = view.onpointercancel = () => { grab = -1; };
      const finish = keep => { try { if (keep) { const c = flatten(img, pts, filter.value); const t = P.canvas(120, 120 * c.height / c.width); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); pages.push({ canvas: c, view: t }); drawList(); } } catch (e) { K.toast(e.message); return; } work.innerHTML = ''; editing = null; next(); };
      work.append(K.note('Передвиньте точки на углы листа'), view, K.row(K.btn('✓ Добавить страницу', () => finish(true), 'pr'), K.btn('Пропустить', () => finish(false))));
      paint();
    }
    const add = files => { queue.push(...files.filter(isImage).slice(0, 30)); next(); };
    const camera = picker('Снять камерой', 'image/*', false, add); camera.querySelector('input').setAttribute('capture', 'environment');
    box.append(camera, picker('Выбрать готовые фото', 'image/*', true, add), K.field('Обработка', filter), work, list, ocr, K.row(K.btn('📄 Сделать PDF', () => r.run(async progress => {
      if (!pages.length) throw new Error(tr('Сначала добавьте хотя бы одну страницу'));
      const imgs = []; for (const p of pages) imgs.push({ bytes: await P.toBytes(p.canvas, 'image/jpeg', 0.85), w: p.canvas.width, h: p.canvas.height });
      let data = await P.fromImages(imgs, { size: 'a4', orient: 'auto', margin: 0 });
      if (ocr.box.checked) data = (await P.ocr(data, window.AppAPI.lang() === 'uz' ? 'uzb+rus' : 'rus+eng', { progress })).bytes;
      await r.result([{ name: 'scan.pdf', data }]);
    }), 'pr')), ...r.el);
  });

  /* ═════════ из PDF ═════════ */
  tool('pdf-pdf2jpg', 'PDF в JPG', 'Каждую страницу картинкой или достать все картинки из PDF', 'pdf в jpg png картинки извлечь изображения rasm', (box, r) => {
    const mode = K.select([['pages', 'Страницы в картинки'], ['images', 'Достать картинки из PDF']], 'pages'), dpi = K.select([['72', 'Обычное (72 dpi)'], ['150', 'Хорошее (150 dpi)'], ['300', 'Для печати (300 dpi)']], '150'), type = K.select([['jpg', 'JPG'], ['png', 'PNG']], 'jpg'), c = chooser('Какие страницы (пусто — все)');
    const opts = K.grid(K.field('Качество', dpi), K.field('Формат', type)), s = pdfSource({ onChange: onFirst(c.show) });
    mode.onchange = () => { opts.hidden = c.el.hidden = mode.value === 'images'; };
    box.append(s.el, K.field('Что сделать', mode), opts, c.el, K.row(K.btn('🖼 Преобразовать', () => r.run(async progress => {
      const it = s.one(); let files;
      if (mode.value === 'images') { files = (await P.extractImages(it.bytes, progress)).map((x, i) => ({ name: `${P.baseName(it.name)}-image${i + 1}.png`, data: x.data })); if (!files.length) throw new Error(tr('Картинок в этом PDF нет')); }
      else files = (await P.toImages(it.bytes, P.pages(c.field.value, it.pages, true), +dpi.value, type.value, progress)).map(x => ({ name: `${P.baseName(it.name)}-${x.page + 1}.${type.value}`, data: x.data }));
      files.zipName = P.baseName(it.name) + '-images'; await r.result(files);
    }), 'pr')), ...r.el);
  });
  function exportTool(id, title, desc, keys, options, ext, convert, note) {
    tool(id, title, desc, keys, (box, r) => {
      const mode = options ? K.select(options, options[0][0]) : null, s = pdfSource({ multiple: true, max: 20 });
      box.append(s.el, mode ? K.field('Режим', mode) : '', K.row(K.btn('⚙ Преобразовать', () => r.run(async progress => {
        const files = []; for (const it of s.ready()) files.push({ name: named(it, '', ext), data: await convert(it.bytes, mode && mode.value, progress) });
        files.zipName = 'converted'; await r.result(files);
      }), 'pr')), ...r.el, K.note(note));
    });
  }
  exportTool('pdf-pdf2word', 'PDF в Word', 'Документ .docx с абзацами, заголовками, таблицами и картинками', 'pdf в word docx ворд', [['edit', 'Редактируемый текст'], ['exact', 'Точный вид: страницы картинками']], 'docx', (b, m, p) => P.toWord(b, m, p),
    'Сложная вёрстка восстанавливается приблизительно: картинки ставятся после текста страницы, оформление упрощается. Сканы сначала распознайте.');
  exportTool('pdf-pdf2excel', 'PDF в Excel', 'Таблицы и текст из PDF в .xlsx', 'pdf в excel xlsx таблица эксель jadval', [['text', 'Весь текст: таблицы по столбцам'], ['grid', 'Строка в строку, по столбцам'], ['tables', 'Только найденные таблицы']], 'xlsx', (b, m, p) => P.toExcel(b, m, p),
    'Столбцы определяются по расположению текста. Проверьте результат, особенно объединённые ячейки. Сканы сначала распознайте.');
  exportTool('pdf-pdf2ppt', 'PDF в PowerPoint', 'Каждая страница — слайд .pptx', 'pdf в powerpoint pptx презентация taqdimot', [['edit', 'С редактируемыми надписями'], ['exact', 'Точный вид: слайды картинками']], 'pptx', (b, m, p) => P.toPowerPoint(b, m, p),
    'В режиме надписей фон слайда — картинка, а текст можно менять. Шрифт заменяется на стандартный.');
  exportTool('pdf-pdf2md', 'PDF в Markdown', 'Заголовки, списки, таблицы и ссылки в формате .md', 'pdf markdown md текст', null, 'md', (b, m, p) => P.toMarkdown(b, p).then(s => new TextEncoder().encode(s)),
    'Структура определяется по размеру и расположению текста. Сканы сначала распознайте.');
  exportTool('pdf-pdfa', 'PDF в PDF/A', 'Формат для длительного хранения и сдачи в архив (PDF/A-2b)', 'pdf/a pdfa архив хранение arxiv', null, 'pdf', (b, m, p) => P.pdfa(b, 'Document', p),
    'Страницы сохраняются картинками с невидимым текстом, добавляются цветовой профиль и метаданные PDF/A-2b. Официальным валидатором результат не проверяется: если получатель требует соответствие, проверьте файл, например, программой veraPDF.');

  /* ═════════ редактирование ═════════ */
  const SPOT_LIST = [['mc', 'В центре'], ['tl', 'Сверху слева'], ['tc', 'Сверху по центру'], ['tr', 'Сверху справа'], ['ml', 'Слева'], ['mr', 'Справа'], ['bl', 'Снизу слева'], ['bc', 'Снизу по центру'], ['br', 'Снизу справа']];
  tool('pdf-numbers', 'Номера страниц', 'Пронумеровать страницы: место, формат, размер', 'pdf номера страниц нумерация sahifa raqami', (box, r) => {
    const pos = K.select(SPOT_LIST.slice(1), 'bc'), fmt = K.select([['{n}', '1'], ['{n} / {total}', '1 / 10'], ['- {n} -', '- 1 -'], ['Стр. {n}', 'Стр. 1'], ['Страница {n} из {total}', 'Страница 1 из 10'], ['{n}-bet', '1-bet']], '{n}'), custom = K.input('', 'Свой формат: {n} — номер, {total} — всего', 80), start = numInput(1, 0, 100000), sz = numInput(11, 6, 48), color = colorInput('#000000'), range_ = K.input('', 'Пусто — все. Например: 2-', 100), s = pdfSource({ multiple: true });
    box.append(s.el, K.grid(K.field('Место', pos), K.field('Формат', fmt), K.field('Начать с', start), K.field('Размер шрифта', sz), K.field('Цвет', color)), K.field('Свой формат', custom), K.field('Какие страницы', range_),
      K.row(K.btn('🔢 Пронумеровать', () => r.run(async progress => { const l = s.ready(), files = []; for (let i = 0; i < l.length; i++) { progress(i + 1, l.length); files.push({ name: named(l[i], 'numbered'), data: await P.numbers(l[i].bytes, { position: pos.value, format: custom.value || fmt.value, start: start.value, size: +sz.value || 11, color: color.value, pages: range_.value }) }); } files.zipName = 'numbered'; await r.result(files); }), 'pr')), ...r.el);
  });
  tool('pdf-watermark', 'Водяной знак', 'Текст или картинка поверх страниц: прозрачность, угол, место', 'pdf водяной знак печать watermark suv belgisi', (box, r) => {
    const text = K.input('', 'Например: КОПИЯ или название фирмы', 120), pos = K.select(SPOT_LIST, 'mc'), op = range('Непрозрачность', 5, 100, 5, 30, v => v + '%'), ang = range('Угол', -90, 90, 5, 45, v => v + '°'), sz = range('Размер текста', 10, 120, 2, 48), scale = range('Размер картинки', 5, 100, 5, 35, v => v + '%'), color = colorInput('#cc0000'), tile = K.check('Плиткой по всей странице', false), range_ = K.input('', 'Пусто — все. Например: 1-3', 100);
    let img = null; const imgNote = el('p', 'hint');
    const pick = picker('Картинка вместо текста (необязательно)', 'image/*', false, async f => { try { img = (await P.image(f[0])).bytes; imgNote.innerHTML = esc(f[0].name) + ' '; imgNote.append(K.btn('✕ Убрать картинку', () => { img = null; imgNote.innerHTML = ''; })); } catch (e) { imgNote.textContent = '⚠ ' + e.message; } });
    const s = pdfSource({ multiple: true });
    box.append(s.el, K.field('Текст', text), pick, imgNote, K.grid(K.field('Место', pos), K.field('Цвет текста', color)), K.grid(op, ang, sz, scale), tile, K.field('Какие страницы', range_),
      K.row(K.btn('💧 Добавить знак', () => r.run(async progress => { const l = s.ready(), files = []; for (let i = 0; i < l.length; i++) { progress(i + 1, l.length); files.push({ name: named(l[i], 'watermark'), data: await P.watermark(l[i].bytes, { text: text.value, image: img, position: pos.value, opacity: op.input.value / 100, angle: +ang.input.value, size: +sz.input.value, scale: scale.input.value / 100, color: color.value, tile: tile.box.checked, pages: range_.value }) }); } files.zipName = 'watermark'; await r.result(files); }), 'pr')), ...r.el);
  });

  /* ───── лист с разметкой: надписи, фигуры, рисунок, картинки, поля ───── */
  const BOXY = ['rect', 'ellipse', 'mark', 'white', 'redact', 'crop', 'text', 'image', 'ftext', 'fcheck', 'fdrop', 'flist'];
  function stage(o) {
    const root = el('div', 'pdfstage'), tools = el('div', 'pdftools'), wrap = el('div', 'pdfsheet'), nav = el('div', 'dtrow'), base = el('canvas'), over = el('canvas', 'pdfover');
    const state = { el: root, objects: [], page: 0, count: 0, w: 595, h: 842, mode: o.tools[0][0], selected: null };
    let doc = null, token = 0, drag = null; const images = new Map();
    const buttons = o.tools.map(([m, label]) => { const b = K.btn(label, () => { state.mode = m; state.selected = null; sync(); paint(); }); b.dataset.mode = m; return b; });
    tools.append(...buttons, K.btn('↶ Отменить', () => { const i = state.objects.map(x => x.page).lastIndexOf(state.page); if (i >= 0) state.objects.splice(i, 1); else state.objects.pop(); state.selected = null; paint(); }));
    const del = K.btn('🗑 Удалить выбранное', () => { state.objects = state.objects.filter(x => x !== state.selected); state.selected = null; sync(); paint(); }); tools.append(del);
    const num = el('span', 'pdfnum');
    nav.append(K.btn('←', () => go(state.page - 1)), num, K.btn('→', () => go(state.page + 1)));
    const sync = () => { buttons.forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode)); del.hidden = !state.selected; over.style.touchAction = state.mode === 'select' && !state.selected ? 'pan-y' : 'none'; if (o.onSelect) o.onSelect(state.selected); };
    const imageEl = bytes => { if (!images.has(bytes)) { const i = new Image(); i.onload = paint; i.src = URL.createObjectURL(new Blob([bytes])); images.set(bytes, i); } return images.get(bytes); };
    const textSize = (g, x) => { g.font = `${x.bold ? 700 : 400} ${x.size}px "DejaVu Sans", Arial, sans-serif`; const rows = String(x.text).split('\n'); x.w = Math.max(10, ...rows.map(s => g.measureText(s).width)); x.h = x.size * 1.25 * rows.length; };
    function paint() {
      const g = over.getContext('2d'), s = over.width / state.w; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, over.width, over.height); g.setTransform(s, 0, 0, s, 0, 0);
      state.objects.filter(x => x.page === state.page).forEach(x => {
        g.save(); g.lineWidth = x.width || 2; g.strokeStyle = g.fillStyle = x.color || '#000'; g.lineCap = g.lineJoin = 'round';
        if (x.type === 'text') { textSize(g, x); g.textBaseline = 'alphabetic'; String(x.text).split('\n').forEach((t, i) => g.fillText(t, x.x, x.y + x.size * 0.93 + i * x.size * 1.25)); }
        else if (x.type === 'image') { const i = imageEl(x.image); if (i.complete && i.naturalWidth) g.drawImage(i, x.x, x.y, x.w, x.h); }
        else if (x.type === 'rect') g.strokeRect(x.x, x.y, x.w, x.h);
        else if (x.type === 'ellipse') { g.beginPath(); g.ellipse(x.x + x.w / 2, x.y + x.h / 2, x.w / 2, x.h / 2, 0, 0, 7); g.stroke(); }
        else if (x.type === 'mark') { g.globalAlpha = 0.4; g.fillRect(x.x, x.y, x.w, x.h); }
        else if (x.type === 'white') { g.fillStyle = '#fff'; g.fillRect(x.x, x.y, x.w, x.h); g.setLineDash([4, 3]); g.lineWidth = 0.8; g.strokeStyle = '#999'; g.strokeRect(x.x, x.y, x.w, x.h); }
        else if (x.type === 'redact') { g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(x.x, x.y, x.w, x.h); }
        else if (x.type === 'crop') { g.fillStyle = 'rgba(15,23,42,.45)'; g.beginPath(); g.rect(0, 0, state.w, state.h); g.rect(x.x, x.y, x.w, x.h); g.fill('evenodd'); g.strokeStyle = '#7c3aed'; g.strokeRect(x.x, x.y, x.w, x.h); }
        else if (/^f/.test(x.type)) { g.fillStyle = 'rgba(99,102,241,.18)'; g.fillRect(x.x, x.y, x.w, x.h); g.strokeStyle = '#4f46e5'; g.lineWidth = 1; g.strokeRect(x.x, x.y, x.w, x.h); g.fillStyle = '#312e81'; g.font = '8px sans-serif'; g.fillText((x.type === 'fcheck' ? '☐ ' : x.type === 'ftext' ? 'T ' : '▾ ') + (x.name || ''), x.x + 2, x.y + 9); }
        else { g.beginPath(); x.points.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); if (x.type === 'arrow') { const [a, b] = x.points, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(8, (x.width || 2) * 4); [2.6, -2.6].forEach(d => { g.beginPath(); g.moveTo(...b); g.lineTo(b[0] + n * Math.cos(ang + d), b[1] + n * Math.sin(ang + d)); g.stroke(); }); } }
        if (x === state.selected) { const b = bounds(x); g.setLineDash([5, 3]); g.lineWidth = 1; g.strokeStyle = '#7c3aed'; g.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); if (BOXY.includes(x.type)) { g.setLineDash([]); g.fillStyle = '#7c3aed'; g.fillRect(b.x + b.w - 5, b.y + b.h - 5, 10, 10); } }
        g.restore();
      });
    }
    function bounds(x) { if (x.points) { const xs = x.points.map(p => p[0]), ys = x.points.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; } return x; }
    const at = e => { const b = over.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * state.w, (e.clientY - b.top) / b.height * state.h]; };
    const find = ([px, py]) => state.objects.filter(x => x.page === state.page).reverse().find(x => { const b = bounds(x); return px >= b.x - 5 && px <= b.x + b.w + 5 && py >= b.y - 5 && py <= b.y + b.h + 5; });
    over.onpointerdown = e => {
      if (!doc) return;
      const p = at(e), sel = state.selected;
      if (sel && BOXY.includes(sel.type) && Math.hypot(p[0] - sel.x - sel.w, p[1] - sel.y - sel.h) < 12) drag = { kind: 'size', x: sel, from: p, start: { w: sel.w, h: sel.h, size: sel.size } };
      else if (state.mode === 'select') { state.selected = find(p) || null; if (state.selected) drag = { kind: 'move', x: state.selected, from: p, start: JSON.stringify(bounds(state.selected)), points: state.selected.points && state.selected.points.map(q => q.slice()) }; sync(); }
      else {
        const made = o.create(state.mode, p, state); if (!made) return;
        made.page = state.page; if (made.type === 'crop') state.objects = state.objects.filter(x => x.type !== 'crop');
        state.objects.push(made); state.selected = null;
        if (made.type === 'text' || made.type === 'image') { if (made.type === 'text') textSize(over.getContext('2d'), made); state.selected = made; state.mode = 'select'; drag = { kind: 'move', x: made, from: p, start: JSON.stringify(made) }; }
        else drag = { kind: made.points ? 'draw' : 'create', x: made, from: p };
        sync();
      }
      if (drag) { try { over.setPointerCapture(e.pointerId); } catch { /* перо уже отпущено */ } }
      paint();
    };
    over.onpointermove = e => {
      if (!drag) return;
      const p = at(e), x = drag.x, dx = p[0] - drag.from[0], dy = p[1] - drag.from[1];
      if (drag.kind === 'draw') { if (x.type === 'pen') x.points.push(p); else x.points[1] = p; }
      else if (drag.kind === 'create') Object.assign(x, { x: Math.max(0, Math.min(p[0], drag.from[0])), y: Math.max(0, Math.min(p[1], drag.from[1])), w: Math.min(state.w, Math.abs(dx)), h: Math.min(state.h, Math.abs(dy)), moved: true });
      else if (drag.kind === 'move') { if (drag.points) x.points = drag.points.map(q => [q[0] + dx, q[1] + dy]); else { const s = JSON.parse(drag.start); x.x = Math.max(-s.w / 2, Math.min(state.w - s.w / 2, s.x + dx)); x.y = Math.max(-s.h / 2, Math.min(state.h - s.h / 2, s.y + dy)); } }
      else if (x.type === 'text') x.size = Math.max(5, Math.min(200, drag.start.size * Math.max(0.1, (drag.start.w + dx) / drag.start.w)));
      else if (x.type === 'image') { const k = Math.max(0.05, (drag.start.w + dx) / drag.start.w); x.w = drag.start.w * k; x.h = drag.start.h * k; }
      else { x.w = Math.max(6, drag.start.w + dx); x.h = Math.max(6, drag.start.h + dy); }
      paint();
    };
    over.onpointerup = over.onpointercancel = () => {
      if (!drag) return;
      const x = drag.x;
      if (drag.kind === 'create' && (x.w < 5 || x.h < 5)) { if (/^f/.test(x.type)) { x.w = x.type === 'fcheck' ? 14 : 160; x.h = x.type === 'fcheck' ? 14 : x.type === 'flist' ? 60 : 20; } else state.objects = state.objects.filter(y => y !== x); }
      if (drag.kind === 'draw' && x.points.length < 3 && Math.hypot(x.points[0][0] - x.points[x.points.length - 1][0], x.points[0][1] - x.points[x.points.length - 1][1]) < 4) state.objects = state.objects.filter(y => y !== x);
      if (/^f/.test(x.type) && state.objects.includes(x)) { state.selected = x; sync(); }
      drag = null; paint();
    };
    async function go(n) {
      if (!doc) return;
      state.page = Math.max(0, Math.min(state.count - 1, n)); state.selected = null; sync();
      const my = ++token, width = Math.min(900, Math.max(280, wrap.clientWidth || 600)), page = await doc.getPage(state.page + 1), v = page.getViewport({ scale: 1 }), ratio = Math.min(2, window.devicePixelRatio || 1);
      const shot = await P.render(doc, state.page, width / v.width * ratio); if (my !== token) return;
      state.w = v.width; state.h = v.height; base.width = over.width = shot.canvas.width; base.height = over.height = shot.canvas.height; base.getContext('2d').drawImage(shot.canvas, 0, 0);
      num.textContent = `${state.page + 1} / ${state.count}`; paint(); if (o.onPage) o.onPage(state);
    }
    state.load = async it => {
      token++; state.objects = []; state.selected = null; root.hidden = !it;
      if (doc) { doc.destroy(); doc = null; }
      if (!it) return;
      doc = await P.openJs(it.bytes); state.count = doc.numPages; await go(0);
    };
    state.paint = paint; state.go = go; state.setMode = m => { state.mode = m; state.selected = null; sync(); paint(); };
    wrap.append(base, over); root.append(tools, nav, wrap); root.hidden = true; sync();
    return state;
  }
  const rectObj = (type, p, more) => ({ type, x: p[0], y: p[1], w: 0, h: 0, ...more });

  tool('pdf-crop', 'Обрезать PDF', 'Обрезать поля или выделить нужную область', 'pdf обрезать поля crop qirqish', (box, r) => {
    const all = K.check('Применить ко всем страницам', true), st = stage({ tools: [['crop', '▭ Выделить область'], ['select', '✋ Двигать']], create: (m, p) => rectObj('crop', p) });
    const s = pdfSource({ onChange: onFirst(it => st.load(it).catch(() => {})) });
    const auto = () => r.run(async () => { const it = s.one(); await P.withJs(it.bytes, async d => { const x = P.contentBox((await P.render(d, st.page, 1)).canvas); st.objects = [{ type: 'crop', page: st.page, x: x.x * st.w, y: x.y * st.h, w: x.w * st.w, h: x.h * st.h }]; st.paint(); }); });
    box.append(s.el, st.el, all, K.row(K.btn('✨ Убрать пустые поля', auto), K.btn('✂️ Обрезать', () => r.run(async () => {
      const it = s.one(), c = st.objects.find(x => x.type === 'crop'); if (!c) throw new Error(tr('Выделите область на странице'));
      const idx = all.box.checked ? P.pages('', it.pages, true) : [c.page];
      await r.result([{ name: named(it, 'cropped'), data: await P.crop(it.bytes, idx, { x: c.x / st.w, y: c.y / st.h, w: c.w / st.w, h: c.h / st.h }) }]);
    }), 'pr')), ...r.el, K.note('Обрезка только скрывает остальное: оно остаётся внутри файла. Чтобы удалить навсегда, используйте «Замазать данные».'));
  });

  tool('pdf-edit', 'Редактировать PDF', 'Добавить текст, фигуры, стрелки, рисунок, выделение и картинки', 'pdf редактировать писать на pdf edit tahrirlash', (box, r) => {
    const text = K.area(2, 'Текст надписи'), color = colorInput('#1d4ed8'), sz = numInput(16, 5, 200), width = numInput(2, 1, 30), bold = K.check('Жирный', false);
    let img = null;
    const st = stage({
      tools: [['text', 'T Текст'], ['pen', '✏️ Рисовать'], ['mark', '🖍 Выделить'], ['rect', '▭ Рамка'], ['ellipse', '◯ Овал'], ['line', '╱ Линия'], ['arrow', '➜ Стрелка'], ['white', '⬜ Закрыть белым'], ['image', '🖼 Картинка'], ['select', '✋ Двигать']],
      create(m, p) {
        const c = color.value, w = +width.value || 2;
        if (m === 'text') { if (!text.value.trim()) { K.toast('Сначала напишите текст в поле'); return null; } return { type: 'text', x: p[0], y: p[1], text: text.value, size: +sz.value || 16, color: c, bold: bold.box.checked }; }
        if (m === 'image') { if (!img) { K.toast('Сначала выберите картинку'); return null; } const iw = Math.min(st.w * 0.4, img.w * 0.75), ih = iw * img.h / img.w; return { type: 'image', x: p[0] - iw / 2, y: p[1] - ih / 2, w: iw, h: ih, image: img.bytes }; }
        if (m === 'pen' || m === 'line' || m === 'arrow') return { type: m, points: m === 'pen' ? [p] : [p, p.slice()], color: c, width: w };
        return rectObj(m, p, { color: m === 'mark' ? '#facc15' : c, width: w });
      },
      onSelect: x => { if (x && x.type === 'text') { text.value = x.text; color.value = x.color; sz.value = Math.round(x.size); bold.box.checked = x.bold; } },
    });
    const apply = () => { const x = st.selected; if (!x) return; if (x.type === 'text') { x.text = text.value; x.size = +sz.value || x.size; x.bold = bold.box.checked; } if (x.type !== 'mark') x.color = color.value; if (x.width && !x.type.startsWith('f') && x.points) x.width = +width.value || x.width; st.paint(); };
    [text, color, sz, width].forEach(i => i.addEventListener('input', apply)); bold.box.addEventListener('change', apply);
    const pick = picker('Выбрать картинку для вставки', 'image/*', false, async f => { try { img = await P.image(f[0]); st.setMode('image'); K.toast('Нажмите на страницу, куда вставить'); } catch (e) { K.toast(e.message); } });
    const s = pdfSource({ onChange: onFirst(it => st.load(it).catch(() => {})) });
    box.append(s.el, K.field('Текст', text), K.grid(K.field('Цвет', color), K.field('Размер текста', sz), K.field('Толщина линии', width)), bold, pick, st.el,
      K.row(K.btn('💾 Сохранить PDF', () => r.run(async () => { const it = s.one(); await r.result([{ name: named(it, 'edited'), data: await P.draw(it.bytes, st.objects) }]); }), 'pr')), ...r.el, K.note('Изменить уже напечатанный в PDF текст нельзя: закройте его белым и напишите новый. Выбранный объект можно двигать, а за квадрат в углу — менять размер.'));
  });

  /* ───── подпись ───── */
  function trimmed(c) {
    const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const out = P.canvas(x1 - x0 + 9, y1 - y0 + 9); out.getContext('2d').drawImage(c, x0 - 4, y0 - 4, out.width, out.height, 0, 0, out.width, out.height); return out;
  }
  tool('pdf-sign', 'Подписать PDF', 'Нарисовать, напечатать или загрузить подпись и поставить на страницы', 'pdf подписать подпись печать sign imzo', (box, r) => {
    const pad = P.canvas(600, 200); pad.className = 'pdfpad'; const g = pad.getContext('2d'); let down = false, sig = null;
    const ink = colorInput('#0b3d91'), name = K.input('', 'Или напечатайте имя', 60), preview = el('p', 'hint');
    const pt = e => { const b = pad.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * pad.width, (e.clientY - b.top) / b.height * pad.height]; };
    pad.onpointerdown = e => { down = true; try { pad.setPointerCapture(e.pointerId); } catch { /* ok */ } g.beginPath(); g.moveTo(...pt(e)); };
    pad.onpointermove = e => { if (!down) return; g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink.value; g.lineTo(...pt(e)); g.stroke(); };
    pad.onpointerup = pad.onpointercancel = () => { down = false; };
    const st = stage({
      tools: [['image', '✍️ Поставить подпись'], ['text', '📅 Дата'], ['select', '✋ Двигать']],
      create(m, p) {
        if (m === 'text') return { type: 'text', x: p[0], y: p[1], text: new Date().toLocaleDateString('ru-RU'), size: 12, color: '#000000' };
        if (!sig) { K.toast('Сначала создайте подпись'); return null; }
        const w = Math.min(160, st.w * 0.35), h = w * sig.h / sig.w; return { type: 'image', x: p[0] - w / 2, y: p[1] - h / 2, w, h, image: sig.bytes };
      },
    });
    async function use(c) { const t = c && trimmed(c); if (!t) throw new Error(tr('Подпись пустая')); sig = { bytes: await P.toBytes(t, 'image/png'), w: t.width, h: t.height }; preview.textContent = '✓ ' + tr('Подпись готова: нажмите на страницу, где она должна стоять'); st.setMode('image'); }
    const guard = fn => () => fn().catch(e => { preview.textContent = '⚠ ' + e.message; });
    const typed = guard(async () => { if (!name.value.trim()) throw new Error(tr('Напишите имя')); const c = P.canvas(900, 200), x = c.getContext('2d'); x.font = 'italic 90px "Segoe Script", "Dancing Script", cursive'; x.fillStyle = ink.value; x.textBaseline = 'middle'; x.fillText(name.value.trim(), 20, 100, 860); await use(c); });
    const upload = picker('Фото подписи или печати (белый фон уберётся)', 'image/*', false, f => guard(async () => { const bmp = await createImageBitmap(f[0], { imageOrientation: 'from-image' }), k = Math.min(1, 1200 / bmp.width), c = P.canvas(bmp.width * k, bmp.height * k), x = c.getContext('2d'); x.drawImage(bmp, 0, 0, c.width, c.height); const im = x.getImageData(0, 0, c.width, c.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const light = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (light > 200) d[i + 3] = 0; else if (light > 150) d[i + 3] *= (200 - light) / 50; } x.putImageData(im, 0, 0); await use(c); })());
    const every = K.check('Повторить на всех страницах в том же месте', false);
    const s = pdfSource({ onChange: onFirst(it => st.load(it).catch(() => {})) });
    box.append(s.el, h3('Ваша подпись'), pad, K.grid(K.field('Цвет чернил', ink), K.field('Имя', name)), K.row(K.btn('✓ Взять нарисованную', guard(() => use(pad)), 'pr'), K.btn('⌨️ Взять напечатанную', typed), K.btn('Очистить', () => g.clearRect(0, 0, pad.width, pad.height))), upload, preview, st.el, every,
      K.row(K.btn('💾 Сохранить подписанный PDF', () => r.run(async () => {
        const it = s.one(); let list = st.objects;
        if (every.box.checked) list = list.flatMap(o => (o.type === 'image' ? P.pages('', it.pages, true).map(page => ({ ...o, page })) : [o]));
        await r.result([{ name: named(it, 'signed'), data: await P.draw(it.bytes, list) }]);
      }), 'pr')), ...r.el, K.note('Это изображение подписи, а не электронная цифровая подпись (ЭЦП). Юридической силы ЭЦП оно не даёт. Запрос подписи у других людей здесь не поддерживается: отправьте им файл.'));
  });

  tool('pdf-redact', 'Замазать данные в PDF', 'Навсегда удалить пароли, номера, суммы и фрагменты', 'pdf замазать скрыть удалить данные redact yashirish', (box, r) => {
    const q = K.input('', 'Найти и замазать: слово, номер, фамилию', 100), found = el('p', 'hint');
    const st = stage({ tools: [['redact', '⬛ Замазать область'], ['select', '✋ Двигать']], create: (m, p) => rectObj('redact', p) });
    const s = pdfSource({ onChange: onFirst(it => { found.textContent = ''; st.load(it).catch(() => {}); }) });
    const search = () => r.run(async () => {
      const it = s.one(), x = await P.findText(it.bytes, q.value); let n = 0;
      Object.entries(x).forEach(([page, list]) => list.forEach(b => { st.objects.push({ type: 'redact', page: +page, ...b }); n++; }));
      found.textContent = n ? tr('Отмечено мест') + ': ' + n + ' (' + tr('стр.') + ' ' + Object.keys(x).map(i => +i + 1).join(', ') + '). ' + tr('Проверьте страницы перед сохранением.') : tr('Ничего не найдено. В сканах сначала распознайте текст или замажьте область вручную.');
      st.paint(); if (n) await st.go(+Object.keys(x)[0]);
    });
    q.onkeydown = e => { if (e.key === 'Enter') search(); };
    box.append(s.el, K.field('Поиск по тексту', q), K.row(K.btn('🔍 Найти и отметить', search)), found, st.el,
      K.row(K.btn('⬛ Замазать навсегда', () => r.run(async progress => {
        const it = s.one(), rects = {}; st.objects.filter(o => o.w > 1 && o.h > 1).forEach(o => (rects[o.page] || (rects[o.page] = [])).push(o));
        await r.result([{ name: named(it, 'redacted'), data: await P.redact(it.bytes, rects, progress) }]);
      }), 'pr')), ...r.el, K.note('Все страницы пересобираются в картинки, поэтому скрытое нельзя восстановить; закладки, поля, вложения и свойства файла удаляются. Остальной текст остаётся доступным для поиска (строки, задетые чёрными прямоугольниками, из поиска убираются).'));
  });

  tool('pdf-forms', 'PDF-формы', 'Заполнить поля формы или сделать свой PDF с полями', 'pdf форма поля заполнить анкета forms shakl', (box, r) => {
    const mode = K.select([['fill', 'Заполнить форму'], ['make', 'Создать поля']], 'fill'), fillBox = el('div'), makeBox = el('div'), inputs = new Map(), flat = K.check('Закрепить значения (поля больше нельзя будет менять)', false);
    const fname = K.input('', 'Название поля', 60), options = K.input('', 'Варианты через ;', 300);
    const KIND = { ftext: 'text', fcheck: 'check', fdrop: 'dropdown', flist: 'list' };
    const st = stage({ tools: [['ftext', 'T Текст'], ['fcheck', '☐ Галочка'], ['fdrop', '▾ Выбор'], ['flist', '☰ Список'], ['select', '✋ Двигать']], create: (m, p) => rectObj(m, p, { name: fname.value.trim(), options: options.value }), onSelect: x => { if (x) { fname.value = x.name || ''; options.value = x.options || ''; } } });
    [fname, options].forEach(i => i.addEventListener('input', () => { if (st.selected) { st.selected.name = fname.value.trim(); st.selected.options = options.value; st.paint(); } }));
    async function read(it) {
      inputs.clear(); fillBox.innerHTML = '';
      if (!it) return;
      const list = await P.formFields(it.bytes);
      if (!list.length) { fillBox.append(K.note('В этом PDF нет полей для заполнения. Переключитесь на «Создать поля» или напишите поверх через «Редактировать PDF».')); return; }
      list.slice(0, 300).forEach(f => {
        let node, get;
        if (f.kind === 'check') { node = K.check(f.name, f.value); get = () => node.box.checked; fillBox.append(node); }
        else {
          if (f.kind === 'text') { node = f.multiline ? K.area(3) : K.input('', '', f.max || 2000); node.value = f.value; get = () => node.value; }
          else { node = el('select'); node.multiple = f.kind === 'list'; (f.kind === 'list' ? f.options : ['', ...f.options]).forEach(v => { const o = el('option', '', esc(v || '—')); o.value = v; o.selected = [].concat(f.value).includes(v); node.append(o); }); get = () => (f.kind === 'list' ? [...node.selectedOptions].map(o => o.value) : node.value); }
          const l = el('label', 'field'); l.append(el('span', '', esc(f.name)), node); fillBox.append(l);
        }
        inputs.set(f.name, get);
      });
    }
    const s = pdfSource({ onChange: onFirst(it => { read(it).catch(e => { fillBox.textContent = e.message; }); st.load(mode.value === 'make' ? it : null).catch(() => {}); }) });
    mode.onchange = () => { fillBox.hidden = flat.hidden = mode.value !== 'fill'; makeBox.hidden = mode.value !== 'make'; const it = s.items[0]; st.load(mode.value === 'make' && it && it.bytes ? it : null).catch(() => {}); };
    const detect = () => r.run(async () => { const it = s.one(), found = await P.detectFields(it.bytes); if (!found.length) throw new Error(tr('Мест для полей не найдено: расставьте их вручную')); st.objects.push(...found.map((f, i) => ({ ...f, type: f.kind === 'check' ? 'fcheck' : 'ftext', name: 'field' + (i + 1) }))); st.paint(); await st.go(found[0].page); r.status.textContent = tr('Добавлено полей') + ': ' + found.length; });
    makeBox.append(K.row(K.btn('✨ Найти поля автоматически', detect)), K.grid(K.field('Название поля', fname), K.field('Варианты для списка', options)), st.el); makeBox.hidden = true;
    box.append(s.el, K.field('Что сделать', mode), fillBox, flat, makeBox, K.row(K.btn('💾 Сохранить PDF', () => r.run(async () => {
      const it = s.one();
      if (mode.value === 'fill') { if (!inputs.size) throw new Error(tr('В этом PDF нет полей для заполнения. Переключитесь на «Создать поля» или напишите поверх через «Редактировать PDF».')); const v = {}; inputs.forEach((get, name) => { v[name] = get(); }); await r.result([{ name: named(it, 'filled'), data: await P.fill(it.bytes, v, flat.box.checked) }]); }
      else await r.result([{ name: named(it, 'form'), data: await P.addFields(it.bytes, st.objects.map(o => ({ ...o, kind: KIND[o.type], options: String(o.options || '').split(';') }))) }]);
    }), 'pr')), ...r.el);
  });

  /* ═════════ защита ═════════ */
  tool('pdf-unlock', 'Снять пароль с PDF', 'Убрать пароль и ограничения, если вы знаете пароль', 'pdf снять пароль разблокировать unlock parolni olib tashlash', (box, r) => {
    const s = source({ kind: 'raw', multiple: true, test: isPdf }), pw = el('input'); pw.type = 'password'; pw.autocomplete = 'off'; pw.placeholder = tr('Если файл не просит пароль — оставьте пустым');
    box.append(s.el, K.field('Пароль от файла', pw), K.row(K.btn('🔓 Снять защиту', () => r.run(async () => {
      const files = [];
      for (const it of s.ready()) {
        let locked = false; try { await P.load(it.bytes); } catch (e) { if (e.code === 'password') locked = true; else throw e; }
        if (!locked) throw new Error(it.name + ': ' + tr('на этом файле нет защиты'));
        files.push({ name: named(it, 'unlocked'), data: await P.decrypt(it.bytes, pw.value) });
      }
      files.zipName = 'unlocked'; await r.result(files); pw.value = '';
    }), 'pr')), ...r.el, K.note('Снимайте защиту только с файлов, на которые у вас есть право. Подобрать забытый пароль приложение не может.'));
  });
  tool('pdf-protect', 'Защитить PDF паролем', 'Шифрование AES-256, запрет печати, копирования и изменения', 'pdf пароль защитить зашифровать protect parol qo‘yish', (box, r) => {
    const s = pdfSource({ multiple: true }), a = el('input'), b = el('input'); a.type = b.type = 'password'; a.autocomplete = b.autocomplete = 'new-password';
    const print = K.check('Разрешить печать', true), copy = K.check('Разрешить копирование текста', true), edit = K.check('Разрешить изменения', true), show = K.check('Показать пароль', false);
    show.box.onchange = () => { a.type = b.type = show.box.checked ? 'text' : 'password'; };
    box.append(s.el, K.grid(K.field('Пароль (латиницей, от 4 знаков)', a), K.field('Повторите пароль', b)), show, print, copy, edit, K.row(K.btn('🔒 Защитить', () => r.run(async () => {
      if (a.value !== b.value) throw new Error(tr('Пароли не совпадают'));
      const files = []; for (const it of s.ready()) files.push({ name: named(it, 'protected'), data: await P.protect(it.bytes, { password: a.value, print: print.box.checked, copy: copy.box.checked, edit: edit.box.checked }) });
      files.zipName = 'protected'; await r.result(files); a.value = b.value = '';
    }), 'pr')), ...r.el, K.note('Запишите пароль: без него файл открыть нельзя, и приложение его не хранит. Запреты печати и копирования соблюдают не все программы.'));
  });
  tool('pdf-compare', 'Сравнить PDF', 'Найти различия двух версий документа: текст и вид страниц', 'pdf сравнить различия версии compare solishtirish', (box, r) => {
    const a = pdfSource({ label: 'Первый файл (старая версия)', noHandoff: true }), b = pdfSource({ label: 'Второй файл (новая версия)', noHandoff: true }), view = el('div');
    box.append(a.el, b.el, K.row(K.btn('⚖️ Сравнить', () => r.run(async progress => {
      view.innerHTML = '';
      const list = await P.compare(a.one().bytes, b.one().bytes, progress);
      const changed = list.filter(p => !p.sameText || p.part > 0.0005 || p.only);
      r.status.textContent = changed.length ? tr('Отличаются страницы') + ': ' + changed.map(p => p.page + 1).join(', ') : '✓ ' + tr('Различий не найдено');
      changed.slice(0, 40).forEach(p => {
        const d = el('details', 'pdfcmp'); d.open = changed.length < 4;
        d.append(el('summary', '', `${esc(tr('Страница'))} ${p.page + 1} · ${p.only ? esc(tr(p.only === 'a' ? 'есть только в первом файле' : 'есть только во втором файле')) : `${p.sameText ? esc(tr('текст тот же')) : esc(tr('изменён текст'))}, ${esc(tr('отличается вид'))}: ${(p.part * 100).toFixed(1)}%`}`));
        const pics = el('div', 'pdfpair'); [['Было', p.before], ['Стало', p.after], ['Различия', p.diff]].forEach(([t, c]) => { const f = el('figure'); f.append(el('figcaption', '', esc(tr(t))), c); pics.append(f); });
        d.append(pics); if (!p.sameText) d.append(el('div', 'aidiff', p.a.length + p.b.length < 30000 ? window.AI.diffHtml(p.a, p.b) : esc(tr('Слишком много текста для построчного сравнения'))));
        view.append(d);
      });
    }), 'pr')), ...r.el, view);
  });

  /* ═════════ ИИ ═════════ */
  function aiTool(id, title, desc, keys, render) {
    K.register(id, title, desc, keys, box => { const r = runner(box); box.append(window.AI.keyBox()); render(box, r); box.append(K.note('Документ отправляется в Anthropic (Claude) только после нажатия кнопки.')); }, 'pdf');
  }
  const langSelect = () => K.select(P.LANGS.map(l => [l[0], l[1]]), window.AppAPI.lang() === 'uz' ? 'uz' : 'ru');
  const stopper = () => { let c = null; const b = K.btn('⏹ Остановить', () => c && c.abort()); b.hidden = true; return { el: b, run: async fn => { c = new AbortController(); b.hidden = false; try { return await fn(c.signal); } finally { b.hidden = true; c = null; } } }; };
  aiTool('pdf-ai-summary', 'Краткое содержание PDF', 'ИИ перескажет документ: главное, суммы, сроки', 'pdf краткое содержание пересказ ии summary qisqacha', (box, r) => {
    const s = pdfSource(), lang = langSelect(), len = K.select([['short', 'Коротко: 5–7 пунктов'], ['mid', 'Средне'], ['long', 'Подробно по разделам']], 'mid'), out = el('div', 'aimd'), stop = stopper(); let text = '';
    const tools = K.row(K.btn('📋 Копировать', () => K.copy(text)), K.btn('💾 Скачать .md', () => K.download(blobOf(text, 'a.md'), 'summary.md'))); tools.hidden = true;
    box.append(s.el, K.grid(K.field('Язык ответа', lang), K.field('Объём', len)), K.row(K.btn('🤖 Пересказать', () => r.run(async () => {
      const it = s.one(); text = ''; out.innerHTML = ''; tools.hidden = true;
      await stop.run(async signal => { text = await P.summarize(it.bytes, it.name, { lang: lang.value, length: len.value }, { text: d => { text += d; window.AI.show(out, text); } }, signal); });
      window.AI.show(out, text); tools.hidden = false;
    }, 'Читаю документ…'), 'pr'), stop.el), ...r.el, out, tools, K.note('До 100 страниц и 20 МБ. Читаются и сканы. Важные цифры сверяйте с оригиналом.'));
  });
  aiTool('pdf-translate', 'Перевести PDF', 'Перевод документа ИИ с сохранением расположения на странице', 'pdf перевести перевод translate tarjima', (box, r) => {
    const s = pdfSource(), lang = langSelect(), stop = stopper(); lang.value = window.AppAPI.lang() === 'uz' ? 'ru' : 'uz';
    box.append(s.el, K.field('Перевести на', lang), K.row(K.btn('🌐 Перевести', () => r.run(async progress => {
      const it = s.one(); const x = await stop.run(signal => P.translate(it.bytes, { lang: lang.value }, progress, signal));
      await r.result([{ name: named(it, lang.value), data: x.bytes }]);
      r.out.append(K.row(K.btn('📄 Только перевод (.md)', () => K.download(blobOf(x.text, 'a.md'), named(it, lang.value, 'md'))), K.btn('📋 Копировать текст', () => K.copy(x.text))));
    }), 'pr'), stop.el), ...r.el, K.note('До 60 страниц. Расположение сохраняется приблизительно: если перевод длиннее, шрифт уменьшается. Сканы сначала распознайте. Проверяйте перевод перед отправкой.'));
  });

  /* ═════════ сценарии ═════════ */
  const STEPS = {
    compress: ['Сжать', b => P.compress(b, 'mid').then(x => x.bytes)], gray: ['Сделать чёрно-белым', async b => P.save(await P.raster(b, { gray: true, scale: 2 }))],
    numbers: ['Пронумеровать страницы', b => P.numbers(b, { format: '{n} / {total}', position: 'bc' })], watermark: ['Водяной знак', (b, v) => P.watermark(b, { text: v, angle: 45, opacity: 0.2, size: 56 }), 'Текст знака'],
    rotate: ['Повернуть на 90°', async b => P.rotate(b, P.pages('', await P.count(b), true), 90)], ocr: ['Распознать текст', b => P.ocr(b, 'rus+eng', { skipText: true }).then(x => x.bytes)],
    protect: ['Защитить паролем', (b, v) => P.protect(b, { password: v }), 'Пароль (не сохраняется)'],
  };
  async function runFlow(bytes, steps, values) { let b = bytes; for (let i = 0; i < steps.length; i++) b = await STEPS[steps[i].id][1](b, steps[i].id === 'protect' ? values.protect : steps[i].value); return b; }
  tool('pdf-flow', 'Сценарии PDF', 'Несколько действий подряд над одним или многими файлами', 'pdf сценарий пакетная обработка workflow ketma-ket', (box, r) => {
    let steps = J('pdfflow:v1', []).filter(x => STEPS[x.id]); const values = {}, list = el('div', 'wklist'), add = K.select([['', '＋ Добавить действие…'], ...Object.entries(STEPS).map(([id, x]) => [id, x[0]])], ''), merge = K.check('Сначала объединить все файлы в один', false), s = pdfSource({ multiple: true });
    const store = () => { try { localStorage.setItem('pdfflow:v1', JSON.stringify(steps.map(x => ({ id: x.id, value: x.id === 'protect' ? '' : x.value || '' })))); } catch { /* память */ } };
    function draw() {
      list.innerHTML = '';
      steps.forEach((x, i) => {
        const row = el('div', 'wkrow'), up = el('button', 'wkok', '↑'), del = el('button', 'wkdel', '✕'); up.type = del.type = 'button'; up.disabled = !i;
        up.onclick = () => { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; store(); draw(); }; del.onclick = () => { steps.splice(i, 1); store(); draw(); };
        const body = el('div', 'wkbody', `<b>${i + 1}. ${esc(tr(STEPS[x.id][0]))}</b>`);
        if (STEPS[x.id][2]) { const v = K.input(x.id === 'protect' ? values.protect || '' : x.value || '', STEPS[x.id][2], 100); if (x.id === 'protect') v.type = 'password'; v.oninput = () => { if (x.id === 'protect') values.protect = v.value; else { x.value = v.value; store(); } }; body.append(v); }
        row.append(up, body, del); list.append(row);
      });
      if (!steps.length) list.append(K.note('Действий пока нет'));
    }
    add.onchange = () => { if (add.value) { steps.push({ id: add.value, value: '' }); add.value = ''; store(); draw(); } };
    box.append(s.el, merge, list, add, K.row(K.btn('▶ Выполнить', () => r.run(async progress => {
      if (!steps.length) throw new Error(tr('Добавьте хотя бы одно действие'));
      if (steps.some((x, i) => x.id === 'protect' && i !== steps.length - 1)) throw new Error(tr('«Защитить паролем» должно быть последним действием'));
      let inputs = s.ready().map(i => ({ name: i.name, bytes: i.bytes })); if (merge.box.checked && inputs.length > 1) inputs = [{ name: 'merged.pdf', bytes: await P.merge(inputs.map(i => i.bytes)) }];
      const files = []; for (let i = 0; i < inputs.length; i++) { progress(i + 1, inputs.length); files.push({ name: named(inputs[i], 'done'), data: await runFlow(inputs[i].bytes, steps, values) }); }
      files.zipName = 'done'; await r.result(files);
    }), 'pr')), ...r.el);
    draw();
  });

  Object.assign(P, { ui: { toSpec, flatten, STEPS, runFlow } });
})();
