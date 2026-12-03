/* Печатные документы: одно описание документа → страница для печати или готовый PDF-файл (рисуется на canvas, без библиотек).
   Здесь же QR-коды внизу листа, печать и подпись картинкой, отправка PDF клиенту.
   model: { kind, no, file, title, head: 'full'|'req'|'short', meta: [[название, значение]], parties: [[название, текст]],
     cols: [{ h, w, r }], rows: [[ 'текст' | { t, b, d } ]], totals: [{ l, v, big }], approx, notes: [[название, текст]],
     signs: [[{ l, name, sign, mp }]], stamp } — все тексты уже переведены на язык документа.
   Для письменных документов вместо таблицы: body: [{ t, align, b, big, indent }]; head: 'none' — без шапки продавца, noqr — без QR.
   В ячейке таблицы img — id маленького фото товара (window.ItemPhoto). */
(function () {
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const SITE = 'https://toppro.uz', IKEY = 'seller:img';
  const seller = () => (window.Profile ? window.Profile.read() : {});
  const images = () => { try { const d = JSON.parse(localStorage.getItem(IKEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const saveImage = (key, value) => { const d = images(); if (value) d[key] = value; else delete d[key]; try { localStorage.setItem(IKEY, JSON.stringify(d)); return true; } catch { return false; } };
  const toast = t => { const d = el('div', 'toast', esc(t)); document.body.append(d); setTimeout(() => d.classList.add('show'), 10); setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 2600); };

  /* имя пользователя Telegram из полей профиля или карточки клиента */
  function tgName(s) {
    for (const v of [s && s.tg, s && s.ph]) {
      const x = String(v || '').trim(), m = /(?:t\.me\/|@)([A-Za-z][A-Za-z0-9_]{3,31})(?![A-Za-z0-9_.])/.exec(x) || (v === (s && s.tg) && /^([A-Za-z][A-Za-z0-9_]{3,31})$/.exec(x));
      if (m) return m[1];
    }
    return '';
  }
  /* QR-коды внизу листа: Telegram продавца (или его сайт) и сайт приложения */
  function qrTargets(s) {
    if (s.def && s.def.noqr) return [];
    const out = [], tg = tgName(s), web = String(s.web || '').trim();
    if (tg) out.push({ url: 'https://t.me/' + tg, cap: '@' + tg });
    else if (/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/[\x21-\x7e]*)?$/i.test(web) && web.length < 90) out.push({ url: /^https?:/i.test(web) ? web : 'https://' + web, cap: web.replace(/^https?:\/\//i, '').slice(0, 24) });
    out.push({ url: SITE, cap: 'toppro.uz' });
    return out;
  }
  const qrSvg = url => { try { return window.QR.svg(url, { size: 76, margin: 1 }); } catch { return ''; } };
  const made = () => tr('Составлено в приложении «Калькулятор»');
  function footerHtml(text, noqr) {
    const q = (noqr ? [] : qrTargets(seller())).map(t => `<a href="${esc(t.url)}">${qrSvg(t.url)}<small>${esc(t.cap)}</small></a>`).join('');
    return `<div class="ft dfoot"><span>${esc(text || made())} · <a href="${SITE}">toppro.uz</a></span>${q ? `<span class="qrs">${q}</span>` : ''}</div>`;
  }

  /* ───── страница для печати ───── */
  const photo = c => (c && typeof c === 'object' && c.img && window.ItemPhoto ? window.ItemPhoto.read(c.img) : '');
  const cell = c => (c && typeof c === 'object' ? `${photo(c) ? `<img class="dimg" src="${esc(photo(c))}" alt="">` : ''}${c.b ? `<b>${esc(c.t)}</b>` : esc(c.t)}${c.d ? `<div class="d">${esc(c.d)}</div>` : ''}` : esc(c));
  const bodyHtml = b => (b || []).map(p => `<p class="dbody${p.align ? ' ' + p.align : ''}${p.big ? ' big' : ''}${p.indent ? ' ind' : ''}">${p.b ? `<b>${esc(p.t)}</b>` : esc(p.t)}</p>`).join('');
  function html(m) {
    const s = seller(), im = m.stamp ? images() : {};
    const head = m.head === 'none' ? '' : m.head === 'short' ? (s.n || s.logo ? `<div class="kph">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : '<span></span>'}<div><b>${esc(s.n)}</b>${s.ph ? `<div>${esc(s.ph)}</div>` : ''}</div></div>` : '') : window.Profile ? window.Profile.header(s, m.head === 'req') : '';
    const sign = x => (x.mp ? `<span class="dmp">${esc(x.l)}${im.stamp ? `<img class="dstamp" src="${esc(im.stamp)}" alt="">` : ''}</span>` : `<span class="dsg">${esc(x.l)} <i>______________${x.sign && im.sign ? `<img class="dsign" src="${esc(im.sign)}" alt="">` : ''}</i>${x.name ? ' ' + esc(x.name) : ''}</span>`);
    return `${head}${m.body ? '' : `<h1>${esc(m.title)}</h1>`}
      <div class="meta">${(m.meta || []).map(([l, v]) => `<span>${esc(l)}: <b>${esc(v)}</b></span>`).join('')}</div>
      ${(m.parties || []).map(([l, v]) => `<p><b>${esc(l)}:</b> ${esc(v)}</p>`).join('')}
      ${bodyHtml(m.body)}
      ${m.cols ? `<table><thead><tr>${m.cols.map(c => `<th>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${m.rows.map(r => `<tr>${r.map((c, i) => `<td${m.cols[i].r ? ' class="r"' : ''}>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}
      ${(m.totals || []).length || m.approx ? `<div class="tot">${(m.totals || []).map(t => `<div${t.big ? ' class="g"' : ''}>${esc(t.l)}${t.v ? `: <b>${esc(t.v)}</b>` : ''}</div>`).join('')}${m.approx ? `<div class="w">${esc(m.approx)}</div>` : ''}</div>` : ''}
      <div class="kpterms">${(m.notes || []).map(([l, v]) => `<p><b>${esc(l)}:</b> ${esc(v)}</p>`).join('')}</div>
      ${(m.signs || []).map(r => `<div class="kpsign${im.stamp && r.some(x => x.mp) ? ' stamped' : ''}">${r.map(sign).join('')}</div>`).join('')}
      ${footerHtml(undefined, m.noqr)}`;
  }
  function print(m) {
    const old = document.getElementById('printSheet'); if (old) old.remove();
    const sh = el('div'); sh.id = 'printSheet'; sh.innerHTML = html(m); document.body.append(sh);
    const prev = document.title; document.title = m.file || 'document';
    document.body.classList.add('print-est');
    const done = () => { document.body.classList.remove('print-est'); document.title = prev; sh.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    toast(tr('Для PDF выберите «Сохранить как PDF» в окне печати'));
    const ready = [...sh.querySelectorAll('img')].map(i => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()));
    Promise.all(ready).then(() => setTimeout(() => window.print(), 350));
  }

  /* ───── PDF-файл ───── */
  /* pages: [{ jpeg: Uint8Array, w, h, links: [{ x, y, w, h, url }] }] — координаты в пикселях картинки страницы */
  function pdfBytes(pages) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, body, stream) => { offs[n] = len; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
    const PW = 595.28, PH = 841.89, f = n => +n.toFixed(2);
    let next = 3; const ids = pages.map(p => { const id = { page: next++, content: next++, image: next++ }; id.links = p.links.map(() => next++); return id; });
    put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${ids.map(i => i.page + ' 0 R').join(' ')}] >>`);
    pages.forEach((p, n) => {
      const id = ids[n], k = PW / p.w, draw = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(id.page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${id.image} 0 R >> >> /Contents ${id.content} 0 R${id.links.length ? ` /Annots [${id.links.map(x => x + ' 0 R').join(' ')}]` : ''} >>`);
      obj(id.content, `<< /Length ${draw.length} >>`, draw);
      obj(id.image, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
      p.links.forEach((l, i) => obj(id.links[i], `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${f(l.x * k)} ${f(PH - (l.y + l.h) * k)} ${f((l.x + l.w) * k)} ${f(PH - l.y * k)}] /A << /S /URI /URI (${encodeURI(l.url).replace(/[()\\]/g, '\\$&')}) >> >>`));
    });
    const xref = len;
    put(`xref\n0 ${next}\n0000000000 65535 f \n`);
    for (let n = 1; n < next; n++) put(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
    put(`trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const out = new Uint8Array(len); let at = 0; parts.forEach(b => { out.set(b, at); at += b.length; });
    return out;
  }

  const loadImg = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const W = 1240, H = 1754, M = 76, CW = W - 2 * M;
  const font = (size, bold, italic) => `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px Arial, "Segoe UI", sans-serif`;
  function wrap(g, text, width) {
    const out = [];
    String(text == null ? '' : text).split('\n').forEach(par => {
      let line = '';
      par.split(/ +/).forEach(word => {
        const probe = line ? line + ' ' + word : word;
        if (g.measureText(probe).width <= width) { line = probe; return; }
        if (line) out.push(line);
        line = '';
        for (const ch of word) { if (line && g.measureText(line + ch).width > width) { out.push(line); line = ''; } line += ch; }
      });
      out.push(line);
    });
    return out;
  }

  async function pdf(m) {
    const s = seller(), im = m.stamp ? images() : {};
    const [logo, stamp, sign] = await Promise.all([loadImg(m.head === 'none' ? '' : s.logo), loadImg(im.stamp), loadImg(im.sign)]);
    const pics = new Map();
    for (const r of m.rows || []) for (const c of r) if (photo(c) && !pics.has(c.img)) pics.set(c.img, await loadImg(photo(c)));
    const pages = []; let cv, g, links, y;
    const newPage = () => { cv = document.createElement('canvas'); cv.width = W; cv.height = H; g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'top'; links = []; pages.push({ cv, links }); y = M; };
    const room = h => { if (y + h > H - M) { newPage(); return true; } return false; };
    const text = (t, x, ty, o = {}) => { g.font = font(o.size || 22, o.bold, o.italic); g.fillStyle = o.color || '#000'; g.textAlign = o.align || 'left'; g.fillText(t, x, ty); g.textAlign = 'left'; };
    const para = (t, o = {}) => { const size = o.size || 22, lh = Math.round(size * 1.35); g.font = font(size, o.bold, o.italic); wrap(g, t, o.width || CW).forEach(line => { room(lh); text(line, o.x == null ? M : o.x, y, o); y += lh; }); };
    const rule = (ty, color, w) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(M, ty); g.lineTo(W - M, ty); g.stroke(); };
    newPage();

    /* шапка продавца */
    if (m.head !== 'none' && (s.n || logo)) {
      const top = y; let left = 0, ry = y;
      if (logo) { const k = Math.min(360 / logo.width, 130 / logo.height, 2); g.drawImage(logo, M, y, logo.width * k, logo.height * k); left = logo.height * k; }
      const lines = [[s.n, 30, true]];
      if (m.head === 'short') lines.push([s.ph, 20]);
      else { [s.ph, s.tg, s.mail, s.web, s.addr].forEach(x => lines.push([x, 20])); if (m.head === 'req' && s.inn) lines.push([tr('ИНН') + ' ' + s.inn, 20]); }
      lines.forEach(([t, size, bold]) => { if (!String(t || '').trim()) return; g.font = font(size, bold); wrap(g, String(t).trim(), 600).forEach(line => { text(line, W - M, ry, { size, bold, align: 'right' }); ry += Math.round(size * 1.35); }); });
      y = Math.max(top + left, ry) + 14; rule(y, '#4f46e5', 4); y += 26;
    }
    if (!m.body) { para(m.title, { size: 36, bold: true }); y += 6; }
    if ((m.meta || []).length) para(m.meta.map(([l, v]) => l + ': ' + v).join('      '), { size: 21 });
    y += 10;
    (m.parties || []).forEach(([l, v]) => { para(l + ': ' + v, { size: 21 }); y += 4; });
    y += 12;

    /* письменный документ: абзацы */
    (m.body || []).forEach(p => {
      const size = p.big ? 34 : 24, lh = Math.round(size * 1.5), right = p.align === 'right', center = p.align === 'center';
      g.font = font(size, p.b); const width = right ? 560 : CW, indent = p.indent ? 60 : 0;
      const first = wrap(g, p.t, width - indent), out = [];
      if (indent && first.length) { const rest = String(p.t).slice(first[0].length).trim(); out.push(first[0], ...(rest ? wrap(g, rest, width) : [])); } else out.push(...first);
      if (p.big) y += 26;
      out.forEach((line, i) => { room(lh); text(line, right ? W - M - width : center ? W / 2 : M + (i ? 0 : indent), y, { size, bold: p.b, align: center ? 'center' : 'left' }); y += lh; });
      y += p.big ? 22 : 10;
    });

    /* таблица */
    const cols = m.cols || [], total = cols.reduce((a, c) => a + c.w, 0), widths = cols.map(c => c.w / total * CW);
    const cellLines = (c, i, headRow) => {
      const o = c && typeof c === 'object' ? c : { t: c }, w = widths[i] - 18, lines = [];
      g.font = font(20, headRow || o.b); wrap(g, o.t, w).forEach(t => lines.push({ t, size: 20, bold: headRow || o.b }));
      if (o.d) { g.font = font(17); wrap(g, o.d, w).forEach(t => lines.push({ t, size: 17, color: '#444' })); }
      const pic = o.img && pics.get(o.img);
      if (pic) { const k = Math.min(w / pic.width, 150 / pic.height, 1); lines.unshift({ pic, w: pic.width * k, h: Math.round(pic.height * k) + 8, size: 0 }); }
      return lines;
    };
    const rowHeight = cells => Math.max(...cells.map(l => l.reduce((a, x) => a + (x.pic ? x.h : Math.round(x.size * 1.3)), 0))) + 16;
    const drawRow = (cells, headRow) => {
      const h = rowHeight(cells); let x = M;
      cells.forEach((lines, i) => {
        if (headRow) { g.fillStyle = '#e8ebf7'; g.fillRect(x, y, widths[i], h); }
        g.strokeStyle = '#888'; g.lineWidth = 1.5; g.strokeRect(x, y, widths[i], h);
        let ty = y + 9; const right = !headRow && cols[i].r;
        lines.forEach(l => { if (l.pic) { g.drawImage(l.pic, x + 9, ty, l.w, l.h - 8); ty += l.h; return; } text(l.t, right ? x + widths[i] - 9 : x + 9, ty, { size: l.size, bold: l.bold, color: l.color, align: right ? 'right' : 'left' }); ty += Math.round(l.size * 1.3); });
        x += widths[i];
      });
      y += h;
    };
    const headCells = () => cols.map((c, i) => cellLines(c.h, i, true));
    if (cols.length) {
      room(rowHeight(headCells()) + 60); drawRow(headCells(), true);
      m.rows.forEach(r => { const cells = r.map((c, i) => cellLines(c, i)); if (room(rowHeight(cells))) drawRow(headCells(), true); drawRow(cells); });
      y += 20;
    }

    /* итоги, условия, подписи */
    (m.totals || []).forEach(t => { const size = t.big ? 28 : 22; room(size * 2); if (t.big) { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(W - M - 620, y); g.lineTo(W - M, y); g.stroke(); y += 10; } const line = t.v ? t.l + ': ' + t.v : t.l; text(line, W - M, y, { size, bold: !!t.big, align: 'right' }); y += Math.round(size * 1.4); });
    if (m.approx) { g.font = font(20, false, true); wrap(g, m.approx, 760).forEach(line => { room(28); text(line, W - M, y, { size: 20, italic: true, color: '#333', align: 'right' }); y += 28; }); }
    y += 14;
    (m.notes || []).forEach(([l, v]) => { para(l + ': ' + v, { size: 21 }); y += 4; });
    (m.signs || []).forEach((row, n) => {
      const lift = !n && stamp && row.some(i => i.mp) ? 60 : 0; room((n ? 110 : 150) + lift); y += (n ? 40 : 64) + lift; let x = M;
      row.forEach(it => {
        g.font = font(21);
        if (it.mp) { if (x + 90 > W - M) { x = M; y += 110; } text(it.l, x + 20, y, { size: 21 }); if (stamp) { const k = Math.min(210 / stamp.width, 210 / stamp.height); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(stamp, Math.min(W - M - stamp.width * k, x - 60), y - stamp.height * k / 2, stamp.width * k, stamp.height * k); g.restore(); } x += 120; return; }
        const label = it.l + ' ', lw = g.measureText(label).width, uw = 190, nw = it.name ? g.measureText(' ' + it.name).width : 0;
        if (x > M && x + lw + uw + nw > W - M) { x = M; y += 90; room(40); }
        text(label, x, y, { size: 21 });
        g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + lw, y + 22); g.lineTo(x + lw + uw, y + 22); g.stroke();
        if (it.sign && sign) { const k = Math.min(180 / sign.width, 74 / sign.height); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(sign, x + lw + (uw - sign.width * k) / 2, y + 30 - sign.height * k, sign.width * k, sign.height * k); g.restore(); }
        if (it.name) text(' ' + it.name, x + lw + uw, y, { size: 21 });
        x += lw + uw + nw + 56;
      });
      y += 30;
    });

    /* подвал: ссылка на сайт и QR-коды */
    const targets = m.noqr ? [] : qrTargets(s), fh = targets.length ? 170 : 40;
    if (y + 40 + fh > H - M) newPage();
    const base = H - M - fh;
    g.font = font(18); const t1 = made() + ' · ', w1 = g.measureText(t1).width;
    const fy = base + fh - 26;
    text(t1, M, fy, { size: 18, color: '#666' });
    g.font = font(18, true); const w2 = g.measureText('toppro.uz').width;
    text('toppro.uz', M + w1, fy, { size: 18, bold: true, color: '#4338ca' });
    g.fillStyle = '#4338ca'; g.fillRect(M + w1, fy + 21, w2, 2);
    links.push({ x: M + w1, y: fy - 4, w: w2, h: 30, url: SITE });
    let qx = W - M;
    targets.slice().reverse().forEach(t => {
      let q; try { q = window.QR.matrix(t.url); } catch { return; }
      const cell = Math.max(2, Math.floor(132 / q.length)), size = cell * q.length;
      qx -= size;
      g.fillStyle = '#000'; q.forEach((r, i) => r.forEach((on, j) => { if (on) g.fillRect(qx + j * cell, base + i * cell, cell, cell); }));
      text(t.cap, qx + size / 2, base + size + 8, { size: 17, color: '#444', align: 'center' });
      links.push({ x: qx, y: base, w: size, h: size + 30, url: t.url });
      qx -= 46;
    });
    if (pages.length > 1) pages.forEach((p, i) => { g = p.cv.getContext('2d'); g.textBaseline = 'top'; text(`${i + 1} / ${pages.length}`, W / 2, H - 46, { size: 17, color: '#666', align: 'center' }); });

    const bytes = pdfBytes(pages.map(p => { const bin = atob(p.cv.toDataURL('image/jpeg', .9).split(',')[1]), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return { jpeg: a, w: W, h: H, links: p.links }; }));
    return new Blob([bytes], { type: 'application/pdf' });
  }

  /* ───── отправка клиенту ───── */
  const safeName = s => String(s || 'document').replace(/[^\wа-яё.-]+/gi, '-').slice(0, 60) + '.pdf';
  /* client — карточка из базы клиентов (необязательно), onSent вызывается после любого способа отправки */
  function send(m, client, onSent) { deliver(() => pdf(m), safeName(m.file), m.title, client, onSent); }
  /* готовый PDF (например, собранный из фотографий) */
  function sendBlob(blob, name, title) { deliver(() => Promise.resolve(blob), safeName(String(name).replace(/\.pdf$/i, '')), title); }
  function deliver(make, name, title, client, onSent) {
    const ov = el('div', 'pcov'), box = el('div', 'pcpick shbox'); ov.append(box);
    const close = () => { ov.remove(); document.body.classList.remove('pcmodal'); };
    const head = el('div', 'pcph', `<b>✈️ ${esc(tr('Отправить PDF клиенту'))}</b>`); const x = el('button', 'iconbtn', '✕'); x.type = 'button'; x.onclick = close; head.append(x);
    const body = el('div', 'shbody', `<div class="shload"><span class="shspin"></span>${esc(tr('Готовим PDF…'))}</div>`); box.append(head, body);
    ov.onclick = e => { if (e.target === ov) close(); };
    document.body.append(ov); document.body.classList.add('pcmodal');
    const sent = () => { if (onSent) onSent(); };
    make().then(blob => {
      const file = new File([blob], name, { type: 'application/pdf' }), user = window.Sync && window.Sync.user && window.Sync.user();
      const btn = (label, cls) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; return b; };
      body.innerHTML = `<p class="shcap"><b>📄 ${esc(name)}</b> · ${Math.max(1, Math.round(blob.size / 1024))} KB</p>`;
      const btns = el('div', 'dsend'); body.append(btns);
      const msg = el('p', 'shnote'); body.append(msg);
      let can = false; try { can = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch { can = false; }
      if (can) { const b = btn('↗ ' + esc(tr('Отправить файл (Telegram и другие)')), 'pr'); b.onclick = () => navigator.share({ files: [file], title }).then(sent).catch(() => {}); btns.append(b); }
      if (user) {
        const b = btn('🤖 ' + esc(tr('Прислать мне в Telegram')), can ? '' : 'pr');
        b.onclick = async () => {
          b.disabled = true; msg.textContent = tr('Отправляем…');
          try {
            const r = await fetch('/api/senddoc?name=' + encodeURIComponent(name) + '&title=' + encodeURIComponent(title), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/pdf', 'x-requested-with': 'app' }, body: blob });
            if (!r.ok) throw new Error(r.status);
            msg.textContent = '✅ ' + tr('Файл пришёл вам от бота. Перешлите его клиенту.'); sent();
          } catch (e) { msg.textContent = tr(e.message === '429' ? 'Слишком много отправок за час. Попробуйте позже.' : 'Не удалось отправить. Скачайте PDF и отправьте вручную.'); b.disabled = false; }
        };
        btns.append(b);
      }
      const dl = btn('⬇ ' + esc(tr('Скачать PDF')), can || user ? '' : 'pr');
      dl.onclick = () => { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); sent(); };
      btns.append(dl);
      const tg = client && tgName(client);
      if (tg) { const a = el('a', 'pcbtn', '💬 ' + esc(tr('Открыть чат клиента')) + ' @' + esc(tg)); a.href = 'https://t.me/' + tg; a.target = '_blank'; a.rel = 'noopener'; btns.append(a); }
      if (!user) body.append(el('p', 'shnote', esc(tr('Если войти через Telegram, бот сможет присылать PDF вам в чат — останется переслать клиенту.'))));
    }).catch(() => { body.innerHTML = `<div class="pcmsg err"><span>✖</span><span>${esc(tr('Не удалось создать PDF.'))}</span></div>`; });
  }

  window.DocFile = { print, pdf, pdfBytes, send, sendBlob, html, footerHtml, qrTargets, tgName, images, saveImage };

  Object.assign(window.UZ || (window.UZ = {}), {
    'Отправить PDF клиенту': 'PDF ni mijozga yuborish', 'Готовим PDF…': 'PDF tayyorlanmoqda…', 'Отправить файл (Telegram и другие)': 'Faylni yuborish (Telegram va boshqalar)', 'Прислать мне в Telegram': 'Menga Telegramga yuborish', 'Отправляем…': 'Yuborilmoqda…',
    'Файл пришёл вам от бота. Перешлите его клиенту.': 'Fayl botdan sizga keldi. Uni mijozga uzating.', 'Слишком много отправок за час. Попробуйте позже.': 'Bir soatda juda ko‘p yuborish. Keyinroq urinib ko‘ring.', 'Не удалось отправить. Скачайте PDF и отправьте вручную.': 'Yuborib bo‘lmadi. PDF ni yuklab olib, qo‘lda yuboring.',
    'Скачать PDF': 'PDF yuklab olish', 'Открыть чат клиента': 'Mijoz chatini ochish', 'Если войти через Telegram, бот сможет присылать PDF вам в чат — останется переслать клиенту.': 'Telegram orqali kirsangiz, bot PDF ni chatingizga yuboradi — mijozga uzatish qoladi.', 'Не удалось создать PDF.': 'PDF yaratib bo‘lmadi.',
  });
})();
