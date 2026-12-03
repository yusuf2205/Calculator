/* PDF: общее ядро. Всё считается в браузере, файлы никуда не отправляются.
   Библиотеки (pdf-lib, pdf.js, qpdf, Tesseract) и шрифт скачиваются из интернета при первом использовании. */
(function () {
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const J = 'https://cdn.jsdelivr.net/npm/';
  const URLS = {
    pdflib: J + 'pdf-lib@1.17.1/dist/pdf-lib.min.js', fontkit: J + '@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
    pdfjs: J + 'pdfjs-dist@4.4.168/', qpdf: J + '@neslinesli93/qpdf-wasm@0.3.0/dist/',
    font: J + 'dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf', bold: J + 'dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf',
    tesseract: J + 'tesseract.js@5.1.1/dist/tesseract.min.js',
  };
  const fail = m => new Error(tr(m));
  const loading = {};
  function script(src, name) {
    if (window[name]) return Promise.resolve(window[name]);
    return loading[src] || (loading[src] = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = src;
      s.onload = () => ok(window[name]); s.onerror = () => { s.remove(); delete loading[src]; no(fail('Не удалось загрузить библиотеку (нужен интернет)')); };
      document.head.append(s);
    }));
  }
  const lib = () => script(URLS.pdflib, 'PDFLib');
  let jsmod = null;
  async function pdfjs() {
    if (!jsmod) jsmod = import(URLS.pdfjs + 'build/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = URLS.pdfjs + 'build/pdf.worker.min.mjs'; return m; }).catch(() => { jsmod = null; throw fail('Не удалось загрузить библиотеку (нужен интернет)'); });
    return jsmod;
  }
  const bin = {};
  const fetchBytes = url => bin[url] || (bin[url] = fetch(url).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Uint8Array(b)).catch(() => { delete bin[url]; throw fail('Не удалось загрузить библиотеку (нужен интернет)'); }));

  /* ───── zip ───── */
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const enc = new TextEncoder(), dec = new TextDecoder();
  const pipe = async (bytes, T) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(T)).arrayBuffer());
  const concat = list => { const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of list) { out.set(a, at); at += a.length; } return out; };
  const le = (n, size) => Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255);
  /* [{name, data: строка или Uint8Array}] → zip */
  async function zip(files) {
    const parts = [], dir = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      let body = raw, method = 0;
      if (typeof CompressionStream === 'function' && raw.length > 64 && !/\.(jpe?g|png|pdf)$/i.test(f.name)) { const z = await pipe(raw, new CompressionStream('deflate-raw')); if (z.length < raw.length) { body = z; method = 8; } }
      const head = [...le(20, 2), ...le(0x0800, 2), ...le(method, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc32(raw), 4), ...le(body.length, 4), ...le(raw.length, 4), ...le(name.length, 2), 0, 0];
      parts.push(new Uint8Array([0x50, 0x4b, 3, 4, ...head]), name, body);
      dir.push(new Uint8Array([0x50, 0x4b, 1, 2, ...le(20, 2), ...head, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(off, 4)]), name);
      off += 30 + name.length + body.length;
    }
    const cd = concat(dir);
    return concat([...parts, cd, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(files.length, 2), ...le(files.length, 2), ...le(cd.length, 4), ...le(off, 4), 0, 0])]);
  }
  /* zip → Map(имя → () => Promise<Uint8Array>) */
  function unzip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw fail('Файл повреждён или это не документ Office нового формата');
    const out = new Map(); let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0; n--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nl)), start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), data = b.subarray(start, start + size);
      out.set(name, async () => (method === 8 ? pipe(data, new DecompressionStream('deflate-raw')) : data));
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  /* ───── номера страниц ───── */
  /* «1-3, 5, 8-» → номера с нуля в указанном порядке; пусто → все, если all */
  function pages(spec, total, all) {
    const s = String(spec || '').trim();
    if (!s) { if (all) return Array.from({ length: total }, (_, i) => i); throw fail('Укажите номера страниц'); }
    const out = [];
    s.split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(p => {
      const m = /^(\d+)(?:\s*[-–]\s*(\d*))?$/.exec(p), a = m && +m[1], b = m ? (m[2] === undefined ? a : m[2] === '' ? total : +m[2]) : 0;
      if (!m || a < 1 || b < 1 || a > total || b > total) throw new Error(tr('Неверные номера страниц') + ': ' + p);
      for (let i = a; ; i += a <= b ? 1 : -1) { out.push(i - 1); if (i === b) break; }
    });
    if (!out.length) throw fail('Укажите номера страниц');
    return out;
  }
  /* план разделения → массив групп страниц */
  function splitPlan(total, mode, value) {
    const all = Array.from({ length: total }, (_, i) => i);
    if (mode === 'each') return all.map(i => [i]);
    if (mode === 'every') { const n = Math.floor(+value); if (!(n >= 1)) throw fail('Укажите, по сколько страниц делить'); const out = []; for (let i = 0; i < total; i += n) out.push(all.slice(i, i + n)); return out; }
    const groups = String(value || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
    if (!groups.length) throw fail('Укажите номера страниц');
    return groups.map(g => pages(g, total));
  }
  const label = g => (g.length > 1 ? (g[0] + 1) + '-' + (g[g.length - 1] + 1) : String(g[0] + 1));
  const baseName = n => String(n || 'file').replace(/\.[^.\\/]+$/, '') || 'file';

  /* ───── геометрия: координаты «как на экране» (слева сверху, в пунктах) → координаты PDF ───── */
  function toPdf(box, rot, u, v) {
    const r = ((rot % 360) + 360) % 360;
    if (r === 90) return { x: box.x + v, y: box.y + u };
    if (r === 180) return { x: box.x + box.width - u, y: box.y + v };
    if (r === 270) return { x: box.x + box.width - v, y: box.y + box.height - u };
    return { x: box.x + u, y: box.y + box.height - v };
  }
  const viewSize = (box, rot) => (((rot % 180) + 180) % 180 ? { w: box.height, h: box.width } : { w: box.width, h: box.height });
  /* видимая область страницы pdf-lib */
  function visible(page) {
    const m = page.getMediaBox(), c = page.getCropBox();
    const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y), width = Math.min(m.x + m.width, c.x + c.width) - x, height = Math.min(m.y + m.height, c.y + c.height) - y;
    const box = width > 0 && height > 0 ? { x, y, width, height } : m, rot = page.getRotation().angle;
    return { box, rot, ...viewSize(box, rot) };
  }
  /* прямоугольник w×h с центром (cu, cv) на экране, повёрнутый на angle против часовой: точка привязки и поворот для pdf-lib */
  function anchor(view, cu, cv, w, h, angle) {
    const a = (angle || 0) * Math.PI / 180, dx = -w / 2, dy = -h / 2;
    const u = cu + dx * Math.cos(a) - dy * Math.sin(a), v = cv - (dx * Math.sin(a) + dy * Math.cos(a));
    return { ...toPdf(view.box, view.rot, u, v), angle: view.rot + (angle || 0) };
  }

  /* ───── открытие ───── */
  async function load(bytes) {
    const L = await lib();
    try { return await L.PDFDocument.load(bytes, { updateMetadata: false }); }
    catch (e) {
      if (/encrypt/i.test(e.message || '')) { const x = fail('PDF защищён паролем'); x.code = 'password'; throw x; }
      throw fail('Не удалось открыть PDF: файл повреждён. Попробуйте «Восстановить PDF»');
    }
  }
  const save = (doc, o) => doc.save({ useObjectStreams: true, addDefaultPage: false, ...o });
  async function openJs(bytes, password) {
    const m = await pdfjs();
    return m.getDocument({ data: bytes.slice(), password: password || undefined, cMapUrl: URLS.pdfjs + 'cmaps/', cMapPacked: true, standardFontDataUrl: URLS.pdfjs + 'standard_fonts/', isEvalSupported: false }).promise;
  }
  async function withJs(bytes, fn) { const d = await openJs(bytes); try { return await fn(d); } finally { d.destroy(); } }

  /* ───── qpdf (WebAssembly) ───── */
  async function qpdf(bytes, args) {
    const make = await script(URLS.qpdf + 'qpdf.js', 'Module'), log = [];
    let mod;
    try { mod = await make({ locateFile: () => URLS.qpdf + 'qpdf.wasm', print: s => log.push(s), printErr: s => log.push(s) }); }
    catch { throw fail('Не удалось загрузить библиотеку (нужен интернет)'); }
    mod.FS.writeFile('/in.pdf', bytes);
    let code = 0;
    try { code = mod.callMain([...args, '/in.pdf', '/out.pdf']) || 0; } catch (e) { code = typeof e.status === 'number' ? e.status : 2; log.push(String(e.message || e)); }
    let out = null; try { out = mod.FS.readFile('/out.pdf'); } catch { /* результата нет */ }
    return { code, out: out && out.length ? out : null, log: log.join('\n') };
  }
  async function decrypt(bytes, password) {
    /* пароль проверяем через pdf.js: сообщения qpdf из WebAssembly прочитать нельзя */
    try { (await openJs(bytes, password)).destroy(); }
    catch (e) { if (e.name === 'PasswordException') { const x = fail(password ? 'Неверный пароль' : 'Введите пароль от файла'); x.code = 'password'; throw x; } }
    const r = await qpdf(bytes, ['--password=' + (password || ''), '--decrypt']);
    if (r.out && (r.code === 0 || r.code === 3)) return r.out;
    throw fail('Не удалось снять защиту: файл повреждён или зашифрован неподдерживаемым способом');
  }
  async function protect(bytes, o) {
    const user = String(o.password || ''); if (user.length < 4) throw fail('Пароль должен быть не короче 4 знаков');
    if (/[^\x20-\x7e]/.test(user)) throw fail('Пароль: только латинские буквы, цифры и знаки — так файл откроется в любой программе');
    const owner = o.owner || Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
    const limits = [o.print === false ? '--print=none' : '', o.copy === false ? '--extract=n' : '', o.edit === false ? '--modify=none' : ''].filter(Boolean);
    const r = await qpdf(bytes, ['--encrypt', user, owner, '256', ...limits, '--']);
    if (!r.out || (r.code !== 0 && r.code !== 3)) throw fail('Не удалось защитить файл');
    return r.out;
  }

  /* ───── рисование страниц и текст ───── */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function render(doc, i, scale, o = {}) {
    const page = await doc.getPage(i + 1);
    let vp = page.getViewport({ scale });
    const big = Math.sqrt(vp.width * vp.height / 16e6); if (big > 1) vp = page.getViewport({ scale: scale / big });
    const c = canvas(vp.width, vp.height), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp, intent: o.intent || 'display' }).promise;
    const base = page.getViewport({ scale: 1 });
    return { canvas: c, w: base.width, h: base.height, scale: vp.width / base.width };
  }
  const toBytes = (c, type = 'image/jpeg', q = 0.85) => new Promise((ok, no) => c.toBlob(b => (b ? b.arrayBuffer().then(a => ok(new Uint8Array(a))) : no(fail('Не удалось создать изображение: слишком большая страница'))), type, q));
  /* куски текста страницы: x, base (линия строки), w, size в пунктах экрана */
  async function items(doc, i) {
    const m = await pdfjs(), page = await doc.getPage(i + 1), vp = page.getViewport({ scale: 1 });
    await page.getOperatorList().catch(() => null);
    const tc = await page.getTextContent(), fonts = {};
    const style = id => {
      if (!(id in fonts)) { let n = ''; try { n = page.commonObjs.get(id).name || ''; } catch { /* шрифт не загружен */ } fonts[id] = { bold: /bold|black|heavy|semib/i.test(n), italic: /italic|oblique/i.test(n) }; }
      return fonts[id];
    };
    const list = tc.items.filter(t => t.str && t.str.trim()).map(t => {
      const x = m.Util.transform(vp.transform, t.transform), size = Math.hypot(x[2], x[3]) || t.height || 10;
      return { s: t.str.replace(/­/g, '-'), x: x[4], base: x[5], w: t.width, size, angle: Math.atan2(x[1], x[0]), ...style(t.fontName) };
    });
    return { items: list, w: vp.width, h: vp.height };
  }

  /* ───── восстановление структуры: строки → ячейки → абзацы, заголовки, таблицы ───── */
  function lines(list) {
    const rows = [];
    list.slice().sort((a, b) => a.base - b.base || a.x - b.x).forEach(t => {
      const r = rows[rows.length - 1];
      if (r && Math.abs(t.base - r.base) <= Math.max(r.size, t.size) * 0.45) { r.parts.push(t); r.size = Math.max(r.size, t.size); } else rows.push({ base: t.base, size: t.size, parts: [t] });
    });
    return rows.map(r => {
      const cells = []; let cur = null;
      r.parts.sort((a, b) => a.x - b.x).forEach(t => {
        const gap = cur ? t.x - cur.end : 0;
        if (!cur || gap > Math.max(t.size * 1.4, 9)) { cur = { x: t.x, end: t.x + t.w, text: '', runs: [] }; cells.push(cur); }
        const space = cur.text && gap > t.size * 0.17 && !/\s$/.test(cur.text) && !/^\s/.test(t.s) ? ' ' : '';
        cur.text += space + t.s; cur.end = Math.max(cur.end, t.x + t.w);
        const last = cur.runs[cur.runs.length - 1];
        if (last && last.bold === !!t.bold && last.italic === !!t.italic) last.text += space + t.s; else cur.runs.push({ text: space + t.s, bold: !!t.bold, italic: !!t.italic });
      });
      cells.forEach(c => { c.text = c.text.replace(/\s+/g, ' ').trim(); });
      return { base: r.base, size: r.size, x: cells[0].x, end: cells[cells.length - 1].end, cells, text: cells.map(c => c.text).join(' '), bold: r.parts.every(p => p.bold) };
    });
  }
  function bodySize(all) {
    const n = new Map(); all.forEach(l => { const k = Math.round(l.size * 2) / 2; n.set(k, (n.get(k) || 0) + l.text.length); });
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || 11;
  }
  /* строки таблицы → прямоугольная сетка: столбцы по пересечению ячеек по горизонтали */
  function grid(rows) {
    const cols = [];
    rows.flatMap(r => r.cells).sort((a, b) => a.x - b.x).forEach(c => {
      const last = cols[cols.length - 1];
      if (last && c.x < last.end - 2) last.end = Math.max(last.end, Math.min(c.end, last.end + 12)); else cols.push({ x: c.x, end: c.end });
    });
    const at = c => { let best = 0, score = -Infinity; cols.forEach((k, i) => { const s = Math.min(c.end, k.end) - Math.max(c.x, k.x); if (s > score) { score = s; best = i; } }); return best; };
    return rows.map(r => { const out = cols.map(() => ''); r.cells.forEach(c => { const i = at(c); out[i] = out[i] ? out[i] + ' ' + c.text : c.text; }); return out; });
  }
  const BULLET = /^([•●▪◦‣∙·*]|[-–—](?=\s)|\d{1,3}[.)](?=\s))\s*/;
  /* страница → блоки {type: 'h'|'p'|'li'|'table', ...} */
  function blocks(ls, body, width) {
    const out = [];
    let i = 0;
    const right = Math.max(...ls.map(l => l.end), 0);
    while (i < ls.length) {
      const l = ls[i];
      if (l.cells.length > 1) {
        let j = i; while (j < ls.length && ls[j].cells.length > 1 && (j === i || ls[j].base - ls[j - 1].base < ls[j].size * 3.2)) j++;
        const run = ls.slice(i, j), long = run.every(r => r.cells.length === 2 && r.cells.every(c => c.text.length > 35));
        if (run.length > 1 && long) { [0, 1].forEach(k => out.push({ type: 'p', size: l.size, runs: [{ text: run.map(r => r.cells[k].text).join(' ') }] })); i = j; continue; }
        if (run.length > 1) { out.push({ type: 'table', rows: grid(run) }); i = j; continue; }
      }
      const runs = l.cells.flatMap((c, k) => c.runs.map((r, n) => ({ ...r, text: (k && !n ? '\t' : '') + r.text.replace(/\s+/g, ' ') })));
      const prev = out[out.length - 1], pl = ls[i - 1];
      const level = l.size >= body * 1.6 ? 1 : l.size >= body * 1.2 ? 2 : (l.bold && l.text.length < 70 && l.size > body * 1.02 ? 3 : 0);
      const mark = BULLET.exec(l.text);
      const joins = prev && pl && prev.type !== 'table' && !mark && l.cells.length === 1 && Math.abs(l.size - pl.size) < 0.8 && l.base - pl.base < l.size * 1.75 && l.base > pl.base
        && (prev.type === 'h' ? level === prev.level : !level && pl.end > right - Math.max(40, width * 0.12) && l.x <= pl.x + 3);
      if (joins) {
        const tail = prev.runs[prev.runs.length - 1];
        if (/\p{L}-$/u.test(tail.text) && /^\p{Ll}/u.test(l.text)) tail.text = tail.text.slice(0, -1); else tail.text += ' ';
        prev.runs.push(...runs);
      } else if (level) out.push({ type: 'h', level, size: l.size, runs });
      else if (mark) { runs[0] = { ...runs[0], text: runs[0].text.replace(BULLET, '') }; out.push({ type: 'li', ordered: /\d/.test(mark[1]), size: l.size, runs }); }
      else out.push({ type: 'p', size: l.size, runs, indent: l.x });
      i++;
    }
    return out;
  }
  /* весь документ pdf.js → [{w, h, lines, blocks}] */
  async function structure(doc, progress) {
    const raw = [];
    for (let i = 0; i < doc.numPages; i++) { if (progress) progress(i + 1, doc.numPages); const p = await items(doc, i); raw.push({ w: p.w, h: p.h, items: p.items, lines: lines(p.items) }); }
    const body = bodySize(raw.flatMap(p => p.lines));
    raw.forEach(p => { p.body = body; p.blocks = blocks(p.lines, body, p.w); });
    return raw;
  }
  const plain = b => (b.type === 'table' ? b.rows.map(r => r.join('\t')).join('\n') : b.runs.map(r => r.text).join(''));
  const pageText = p => p.blocks.map(plain).join('\n');
  function markdown(list) {
    const esc = s => s.replace(/([\\`*_[\]#|<>])/g, '\\$1');
    const runs = b => b.runs.map(r => { const t = esc(r.text); if (b.type === 'h' || !t.trim()) return t; const m = r.bold ? (r.italic ? '***' : '**') : r.italic ? '*' : ''; return m ? t.replace(/^(\s*)(.*?)(\s*)$/s, `$1${m}$2${m}$3`) : t; }).join('').trim();
    return list.map(p => p.blocks.map((b, i) => {
      if (b.type === 'table') { const row = r => '| ' + r.map(c => esc(c) || ' ').join(' | ') + ' |'; return [row(b.rows[0]), '|' + b.rows[0].map(() => ' --- ').join('|') + '|', ...b.rows.slice(1).map(row)].join('\n') + '\n'; }
      if (b.type === 'h') return '#'.repeat(b.level) + ' ' + runs(b) + '\n';
      if (b.type === 'li') return (b.ordered ? '1. ' : '- ') + runs(b) + (p.blocks[i + 1] && p.blocks[i + 1].type === 'li' ? '' : '\n');
      return runs(b) + '\n';
    }).join('\n')).join('\n---\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ───── документы Office ───── */
  const xe = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = list => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes('://') ? type : REL + '/' + type}" Target="${target}"/>`).join('')}</Relationships>`;
  const types = over => `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>${over.map(([p, t]) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-${t}+xml"/>`).join('')}</Types>`;
  const EMU = 12700;
  /* [{w, h, blocks, images: [{data, ext, w, h}]}] → .docx */
  async function docx(list) {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' + REL + '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const media = [], body = [];
    const first = list[0] || { w: 595, h: 842 }, exact = list.every(p => p.exact), margin = exact ? 0 : 56;
    const run = (r, size) => r.text.split('\t').map((t, i) => (i ? '<w:r><w:tab/></w:r>' : '') + (t ? `<w:r><w:rPr>${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${size ? `<w:sz w:val="${Math.round(size * 2)}"/>` : ''}</w:rPr><w:t xml:space="preserve">${xe(t)}</w:t></w:r>` : '')).join('');
    const picture = img => {
      const n = media.push(img), maxW = (exact ? img.w : first.w - margin * 2), k = Math.min(1, maxW / img.w, (first.h - margin * 2 - (exact ? 2 : 0)) / img.h), cx = Math.round(img.w * k * EMU), cy = Math.round(img.h * k * EMU);
      return `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.${img.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    };
    list.forEach((p, n) => {
      if (n) body.push(exact ? '' : '<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      (p.blocks || []).forEach(b => {
        if (b.type === 'table') {
          const cols = b.rows[0].length, tw = Math.floor((first.w - margin * 2) * 20 / cols);
          body.push(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${tw}"/>`.repeat(cols)}</w:tblGrid>${b.rows.map(r => `<w:tr>${r.map(c => `<w:tc><w:tcPr><w:tcW w:w="${tw}" w:type="dxa"/></w:tcPr><w:p>${run({ text: c })}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`);
        } else {
          const pr = b.type === 'h' ? `<w:pStyle w:val="Heading${b.level}"/>` : b.type === 'li' ? '<w:ind w:left="360" w:hanging="240"/>' : '';
          const lead = b.type === 'li' ? run({ text: '•\t' }) : '';
          body.push(`<w:p><w:pPr>${pr}</w:pPr>${lead}${b.runs.map(r => run(r, b.size)).join('')}</w:p>`);
        }
      });
      (p.images || []).forEach(img => body.push(picture(img)));
    });
    const sect = `<w:sectPr><w:pgSz w:w="${Math.round(first.w * 20)}" w:h="${Math.round(first.h * 20)}"${first.w > first.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${margin * 20}" w:right="${margin * 20}" w:bottom="${margin * 20}" w:left="${margin * 20}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    const heading = (n, size) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
    return zip([
      { name: '[Content_Types].xml', data: types([['word/document.xml', 'officedocument.wordprocessingml.document.main'], ['word/styles.xml', 'officedocument.wordprocessingml.styles']]) },
      { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'word/document.xml']]) },
      { name: 'word/document.xml', data: `${XML}<w:document ${W}><w:body>${body.join('')}${sect}</w:body></w:document>` },
      { name: 'word/styles.xml', data: `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading(1, 36)}${heading(2, 28)}${heading(3, 24)}</w:styles>` },
      { name: 'word/_rels/document.xml.rels', data: rels([['styles', 'styles', 'styles.xml'], ...media.map((m, i) => ['img' + (i + 1), 'image', `media/image${i + 1}.${m.ext}`])]) },
      ...media.map((m, i) => ({ name: `word/media/image${i + 1}.${m.ext}`, data: m.data })),
    ]);
  }
  const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  /* текст ячейки → число, только когда это безопасно (без ведущих нулей и длинных номеров) */
  function cellNumber(v) {
    const s = String(v).replace(/[\s  ]/g, '');
    if (!/^-?(0|[1-9]\d*)([.,]\d+)?$/.test(s) && !/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) return null;
    if (/\d\s+\d/.test(String(v)) && !/^-?\d{1,3}([\s  ]\d{3})+([.,]\d+)?$/.test(String(v).trim())) return null;
    if (s.replace(/\D/g, '').length > 15) return null;
    const n = Number(/,\d{3}(,|\.|$)/.test(s) && (s.match(/,/g).length > 1 || s.includes('.')) ? s.replace(/,/g, '') : s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  /* [{name, rows}] → .xlsx */
  async function xlsx(sheets) {
    const used = new Set();
    const names = sheets.map((s, i) => { let n = String(s.name || 'Лист' + (i + 1)).replace(/[[\]:*?/\\]/g, ' ').slice(0, 28) || 'Sheet'; while (used.has(n.toLowerCase())) n += '_'; used.add(n.toLowerCase()); return n; });
    const sheet = rows => {
      const width = []; rows.forEach(r => r.forEach((v, i) => { width[i] = Math.min(60, Math.max(width[i] || 8, String(v).length + 2)); }));
      return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${width.length ? `<cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w || 8}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => { if (v === '' || v == null) return ''; const n = cellNumber(v), ref = colName(x) + (y + 1); return n === null ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xe(String(v).slice(0, 32000))}</t></is></c>` : `<c r="${ref}"><v>${n}</v></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
    };
    return zip([
      { name: '[Content_Types].xml', data: types([['xl/workbook.xml', 'officedocument.spreadsheetml.sheet.main'], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, 'officedocument.spreadsheetml.worksheet'])]) },
      { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'xl/workbook.xml']]) },
      { name: 'xl/workbook.xml', data: `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: rels(sheets.map((s, i) => ['rId' + (i + 1), 'worksheet', `worksheets/sheet${i + 1}.xml`])) },
      ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheet(s.rows) })),
    ]);
  }
  /* [{w, h, image?: {data, ext}, texts?: [{x, y, w, h, text, size, bold}]}] → .pptx */
  async function pptx(slides) {
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + REL + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const first = slides[0], SW = Math.round(first.w * EMU), SH = Math.round(first.h * EMU);
    const tree = inner => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${inner}</p:spTree></p:cSld>`;
    const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${Math.round(x * EMU)}" y="${Math.round(y * EMU)}"/><a:ext cx="${Math.max(1, Math.round(w * EMU))}" cy="${Math.max(1, Math.round(h * EMU))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`;
    const slide = s => {
      const k = Math.min(first.w / s.w, first.h / s.h), ox = (first.w - s.w * k) / 2, oy = (first.h - s.h * k) / 2;
      const pic = s.image ? `<p:pic><p:nvPicPr><p:cNvPr id="2" name="page"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="img"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(ox, oy, s.w * k, s.h * k)}</p:spPr></p:pic>` : '';
      const texts = (s.texts || []).map((t, i) => `<p:sp><p:nvSpPr><p:cNvPr id="${i + 3}" name="text${i + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(ox + t.x * k, oy + t.y * k, t.w * k, t.h * k)}</p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="ru-RU" sz="${Math.max(100, Math.min(400000, Math.round(t.size * k * 100)))}"${t.bold ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${/^[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '000000'}"/></a:solidFill></a:rPr><a:t>${xe(t.text)}</a:t></a:r></a:p></p:txBody></p:sp>`).join('');
      return `${XML}<p:sld ${NS}>${tree(pic + texts)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    };
    const color = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', font = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
    const theme = `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office">${[['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '1F497D'], ['lt2', 'EEECE1'], ['accent1', '4F81BD'], ['accent2', 'C0504D'], ['accent3', '9BBB59'], ['accent4', '8064A2'], ['accent5', '4BACC6'], ['accent6', 'F79646'], ['hlink', '0000FF'], ['folHlink', '800080']].map(c => color(...c)).join('')}</a:clrScheme><a:fontScheme name="Office"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${solid}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    const P = 'officedocument.presentationml.';
    return zip([
      { name: '[Content_Types].xml', data: types([['ppt/presentation.xml', P + 'presentation.main'], ['ppt/slideMasters/slideMaster1.xml', P + 'slideMaster'], ['ppt/slideLayouts/slideLayout1.xml', P + 'slideLayout'], ['ppt/theme/theme1.xml', 'officedocument.theme'], ...slides.map((s, i) => [`ppt/slides/slide${i + 1}.xml`, P + 'slide'])]) },
      { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]) },
      { name: 'ppt/presentation.xml', data: `${XML}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="master"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((s, i) => `<p:sldId id="${256 + i}" r:id="s${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="${SH}" cy="${SW}"/></p:presentation>` },
      { name: 'ppt/_rels/presentation.xml.rels', data: rels([['master', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme', 'theme/theme1.xml'], ...slides.map((s, i) => ['s' + (i + 1), 'slide', `slides/slide${i + 1}.xml`])]) },
      { name: 'ppt/theme/theme1.xml', data: theme },
      { name: 'ppt/slideMasters/slideMaster1.xml', data: `${XML}<p:sldMaster ${NS}>${tree('')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="layout"/></p:sldLayoutIdLst></p:sldMaster>` },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['layout', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', 'theme', '../theme/theme1.xml']]) },
      { name: 'ppt/slideLayouts/slideLayout1.xml', data: `${XML}<p:sldLayout ${NS} type="blank">${tree('')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['master', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
      ...slides.flatMap((s, i) => [
        { name: `ppt/slides/slide${i + 1}.xml`, data: slide(s) },
        { name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: rels([['layout', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(s.image ? [['img', 'image', `../media/image${i + 1}.${s.image.ext}`]] : [])]) },
        ...(s.image ? [{ name: `ppt/media/image${i + 1}.${s.image.ext}`, data: s.image.data }] : []),
      ]),
    ]);
  }

  /* ───── цветовой профиль sRGB и метаданные для PDF/A ───── */
  function srgbProfile() {
    const be = (n, size) => le(n >>> 0, size).reverse(), str = s => [...s].map(c => c.charCodeAt(0));
    const fixed = v => be(Math.round(v * 65536), 4), xyz = (x, y, z) => [...str('XYZ '), 0, 0, 0, 0, ...fixed(x), ...fixed(y), ...fixed(z)];
    const text = s => [...str('text'), 0, 0, 0, 0, ...str(s), 0];
    const desc = s => [...str('desc'), 0, 0, 0, 0, ...be(s.length + 1, 4), ...str(s), 0, ...new Array(4 + 4 + 2 + 1 + 67).fill(0)];
    /* кривая sRGB таблицей из 1024 точек */
    const curve = [...str('curv'), 0, 0, 0, 0, ...be(1024, 4)];
    for (let i = 0; i < 1024; i++) { const x = i / 1023; curve.push(...be(Math.round((x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * 65535), 2)); }
    const tags = [['desc', desc('sRGB IEC61966-2.1')], ['cprt', text('Public domain')], ['wtpt', xyz(0.9642, 1, 0.8249)], ['rXYZ', xyz(0.4361, 0.2225, 0.0139)], ['gXYZ', xyz(0.3851, 0.7169, 0.0971)], ['bXYZ', xyz(0.1431, 0.0606, 0.7141)], ['rTRC', curve], ['gTRC', curve], ['bTRC', curve]];
    const table = [...be(tags.length, 4)], data = [], seen = new Map(); let off = 128 + 4 + tags.length * 12;
    tags.forEach(([sig, bytes]) => {
      if (!seen.has(bytes)) { seen.set(bytes, off); const pad = (4 - bytes.length % 4) % 4; data.push(...bytes, ...new Array(pad).fill(0)); off += bytes.length + pad; }
      table.push(...str(sig), ...be(seen.get(bytes), 4), ...be(bytes.length, 4));
    });
    const head = [...be(off, 4), 0, 0, 0, 0, ...be(0x02100000, 4), ...str('mntrRGB XYZ '), ...be(2026, 2), ...be(1, 2), ...be(1, 2), 0, 0, 0, 0, 0, 0, ...str('acsp'), ...new Array(28).fill(0), ...fixed(0.9642), ...fixed(1), ...fixed(0.8249)];
    while (head.length < 128) head.push(0);
    return new Uint8Array([...head, ...table, ...data]);
  }
  const xmp = (title, date) => `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xe(title)}</rdf:li></rdf:Alt></dc:title><xmp:CreatorTool>TopPro</xmp:CreatorTool><xmp:CreateDate>${date}</xmp:CreateDate><xmp:ModifyDate>${date}</xmp:ModifyDate><pdf:Producer>TopPro</pdf:Producer></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

  /* ───── перспектива: четыре угла листа на фото → ровный прямоугольник ───── */
  function homography(from, to) {
    const A = [];
    from.forEach(([x, y], i) => { const [u, v] = to[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      if (Math.abs(A[c][c]) < 1e-10) throw fail('Углы листа расставлены неверно');
      for (let r = 0; r < 8; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j]; }
    }
    return [...A.map((r, i) => r[8] / r[i]), 1];
  }
  const apply = (h, x, y) => { const d = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };

  window.PDF = { URLS, script, lib, pdfjs, fetchBytes, zip, unzip, concat, crc32, pages, splitPlan, label, baseName, toPdf, viewSize, visible, anchor, load, save, openJs, withJs, qpdf, decrypt, protect, canvas, render, toBytes, items, lines, grid, blocks, bodySize, structure, plain, pageText, markdown, xe, docx, xlsx, pptx, cellNumber, colName, srgbProfile, xmp, homography, apply };
})();
