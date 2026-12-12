/* База клиентов, история документов с номерами и оплатами, отчёт по продажам.
   Каждая запись лежит под своим ключом (cl:<id>, jr:<id>), поэтому записи с разных устройств не затирают друг друга. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => (A() ? A().tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const btn = (label, fn, cls) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.onclick = () => fn(b); return b; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = s => { const n = Number(String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const money = v => A().fmt(Math.round(v), 0) + ' ' + tr('сум');
  const day = ts => new Date(ts).toLocaleDateString('ru-RU');

  function all(prefix) {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k || !k.startsWith(prefix)) continue;
      try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.id) out.push(d); } catch { /* повреждённая запись */ }
    }
    return out;
  }
  const put = (prefix, d) => { try { localStorage.setItem(prefix + d.id, JSON.stringify(d)); return true; } catch { return false; } };
  const drop = (prefix, id) => { try { localStorage.removeItem(prefix + id); } catch { /* нет */ } };

  /* ───── клиенты ───── */
  const FIELDS = [['n', 'Название или имя', 120], ['ph', 'Телефон', 40], ['tg', 'Telegram', 60], ['inn', 'ИНН', 20], ['addr', 'Адрес', 120], ['acc', 'Расчётный счёт', 30], ['bank', 'Банк', 80], ['mfo', 'МФО', 10], ['note', 'Заметка', 200]];
  const norm = s => String(s || '').trim().toLowerCase().replace(/[«»"'“”]/g, '').replace(/\s+/g, ' ');
  const clients = () => all('cl:').sort((a, b) => String(a.n).localeCompare(String(b.n), 'ru'));
  const findClient = name => (norm(name) ? clients().find(c => norm(c.n) === norm(name)) || null : null);
  function saveClient(c) { const d = Object.assign({ id: uid() }, c); FIELDS.forEach(([k, , max]) => { d[k] = String(d[k] || '').trim().slice(0, max); }); if (!d.n) return null; return put('cl:', d) ? d : null; }
  /* новый покупатель из документа сам попадает в базу; у известного дополняется только пустой ИНН */
  function remember(name, inn) {
    if (!norm(name)) return null;
    const c = findClient(name); if (!c) return saveClient({ n: name, inn });
    if (inn && !c.inn) return saveClient(Object.assign(c, { inn }));
    return c;
  }
  /* реквизиты покупателя одной строкой для счёта и накладной */
  function requisites(name, inn) {
    const c = findClient(name) || {};
    return [name, inn || c.inn ? tr('ИНН') + ' ' + (inn || c.inn) : '', c.addr, c.ph, c.acc ? tr('Расчётный счёт') + ' ' + c.acc : '', c.bank ? tr('Банк') + ': ' + c.bank : '', c.mfo ? tr('МФО') + ' ' + c.mfo : ''].filter(Boolean).join(', ');
  }
  /* выпадающий список «из базы клиентов»; null, если база пуста */
  function picker(onPick) {
    const list = clients(); if (!list.length) return null;
    const l = el('label', 'field shf', `<span>👥 ${esc(tr('Из базы клиентов'))}</span>`), s = el('select', 'dtsel');
    s.innerHTML = `<option value="">— ${esc(tr('выберите'))} —</option>` + list.map(c => `<option value="${esc(c.id)}">${esc(c.n)}${c.inn ? ' · ' + esc(c.inn) : ''}</option>`).join('');
    s.onchange = () => { const c = list.find(x => x.id === s.value); if (c) onPick(c); };
    l.append(s); return l;
  }

  /* ───── документы ───── */
  const KINDS = { kp: ['📄', 'Коммерческое предложение'], inv: ['🧾', 'Счёт на оплату'], way: ['📦', 'Накладная'], war: ['🛡️', 'Гарантийный талон'], est: ['🧮', 'Смета'] };
  const records = () => all('jr:').sort((a, b) => b.ts - a.ts);
  const year = ts => String(new Date(ts).getFullYear()).slice(2);
  const sigOf = info => JSON.stringify([norm(info.client), !!(info.data && info.data.vat), ((info.data && info.data.items) || []).map(i => [i.nm, i.q, i.p])]);
  /* номер: год и порядковый номер внутри вида документа, например 26-004 */
  function nextNo(kind, now = Date.now()) {
    const y = year(now), max = records().filter(r => r.kind === kind).reduce((a, r) => { const m = new RegExp('^' + y + '-(\\d+)$').exec(r.no); return m ? Math.max(a, +m[1]) : a; }, 0);
    return y + '-' + String(max + 1).padStart(3, '0');
  }
  /* повторная печать того же самого не плодит номера */
  function numberFor(kind, info) { const sig = sigOf(info), same = records().find(r => r.kind === kind && r.sig === sig && day(r.ts) === day(Date.now())); return same ? same.no : nextNo(kind); }
  /* info: { client, inn, total, code: 'uzs'|'usd', uzs, base, cost, nocost, data: { items, cur, rate, vat }, src } */
  function record(model, info) {
    const old = records().find(r => r.kind === model.kind && r.no === model.no), now = Date.now();
    const r = Object.assign({ id: old ? old.id : uid(), ts: old ? old.ts : now, paid: old ? old.paid : 0 }, {
      kind: model.kind, no: model.no, client: String(info.client || '').trim().slice(0, 120), total: info.total || 0, code: info.code || 'uzs', uzs: Math.round(info.uzs || 0),
      base: Math.round(info.base || 0), cost: Math.round(info.cost || 0), nocost: info.nocost || 0, manual: false, data: info.data || null, src: info.src || null, model, sig: sigOf(info),
    });
    if (old && old.manual && old.uzs === r.uzs) Object.assign(r, { base: old.base, cost: old.cost, nocost: 0, manual: true });
    if (r.client) remember(r.client, info.inn);
    if (!put('jr:', r)) { delete r.src; put('jr:', r); }
    return r;
  }
  const setPaid = (r, on, ts) => { r.paid = on ? ts || Date.now() : 0; put('jr:', r); };
  /* закупка, введённая вручную: прибыль считается от всей суммы без НДС */
  function setCost(r, value) {
    const cost = num(value), vat = r.data && r.data.vat;
    Object.assign(r, cost > 0 ? { cost: Math.round(cost), base: Math.round(vat ? r.uzs / 1.12 : r.uzs), nocost: 0, manual: true } : { cost: 0, base: 0, manual: false });
    put('jr:', r);
  }
  /* отчёт по оплаченным счетам: помесячно по дате оплаты */
  function report(list = records()) {
    const months = new Map(); let wait = 0, waitSum = 0;
    list.filter(r => r.kind === 'inv').forEach(r => {
      if (!r.paid) { wait++; waitSum += r.uzs; return; }
      const d = new Date(r.paid), key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      const m = months.get(key) || { key, n: 0, revenue: 0, cost: 0, profit: 0, unknown: 0 };
      m.n++; m.revenue += r.uzs;
      if (r.cost > 0) { m.cost += r.cost; m.profit += r.base - r.cost; }
      if (!(r.cost > 0) || r.nocost) m.unknown++;
      months.set(key, m);
    });
    return { months: [...months.values()].sort((a, b) => b.key.localeCompare(a.key)), wait, waitSum };
  }

  /* ───── страницы ───── */
  function page(view, icon, title, sub) {
    document.title = tr(title) + ' — ' + tr('Калькулятор'); view.innerHTML = '';
    const back = el('a', 'back', tr('← Аккаунт')); back.href = '#/account';
    const head = el('div', 'head', `<span class="ico big" style="--c:#6366f1" aria-hidden="true">${icon}</span><div><h1>${esc(tr(title))}</h1><p class="sub">${esc(tr(sub))}</p></div>`);
    const box = el('div', 'pfbox'); view.append(back, head, box); return box;
  }

  function openClients(view) {
    const box = page(view, '👥', 'Клиенты', 'Выбираются в один клик в предложении, счёте, накладной и смете');
    const form = el('section', 'panel pfsec'), search = el('input', 'jsearch'), list = el('div', 'jlist');
    search.type = 'search'; search.placeholder = tr('Поиск по названию, телефону или ИНН');
    const edit = c => {
      form.innerHTML = `<h2>${esc(tr(c.id ? 'Изменить клиента' : 'Новый клиент'))}</h2>`; const g = el('div', 'pfgrid'), inputs = {};
      FIELDS.forEach(([k, label, max]) => { const l = el('label', 'field', `<span>${esc(tr(label))}</span>`), i = el('input'); i.type = 'text'; i.maxLength = max; i.value = c[k] || ''; inputs[k] = i; l.append(i); g.append(l); });
      const err = el('p', 'err');
      const row = el('div', 'dtrow');
      row.append(btn('💾 ' + esc(tr('Сохранить')), () => { const d = Object.assign({}, c); FIELDS.forEach(([k]) => { d[k] = inputs[k].value; }); if (!d.n.trim()) { err.textContent = tr('Введите название или имя'); return; } const twin = findClient(d.n); if (twin && twin.id !== d.id) { err.textContent = tr('Клиент с таким названием уже есть'); return; } if (!saveClient(d)) { err.textContent = tr('Не удалось сохранить: память браузера переполнена'); return; } form.hidden = true; draw(); }, 'pr'),
        btn(esc(tr('Отмена')), () => { form.hidden = true; }));
      form.append(g, row, err); form.hidden = false; form.scrollIntoView({ block: 'nearest' });
    };
    const draw = () => {
      const q = norm(search.value), items = clients().filter(c => !q || norm([c.n, c.ph, c.inn, c.tg].join(' ')).includes(q)), docs = records();
      list.innerHTML = '';
      if (!items.length) list.append(el('p', 'hint', esc(tr(clients().length ? 'Ничего не найдено' : 'Пока пусто. Клиенты добавляются сами, когда вы создаёте документ с покупателем.'))));
      items.forEach(c => {
        const mine = docs.filter(r => norm(r.client) === norm(c.n)), paid = mine.filter(r => r.kind === 'inv' && r.paid).reduce((a, r) => a + r.uzs, 0), tg = window.DocFile.tgName(c);
        const card = el('div', 'panel jrow', `<div class="jmain"><b>${esc(c.n)}</b><small>${esc([c.ph, c.inn ? tr('ИНН') + ' ' + c.inn : '', c.addr].filter(Boolean).join(' · '))}</small><small>${esc(tr('Документов'))}: ${mine.length}${paid ? ' · ' + esc(tr('оплачено')) + ' ' + esc(money(paid)) : ''}</small></div>`);
        const row = el('div', 'dtrow');
        row.append(btn('✏️ ' + esc(tr('Изменить')), () => edit(c)));
        if (tg) { const a = el('a', 'pcbtn', '💬 Telegram'); a.href = 'https://t.me/' + tg; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
        row.append(btn('🗑 ' + esc(tr('Удалить')), () => { if (!confirm(tr('Удалить клиента? Документы в истории останутся.'))) return; drop('cl:', c.id); draw(); }));
        card.append(row); list.append(card);
      });
    };
    search.oninput = draw; form.hidden = true;
    const top = el('div', 'dtrow'); top.append(btn('＋ ' + esc(tr('Новый клиент')), () => edit({}), 'pr'));
    box.append(top, form, search, list); draw();
  }

  const modelFor = r => r.model;
  function repeat(r) {
    const pc = r.src.t === 'pc', key = pc ? 'pc:v1' : 'estimate:v1';
    let busy = false; try { const d = JSON.parse(localStorage.getItem(key)); busy = !!(d && d.items && d.items.some(i => i.name || i.price)); } catch { /* пусто */ }
    if (busy && !confirm(tr(pc ? 'Заменить текущую сборку этой?' : 'Заменить текущую смету этой?'))) return;
    localStorage.setItem(key, JSON.stringify(r.src.state));
    const m = pc ? window.PCBuild : window.Estimate; if (m && m.reload) m.reload();
    location.hash = pc ? '#/pc-build' : '#/estimate';
  }

  function openDocs(view, tab) {
    const isReport = tab === 'report';
    const box = page(view, isReport ? '📈' : '🗂️', isReport ? 'Отчёт по продажам' : 'Документы и оплаты', isReport ? 'Выручка и прибыль по месяцам из оплаченных счетов' : 'Номера, суммы, отметки об оплате, повтор документа');
    const tabs = el('div', 'dtrow'); [['#/documents', '🗂️ ' + tr('Документы'), !isReport], ['#/documents/report', '📈 ' + tr('Отчёт'), isReport], ['#/clients', '👥 ' + tr('Клиенты'), false]].forEach(([href, label, on]) => { const a = el('a', 'pcbtn' + (on ? ' pr' : ''), esc(label)); a.href = href; tabs.append(a); });
    box.append(tabs);
    if (isReport) return drawReport(box);
    const search = el('input', 'jsearch'); search.type = 'search'; search.placeholder = tr('Поиск по номеру или клиенту');
    const filter = el('select', 'dtsel'); filter.innerHTML = [['', 'Все документы'], ['wait', 'Счета не оплачены'], ['paid', 'Счета оплачены'], ...Object.entries(KINDS).map(([k, v]) => [k, v[1]])].map(([v, l]) => `<option value="${v}">${esc(tr(l))}</option>`).join('');
    const list = el('div', 'jlist'); const tools = el('div', 'jtools'); tools.append(search, filter); box.append(tools, list);
    const draw = () => {
      const q = norm(search.value), f = filter.value;
      const items = records().filter(r => (!q || norm(r.no + ' ' + r.client).includes(q)) && (!f || (f === 'wait' ? r.kind === 'inv' && !r.paid : f === 'paid' ? r.kind === 'inv' && r.paid : r.kind === f)));
      list.innerHTML = '';
      if (!items.length) list.append(el('p', 'hint', esc(tr(records().length ? 'Ничего не найдено' : 'Пока пусто. Документы появляются здесь, когда вы создаёте предложение, счёт, накладную, гарантию или смету.'))));
      items.slice(0, 200).forEach(r => list.append(card(r, draw)));
    };
    search.oninput = filter.onchange = draw; draw();
  }

  function card(r, redraw) {
    const k = KINDS[r.kind] || ['📄', r.kind];
    const sum = r.kind === 'war' ? '' : r.code === 'usd' ? A().fmt(r.total, 2) + ' $' : money(r.total);
    const c = el('div', 'panel jrow' + (r.kind === 'inv' ? (r.paid ? ' paid' : ' wait') : ''), `<div class="jhead"><span class="jic" aria-hidden="true">${k[0]}</span><div class="jmain"><b>${esc(tr(k[1]))} № ${esc(r.no)}</b><small>${esc(day(r.ts))}${r.client ? ' · ' + esc(r.client) : ''}</small></div><b class="jsum">${esc(sum)}</b></div>`);
    if (r.kind === 'inv') {
      const line = el('div', 'dtrow'), lab = el('label', 'bgchk', `<input type="checkbox"> <span>${esc(tr(r.paid ? 'Оплачен' : 'Не оплачен'))}</span>`), cb = lab.querySelector('input');
      cb.checked = !!r.paid; cb.onchange = () => { setPaid(r, cb.checked); redraw(); }; line.append(lab);
      if (r.paid) { const d = el('input', 'dtsel'); d.type = 'date'; const p = new Date(r.paid - new Date().getTimezoneOffset() * 60000); d.value = p.toISOString().slice(0, 10); d.title = tr('Дата оплаты'); d.onchange = () => { if (d.value) { setPaid(r, true, new Date(d.value + 'T12:00:00').getTime()); redraw(); } }; line.append(d); }
      c.append(line);
      const cl = el('label', 'field jcost', `<span>🔒 ${esc(tr('Закупка (себестоимость), сум'))}</span>`), ci = el('input'); ci.type = 'text'; ci.inputMode = 'decimal'; ci.value = r.cost || ''; ci.placeholder = tr('не указана'); ci.onchange = () => { setCost(r, ci.value); redraw(); }; cl.append(ci); c.append(cl);
      if (r.cost > 0) c.append(el('small', 'jgain', `${esc(tr('Прибыль без НДС'))}: <b>${esc(money(r.base - r.cost))}</b>${r.nocost ? ' · ' + esc(tr('строк без закупки')) + ': ' + r.nocost : ''}`));
    }
    const row = el('div', 'dtrow');
    if (r.model) row.append(btn('🖨 PDF', () => window.DocFile.print(modelFor(r))), btn('✈️ ' + esc(tr('Отправить')), () => window.DocFile.send(modelFor(r), findClient(r.client))));
    if ((r.kind === 'kp' || r.kind === 'est') && r.data) row.append(btn('🧾 ' + esc(tr('Выставить счёт')), () => window.PCDocs.open({ type: 'inv', buyer: r.client }, () => {}, Object.assign({}, r.data, { src: r.src, profit: { base: r.base, cost: r.cost, nocost: r.nocost, uzs: true } }))));
    if (r.src) row.append(btn('🔁 ' + esc(tr('Повторить')), () => repeat(r)));
    row.append(btn('🗑 ' + esc(tr('Удалить')), () => { if (!confirm(tr('Удалить документ из истории?'))) return; drop('jr:', r.id); redraw(); }));
    c.append(row); return c;
  }

  function drawReport(box) {
    const rp = report();
    const monthName = key => { const [y, m] = key.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString(({ uz: 'uz-UZ', en: 'en-GB' }[A().lang()] || 'ru-RU'), { month: 'long', year: 'numeric' }); };
    const sum = rp.months.reduce((a, m) => ({ revenue: a.revenue + m.revenue, profit: a.profit + m.profit, n: a.n + m.n }), { revenue: 0, profit: 0, n: 0 });
    const stat = (l, v) => `<div class="panel jstat"><small>${esc(tr(l))}</small><b>${esc(v)}</b></div>`;
    box.append(el('div', 'jstats', stat('Выручка за всё время', money(sum.revenue)) + stat('Прибыль без НДС', money(sum.profit)) + stat('Оплачено счетов', String(sum.n)) + stat('Ждут оплаты', rp.wait ? `${rp.wait} · ${money(rp.waitSum)}` : '0')));
    if (!rp.months.length) { box.append(el('p', 'hint', esc(tr('Отметьте счёт как «Оплачен» в разделе документов — он попадёт в отчёт.')))); return; }
    const max = Math.max(...rp.months.map(m => m.revenue), 1);
    const list = el('div', 'jlist'); box.append(list);
    rp.months.forEach(m => list.append(el('div', 'panel jmonth', `<div class="jhead"><div class="jmain"><b>${esc(monthName(m.key))}</b><small>${esc(tr('Счетов'))}: ${m.n}</small></div><b class="jsum">${esc(money(m.revenue))}</b></div>
      <div class="jbar"><i style="width:${Math.max(2, m.revenue / max * 100).toFixed(1)}%"></i></div>
      <small>${esc(tr('Закупка'))}: ${esc(money(m.cost))} · ${esc(tr('Прибыль без НДС'))}: <b>${esc(money(m.profit))}</b>${m.unknown ? ' · ⚠️ ' + esc(tr('счетов с неполной закупкой')) + ': ' + m.unknown : ''}</small>`)));
    box.append(btn('⬇ ' + esc(tr('Скачать отчёт (Excel, CSV)')), () => {
      const rows = [[tr('Месяц'), tr('Счетов'), tr('Выручка'), tr('Закупка'), tr('Прибыль без НДС')], ...rp.months.map(m => [m.key, m.n, m.revenue, m.cost, m.profit])];
      const a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.join(';')).join('\r\n')], { type: 'text/csv' })); a.download = 'otchet-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }));
  }

  window.Journal = { clients, findClient, saveClient, remember, requisites, picker, records, nextNo, numberFor, record, setPaid, setCost, report, openClients, openDocs };

  Object.assign(window.UZ || (window.UZ = {}), {
    'Название или имя': 'Nomi yoki ismi', 'Телефон': 'Telefon', 'Заметка': 'Eslatma', 'Из базы клиентов': 'Mijozlar bazasidan', 'выберите': 'tanlang',
    'Клиенты': 'Mijozlar', 'Выбираются в один клик в предложении, счёте, накладной и смете': 'Taklif, hisob, yuk xati va smetada bir bosishda tanlanadi', 'Поиск по названию, телефону или ИНН': 'Nom, telefon yoki STIR bo‘yicha qidirish', 'Новый клиент': 'Yangi mijoz', 'Изменить клиента': 'Mijozni o‘zgartirish',
    'Введите название или имя': 'Nom yoki ism kiriting', 'Клиент с таким названием уже есть': 'Bunday nomli mijoz bor', 'Ничего не найдено': 'Hech narsa topilmadi', 'Пока пусто. Клиенты добавляются сами, когда вы создаёте документ с покупателем.': 'Hozircha bo‘sh. Xaridor ko‘rsatilgan hujjat yaratsangiz, mijoz o‘zi qo‘shiladi.',
    'Документов': 'Hujjatlar', 'оплачено': 'to‘langan', 'Удалить клиента? Документы в истории останутся.': 'Mijoz o‘chirilsinmi? Tarixdagi hujjatlar qoladi.',
    'Заменить текущую сборку этой?': 'Joriy yig‘ma shu bilan almashtirilsinmi?', 'Заменить текущую смету этой?': 'Joriy smeta shu bilan almashtirilsinmi?',
    'Отчёт по продажам': 'Savdo hisoboti', 'Выручка и прибыль по месяцам из оплаченных счетов': 'To‘langan hisoblardan oyma-oy tushum va foyda', 'Документы и оплаты': 'Hujjatlar va to‘lovlar', 'Номера, суммы, отметки об оплате, повтор документа': 'Raqamlar, summalar, to‘lov belgilari, hujjatni takrorlash', 'Отчёт': 'Hisobot',
    'Поиск по номеру или клиенту': 'Raqam yoki mijoz bo‘yicha qidirish', 'Все документы': 'Barcha hujjatlar', 'Счета не оплачены': 'To‘lanmagan hisoblar', 'Счета оплачены': 'To‘langan hisoblar', 'Пока пусто. Документы появляются здесь, когда вы создаёте предложение, счёт, накладную, гарантию или смету.': 'Hozircha bo‘sh. Taklif, hisob, yuk xati, kafolat yoki smeta yaratsangiz, hujjat shu yerda chiqadi.',
    'Оплачен': 'To‘langan', 'Не оплачен': 'To‘lanmagan', 'Дата оплаты': 'To‘lov sanasi', 'Закупка (себестоимость), сум': 'Xarid (tannarx), so‘m', 'не указана': 'ko‘rsatilmagan', 'Прибыль без НДС': 'QQSsiz foyda', 'строк без закупки': 'xaridsiz qatorlar',
    'Отправить': 'Yuborish', 'Выставить счёт': 'Hisob yozish', 'Повторить': 'Takrorlash', 'Удалить документ из истории?': 'Hujjat tarixdan o‘chirilsinmi?',
    'Выручка за всё время': 'Jami tushum', 'Оплачено счетов': 'To‘langan hisoblar soni', 'Ждут оплаты': 'To‘lov kutilmoqda', 'Отметьте счёт как «Оплачен» в разделе документов — он попадёт в отчёт.': 'Hujjatlar bo‘limida hisobni «To‘langan» deb belgilang — u hisobotga tushadi.',
    'Счетов': 'Hisoblar', 'Закупка': 'Xarid', 'счетов с неполной закупкой': 'xaridi to‘liq bo‘lmagan hisoblar', 'Скачать отчёт (Excel, CSV)': 'Hisobotni yuklab olish (Excel, CSV)', 'Месяц': 'Oy', 'Выручка': 'Tushum',
  });
})();
