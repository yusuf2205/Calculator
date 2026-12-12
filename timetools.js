/* Секундомер и таймер. Время считается по часам устройства, поэтому не отстаёт, когда вкладка в фоне.
   Чистые функции — в window.TimeKit (их проверяют тесты). */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, field, input, select, grid, register, words } = K;
  const CAT = 'life';

  const pad = (n, l = 2) => String(Math.floor(n)).padStart(l, '0');
  /* 3723450 мс → «1:02:03.45»; без часов — «02:03.45» */
  function fmtTime(ms, hundredths = true) {
    ms = Math.max(0, Math.floor(ms)); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, c = Math.floor(ms % 1000 / 10);
    return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s) + (hundredths ? '.' + pad(c) : '');
  }
  /* «5», «90 с», «1:30», «1:02:03», «2 ч 5 мин» → миллисекунды (0, если не понятно) */
  function parseDuration(text) {
    const t = String(text || '').trim().toLowerCase().replace(',', '.'); if (!t) return 0;
    if (/^\d+(:\d+){1,2}$/.test(t)) { const p = t.split(':').map(Number); return (p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]) * 1000; }
    let total = 0, hit = false; const re = /(\d+(?:\.\d+)?)\s*(ч|час\w*|h|hr|soat|мин\w*|м|min\w*|m|daq\w*|с|сек\w*|s|sec\w*)?/g; let m;
    while ((m = re.exec(t))) { const v = parseFloat(m[1]), u = m[2] || 'м'; hit = true; total += /^(ч|h|soat)/.test(u) ? v * 3600 : /^(с|s)/.test(u) ? v : v * 60; }
    return hit ? Math.round(total * 1000) : 0;
  }
  /* круги: для каждого — время круга и общее время, лучший и худший */
  function lapStats(marks) {
    const laps = marks.map((t, i) => ({ n: i + 1, total: t, lap: t - (i ? marks[i - 1] : 0) }));
    if (laps.length < 2) return { laps, best: -1, worst: -1 };
    let best = 0, worst = 0; laps.forEach((l, i) => { if (l.lap < laps[best].lap) best = i; if (l.lap > laps[worst].lap) worst = i; });
    return { laps, best, worst };
  }
  /* ───── часовые пояса ───── */
  const ZONES = [["Ташкент","Asia/Tashkent"],["Москва","Europe/Moscow"],["Алма-Ата","Asia/Almaty"],["Бишкек","Asia/Bishkek"],["Душанбе","Asia/Dushanbe"],["Ашхабад","Asia/Ashgabat"],["Баку","Asia/Baku"],["Киев","Europe/Kyiv"],["Минск","Europe/Minsk"],["Стамбул","Europe/Istanbul"],["Дубай","Asia/Dubai"],["Эр-Рияд","Asia/Riyadh"],["Дели","Asia/Kolkata"],["Пекин","Asia/Shanghai"],["Сеул","Asia/Seoul"],["Токио","Asia/Tokyo"],["Лондон","Europe/London"],["Берлин","Europe/Berlin"],["Париж","Europe/Paris"],["Нью-Йорк","America/New_York"],["Чикаго","America/Chicago"],["Лос-Анджелес","America/Los_Angeles"],["Сидней","Australia/Sydney"],["UTC","UTC"]];
  const dtf = {};
  function parts(ts, tz) {
    const f = dtf[tz] || (dtf[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const o = {}; f.formatToParts(new Date(ts)).forEach(p => { if (p.type !== 'literal') o[p.type] = Number(p.value); }); return o;
  }
  /* смещение зоны от UTC в минутах на заданный момент */
  function offsetMin(ts, tz) { const p = parts(ts, tz); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000) / 60000); }
  /* «стенное» время в зоне (год, месяц, день, часы, минуты) → момент UTC в мс; в две итерации, чтобы учесть переход на летнее время */
  function wallToUtc(y, mo, d, h, mi, tz) {
    const guess = Date.UTC(y, mo - 1, d, h, mi); let t = guess - offsetMin(guess, tz) * 60000; t = guess - offsetMin(t, tz) * 60000; return t;
  }
  const fmtOff = m => 'UTC' + (m < 0 ? '−' : '+') + pad(Math.abs(m) / 60) + (Math.abs(m) % 60 ? ':' + pad(Math.abs(m) % 60) : '');
  window.TimeKit = { fmtTime, parseDuration, lapStats, ZONES, offsetMin, wallToUtc, fmtOff, parts };

  let ctx = null;
  function beep(times = 3) {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = ctx || new C(); if (ctx.state === 'suspended') ctx.resume();
      for (let i = 0; i < times; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * .45; o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .3); o.start(t); o.stop(t + .32); }
    } catch { /* без звука */ }
    try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch { /* не страшно */ }
  }
  /* тикает, пока страница на экране; сам останавливается, когда инструмент закрыт */
  function ticker(box, fn) { const id = setInterval(() => { if (!box.isConnected) { clearInterval(id); return; } fn(); }, 50); return () => clearInterval(id); }

  /* ───── секундомер ───── */
  register('time-stopwatch', 'Секундомер', 'С кругами: время каждого круга, лучший и худший', 'секундомер хронометр круги засечь время stopwatch soat sekundomer', box => {
    let base = 0, start = 0, marks = [];
    const now = () => base + (start ? performance.now() - start : 0);
    const disp = el('div', 'swdisp', '00:00.00'); disp.setAttribute('aria-live', 'off');
    const list = el('div', 'tllist');
    const go = btn('▶ Старт', () => {
      if (start) { base += performance.now() - start; start = 0; } else start = performance.now();
      sync();
    }, 'pr');
    const lap = btn('⚑ Круг', () => { if (!start) return; marks.push(Math.round(now())); draw(); });
    const reset = btn('↺ Сброс', () => { base = 0; start = 0; marks = []; sync(); draw(); });
    const sync = () => { go.textContent = tr(start ? '⏸ Пауза' : base ? '▶ Дальше' : '▶ Старт'); lap.disabled = !start; reset.disabled = !start && !base; show(); };
    const show = () => { disp.textContent = fmtTime(now()); };
    function draw() {
      list.innerHTML = ''; const st = lapStats(marks);
      st.laps.slice().reverse().forEach(l => {
        const r = el('div', 'dtrow2' + (l.n - 1 === st.best ? ' swbest' : l.n - 1 === st.worst ? ' swworst' : ''));
        r.append(el('b', '', '#' + l.n), el('span', '', fmtTime(l.lap)), el('small', '', fmtTime(l.total))); list.append(r);
      });
    }
    ticker(box, () => { if (start) show(); });
    box.append(disp, row(go, lap, reset), list); sync();
    document.addEventListener('keydown', function h(e) { if (!box.isConnected) { document.removeEventListener('keydown', h); return; } if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target || {}).tagName || '')) { e.preventDefault(); go.click(); } });
  }, CAT);

  /* ───── таймер ───── */
  register('time-timer', 'Таймер', 'Обратный отсчёт со звуком: чай, яйца, тренировка, помодоро', 'таймер обратный отсчёт будильник помодоро timer taymer hisoblagich', box => {
    const PRESETS = [['1 мин', 60], ['3 мин', 180], ['5 мин', 300], ['10 мин', 600], ['15 мин', 900], ['25 мин (помодоро)', 1500], ['1 час', 3600]];
    const inp = input('5:00', 'ММ:СС', 10); inp.inputMode = 'text'; inp.setAttribute('aria-label', tr('Время: 5, 1:30 или 1:02:03'));
    const disp = el('div', 'swdisp', '05:00'), bar = el('div', 'tmbar'), fill = el('i'); bar.append(fill);
    let total = parseDuration(inp.value), end = 0, left = total, ringing = false; const origTitle = document.title;
    const show = () => { disp.textContent = fmtTime(left, false); fill.style.width = (total ? (1 - left / total) * 100 : 0) + '%'; document.title = end ? fmtTime(left, false) + ' · ' + origTitle : origTitle; };
    const set = ms => { total = left = ms; end = 0; ringing = false; box.classList.remove('tmdone'); inp.value = fmtTime(ms, false); sync(); };
    const go = btn('▶ Старт', () => {
      if (end) { left = end - Date.now(); end = 0; } else {
        if (!left || ringing) { const ms = parseDuration(inp.value); if (!ms) return; total = left = ms; ringing = false; box.classList.remove('tmdone'); }
        end = Date.now() + left; try { if (ctx && ctx.state === 'suspended') ctx.resume(); else if (!ctx) beep(0); } catch { /* ok */ }
      }
      sync();
    }, 'pr');
    const reset = btn('↺ Сброс', () => { const ms = parseDuration(inp.value) || total; set(ms); });
    const sync = () => { go.textContent = tr(end ? '⏸ Пауза' : left && left < total ? '▶ Дальше' : '▶ Старт'); inp.disabled = !!end; show(); };
    inp.onchange = () => { const ms = parseDuration(inp.value); if (ms) set(ms); };
    const chips = el('div', 'dtrow'); PRESETS.forEach(([label, s]) => chips.append(btn(label, () => set(s * 1000))));
    ticker(box, () => {
      if (!end) return; left = end - Date.now();
      if (left <= 0) { left = 0; end = 0; ringing = true; box.classList.add('tmdone'); disp.textContent = '00:00'; beep(5); sync(); disp.textContent = tr('Время вышло!'); document.title = origTitle; return; }
      show();
    });
    box.append(grid(field('Время', inp)), chips, disp, bar, row(go, reset),
      el('p', 'hint', esc(tr('Вводите так: 5, 1:30 или 1:02:03. Звук прозвучит, когда время выйдет. Держите вкладку открытой.')))); sync();
  }, CAT);

  register('time-zones', 'Часовые пояса', 'Сколько времени в другом городе: перевод времени между Ташкентом, Москвой, Дубаем и другими', 'часовые пояса время город разница мск utc gmt перевод времени time zone vaqt mintaqa soat poyasi', box => {
    const opts = ZONES.map(([n, z]) => [z, n]);
    const from = select(opts, 'Asia/Tashkent'), when = input('', '', 16); when.type = 'datetime-local';
    const out = el('div', 'tllist');
    const setNow = () => { const p = parts(Date.now(), from.value); when.value = p.year + '-' + pad(p.month) + '-' + pad(p.day) + 'T' + pad(p.hour) + ':' + pad(p.minute); };
    const draw = () => {
      out.innerHTML = ''; const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(when.value || ''); if (!m) return;
      const ts = wallToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], from.value), base = parts(ts, from.value), bd = Date.UTC(base.year, base.month - 1, base.day);
      ZONES.forEach(([name, tz]) => {
        const p = parts(ts, tz), diff = Math.round((Date.UTC(p.year, p.month - 1, p.day) - bd) / 864e5), off = offsetMin(ts, tz);
        const r = el('div', 'dtrow2' + (tz === from.value ? ' swbest' : '')); 
        r.append(el('b', '', esc(tr(name))), el('span', '', pad(p.hour) + ':' + pad(p.minute)), el('small', '', pad(p.day) + '.' + pad(p.month) + (diff ? ' (' + (diff > 0 ? '+' : '−') + Math.abs(diff) + ' ' + esc(tr('дн.')) + ')' : '') + ' · ' + fmtOff(off))); out.append(r);
      });
    };
    from.onchange = () => { setNow(); draw(); }; when.oninput = when.onchange = draw;
    box.append(grid(field('Город, где указано время', from), field('Дата и время', when)), row(btn('🕒 Сейчас', () => { setNow(); draw(); })), out,
      el('p', 'hint', esc(tr('Учитывается переход на летнее время. Данные берутся из часов вашего устройства.'))));
    setNow(); draw();
  }, CAT);

  /* ───── помодоро ───── */
  /* номер фазы с нуля: работа, перерыв, работа, перерыв… каждый N-й перерыв длинный */
  function pomoPhase(i, cfg) { const work = i % 2 === 0, n = Math.floor(i / 2) + 1; return work ? { kind: 'work', n, min: cfg.work } : n % cfg.every === 0 ? { kind: 'long', n, min: cfg.long } : { kind: 'short', n, min: cfg.short }; }
  window.TimeKit.pomoPhase = pomoPhase;
  register('time-pomodoro', 'Помодоро', 'Работа по 25 минут и перерывы: короткие и длинный после четырёх подходов', 'помодоро pomodoro таймер работа перерыв фокус концентрация учёба метод', box => {
    const w = input('25', '', 3), s = input('5', '', 3), l = input('15', '', 3), cfgIn = grid(field('Работа, мин', w), field('Перерыв, мин', s), field('Длинный перерыв, мин', l));
    const label = el('div', 'tmphase'), disp = el('div', 'swdisp', '25:00'), bar = el('div', 'tmbar'), fill = el('i'), count = el('p', 'hint'); bar.append(fill);
    const cfg = () => ({ work: Math.max(1, Math.min(180, Number(w.value) || 25)), short: Math.max(1, Math.min(60, Number(s.value) || 5)), long: Math.max(1, Math.min(120, Number(l.value) || 15)), every: 4 });
    let idx = 0, ph = pomoPhase(0, cfg()), total = ph.min * 60000, left = total, end = 0; const origTitle = document.title;
    const NAMES = { work: '🍅 Работаем', short: '☕ Короткий перерыв', long: '🌴 Длинный перерыв' };
    const show = () => { label.textContent = tr(NAMES[ph.kind]) + ' · ' + ph.n; disp.textContent = fmtTime(left, false); fill.style.width = (1 - left / total) * 100 + '%'; document.title = end ? fmtTime(left, false) + ' · ' + origTitle : origTitle; count.textContent = tr('Помидоров готово') + ': ' + Math.ceil(idx / 2); };
    const load = () => { ph = pomoPhase(idx, cfg()); total = left = ph.min * 60000; box.classList.toggle('tmdone', false); show(); };
    const go = btn('▶ Старт', () => { if (end) { left = end - Date.now(); end = 0; } else end = Date.now() + left; sync(); }, 'pr');
    const skip = btn('⏭ Дальше', () => { end = 0; idx++; load(); sync(); }), reset = btn('↺ Сначала', () => { end = 0; idx = 0; load(); sync(); });
    const sync = () => { go.textContent = tr(end ? '⏸ Пауза' : left < total ? '▶ Дальше' : '▶ Старт'); show(); };
    [w, s, l].forEach(i => { i.onchange = () => { if (!end && left === total) load(); }; });
    ticker(box, () => { if (!end) return; left = end - Date.now(); if (left <= 0) { beep(3); idx++; ph = pomoPhase(idx, cfg()); total = left = ph.min * 60000; end = Date.now() + left; } show(); });
    box.append(cfgIn, label, disp, bar, row(go, skip, reset), count, el('p', 'hint', esc(tr('Звук прозвучит в конце каждого этапа, следующий начнётся сам. Держите вкладку открытой.')))); load(); sync();
  }, CAT);

  words({
    'Помодоро': 'Pomodoro', 'Работа по 25 минут и перерывы: короткие и длинный после четырёх подходов': '25 daqiqalik ish va tanaffuslar: qisqa va to‘rt yondashuvdan keyin uzun',
    'Работа, мин': 'Ish, daq', 'Перерыв, мин': 'Tanaffus, daq', 'Длинный перерыв, мин': 'Uzun tanaffus, daq', '🍅 Работаем': '🍅 Ishlayapmiz', '☕ Короткий перерыв': '☕ Qisqa tanaffus', '🌴 Длинный перерыв': '🌴 Uzun tanaffus',
    '⏭ Дальше': '⏭ Keyingisi', '↺ Сначала': '↺ Boshidan', 'Помидоров готово': 'Tayyor pomidorlar', 'Звук прозвучит в конце каждого этапа, следующий начнётся сам. Держите вкладку открытой.': 'Har bosqich oxirida ovoz chiqadi, keyingisi o‘zi boshlanadi. Varaqni ochiq qoldiring.',
    "Часовые пояса": "Vaqt mintaqalari", "Сколько времени в другом городе: перевод времени между Ташкентом, Москвой, Дубаем и другими": "Boshqa shaharda soat nechada: Toshkent, Moskva, Dubay va boshqalar o‘rtasida vaqtni o‘tkazish", "Город, где указано время": "Vaqt ko‘rsatilgan shahar", "Дата и время": "Sana va vaqt", "🕒 Сейчас": "🕒 Hozir", "дн.": "kun", "Учитывается переход на летнее время. Данные берутся из часов вашего устройства.": "Yozgi vaqtga o‘tish hisobga olinadi. Ma’lumot qurilmangiz soatidan olinadi.", "Ташкент": "Toshkent", "Москва": "Moskva", "Алма-Ата": "Almati", "Бишкек": "Bishkek", "Душанбе": "Dushanbe", "Ашхабад": "Ashgabat", "Баку": "Boku", "Киев": "Kiyev", "Минск": "Minsk", "Стамбул": "Istanbul", "Дубай": "Dubay", "Эр-Рияд": "Ar-Riyod", "Дели": "Dehli", "Пекин": "Pekin", "Сеул": "Seul", "Токио": "Tokio", "Лондон": "London", "Берлин": "Berlin", "Париж": "Parij", "Нью-Йорк": "Nyu-York", "Чикаго": "Chikago", "Лос-Анджелес": "Los-Anjeles", "Сидней": "Sidney",
    'Секундомер': 'Sekundomer', 'С кругами: время каждого круга, лучший и худший': 'Doiralar bilan: har bir doira vaqti, eng yaxshi va eng yomon',
    'Таймер': 'Taymer', 'Обратный отсчёт со звуком: чай, яйца, тренировка, помодоро': 'Ovozli teskari sanash: choy, tuxum, mashq, pomodoro',
    '⏸ Пауза': '⏸ Pauza', '▶ Дальше': '▶ Davom', '⚑ Круг': '⚑ Doira', '↺ Сброс': '↺ Qayta',
    '1 мин': '1 daq', '3 мин': '3 daq', '5 мин': '5 daq', '10 мин': '10 daq', '15 мин': '15 daq', '25 мин (помодоро)': '25 daq (pomodoro)', '1 час': '1 soat',
    'Время': 'Vaqt', 'ММ:СС': 'DD:SS', 'Время: 5, 1:30 или 1:02:03': 'Vaqt: 5, 1:30 yoki 1:02:03', 'Время вышло!': 'Vaqt tugadi!',
    'Вводите так: 5, 1:30 или 1:02:03. Звук прозвучит, когда время выйдет. Держите вкладку открытой.': 'Bunday kiriting: 5, 1:30 yoki 1:02:03. Vaqt tugaganda ovoz chiqadi. Varaqni ochiq qoldiring.',
    'Конвертер изображений': 'Rasm konvertori', 'HEIC, WebP, PNG, JPG: перевести фото из одного формата в другой': 'HEIC, WebP, PNG, JPG: rasmni bir formatdan boshqasiga o‘tkazish',
    'Перевести в': 'Qaysi formatga', 'Высокое': 'Yuqori', 'Среднее': 'O‘rtacha', 'Лёгкий файл': 'Yengil fayl', 'Длинная сторона': 'Uzun tomon', 'Как есть': 'O‘zgarishsiz',
    'Не удалось открыть HEIC. Нужен интернет для загрузки библиотеки.': 'HEIC ochilmadi. Kutubxonani yuklash uchun internet kerak.',
    'Не удалось открыть фото. Подойдут JPG, PNG, WebP и HEIC.': 'Rasm ochilmadi. JPG, PNG, WebP va HEIC mos.',
    'Фото с iPhone (HEIC) открываются на любом устройстве. Файлы никуда не отправляются.': 'iPhone rasmlari (HEIC) istalgan qurilmada ochiladi. Fayllar hech qayoqqa yuborilmaydi.',
  });
})();
