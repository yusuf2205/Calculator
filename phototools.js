/* Фото: сжатие, фото → PDF, сканер документов, фото на документы, скрытие данных, водяной знак, карточка товара
   и маленькие фото товаров для сметы и предложения. Всё обрабатывается на устройстве, фото никуда не отправляются. */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, note, field, input, select, check, grid, toast, download, canShareFiles, filePick, register, words } = K;
  const MAX_SIDE = 4096;
  const kb = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const stem = name => String(name || 'photo').replace(/\.[^.]+$/, '').replace(/[^\wа-яё-]+/gi, '-').slice(0, 40) || 'photo';

  /* ───── общие операции с картинками ───── */
  const canvas = (w, h, bg) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); if (bg) { const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } return c; };
  const viaImg = file => new Promise((ok, no) => { const url = URL.createObjectURL(file), i = new Image(); i.onload = () => { URL.revokeObjectURL(url); ok(i); }; i.onerror = () => { URL.revokeObjectURL(url); no(new Error('img')); }; i.src = url; });
  /* фото → canvas с учётом поворота из камеры; очень большие уменьшаются */
  async function loadPhoto(file, max = MAX_SIDE) {
    let src; try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { src = await viaImg(file); }
    const k = Math.min(1, max / Math.max(src.width, src.height)), c = canvas(src.width * k, src.height * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); if (src.close) src.close();
    return c;
  }
  const flat = (src, w = src.width, h = src.height) => { const c = canvas(w, h, '#fff'), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };
  const toBlob = (c, type = 'image/jpeg', q = .9) => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('blob'))), type, q));
  const turn = c => { const r = canvas(c.height, c.width), g = r.getContext('2d'); g.translate(r.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); return r; };
  const jpegBytes = async (c, q) => new Uint8Array(await (await toBlob(flat(c), 'image/jpeg', q)).arrayBuffer());
  const bad = () => toast('Не удалось открыть фото. Подойдут JPG, PNG и WebP.');
  /* в JPEG записываем 300 точек на дюйм, чтобы при печати сохранились сантиметры */
  function setDpi(bytes, dpi) {
    if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF && bytes[3] === 0xE0 && String.fromCharCode(bytes[6], bytes[7], bytes[8], bytes[9]) === 'JFIF') { bytes[13] = 1; bytes[14] = dpi >> 8; bytes[15] = dpi & 255; bytes[16] = dpi >> 8; bytes[17] = dpi & 255; }
    return bytes;
  }
  /* подбор качества и размера под заданный объём файла; encode(масштаб, качество) → { size } */
  async function fitToLimit(encode, limit, lossy = true) {
    let scale = 1, best = null;
    for (let step = 0; step < 14; step++) {
      if (!lossy) { const b = await encode(scale, 1); best = b; if (b.size <= limit) return { blob: b, scale, quality: 1, ok: true }; scale *= .8; continue; }
      const high = await encode(scale, .92); if (high.size <= limit) return { blob: high, scale, quality: .92, ok: true };
      const low = await encode(scale, .5); best = low;
      if (low.size <= limit) {
        let a = .5, b = .92, fit = low;
        for (let i = 0; i < 5; i++) { const m = (a + b) / 2, x = await encode(scale, m); if (x.size <= limit) { a = m; fit = x; } else b = m; }
        return { blob: fit, scale, quality: a, ok: true };
      }
      scale *= Math.max(.5, Math.min(.85, Math.sqrt(limit / low.size)));
    }
    return { blob: best, scale, quality: .5, ok: false };
  }
  /* готовый файл: размер, скачать, поделиться */
  function fileRow(blob, name, preview) {
    const d = el('div', 'tlfile');
    if (preview && /^image\//.test(blob.type)) { const i = el('img'); i.src = URL.createObjectURL(blob); i.alt = ''; i.onload = () => URL.revokeObjectURL(i.src); d.append(i); }
    const info = el('div', 'tlinfo', `<b>${esc(name)}</b><small>${esc(kb(blob.size))}</small>`), acts = el('div', 'dtrow');
    acts.append(btn('⬇ Скачать', () => download(blob, name), 'pr'));
    const file = new File([blob], name, { type: blob.type });
    if (canShareFiles([file])) acts.append(btn('↗ Поделиться', () => navigator.share({ files: [file] }).catch(() => {})));
    info.append(acts); d.append(info); return d;
  }

  /* ───────────── сжать и изменить размер ───────────── */
  register('ph-resize', 'Сжать и уменьшить фото', 'Уложить фото в лимит, например «до 200 КБ», или изменить размер', 'сжать фото уменьшить размер килобайт jpg png webp rasm siqish', box => {
    const limit = select([['0', 'Без ограничения'], ['100', 'до 100 КБ'], ['200', 'до 200 КБ'], ['500', 'до 500 КБ'], ['1024', 'до 1 МБ'], ['2048', 'до 2 МБ'], ['own', 'Своё значение']], '200');
    const mine = input('', 'КБ', 6); mine.inputMode = 'numeric'; const mineF = field('Лимит, КБ', mine); mineF.hidden = true;
    const side = select([['0', 'Как есть'], ['3000', '3000 px'], ['2000', '2000 px'], ['1280', '1280 px'], ['800', '800 px'], ['400', '400 px']], '0');
    const fmt = select([['image/jpeg', 'JPG'], ['image/webp', 'WebP'], ['image/png', 'PNG']], 'image/jpeg');
    const out = el('div', 'tllist'), status = el('p', 'hint'); let files = [], run = 0;
    const work = async () => {
      const my = ++run; out.innerHTML = '';
      const lim = (limit.value === 'own' ? Number(mine.value) || 0 : Number(limit.value)) * 1024, type = fmt.value;
      for (let n = 0; n < files.length; n++) {
        status.textContent = `${tr('Обрабатываю')} ${n + 1}/${files.length}…`;
        try {
          const src = await loadPhoto(files[n]), max = Number(side.value), base = max ? Math.min(1, max / Math.max(src.width, src.height)) : 1;
          let last = null;
          const encode = (scale, q) => { const w = src.width * base * scale, h = src.height * base * scale; let c; if (type === 'image/jpeg') c = flat(src, w, h); else { c = canvas(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); } last = c; return toBlob(c, type, q).then(b => { b.dim = c.width + '×' + c.height; return b; }); };
          const r = lim ? await fitToLimit(encode, lim, type !== 'image/png') : { blob: await encode(1, .9), ok: true };
          if (my !== run) return;
          const ext = r.blob.type === 'image/png' ? 'png' : r.blob.type === 'image/webp' ? 'webp' : 'jpg';
          const line = fileRow(r.blob, stem(files[n].name) + '.' + ext, true);
          line.querySelector('small').textContent = `${kb(files[n].size)} → ${kb(r.blob.size)} · ${r.blob.dim || last.width + '×' + last.height}${r.ok ? '' : ' · ' + tr('в лимит уложиться не удалось')}`;
          out.append(line);
        } catch { bad(); }
      }
      if (my === run) status.textContent = '';
    };
    limit.onchange = () => { mineF.hidden = limit.value !== 'own'; work(); }; side.onchange = fmt.onchange = work; mine.onchange = work;
    box.append(filePick('Выбрать фото', true, f => { files = f; work(); }), grid(field('Объём файла', limit), mineF, field('Длинная сторона', side), field('Формат', fmt)), status, out, note('Новый файл сохраняется без служебных данных камеры, в том числе без места съёмки.'));
  });

  /* ───────────── фото → один PDF ───────────── */
  const A4 = { w: 1654, h: 2339, m: 59 }; // 200 точек на дюйм
  function pdfPage(photos) {
    const c = canvas(A4.w, A4.h, '#fff'), g = c.getContext('2d'), slot = (A4.h - 2 * A4.m - (photos.length - 1) * A4.m) / photos.length;
    g.imageSmoothingQuality = 'high';
    photos.forEach((p, i) => { const k = Math.min((A4.w - 2 * A4.m) / p.width, slot / p.height), w = p.width * k, h = p.height * k; g.drawImage(p, (A4.w - w) / 2, A4.m + i * (slot + A4.m) + (slot - h) / 2, w, h); });
    return c;
  }
  async function buildPdf(canvases, per, q = .85) {
    const pages = [];
    for (let i = 0; i < canvases.length; i += per) { const part = canvases.slice(i, i + per); while (per > 1 && part.length < per) part.push(canvas(part[0].width, part[0].height, '#fff')); const c = pdfPage(part); pages.push({ jpeg: await jpegBytes(c, q), w: c.width, h: c.height, links: [] }); }
    return new Blob([window.DocFile.pdfBytes(pages)], { type: 'application/pdf' });
  }
  /* общий список страниц: поворот, порядок, удаление, сохранение */
  function pageList(items, redraw) {
    const list = el('div', 'tlpages');
    items.forEach((c, i) => {
      const card = el('div', 'tlpage'), t = flat(c, c.width * Math.min(1, 220 / Math.max(c.width, c.height)), c.height * Math.min(1, 220 / Math.max(c.width, c.height)));
      const acts = el('div', 'tlacts');
      const b = (label, title, fn, off) => { const x = el('button', 'pcbtn', label); x.type = 'button'; x.title = tr(title); x.setAttribute('aria-label', tr(title)); x.disabled = !!off; x.onclick = fn; acts.append(x); };
      b('←', 'Раньше', () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); redraw(); }, !i);
      b('⟳', 'Повернуть', () => { items[i] = turn(items[i]); redraw(); });
      b('→', 'Позже', () => { items.splice(i + 1, 0, items.splice(i, 1)[0]); redraw(); }, i === items.length - 1);
      b('✕', 'Удалить', () => { items.splice(i, 1); redraw(); });
      card.append(t, el('small', '', String(i + 1)), acts); list.append(card);
    });
    return list;
  }
  function pdfPanel(items, name) {
    const wrap = el('div', 'dtbody'), listBox = el('div'), result = el('div'), per = select([['1', 'Одно фото на лист'], ['2', 'Два фото на лист (паспорт)']], '1'), q = select([['0.85', 'Обычное'], ['0.6', 'Файл поменьше'], ['0.95', 'Высокое']], '0.85');
    let made = null;
    const redraw = () => { listBox.innerHTML = ''; if (items.length) listBox.append(pageList(items, redraw)); result.innerHTML = ''; made = null; wrap.hidden = !items.length; };
    per.onchange = q.onchange = () => { result.innerHTML = ''; };
    const make = btn('📄 Создать PDF', async b => {
      b.disabled = true; result.innerHTML = '';
      try { made = await buildPdf(items, Number(per.value), Number(q.value)); const fname = name + '-' + new Date().toISOString().slice(0, 10) + '.pdf'; const line = fileRow(made, fname); line.querySelector('.dtrow').append(btn('✈️ Отправить PDF', () => window.DocFile.sendBlob(made, fname, tr('Документ')))); result.append(line); }
      catch { toast('Не удалось создать PDF.'); }
      b.disabled = false;
    }, 'pr');
    wrap.append(listBox, grid(field('Размещение', per), field('Качество', q)), row(make), result);
    redraw(); wrap.redraw = redraw; return wrap;
  }
  register('ph-pdf', 'Фото → один PDF', 'Несколько снимков паспорта или накладных в один файл', 'фото в пдф объединить картинки паспорт накладная rasm pdf', box => {
    const items = [], panel = pdfPanel(items, 'foto');
    box.append(filePick('Добавить фото', true, async files => { for (const f of files) { try { items.push(await loadPhoto(f, 2400)); } catch { bad(); } } panel.redraw(); }), panel);
  });

  /* ───────────── сканер документов ───────────── */
  /* матрица перспективы 3×3, переводящая точки from в точки to (по четыре пары) */
  function homography(from, to) {
    const M = [];
    for (let i = 0; i < 4; i++) { const [x, y] = from[i], [u, v] = to[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      if (Math.abs(M[c][c]) < 1e-12) return null;
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; }
    }
    const h = M.map((r, i) => r[8] / r[i]); h.push(1); return h;
  }
  const project = (h, x, y) => { const w = h[6] * x + h[7] * y + h[8]; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
  /* размер выровненного листа по длинам сторон: углы идут ЛВ, ПВ, ПН, ЛН */
  function flatSize(q, ratio, max = 2200) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let w = Math.max(d(q[0], q[1]), d(q[3], q[2])), h = Math.max(d(q[0], q[3]), d(q[1], q[2]));
    if (ratio) { const r = w > h ? 1 / ratio : ratio; h = Math.max(h, w * r); w = h / r; }
    const k = Math.min(1, max / Math.max(w, h)); return [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))];
  }
  function warp(src, quad, w, h) {
    const H = homography([[0, 0], [w, 0], [w, h], [0, h]], quad); if (!H) return null;
    const sw = src.width, sh = src.height, s = src.getContext('2d').getImageData(0, 0, sw, sh).data, out = canvas(w, h), g = out.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
      const [u, v] = project(H, x + .5, y + .5), fx = Math.max(0, Math.min(sw - 1.001, u - .5)), fy = Math.max(0, Math.min(sh - 1.001, v - .5)), ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, p = (iy * sw + ix) * 4, r = p + sw * 4;
      for (let c = 0; c < 3; c++) d[o + c] = (s[p + c] * (1 - ax) + s[p + 4 + c] * ax) * (1 - ay) + (s[r + c] * (1 - ax) + s[r + 4 + c] * ax) * ay;
      d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); return out;
  }
  /* убирает тени и серость бумаги: каждая точка делится на яркость фона вокруг неё */
  function enhance(data, w, h, mode) {
    if (mode === 'color') return data;
    const n = w * h, gray = new Float32Array(n);
    for (let i = 0; i < n; i++) gray[i] = .299 * data[i * 4] + .587 * data[i * 4 + 1] + .114 * data[i * 4 + 2];
    if (mode === 'gray') { for (let i = 0; i < n; i++) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = gray[i]; return data; }
    const sum = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let line = 0; for (let x = 0; x < w; x++) { line += gray[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line; } }
    const r = Math.max(8, Math.round(Math.max(w, h) / 40));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        const i = y * w + x, v = gray[i] / Math.max(1, mean), o = i * 4;
        if (mode === 'bw') data[o] = data[o + 1] = data[o + 2] = v < .87 && gray[i] < 225 ? 0 : 255;
        else { const k = Math.min(1.9, 250 / Math.max(60, mean)), push = c => { const t = data[o + c] * k; return t > 215 ? 255 : Math.max(0, (t - 215) * 1.15 + 215); }; data[o] = push(0); data[o + 1] = push(1); data[o + 2] = push(2); }
      }
    }
    return data;
  }
  const applyFilter = (c, mode) => { if (mode === 'color') return c; const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height); enhance(im.data, c.width, c.height, mode); const out = canvas(c.width, c.height); out.getContext('2d').putImageData(im, 0, 0); return out; };

  /* фото с четырьмя перетаскиваемыми углами */
  function cornerEditor(photo, quad) {
    const wrap = el('div', 'tlstage'), view = flat(photo, photo.width * Math.min(1, 1200 / Math.max(photo.width, photo.height)), photo.height * Math.min(1, 1200 / Math.max(photo.width, photo.height)));
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), poly = document.createElementNS(NS, 'polygon');
    svg.setAttribute('viewBox', `0 0 ${photo.width} ${photo.height}`); svg.append(poly);
    const dots = [0, 1, 2, 3].map(() => { const d = el('i', 'tlcorner'); wrap.append(d); return d; });
    const paint = () => { poly.setAttribute('points', quad.map(p => p.join(',')).join(' ')); dots.forEach((d, i) => { d.style.left = quad[i][0] / photo.width * 100 + '%'; d.style.top = quad[i][1] / photo.height * 100 + '%'; }); };
    dots.forEach((d, i) => {
      d.onpointerdown = e => { e.preventDefault(); d.setPointerCapture(e.pointerId); d.classList.add('on'); };
      d.onpointermove = e => { if (!d.hasPointerCapture(e.pointerId)) return; const r = wrap.getBoundingClientRect(); quad[i] = [Math.max(0, Math.min(photo.width, (e.clientX - r.left) / r.width * photo.width)), Math.max(0, Math.min(photo.height, (e.clientY - r.top) / r.height * photo.height))]; paint(); };
      d.onpointerup = d.onpointercancel = () => d.classList.remove('on');
    });
    wrap.prepend(view, svg); paint(); return wrap;
  }
  const inset = (c, k) => [[c.width * k, c.height * k], [c.width * (1 - k), c.height * k], [c.width * (1 - k), c.height * (1 - k)], [c.width * k, c.height * (1 - k)]];
  register('ph-scan', 'Сканер документов', 'Выравнивает лист по четырём углам и делает фон белым', 'сканер скан документ выровнять белый фон перспектива skaner', box => {
    const pages = [], edit = el('div', 'dtbody'), panel = pdfPanel(pages, 'scan'); let photo = null, quad = null, result = null;
    const mode = select([['paper', 'Белый фон, цвета сохранить'], ['bw', 'Чёрно-белый'], ['gray', 'Серый'], ['color', 'Без обработки']], 'paper');
    const ratio = select([['0', 'По фото'], ['1.4142', 'Лист A4'], ['0.6306', 'Карта или паспорт ID']], '0');
    const start = () => {
      edit.innerHTML = ''; result = null;
      const prev = el('div', 'tlresult');
      const make = () => { prev.innerHTML = ''; const [w, h] = flatSize(quad, Number(ratio.value)), c = warp(photo, quad, w, h); if (!c) { toast('Расставьте углы по краям листа'); return; } result = applyFilter(c, mode.value);
        const shown = flat(result); prev.append(shown, row(btn('➕ Добавить страницу в PDF', () => { pages.push(result); panel.redraw(); photo = null; edit.innerHTML = ''; toast('Страница добавлена'); }, 'pr'), btn('⬇ Скачать JPG', async () => download(await toBlob(result, 'image/jpeg', .92), 'scan.jpg')))); prev.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
      edit.append(note('Перетащите точки на углы листа.'), cornerEditor(photo, quad), grid(field('Вид', mode), field('Пропорции', ratio)), row(btn('✨ Выровнять', make, 'pr'), btn('⟳ Повернуть', () => { photo = turn(photo); quad = inset(photo, .06); start(); })), prev);
      mode.onchange = ratio.onchange = () => { if (result) make(); };
    };
    box.append(filePick('Снять или выбрать документ', false, async f => { try { photo = await loadPhoto(f[0], 2800); quad = inset(photo, .06); start(); } catch { bad(); } }), edit, panel);
  });

  /* ───────────── фото на документы ───────────── */
  const DPI = 300, mm = v => Math.round(v / 25.4 * DPI);
  const ID_SIZES = [['30x40', '3 × 4 см', 30, 40], ['35x45', '3,5 × 4,5 см', 35, 45], ['40x60', '4 × 6 см', 40, 60], ['50x50', '5 × 5 см', 50, 50]];
  const SHEETS = [['1015', 'Фотобумага 10 × 15 см', 102, 152], ['a4', 'Лист A4', 210, 297]];
  /* сколько снимков помещается на лист и где; выбирается лучшая ориентация листа */
  function sheetLayout(sw, sh, w, h, gap) {
    const lay = (a, b) => { const cols = Math.floor((a + gap) / (w + gap)), rows = Math.floor((b + gap) / (h + gap)); return { w: a, h: b, cols, rows, n: Math.max(0, cols) * Math.max(0, rows) }; };
    const p = lay(sw, sh), l = lay(sh, sw), best = l.n > p.n ? l : p, x0 = Math.round((best.w - best.cols * w - (best.cols - 1) * gap) / 2), y0 = Math.round((best.h - best.rows * h - (best.rows - 1) * gap) / 2);
    best.cells = []; for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) best.cells.push([x0 + c * (w + gap), y0 + r * (h + gap)]);
    return best;
  }
  register('ph-id', 'Фото на документы', '3×4, 3,5×4,5 и другие размеры, раскладка на лист для печати', 'фото 3x4 паспорт визу документы печать rasm hujjat', box => {
    const size = select(ID_SIZES.map(s => [s[0], s[1]]), '35x45'), sheet = select(SHEETS.map(s => [s[0], s[1]]), '1015'), edit = el('div', 'dtbody'), result = el('div');
    let photo = null, zoom = 1, cx = .5, cy = .45;
    const dims = () => { const s = ID_SIZES.find(x => x[0] === size.value); return [mm(s[2]), mm(s[3])]; };
    /* кадр: что именно из фото попадает в снимок */
    const frame = () => { const [w, h] = dims(), k = Math.max(w / photo.width, h / photo.height) * zoom, sw = w / k, sh = h / k; cx = Math.max(sw / 2 / photo.width, Math.min(1 - sw / 2 / photo.width, cx)); cy = Math.max(sh / 2 / photo.height, Math.min(1 - sh / 2 / photo.height, cy)); return { w, h, sw, sh, x: cx * photo.width - sw / 2, y: cy * photo.height - sh / 2 }; };
    const shot = () => { const f = frame(), c = canvas(f.w, f.h, '#fff'), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(photo, f.x, f.y, f.sw, f.sh, 0, 0, f.w, f.h); return c; };
    const start = () => {
      edit.innerHTML = ''; result.innerHTML = '';
      const wrap = el('div', 'tlcrop'), view = el('canvas'), guide = el('div', 'tlguide'); wrap.append(view, guide);
      const range = el('input'); range.type = 'range'; range.min = '1'; range.max = '4'; range.step = '0.01'; range.value = String(zoom);
      const paint = () => { const s = shot(); view.width = s.width; view.height = s.height; view.getContext('2d').drawImage(s, 0, 0); wrap.style.aspectRatio = s.width + ' / ' + s.height; result.innerHTML = ''; };
      range.oninput = () => { zoom = Number(range.value); paint(); };
      let drag = null;
      wrap.onpointerdown = e => { drag = [e.clientX, e.clientY]; wrap.setPointerCapture(e.pointerId); };
      wrap.onpointermove = e => { if (!drag) return; const f = frame(), r = wrap.getBoundingClientRect(); cx -= (e.clientX - drag[0]) / r.width * f.sw / photo.width; cy -= (e.clientY - drag[1]) / r.height * f.sh / photo.height; drag = [e.clientX, e.clientY]; paint(); };
      wrap.onpointerup = wrap.onpointercancel = () => { drag = null; };
      size.onchange = paint; sheet.onchange = () => { result.innerHTML = ''; };
      const make = async () => {
        const s = shot(), sh = SHEETS.find(x => x[0] === sheet.value), lay = sheetLayout(mm(sh[2]), mm(sh[3]), s.width, s.height, mm(2));
        const page = canvas(lay.w, lay.h, '#fff'), g = page.getContext('2d');
        lay.cells.forEach(([x, y]) => { g.drawImage(s, x, y); g.strokeStyle = '#bbb'; g.lineWidth = 2; g.strokeRect(x - 1, y - 1, s.width + 2, s.height + 2); });
        const jpg = new Blob([setDpi(await jpegBytes(page, .95), DPI)], { type: 'image/jpeg' }), one = new Blob([setDpi(await jpegBytes(s, .95), DPI)], { type: 'image/jpeg' });
        result.innerHTML = ''; result.className = 'tllist';
        const l1 = fileRow(jpg, `foto-${size.value}-list.jpg`, true); l1.querySelector('small').textContent = `${tr('На листе')}: ${lay.n}`;
        if (sheet.value === 'a4') { const a4 = lay.w > lay.h ? turn(page) : page; const pdf = new Blob([window.DocFile.pdfBytes([{ jpeg: await jpegBytes(a4, .95), w: a4.width, h: a4.height, links: [] }])], { type: 'application/pdf' }); result.append(fileRow(pdf, `foto-${size.value}-A4.pdf`)); }
        result.append(l1, fileRow(one, `foto-${size.value}.jpg`, true));
      };
      edit.append(note('Двигайте фото пальцем или мышью. Макушка и подбородок — внутри овала.'), wrap, field('Увеличение', range), grid(field('Размер снимка', size), field('Бумага', sheet)), row(btn('✨ Сделать лист для печати', make, 'pr'), btn('⟳ Повернуть', () => { photo = turn(photo); start(); })), result,
        note('Печатайте в масштабе 100% (без «подогнать под страницу»). Фон приложение не меняет: снимайте на светлой ровной стене. Требования к фото уточняйте там, куда его подаёте.'));
      paint();
    };
    box.append(filePick('Выбрать фото', false, async f => { try { photo = await loadPhoto(f[0], 3000); zoom = 1; cx = .5; cy = .45; start(); } catch { bad(); } }), edit);
  });

  /* ───────────── замазать данные ───────────── */
  function hideRect(c, r, style) {
    const g = c.getContext('2d'), x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y)), w = Math.min(c.width - x, Math.round(r.w)), h = Math.min(c.height - y, Math.round(r.h));
    if (w < 3 || h < 3) return false;
    if (style === 'blur') { const cell = Math.max(10, Math.round(Math.min(w, h) / 3)), t = canvas(Math.max(1, w / cell), Math.max(1, h / cell)); t.getContext('2d').drawImage(c, x, y, w, h, 0, 0, t.width, t.height); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, t.width, t.height, x, y, w, h); g.imageSmoothingEnabled = true; }
    else { g.fillStyle = style === 'white' ? '#fff' : '#000'; g.fillRect(x, y, w, h); }
    return true;
  }
  register('ph-redact', 'Замазать данные на фото', 'Скрыть номер паспорта или карты перед отправкой', 'замазать скрыть паспорт номер карты размыть цензура', box => {
    const style = select([['black', 'Чёрный прямоугольник'], ['white', 'Белый прямоугольник'], ['blur', 'Крупные пиксели (менее надёжно)']], 'black'), edit = el('div', 'dtbody');
    let photo = null, rects = [], name = 'photo';
    const render = () => { const c = flat(photo); rects.forEach(r => hideRect(c, r, r.style)); return c; };
    const start = () => {
      edit.innerHTML = '';
      const wrap = el('div', 'tlstage draw'), view = el('canvas'), sel = el('div', 'tlsel'); sel.hidden = true; wrap.append(view, sel);
      const result = el('div');
      const paint = () => { const c = render(); view.width = c.width; view.height = c.height; view.getContext('2d').drawImage(c, 0, 0); result.innerHTML = ''; undo.disabled = !rects.length; };
      const undo = btn('↶ Отменить', () => { rects.pop(); paint(); });
      let a = null;
      const at = e => { const r = wrap.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
      const box4 = (p, q) => ({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) });
      wrap.onpointerdown = e => { e.preventDefault(); a = at(e); wrap.setPointerCapture(e.pointerId); };
      wrap.onpointermove = e => { if (!a) return; const b = box4(a, at(e)); sel.hidden = false; Object.assign(sel.style, { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' }); };
      wrap.onpointerup = e => { if (!a) return; const b = box4(a, at(e)); a = null; sel.hidden = true; if (b.w * photo.width < 6 || b.h * photo.height < 6) return; rects.push({ x: b.x * photo.width, y: b.y * photo.height, w: b.w * photo.width, h: b.h * photo.height, style: style.value }); paint(); };
      wrap.onpointercancel = () => { a = null; sel.hidden = true; };
      edit.append(note('Проведите по тому, что нужно скрыть.'), wrap, field('Чем закрывать', style), row(btn('✅ Готово', async () => { const blob = await toBlob(render(), 'image/jpeg', .92); result.innerHTML = ''; result.append(fileRow(blob, name + '-hidden.jpg', true)); }, 'pr'), undo), result, note('Отправляйте новый файл, а не исходное фото. Для паспорта и карты надёжнее чёрный прямоугольник.'));
      paint();
    };
    box.append(filePick('Выбрать фото', false, async f => { try { photo = await loadPhoto(f[0], 3000); rects = []; name = stem(f[0].name); start(); } catch { bad(); } }), edit);
  });

  /* ───────────── водяной знак ───────────── */
  function watermark(photo, o) {
    const c = flat(photo), g = c.getContext('2d'), base = Math.min(c.width, c.height), size = Math.max(12, base * o.size);
    g.globalAlpha = o.alpha; g.font = `bold ${size}px Arial, sans-serif`; g.fillStyle = o.color; g.textBaseline = 'middle';
    if (o.logo) {
      const w = base * o.size * 6, k = w / o.logo.width, h = o.logo.height * k, pad = base * .03;
      g.drawImage(o.logo, c.width - w - pad, c.height - h - pad, w, h);
    }
    if (!o.text) return c;
    if (o.place === 'tile') {
      const d = Math.hypot(c.width, c.height), tw = g.measureText(o.text).width + size * 3, th = size * 4;
      g.translate(c.width / 2, c.height / 2); g.rotate(-Math.PI / 6); g.textAlign = 'left';
      for (let y = -d / 2, r = 0; y < d / 2; y += th, r++) for (let x = -d / 2 - (r % 2) * tw / 2; x < d / 2; x += tw) g.fillText(o.text, x, y);
    } else if (o.place === 'center') {
      g.translate(c.width / 2, c.height / 2); g.rotate(-Math.atan2(c.height, c.width)); g.textAlign = 'center';
      const fit = Math.min(1, Math.hypot(c.width, c.height) * .8 / g.measureText(o.text).width); g.scale(fit, fit); g.fillText(o.text, 0, 0);
    } else { g.textAlign = 'left'; const pad = base * .03; g.fillText(o.text, pad, c.height - pad - size / 2, c.width - 2 * pad); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; return c;
  }
  register('ph-mark', 'Водяной знак на фото', '«Копия для банка» или ваш логотип поверх снимка', 'водяной знак подпись на фото копия логотип защита', box => {
    const seller = (window.Profile ? window.Profile.read() : {});
    const text = input(tr('Копия для банка'), null, 80), place = select([['tile', 'По всему фото'], ['center', 'Крупно по диагонали'], ['corner', 'В углу']], 'tile');
    const color = select([['#ffffff', 'Белый'], ['#000000', 'Чёрный'], ['#d11', 'Красный'], ['#2547d0', 'Синий']], '#d11');
    const range = (min, max, v) => { const r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = '0.005'; r.value = v; return r; };
    const alpha = range('0.1', '1', '0.35'), size = range('0.02', '0.12', '0.045');
    const logo = seller.logo ? check('Добавить мой логотип в угол', false) : null;
    const prev = el('div', 'tlresult'), out = el('div', 'tllist'); let files = [], first = null, logoImg = null, timer = null;
    if (seller.logo) { const i = new Image(); i.onload = () => { logoImg = i; }; i.src = seller.logo; }
    const opts = () => ({ text: text.value.trim(), place: place.value, color: color.value, alpha: Number(alpha.value), size: Number(size.value), logo: logo && logo.box.checked ? logoImg : null });
    const paint = () => { clearTimeout(timer); timer = setTimeout(() => { prev.innerHTML = ''; out.innerHTML = ''; if (first) prev.append(watermark(first, opts())); }, 80); };
    [text, place, color, alpha, size].forEach(x => { x.oninput = x.onchange = paint; }); if (logo) logo.box.onchange = paint;
    const save = async () => { out.innerHTML = ''; for (const f of files) { try { const blob = await toBlob(watermark(await loadPhoto(f, 3000), opts()), 'image/jpeg', .92); out.append(fileRow(blob, stem(f.name) + '-mark.jpg', files.length > 1)); } catch { bad(); } } };
    const go = btn('✅ Сохранить', save, 'pr'); go.hidden = true;
    box.append(filePick('Выбрать фото', true, async f => { files = f; try { first = await loadPhoto(f[0], 1600); go.hidden = false; paint(); } catch { bad(); } }), grid(field('Надпись', text), field('Расположение', place), field('Цвет', color), field('Прозрачность', alpha), field('Размер', size)));
    if (logo) box.append(logo);
    box.append(prev, row(go), out);
  });

  /* ───────────── карточка товара ───────────── */
  const THEMES = { light: ['#ffffff', '#111827', '#4f46e5', '#6b7280'], dark: ['#0f172a', '#f8fafc', '#a5b4fc', '#94a3b8'], accent: ['#4f46e5', '#ffffff', '#fde68a', '#e0e7ff'] };
  function lines(g, text, width, max) {
    const out = []; let line = '';
    String(text || '').split(/\s+/).filter(Boolean).forEach(w => { const probe = line ? line + ' ' + w : w; if (!line || g.measureText(probe).width <= width) line = probe; else { out.push(line); line = w; } });
    if (line) out.push(line);
    if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, '') + '…'; }
    return out;
  }
  function productCard(o) {
    const W = 1080, H = 1350, [bg, tx, pr, mut] = THEMES[o.theme] || THEMES.light, c = canvas(W, H, bg), g = c.getContext('2d'), ph = 800;
    g.imageSmoothingQuality = 'high'; g.textBaseline = 'top';
    if (o.photo) {
      const k = (o.fit === 'contain' ? Math.min : Math.max)(W / o.photo.width, ph / o.photo.height), w = o.photo.width * k, h = o.photo.height * k;
      g.save(); g.beginPath(); g.rect(0, 0, W, ph); g.clip(); if (o.fit === 'contain') { g.fillStyle = '#fff'; g.fillRect(0, 0, W, ph); } g.drawImage(o.photo, (W - w) / 2, (ph - h) / 2, w, h); g.restore();
    }
    let qr = null; if (o.url && window.QR) { try { qr = window.QR.matrix(o.url); } catch { qr = null; } }
    const textW = W - 120, bottomW = qr ? textW - 250 : textW; let y = ph + 38;
    g.fillStyle = tx; g.font = 'bold 54px Arial, sans-serif'; lines(g, o.name, textW, 2).forEach(l => { g.fillText(l, 60, y); y += 64; });
    g.fillStyle = mut; g.font = '32px Arial, sans-serif'; y += 6; lines(g, o.desc, textW, 2).forEach(l => { g.fillText(l, 60, y); y += 42; });
    y = Math.max(y + 16, 1060);
    if (o.old) { g.fillStyle = mut; g.font = '36px Arial, sans-serif'; g.fillText(o.old, 60, y); g.fillRect(60, y + 19, Math.min(bottomW, g.measureText(o.old).width), 3); y += 46; }
    if (o.price) { g.fillStyle = pr; g.font = 'bold 76px Arial, sans-serif'; g.fillText(o.price, 60, y, bottomW); y += 96; }
    g.fillStyle = tx; g.font = 'bold 34px Arial, sans-serif'; if (o.contact) g.fillText(o.contact, 60, H - 90, bottomW);
    if (qr) {
      const cell = Math.floor(196 / qr.length), s = cell * qr.length, x = W - 60 - s, qy = H - 60 - s;
      g.fillStyle = '#fff'; g.fillRect(x - 14, qy - 14, s + 28, s + 28); g.fillStyle = '#000';
      qr.forEach((r, i) => r.forEach((on, j) => { if (on) g.fillRect(x + j * cell, qy + i * cell, cell, cell); }));
    }
    return c;
  }
  register('ph-card', 'Карточка товара для Telegram', 'Фото, название, цена и QR одной готовой картинкой', 'карточка товара объявление пост цена telegram реклама mahsulot', box => {
    const seller = (window.Profile ? window.Profile.read() : {}), tg = window.DocFile.tgName(seller);
    const name = input('', 'Название товара', 90), price = input('', 'Например: 1 200 000 сум', 40), old = input('', 'Старая цена (необязательно)', 40), desc = input('', 'Короткое описание', 140), contact = input([seller.ph, tg ? '@' + tg : ''].filter(Boolean).join(' · '), 'Телефон или @telegram', 60);
    const theme = select([['light', 'Светлая'], ['dark', 'Тёмная'], ['accent', 'Яркая']], 'light'), fit = select([['cover', 'Заполнить'], ['contain', 'Показать целиком']], 'cover');
    const qr = tg ? check('QR-код на мой Telegram', true) : null;
    const prev = el('div', 'tlresult card'), out = el('div', 'tllist'); let photo = null, timer = null;
    const make = () => productCard({ photo, name: name.value.trim(), price: price.value.trim(), old: old.value.trim(), desc: desc.value.trim(), contact: contact.value.trim(), theme: theme.value, fit: fit.value, url: qr && qr.box.checked ? 'https://t.me/' + tg : '' });
    const paint = () => { clearTimeout(timer); timer = setTimeout(() => { prev.innerHTML = ''; out.innerHTML = ''; prev.append(make()); }, 80); };
    [name, price, old, desc, contact].forEach(x => { x.oninput = paint; }); theme.onchange = fit.onchange = paint; if (qr) qr.box.onchange = paint;
    box.append(filePick('Фото товара', false, async f => { try { photo = await loadPhoto(f[0], 2000); paint(); } catch { bad(); } }), grid(field('Название', name), field('Цена', price), field('Старая цена', old), field('Описание', desc), field('Контакт', contact), field('Оформление', theme), field('Фото', fit)));
    if (qr) box.append(qr);
    box.append(prev, row(btn('✅ Сохранить картинку', async () => { out.innerHTML = ''; out.append(fileRow(await toBlob(make(), 'image/jpeg', .92), stem(name.value || 'tovar') + '.jpg')); }, 'pr')), out);
    paint();
  });

  /* ───────────── маленькие фото товаров для сметы и предложения ─────────────
     Каждое лежит под своим ключом pi:<id>, а в позиции хранится только id: так записи остаются маленькими. */
  const PKEY = 'pi:', LIMIT = 24000;
  const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return 'p' + a.toString(36) + b.toString(36); };
  const read = id => { try { const v = id && localStorage.getItem(PKEY + id); return v && v.startsWith('data:image/') ? v : ''; } catch { return ''; } };
  function store(data) { const id = hash(data); try { localStorage.setItem(PKEY + id, data); } catch { return ''; } return id; }
  async function addPhoto(file) {
    const src = await loadPhoto(file, 1600);
    for (const [side, q] of [[360, .78], [320, .7], [260, .65], [200, .6]]) { const k = Math.min(1, side / Math.max(src.width, src.height)), d = flat(src, src.width * k, src.height * k).toDataURL('image/jpeg', q); if (d.length <= LIMIT) return store(d); }
    return '';
  }
  /* удаляет фото, на которые больше нет ссылок */
  function gc() {
    try {
      const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      const text = keys.filter(k => !k.startsWith(PKEY)).map(k => localStorage.getItem(k) || '').join('\n');
      keys.filter(k => k.startsWith(PKEY) && !text.includes('"' + k.slice(PKEY.length) + '"') && !text.includes('\\"' + k.slice(PKEY.length) + '\\"')).forEach(k => localStorage.removeItem(k));
    } catch { /* не страшно */ }
  }
  /* кнопка «Фото» у позиции: id() — текущий, set(id) — сохранить новый или пустой */
  function photoButton(id, set) {
    const wrap = el('div', 'tlphoto');
    const draw = () => {
      wrap.innerHTML = '';
      const data = read(id()), i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true;
      i.onchange = async () => { const f = i.files[0]; i.value = ''; if (!f) return; try { const n = await addPhoto(f); if (!n) { toast('Не удалось сохранить фото'); return; } set(n); gc(); draw(); } catch { bad(); } };
      if (data) { const im = el('img'); im.src = data; im.alt = ''; wrap.append(im); }
      wrap.append(btn(data ? '📷 Заменить фото' : '📷 Фото товара', () => i.click()));
      if (data) wrap.append(btn('✕ Убрать фото', () => { set(''); gc(); draw(); }));
      wrap.append(i);
    };
    draw(); return wrap;
  }

  window.ItemPhoto = { add: addPhoto, store, read, gc, button: photoButton };
  /* ───────────── конвертер изображений ───────────── */
  const HEIC_LIB = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
  let heicLoad = null;
  const isHeic = f => /\.(heic|heif)$/i.test(f.name || '') || /heic|heif/i.test(f.type || '');
  function heicLib() {
    if (window.heic2any) return Promise.resolve(window.heic2any);
    return heicLoad || (heicLoad = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = HEIC_LIB; s.onload = () => ok(window.heic2any);
      s.onerror = () => { s.remove(); heicLoad = null; no(new Error('lib')); }; document.head.append(s);
    }));
  }
  /* HEIC: сначала пробуем средствами браузера (Safari), потом скачиваем небольшую библиотеку */
  async function openAny(file) {
    if (!isHeic(file)) return loadPhoto(file);
    try { return await loadPhoto(file); } catch { /* браузер не умеет HEIC */ }
    const lib = await heicLib(); let png = await lib({ blob: file, toType: 'image/png' }); if (Array.isArray(png)) png = png[0];
    return loadPhoto(png);
  }
  const CONV = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  async function convertOne(file, type, q, max) {
    const src = await openAny(file), k = max ? Math.min(1, max / Math.max(src.width, src.height)) : 1;
    const w = src.width * k, h = src.height * k; let c;
    if (type === 'image/jpeg') c = flat(src, w, h); else { c = canvas(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); }
    const blob = await toBlob(c, type, q);
    if (blob.type !== type) throw new Error('type');
    return { blob, w: c.width, h: c.height };
  }
  register('ph-convert', 'Конвертер изображений', 'HEIC, WebP, PNG, JPG: перевести фото из одного формата в другой', 'конвертер изображений фото heic webp png jpg jpeg перевести формат айфон rasm konvertor konverter image converter', box => {
    const to = select([['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']], 'image/jpeg');
    const qual = select([['.95', 'Высокое'], ['.85', 'Среднее'], ['.7', 'Лёгкий файл']], '.9'.replace('.9', '.85'));
    const side = select([['0', 'Как есть'], ['3000', '3000 px'], ['1920', '1920 px'], ['1280', '1280 px']], '0');
    const out = el('div', 'tllist'), status = el('p', 'hint'); let files = [], run = 0;
    const work = async () => {
      const my = ++run; out.innerHTML = ''; qual.closest('.field') && (qual.closest('.field').hidden = to.value === 'image/png');
      for (let n = 0; n < files.length; n++) {
        status.textContent = `${tr('Обрабатываю')} ${n + 1}/${files.length}…`;
        try {
          const r = await convertOne(files[n], to.value, Number(qual.value), Number(side.value));
          if (my !== run) return;
          const line = fileRow(r.blob, stem(files[n].name) + '.' + CONV[to.value], true);
          line.querySelector('small').textContent = `${kb(files[n].size)} → ${kb(r.blob.size)} · ${r.w}×${r.h}`; out.append(line);
        } catch (e) {
          if (my !== run) return;
          toast(isHeic(files[n]) ? 'Не удалось открыть HEIC. Нужен интернет для загрузки библиотеки.' : 'Не удалось открыть фото. Подойдут JPG, PNG, WebP и HEIC.');
        }
      }
      if (my === run) status.textContent = '';
    };
    to.onchange = qual.onchange = side.onchange = work;
    box.append(filePick('Выбрать фото', true, f => { files = f; work(); }), grid(field('Перевести в', to), field('Качество', qual), field('Длинная сторона', side)), status, out,
      el('p', 'hint', esc(tr('Фото с iPhone (HEIC) открываются на любом устройстве. Файлы никуда не отправляются.'))));
  });

  window.PhotoTools = { convertOne, fitToLimit, homography, project, flatSize, enhance, sheetLayout, setDpi, hash };

  words({
    'Фото товара': 'Mahsulot rasmi', '📷 Фото товара': '📷 Mahsulot rasmi', '📷 Заменить фото': '📷 Rasmni almashtirish', '✕ Убрать фото': '✕ Rasmni olib tashlash', 'Не удалось сохранить фото': 'Rasmni saqlab bo‘lmadi',
    'Не удалось открыть фото. Подойдут JPG, PNG и WebP.': 'Rasmni ochib bo‘lmadi. JPG, PNG va WebP mos keladi.', '⬇ Скачать': '⬇ Yuklab olish', 'Выбрать фото': 'Rasm tanlash', 'Добавить фото': 'Rasm qo‘shish',
    'Сжать и уменьшить фото': 'Rasmni siqish va kichraytirish', 'Уложить фото в лимит, например «до 200 КБ», или изменить размер': 'Rasmni chegaraga sig‘dirish, masalan «200 KB gacha», yoki o‘lchamini o‘zgartirish',
    'Без ограничения': 'Cheklovsiz', 'до 100 КБ': '100 KB gacha', 'до 200 КБ': '200 KB gacha', 'до 500 КБ': '500 KB gacha', 'до 1 МБ': '1 MB gacha', 'до 2 МБ': '2 MB gacha', 'Своё значение': 'O‘z qiymatim', 'КБ': 'KB', 'Лимит, КБ': 'Chegara, KB', 'Как есть': 'O‘zgarishsiz', 'Обрабатываю': 'Ishlanmoqda', 'в лимит уложиться не удалось': 'chegaraga sig‘madi', 'Объём файла': 'Fayl hajmi', 'Длинная сторона': 'Uzun tomon', 'Формат': 'Format',
    'Новый файл сохраняется без служебных данных камеры, в том числе без места съёмки.': 'Yangi fayl kamera ma’lumotlarisiz, jumladan suratga olingan joysiz saqlanadi.',
    'Фото → один PDF': 'Rasmlar → bitta PDF', 'Несколько снимков паспорта или накладных в один файл': 'Pasport yoki nakladnoyning bir necha surati bitta faylda', 'Одно фото на лист': 'Varaqda bitta rasm', 'Два фото на лист (паспорт)': 'Varaqda ikkita rasm (pasport)', 'Обычное': 'Oddiy', 'Файл поменьше': 'Kichikroq fayl', 'Высокое': 'Yuqori', 'Размещение': 'Joylashuv', 'Качество': 'Sifat', '📄 Создать PDF': '📄 PDF yaratish', 'Документ': 'Hujjat', 'Раньше': 'Oldinroq', 'Позже': 'Keyinroq', 'Повернуть': 'Burish',
    'Сканер документов': 'Hujjat skaneri', 'Выравнивает лист по четырём углам и делает фон белым': 'Varaqni to‘rt burchagi bo‘yicha tekislaydi va fonni oqartiradi', 'Белый фон, цвета сохранить': 'Oq fon, ranglar saqlanadi', 'Чёрно-белый': 'Oq-qora', 'Серый': 'Kulrang', 'Без обработки': 'Ishlovsiz', 'По фото': 'Rasm bo‘yicha', 'Лист A4': 'A4 varaq', 'Карта или паспорт ID': 'Karta yoki ID pasport',
    'Расставьте углы по краям листа': 'Burchaklarni varaq chetiga qo‘ying', '➕ Добавить страницу в PDF': '➕ PDF ga sahifa qo‘shish', 'Страница добавлена': 'Sahifa qo‘shildi', '⬇ Скачать JPG': '⬇ JPG yuklab olish', 'Перетащите точки на углы листа.': 'Nuqtalarni varaq burchaklariga olib boring.', 'Вид': 'Ko‘rinish', 'Пропорции': 'Nisbat', '✨ Выровнять': '✨ Tekislash', '⟳ Повернуть': '⟳ Burish', 'Снять или выбрать документ': 'Hujjatni suratga oling yoki tanlang',
    'Фото на документы': 'Hujjatlar uchun rasm', '3×4, 3,5×4,5 и другие размеры, раскладка на лист для печати': '3×4, 3,5×4,5 va boshqa o‘lchamlar, chop etish uchun varaqqa joylash', '3 × 4 см': '3 × 4 sm', '3,5 × 4,5 см': '3,5 × 4,5 sm', '4 × 6 см': '4 × 6 sm', '5 × 5 см': '5 × 5 sm', 'Фотобумага 10 × 15 см': 'Fotoqog‘oz 10 × 15 sm',
    'На листе': 'Varaqda', 'Двигайте фото пальцем или мышью. Макушка и подбородок — внутри овала.': 'Rasmni barmoq yoki sichqoncha bilan suring. Bosh tepasi va iyak — oval ichida.', 'Увеличение': 'Kattalashtirish', 'Размер снимка': 'Rasm o‘lchami', 'Бумага': 'Qog‘oz', '✨ Сделать лист для печати': '✨ Chop etish varag‘ini tayyorlash',
    'Печатайте в масштабе 100% (без «подогнать под страницу»). Фон приложение не меняет: снимайте на светлой ровной стене. Требования к фото уточняйте там, куда его подаёте.': '100% masshtabda chop eting («sahifaga moslash»siz). Ilova fonni o‘zgartirmaydi: yorug‘ tekis devor oldida suratga tushing. Rasm talablarini topshiriladigan joydan aniqlang.',
    'Замазать данные на фото': 'Rasmdagi ma’lumotni yopish', 'Скрыть номер паспорта или карты перед отправкой': 'Yuborishdan oldin pasport yoki karta raqamini yashirish', 'Чёрный прямоугольник': 'Qora to‘rtburchak', 'Белый прямоугольник': 'Oq to‘rtburchak', 'Крупные пиксели (менее надёжно)': 'Yirik piksellar (ishonchliligi pastroq)', '↶ Отменить': '↶ Bekor qilish', 'Проведите по тому, что нужно скрыть.': 'Yashiriladigan joy ustidan torting.', 'Чем закрывать': 'Nima bilan yopish', '✅ Готово': '✅ Tayyor',
    'Отправляйте новый файл, а не исходное фото. Для паспорта и карты надёжнее чёрный прямоугольник.': 'Asl rasmni emas, yangi faylni yuboring. Pasport va karta uchun qora to‘rtburchak ishonchliroq.',
    'Водяной знак на фото': 'Rasmga suv belgisi', '«Копия для банка» или ваш логотип поверх снимка': '«Bank uchun nusxa» yoki logotipingiz rasm ustida', 'Копия для банка': 'Bank uchun nusxa', 'По всему фото': 'Butun rasm bo‘ylab', 'Крупно по диагонали': 'Diagonal bo‘ylab yirik', 'В углу': 'Burchakda', 'Белый': 'Oq', 'Чёрный': 'Qora', 'Красный': 'Qizil', 'Синий': 'Ko‘k', 'Добавить мой логотип в угол': 'Burchakka logotipimni qo‘shish', '✅ Сохранить': '✅ Saqlash', 'Надпись': 'Yozuv', 'Расположение': 'Joylashuv', 'Цвет': 'Rang', 'Прозрачность': 'Shaffoflik', 'Размер': 'O‘lcham',
    'Карточка товара для Telegram': 'Telegram uchun mahsulot kartochkasi', 'Фото, название, цена и QR одной готовой картинкой': 'Rasm, nom, narx va QR bitta tayyor suratda', 'Название товара': 'Mahsulot nomi', 'Например: 1 200 000 сум': 'Masalan: 1 200 000 so‘m', 'Старая цена (необязательно)': 'Eski narx (ixtiyoriy)', 'Короткое описание': 'Qisqa tavsif', 'Телефон или @telegram': 'Telefon yoki @telegram', 'Светлая': 'Yorug‘', 'Тёмная': 'Qorong‘i', 'Яркая': 'Yorqin', 'Заполнить': 'To‘ldirish', 'Показать целиком': 'To‘liq ko‘rsatish', 'QR-код на мой Telegram': 'Telegramimga QR-kod', 'Название': 'Nomi', 'Цена': 'Narxi', 'Старая цена': 'Eski narx', 'Описание': 'Tavsif', 'Контакт': 'Aloqa', 'Оформление': 'Bezak', 'Фото': 'Rasm', '✅ Сохранить картинку': '✅ Suratni saqlash',
  });
})();
