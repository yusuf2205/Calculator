/* PDF: операции над файлами. Вход и выход — байты (Uint8Array). */
(function () {
  const P = window.PDF, tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const fail = m => new Error(tr(m));
  const step = (f, i, n) => { if (f) f(i, n); };

  /* ───── шрифт с кириллицей и узбекскими буквами ───── */
  const cache = new WeakMap();
  async function fonts(doc) {
    if (cache.has(doc)) return cache.get(doc);
    await P.lib(); await P.script(P.URLS.fontkit, 'fontkit');
    doc.registerFontkit(window.fontkit);
    const made = {};
    const get = async bold => {
      const k = bold ? 'bold' : 'font';
      if (!made[k]) made[k] = P.fetchBytes(P.URLS[k]).then(b => doc.embedFont(b, { subset: true })).then(f => ({ f, set: new Set(f.getCharacterSet()) }));
      return made[k];
    };
    const api = {
      async use(text, bold) {
        const { f, set } = await get(bold);
        const s = String(text).replace(/\t/g, '    ').replace(/[^\n]/gu, c => (set.has(c.codePointAt(0)) ? c : /\s/.test(c) ? ' ' : '?')).replace(/\r/g, '');
        return { font: f, text: s };
      },
    };
    cache.set(doc, api); return api;
  }
  const color = hex => { const n = parseInt(String(hex || '#000000').slice(1), 16) || 0; return window.PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const isJpg = b => b[0] === 0xFF && b[1] === 0xD8;
  const embed = (doc, bytes) => (isJpg(bytes) ? doc.embedJpg(bytes) : doc.embedPng(bytes));

  /* ───── страницы ───── */
  async function compose(sources, plan) {
    const L = await P.lib(), out = await L.PDFDocument.create(), docs = [];
    for (const s of sources) docs.push(s ? await P.load(s) : null);
    /* копируем страницы пачками по источникам: общие шрифты и картинки не дублируются */
    const copies = new Map();
    for (let s = 0; s < docs.length; s++) {
      const want = plan.map((p, i) => [p, i]).filter(([p]) => p.src === s);
      if (!want.length) continue;
      const got = await out.copyPages(docs[s], want.map(([p]) => p.page));
      want.forEach(([, i], k) => copies.set(i, got[k]));
    }
    plan.forEach((p, i) => {
      const page = p.blank ? out.addPage(p.blank) : out.addPage(copies.get(i));
      if (p.rotate) page.setRotation(L.degrees((((page.getRotation().angle + p.rotate) % 360) + 360) % 360));
    });
    if (!out.getPageCount()) throw fail('Нельзя удалить все страницы');
    return P.save(out);
  }
  const count = async bytes => (await P.load(bytes)).getPageCount();
  async function merge(list) {
    const plan = [];
    for (let s = 0; s < list.length; s++) { const n = await count(list[s]); for (let i = 0; i < n; i++) plan.push({ src: s, page: i }); }
    return compose(list, plan);
  }
  const take = (bytes, idx) => compose([bytes], idx.map(page => ({ src: 0, page })));
  async function split(bytes, groups, progress) { const out = []; for (let i = 0; i < groups.length; i++) { step(progress, i + 1, groups.length); out.push(await take(bytes, groups[i])); } return out; }
  /* изменения прямо в документе: закладки и ссылки сохраняются */
  async function edit(bytes, fn) { const doc = await P.load(bytes); await fn(doc, await P.lib()); return P.save(doc); }
  const rotate = (bytes, idx, delta) => edit(bytes, (doc, L) => idx.forEach(i => { const p = doc.getPage(i); p.setRotation(L.degrees((((p.getRotation().angle + delta) % 360) + 360) % 360)); }));

  /* ───── водяной знак и номера ───── */
  const SPOTS = { tl: [0, 0], tc: [0.5, 0], tr: [1, 0], ml: [0, 0.5], mc: [0.5, 0.5], mr: [1, 0.5], bl: [0, 1], bc: [0.5, 1], br: [1, 1] };
  function spot(view, key, w, h, margin) { const [fx, fy] = SPOTS[key] || SPOTS.mc; return [margin + w / 2 + fx * Math.max(0, view.w - w - margin * 2), margin + h / 2 + fy * Math.max(0, view.h - h - margin * 2)]; }
  function watermark(bytes, o) {
    return edit(bytes, async (doc, L) => {
      const idx = P.pages(o.pages, doc.getPageCount(), true);
      let img = null, t = null;
      if (o.image) img = await embed(doc, o.image);
      else { if (!String(o.text || '').trim()) throw fail('Напишите текст или выберите картинку'); t = await (await fonts(doc)).use(o.text.trim(), true); }
      for (const i of idx) {
        const page = doc.getPage(i), view = P.visible(page), angle = Number(o.angle) || 0;
        let w, h, size = 0;
        if (img) { w = view.w * (o.scale || 0.35); h = w * img.height / img.width; if (h > view.h * 0.9) { w *= view.h * 0.9 / h; h = view.h * 0.9; } }
        else { size = o.size || 48; const lw = () => Math.max(...t.text.split('\n').map(s => t.font.widthOfTextAtSize(s, size))); if (lw() > view.w * 0.95) size *= view.w * 0.95 / lw(); w = lw(); h = size * 0.75; }
        const a = angle * Math.PI / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
        const places = [];
        if (o.tile) { const dx = bw + 60, dy = bh + 90; for (let y = dy / 2; y < view.h + dy / 2; y += dy) for (let x = dx / 2; x < view.w + dx / 2; x += dx) places.push([x, y]); } else places.push(spot(view, o.position, bw, bh, 24));
        places.forEach(([cu, cv]) => {
          const p = P.anchor(view, cu, cv, w, h, angle), common = { x: p.x, y: p.y, rotate: L.degrees(p.angle), opacity: o.opacity == null ? 0.3 : o.opacity };
          if (img) page.drawImage(img, { ...common, width: w, height: h }); else page.drawText(t.text, { ...common, size, font: t.font, color: color(o.color || '#cc0000') });
        });
      }
    });
  }
  const numberText = (format, n, total) => String(format || '{n}').replace(/\{n\}/g, n).replace(/\{total\}/g, total);
  function numbers(bytes, o) {
    return edit(bytes, async (doc, L) => {
      const idx = P.pages(o.pages, doc.getPageCount(), true), start = Math.floor(Number(o.start)) || 1, total = start + idx.length - 1, f = await fonts(doc), size = o.size || 11;
      for (let k = 0; k < idx.length; k++) {
        const page = doc.getPage(idx[k]), view = P.visible(page), t = await f.use(numberText(o.format, start + k, total));
        const w = t.font.widthOfTextAtSize(t.text, size), h = size * 0.75, [cu, cv] = spot(view, o.position || 'bc', w, h, o.margin == null ? 24 : o.margin), p = P.anchor(view, cu, cv, w, h, 0);
        page.drawText(t.text, { x: p.x, y: p.y, rotate: L.degrees(p.angle), size, font: t.font, color: color(o.color || '#000000') });
      }
    });
  }
  /* area — доли видимой страницы: {x, y, w, h} от 0 до 1 */
  function crop(bytes, idx, area) {
    if (!(area.w > 0.01 && area.h > 0.01)) throw fail('Слишком маленькая область');
    return edit(bytes, doc => idx.forEach(i => {
      const page = doc.getPage(i), v = P.visible(page);
      const a = P.toPdf(v.box, v.rot, area.x * v.w, area.y * v.h), b = P.toPdf(v.box, v.rot, (area.x + area.w) * v.w, (area.y + area.h) * v.h);
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
      page.setCropBox(x, y, w, h); page.setTrimBox(x, y, w, h);
    }));
  }
  /* границы содержимого страницы в долях, по её картинке */
  function contentBox(c) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1 };
    const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width, x1 + pad); y1 = Math.min(c.height, y1 + pad);
    return { x: x0 / c.width, y: y0 / c.height, w: (x1 - x0) / c.width, h: (y1 - y0) / c.height };
  }

  /* ───── картинки ↔ PDF ───── */
  function exifTurned(b) {
    if (!isJpg(b)) return false;
    let i = 2;
    while (i + 4 < b.length && b[i] === 0xFF) {
      const m = b[i + 1], len = b[i + 2] << 8 | b[i + 3];
      if (m === 0xE1 && String.fromCharCode(...b.subarray(i + 4, i + 8)) === 'Exif') {
        const t = i + 10, little = b[t] === 0x49, u16 = p => (little ? b[p] | b[p + 1] << 8 : b[p] << 8 | b[p + 1]), u32 = p => (little ? (u16(p) | u16(p + 2) << 16) >>> 0 : (u16(p) << 16 | u16(p + 2)) >>> 0);
        const dir = t + u32(t + 4);
        for (let k = 0; k < u16(dir); k++) { const e = dir + 2 + k * 12; if (u16(e) === 0x0112) return u16(e + 8) !== 1; }
        return false;
      }
      if (m === 0xDA) break;
      i += 2 + len;
    }
    return false;
  }
  /* файл картинки → {bytes (JPEG или PNG), w, h} с учётом поворота из EXIF */
  async function image(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error((file.name || '') + ': ' + tr('не удалось открыть изображение (HEIC сначала сохраните как JPEG)')); }
    const png = bytes[0] === 0x89 && bytes[1] === 0x50, w = bmp.width, h = bmp.height;
    if ((isJpg(bytes) && !exifTurned(bytes)) || png) { bmp.close(); return { bytes, w, h }; }
    const c = P.canvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0); bmp.close();
    return { bytes: await P.toBytes(c, 'image/jpeg', 0.92), w, h };
  }
  const SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  async function fromImages(list, o) {
    if (!list.length) throw fail('Добавьте изображения');
    const L = await P.lib(), doc = await L.PDFDocument.create(), margin = Number(o.margin) || 0;
    for (const it of list) {
      const img = await embed(doc, it.bytes);
      let pw, ph;
      if (!SIZES[o.size]) { pw = it.w * 0.75 + margin * 2; ph = it.h * 0.75 + margin * 2; const k = Math.min(1, 14000 / Math.max(pw, ph)); pw *= k; ph *= k; }
      else { [pw, ph] = SIZES[o.size]; const land = o.orient === 'landscape' || (o.orient !== 'portrait' && it.w > it.h); if (land) [pw, ph] = [ph, pw]; }
      const k = Math.min((pw - margin * 2) / it.w, (ph - margin * 2) / it.h), w = it.w * k, h = it.h * k;
      doc.addPage([pw, ph]).drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    return P.save(doc);
  }
  async function toImages(bytes, idx, dpi, type, progress) {
    return P.withJs(bytes, async d => {
      const out = [];
      for (let k = 0; k < idx.length; k++) { step(progress, k + 1, idx.length); const r = await P.render(d, idx[k], dpi / 72, { intent: 'print' }); out.push({ page: idx[k], data: await P.toBytes(r.canvas, type === 'png' ? 'image/png' : 'image/jpeg', 0.9), w: r.w, h: r.h }); r.canvas.width = 0; }
      return out;
    });
  }
  function pixels(img) {
    const c = P.canvas(img.width, img.height), g = c.getContext('2d');
    if (img.bitmap) { g.drawImage(img.bitmap, 0, 0); return c; }
    const out = g.createImageData(img.width, img.height), s = img.data, d = out.data, w = img.width;
    if (!s) return null;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, j = i * 4;
      if (img.kind === 1) { const v = (s[y * ((w + 7) >> 3) + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
      else if (img.kind === 2) { d[j] = s[i * 3]; d[j + 1] = s[i * 3 + 1]; d[j + 2] = s[i * 3 + 2]; d[j + 3] = 255; }
      else { d[j] = s[j]; d[j + 1] = s[j + 1]; d[j + 2] = s[j + 2]; d[j + 3] = s[j + 3]; }
    }
    g.putImageData(out, 0, 0); return c;
  }
  /* картинки, вложенные в страницу pdf.js */
  async function pageImages(d, i, seen) {
    const m = await P.pdfjs(), page = await d.getPage(i + 1), ops = await page.getOperatorList(), out = [];
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k], a = ops.argsArray[k];
      let img = null, id = null;
      if (fn === m.OPS.paintImageXObject) {
        id = a[0]; if (seen && seen.has(id)) continue;
        const store = String(id).startsWith('g_') ? page.commonObjs : page.objs;
        img = await new Promise(ok => { const t = setTimeout(() => ok(null), 8000); store.get(id, v => { clearTimeout(t); ok(v); }); });
      } else if (fn === m.OPS.paintInlineImageXObject) img = a[0]; else continue;
      if (seen && id) seen.add(id);
      if (!img || img.width < 16 || img.height < 16) continue;
      const c = pixels(img); if (!c) continue;
      out.push({ data: await P.toBytes(c, 'image/png'), ext: 'png', w: img.width * 0.75, h: img.height * 0.75, page: i }); c.width = 0;
    }
    return out;
  }
  const extractImages = (bytes, progress) => P.withJs(bytes, async d => { const seen = new Set(), out = []; for (let i = 0; i < d.numPages; i++) { step(progress, i + 1, d.numPages); out.push(...await pageImages(d, i, seen)); } return out; });

  /* ───── страницы картинками с невидимым текстом поверх (сжатие, замазывание, PDF/A) ───── */
  async function textLayer(doc, page, list, height) {
    const L = await P.lib(), f = await fonts(doc);
    let current = null;
    for (const t of list) {
      if (Math.abs(t.angle || 0) > 0.1) continue;
      const u = await f.use(t.s); if (!u.text.trim()) continue;
      let size = Math.max(1, t.size); const w = u.font.widthOfTextAtSize(u.text, size); if (t.w > 0 && w > 0) size = Math.min(size * 1.3, size * t.w / w);
      if (current !== u.font) { page.setFont(u.font); current = u.font; } // иначе шрифт заново вписывается в страницу на каждом слове
      page.drawText(u.text, { x: t.x, y: height - t.base, size, color: L.rgb(0, 0, 0), opacity: 0 });
    }
  }
  const hits = (t, r) => t.x < r.x + r.w && t.x + t.w > r.x && t.base - t.size < r.y + r.h && t.base + t.size * 0.3 > r.y;
  async function raster(bytes, o = {}) {
    const L = await P.lib(), out = await L.PDFDocument.create({ updateMetadata: o.updateMetadata !== false });
    await P.withJs(bytes, async d => {
      for (let i = 0; i < d.numPages; i++) {
        step(o.progress, i + 1, d.numPages);
        let r;
        try { r = await P.render(d, i, o.scale || 2, { intent: 'print' }); } catch (e) { if (!o.skipBroken) throw e; o.skipBroken.push(i + 1); continue; }
        const rects = (o.rects && o.rects[i]) || [];
        const g = r.canvas.getContext('2d'); g.fillStyle = '#000'; rects.forEach(x => g.fillRect(x.x * r.scale, x.y * r.scale, x.w * r.scale, x.h * r.scale));
        if (o.gray) { const im = g.getImageData(0, 0, r.canvas.width, r.canvas.height), p = im.data; for (let k = 0; k < p.length; k += 4) p[k] = p[k + 1] = p[k + 2] = 0.299 * p[k] + 0.587 * p[k + 1] + 0.114 * p[k + 2]; g.putImageData(im, 0, 0); }
        const page = out.addPage([r.w, r.h]);
        page.drawImage(await out.embedJpg(await P.toBytes(r.canvas, 'image/jpeg', o.quality || 0.82)), { x: 0, y: 0, width: r.w, height: r.h });
        r.canvas.width = 0;
        if (o.text !== false) { try { await textLayer(out, page, (await P.items(d, i)).items.filter(t => !rects.some(x => hits(t, x))), r.h); } catch (e) { if (!o.skipBroken) throw e; } }
      }
    });
    return out;
  }
  async function redact(bytes, rects, progress) {
    if (!Object.values(rects).some(l => l.length)) throw fail('Отметьте, что замазать');
    /* все страницы пересобираются заново: так в файле не остаётся ни скрытого текста, ни старых объектов */
    return P.save(await raster(bytes, { rects, scale: 2.2, quality: 0.86, progress }));
  }
  /* прямоугольники всех вхождений фразы */
  async function findText(bytes, query) {
    const q = String(query || '').trim().toLowerCase(), out = {};
    if (!q) throw fail('Напишите, что найти');
    const m = P.canvas(1, 1).getContext('2d'); m.font = '100px Arial, sans-serif';
    await P.withJs(bytes, async d => {
      for (let i = 0; i < d.numPages; i++) {
        const p = await P.items(d, i);
        P.lines(p.items).forEach(line => {
          /* позиция каждой буквы строки: внутри куска — пропорционально ширине букв */
          let text = ''; const map = [];
          line.cells.length && p.items.filter(t => Math.abs(t.base - line.base) <= line.size * 0.45).sort((a, b) => a.x - b.x).forEach(t => {
            const prev = map[map.length - 1];
            if (prev && t.x - prev.x1 > t.size * 0.17 && !/\s$/.test(text) && !/^\s/.test(t.s)) { text += ' '; map.push({ x0: prev.x1, x1: t.x, t }); }
            const full = m.measureText(t.s).width || 1; let at = 0;
            for (const ch of t.s) { const w = m.measureText(ch).width; for (let n = 0; n < ch.length; n++) map.push({ x0: t.x + at / full * t.w, x1: t.x + (at + w) / full * t.w, t }); at += w; text += ch; }
          });
          const low = text.toLowerCase(); let at = low.indexOf(q);
          while (at >= 0) {
            const a = map[at], b = map[at + q.length - 1], size = Math.max(a.t.size, b.t.size);
            (out[i] || (out[i] = [])).push({ x: a.x0 - size * 0.2, y: a.t.base - size, w: b.x1 - a.x0 + size * 0.4, h: size * 1.32 });
            at = low.indexOf(q, at + q.length);
          }
        });
      }
    });
    return out;
  }

  /* ───── сжатие ───── */
  const LEVELS = { low: { side: 2200, q: 0.82 }, mid: { side: 1500, q: 0.68 }, high: { scale: 1.35, q: 0.55 } };
  async function shrinkImages(doc, level, progress) {
    const L = window.PDFLib, N = n => L.PDFName.of(n), list = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof L.PDFRawStream && String(o.dict.get(N('Subtype'))) === '/Image');
    for (let k = 0; k < list.length; k++) {
      const [ref, obj] = list[k], dict = obj.dict, get = n => dict.lookup(N(n));
      step(progress, k + 1, list.length);
      try {
        if (get('ImageMask') || get('Decode') || get('Mask') || get('DecodeParms')) continue;
        const filter = String(get('Filter') || ''), w = Number(String(get('Width'))), h = Number(String(get('Height'))), bpc = Number(String(get('BitsPerComponent')));
        const cs = get('ColorSpace'); let channels = String(cs) === '/DeviceRGB' ? 3 : String(cs) === '/DeviceGray' ? 1 : 0;
        if (cs instanceof L.PDFArray && String(cs.lookup(0)) === '/ICCBased') channels = Number(String(cs.lookup(1).dict.lookup(N('N'))));
        if ((channels !== 1 && channels !== 3) || bpc !== 8 || w * h < 40000 || w * h > 50e6) continue;
        let source;
        if (/^\[?\s*\/DCTDecode\s*\]?$/.test(filter)) source = await createImageBitmap(new Blob([obj.contents], { type: 'image/jpeg' }));
        else if (/^\[?\s*\/FlateDecode\s*\]?$/.test(filter)) {
          const raw = new Uint8Array(await new Response(new Blob([obj.contents]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
          if (raw.length < w * h * channels) continue;
          const im = new ImageData(w, h);
          for (let i = 0; i < w * h; i++) { im.data[i * 4] = raw[i * channels]; im.data[i * 4 + 1] = raw[i * channels + (channels === 3 ? 1 : 0)]; im.data[i * 4 + 2] = raw[i * channels + (channels === 3 ? 2 : 0)]; im.data[i * 4 + 3] = 255; }
          source = await createImageBitmap(im);
        } else continue;
        const r = Math.min(1, level.side / Math.max(w, h)), c = P.canvas(w * r, h * r), g = c.getContext('2d');
        g.drawImage(source, 0, 0, c.width, c.height); source.close();
        const jpg = await P.toBytes(c, 'image/jpeg', level.q);
        if (jpg.length < obj.contents.length * 0.92) {
          const nd = dict.clone(doc.context);
          nd.set(N('Filter'), N('DCTDecode')); nd.set(N('ColorSpace'), N('DeviceRGB')); nd.set(N('Width'), L.PDFNumber.of(c.width)); nd.set(N('Height'), L.PDFNumber.of(c.height)); nd.set(N('BitsPerComponent'), L.PDFNumber.of(8)); nd.set(N('Length'), L.PDFNumber.of(jpg.length));
          doc.context.assign(ref, L.PDFRawStream.of(nd, jpg));
        }
        c.width = 0;
      } catch { /* необычная картинка остаётся как есть */ }
    }
  }
  /* level: lossless | low | mid | high; возвращает {bytes, saved}; если меньше не стало — исходный файл */
  async function compress(bytes, level, progress) {
    const tries = [];
    if (level === 'high') tries.push(await P.save(await raster(bytes, { scale: LEVELS.high.scale, quality: LEVELS.high.q, progress })));
    let base = bytes;
    if (LEVELS[level] && level !== 'high') { const doc = await P.load(bytes); await shrinkImages(doc, LEVELS[level], progress); base = await P.save(doc); tries.push(base); }
    try { const r = await P.qpdf(base, ['--object-streams=generate', '--recompress-flate', '--compression-level=9']); if (r.out && (r.code === 0 || r.code === 3)) tries.push(r.out); }
    catch (e) { if (!tries.length) throw e; }
    const best = tries.sort((a, b) => a.length - b.length)[0];
    return best && best.length < bytes.length ? { bytes: best, saved: 1 - best.length / bytes.length } : { bytes, saved: 0 };
  }

  /* ───── восстановление ───── */
  /* у обрезанного файла нет оглавления: дописываем его по уцелевшим объектам */
  function rebuildTail(bytes) {
    let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    const objects = [...s.matchAll(/(?:^|[\r\n ])(\d+)\s+(\d+)\s+obj\b/g)];
    if (!objects.length) return null;
    const body = k => s.slice(objects[k].index, k + 1 < objects.length ? objects[k + 1].index : s.length).split(/\bstream\b|\bendobj\b/)[0];
    let catalog = null; const found = new Map();
    objects.forEach((m, k) => { const t = body(k); if (/\/Type\s*\/Catalog\b/.test(t)) catalog = `${m[1]} ${m[2]} R`; if (/\/Type\s*\/Page(?![s\w])/.test(t)) found.set(+m[1], `${m[1]} ${m[2]} R`); });
    let tail = '\nendobj\n';
    if (!catalog) {
      if (!found.size) return null;
      const n = Math.max(...objects.map(m => +m[1])) + 1;
      tail += `${n} 0 obj\n<< /Type /Pages /Count ${found.size} /Kids [${[...found.values()].join(' ')}] >>\nendobj\n${n + 1} 0 obj\n<< /Type /Catalog /Pages ${n} 0 R >>\nendobj\n`;
      catalog = `${n + 1} 0 R`;
    }
    tail += `trailer\n<< /Root ${catalog} >>\nstartxref\n0\n%%EOF\n`;
    return P.concat([bytes, new TextEncoder().encode(tail)]);
  }
  async function repair(bytes, progress) {
    const tries = [bytes, rebuildTail(bytes)].filter(Boolean);
    for (const source of tries) {
      try {
        const r = await P.qpdf(source, ['--object-streams=generate']);
        if (r.out && (r.code === 0 || r.code === 3)) { const n = await P.withJs(r.out, d => d.numPages); if (n) return { bytes: r.out, pages: n, how: r.code === 3 || source !== bytes ? 'fixed' : 'clean' }; }
      } catch { /* пробуем следующий способ */ }
    }
    for (const source of tries) {
      try { const lost = [], doc = await raster(source, { scale: 2, progress, skipBroken: lost }); if (doc.getPageCount()) return { bytes: await P.save(doc), pages: doc.getPageCount(), how: 'raster', lost }; }
      catch { /* пробуем следующий способ */ }
    }
    throw fail('Восстановить не удалось: в файле не осталось читаемых страниц');
  }

  /* ───── PDF/A-2b ───── */
  async function pdfa(bytes, title, progress) {
    const L = await P.lib(), doc = await raster(bytes, { scale: 2.1, quality: 0.88, progress, updateMetadata: false }), ctx = doc.context, N = L.PDFName.of;
    const date = new Date(Math.floor(Date.now() / 1000) * 1000);
    doc.setTitle(title); doc.setProducer('TopPro'); doc.setCreator('TopPro'); doc.setCreationDate(date); doc.setModificationDate(date);
    const meta = ctx.stream(new TextEncoder().encode(P.xmp(title, date.toISOString().replace('.000Z', 'Z'))), { Type: 'Metadata', Subtype: 'XML' });
    doc.catalog.set(N('Metadata'), ctx.register(meta));
    const icc = ctx.register(ctx.flateStream(P.srgbProfile(), { N: 3 }));
    const intent = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: L.PDFString.of('sRGB IEC61966-2.1'), Info: L.PDFString.of('sRGB IEC61966-2.1'), DestOutputProfile: icc });
    doc.catalog.set(N('OutputIntents'), ctx.obj([ctx.register(intent)]));
    const id = L.PDFHexString.of(Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''));
    ctx.trailerInfo.ID = ctx.obj([id, id]);
    return doc.save({ useObjectStreams: false, addDefaultPage: false });
  }

  /* ───── распознавание: страницы остаются как были, поверх ложится невидимый текст ───── */
  async function ocr(bytes, lang, o = {}) {
    const doc = await P.load(bytes), L = await P.lib();
    if (!window.Tesseract) await P.script(P.URLS.tesseract, 'Tesseract');
    let worker = null; const text = []; let done = 0;
    try {
      await P.withJs(bytes, async d => {
        for (let i = 0; i < d.numPages; i++) {
          step(o.progress, i + 1, d.numPages);
          const have = (await P.items(d, i)).items;
          if (o.skipText && have.map(t => t.s).join('').trim().length > 40) { text.push(P.lines(have).map(l => l.text).join('\n')); continue; }
          if (!worker) worker = await window.Tesseract.createWorker(lang || 'rus+eng');
          const r = await P.render(d, i, 2.5, { intent: 'print' }), { data } = await worker.recognize(r.canvas);
          text.push(String(data.text || '').trim()); done++;
          const page = doc.getPage(i), view = P.visible(page), f = await fonts(doc);
          let current = null;
          for (const w of data.words || []) {
            const u = await f.use(w.text); if (!u.text.trim()) continue;
            const b = w.bbox, x = b.x0 / r.scale, width = (b.x1 - b.x0) / r.scale, height = (b.y1 - b.y0) / r.scale, base = (w.baseline && w.baseline.has_baseline !== false && w.baseline.y0 ? w.baseline.y0 : b.y1) / r.scale;
            const size = Math.max(2, Math.min(height * 1.6, width / (u.font.widthOfTextAtSize(u.text, 1) || 1)));
            const p = P.toPdf(view.box, view.rot, x, base);
            if (current !== u.font) { page.setFont(u.font); current = u.font; }
            page.drawText(u.text, { x: p.x, y: p.y, rotate: L.degrees(view.rot), size, opacity: 0 });
          }
          r.canvas.width = 0;
        }
      });
    } finally { if (worker) await worker.terminate(); }
    return { bytes: await P.save(doc), text: text.join('\n\n'), done };
  }

  /* ───── редактор: надписи, фигуры, рисунок, картинки, подпись ───── */
  /* objects: [{page, type, x, y, w, h, text, size, color, width, opacity, points, image}] в координатах экрана, пункты */
  function draw(bytes, objects) {
    if (!objects.length) throw fail('Ничего не добавлено');
    return edit(bytes, async (doc, L) => {
      const f = await fonts(doc), images = new Map();
      for (const o of objects) {
        const page = doc.getPage(o.page), view = P.visible(page), c = color(o.color), width = o.width || 2, at = (u, v) => P.toPdf(view.box, view.rot, u, v), turn = L.degrees(view.rot);
        const line = (a, b) => page.drawLine({ start: at(...a), end: at(...b), thickness: width, color: c, opacity: o.opacity == null ? 1 : o.opacity, lineCap: L.LineCapStyle.Round });
        if (o.type === 'text') {
          if (!String(o.text || '').trim()) continue;
          const u = await f.use(o.text, o.bold), size = o.size || 14, p = at(o.x, o.y + size * 0.93);
          page.drawText(u.text, { x: p.x, y: p.y, rotate: turn, size, font: u.font, color: c, lineHeight: size * 1.25 });
        } else if (o.type === 'image') {
          if (!images.has(o.image)) images.set(o.image, await embed(doc, o.image));
          const p = at(o.x, o.y + o.h); page.drawImage(images.get(o.image), { x: p.x, y: p.y, width: o.w, height: o.h, rotate: turn });
        } else if (o.type === 'rect' || o.type === 'white' || o.type === 'mark') {
          const p = at(o.x, o.y + o.h), base = { x: p.x, y: p.y, width: o.w, height: o.h, rotate: turn };
          if (o.type === 'white') page.drawRectangle({ ...base, color: L.rgb(1, 1, 1) });
          else if (o.type === 'mark') page.drawRectangle({ ...base, color: c, opacity: 0.4, blendMode: L.BlendMode.Multiply });
          else page.drawRectangle({ ...base, borderColor: c, borderWidth: width, opacity: 0, borderOpacity: 1 });
        } else if (o.type === 'ellipse') {
          const p = at(o.x + o.w / 2, o.y + o.h / 2); page.drawEllipse({ x: p.x, y: p.y, xScale: o.w / 2, yScale: o.h / 2, rotate: turn, borderColor: c, borderWidth: width, opacity: 0, borderOpacity: 1 });
        } else if (o.type === 'line' || o.type === 'arrow') {
          const [a, b] = o.points; line(a, b);
          if (o.type === 'arrow') { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(8, width * 4); [2.6, -2.6].forEach(d => line(b, [b[0] + n * Math.cos(ang + d), b[1] + n * Math.sin(ang + d)])); }
        } else if (o.type === 'pen') for (let i = 1; i < o.points.length; i++) line(o.points[i - 1], o.points[i]);
      }
    });
  }

  /* ───── формы ───── */
  const kindOf = (L, f) => (f instanceof L.PDFTextField ? 'text' : f instanceof L.PDFCheckBox ? 'check' : f instanceof L.PDFDropdown ? 'dropdown' : f instanceof L.PDFOptionList ? 'list' : f instanceof L.PDFRadioGroup ? 'radio' : null);
  async function formFields(bytes) {
    const L = await P.lib(), doc = await P.load(bytes);
    return doc.getForm().getFields().map(f => {
      const kind = kindOf(L, f); if (!kind || f.isReadOnly()) return null;
      const o = { name: f.getName(), kind };
      if (kind === 'text') { o.value = f.getText() || ''; o.multiline = f.isMultiline(); o.max = f.getMaxLength(); }
      else if (kind === 'check') o.value = f.isChecked();
      else { o.options = f.getOptions(); o.value = kind === 'radio' ? f.getSelected() || '' : f.getSelected(); }
      return o;
    }).filter(Boolean);
  }
  function fill(bytes, values, flatten) {
    return edit(bytes, async doc => {
      const L = window.PDFLib, form = doc.getForm(), f = await fonts(doc);
      let all = '';
      for (const field of form.getFields()) {
        const name = field.getName(), kind = kindOf(L, field); if (!(name in values)) continue;
        const v = values[name];
        if (kind === 'text') { const max = field.getMaxLength(); const s = (await f.use(v)).text; field.setText(max ? s.slice(0, max) : s); }
        else if (kind === 'check') { if (v) field.check(); else field.uncheck(); }
        else if (kind === 'radio') { if (v) field.select(v); }
        else if (kind) { const list = [].concat(v).filter(Boolean); if (list.length) field.select(kind === 'list' ? list : list[0]); else field.clear(); }
        all += v;
      }
      const { font } = await f.use(all || 'a');
      form.updateFieldAppearances(font);
      if (flatten) form.flatten({ updateFieldAppearances: false });
    });
  }
  function addFields(bytes, list) {
    if (!list.length) throw fail('Добавьте хотя бы одно поле');
    return edit(bytes, async (doc, L) => {
      const form = doc.getForm(), f = await fonts(doc), taken = new Set(form.getFields().map(x => x.getName()));
      const { font } = await f.use('АаBb0123456789');
      let n = 0;
      for (const o of list) {
        const page = doc.getPage(o.page), view = P.visible(page), p = P.toPdf(view.box, view.rot, o.x, o.y + o.h);
        let name = String(o.name || '').replace(/\./g, ' ').trim() || o.kind + '_' + (++n); while (taken.has(name)) name += '_' + (++n); taken.add(name);
        const place = { x: p.x, y: p.y, width: o.w, height: o.h, rotate: L.degrees(view.rot), borderWidth: 0.8, borderColor: L.rgb(0.45, 0.45, 0.55), backgroundColor: L.rgb(0.95, 0.96, 1) };
        if (o.kind === 'check') form.createCheckBox(name).addToPage(page, place);
        else {
          const options = (o.options || []).map(s => s.trim()).filter(Boolean);
          if (o.kind !== 'text' && !options.length) throw fail('Для списка нужны варианты');
          const field = o.kind === 'dropdown' ? form.createDropdown(name) : o.kind === 'list' ? form.createOptionList(name) : form.createTextField(name);
          if (o.kind !== 'text') field.addOptions((await Promise.all(options.map(s => f.use(s)))).map(u => u.text));
          else if (o.h > 34) field.enableMultiline();
          field.addToPage(page, { ...place, font });
          field.setFontSize(Math.max(6, Math.min(12, o.kind === 'list' || o.h > 34 ? 11 : o.h * 0.6)));
        }
      }
      form.updateFieldAppearances(font);
    });
  }
  /* ищем на странице «_____» и «☐» — места для полей */
  const detectFields = bytes => P.withJs(bytes, async d => {
    const out = [], m = P.canvas(1, 1).getContext('2d'); m.font = '100px Arial, sans-serif';
    for (let i = 0; i < d.numPages; i++) (await P.items(d, i)).items.forEach(t => {
      const full = m.measureText(t.s).width || 1, x = n => t.x + m.measureText(t.s.slice(0, n)).width / full * t.w;
      for (const r of t.s.matchAll(/_{3,}|\.{6,}|[☐□]/g)) {
        const box = /[☐□]/.test(r[0]);
        out.push(box ? { page: i, kind: 'check', x: x(r.index), y: t.base - t.size * 0.85, w: t.size, h: t.size } : { page: i, kind: 'text', x: x(r.index), y: t.base - t.size, w: Math.max(20, x(r.index + r[0].length) - x(r.index)), h: t.size * 1.25 });
      }
    });
    return out;
  });

  /* ───── сравнение ───── */
  function pixelDiff(a, b) {
    const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
    const grab = c => { const x = P.canvas(w, h), g = x.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(c, 0, 0); return g.getImageData(0, 0, w, h); };
    const A = grab(a), B = grab(b); let n = 0;
    for (let i = 0; i < B.data.length; i += 4) {
      if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 90) { n++; B.data[i] = 230; B.data[i + 1] = 0; B.data[i + 2] = 90; }
      else for (let k = 0; k < 3; k++) B.data[i + k] = 255 - (255 - B.data[i + k]) * 0.35;
    }
    const out = P.canvas(w, h); out.getContext('2d').putImageData(B, 0, 0);
    return { canvas: out, part: n / (w * h) };
  }
  const compare = (a, b, progress) => P.withJs(a, x => P.withJs(b, async y => {
    const out = [], n = Math.max(x.numPages, y.numPages);
    const read = async (d, i) => (i < d.numPages ? P.lines((await P.items(d, i)).items).map(l => l.text).join('\n') : '');
    for (let i = 0; i < n; i++) {
      step(progress, i + 1, n);
      const ta = await read(x, i), tb = await read(y, i);
      const ra = i < x.numPages ? (await P.render(x, i, 1.2)).canvas : P.canvas(1, 1), rb = i < y.numPages ? (await P.render(y, i, 1.2)).canvas : P.canvas(1, 1);
      const px = pixelDiff(ra, rb);
      out.push({ page: i, a: ta, b: tb, sameText: ta === tb, part: px.part, before: ra, after: rb, diff: px.canvas, only: i >= x.numPages ? 'b' : i >= y.numPages ? 'a' : '' });
    }
    return out;
  }));

  Object.assign(P, { fonts, color, compose, count, merge, take, split, edit, rotate, SPOTS, spot, watermark, numberText, numbers, crop, contentBox, exifTurned, image, fromImages, toImages, pageImages, extractImages, textLayer, raster, redact, findText, compress, repair, pdfa, ocr, draw, formFields, fill, addFields, detectFields, pixelDiff, compare });
})();
