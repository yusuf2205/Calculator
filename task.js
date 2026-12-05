/* «Ваша задача»: страница по ссылке из Telegram-бота. Только присланный расчёт и, для металла, проверка суммы по договору. */
(function () {
  const A = () => window.AppAPI;
  const tr = s => A().tr(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const VAT = 0.12;

  const WORDS = {
    'Ваша задача': 'Sizning masalangiz', 'Считаем…': 'Hisoblanmoqda…', 'Пересчитать': 'Qayta hisoblash',
    'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.': 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.',
    'Не понял запрос. Пример: труба 57х3,5 12 м': 'So‘rov tushunarsiz. Masalan: quvur 57x3,5 12 m',
    'Проверка договора': 'Shartnomani tekshirish', 'Цена за 1 тонну, сум': '1 tonna narxi, so‘m', 'Сумма по договору, сум': 'Shartnomadagi summa, so‘m',
    'Масса по расчёту': 'Hisoblangan massa', 'Сумма без НДС': 'QQSsiz summa', 'НДС 12%': 'QQS 12%', 'Сумма с НДС 12%': 'QQS 12% bilan summa',
    'Введите сумму из договора — покажу, сходится ли она с ценой.': 'Shartnomadagi summani kiriting — narxga mos kelishini ko‘rsataman.',
    'Сходится: в договоре цена с НДС 12%.': 'Mos keladi: shartnomada narx QQS 12% bilan.', 'Сходится: в договоре цена без НДС.': 'Mos keladi: shartnomada narx QQSsiz.',
    'Не сходится': 'Mos kelmaydi', 'В договоре больше, чем по расчёту': 'Shartnomada hisobdagidan ko‘p', 'В договоре меньше, чем по расчёту': 'Shartnomada hisobdagidan kam',
    'с НДС': 'QQS bilan', 'без НДС': 'QQSsiz', 'Получается за тонну по договору': 'Shartnoma bo‘yicha 1 tonna narxi', 'сум': 'so‘m',
    'Уточните у поставщика толщину стенки и размер, расчётный это вес или по весам, и что ещё входит в сумму (доставка, резка).': 'Yetkazib beruvchidan devor qalinligi va o‘lchamni, og‘irlik hisobiymi yoki tarozidami va summaga yana nima kirishini (yetkazish, kesish) aniqlang.',
    'Масса посчитана по номинальным размерам; фактический вес может немного отличаться.': 'Massa nominal o‘lchamlar bo‘yicha hisoblangan; haqiqiy og‘irlik biroz farq qilishi mumkin.',
    'Открыть полный калькулятор с этими размерами': 'Shu o‘lchamlar bilan to‘liq kalkulyatorni ochish', 'Открыть калькулятор': 'Kalkulyatorni ochish', 'Все расчёты': 'Barcha hisoblar',
  };
  /* уже существующие переводы не переписываем */
  const U = window.UZ || (window.UZ = {});
  Object.keys(WORDS).forEach(k => { if (!(k in U)) U[k] = WORDS[k]; });

  /* масса (кг), цена за тонну без НДС и сумма из договора → с чем совпадает и насколько расходится */
  function check(kg, perTon, contract) {
    if (!(kg > 0) || !(perTon > 0)) return null;
    const net = kg / 1000 * perTon, gross = net * (1 + VAT), out = { net, gross, vat: gross - net };
    if (!(contract > 0)) return out;
    const withVat = Math.abs(contract - gross) <= Math.abs(contract - net), base = withVat ? gross : net, diff = contract - base;
    return Object.assign(out, { withVat, diff, part: diff / base, ok: Math.abs(diff) / base <= 0.005, perTonByContract: contract / (kg / 1000) });
  }

  function open(view, query) {
    const p = new URLSearchParams(query), q = String(p.get('q') || '').trim().slice(0, 200);
    document.body.classList.add('taskmode');
    view.innerHTML = '';
    const box = el('div', 'taskpage'); view.append(box);
    box.append(el('h1', '', '📌 ' + tr('Ваша задача')));
    const form = el('form', 'taskq'), input = el('input'); input.type = 'text'; input.value = q; input.maxLength = 200; input.setAttribute('aria-label', tr('Ваша задача'));
    const go = el('button', 'estbtn', tr('Пересчитать')); go.type = 'submit'; form.append(input, go);
    form.onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (v) location.hash = '#/task?q=' + encodeURIComponent(v); };
    const out = el('div'); box.append(form, out);
    const all = el('a', 'taskall', '← ' + tr('Все расчёты')); all.href = '#/'; box.append(all);
    if (!q) { out.append(el('p', 'hint', tr('Не понял запрос. Пример: труба 57х3,5 12 м'))); return; }
    out.append(el('p', 'hint', tr('Считаем…')));
    fetch('/api/calc?q=' + encodeURIComponent(q) + '&l=' + A().lang(), { cache: 'no-store' })
      .then(r => r.json().then(j => ({ status: r.status, j })))
      .then(({ status, j }) => {
        if (!box.isConnected) return;
        out.innerHTML = '';
        if (status !== 200 || !j.text) { out.append(el('p', 'hint', tr(status === 404 ? 'Не понял запрос. Пример: труба 57х3,5 12 м' : 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'))); return; }
        out.append(el('div', 'panel taskres', j.text));
        const t = j.task;
        if (t && t.kg > 0) contractBox(out, t, Number(p.get('s')) || 0);
        const c = A().calcs.find(x => x.id === j.route);
        if (c) {
          const b = el('button', 'estbtn', '🧮 ' + tr(j.vals ? 'Открыть полный калькулятор с этими размерами' : 'Открыть калькулятор')); b.type = 'button';
          b.onclick = () => { if (j.vals) A().openWith(c.id, A().applyValues(c, j.vals).vals); else location.hash = '#/' + c.id; };
          out.append(b);
        }
      })
      .catch(() => { if (box.isConnected) { out.innerHTML = ''; out.append(el('p', 'hint', tr('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'))); } });
  }

  function contractBox(parent, t, stated) {
    const sec = el('section', 'panel taskcheck'); sec.append(el('h2', '', '🧾 ' + tr('Проверка договора')));
    const state = { perTon: t.price > 0 ? (t.perTon ? t.price : t.price * 1000) : 0, contract: stated > 0 ? stated : 0 };
    const field = (label, key) => {
      const w = el('label', 'field'); w.append(el('span', '', tr(label)));
      const i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.dataset.k = key; i.value = state[key] ? String(Math.round(state[key] * 100) / 100) : '';
      w.append(i); sec.append(w);
      A().groupInput(i, v => { state[key] = Number(String(v).replace(/\s/g, '').replace(',', '.')) || 0; draw(); });
    };
    field('Цена за 1 тонну, сум', 'perTon'); field('Сумма по договору, сум', 'contract');
    const res = el('div'); sec.append(res); parent.append(sec);
    const money = v => A().fmt(Math.round(v), 0) + ' ' + tr('сум');
    const row = (l, v) => { const r = el('div', 'taskrow'); r.append(el('span', '', tr(l)), el('b', '', v)); res.append(r); };
    function draw() {
      res.innerHTML = '';
      const c = check(t.kg, state.perTon, state.contract);
      row('Масса по расчёту', A().fmt(t.kg, 2) + ' ' + (A().lang() === 'uz' ? 'kg' : 'кг'));
      if (!c) return;
      row('Сумма без НДС', money(c.net)); row('НДС 12%', money(c.vat)); row('Сумма с НДС 12%', money(c.gross));
      if (!(state.contract > 0)) { res.append(el('p', 'hint', tr('Введите сумму из договора — покажу, сходится ли она с ценой.'))); return; }
      row('Получается за тонну по договору', money(c.perTonByContract));
      if (c.ok) { res.append(el('p', 'taskverdict ok', '✅ ' + tr(c.withVat ? 'Сходится: в договоре цена с НДС 12%.' : 'Сходится: в договоре цена без НДС.'))); return; }
      const bad = el('div', 'taskverdict bad');
      bad.append(el('b', '', '⚠️ ' + tr('Не сходится')), el('p', '', `${tr(c.diff > 0 ? 'В договоре больше, чем по расчёту' : 'В договоре меньше, чем по расчёту')} (${tr(c.withVat ? 'с НДС' : 'без НДС')}): ${money(Math.abs(c.diff))}, ${A().fmt(Math.abs(c.part) * 100, 1)}%`), el('p', '', tr('Уточните у поставщика толщину стенки и размер, расчётный это вес или по весам, и что ещё входит в сумму (доставка, резка).')));
      res.append(bad);
    }
    draw();
    sec.append(el('p', 'hint', tr('Масса посчитана по номинальным размерам; фактический вес может немного отличаться.')));
  }

  window.Task = { open, check };
})();
