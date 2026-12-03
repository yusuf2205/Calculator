/* Смета: список позиций из калькуляторов, цена за кг, итоги, экспорт в Excel (.xlsx) и PDF (печать). Работает офлайн. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => A().tr(s);
  const fmt = (x, d) => A().fmt(x, d);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const KEY = 'estimate:v1';
  const UNITS = ['кг', 'т', 'шт', 'м', 'м²', 'компл.', 'усл.'];
  const VAT = 12;

  Object.assign(window.UZ || (window.UZ = {}), {
    'Смета': 'Smeta', 'Всё в смету': 'Hammasini smetaga', 'Масса × цена за кг, итог с НДС, экспорт в Excel и PDF': 'Massa × kg narxi, QQS bilan jami, Excel va PDF eksport', 'Моя смета': 'Mening smetam', 'Смета пуста': "Smeta bo'sh",
    'Добавляйте позиции кнопкой «В смету» в калькуляторах металлов и метизов — здесь появится список, цена и итог.': "Metall va mahkamlash buyumlari kalkulyatorlarida «Smetaga» tugmasi bilan pozitsiyalar qo'shing — bu yerda ro'yxat, narx va jami ko'rinadi.",
    'Цена за 1 кг, сум': "1 kg narxi, so'm", 'Стоимость': 'Qiymati', 'В смету': 'Smetaga', 'Добавлено в смету': "Smetaga qo'shildi", '＋ В смету': '＋ Smetaga',
    'Открыть смету': 'Smetani ochish', 'Название / объект': 'Nomi / obyekt', 'Заказчик': 'Buyurtmachi', 'Например: Ограждение двора': "Masalan: Hovli to'sig'i", 'Например: ООО «Строй»': 'Masalan: «Stroy» MChJ',
    'Наименование': 'Nomi', 'Кол-во': 'Miqdori', 'Ед.': 'Birl.', 'Цена, сум': "Narxi, so'm", 'Сумма, сум': "Summa, so'm", 'Параметры': 'Parametrlar',
    'Своя позиция': "O'z pozitsiyam", '＋ Своя позиция': "＋ O'z pozitsiyam", 'Новая позиция': 'Yangi pozitsiya', 'Доставка, работа, прочее': 'Yetkazib berish, ish, boshqa',
    'Общая масса': 'Umumiy massa', 'Итого': 'Jami', 'НДС': 'QQS', 'Всего с НДС': 'QQS bilan jami', 'Всего': 'Jami', 'Прибавить НДС 12%': "QQS 12% qo'shish", 'Прописью': "So'z bilan",
    'Скачать Excel': 'Excel yuklab olish', 'PDF / Печать': 'PDF / Chop etish', 'Поделиться': 'Ulashish', 'Очистить смету': 'Smetani tozalash', 'Очистить смету?': 'Smeta tozalansinmi?',
    'Удалить': "O'chirish", 'Дата': 'Sana', 'Составлено в приложении «Калькулятор»': "«Kalkulyator» ilovasida tuzilgan", 'Позиций': 'Pozitsiyalar', 'сум': "so'm",
    'Для PDF выберите «Сохранить как PDF» в окне печати': "PDF uchun chop etish oynasida «PDF sifatida saqlash» ni tanlang", 'Файл Excel сохранён': 'Excel fayli saqlandi', 'PDF клиенту': 'PDF mijozga', 'История документов': 'Hujjatlar tarixi', 'Позиция удалена': "Pozitsiya o'chirildi", 'Отменить': 'Bekor qilish',
    'за кг': 'kg uchun', 'за тонну': 'tonna uchun', 'Цена за 1 тонну, сум': "1 tonna narxi, so'm", 'Цена не указана': 'Narx kiritilmagan', 'позиций без цены': 'narxsiz pozitsiyalar',
  });

  /* ───── хранение ───── */
  const blank = () => ({ title: '', client: '', vat: false, items: [] });
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.items)) return Object.assign(blank(), d); } catch { /* пусто */ } return blank(); }
  let E = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(E)); } catch { /* ignore */ } badge(); };
  const priceGet = id => { try { return localStorage.getItem('estPrice:' + id) || ''; } catch { return ''; } };
  const priceSet = (id, v) => { try { localStorage.setItem('estPrice:' + id, v); } catch { /* ignore */ } };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = s => { const n = Number(String(s == null ? '' : s).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const lineSum = it => num(it.qty) * num(it.price);

  function totals() {
    let kg = 0, sub = 0, nop = 0;
    E.items.forEach(it => { const q = num(it.qty); if (it.unit === 'кг') kg += q; else if (it.unit === 'т') kg += q * 1000; sub += lineSum(it); if (!num(it.price)) nop++; });
    const vat = E.vat ? Math.round(sub * VAT) / 100 : 0;
    return { kg, sub, vat, total: sub + vat, nop };
  }

  /* ───── позиция из калькулятора ───── */
  function itemFrom(calc, vals) {
    const api = A(); if (!api || !calc || calc.custom) return null;
    let pv; try { pv = api.preview(calc, vals); } catch { return null; }
    if (!pv || !pv.ok) return null;
    let kg = null;
    const m = pv.items.find(i => i.n != null && i.u === 'кг' && (i.main || /^(Общая масса|Масса партии)$/.test(i.l)));
    if (m) kg = m.n; else { const t = pv.items.find(i => i.n != null && i.u === 'т' && i.main); if (t) kg = t.n * 1000; }
    if (!(kg > 0)) return null;
    const det = [];
    api.fieldsOf(calc, vals).forEach(f => {
      const raw = vals[f.id]; if (raw == null || String(raw).trim() === '') return;
      let txt = String(raw);
      if (f.type === 'select') { const opts = typeof f.options === 'function' ? f.options(vals) : f.options; const o = opts.find(x => String(x[0]) === String(raw)); txt = tr(o ? o[1] : raw); }
      det.push(tr(f.label).replace(/,.*$/, '') + ': ' + txt);
    });
    return { id: uid(), calc: calc.id, name: tr(calc.title), det: det.join('; '), qty: String(+kg.toFixed(3)), unit: 'кг', price: priceGet(calc.id) };
  }
  function add(it) { E.items.push(it); save(); }
  function toast(t) {
    const d = el('div', 'toast', esc(t)); document.body.append(d); setTimeout(() => d.classList.add('show'), 10);
    setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 1800);
  }
  function addFromCalc(calc, vals) { const it = itemFrom(calc, vals); if (!it) return false; add(it); if (A().hit) A().hit('estimate'); return true; }

  /* ───── панель «цена за кг» в калькуляторе ───── */
  function bar(container, calc, vals) {
    const it = itemFrom(calc, vals); if (!it) return;
    let ton = false; try { ton = localStorage.getItem('estBasis') === 't'; } catch { /* ignore */ }
    const kg = num(it.qty), perKg = () => num(priceGet(calc.id));
    const box = el('div', 'estbar');
    const row = el('label', 'field'), lab = el('span'); row.append(lab);
    const inp = el('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.placeholder = tr('Например') + ': 12 000'; row.append(inp);
    const basis = el('div', 'pcchips estbasis'); const bk = el('button', 'chip', esc(tr('за кг'))), bt = el('button', 'chip', esc(tr('за тонну'))); bk.type = bt.type = 'button'; basis.append(bk, bt);
    const cost = el('div', 'estcost'), btn = el('button', 'estadd', '＋ ' + esc(tr('В смету'))); btn.type = 'button';
    const open = el('a', 'estopen', esc(tr('Открыть смету')) + ' (' + E.items.length + ')'); open.href = '#/estimate';
    const paintBasis = () => { lab.textContent = tr(ton ? 'Цена за 1 тонну, сум' : 'Цена за 1 кг, сум'); bk.classList.toggle('on', !ton); bt.classList.toggle('on', ton); const p = perKg(); inp.value = p ? String(+(ton ? p * 1000 : p).toFixed(4)) : ''; if (inp.value) A().groupInput && inp.dispatchEvent(new Event('input')); };
    const upd = () => { const p = perKg(); cost.innerHTML = p > 0 ? `<span>${esc(tr('Стоимость'))}</span><b>${esc(fmt(Math.round(kg * p), 0))} <i>${esc(tr('сум'))}</i></b>` : ''; };
    A().groupInput(inp, c0 => { priceSet(calc.id, c0 === '' ? '' : String(+(num(c0) / (ton ? 1000 : 1)).toFixed(6))); upd(); });
    inp.onfocus = () => inp.select();
    bk.onclick = () => { ton = false; try { localStorage.setItem('estBasis', 'k'); } catch { /* ignore */ } paintBasis(); upd(); };
    bt.onclick = () => { ton = true; try { localStorage.setItem('estBasis', 't'); } catch { /* ignore */ } paintBasis(); upd(); };
    btn.onclick = () => {
      const p = perKg(), add1 = ton ? { ...it, id: uid(), qty: String(+(kg / 1000).toFixed(6)), unit: 'т', price: p ? String(+(p * 1000).toFixed(2)) : '' } : { ...it, id: uid(), price: p ? String(p) : '' };
      add(add1); toast(tr('Добавлено в смету')); open.textContent = tr('Открыть смету') + ' (' + E.items.length + ')';
    };
    paintBasis(); upd(); box.append(row, basis, cost, el('div', 'estact')); box.lastChild.append(btn, open);
    container.append(box);
  }

  /* ───── значок в шапке ───── */
  function badge() { const b = document.getElementById('estBtn'); if (!b) return; const n = E.items.length; b.dataset.n = n ? String(n) : ''; b.title = tr('Моя смета'); }

  /* ───── страница сметы ───── */
  function open(view) {
    document.title = tr('Смета') + ' — ' + tr('Калькулятор');
    view.innerHTML = '';
    const back = el('a', 'back', tr('← Все калькуляторы')); back.href = '#/';
    const head = el('div', 'head'); head.innerHTML = `<span class="ico big" style="--c:#0ea5e9">🧾</span><div><h1>${esc(tr('Смета'))}</h1><p class="sub">${esc(tr('Масса × цена за кг, итог с НДС, экспорт в Excel и PDF'))}</p></div>`;
    view.append(back, head);

    const info = el('div', 'panel estinfo');
    const mk = (label, key, ph) => { const l = el('label', 'field'); l.append(el('span', '', esc(tr(label)))); const i = el('input'); i.type = 'text'; i.placeholder = tr(ph); i.value = E[key] || ''; i.oninput = () => { E[key] = i.value; save(); }; l.append(i); return l; };
    info.append(mk('Название / объект', 'title', 'Например: Ограждение двора'), mk('Заказчик', 'client', 'Например: ООО «Строй»'));
    view.append(info);
    { const pick = window.Journal && window.Journal.picker(c => { E.client = c.n; save(); info.querySelectorAll('input')[1].value = c.n; }); if (pick) info.append(pick); }

    const list = el('div', 'estlist'); view.append(list);
    const sumBox = el('div', 'panel esttot'); view.append(sumBox);
    const actions = el('div', 'estexp'); view.append(actions);

    function refreshTotals() {
      const t = totals();
      sumBox.innerHTML = '';
      if (!E.items.length) { sumBox.hidden = true; return; } sumBox.hidden = false;
      const line = (l, v, cls) => el('div', 'tl ' + (cls || ''), `<span>${esc(tr(l))}</span><b>${v}</b>`);
      if (t.kg > 0) sumBox.append(line('Общая масса', `${esc(fmt(t.kg, 3))} ${esc(tr('кг'))} <small>(${esc(fmt(t.kg / 1000, 4))} ${esc(tr('т'))})</small>`));
      sumBox.append(line('Итого', `${esc(fmt(Math.round(t.sub), 0))} ${esc(tr('сум'))}`));
      const vl = el('label', 'tl chk'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!E.vat; cb.onchange = () => { E.vat = cb.checked; save(); refreshTotals(); };
      vl.append(cb, el('span', '', esc(tr('Прибавить НДС 12%')))); sumBox.append(vl);
      if (E.vat) sumBox.append(line('НДС', `${esc(fmt(t.vat, 0))} ${esc(tr('сум'))}`));
      sumBox.append(line(E.vat ? 'Всего с НДС' : 'Всего', `${esc(fmt(Math.round(t.total), 0))} ${esc(tr('сум'))}`, 'grand'));
      if (t.total > 0 && window.numToWords) { const w = window.numToWords(String(Math.round(t.total)), 'uzs'); const lang = A().lang(); if (w && w[lang === 'uz' ? 'uz' : 'ru']) sumBox.append(el('div', 'tw', `<span>${esc(tr('Прописью'))}:</span> ${esc(w[lang === 'uz' ? 'uz' : 'ru'])}`)); }
      if (t.nop) sumBox.append(el('div', 'tw warn', esc(tr('Цена не указана')) + ': ' + t.nop));
    }

    function drawList() {
      list.innerHTML = '';
      if (!E.items.length) {
        list.append(el('div', 'panel estempty', `<b>${esc(tr('Смета пуста'))}</b><p>${esc(tr('Добавляйте позиции кнопкой «В смету» в калькуляторах металлов и метизов — здесь появится список, цена и итог.'))}</p>`));
      }
      E.items.forEach((it, idx) => {
        const row = el('div', 'panel er');
        const head = el('div', 'erh');
        const nm = el('input', 'ername'); nm.type = 'text'; nm.value = it.name; nm.placeholder = tr('Наименование'); nm.oninput = () => { it.name = nm.value; save(); };
        const del = el('button', 'erdel', '✕'); del.type = 'button'; del.title = tr('Удалить');
        del.onclick = () => { E.items.splice(idx, 1); save(); if (window.ItemPhoto) window.ItemPhoto.gc(); drawList(); refreshTotals(); toast(tr('Позиция удалена')); };
        head.append(el('span', 'ern', String(idx + 1)), nm, del); row.append(head);
        if (it.det) row.append(el('div', 'erdet', esc(it.det)));
        if (window.ItemPhoto) row.append(window.ItemPhoto.button(() => it.ph, id => { if (id) it.ph = id; else delete it.ph; save(); }));
        const g = el('div', 'erg');
        const f = (label, node) => { const l = el('label', 'field'); l.append(el('span', '', esc(tr(label))), node); return l; };
        const q = el('input'); q.type = 'text'; q.inputMode = 'decimal'; q.value = it.qty; q.onfocus = () => q.select();
        const u = el('select'); UNITS.forEach(x => { const o = el('option', '', esc(tr(x))); o.value = x; u.append(o); }); u.value = UNITS.includes(it.unit) ? it.unit : 'шт';
        const p = el('input'); p.type = 'text'; p.inputMode = 'decimal'; p.placeholder = '0'; p.value = it.price; p.onfocus = () => p.select();
        const sm = el('div', 'ersum'); const paint = () => { sm.innerHTML = `<span>${esc(tr('Сумма, сум'))}</span><b>${esc(fmt(Math.round(lineSum(it)), 0))}</b>`; };
        A().groupInput(q, c0 => { it.qty = c0; save(); paint(); refreshTotals(); });
        u.onchange = () => { it.unit = u.value; save(); refreshTotals(); };
        A().groupInput(p, c0 => { it.price = c0; save(); if (it.calc) priceSet(it.calc, c0); paint(); refreshTotals(); });
        g.append(f('Кол-во', q), f('Ед.', u), f('Цена, сум', p), sm); row.append(g); paint();
        list.append(row);
      });
      const addb = el('button', 'estcustom', esc(tr('＋ Своя позиция'))); addb.type = 'button';
      addb.onclick = () => { E.items.push({ id: uid(), name: tr('Новая позиция'), det: '', qty: '1', unit: 'усл.', price: '' }); save(); drawList(); refreshTotals(); const ins = list.querySelectorAll('.ername'); const last = ins[ins.length - 1]; if (last) { last.focus(); last.select(); } };
      list.append(addb);
    }

    const bx = el('button', 'estbtn pr', '⬇ ' + esc(tr('Скачать Excel'))); bx.type = 'button'; bx.onclick = () => { if (!E.items.length) return; downloadXlsx(); };
    const bp = el('button', 'estbtn', '🖨 ' + esc(tr('PDF / Печать'))); bp.type = 'button'; bp.onclick = () => { if (!E.items.length) return; output('print'); };
    const bt = el('button', 'estbtn', '✈️ ' + esc(tr('PDF клиенту'))); bt.type = 'button'; bt.onclick = () => { if (!E.items.length) return; output('send'); };
    actions.append(bx, bp, bt);
    { const a = el('a', 'estbtn', '🗂️ ' + esc(tr('История документов'))); a.href = '#/documents'; actions.append(a); }
    { const bs = el('button', 'estbtn', '↗ ' + esc(tr('Поделиться'))); bs.type = 'button'; bs.onclick = () => shareLink(); actions.append(bs); }
    const bc = el('button', 'estbtn danger', esc(tr('Очистить смету'))); bc.type = 'button';
    bc.onclick = () => { if (!E.items.length || !confirm(tr('Очистить смету?'))) return; E.items = []; save(); if (window.ItemPhoto) window.ItemPhoto.gc(); drawList(); refreshTotals(); };
    actions.append(bc);
    drawList(); refreshTotals();
  }

  /* ───── печать / PDF ───── */
  function sheetModel(no) {
    const t = totals(), tw = window.numToWords && t.total > 0 ? window.numToWords(String(Math.round(t.total)), 'uzs') : null, lang = A().lang(), sum = v => fmt(Math.round(v), 0) + ' ' + tr('сум');
    const words = tw && tw[lang === 'uz' ? 'uz' : 'ru'];
    return {
      kind: 'est', no, file: 'smeta-' + no, title: tr('Смета') + (E.title ? ': ' + E.title : ''), head: 'req', stamp: false,
      meta: [['№', no], [tr('Дата'), dateStr()], ...(E.client ? [[tr('Заказчик'), E.client]] : [])],
      cols: [{ h: '№', w: 5 }, { h: tr('Наименование'), w: 46 }, { h: tr('Кол-во'), w: 12, r: 1 }, { h: tr('Ед.'), w: 8 }, { h: tr('Цена, сум'), w: 13, r: 1 }, { h: tr('Сумма, сум'), w: 16, r: 1 }],
      rows: E.items.map((it, i) => [String(i + 1), { t: it.name, b: 1, d: it.det || '', img: it.ph }, fmt(num(it.qty), 3), tr(it.unit), num(it.price) ? fmt(num(it.price), 2) : '—', fmt(Math.round(lineSum(it)), 0)]),
      totals: [...(t.kg > 0 ? [{ l: tr('Общая масса'), v: `${fmt(t.kg, 3)} ${tr('кг')} (${fmt(t.kg / 1000, 4)} ${tr('т')})` }] : []), { l: tr('Итого'), v: sum(t.sub) }, ...(E.vat ? [{ l: `${tr('НДС')} ${VAT}%`, v: sum(t.vat) }] : []), { l: tr(E.vat ? 'Всего с НДС' : 'Всего'), v: sum(t.total), big: 1 }],
      approx: words || '',
    };
  }
  /* how: 'print' или 'send' */
  function output(how) {
    const J = window.Journal, t = totals();
    const info = { client: E.client, total: Math.round(t.total), code: 'uzs', uzs: t.total, data: { items: E.items.map(it => ({ id: it.id, lb: '', nm: it.name, u: it.unit, q: num(it.qty), p: num(it.price), sum: lineSum(it) })), cur: 'uzs', rate: 1, vat: !!E.vat }, src: { t: 'est', state: JSON.parse(JSON.stringify(E)) } };
    const m = sheetModel(J.numberFor('est', info)); J.record(m, info);
    if (how === 'send') window.DocFile.send(m, J.findClient(E.client)); else window.DocFile.print(m);
  }
  function dateStr() { const d = new Date(); return d.toLocaleDateString('ru-RU'); }

  /* ───── настоящий .xlsx без библиотек (zip без сжатия) ───── */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    files.forEach(([name, text]) => {
      const nb = enc.encode(name), db = enc.encode(text), crc = crc32(db);
      const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)]);
      parts.push(lh, nb, db);
      cd.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += lh.length + nb.length + db.length;
    });
    const cdLen = cd.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdLen), ...u32(off), ...u16(0)]);
    return new Blob([...parts, ...cd, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const colL = i => String.fromCharCode(65 + i);
  const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const XLSX_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.000"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0E7FF"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`;
  function packXlsx(sheet, sheetStyles, sheetName) {
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([
      ['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xe(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', sheetStyles],
      ['xl/worksheets/sheet1.xml', sheet],
    ]);
  }
  function buildXlsx() {
    const t = totals(); let r = 0; const rows = [];
    // стили: 0 обычный, 1 жирный, 2 число #,##0, 3 число #,##0.000, 4 шапка таблицы, 5 жирное число, 6 заголовок 14pt, 7 перенос текста
    const S = (c, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    const N = (c, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
    const F = (c, f, v, s) => `<c r="${c}${r}"${s ? ` s="${s}"` : ''}><f>${f}</f><v>${v}</v></c>`;
    const push = cells => { rows.push(`<row r="${r}">${cells.join('')}</row>`); };
    r++; push([S('A', tr('Смета') + (E.title ? ': ' + E.title : ''), 6)]);
    if (E.client) { r++; push([S('A', tr('Заказчик') + ': ' + E.client, 1)]); }
    r++; push([S('A', tr('Дата') + ': ' + dateStr(), 0)]);
    r++; r++; const hdr = r;
    push(['№', tr('Наименование'), tr('Параметры'), tr('Кол-во'), tr('Ед.'), tr('Цена, сум'), tr('Сумма, сум')].map((h, i) => S(colL(i), h, 4)));
    const first = r + 1;
    E.items.forEach((it, i) => {
      r++; const q = num(it.qty), p = num(it.price);
      push([N('A', i + 1, 0), S('B', it.name, 7), S('C', it.det || '', 7), N('D', q, 3), S('E', tr(it.unit), 0), N('F', p, 2), F('G', `D${r}*F${r}`, q * p, 2)]);
    });
    const last = r; r++;
    if (t.kg > 0) { r++; push([S('B', tr('Общая масса') + ', ' + tr('кг'), 1), N('D', +t.kg.toFixed(3), 3)]); }
    r++; const subRow = r; push([S('B', tr('Итого'), 1), F('G', `SUM(G${first}:G${last})`, t.sub, 5)]);
    let totalRow = subRow;
    if (E.vat) { r++; push([S('B', tr('НДС') + ' ' + VAT + '%', 0), F('G', `ROUND(G${subRow}*${VAT}/100,2)`, t.vat, 2)]); r++; totalRow = r; push([S('B', tr('Всего с НДС'), 1), F('G', `G${subRow}+G${r - 1}`, t.total, 5)]); }
    const tw = window.numToWords && t.total > 0 ? window.numToWords(String(Math.round(t.total)), 'uzs') : null;
    if (tw) { r++; r++; push([S('B', tw[A().lang() === 'uz' ? 'uz' : 'ru'], 0)]); }
    r += 2; push([S('B', tr('Составлено в приложении «Калькулятор»'), 0)]);
    void hdr; void totalRow;
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="5" customWidth="1"/><col min="2" max="2" width="38" customWidth="1"/><col min="3" max="3" width="46" customWidth="1"/><col min="4" max="4" width="13" customWidth="1"/><col min="5" max="5" width="8" customWidth="1"/><col min="6" max="6" width="14" customWidth="1"/><col min="7" max="7" width="18" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
    return packXlsx(sheet, XLSX_STYLES, tr('Смета'));
  }
  const fileName = () => 'smeta-' + new Date().toISOString().slice(0, 10) + '.xlsx';
  function downloadXlsx() {
    const blob = buildXlsx(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName(); document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast(tr('Файл Excel сохранён')); if (A().hit) A().hit('xlsx');
  }
  async function shareXlsx() {
    if (!E.items.length) return;
    const file = new File([buildXlsx()], fileName(), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    try { if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: tr('Смета') }); else downloadXlsx(); } catch { /* отмена */ }
  }

  function sharePayload() {
    const t = totals(), lang = A().lang(), w = t.total > 0 && window.numToWords ? window.numToWords(String(Math.round(t.total)), 'uzs') : null, L = {};
    const map = { est: 'Смета', grand: 'Всего', grandVat: 'Всего с НДС', subtotal: 'Итого', vat: 'НДС', sum_cur: 'сум', mass: 'Общая масса', kg: 'кг', words: 'Прописью', client: 'Заказчик', positions: 'Позиции', print: 'PDF / Печать', made: 'Составлено в приложении «Калькулятор»' };
    Object.keys(map).forEach(k => { if (lang === 'ru' || tr(map[k]) !== map[k]) L[k] = tr(map[k]); });
    return {
      lang, title: E.title, client: E.client, date: dateStr(), cur: tr('сум'), dec: 0, vat: !!E.vat, sub: Math.round(t.sub), vatSum: t.vat, total: Math.round(t.total), kg: t.kg,
      words: w && w[lang === 'uz' ? 'uz' : 'ru'] || '',
      items: E.items.map(it => ({ nm: it.name, sp: it.det, q: num(it.qty), u: tr(it.unit), p: num(it.price), sum: Math.round(lineSum(it)) })), L,
    };
  }
  function shareLink() { if (!E.items.length) return; window.Share.open(sharePayload(), (E.title ? E.title + ' — ' : '') + tr('Смета'), 'est'); }

  window.Estimate = { reload: () => { E = load(); badge(); }, _x: { xe, zip: (sheet, name) => packXlsx(sheet, XLSX_STYLES, name) }, open, bar, itemFrom, add, addFromCalc, badge, count: () => E.items.length, _buildXlsx: buildXlsx, _state: () => E, _totals: totals };
  document.addEventListener('DOMContentLoaded', () => { const b = document.getElementById('estBtn'); if (b) b.onclick = () => { location.hash = '#/estimate'; }; badge(); });
})();
